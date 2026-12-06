-- PulseTicket V3: Scenic Spot Likes & Comment Section (MySQL 8.0)

-- 10. 景点点赞关系表
CREATE TABLE IF NOT EXISTS t_spot_like (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '点赞记录ID',
    spot_id    BIGINT   NOT NULL COMMENT '景区ID',
    user_id    BIGINT   NOT NULL COMMENT '用户ID',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_spot_user (spot_id, user_id),
    KEY idx_user_spot (user_id, spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='景点点赞关系表';

-- 11. 景点评论与回复表
CREATE TABLE IF NOT EXISTS t_spot_comment (
    id                BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '评论主键',
    spot_id           BIGINT        NOT NULL COMMENT '景区ID',
    user_id           BIGINT        NOT NULL COMMENT '评论用户ID',
    parent_id         BIGINT        NOT NULL DEFAULT 0 COMMENT '父评论ID（0表示一级评论）',
    reply_to_user_id  BIGINT        NULL COMMENT '被回复用户ID',
    reply_to_nickname VARCHAR(64)   NOT NULL DEFAULT '' COMMENT '被回复人昵称快照',
    rating            TINYINT       NOT NULL DEFAULT 5 COMMENT '评分1-5（回复为0）',
    content           VARCHAR(1000) NOT NULL COMMENT '评论内容',
    verified_visitor  TINYINT       NOT NULL DEFAULT 0 COMMENT '是否已购票/核销游客：1是 0否',
    like_count        INT           NOT NULL DEFAULT 0 COMMENT '评论点赞数',
    status            TINYINT       NOT NULL DEFAULT 1 COMMENT '1正常 0已删除',
    created_at        DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at        DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    KEY idx_spot_parent_ctime (spot_id, status, parent_id, created_at DESC),
    KEY idx_spot_parent_likes (spot_id, status, parent_id, like_count DESC, created_at DESC),
    KEY idx_parent_ctime (parent_id, status, created_at ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='景点评论与回复表';

-- 12. 评论点赞关系表
CREATE TABLE IF NOT EXISTS t_comment_like (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '点赞记录ID',
    comment_id BIGINT   NOT NULL COMMENT '评论ID',
    user_id    BIGINT   NOT NULL COMMENT '用户ID',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_comment_user (comment_id, user_id),
    KEY idx_user_comment (user_id, comment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='评论点赞关系表';
