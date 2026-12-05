# PulseTicket（脉票）V2 · 完整全栈票务系统架构与实现蓝图

> **定位升级**：从“面向面试考点的接口 Demo”升级为**可真实演示、可端到端使用的全栈文旅高并发票务平台**。
> 完整保留原蓝图的全部高并发与 MySQL 深度考点（多级缓存防穿透/击穿、Redis 双 Lua 原子脚本、RabbitMQ 异步削峰 + DLX 延迟关单 + 本地消息表最终一致性、JMeter 压测对照、百万级慢 SQL 调优、TripWeaver 联动），同时补齐真实票务产品的业务闭环、运营监控后台、前后端分离 Web 应用与生产级工程治理。

---

## 1. 环境基线与工程规范

- **本地 JDK 21 锁定**：使用本机已安装的 **JDK 21 LTS**（`C:\Program Files\Java\jdk-21.0.12.1`）。提供 `pulse-ticket/scripts/use-jdk21.ps1` 一键切换当前终端 `JAVA_HOME`（避免受系统默认 JDK 25 影响），`pom.xml` 直接配置 `<java.version>21</java.version>`。
- **构建与前端工具**：Maven `3.9.11`、Node.js `v24.14.1`（Vite + Vue 3 + TypeScript + Tailwind CSS）。
- **离线单测 + 容器联调双轨**：
  - 所有核心业务、Lua 逻辑封装、状态机、缓存单飞、回调幂等均支持 **JUnit 5 + Mockito + H2 MySQL Mode** 离线执行，无 Docker 时 `mvn test` 100% 全绿。
  - 中间件宿主机端口错峰保持不变：MySQL `3307:3306`、Redis `6380:6379`、RabbitMQ `5672:5672`（控制台 `15672:15672`）。
- **压测与实验路由严格隔离**：所有用于面试对比的 Baseline 接口（纯 DB 锁秒杀、传统深分页、百万数据灌数）统一放在 `com.pulseticket.bench` 包下并标注 `@Profile("bench")`，正式生产配置下完全不暴露，保持核心业务 API 纯净规范。

---

## 2. 仓库与全栈目录结构

工作区根目录为 `d:\Desktop\JAVA项目`（Git 仓库），所有项目代码位于 `pulse-ticket/` 子目录：

