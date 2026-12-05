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
public class StockReconcileLog {
    private Long id;
    private Long slotId;
    private Integer totalStock;
    private Integer mysqlAvailable;
    private Integer redisAvailable;
    private Integer activeOrderCount;
    private Integer consistent;
    private String detail;
    private String operator;
    private LocalDateTime createdAt;
}
