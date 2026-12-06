package com.pulseticket.mapper;

import com.pulseticket.domain.entity.TicketSlot;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

@Mapper
public interface TicketSlotMapper {

    TicketSlot selectById(@Param("id") Long id);

    List<TicketSlot> selectByIds(@Param("ids") Collection<Long> ids);

    List<TicketSlot> selectBySpotAndDateRange(@Param("spotId") Long spotId,
                                              @Param("startDate") LocalDate startDate,
                                              @Param("endDate") LocalDate endDate);

    TicketSlot selectBySpotDateSlot(@Param("spotId") Long spotId,
                                    @Param("playDate") LocalDate playDate,
                                    @Param("timeSlot") Integer timeSlot);

    int insert(TicketSlot slot);

    int deductStock(@Param("slotId") Long slotId);

    int restoreStock(@Param("slotId") Long slotId);
}
