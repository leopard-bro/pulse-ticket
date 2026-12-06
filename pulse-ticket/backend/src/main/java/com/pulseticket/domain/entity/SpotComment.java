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
public class SpotComment {
    private Long id;
    private Long spotId;
    private Long userId;
    private Long parentId;
    private Long replyToUserId;
    private String replyToNickname;
    private Integer rating;
    private String content;
    private Integer verifiedVisitor;
    private Integer likeCount;
    private Integer status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
