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
public class TicketOrder {
    private Long id;
    private Long orderNo;
    private Long userId;
    private Long spotId;
    private Long slotId;
    private Long visitorId;
    private String visitorName;
    private String idCardHash;
    private BigDecimal payAmount;
    private Integer status;
    private LocalDateTime expireAt;
    private LocalDateTime createdAt;
    private LocalDateTime paidAt;
    private LocalDateTime closedAt;
}
