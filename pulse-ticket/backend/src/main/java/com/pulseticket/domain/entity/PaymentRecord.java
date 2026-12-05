package com.pulseticket.domain.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentRecord {
    private Long id;
    private Long payNo;
    private Long orderNo;
    private Long userId;
    private String channel;
    private BigDecimal amount;
    private Integer payStatus;
    private String thirdPartyTradeNo;
    private String callbackPayload;
    private LocalDateTime paidAt;
    private LocalDateTime refundedAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
