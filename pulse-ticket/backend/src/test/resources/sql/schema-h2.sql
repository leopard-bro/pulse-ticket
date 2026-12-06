DROP TABLE IF EXISTS t_comment_like;
DROP TABLE IF EXISTS t_spot_comment;
DROP TABLE IF EXISTS t_spot_like;
DROP TABLE IF EXISTS t_stock_reconcile_log;
DROP TABLE IF EXISTS t_local_message;
DROP TABLE IF EXISTS t_e_ticket;
DROP TABLE IF EXISTS t_payment_record;
DROP TABLE IF EXISTS t_ticket_order;
DROP TABLE IF EXISTS t_ticket_slot;
DROP TABLE IF EXISTS t_scenic_spot;
DROP TABLE IF EXISTS t_visitor;
DROP TABLE IF EXISTS t_user;

CREATE TABLE t_user (
    id            BIGINT PRIMARY KEY AUTO_INCREMENT,
    username      VARCHAR(64)  NOT NULL,
    phone         VARCHAR(20)  NOT NULL DEFAULT '',
    password_hash VARCHAR(128) NOT NULL,
    nickname      VARCHAR(64)  NOT NULL DEFAULT '',
    role          VARCHAR(16)  NOT NULL DEFAULT 'USER',
    status        TINYINT      NOT NULL DEFAULT 1,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_username UNIQUE (username)
);

CREATE TABLE t_visitor (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id        BIGINT       NOT NULL,
    real_name      VARCHAR(64)  NOT NULL,
    id_card_masked VARCHAR(32)  NOT NULL,
    id_card_hash   CHAR(64)     NOT NULL,
    phone_masked   VARCHAR(32)  NOT NULL DEFAULT '',
    is_default     TINYINT      NOT NULL DEFAULT 0,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_user_idcard UNIQUE (user_id, id_card_hash)
);

CREATE TABLE t_scenic_spot (
    id                    BIGINT PRIMARY KEY AUTO_INCREMENT,
    code                  VARCHAR(32)    NOT NULL,
    name                  VARCHAR(128)   NOT NULL,
    city                  VARCHAR(64)    NOT NULL,
    address               VARCHAR(256)   NOT NULL DEFAULT '',
    cover_url             VARCHAR(512)   NOT NULL DEFAULT '',
    summary               VARCHAR(1000)  NOT NULL DEFAULT '',
    open_hours            VARCHAR(64)    NOT NULL DEFAULT '08:30-17:00',
    closed_days           VARCHAR(32)    NOT NULL DEFAULT '',
    base_price            DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    refund_deadline_hours INT            NOT NULL DEFAULT 2,
    status                TINYINT        NOT NULL DEFAULT 1,
    created_at            TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_spot_code UNIQUE (code)
);

CREATE TABLE t_ticket_slot (
    id              BIGINT PRIMARY KEY AUTO_INCREMENT,
    spot_id         BIGINT         NOT NULL,
    play_date       DATE           NOT NULL,
    time_slot       TINYINT        NOT NULL,
    sale_start_time TIMESTAMP      NOT NULL,
    total_stock     INT            NOT NULL,
    available_stock INT            NOT NULL,
    price           DECIMAL(10, 2) NOT NULL,
    sale_status     TINYINT        NOT NULL DEFAULT 1,
    version         INT            NOT NULL DEFAULT 0,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_spot_date_slot UNIQUE (spot_id, play_date, time_slot)
);

CREATE TABLE t_ticket_order (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_no       BIGINT         NOT NULL,
    user_id        BIGINT         NOT NULL,
    spot_id        BIGINT         NOT NULL,
    slot_id        BIGINT         NOT NULL,
    visitor_id     BIGINT         NOT NULL,
    visitor_name   VARCHAR(64)    NOT NULL,
    id_card_hash   CHAR(64)       NOT NULL,
    pay_amount     DECIMAL(10, 2) NOT NULL,
    status         TINYINT        NOT NULL DEFAULT 0,
    expire_at      TIMESTAMP      NOT NULL,
    created_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at        TIMESTAMP      NULL,
    closed_at      TIMESTAMP      NULL,
    CONSTRAINT uk_order_no UNIQUE (order_no)
);

