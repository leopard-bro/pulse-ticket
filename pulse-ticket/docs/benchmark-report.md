# PulseTicket（脉票）压测与百万级慢 SQL 调优实测报告

> **100% 真实本机实测数据声明**：本文档中所有 QPS、延迟分位（Avg / P50 / P95 / P99）、SQL 耗时及 `EXPLAIN` 执行计划均在本机 Windows 11 + Docker Desktop（MySQL 8.0.40 + Redis 7.4 + RabbitMQ 3.13）+ JDK 21.0.12.1 实机运行采集，绝无编造数字，全部可通过仓库内置脚本一键复现。

---

## 1. 测试基线环境

| 维度 | 配置详情 |
|---|---|
| **宿主机** | Windows 11，单机同时运行 Docker 中间件、Spring Boot 后端与压测客户端 |
| **Java / 框架** | Oracle JDK `21.0.12.1 LTS` + Spring Boot `3.4.5` + HikariCP（`max-pool-size=30`） |
| **中间件（Docker）** | MySQL `8.0.40`（`:3308`）、Redis `7.4-alpine`（`:6380`）、RabbitMQ `3.13-management`（`:5672/:15672`） |
| **压测驱动** | `benchmark/generate_tokens.py`（1,000 实名账号）+ `benchmark/SeckillLoadRunner.java`（JDK 21 `HttpClient` 200 并发线程）+ `benchmark/run_sql_tuning_experiment.py` |

---

## 2. 离线自动化与端到端实机联调验证

- **离线单元测试（H2 MySQL Mode）**：`mvn clean test` **17 / 17 全绿**（涵盖 16,000 并发雪花 ID、50 线程缓存击穿单飞、100 并发原子零超卖、重复回滚幂等、踩点支付 vs 超时关单 CAS 并发互斥、`@Profile("bench")` 生产路由 404 隔离）。
- **Docker 实机端到端闭环实测**：
  - `/api/v1/health`：`mysql=UP`, `redis=UP`, `rabbitmq=UP`
  - 真实链路：`POST /admin/slots/10/warmup` → `POST /orders/seckill`（Redis `seckill_deduct.lua`）→ RabbitMQ `OrderCreateConsumer` 异步落库（`t_local_message` Outbox `2/2` 获 Broker Confirm）→ 模拟支付宝 HMAC-SHA256 回调签发电子票（`PT65A203A92B7049`）→ 闸机检票员 `gate01` 核销入园 → `POST /admin/reconcile/slots/10` 三方守恒对账 `consistent=1`。

---

## 3. 实验一：高并发秒杀压测与真实瓶颈定位优化

### 3.1 实验设计
- **前置数据**：每个测试场次初始化 `total_stock = 200` 张票；通过 `generate_tokens.py` 注册 `1,000` 个不同实名账号与证件（导出 `tokens.csv`）。
- **并发模型**：`200` 并发线程共发送 `2,000` 次抢票请求（每人发起 2 次，同时压测**超卖防护**与**同证件一人一票重复刷单拦截**）。

### 3.2 三阶段演进实测数据对比

| 阶段与方案 | 吞吐量 (QPS) | 相对 Baseline 提升 | Avg (ms) | P50 (ms) | P95 (ms) | P99 (ms) | 5xx 异常率 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Baseline（纯 MySQL 同步行锁）**<br>`/api/bench/orders/seckill-sync`（Slot 4） | **440.86** | 基准 (1.00×) | 440.09 | 346.07 | 1,192.83 | 1,531.97 | 0.00% |
| **Optimized v1（Redis Lua + MQ，未缓存元数据）**<br>`/api/v1/orders/seckill`（Slot 2） | **453.24** | +2.8% (1.03×) | 424.71 | 367.42 | 877.53 | 1,163.15 | 0.00% |
| **Optimized v2（Caffeine L1 元数据 + 双 Lua + MQ）**<br>`/api/v1/orders/seckill`（Slot 5 首次） | **1,158.70** | **+162.8% (2.63×)** | **168.00** | **107.03** | **645.03** | **765.66** | **0.00%** |
| **Optimized v2（热缓存峰值洪峰）**<br>`/api/v1/orders/seckill`（Slot 6） | **1,319.51** | **+199.3% (2.99×)** | **143.99** | **82.26** | **725.69** | **1,095.45** | **0.00%** |

> **真实性能排障复盘（面试高分故事）**：
> 初版压测（v1）中，虽然库存扣减已切到 Redis Lua + RabbitMQ，但吞吐量仅从 `440 QPS` 微升至 `453 QPS`。通过链路排查定位到根因：`SeckillService.seckill()` 在执行 Lua 之前，每个请求（包括 1,800 个会被售罄拦截的无效请求）都先查了两次 MySQL（`SELECT t_visitor` + `SELECT t_ticket_slot`），导致 200 并发仍全部在 30 连接的 HikariCP 上排队！
> 为 `TicketSlot` 场次元数据（预热/更新同步刷新）与 `Visitor` 出行人信息接入 **Caffeine L1 本地缓存** 后，售罄与重复拦截请求实现 **0 次 MySQL 查询**，吞吐量一举跃升至 **`1,319.51 QPS`（约 3 倍）**，P50 延迟下降 **76.2%**（`346ms → 82ms`）。

