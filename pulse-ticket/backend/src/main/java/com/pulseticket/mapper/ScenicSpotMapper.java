package com.pulseticket.mapper;

import com.pulseticket.domain.entity.ScenicSpot;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

@Mapper
public interface ScenicSpotMapper {

    ScenicSpot selectById(@Param("id") Long id);

    List<ScenicSpot> selectByIds(@Param("ids") Collection<Long> ids);

    List<ScenicSpot> selectActiveList(@Param("city") String city, @Param("keyword") String keyword);

    List<ScenicSpot> selectAllForAdmin();

    List<Long> selectAllActiveIds();

    int insert(ScenicSpot spot);

    int update(ScenicSpot spot);
}
