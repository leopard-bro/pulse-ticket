package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.RateLimit;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.CreateCommentRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.CommentLikeToggleVO;
import com.pulseticket.domain.vo.SpotCommentPageVO;
import com.pulseticket.domain.vo.SpotCommentVO;
import com.pulseticket.domain.vo.SpotLikeToggleVO;
import com.pulseticket.service.SpotInteractionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = "景点点赞与游客评论区")
@RestController
@RequestMapping("/api/v1/spots/{spotId}")
@RequiredArgsConstructor
public class SpotInteractionController {

    private final SpotInteractionService interactionService;

    @Operation(summary = "景点点赞 / 取消点赞（Redis Lua 原子切换 + DB 持久化）")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @RateLimit(scope = "spot-like", limit = 30, windowSeconds = 10)
    @PostMapping("/like")
    public ApiResult<SpotLikeToggleVO> toggleSpotLike(@PathVariable Long spotId) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(interactionService.toggleSpotLike(spotId, userId));
    }

    @Operation(summary = "分页查询景点评论与二级回复（支持 latest 最新 / hot 最热排序）")
    @GetMapping("/comments")
    public ApiResult<SpotCommentPageVO> listComments(
            @PathVariable Long spotId,
            @RequestParam(defaultValue = "latest") String sort,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        AuthUser current = AuthContext.get();
        return ApiResult.ok(interactionService.listComments(spotId, sort, page, size, current));
    }

    @Operation(summary = "发表景点评分点评或二级回复（自动核验已购票游客认证徽章）")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @RateLimit(scope = "spot-comment", limit = 5, windowSeconds = 30)
    @PostMapping("/comments")
    public ApiResult<SpotCommentVO> createComment(
            @PathVariable Long spotId,
            @Valid @RequestBody CreateCommentRequest request) {
        AuthUser current = AuthContext.require();
        return ApiResult.ok(interactionService.createComment(spotId, current, request));
    }

    @Operation(summary = "软删除评论（仅评论作者或管理员可操作）")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @DeleteMapping("/comments/{commentId}")
    public ApiResult<Void> deleteComment(@PathVariable Long spotId, @PathVariable Long commentId) {
        AuthUser current = AuthContext.require();
        interactionService.deleteComment(spotId, commentId, current);
        return ApiResult.ok();
    }

    @Operation(summary = "单条评论点赞 / 取消点赞")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @RateLimit(scope = "comment-like", limit = 30, windowSeconds = 10)
    @PostMapping("/comments/{commentId}/like")
    public ApiResult<CommentLikeToggleVO> toggleCommentLike(
            @PathVariable Long spotId,
            @PathVariable Long commentId) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(interactionService.toggleCommentLike(spotId, commentId, userId));
    }
}
