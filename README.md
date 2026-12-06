# PulseTicket（脉票）· 高并发文旅实名预约票务平台

[![CI](https://github.com/leopard-bro/pulse-ticket/actions/workflows/ci.yml/badge.svg)](https://github.com/leopard-bro/pulse-ticket/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-21-orange)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.4.5-brightgreen)
![Vue](https://img.shields.io/badge/Vue-3%20%2B%20TypeScript-42b883)

> 全栈前后端分离项目：**JDK 21 + Spring Boot 3.4 + MyBatis + Flyway + MySQL 8.0 + Redis/Redisson + Caffeine + RabbitMQ + Vue 3 + TypeScript + Tailwind CSS**。
> 面向热门文博景区（故宫、国博、南京博物院、三星堆等）整点放票高并发抢票场景，完整覆盖**游客实名预约 → 排队抢票 → 模拟收银台 HMAC 回调出票 → 二维码电子票 → 闸机扫码核销 / 退票回补 → 运营放票预热、双向对账与本地消息表监控**端到端闭环，并支持与 `TripWeaver` 多智能体行程规划系统联动查询余票。
> 相关文档：[V2 完整架构蓝图](./pulse-ticket/docs/architecture-blueprint.md) · [压测与百万级慢 SQL 调优实测报告](./pulse-ticket/docs/benchmark-report.md) · [故障恢复与架构取舍手册](./pulse-ticket/docs/troubleshooting-and-tradeoffs.md)

---

## 1. 系统核心架构

```mermaid
flowchart TD
    PORTAL["游客端 Web (Vue 3 + TS + Tailwind)"]
    ADMIN["运营与闸机监控端 (ADMIN / GATE_STAFF)"]
    GW["Spring Boot 3 API (X-Trace-Id · JWT RBAC · @RateLimit Lua 限流)"]

    subgraph READ["高频读防护链路"]
        BF["Redisson RBloomFilter (防穿透)"]
        L1["Caffeine L1 本地缓存 (5s)"]
        L2["Redis L2 随机抖动 TTL + Redisson 互斥锁 (防击穿/防雪崩)"]
    end

    subgraph WRITE["高并发抢票与最终一致性闭环"]
        LUA_D["seckill_deduct.lua (原子校验 + 一人一票 + 库存 DECR)"]
        OUTBOX["t_local_message 本地消息表 + 指数退避补偿调度"]
        MQ["RabbitMQ (订单队列 + 15min 延迟队列 + DLX 死信关单 + 异常队列)"]
        PAY["模拟收银台 + HMAC-SHA256 异步回调 + CAS 0->1 事务签发电子票"]
        GATE["闸机检票核销 (CAS 1->4) / 规则内退票 (CAS 1->3)"]
        LUA_R["seckill_rollback.lua (基于 orderNo 的幂等库存回补与证件释放)"]
    end

    DB[("MySQL 8.0 (Flyway 管理 9 张核心表 · 覆盖索引 & 虚拟列防活跃重单)")]

    PORTAL --> GW
    ADMIN --> GW
    GW --> BF --> L1 --> L2 --> DB
    GW --> LUA_D --> OUTBOX --> MQ --> DB
    MQ --> LUA_R
    PORTAL --> PAY --> DB
    ADMIN --> GATE --> DB
    GATE --> LUA_R
```

---

## 2. 核心功能与工程亮点

### 游客端完整旅程 (`/`)
- **文旅大厅与高频读防护**：城市筛选、闭馆日提示；景区详情走 `RBloomFilter → Caffeine L1 → Redis L2 + Redisson 双重检查锁`（50 并发单飞实测仅回源 DB 1 次）。
- **常用实名出行人 (`/visitors`)**：单账号可绑定多名出行人，证件号经加盐 SHA-256 脱敏摘要存储，绝不明文落库。
- **分时日历抢票 (`/spots/:id`)**：7 日横滑选场次、余票进度条、Lua 原子预扣与一人一票强校验、异步排队轮询弹窗。
- **模拟收银台 (`/cashier/:orderNo`)**：15 分钟实时倒计时、模拟支付宝/微信渠道、HMAC-SHA256 签名异步回调、CAS 状态机严格互斥超时关单并事务内签发电子门票。
- **订单管理与二维码电子票夹 (`/orders`, `/tickets`)**：游标分页 + 批量查询消除 `N+1`，前端实时渲染电子票二维码与核销码，支持未核销订单规则内一键退票（作废电子票 + 退款流水 + 双端库存回补 + 释放证件可立即重购）。

### 运营与闸机监控端 (`/admin`)
- **监控大盘 (`/admin`)**：MySQL / Redis / RabbitMQ 连通性状态 + 全生命周期订单分布 + Outbox 积压监控。
- **景区排期与 Redis 预热 (`/admin/spots`)**：按日期区间自动跳过闭馆星期批量放票、一键预热库存进 Redis、单场次触发零超卖对账。
- **景区闸机检票核销台 (`/admin/gate`)**：支持 `GATE_STAFF` / `ADMIN` 查验电子票真伪并执行 CAS 原子核销入园（核销后自动阻断退票）。
- **库存对账与 Outbox 监控 (`/admin/monitor`)**：查看 Redis ↔ MySQL 守恒对账审计日志，排查并手动重投 `t_local_message` 消息。

### 生产级工程治理与压测隔离
- **Flyway 版本化数据库迁移**（9 张核心表 + MySQL 8 虚拟列 `active_slot_id` 防活跃重单并允许退票/关单后重购）。
- **压测与慢 SQL 模块严格隔离**：纯 DB 锁对照组 `/api/bench/orders/seckill-sync`、百万订单批量灌数与深分页 `OFFSET` vs 延迟关联/游标对比均隔离在 `@Profile("bench")` 下，生产环境关闭即返回 `404`。
- **跨项目联动**：暴露 `GET /api/v1/internal/availability?city=&startDate=&endDate=` 供 `TripWeaver` 多智能体行程规划引擎按需查询景区余票与闭馆规则。

---

## 界面预览（截图占位）

> 截图文件请放入 [`pulse-ticket/docs/images/`](./pulse-ticket/docs/images/README.md)，放图后取消下方对应注释即可直接在 README 展示（当前保留占位表以避免未传图前出现裂图）。

| 核心界面 | 建议截图文件 | 展示重点 |
|---|---|---|
| **游客端 · 分时抢票大厅** | `portal-seckill.png` | 7 日分时场次日历、余票进度条、实名出行人勾选与排队轮询弹窗 |
| **模拟收银台 & 二维码电子票** | `cashier-eticket.png` | 15 分钟倒计时支付、HMAC-SHA256 回调出票与实时渲染的入园二维码 |
| **运营端 · 监控大盘** | `admin-dashboard.png` | MySQL / Redis / RabbitMQ 连通性监控、全生命周期订单分布与 Outbox 状态 |
| **运营端 · 预热与双向对账** | `admin-reconcile.png` | 景区排期放票、一键预热 Redis 与三方守恒对账日志（`consistent=1`） |
| **全链路操作演示（GIF）** | `demo-flow.gif` | 30 秒完整呈现“预热 → 抢票排队 → 支付出票 → 扫码核销 / 退票回补” |

<!-- 放入截图后取消以下注释即可展示：
![游客端分时抢票](./pulse-ticket/docs/images/portal-seckill.png)
![模拟收银台与电子票](./pulse-ticket/docs/images/cashier-eticket.png)
![运营监控大盘](./pulse-ticket/docs/images/admin-dashboard.png)
![排期预热与双向对账](./pulse-ticket/docs/images/admin-reconcile.png)
![全链路演示动图](./pulse-ticket/docs/images/demo-flow.gif)
-->

---

## 3. 目录结构

```text
├── .github/workflows/ci.yml                # GitHub Actions CI（Maven 测试 + 前端构建）
└── pulse-ticket/
    ├── README.md
    ├── docs/
    │   ├── architecture-blueprint.md       # V2 完整架构蓝图
    │   ├── benchmark-report.md             # 压测与百万级慢 SQL 实验手册与报告
    │   ├── troubleshooting-and-tradeoffs.md# 故障恢复、架构取舍与排障复盘手册
    │   └── images/                         # README 界面截图与演示 GIF 目录
    ├── scripts/
    │   ├── use-jdk21.ps1                   # 切换当前终端 JAVA_HOME 至本机 JDK 21
    │   ├── start-backend.ps1               # 启动后端（加 -Bench 参数开启压测对照 Profile）
    │   └── start-frontend.ps1              # 启动前端 Vite 开发服务
    ├── deploy/
    │   ├── docker-compose.yml              # 仅中间件（MySQL:3308 / Redis:6380 / RabbitMQ:5672,15672）
    │   ├── docker-compose.full.yml         # 全栈一键部署（含 Backend:8090 + Frontend Nginx:3000）
    │   ├── nginx/default.conf
    │   └── .env.example
    ├── benchmark/
    │   ├── generate_tokens.py              # 批量注册 1,000 压测用户并导出 tokens.csv
    │   ├── run_sql_tuning_experiment.py    # 百万级订单灌数与三组深分页耗时/EXPLAIN 脚本
    │   └── jmeter/seckill_comparison.jmx
    ├── backend/                            # Spring Boot 3.4.5 + JDK 21 后端
    └── frontend/                           # Vue 3 + TypeScript + Vite + Tailwind 前端
```

---

## 4. 快速启动

### 方式一：全栈 Docker 一键部署（推荐体验）

```bash
cd pulse-ticket/deploy
docker compose -f docker-compose.full.yml up -d --build
```
- 游客端 & 运营台：`http://localhost:3000`
- 后端 Knife4j 接口文档：`http://localhost:8090/doc.html`
- RabbitMQ 管理后台：`http://localhost:15672`（`pulseticket` / `pulseticket123`）

### 方式二：本地开发模式（JDK 21 + Node 24）

```powershell
# 1. 启动中间件容器
cd pulse-ticket/deploy
docker compose up -d

# 2. 启动后端（自动切换本机 JDK 21；压测实验时可加 -Bench）
cd ../scripts
.\start-backend.ps1

# 3. 启动前端（另开终端，访问 http://localhost:5173）
.\start-frontend.ps1
```

### 离线单元测试（无需 Docker）

```powershell
cd pulse-ticket/scripts
. .\use-jdk21.ps1
cd ..\backend
mvn clean test
```

### 内置演示账号（默认密码均为 `Pulse@2026`）

| 用户名 | 角色 | 说明 |
|---|---|---|
| `demo` | `USER` | 体验游客（已预置 2 名实名出行人：林清欢、陈景明） |
| `gate01` | `GATE_STAFF` | 景区闸机检票员（可访问监控大盘与闸机核销台） |
| `admin` | `ADMIN` | 系统管理员（拥有放票排期、Redis 预热、对账与 Outbox 重投全权限） |

> 体验抢票前，可使用 `admin` 登录运营台 →「景区放票与 Redis 预热」→ 点击任意场次的**【预热 Redis】**，再切换 `demo` 账号体验完整抢票→排队→支付→扫码核销→退票闭环。