CREATE INDEX idx_user_id_desc ON t_ticket_order (user_id, id);
CREATE INDEX idx_user_status_id_desc ON t_ticket_order (user_id, status, id);

CREATE TABLE t_payment_record (
    id                   BIGINT PRIMARY KEY AUTO_INCREMENT,
    pay_no               BIGINT         NOT NULL,
    order_no             BIGINT         NOT NULL,
    user_id              BIGINT         NOT NULL,
    channel              VARCHAR(32)    NOT NULL,
    amount               DECIMAL(10, 2) NOT NULL,
    pay_status           TINYINT        NOT NULL DEFAULT 0,
    third_party_trade_no VARCHAR(64)    NOT NULL DEFAULT '',
    callback_payload     CLOB           NULL,
    paid_at              TIMESTAMP      NULL,
    refunded_at          TIMESTAMP      NULL,
    created_at           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_pay_no UNIQUE (pay_no)
);

CREATE TABLE t_e_ticket (
    id             BIGINT PRIMARY KEY AUTO_INCREMENT,
    ticket_code    VARCHAR(40)  NOT NULL,
    order_no       BIGINT       NOT NULL,
    user_id        BIGINT       NOT NULL,
    spot_id        BIGINT       NOT NULL,
    slot_id        BIGINT       NOT NULL,
    visitor_name   VARCHAR(64)  NOT NULL,
    id_card_masked VARCHAR(32)  NOT NULL,
    play_date      DATE         NOT NULL,
    time_slot      TINYINT      NOT NULL,
    ticket_status  TINYINT      NOT NULL DEFAULT 0,
    checked_in_at  TIMESTAMP    NULL,
    checked_in_by  VARCHAR(64)  NOT NULL DEFAULT '',
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_ticket_code UNIQUE (ticket_code),
    CONSTRAINT uk_ticket_order_no UNIQUE (order_no)
);

CREATE TABLE t_local_message (
    msg_id          VARCHAR(64)  PRIMARY KEY,
    biz_type        VARCHAR(32)  NOT NULL DEFAULT 'ORDER_CREATE',
    exchange_name   VARCHAR(128) NOT NULL,
    routing_key     VARCHAR(128) NOT NULL,
    payload_json    CLOB         NOT NULL,
    status          TINYINT      NOT NULL DEFAULT 0,
    retry_count     INT          NOT NULL DEFAULT 0,
    next_retry_time TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    error_reason    VARCHAR(256) NOT NULL DEFAULT '',
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE t_stock_reconcile_log (
    id                 BIGINT PRIMARY KEY AUTO_INCREMENT,
    slot_id            BIGINT       NOT NULL,
    total_stock        INT          NOT NULL,
    mysql_available    INT          NOT NULL,
    redis_available    INT          NULL,
    active_order_count INT          NOT NULL,
    consistent         TINYINT      NOT NULL,
    detail             VARCHAR(256) NOT NULL DEFAULT '',
    operator           VARCHAR(64)  NOT NULL DEFAULT 'SYSTEM',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE t_spot_like (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    spot_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_spot_user UNIQUE (spot_id, user_id)
);

CREATE TABLE t_spot_comment (
    id                BIGINT PRIMARY KEY AUTO_INCREMENT,
    spot_id           BIGINT        NOT NULL,
    user_id           BIGINT        NOT NULL,
    parent_id         BIGINT        NOT NULL DEFAULT 0,
    reply_to_user_id  BIGINT        NULL,
    reply_to_nickname VARCHAR(64)   NOT NULL DEFAULT '',
    rating            TINYINT       NOT NULL DEFAULT 5,
    content           VARCHAR(1000) NOT NULL,
    verified_visitor  TINYINT       NOT NULL DEFAULT 0,
    like_count        INT           NOT NULL DEFAULT 0,
    status            TINYINT       NOT NULL DEFAULT 1,
    created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE t_comment_like (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    comment_id BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_comment_user UNIQUE (comment_id, user_id)
);
