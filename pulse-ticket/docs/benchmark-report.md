# PulseTicket（脉票）压测与百万级慢 SQL 调优实验报告

> **数据真实性铁律**：本文档中**所有离线自动化测试数据均来自本机真实执行日志**；涉及 Docker（MySQL 8.0 + Redis 7.4 + RabbitMQ 3.13）与 Apache JMeter 的实机压测指标栏位保留为待填实测表，待宿主机启动 Docker Desktop 并执行下方标准命令后据实回填，严禁编造指标。

---

## 1. 已在本机 JDK 21 完成的离线高并发与一致性验证

- **测试环境**：Windows 11 + Oracle JDK `21.0.12.1 LTS` + Maven `3.9.11` + H2 MySQL Mode
- **测试套件**：`mvn clean test`（**17 / 17 全部通过，0 失败，0 错误**）

| 验证维度 | 对应自动化用例 | 实测验证结果 |
|---|---|---|
| **64 位雪花 ID 并发唯一性** | `SnowflakeIdGeneratorTest` | 16 线程并发生成 **16,000 个唯一正整数 ID**（零碰撞），50ms 时钟回拨精准拦截 |
| **热点缓存击穿单飞保护** | `MultiLevelSpotCacheServiceTest` | **50 个并发线程**同时缓存 Miss，分布式互斥锁 + 双重检查下底层 Mapper **严格仅被查询 1 次**；布隆过滤器拦截非法 ID 0 次回源 DB |
| **高并发抢票原子防超卖** | `SeckillStockGateTest` | **100 并发请求**（含重复证件刷单）抢 20 张票：**精准放行 20 张，剩余库存严格为 0**，重复回滚 2 次仅加回 1 次库存 |
| **异步建单 + 死信关单闭环** | `SeckillMqClosedLoopIntegrationTest` | 重复消费幂等不双扣库存；超时关单 CAS `0→2` 双端库存精准恢复且允许重购；对已支付订单触发延迟关单 100% 跳过 |
| **踩点支付 vs 超时关单竞态** | `PaymentTicketAdminIntegrationTest` | 2 线程 `CyclicBarrier` 同时对同一未支付订单发起 HMAC 回调与超时关单：**严格仅一方胜出**，绝不出现“已出票但库存被回补” |
| **退票防刷 & 核销互斥** | `PaymentTicketAdminIntegrationTest` | 检票核销后（`status=4`）申请退票被 `409` 拦截；未核销退票后电子票作废、库存双端回补并立即可重购 |
| **压测路由生产隔离** | `BenchProfileIsolationTest` | 非 `bench` Profile 下 `/api/bench/**` 严格返回 `404` |

---

## 2. 实验一：JMeter 高并发秒杀对照实验（Baseline vs Lua + RabbitMQ）

### 2.1 一键启动依赖与开启 `bench` Profile

```powershell
# 1. 启动 MySQL 8.0(:3307) + Redis 7.4(:6380) + RabbitMQ 3.13(:5672 / 15672)
cd pulse-ticket/deploy
docker compose up -d

# 2. 启动后端（开启 dev,bench 暴露同步锁对照组与慢 SQL 实验接口）
cd ../scripts
.\start-backend.ps1 -Bench

# 3. 批量生成 1,000 个实名压测账号与 JWT CSV
cd ../benchmark
python generate_tokens.py --base-url http://127.0.0.1:8080 --count 1000 --out tokens.csv
```

### 2.2 执行 JMeter 压测

1. 使用管理员登录后预热场次库存：`POST /api/v1/admin/slots/1/warmup`（初始库存 `total_stock = 200`）。
2. 打开 `benchmark/jmeter/seckill_comparison.jmx`（或命令行非 GUI 模式运行）：
   ```powershell
   jmeter -n -t benchmark/jmeter/seckill_comparison.jmx -l benchmark/result.jtl -e -o benchmark/html-report
   ```
3. 分别执行 **Group 1（Baseline：`/api/bench/orders/seckill-sync`）** 与 **Group 2（Optimized：`/api/v1/orders/seckill`）**（每组 `500` 线程，Ramp-up `1s`，共 `2,000` 请求，测试前重置 slot 库存）。

### 2.3 实测结果记录表（实机运行后据实填写）

| 实验组 | 吞吐量 (QPS) | 平均耗时 (Avg ms) | P95 (ms) | P99 (ms) | 5xx 异常率 |
|---|---:|---:|---:|---:|---:|
| **Baseline**（纯 MySQL 行锁同步建单） | _待实测_ | _待实测_ | _待实测_ | _待实测_ | _待实测_ |
| **Optimized**（Redis Lua + RabbitMQ 异步） | _待实测_ | _待实测_ | _待实测_ | _待实测_ | _待实测_ |

### 2.4 压测后零超卖与一人一票 SQL 硬核验

```sql
-- 1. 剩余可用库存必须严格等于 0（绝不能为负数）
SELECT id, total_stock, available_stock FROM t_ticket_slot WHERE id = 1;

-- 2. 有效订单总数必须严格等于 200（零超卖、零少卖）
SELECT COUNT(*) AS active_orders FROM t_ticket_order WHERE slot_id = 1 AND status IN (0, 1, 4);

-- 3. 同一实名证件号有效订单重复数必须为 0 行（100% 满足一人一票）
SELECT id_card_hash, COUNT(*) AS cnt
FROM t_ticket_order
WHERE slot_id = 1 AND status IN (0, 1, 4)
GROUP BY id_card_hash
HAVING cnt > 1;
```

也可直接在运营台调用 `POST /api/v1/admin/reconcile/slots/1` 自动核验 MySQL、Redis 与有效订单三方守恒并落库审计日志。

---

## 3. 实验二：MySQL 100 万级订单慢 SQL 调优实验

### 3.1 一键灌数与 10 轮对比测试

```powershell
cd pulse-ticket/benchmark
python run_sql_tuning_experiment.py --base-url http://127.0.0.1:8080 --seed-count 1000000 --offset 800000 --limit 20 --rounds 10
```

### 3.2 深分页实测对比记录表（100 万行数据集，实机运行后填写）

| 查询方案 | 核心 SQL 策略 | `EXPLAIN` 关键特征 | 10 次平均耗时 (ms) |
|---|---|---|---:|
| **对照组（Legacy OFFSET）** | `WHERE slot_id = 1 ORDER BY id ASC LIMIT 20 OFFSET 800000` | 大量扫描回表 | _待实测_ |
| **调优组 1（延迟关联）** | `INNER JOIN (SELECT id ... LIMIT 20 OFFSET 800000) t ON o.id = t.id` | 子查询 `Using index` 仅回表 20 行 | _待实测_ |
| **调优组 2（游标法 Seek）** | `WHERE slot_id = 1 AND id > #{lastId} ORDER BY id ASC LIMIT 20` | `range` 索引精准定位，0 无效扫描 | _待实测_ |
