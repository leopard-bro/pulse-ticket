package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SpotCommentPageVO {
    private long total;
    private long totalWithReplies;
    private int page;
    private int size;
    private Double avgRating;
    private List<SpotCommentVO> records;
}
