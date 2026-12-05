package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

/**
 * Lightweight availability contract designed for TripWeaver multi-agent itinerary planner.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TripAvailabilityVO {
    private Long spotId;
    private String spotCode;
    private String spotName;
    private String city;
    private String openHours;
    private String closedDays;
    private BigDecimal basePrice;
    private List<SlotAvailabilityVO> slots;
}
