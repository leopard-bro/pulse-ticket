package com.pulseticket.domain.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateCommentRequest {

    /**
     * 0 or null = top-level review; >0 = reply under that top-level comment
     */
    private Long parentId = 0L;

    /**
     * Optional target user when replying inside a thread
     */
    private Long replyToUserId;

    /**
     * 1-5 star rating (required for top-level review; ignored / set to 0 for replies)
     */
    @Min(value = 1, message = "评分需在 1-5 星之间")
    @Max(value = 5, message = "评分需在 1-5 星之间")
    private Integer rating = 5;

    @NotBlank(message = "评论内容不能为空")
    @Size(min = 1, max = 500, message = "评论内容长度需在 1-500 字之间")
    private String content;
}