```text
d:\Desktop\JAVA项目\
├── .gitignore
└── pulse-ticket/
    ├── README.md
    ├── docs/
    │   ├── architecture-blueprint.md       # 架构蓝图（本文档正式落盘版）
    │   └── benchmark-report.md             # M6 真实 JMeter 压测与百万级慢 SQL EXPLAIN 报告
    ├── scripts/
    │   └── use-jdk21.ps1                   # 自动将当前会话 JAVA_HOME 切至本机 JDK 21
    ├── deploy/
    │   ├── docker-compose.yml              # MySQL 8.0(:3307) + Redis 7(:6380) + RabbitMQ 3.13(:5672/15672)
    │   ├── docker-compose.full.yml         # 含 backend + frontend(Nginx) 全栈一键编排
    │   └── nginx/
    │       └── default.conf                # 前端 SPA 路由 + /api 反向代理
    ├── benchmark/
    │   ├── generate_tokens.py              # 批量注册 1,000 个压测用户并导出 tokens.csv
    │   └── jmeter/
    │       └── seckill_comparison.jmx      # 同步锁 Baseline vs Lua+MQ 优化组对照压测计划
    ├── backend/                            # Spring Boot 3.4 + JDK 21 后端
    │   ├── Dockerfile
    │   ├── pom.xml
    │   └── src/
    │       ├── main/
    │       │   ├── java/com/pulseticket/
    │       │   │   ├── PulseTicketApplication.java
    │       │   │   ├── common/             # ApiResult、ErrorCode、BizException、TraceIdFilter、SnowflakeIdGenerator、RateLimit
    │       │   │   ├── config/             # Security/JwtConfig、RedisConfig、RedissonConfig、CaffeineConfig、RabbitMqConfig
    │       │   │   ├── domain/
    │       │   │   │   ├── entity/         # 9 张核心表实体
    │       │   │   │   ├── enums/          # OrderStatus、TicketStatus、PayStatus、UserRole、TimeSlot
    │       │   │   │   ├── dto/            # 请求参数与 @Valid 校验
    │       │   │   │   └── vo/             # 视图返回模型
    │       │   │   ├── mapper/             # MyBatis Mapper 接口
    │       │   │   ├── infrastructure/
    │       │   │   │   ├── cache/          # MultiLevelSpotCacheService、SeckillRedisLuaExecutor、RateLimiterService
    │       │   │   │   └── mq/             # ReliableMqProducer、OrderCreateConsumer、OrderCloseConsumer
    │       │   │   ├── service/            # Auth、Visitor、Spot、Seckill、Order、Payment、ETicket、AdminOps、Reconcile
    │       │   │   ├── task/               # OutboxCompensateScheduler（指数退避重投）
    │       │   │   ├── controller/         # Auth、Visitor、Spot、Order、Payment、ETicket、AdminOps、InternalTrip
    │       │   │   └── bench/              # [@Profile("bench")] 同步锁对照、百万灌数、慢SQL深分页实验
    │       │   └── resources/
    │       │       ├── application.yml
    │       │       ├── application-dev.yml
    │       │       ├── application-bench.yml
    │       │       ├── db/migration/       # Flyway 版本化迁移（V1__init_schema.sql, V2__seed_data.sql）
    │       │       ├── lua/                # seckill_deduct.lua、seckill_rollback.lua、rate_limit.lua
    │       │       └── mapper/*.xml        # MyBatis XML（CAS 更新、覆盖索引、延迟关联）
    │       └── test/                       # 各阶段离线单测 + 并发验证
    └── frontend/                           # Vue 3 + TS + Vite + Tailwind CSS
        ├── Dockerfile
        ├── package.json
        └── src/
            ├── api/                        # Axios 封装（JWT 自动注入、X-Trace-Id、统一错误提示）
            ├── stores/                     # Pinia（用户登录态、出行人列表、当前抢票轮询状态）
            ├── router/                     # 游客端路由 + 运营/闸机端路由守卫
            ├── layouts/                    # PortalLayout（游客端） / AdminLayout（运营监控端）
            ├── views/
            │   ├── portal/                 # 首页景区大厅、景区详情与分时日历抢票、模拟收银台、我的订单与电子票夹、常用出行人
            │   └── admin/                  # 运营总览与健康度、景区与场次排期预热、闸机检票核销台、库存对账与Outbox监控
            └── components/                 # 倒计时组件、二维码电子票卡片、订单状态时间轴、场次余票日历
```

---

## 3. 核心业务架构与状态流转

### 3.1 完整端到端业务与高并发数据流

```mermaid
flowchart TD
    PORTAL["游客端 Web (Vue 3) / TripWeaver Agent"]
    ADMIN["运营与闸机端 Web (ADMIN / GATE_STAFF)"]
    GW["Spring Boot 3 API (TraceId · JWT RBAC · Redis 限流 · 参数校验)"]

    subgraph READ["高频读链路"]
        BF["Redisson 布隆过滤器 bf:spot:ids"]
        L1["Caffeine L1 本地缓存 (5s)"]
        L2["Redis L2 分布式缓存 (随机TTL + Redisson防击穿锁)"]
    end

    subgraph SECKILL["高并发抢票写链路"]
        LUA_D["seckill_deduct.lua (校验开售 + 证件判重 + 库存DECR)"]
        OUTBOX["写 t_local_message + 雪花 orderNo"]
        MQ_PUB["RabbitMQ (Publisher Confirm / Return)"]
        C_CREATE["OrderCreateConsumer (手动ACK + 幂等建单 + 投递延迟队列)"]
    end

    subgraph PAY_TICKET["支付、电子票与核销闭环"]
        CASHIER["模拟收银台创建支付单 (t_payment_record)"]
        NOTIFY["模拟渠道异步回调 (HMAC验签 + 幂等)"]
        CAS_PAY["CAS 更新订单 status 0->1 + 生成电子票 t_e_ticket"]
        GATE["闸机检票核销 (t_e_ticket 0->1, order 1->4)"]
    end

    subgraph CLOSE_REFUND["超时关单与退票回补"]
        DLX["RabbitMQ 延迟队列 (TTL -> DLX 死信)"]
        C_CLOSE["OrderCloseConsumer (CAS 0->2)"]
        REFUND["用户主动退票 (CAS 1->3 + 退款流水 + 电子票作废)"]
        LUA_R["seckill_rollback.lua (orderNo幂等防重 + 库存INCR + 释放证件)"]
    end

    DB[("MySQL 8.0 (Flyway 管理 9 张核心表)")]

    PORTAL --> GW
    ADMIN --> GW
    GW -->|"查景区/余票"| BF --> L1 --> L2 --> DB
    GW -->|"抢票预约"| LUA_D --> OUTBOX --> MQ_PUB --> C_CREATE --> DB
    C_CREATE --> DLX --> C_CLOSE --> DB
    C_CLOSE --> LUA_R
    PORTAL -->|"去支付"| CASHIER --> NOTIFY --> CAS_PAY --> DB
    ADMIN -->|"扫码/核销码入园"| GATE --> DB
    PORTAL -->|"退票"| REFUND --> DB
    REFUND --> LUA_R
```

