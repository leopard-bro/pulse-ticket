package com.pulseticket.mapper;

import com.pulseticket.domain.entity.StockReconcileLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface StockReconcileLogMapper {

    int insert(StockReconcileLog log);

    List<StockReconcileLog> selectRecent(@Param("slotId") Long slotId, @Param("limit") int limit);
}
