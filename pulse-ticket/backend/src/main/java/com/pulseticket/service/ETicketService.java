package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.domain.entity.ETicket;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.enums.TicketStatus;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.domain.vo.ETicketVO;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.ScenicSpotMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ETicketService {

    private final ETicketMapper eTicketMapper;
    private final TicketOrderMapper ticketOrderMapper;
    private final ScenicSpotMapper scenicSpotMapper;

    public List<ETicketVO> listMyTickets(Long userId, Integer status) {
        List<ETicket> tickets = eTicketMapper.selectByUserId(userId, status);
        if (tickets.isEmpty()) {
            return List.of();
        }
        Set<Long> spotIds = tickets.stream()
                .map(ETicket::getSpotId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, ScenicSpot> spotMap = spotIds.isEmpty()
                ? Map.of()
                : scenicSpotMapper.selectByIds(spotIds).stream()
                .collect(Collectors.toMap(ScenicSpot::getId, Function.identity(), (a, b) -> a));

        return tickets.stream()
                .map(t -> toVO(t, spotMap.get(t.getSpotId())))
                .toList();
    }

    public ETicketVO inspectTicket(String ticketCode) {
        ETicket ticket = eTicketMapper.selectByTicketCode(ticketCode.trim());
        if (ticket == null) {
            throw new BizException(ErrorCode.TICKET_NOT_FOUND);
        }
        ScenicSpot spot = scenicSpotMapper.selectById(ticket.getSpotId());
        return toVO(ticket, spot);
    }

    @Transactional(rollbackFor = Exception.class)
    public ETicketVO checkIn(String ticketCode, String operatorUsername) {
        String code = ticketCode.trim();
        ETicket ticket = eTicketMapper.selectByTicketCode(code);
        if (ticket == null) {
            throw new BizException(ErrorCode.TICKET_NOT_FOUND);
        }
        if (!Integer.valueOf(TicketStatus.UNUSED.getCode()).equals(ticket.getTicketStatus())) {
            throw new BizException(ErrorCode.TICKET_STATE_INVALID,
                    "当前门票状态为【" + TicketStatus.labelOf(ticket.getTicketStatus()) + "】，无法重复核销");
        }

        LocalDateTime now = LocalDateTime.now();
        int ticketUpdated = eTicketMapper.casCheckIn(code, now, operatorUsername);
        if (ticketUpdated == 0) {
            throw new BizException(ErrorCode.TICKET_STATE_INVALID, "门票已被核销或作废");
        }

        // Synchronize order status PAID (1) -> CHECKED_IN (4) via CAS to guard against concurrent refund
        int orderUpdated = ticketOrderMapper.casMarkCheckedIn(ticket.getOrderNo());
        if (orderUpdated == 0) {
            throw new BizException(ErrorCode.TICKET_STATE_INVALID, "关联订单状态已变更（如已退票），禁止入园");
        }

        log.info("Gate check-in succeeded: ticketCode={}, orderNo={}, operator={}",
                code, ticket.getOrderNo(), operatorUsername);

        ETicket updated = eTicketMapper.selectByTicketCode(code);
        ScenicSpot spot = scenicSpotMapper.selectById(updated.getSpotId());
        return toVO(updated, spot);
    }

    public ETicketVO toVO(ETicket t, ScenicSpot spot) {
        return ETicketVO.builder()
                .ticketCode(t.getTicketCode())
                .orderNo(String.valueOf(t.getOrderNo()))
                .spotId(t.getSpotId())
                .spotName(spot != null ? spot.getName() : "")
                .slotId(t.getSlotId())
                .visitorName(t.getVisitorName())
                .idCardMasked(t.getIdCardMasked())
                .playDate(t.getPlayDate())
                .timeSlot(t.getTimeSlot())
                .timeSlotLabel(TimeSlot.labelOf(t.getTimeSlot()))
                .ticketStatus(t.getTicketStatus())
                .ticketStatusLabel(TicketStatus.labelOf(t.getTicketStatus()))
                .checkedInAt(t.getCheckedInAt())
                .checkedInBy(t.getCheckedInBy())
                .createdAt(t.getCreatedAt())
                .virtualTourEnabled(spot != null && VirtualTourService.isSceneReady(spot.getCode()))
                .build();
    }
}