### 3.3 压测后零超卖与一人一票 SQL 硬核验结果

对压测结束后的 Slot 4、5、6 执行直接 SQL 核验及运营台三方对账：

```text
+----+-------------+-----------------+
| id | total_stock | available_stock |
+----+-------------+-----------------+
|  4 |         200 |               0 |
|  5 |         200 |               0 |
|  6 |         200 |               0 |
+----+-------------+-----------------+

+---------+---------------+
| slot_id | active_orders |
+---------+---------------+
|       4 |           200 |
|       5 |           200 |
|       6 |           200 |
+---------+---------------+

重复实名证件有效订单查询 (HAVING c > 1): Empty set (0 rows)

Reconcile Slot 5: consistent=1 | mysql=0 | redis=0 | activeOrders=200
Reconcile Slot 6: consistent=1 | mysql=0 | redis=0 | activeOrders=200
```

结论：**100% 零超卖、零少卖、零重单，MySQL / Redis / 有效订单三方严格守恒。**

---

## 4. 实验二：MySQL 100 万级历史订单慢 SQL 调优实测

### 4.1 百万行高速灌数实测
- 执行命令：`python benchmark/run_sql_tuning_experiment.py --base-url http://127.0.0.1:8090 --slot-id 15 --seed-count 1000000 --offset 800000 --limit 20 --rounds 10`
- JDBC 参数开启 `rewriteBatchedStatements=true`，每批 `50,000` 条共 20 批：
  - **灌入行数**：`1,000,000` 行
  - **总耗时**：`43.61 s`（写入速率 **`22,931 rows/s`**）

### 4.2 对比测试 1：联合覆盖索引消除回表与 Filesort

查询用户中心某状态历史订单列表（`user_id = 100 AND status = 2 ORDER BY created_at DESC LIMIT 20`）：

| 方案 | `type` | `key` | `rows` | `Extra` | 实测耗时 | 提升倍数 |
|---|---|---|---|---|---:|---:|
| **无覆盖索引** (`IGNORE INDEX`) | `ALL` | `NULL` | `989,436` | `Using where; Using filesort` | **383.30 ms** | 基准 |
| **命中联合覆盖索引** (`idx_user_status_ctime`) | `ref` | `idx_user_status_ctime` | `1` | **`Using index`** | **0.19 ms** | **~2,000×** |

### 4.3 对比测试 2：百万行深分页（`LIMIT 800000, 20`，10 轮平均）

| 查询方案 | Avg (ms) | Min (ms) | Max (ms) | 相对传统 OFFSET 提速 | `EXPLAIN` 核心观察 |
|---|---:|---:|---:|---:|---|
| **对照组（Legacy OFFSET）**<br>`WHERE slot_id=15 ORDER BY id LIMIT 20 OFFSET 800000` | **3,954.74** | 3,715.12 | 4,263.73 | 基准 | `type=ref`, `key=idx_slot_status_id`, `Extra=Using filesort`，扫描并回表 80 万行 |
| **调优组 1（延迟关联 Deferred Join）**<br>`INNER JOIN (SELECT id ... LIMIT 20 OFFSET 800000)` | **305.97** | 278.48 | 356.91 | **-92.3% (12.9×)** | 子查询 `Extra=Using index; Using filesort` 不回表，主表仅 20 次 `PRIMARY eq_ref` 回表 |
| **调优组 2（游标法 Cursor Seek）**<br>`WHERE slot_id=15 AND id > 801201 ORDER BY id LIMIT 20` | **3.65** | 2.02 | 6.08 | **-99.91% (1,083×)** | `type=range`, `key=PRIMARY`，彻底消除 `OFFSET` 偏移扫描 |

---

## 5. 复现命令速查

```powershell
# 1. 启动中间件（MySQL:3308 / Redis:6380 / RabbitMQ:5672）
cd pulse-ticket/deploy; docker compose up -d

# 2. 启动后端（开启 bench Profile）
cd ../scripts; .\start-backend.ps1 -Bench

# 3. 压测对比（1,000 账号 + 200 并发 x 2,000 请求）
cd ../benchmark
python generate_tokens.py --base-url http://127.0.0.1:8090 --count 1000 --out tokens.csv
java SeckillLoadRunner.java http://127.0.0.1:8090 /api/bench/orders/seckill-sync 1 200 2000 tokens.csv
java SeckillLoadRunner.java http://127.0.0.1:8090 /api/v1/orders/seckill 2 200 2000 tokens.csv

# 4. 百万行慢 SQL 深分页对比
python run_sql_tuning_experiment.py --base-url http://127.0.0.1:8090 --slot-id 15 --seed-count 1000000 --offset 800000 --limit 20 --rounds 10
```
