package com.pulseticket.domain.vo;

import lombok.Data;

@Data
public class SpotCommentStatsRow {
    private Long spotId;
    private Long commentCount;
    private Double avgRating;
}
