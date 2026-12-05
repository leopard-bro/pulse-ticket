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
public class ScenicSpot {
    private Long id;
    private String code;
    private String name;
    private String city;
    private String address;
    private String coverUrl;
    private String summary;
    private String openHours;
    private String closedDays;
    private BigDecimal basePrice;
    private Integer refundDeadlineHours;
    private Integer status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
