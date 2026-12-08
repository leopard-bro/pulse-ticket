# PulseTicket · 高并发文旅票务与 3D 虚拟参观平台

[![CI](https://github.com/leopard-bro/pulse-ticket/actions/workflows/ci.yml/badge.svg)](https://github.com/leopard-bro/pulse-ticket/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-21-orange)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.4.5-brightgreen)
![Vue](https://img.shields.io/badge/Vue-3%20%2B%20TypeScript-42b883)

> 全栈前后端分离项目：**JDK 21 + Spring Boot 3.4 + MyBatis + Flyway + MySQL 8.0 + Redis/Redisson + Caffeine + RabbitMQ + Vue 3 + TypeScript + Tailwind CSS + Three.js + Blender Cycles 光影烘焙**。
> 面向热门文博景区（故宫、三星堆、国博、南京博物院等）高并发限量放票与线上 3D 沉浸式参观场景，完整覆盖**本人账号不限时段直购数字通票 → Redis 惰性自动预热与 Lua 原子抢票排队 → 付费走模拟收银台 HMAC 回调出票 / 免费场次免收银台直出票 → 我的门票内嵌数字纪念票根 → 持票丝滑淡入 Web3D 虚拟展馆漫游 / 自助退票双端回补 → 运营放票配置、三方守恒对账与 Outbox 监控**端到端闭环，并保留景点点赞、星级评分与多级评论回复互动及 `TripWeaver` 跨项目余票查询接口。
> 相关文档：[V2 完整架构蓝图](./pulse-ticket/docs/architecture-blueprint.md) · [压测与百万级慢 SQL 调优实测报告](./pulse-ticket/docs/benchmark-report.md) · [故障恢复与架构取舍手册](./pulse-ticket/docs/troubleshooting-and-tradeoffs.md)

---

## 1. 系统核心架构

```mermaid
flowchart TD
    PORTAL["游客端 Web (极简 2 入口 · Vue 3 + TS + Three.js)"]
    ADMIN["运营监控后台 (极简 2 模块 · ADMIN)"]
    GW["Spring Boot 3 API (X-Trace-Id · JWT RBAC · @RateLimit Lua 限流)"]

    subgraph READ["高频读防护链路"]
        BF["Redisson RBloomFilter (防穿透)"]
        L1["Caffeine L1 本地缓存 (5s)"]
        L2["Redis L2 随机抖动 TTL + Redisson 互斥锁 (防击穿/防雪崩)"]
    end

    subgraph WRITE["高并发限量放票与最终一致性闭环"]
        LUA_D["seckill_deduct.lua (惰性预热 + 每账号限购 1 张 + 库存 DECR)"]
        OUTBOX["t_local_message 本地消息表 + 指数退避补偿调度"]
        MQ["RabbitMQ (订单队列 + 15min 延迟队列 + DLX 死信关单 + 异常队列)"]
        PAY["付费: 模拟收银台 + HMAC 回调 CAS 出票 / 免费(¥0): 事务内直接签发数字门票"]
        REFUND["随时自助退票 (CAS 1->3) + 票根作废 + 账号名额释放"]
        LUA_R["seckill_rollback.lua (基于 orderNo 的幂等库存回补与账号释放)"]
    end

    DB[("MySQL 8.0 (Flyway V1-V6 管理核心表 · 覆盖索引 & 虚拟列防活跃重单)")]

    PORTAL --> GW
    ADMIN --> GW
    GW --> BF --> L1 --> L2 --> DB
    GW --> LUA_D --> OUTBOX --> MQ --> DB
    MQ --> LUA_R
    PORTAL --> PAY --> DB
    PORTAL --> REFUND --> DB
    REFUND --> LUA_R
```

---

## 2. 核心功能与工程亮点

### 游客端极简旅程（2 大入口：`/` · `/orders`）
- **景区大厅与高频读防护 (`/`)**：城市筛选、关键词搜索、实时数字通票余量；景区详情走 `RBloomFilter → Caffeine L1 → Redis L2 + Redisson 双重检查锁`（50 并发单飞实测仅回源 DB 1 次）。
- **本人账号直购 3D 数字通票 (`/spots/:id`)**：去繁就简，无需选择日期场次、无需填报他人身份信息，当前登录账号直接一键抢购（每账号每景点限购 1 张）；支持整点开售实时倒计时、未预热自动惰性加载进 Redis、Lua 原子预扣与异步排队轮询弹窗。
- **口碑互动区**：完整支持景点点赞、星级评分、最新/最热排序、多级嵌套评论回复以及已购票用户认证徽章。
- **模拟收银台与免费直出票 (`/cashier/:orderNo`)**：付费通票提供 15 分钟实时倒计时、模拟支付宝/微信渠道、HMAC-SHA256 签名异步回调与 CAS 严格互斥超时关单出票；`¥0.00` 免费通票自动跳过收银台，在建单事务内直接签发数字门票。
- **一站式「我的门票」(`/orders`)**：整合票务订单与数字纪念票根（游标分页 + 批量查询消除 `N+1`），订单卡片内直接展开二维码与数字票号复制、一键进入 3D 实景、支持应用内确认弹窗自助退票（作废票根 + 原路退款 + 双端库存回补 + 释放账号可立即重购）。
- **Web3D 虚拟展馆沉浸参观 (`/spots/:id/virtual-tour`)**：基于 Three.js + Blender Cycles 2K GI 烘焙光照贴图构建**故宫中轴线**（5 座高精雕塑/古建 GLB）与**三星堆文物展厅**（6 件核心文物 GLB）三维场景；采用**幕后预渲染 + 平滑淡入**消除进场闪烁，游客侧呈现极简沉浸 HUD（第一人称漫步 ⇄ 全景鸟瞰、清晨/正午/黄昏光照、地标瞬移导览、2D 联动小地图；研发用模型工坊通过 `?dev=1` 隐藏触发）。

### 运营监控后台（2 大模块：`/admin` · `/admin/spots`）
- **监控与一致性中心 (`/admin`)**：一屏融合 MySQL / Redis / RabbitMQ 基础设施健康度、订单全生命周期指标、Outbox 健康度、Redis ↔ MySQL 库存守恒对账审计日志及 `t_local_message` 一键手动重投，并支持中/小屏自适应顶部导航。
- **3D 景点放票管理 (`/admin/spots`)**：按景点配置 3D 限量数字票池（总放票量、售价、整点开售倒计时、售票状态），保存自动同步 Redis 票池，支持一键触发三方零超卖对账与缓存同步。

### 生产级工程治理与压测隔离
- **Flyway 版本化数据库迁移（V1–V6）**：含 MySQL 8 虚拟列 `active_slot_id` 防活跃重单（退票/超时关单后自动释放允许重购）、评论点赞互动表、游标分页索引及 3D 数字通票池初始化。
- **压测与慢 SQL 模块严格隔离**：纯 DB 锁对照组 `/api/bench/orders/seckill-sync`、百万订单批量灌数与深分页 `OFFSET` vs 延迟关联/游标对比均隔离在 `@Profile("bench")` 下，生产环境关闭即返回 `404`。
- **跨项目联动**：保留 `GET /api/v1/internal/availability` 供 `TripWeaver` 多智能体行程规划引擎按需查询景区余票。

---

## 界面预览与演示

### 全流程闭环演示（约 26 秒）

> 演示高并发抢票排队、模拟收银台 HMAC-SHA256 回调出票、二维码数字凭证及运营监控大盘与三方守恒对账核心链路。

![PulseTicket 全流程闭环演示](./pulse-ticket/docs/images/demo-flow.gif)

### 核心界面截图

| 游客端 · 抢票详情 (`/spots/1`) | 模拟收银台 (`/cashier/:orderNo`) |
|---|---|
| ![游客端抢票](./pulse-ticket/docs/images/portal-seckill.png) | ![模拟收银台](./pulse-ticket/docs/images/cashier.png) |

| 数字门票二维码 (`/orders`) | 运营监控与一致性中心 (`/admin`) |
|---|---|
| ![数字门票二维码](./pulse-ticket/docs/images/eticket-qr.png) | ![运营监控大盘](./pulse-ticket/docs/images/admin-dashboard.png) |

| 双向对账与 Outbox 监控 (`/admin#monitor`) | 说明 |
|---|---|
| ![双向对账与 Outbox 监控](./pulse-ticket/docs/images/admin-reconcile.png) | 实时校验 `MySQL 余票 + 有效订单 == 总放票量` 并比对 Redis 库存（`consistent=1`），同步展示 `t_local_message` Broker Confirm 状态与异常重试入口。 |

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
    ├── backend/                            # Spring Boot 3.4.5 + JDK 21 后端（Flyway V1-V6）
    └── frontend/                           # Vue 3 + TypeScript + Vite + Tailwind + Three.js 前端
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

### 离线单元测试（无需 Docker，25 项用例全覆盖）

```powershell
cd pulse-ticket/scripts
. .\use-jdk21.ps1
cd ..\backend
mvn clean test
```

### 内置演示账号（默认密码均为 `Pulse@2026`）

| 用户名 | 角色 | 说明 |
|---|---|---|
| `demo` | `USER` | 体验游客（登录即可直接抢购/免费领取 3D 数字通票，解锁故宫/三星堆 3D 实景漫游并体验退票与评论互动） |
| `admin` | `ADMIN` | 系统管理员（拥有 3D 景点放票配置、整点开售倒计时设置、三方守恒对账与 Outbox 重投全权限） |

> 开箱即用：后端已实现 Redis 票池**自动惰性预热**，使用 `demo` 登录即可直接体验「免费通票直出 / 付费通票排队收银台 → 3D 展馆平滑漫游 → 自助退票回补」完整闭环；切换 `admin` 可在运营后台实时查看监控指标、配置整点开售与执行零超卖对账。