### 3.2 订单、支付与电子票联动状态机

```mermaid
stateDiagram-v2
    [*] --> QUEUING: Redis Lua 预扣成功 (返回 orderNo)
    QUEUING --> UNPAID: MQ 异步落库成功 (order=0 待支付)
    QUEUING --> FAILED: DB 兜底扣减失败 (触发 Lua 幂等回滚)
    UNPAID --> PAID: 模拟支付回调验签通过 (CAS 0->1 + 生成电子票 ticket=0)
    UNPAID --> CLOSED_TIMEOUT: 15min 死信到期未付 (CAS 0->2 + 双端库存回补)
    PAID --> CHECKED_IN: 景区闸机核销入园 (ticket 0->1, order CAS 1->4)
    PAID --> REFUNDED: 规则内主动退票 (order CAS 1->3, ticket->2作废, 退款流水+双端回补)
```

> **核心并发防护亮点**：
> - **踩点支付 vs 超时关单**：支付回调执行 `UPDATE t_ticket_order SET status = 1 ... WHERE order_no = ? AND status = 0`，关单消费者执行 `UPDATE t_ticket_order SET status = 2 ... WHERE order_no = ? AND status = 0`，利用 InnoDB 行锁 + CAS 保证二者严格互斥，绝不会出现“已扣款出票却被回补库存”的脏数据。
> - **退票 vs 核销**：退票与闸机核销同样基于 `WHERE status = 1` CAS 互斥，防止入园后恶意退票。
> - **退票/关单后允许重购**：订单表利用 MySQL 8 虚拟列 `active_slot_id BIGINT GENERATED ALWAYS AS (IF(status IN (0, 1, 4), slot_id, NULL)) VIRTUAL` 配合 `UNIQUE KEY uk_active_order (active_slot_id, id_card_hash)`，既做 DB 终极防重兜底，又允许关单/退票后该证件再次预约同一场次。

---

## 4. 数据库 Schema 设计（Flyway 管理 · 9 张核心表）

| 表名 | 职责 | 关键设计要点 |
|---|---|---|
| `t_user` | 系统账号表 | 支持 `USER` / `ADMIN` / `GATE_STAFF` 三类角色，BCrypt 加密密码 |
| `t_visitor` | 常用实名出行人表 | 一个账号可绑定多名出行人（如本人/家人），存脱敏证件号 `id_card_masked` 与 `SHA-256` 摘要 `id_card_hash` |
| `t_scenic_spot` | 文旅景区基础表 | 含城市、封面图、开放时间、闭馆星期（与 `TripWeaver` 对齐）、退票截止规则、上下架状态 |
| `t_ticket_slot` | 日期分时票池表 | `(spot_id, play_date, time_slot)` 唯一；含开售时间 `sale_start_time`、总库存、可用余票、乐观锁 `version` |
| `t_ticket_order` | 票务订单表 | 物理自增主键 + 雪花 `order_no`；含虚拟列防活跃重单、联合覆盖索引 `idx_user_status_ctime`、对账索引 `idx_slot_status_id`（支撑百万级调优） |
| `t_payment_record` | 支付与退款流水表 | `pay_no` 唯一；记录渠道（Mock 支付宝/微信）、第三方流水号、回调报文、支付/退款状态与时间 |
| `t_e_ticket` | 电子门票与核销表 | 支付成功自动签发唯一 `ticket_code`（二维码内容），支持待核销/已核销/已作废流转与检票员审计 |
| `t_local_message` | 本地消息发件箱表 | 保证 MQ 投递最终一致性，记录重试次数、下次重试时间、失败原因，支持运营台手动重投 |
| `t_stock_reconcile_log` | 库存双向对账日志表 | 记录每次场次 Redis vs MySQL 库存与有效订单数守恒检查结果，供运营监控台展示 |

