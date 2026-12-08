package com.pulseticket.mapper;

import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.vo.StatusCountRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface TicketOrderMapper {

    int insert(TicketOrder order);

    TicketOrder selectByOrderNo(@Param("orderNo") Long orderNo);

    TicketOrder selectByOrderNoAndUserId(@Param("orderNo") Long orderNo, @Param("userId") Long userId);

    List<String> selectActiveIdCardHashesBySlotId(@Param("slotId") Long slotId);

    int countActiveBySlotAndIdCard(@Param("slotId") Long slotId, @Param("idCardHash") String idCardHash);

    int countActiveBySlotId(@Param("slotId") Long slotId);

    int casCloseTimeout(@Param("orderNo") Long orderNo, @Param("closedAt") LocalDateTime closedAt);

    int casMarkPaid(@Param("orderNo") Long orderNo, @Param("paidAt") LocalDateTime paidAt);

    int casMarkRefunded(@Param("orderNo") Long orderNo, @Param("closedAt") LocalDateTime closedAt);

    int casMarkCheckedIn(@Param("orderNo") Long orderNo);

    List<TicketOrder> selectUserOrders(@Param("userId") Long userId,
                                       @Param("status") Integer status,
                                       @Param("offset") int offset,
                                       @Param("limit") int limit);

    List<TicketOrder> selectUserOrdersByCursor(@Param("userId") Long userId,
                                               @Param("status") Integer status,
                                               @Param("cursorId") Long cursorId,
                                               @Param("limit") int limit);

    long countUserOrders(@Param("userId") Long userId, @Param("status") Integer status);

    long countTotalOrders();

    long countOrdersByStatus(@Param("status") int status);

    List<StatusCountRow> countGroupedByStatus();

    int countPaidOrCheckedInByUserAndSpot(@Param("userId") Long userId, @Param("spotId") Long spotId);
}
