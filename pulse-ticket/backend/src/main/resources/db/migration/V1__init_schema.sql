-- PulseTicket V2 Core Schema (MySQL 8.0)

-- 1. 系统账号表
CREATE TABLE IF NOT EXISTS t_user (
    id            BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '用户主键',
    username      VARCHAR(64)  NOT NULL COMMENT '登录用户名',
    phone         VARCHAR(20)  NOT NULL DEFAULT '' COMMENT '手机号',
    password_hash VARCHAR(128) NOT NULL COMMENT 'BCrypt 密码哈希',
    nickname      VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '展示昵称',
    role          VARCHAR(16)  NOT NULL DEFAULT 'USER' COMMENT '角色：USER / ADMIN / GATE_STAFF',
    status        TINYINT      NOT NULL DEFAULT 1 COMMENT '状态：1正常 0禁用',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_username (username),
    KEY idx_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='系统账号表';

-- 2. 常用实名出行人/观演人表
CREATE TABLE IF NOT EXISTS t_visitor (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '出行人主键',
    user_id        BIGINT       NOT NULL COMMENT '所属账号ID',
    real_name      VARCHAR(64)  NOT NULL COMMENT '真实姓名',
    id_card_masked VARCHAR(32)  NOT NULL COMMENT '脱敏证件号（如 1101**********1234）',
    id_card_hash   CHAR(64)     NOT NULL COMMENT '实名证件号加盐 SHA-256 摘要（用于一人一票判重）',
    phone_masked   VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '脱敏手机号',
    is_default     TINYINT      NOT NULL DEFAULT 0 COMMENT '是否默认出行人：1是 0否',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_user_idcard (user_id, id_card_hash),
    KEY idx_user_default (user_id, is_default)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='常用实名出行人表';

-- 3. 文旅景区基础表（高频读场景，走 Bloom + Caffeine + Redis）
CREATE TABLE IF NOT EXISTS t_scenic_spot (
    id                    BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '景区ID',
    code                  VARCHAR(32)    NOT NULL COMMENT '景区唯一编码（如 PALACE_MUSEUM）',
    name                  VARCHAR(128)   NOT NULL COMMENT '景区名称',
    city                  VARCHAR(64)    NOT NULL COMMENT '所属城市',
    address               VARCHAR(256)   NOT NULL DEFAULT '' COMMENT '详细地址',
    cover_url             VARCHAR(512)   NOT NULL DEFAULT '' COMMENT '封面图URL',
    summary               VARCHAR(1000)  NOT NULL DEFAULT '' COMMENT '简介与预约须知',
    open_hours            VARCHAR(64)    NOT NULL DEFAULT '08:30-17:00' COMMENT '开放时段说明',
    closed_days           VARCHAR(32)    NOT NULL DEFAULT '' COMMENT '闭馆星期（1-7逗号分隔，如 1 代表周一闭馆，与 TripWeaver 对齐）',
    base_price            DECIMAL(10, 2) NOT NULL DEFAULT 0.00 COMMENT '基础票价',
    refund_deadline_hours INT            NOT NULL DEFAULT 2 COMMENT '游览日开场前可退票截止小时数',
    status                TINYINT        NOT NULL DEFAULT 1 COMMENT '状态：1开放 0下架',
    created_at            DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_spot_code (code),
    KEY idx_city_status (city, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='文旅景区基础信息表';

-- 4. 景区日期分时票池库存表
CREATE TABLE IF NOT EXISTS t_ticket_slot (
    id              BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '场次ID',
    spot_id         BIGINT         NOT NULL COMMENT '景区ID',
    play_date       DATE           NOT NULL COMMENT '游览日期',
    time_slot       TINYINT        NOT NULL COMMENT '时段：1上午场(08:30-12:00) 2下午场(12:30-16:30)',
    sale_start_time DATETIME       NOT NULL COMMENT '开售放票时间',
    total_stock     INT            NOT NULL COMMENT '总放票量',
    available_stock INT            NOT NULL COMMENT '当前可用余票',
    price           DECIMAL(10, 2) NOT NULL COMMENT '场次售价',
    sale_status     TINYINT        NOT NULL DEFAULT 1 COMMENT '0未开售 1抢票中 2已停售',
    version         INT            NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
    created_at      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_spot_date_slot (spot_id, play_date, time_slot),
    KEY idx_spot_date_status (spot_id, play_date, sale_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='分时票池库存表';

-- 5. 票务订单表（状态机 + 虚拟列防活跃重单 + 百万级慢SQL调优主表）
CREATE TABLE IF NOT EXISTS t_ticket_order (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '物理自增主键',
    order_no       BIGINT         NOT NULL COMMENT '雪花算法全局唯一订单号',
    user_id        BIGINT         NOT NULL COMMENT '下单账号ID',
    spot_id        BIGINT         NOT NULL COMMENT '冗余景区ID',
    slot_id        BIGINT         NOT NULL COMMENT '场次ID',
    visitor_id     BIGINT         NOT NULL COMMENT '实名出行人ID',
    visitor_name   VARCHAR(64)    NOT NULL COMMENT '冗余出行人姓名',
    id_card_hash   CHAR(64)       NOT NULL COMMENT '出行人证件号加盐摘要',
    pay_amount     DECIMAL(10, 2) NOT NULL COMMENT '应付金额',
    status         TINYINT        NOT NULL DEFAULT 0 COMMENT '0待支付 1已出票 2超时关闭 3已退票 4已核销',
    active_slot_id BIGINT GENERATED ALWAYS AS (IF(status IN (0, 1, 4), slot_id, NULL)) VIRTUAL COMMENT '活跃状态场次虚拟列（退票/关单后自动置NULL允许重购）',
    expire_at      DATETIME(3)    NOT NULL COMMENT '支付截止时间',
    created_at     DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '下单时间',
    paid_at        DATETIME(3)    NULL COMMENT '支付时间',
    closed_at      DATETIME(3)    NULL COMMENT '关单/退票时间',
    UNIQUE KEY uk_order_no (order_no),
    UNIQUE KEY uk_active_order (active_slot_id, id_card_hash),
    KEY idx_user_status_ctime (user_id, status, created_at DESC, order_no, spot_id, slot_id, pay_amount),
    KEY idx_slot_status_id (slot_id, status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='票务订单表';

-- 6. 模拟支付与退款流水表
CREATE TABLE IF NOT EXISTS t_payment_record (
    id                   BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '支付记录ID',
    pay_no               BIGINT         NOT NULL COMMENT '平台支付流水号（雪花ID）',
    order_no             BIGINT         NOT NULL COMMENT '关联订单号',
    user_id              BIGINT         NOT NULL COMMENT '用户ID',
    channel              VARCHAR(32)    NOT NULL COMMENT '支付渠道：MOCK_ALIPAY / MOCK_WECHAT',
    amount               DECIMAL(10, 2) NOT NULL COMMENT '支付金额',
    pay_status           TINYINT        NOT NULL DEFAULT 0 COMMENT '0待支付 1支付成功 2支付失败 3已退款',
    third_party_trade_no VARCHAR(64)    NOT NULL DEFAULT '' COMMENT '第三方交易号',
    callback_payload     TEXT           NULL COMMENT '异步回调报文摘要',
    paid_at              DATETIME(3)    NULL COMMENT '支付成功时间',
    refunded_at          DATETIME(3)    NULL COMMENT '退款时间',
    created_at           DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at           DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY uk_pay_no (pay_no),
    KEY idx_order_no (order_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='模拟支付与退款流水表';

-- 7. 电子门票与核销凭证表
CREATE TABLE IF NOT EXISTS t_e_ticket (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '电子票ID',
    ticket_code    VARCHAR(40)  NOT NULL COMMENT '唯一核销码/二维码凭证（如 PT2026...）',
    order_no       BIGINT       NOT NULL COMMENT '关联订单号',
    user_id        BIGINT       NOT NULL COMMENT '持票账号ID',
    spot_id        BIGINT       NOT NULL COMMENT '景区ID',
    slot_id        BIGINT       NOT NULL COMMENT '场次ID',
    visitor_name   VARCHAR(64)  NOT NULL COMMENT '实名出行人姓名',
    id_card_masked VARCHAR(32)  NOT NULL COMMENT '脱敏证件号',
    play_date      DATE         NOT NULL COMMENT '游览日期',
    time_slot      TINYINT      NOT NULL COMMENT '时段：1上午 2下午',
    ticket_status  TINYINT      NOT NULL DEFAULT 0 COMMENT '0待核销 1已核销 2已作废',
    checked_in_at  DATETIME(3)  NULL COMMENT '核销入园时间',
    checked_in_by  VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '检票员账号',
    created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY uk_ticket_code (ticket_code),
    UNIQUE KEY uk_ticket_order_no (order_no),
    KEY idx_user_status (user_id, ticket_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='电子门票与核销表';

-- 8. 本地消息发件箱表（RabbitMQ 可靠投递闭环）
CREATE TABLE IF NOT EXISTS t_local_message (
    msg_id          VARCHAR(64)  PRIMARY KEY COMMENT '全局消息ID',
    biz_type        VARCHAR(32)  NOT NULL DEFAULT 'ORDER_CREATE' COMMENT '业务类型',
    exchange_name   VARCHAR(128) NOT NULL COMMENT '目标交换机',
    routing_key     VARCHAR(128) NOT NULL COMMENT '路由键',
    payload_json    TEXT         NOT NULL COMMENT 'JSON 消息体',
    status          TINYINT      NOT NULL DEFAULT 0 COMMENT '0待确认/待重试 1已确认 2超过重试上限待人工介入',
    retry_count     INT          NOT NULL DEFAULT 0 COMMENT '已重试次数',
    next_retry_time DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '下次补偿扫描时间',
    error_reason    VARCHAR(256) NOT NULL DEFAULT '' COMMENT '最近一次失败原因',
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_status_next_retry (status, next_retry_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='可靠消息本地发件箱表';

-- 9. 库存双向对账日志表
CREATE TABLE IF NOT EXISTS t_stock_reconcile_log (
    id                 BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '对账记录ID',
    slot_id            BIGINT       NOT NULL COMMENT '场次ID',
    total_stock        INT          NOT NULL COMMENT '场次总放票量',
    mysql_available    INT          NOT NULL COMMENT 'MySQL 当前可用余票',
    redis_available    INT          NULL COMMENT 'Redis 当前可用余票（未预热时为空）',
    active_order_count INT          NOT NULL COMMENT 'DB 有效订单数(status IN 0,1,4)',
    consistent         TINYINT      NOT NULL COMMENT '是否完全一致：1一致 0异常',
    detail             VARCHAR(256) NOT NULL DEFAULT '' COMMENT '对账结论明细',
    operator           VARCHAR(64)  NOT NULL DEFAULT 'SYSTEM' COMMENT '触发人',
    created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_slot_created (slot_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='库存双向对账审计表';
