package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SpotDetailVO {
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
    private long likeCount;
    private boolean likedByMe;
    private long commentCount;
    private Double avgRating;
    private boolean virtualTourEnabled;
    private boolean hasValidTicket;
}
