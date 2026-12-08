package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.TransactionCommitHelper;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.domain.dto.CreateCommentRequest;
import com.pulseticket.domain.entity.SpotComment;
import com.pulseticket.domain.entity.User;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.CommentLikeToggleVO;
import com.pulseticket.domain.vo.SpotCommentPageVO;
import com.pulseticket.domain.vo.SpotCommentStatsRow;
import com.pulseticket.domain.vo.SpotCommentVO;
import com.pulseticket.domain.vo.SpotLikeToggleVO;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.infrastructure.cache.SpotLikeStore;
import com.pulseticket.mapper.SpotCommentMapper;
import com.pulseticket.mapper.SpotLikeMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SpotInteractionService {

    private final MultiLevelSpotCacheService spotCacheService;
    private final SpotLikeStore spotLikeStore;
    private final SpotLikeMapper spotLikeMapper;
    private final SpotCommentMapper spotCommentMapper;
    private final TicketOrderMapper ticketOrderMapper;
    private final UserMapper userMapper;

    public record SpotInteractionStats(long likeCount, boolean likedByMe, long commentCount, Double avgRating) {
    }

    public SpotInteractionStats getSpotStats(Long spotId, Long currentUserId) {
        long likeCount = spotLikeStore.countLikes(spotId, () -> spotLikeMapper.selectUserIdsBySpotId(spotId));
        boolean likedByMe = currentUserId != null
                && spotLikeStore.isLikedBy(spotId, currentUserId, () -> spotLikeMapper.selectUserIdsBySpotId(spotId));
        long commentCount = spotCommentMapper.countAllActiveBySpot(spotId);
        Double rawAvg = spotCommentMapper.selectAvgRatingBySpot(spotId);
        Double avgRating = rawAvg == null ? null : Math.round(rawAvg * 10.0) / 10.0;
        return new SpotInteractionStats(likeCount, likedByMe, commentCount, avgRating);
    }

    /**
     * Batch-loads interaction stats for a list of scenic spots (1 grouped SQL for comments/ratings
     * instead of 2*N queries).
     */
    public Map<Long, SpotInteractionStats> getSpotStatsBatch(Collection<Long> spotIds, Long currentUserId) {
        if (spotIds == null || spotIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, SpotCommentStatsRow> commentMap = spotCommentMapper.selectStatsBySpotIds(spotIds).stream()
                .collect(Collectors.toMap(SpotCommentStatsRow::getSpotId, Function.identity(), (a, b) -> a));

        Map<Long, SpotInteractionStats> result = new HashMap<>(spotIds.size());
        for (Long spotId : spotIds) {
            long likeCount = spotLikeStore.countLikes(spotId, () -> spotLikeMapper.selectUserIdsBySpotId(spotId));
            boolean likedByMe = currentUserId != null
                    && spotLikeStore.isLikedBy(spotId, currentUserId, () -> spotLikeMapper.selectUserIdsBySpotId(spotId));
            SpotCommentStatsRow row = commentMap.get(spotId);
            long commentCount = (row != null && row.getCommentCount() != null) ? row.getCommentCount() : 0L;
            Double rawAvg = row != null ? row.getAvgRating() : null;
            Double avgRating = rawAvg == null ? null : Math.round(rawAvg * 10.0) / 10.0;
            result.put(spotId, new SpotInteractionStats(likeCount, likedByMe, commentCount, avgRating));
        }
        return result;
    }

    /**
     * Persists the like toggle to MySQL inside the transaction first and synchronizes
     * the Redis Set strictly after commit so DB rollbacks can never diverge Redis.
     */
    @Transactional(rollbackFor = Exception.class)
    public SpotLikeToggleVO toggleSpotLike(Long spotId, Long userId) {
        ensureSpotActive(spotId);

        boolean existed = spotLikeMapper.countBySpotAndUser(spotId, userId) > 0;
        boolean likedNow;
        if (existed) {
            spotLikeMapper.deleteBySpotAndUser(spotId, userId);
            likedNow = false;
        } else {
            spotLikeMapper.insertIgnore(spotId, userId);
            likedNow = true;
        }

        long likeCount = spotLikeMapper.countBySpotId(spotId);
        boolean finalLiked = likedNow;
        TransactionCommitHelper.afterCommit(() -> spotLikeStore.syncLike(spotId, userId, finalLiked));

        return SpotLikeToggleVO.builder()
                .spotId(spotId)
                .liked(likedNow)
                .likeCount(likeCount)
                .build();
    }

    public SpotCommentPageVO listComments(Long spotId, String sort, int page, int size, AuthUser currentUser) {
        ensureSpotActive(spotId);

        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), 30);
        int offset = (safePage - 1) * safeSize;
        boolean sortByHot = "hot".equalsIgnoreCase(sort);

        long totalTopLevel = spotCommentMapper.countTopLevelBySpot(spotId);
        long totalAll = spotCommentMapper.countAllActiveBySpot(spotId);
        Double rawAvg = spotCommentMapper.selectAvgRatingBySpot(spotId);
        Double avgRating = rawAvg == null ? null : Math.round(rawAvg * 10.0) / 10.0;

        if (totalTopLevel == 0) {
            return SpotCommentPageVO.builder()
                    .total(0)
                    .totalWithReplies(0)
                    .page(safePage)
                    .size(safeSize)
                    .avgRating(avgRating)
                    .records(List.of())
                    .build();
        }

        List<SpotComment> topComments = spotCommentMapper.selectTopLevelBySpot(spotId, sortByHot, offset, safeSize);
        if (topComments.isEmpty()) {
            return SpotCommentPageVO.builder()
                    .total(totalTopLevel)
                    .totalWithReplies(totalAll)
                    .page(safePage)
                    .size(safeSize)
                    .avgRating(avgRating)
                    .records(List.of())
                    .build();
        }

        List<Long> parentIds = topComments.stream().map(SpotComment::getId).toList();
        List<SpotComment> allReplies = spotCommentMapper.selectRepliesByParentIds(parentIds);

        // Collect all involved userIds and commentIds for batch lookup
        Set<Long> userIds = new HashSet<>();
        List<Long> allCommentIds = new ArrayList<>(topComments.size() + allReplies.size());
        for (SpotComment c : topComments) {
            userIds.add(c.getUserId());
            allCommentIds.add(c.getId());
        }
        for (SpotComment r : allReplies) {
            userIds.add(r.getUserId());
            allCommentIds.add(r.getId());
        }

        Map<Long, User> userMap = userIds.isEmpty()
                ? Map.of()
                : userMapper.selectByIds(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a));

        Set<Long> likedIds = (currentUser == null || allCommentIds.isEmpty())
                ? Set.of()
                : new HashSet<>(spotCommentMapper.selectLikedCommentIds(currentUser.userId(), allCommentIds));

        Map<Long, List<SpotCommentVO>> repliesByParent = allReplies.stream()
                .collect(Collectors.groupingBy(
                        SpotComment::getParentId,
                        Collectors.mapping(r -> toVO(r, userMap.get(r.getUserId()), likedIds, currentUser, List.of()),
                                Collectors.toList())
                ));

        List<SpotCommentVO> records = topComments.stream()
                .map(c -> toVO(c, userMap.get(c.getUserId()), likedIds, currentUser,
                        repliesByParent.getOrDefault(c.getId(), List.of())))
                .toList();

        return SpotCommentPageVO.builder()
                .total(totalTopLevel)
                .totalWithReplies(totalAll)
                .page(safePage)
                .size(safeSize)
                .avgRating(avgRating)
                .records(records)
                .build();
    }

    @Transactional(rollbackFor = Exception.class)
    public SpotCommentVO createComment(Long spotId, AuthUser currentUser, CreateCommentRequest req) {
        ensureSpotActive(spotId);

        Long parentId = req.getParentId() == null ? 0L : req.getParentId();
        Long replyToUserId = null;
        String replyToNickname = "";
        int rating;

        if (parentId > 0L) {
            SpotComment parent = spotCommentMapper.selectActiveById(parentId);
            if (parent == null || !spotId.equals(parent.getSpotId())) {
                throw new BizException(ErrorCode.COMMENT_NOT_FOUND, "回复的目标评论不存在");
            }
            // Flatten replies to 2 levels max (attach under top-level root)
            if (parent.getParentId() != null && parent.getParentId() > 0L) {
                parentId = parent.getParentId();
            }
            replyToUserId = req.getReplyToUserId() != null ? req.getReplyToUserId() : parent.getUserId();
            User targetUser = userMapper.selectById(replyToUserId);
            replyToNickname = targetUser != null ? displayName(targetUser) : "";
            rating = 0;
        } else {
            parentId = 0L;
            rating = req.getRating() == null ? 5 : req.getRating();
        }

        // Server-side verified ticket holder badge check (cannot be spoofed by client)
        boolean verified = ticketOrderMapper.countPaidOrCheckedInByUserAndSpot(currentUser.userId(), spotId) > 0;

        SpotComment entity = SpotComment.builder()
                .spotId(spotId)
                .userId(currentUser.userId())
                .parentId(parentId)
                .replyToUserId(replyToUserId)
                .replyToNickname(replyToNickname)
                .rating(rating)
                .content(req.getContent().trim())
                .verifiedVisitor(verified ? 1 : 0)
                .likeCount(0)
                .status(1)
                .build();
        spotCommentMapper.insert(entity);

        SpotComment saved = spotCommentMapper.selectActiveById(entity.getId());
        User author = userMapper.selectById(currentUser.userId());
        return toVO(saved != null ? saved : entity, author, Set.of(), currentUser, List.of());
    }

    @Transactional(rollbackFor = Exception.class)
    public void deleteComment(Long spotId, Long commentId, AuthUser currentUser) {
        SpotComment target = spotCommentMapper.selectActiveById(commentId);
        if (target == null || !spotId.equals(target.getSpotId())) {
            throw new BizException(ErrorCode.COMMENT_NOT_FOUND);
        }
        boolean isOwner = target.getUserId().equals(currentUser.userId());
        boolean isAdmin = currentUser.role() == UserRole.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new BizException(ErrorCode.COMMENT_DELETE_FORBIDDEN);
        }
        spotCommentMapper.softDelete(commentId);
        if (Long.valueOf(0L).equals(target.getParentId())) {
            spotCommentMapper.softDeleteRepliesByParentId(commentId);
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public CommentLikeToggleVO toggleCommentLike(Long spotId, Long commentId, Long userId) {
        SpotComment target = spotCommentMapper.selectActiveById(commentId);
        if (target == null || !spotId.equals(target.getSpotId())) {
            throw new BizException(ErrorCode.COMMENT_NOT_FOUND);
        }

        boolean alreadyLiked = spotCommentMapper.countCommentLikeByUser(commentId, userId) > 0;
        boolean likedNow;
        if (alreadyLiked) {
            int deleted = spotCommentMapper.deleteCommentLike(commentId, userId);
            if (deleted > 0) {
                spotCommentMapper.decrementLikeCount(commentId);
            }
            likedNow = false;
        } else {
            int inserted = spotCommentMapper.insertCommentLike(commentId, userId);
            if (inserted > 0) {
                spotCommentMapper.incrementLikeCount(commentId);
            }
            likedNow = true;
        }

        SpotComment refreshed = spotCommentMapper.selectActiveById(commentId);
        int count = refreshed != null && refreshed.getLikeCount() != null ? refreshed.getLikeCount() : 0;
        return CommentLikeToggleVO.builder()
                .commentId(commentId)
                .liked(likedNow)
                .likeCount(count)
                .build();
    }

    private void ensureSpotActive(Long spotId) {
        spotCacheService.getSpotDetail(spotId)
                .orElseThrow(() -> new BizException(ErrorCode.SPOT_NOT_FOUND));
    }

    private SpotCommentVO toVO(SpotComment c,
                               User author,
                               Set<Long> likedIds,
                               AuthUser currentUser,
                               List<SpotCommentVO> replies) {
        boolean canDelete = currentUser != null
                && (currentUser.userId().equals(c.getUserId()) || currentUser.role() == UserRole.ADMIN);
        return SpotCommentVO.builder()
                .id(c.getId())
                .spotId(c.getSpotId())
                .userId(c.getUserId())
                .authorNickname(author != null ? displayName(author) : "脉票游客")
                .authorRole(author != null ? author.getRole() : UserRole.USER.name())
                .parentId(c.getParentId())
                .replyToNickname(c.getReplyToNickname())
                .rating(c.getRating())
                .content(c.getContent())
                .verifiedVisitor(Integer.valueOf(1).equals(c.getVerifiedVisitor()))
                .likeCount(c.getLikeCount() == null ? 0 : c.getLikeCount())
                .likedByMe(likedIds.contains(c.getId()))
                .canDelete(canDelete)
                .createdAt(c.getCreatedAt())
                .replies(replies)
                .build();
    }

    private String displayName(User u) {
        return (u.getNickname() != null && !u.getNickname().isBlank()) ? u.getNickname() : u.getUsername();
    }
}
