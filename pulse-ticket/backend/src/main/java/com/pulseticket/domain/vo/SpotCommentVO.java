package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SpotCommentVO {
    private Long id;
    private Long spotId;
    private Long userId;
    private String authorNickname;
    private String authorRole;
    private Long parentId;
    private String replyToNickname;
    private Integer rating;
    private String content;
    private boolean verifiedVisitor;
    private int likeCount;
    private boolean likedByMe;
    private boolean canDelete;
    private LocalDateTime createdAt;
    private List<SpotCommentVO> replies;
}
