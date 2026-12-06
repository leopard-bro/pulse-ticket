# PulseTicket（脉票）故障恢复与架构取舍手册

> 本文档梳理了 PulseTicket 在高并发抢票、最终一致性与多层缓存链路中的关键故障边界、架构取舍依据及真实性能排障复盘，用于工程审计与高频追问解答。

---

## 1. 故障场景与兜底恢复矩阵

| 故障场景 | 可能产生的影响 | 现有代码防线与兜底机制 | 后续生产演进方向 |
|---|---|---|---|
| **Lua 扣减成功后、落库 `t_local_message` 前 JVM 崩溃** | Redis 库存少 1、`seckill:users:{slotId}` 占用了该证件号，但 MySQL 未生成订单（出现“少卖 / 虚占名额”，不会超卖） | 1. Outbox 持久化异常时，`SeckillService.seckill()` `catch` 块立即调用 `seckillStockGate.rollback(...)` 基于 `orderNo` 幂等回补；<br>2. 若是进程被 `kill -9` 强杀导致未执行 `catch`，运营可通过 `AdminOpsService.reconcileSlot()` 发现 `mysqlAvailable != redisAvailable`，点击【预热 Redis】（`SeckillService.warmupSlot()`）以 MySQL 真实余票与有效证件集一键覆写重建 Redis 状态。 | 为 `AdminOpsService.reconcileSlot()` 增加定时自动巡检任务，对持续超过 N 分钟的“Redis < MySQL 且无排队消息”场次自动校正或告警。 |
| **Redis 主从异步复制切换丢数据（Failover 丢 Key）** | 新主节点缺少部分扣减记录，极端情况下 Redis 放行超过实际库存或重复证件的请求 | **MySQL 强一致兜底**：`OrderCreateProcessor.createOrderAtomically()` 执行：<br>1. `TicketSlotMapper.deductStock()` 条件更新 `WHERE id = #{slotId} AND available_stock > 0`，确保物理层面绝不超卖；<br>2. `t_ticket_order` 唯一索引 `uk_active_order (active_slot_id, id_card_hash)`，在 DB 层拦截重复活跃购票。 | 核心抢票期可开启 Redis `WAIT` 半同步确认或按分片路由，并由监控大盘联动触发重新预热。 |
| **RabbitMQ 宕机 / Broker NACK / 消费端重复投递** | 下单或关单消息发送失败，或同一条消息被重复消费 | 1. **发件箱 + 确认机制**：`ReliableMqProducer` 持久化 `t_local_message` 后投递，借助 `publisher-confirm-type: correlated` 回调 `markConfirmed`；<br>2. **指数退避补偿**：`OutboxCompensateScheduler` 每 `15s` 扫描待确认消息，按 `15s → 30s → 60s → 120s → 240s` 退避重投，超过 `5` 次转入 `STATUS_FAILED`（状态 2）供运营台 `/admin/monitor` 手动重投（`manualRetryOutbox`）；<br>3. **消费幂等**：`OrderCreateProcessor` 通过 `orderNo` 幂等检查 + `uk_order_no` 唯一索引防重；手动 ACK 控制签收。 | 消费端与本地消息表进一步按业务域拆分监控告警（如接入企业微信/Webhook）。 |
| **踩点支付 vs 15 分钟超时关单并发竞态** | 用户在到期瞬间发起支付回调，同时延迟队列 DLX 触发超时关单 | **行锁 CAS 严格互斥**：<br>- 支付回调执行 `casMarkPaid`（`WHERE order_no = ? AND status = 0` → `1`）；<br>- 超时关单执行 `OrderCloseProcessor.closeIfUnpaid()` → `casCloseTimeout`（`WHERE order_no = ? AND status = 0` → `2`）。<br>同一行只能有一个事务更新成功；`OrderCloseProcessor` 仅在 `updated == 1` 时回补 DB 与 Redis 库存，绝不误关已支付订单。 | 在接入真实第三方支付渠道时，若出现极端“已超时关单但第三方扣款成功”的掉单场景，可追加异步退款/补偿流水状态机。 |
| **多实例部署下 Caffeine L1 缓存不一致** | 运营在实例 A 修改景区信息或预热场次（`slotMetaL1Cache` / `spotL1Cache` / `visitorL1Cache`），实例 B 在 L1 TTL 内仍读到旧元数据 | 目前采用 **极短 TTL 窗口控制**（`spotL1Cache` 默认 `l1-ttl-seconds: 5`）降低单实例视图差异，并在单机内通过 `evictSpot()` / `warmupSlot()` 主动刷新。 | 多实例横向扩容时，引入 **Redis Pub/Sub 缓存失效广播**（写操作发布 `spotId`/`slotId` 失效事件，各实例订阅后同步 `invalidate` 本地 Caffeine）。 |

---

## 2. 核心架构取舍

### 2.1 为什么选「本地消息表（Outbox）+ RabbitMQ」而不是 RocketMQ 事务消息？
- **技术栈收敛与轻量部署**：系统本身已经依赖 MySQL 8.0 + RabbitMQ（同时承担抢票异步削峰与 `15min` 延迟队列 DLX 关单），复用 `t_local_message` 即可在单机 Docker 环境下用一套 MQ 完成可靠投递闭环，避免额外引入 RocketMQ NameServer/Broker 增加资源占用与运维复杂度。
- **状态可观测性强**：`t_local_message` 直接落库，配合 `/admin/monitor` 可以直观查看 `PENDING / CONFIRMED / FAILED` 分布、失败原因及手动重投，便于排障与演示闭环。