---

## 5. API 接口全景（生产路由与压测路由分离）

### 5.1 游客端业务接口 (`/api/v1/**`)
- **认证**：`POST /auth/register`、`POST /auth/login`、`GET /auth/me`
- **常用实名出行人**：`GET /visitors`、`POST /visitors`、`DELETE /visitors/{id}`、`PUT /visitors/{id}/default`
- **景区与分时余票（多级缓存）**：`GET /spots`（支持城市/关键词筛选）、`GET /spots/{spotId}`（布隆+L1+L2）、`GET /spots/{spotId}/slots?startDate=&endDate=`
- **高并发抢票与订单**：
  - `POST /orders/seckill`（限流 + Lua 原子预扣 + Outbox + MQ 异步建单）
  - `GET /orders/{orderNo}/result`（排队结果速查）
  - `GET /orders/my?status=&page=&size=`（命中覆盖索引）
  - `GET /orders/{orderNo}`（订单详情 + 支付记录 + 电子票）
  - `POST /orders/{orderNo}/cancel`（未支付主动取消或已支付规则内退票）
- **模拟收银台与回调**：
  - `POST /payments/create`（为待支付订单创建支付单，返回模拟收银台参数与签名）
  - `POST /payments/mock/notify`（模拟支付网关异步回调，校验 HMAC 签名 + 幂等出票）
- **电子票夹**：`GET /tickets/my`（查询个人有效/历史电子门票）

### 5.2 运营与闸机管理接口 (`/api/v1/admin/**`，需 `ADMIN` / `GATE_STAFF`)
- **景区与排期放票**：`POST /admin/spots`、`PUT /admin/spots/{id}`、`POST /admin/slots/batch`（批量排期放票）、`POST /admin/slots/{slotId}/warmup`（库存与布隆过滤器预热）
- **闸机检票核销**：`GET /admin/tickets/{ticketCode}`（查验电子票真伪与场次）、`POST /admin/tickets/{ticketCode}/check-in`（执行入园核销）
- **运维监控与对账**：
  - `GET /admin/dashboard/overview`（今日订单量、出票率、各组件健康状态、Outbox 积压）
  - `POST /admin/reconcile/slots/{slotId}`（执行 Redis vs MySQL 零超卖守恒核验并记录日志）
  - `GET /admin/reconcile/logs`（查看历史对账报告）
  - `GET /admin/outbox/messages`、`POST /admin/outbox/messages/{msgId}/retry`（本地消息表排查与手动重投）

### 5.3 跨项目联动与独立压测接口
- **TripWeaver 联动**：`GET /api/v1/internal/availability?city=&startDate=&endDate=`
- **压测与慢 SQL 实验（仅 `@Profile("bench")` 生效）**：
  - `POST /api/bench/orders/seckill-sync`（纯 DB 锁对照组）
  - `POST /api/bench/orders/seed-million`（高速批量灌入 100 万历史订单）
  - `GET /api/bench/orders/scan-legacy` vs `GET /api/bench/orders/scan-optimized`（深分页 `OFFSET` vs 延迟关联/游标对比）

---

## 6. 前端 Web 应用设计（Vue 3 + TypeScript + Vite + Tailwind CSS）

打造真实可用的双端体验，界面采用**新中式文旅雅致风格**（温润宣纸米白底色 + 朱砂红/黛蓝主题色 + 清晰余票状态色阶）：

1. **游客购票端 (`/`)**：
   - **文旅首页**：城市筛选、热门文博景区卡片（故宫、国博、三星堆、南京博物院等）、闭馆日提醒标签。
   - **景区详情与分时预约页**：7 天日历横滑切换、上午/下午场次余票进度条、放票倒计时、实名出行人快捷选择/新增、点击“立即抢票”进入平滑排队进度弹窗。
   - **模拟收银台 (`/cashier/:orderNo`)**：真实 15 分钟支付倒计时条、模拟支付宝/微信渠道选择、点击支付模拟异步回调并平滑展示出票结果。
   - **我的订单与电子票夹 (`/orders`, `/tickets`)**：按状态筛选订单、电子票卡片（前端使用 `qrcode` 实时渲染核销二维码 + 票码复制）、一键退票确认弹窗、订单状态时间轴。
   - **常用出行人管理 (`/visitors`)**：新增/删除/设为默认实名出行人。
