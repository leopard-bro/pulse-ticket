package com.pulseticket.domain.entity;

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
public class TicketSlot {
    private Long id;
    private Long spotId;
    private LocalDate playDate;
    private Integer timeSlot;
    private LocalDateTime saleStartTime;
    private Integer totalStock;
    private Integer availableStock;
    private BigDecimal price;
    private Integer saleStatus;
    private Integer version;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
