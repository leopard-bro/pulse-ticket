package com.pulseticket.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface SpotLikeMapper {

    int insertIgnore(@Param("spotId") Long spotId, @Param("userId") Long userId);

    int deleteBySpotAndUser(@Param("spotId") Long spotId, @Param("userId") Long userId);

    int countBySpotAndUser(@Param("spotId") Long spotId, @Param("userId") Long userId);

    List<Long> selectUserIdsBySpotId(@Param("spotId") Long spotId);

    long countBySpotId(@Param("spotId") Long spotId);
}
