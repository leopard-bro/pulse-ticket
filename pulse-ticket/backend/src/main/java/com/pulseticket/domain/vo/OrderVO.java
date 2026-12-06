package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderVO {
    private String orderNo;
    private Long spotId;
    private String spotName;
    private Long slotId;
    private LocalDate playDate;
    private Integer timeSlot;
    private String timeSlotLabel;
    private Long visitorId;
    private String visitorName;
    private BigDecimal payAmount;
    private Integer status;
    private String statusLabel;
    private LocalDateTime expireAt;
    private LocalDateTime createdAt;
    private LocalDateTime paidAt;
    private LocalDateTime closedAt;
    private boolean virtualTourEnabled;
}