2. **运营与闸机监控端 (`/admin`)**：
   - **运维监控大盘**：MySQL / Redis / RabbitMQ 连通卡片、今日交易概览、本地消息表状态统计。
   - **景区与放票排期**：景区信息维护、按日期区间一键批量排期放票、一键“预热场次库存进 Redis”。
   - **闸机检票台**：输入或粘贴电子票核销码，立即展示出行人/场次/状态核验卡片并一键核销入园。
   - **对账与消息中心**：按场次触发 Redis ↔ MySQL 零超卖守恒核验、查看 `t_local_message` 投递列表并一键重试失败消息。

---

## 7. 分阶段交付里程碑（M1 → M6）

| 阶段 | Git 分支 | 核心交付内容 | 验收标准 |
|---|---|---|---|
| **M1** | `feat/m1-foundation-cache` | 创建 `pulse-ticket/` 全栈骨架、JDK 21 切换脚本、Flyway `V1/V2` 迁移、`docker-compose.yml`；完成 `TraceId`、雪花 ID、JWT RBAC 鉴权、常用出行人管理、景区/场次查询 + 多级缓存（`RBloomFilter → Caffeine L1 → Redis L2 + Redisson 防击穿锁`） | 离线 `mvn test` 全绿（覆盖雪花唯一性、JWT RBAC、布隆拦截、50 并发缓存击穿单飞测试） |
| **M2** | `feat/m2-seckill-lua-mq` | 实现 `seckill_deduct.lua` / `seckill_rollback.lua` / `rate_limit.lua`；RabbitMQ 订单/延迟/死信/异常队列拓扑；`/orders/seckill` 完整异步链路、Outbox + Confirm/Return 回调 + 定时补偿、`OrderCreateConsumer` 与 `OrderCloseConsumer` | 离线 `mvn test` 全绿（覆盖 Lua 全部返回码、重复回滚幂等、CAS 关单与消费幂等） |
| **M3** | `feat/m3-payment-ticket-admin` | 实现模拟收银台与 HMAC 验签异步回调、CAS 防踩点支付竞态、`t_e_ticket` 电子票生成/作废/闸机核销、规则内退票与双端回补；运营排期/预热/对账/Outbox 重投接口；`TripWeaver` 联动接口 | 离线 `mvn test` 全绿（含“并发支付与超时关单互斥”、“退票后可重购”、“检票后不可退票”单测） |
| **M4** | `feat/m4-vue-frontend` | 构建 `pulse-ticket/frontend`（Vue 3 + TS + Tailwind）：完整游客购票端 + 运营与闸机监控端，配置 Vite 代理与前端生产构建 | `npm run build` 零错误通过，页面路由/组件/状态流完整联通后端 API |
| **M5** | `feat/m5-bench-sql-tuning` | 在 `@Profile("bench")` 下实现纯 DB 锁对照组、百万订单高速灌数器、深分页 `OFFSET` vs 延迟关联/游标接口，编写 `benchmark/generate_tokens.py` 与 JMeter `.jmx` | `mvn test` 全绿，验证非 `bench` Profile 下压测端点完全隔离不可访问 |
| **M6** | `feat/m6-deploy-benchmark-docs` | 补齐前后端 `Dockerfile`、`nginx.conf`、`docker-compose.full.yml`；配合本地容器（或实机环境）完成端到端联调、真实压测与百万级 `EXPLAIN` 实测，落盘 `docs/benchmark-report.md` 与完整 `README.md` | `mvn clean package` + `npm run build` 全绿，完整文档与真实实验指标交付 |

---

> 请审阅以上 V2 完整架构蓝图。如果有任何想调整的地方（例如前端风格/技术栈、角色权限、表结构或里程碑顺序），直接告诉我；确认无误后我将落盘蓝图文档并立即切出 `feat/m1-foundation-cache` 开始 **M1** 实现。