### 2.2 为什么用 MySQL 8 虚拟列 `active_slot_id` + 唯一索引，而不是仅靠应用层锁？
- 在 `V1__init_schema.sql` 中定义了虚拟生成列：
  `active_slot_id BIGINT GENERATED ALWAYS AS (IF(status IN (0, 1, 4), slot_id, NULL)) VIRTUAL`
  并建立唯一索引 `UNIQUE KEY uk_active_order (active_slot_id, id_card_hash)`。
- **优势**：MySQL 唯一索引允许多个 `NULL` 值存在。当订单处于待支付（`0`）、已出票（`1`）或已核销（`4`）时，同一证件在同一场次物理层面绝不可能出现两条活跃记录；一旦订单超时关闭（`2`）或退票（`3`），`active_slot_id` 自动变为 `NULL`，用户无需额外删表或做逻辑删除标记即可立即重新预约同一场次。

### 2.3 为什么采用模块化单体，而不是拆分为 Spring Cloud 微服务？
- PulseTicket 的核心挑战是**高并发抢票与数据强一致/最终一致**。在单人/小团队交付与演示场景下，微服务拆分会引入跨服务分布式事务（Seata）、RPC 网络开销、注册中心与链路配置复杂度，反而稀释核心问题。
- 当前通过清晰的包分层（`controller` / `service` / `infrastructure` / `bench`）和接口抽象（如 `SeckillStockGate` / `DistributedLockProvider`），已具备高内聚、易压测、易容器化一键拉起的优势，同时预留了对外查询接口 `/api/v1/internal/availability` 与 `TripWeaver` 联动。

---

## 3. 真实性能排障复盘

### 案例 1：高并发秒杀压测从 453 QPS 跃升至 1,319 QPS（v1 → v2）
- **现象**：将库存扣减改造为 Redis Lua + RabbitMQ 后，200 并发下吞吐量仅从纯 MySQL 悲观/行锁对照组（`440.86 QPS`）微升至 `453.24 QPS`。
- **根因定位**：排查 `SeckillService.seckill()` 执行链路发现，在执行 `seckillStockGate.deduct()` 之前，每个请求（包含大量注定被“售罄”或“一人一票”拦截的无效请求）都会先查询一次 `t_visitor` 与一次 `t_ticket_slot`，导致 200 并发请求全部阻塞在 `max-pool-size=30` 的 HikariCP 连接池上。
- **优化措施**：为 `TicketSlot` 场次元数据引入 `slotMetaL1Cache`（预热时同步写入）并为 `Visitor` 引入 `visitorL1Cache`（Caffeine 本地缓存）。
- **收益**：售罄与重复抢票拦截实现 **0 次 MySQL 查询**，吞吐量提升至 **`1,319.51 QPS`（约 3 倍）**，P50 延迟下降 **76.2%**（`346.07 ms → 82.26 ms`）。详见 [压测与百万级慢 SQL 调优实测报告](./benchmark-report.md)。

### 案例 2：个人订单列表 `SeckillService.listMyOrders` 消除 N+1 与深分页改造
- **现象**：早期 `listMyOrders` 先使用 `LIMIT #{limit} OFFSET #{offset}` 分页查询订单，再在 Java Stream 中对每条订单涉及的 `spotId` 和 `slotId` 逐一调用 `scenicSpotMapper.selectById` 与 `ticketSlotMapper.selectById`，存在典型的 `1 + 2N` 次数据库往返问题，且与压测报告中验证过的深分页调优结论相悖。
- **优化措施**：
  1. 在 `ScenicSpotMapper` 与 `TicketSlotMapper` 新增 `selectByIds(@Param("ids") Collection<Long> ids)` 批量 `IN` 查询，将单页查询降为恒定 **3 次** SQL（1 次列表 + 最多 1 次景区批量 + 最多 1 次场次批量）；
  2. 新增 Flyway 迁移 `V4__add_user_order_cursor_indexes.sql`（`idx_user_id_desc`、`idx_user_status_id_desc`），在 `TicketOrderMapper` 新增 `selectUserOrdersByCursor`（`WHERE user_id = ? AND id < #{cursorId} ORDER BY id DESC LIMIT #{limit}`），以 `size + 1` 探测 `hasMore` 并返回 `nextCursor`，彻底避免深翻页时的 `OFFSET` 扫描；
  3. 同步升级前端 `OrdersView.vue` 基于游标栈翻页，并保留旧版 `page` 参数兼容。

---

## 4. 当前测试与压测数据边界说明

1. **压测同机混部边界**：[benchmark-report.md](./benchmark-report.md) 中所有指标均在单台 Windows 11 宿主机上同时运行 Docker（MySQL + Redis + RabbitMQ）、Spring Boot 后端与 Java 压测客户端采集，存在 CPU 与内存资源竞争；其核心价值在于**相同硬件环境下 Baseline vs Optimized 的相对提升与零超卖守恒验证**，而非绝对硬件上限。
2. **离线自动化单测边界**：`mvn clean test` 基于 H2（MySQL Mode）与内存基础设施桩（如 `InMemorySeckillStockGate`）执行，保证 CI 环境零外部依赖秒级验证业务状态机、CAS 并发互斥与缓存逻辑；真实的 Redis Lua 原子脚本与 RabbitMQ 死信链路通过本地 Docker 端到端实机联调与压测复现验证，后续可进一步引入 Testcontainers 在 CI 中覆盖真实中间件容器测试。
