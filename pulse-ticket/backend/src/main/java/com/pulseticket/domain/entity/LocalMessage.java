package com.pulseticket.domain.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LocalMessage {
    public static final int STATUS_PENDING = 0;
    public static final int STATUS_CONFIRMED = 1;
    public static final int STATUS_FAILED = 2;

    private String msgId;
    private String bizType;
    private String exchangeName;
    private String routingKey;
    private String payloadJson;
    private Integer status;
    private Integer retryCount;
    private LocalDateTime nextRetryTime;
    private String errorReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
