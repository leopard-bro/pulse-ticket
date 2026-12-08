package com.pulseticket.mapper;

import com.pulseticket.domain.entity.SpotComment;
import com.pulseticket.domain.vo.SpotCommentStatsRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

@Mapper
public interface SpotCommentMapper {

    int insert(SpotComment comment);

    SpotComment selectActiveById(@Param("id") Long id);

    List<SpotComment> selectTopLevelBySpot(@Param("spotId") Long spotId,
                                           @Param("sortByHot") boolean sortByHot,
                                           @Param("offset") int offset,
                                           @Param("limit") int limit);

    List<SpotComment> selectRepliesByParentIds(@Param("parentIds") List<Long> parentIds);

    long countTopLevelBySpot(@Param("spotId") Long spotId);

    long countAllActiveBySpot(@Param("spotId") Long spotId);

    long countAllActive();

    Double selectAvgRatingBySpot(@Param("spotId") Long spotId);

    List<SpotCommentStatsRow> selectStatsBySpotIds(@Param("spotIds") Collection<Long> spotIds);

    int softDelete(@Param("id") Long id);

    int softDeleteRepliesByParentId(@Param("parentId") Long parentId);

    int insertCommentLike(@Param("commentId") Long commentId, @Param("userId") Long userId);

    int deleteCommentLike(@Param("commentId") Long commentId, @Param("userId") Long userId);

    int countCommentLikeByUser(@Param("commentId") Long commentId, @Param("userId") Long userId);

    List<Long> selectLikedCommentIds(@Param("userId") Long userId, @Param("commentIds") List<Long> commentIds);

    int incrementLikeCount(@Param("id") Long id);

    int decrementLikeCount(@Param("id") Long id);
}
