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
public class SlotAvailabilityVO {
    private Long slotId;
    private Long spotId;
    private LocalDate playDate;
    private Integer timeSlot;
    private String timeSlotLabel;
    private LocalDateTime saleStartTime;
    private Integer totalStock;
    private Integer availableStock;
    private BigDecimal price;
    private Integer saleStatus;
    private boolean bookable;
}
