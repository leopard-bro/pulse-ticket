package com.pulseticket.mapper;

import com.pulseticket.domain.entity.TicketOrder;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface BenchOrderMapper {

    List<TicketOrder> selectLegacyDeepPage(@Param("slotId") Long slotId,
                                           @Param("offset") int offset,
                                           @Param("limit") int limit);

    List<TicketOrder> selectDeferredJoinDeepPage(@Param("slotId") Long slotId,
                                                 @Param("offset") int offset,
                                                 @Param("limit") int limit);

    List<TicketOrder> selectCursorDeepPage(@Param("slotId") Long slotId,
                                           @Param("lastId") long lastId,
                                           @Param("limit") int limit);
}
