package com.pulseticket.mapper;

import com.pulseticket.domain.entity.ETicket;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface ETicketMapper {

    int insert(ETicket ticket);

    ETicket selectByTicketCode(@Param("ticketCode") String ticketCode);

    ETicket selectByOrderNo(@Param("orderNo") Long orderNo);

    List<ETicket> selectByUserId(@Param("userId") Long userId, @Param("ticketStatus") Integer ticketStatus);

    ETicket selectLatestValidByUserAndSpot(@Param("userId") Long userId, @Param("spotId") Long spotId);

    List<Long> selectValidSpotIdsByUserId(@Param("userId") Long userId);

    int casCheckIn(@Param("ticketCode") String ticketCode,
                   @Param("checkedInAt") LocalDateTime checkedInAt,
                   @Param("checkedInBy") String checkedInBy);

    int casVoidByOrderNo(@Param("orderNo") Long orderNo);
}
