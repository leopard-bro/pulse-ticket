package com.pulseticket.infrastructure.mq;

import com.pulseticket.domain.entity.ETicket;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.entity.User;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.enums.TicketStatus;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.mapper.UserMapper;
import com.pulseticket.mapper.VisitorMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderCreateProcessor {

    public enum CreateOutcome {
        CREATED,
        CREATED_PAID,
        ALREADY_EXISTS,
        STOCK_EXHAUSTED,
        DUPLICATE_ACTIVE_BOOKING
    }

    private final TicketOrderMapper ticketOrderMapper;
    private final TicketSlotMapper ticketSlotMapper;
    private final ETicketMapper eTicketMapper;
    private final VisitorMapper visitorMapper;
    private final UserMapper userMapper;

    @Transactional(rollbackFor = Exception.class)
    public CreateOutcome createOrderAtomically(OrderCreateEvent event) {
        // Idempotency fast check by unique orderNo
        if (ticketOrderMapper.selectByOrderNo(event.getOrderNo()) != null) {
            return CreateOutcome.ALREADY_EXISTS;
        }

        // DB-level one-ticket-per-ID-card safety net (guards against Redis reset/race)
        if (ticketOrderMapper.countActiveBySlotAndIdCard(event.getSlotId(), event.getIdCardHash()) > 0) {
            log.warn("DB active booking guard rejected duplicate orderNo={}, slotId={}",
                    event.getOrderNo(), event.getSlotId());
            return CreateOutcome.DUPLICATE_ACTIVE_BOOKING;
        }

        // DB-level zero-oversell safety net: atomic UPDATE WHERE available_stock > 0
        int deducted = ticketSlotMapper.deductStock(event.getSlotId());
        if (deducted == 0) {
            log.warn("DB stock exhausted for orderNo={}, slotId={}", event.getOrderNo(), event.getSlotId());
            return CreateOutcome.STOCK_EXHAUSTED;
        }

        boolean isFreeOrder = event.getPayAmount() != null
                && event.getPayAmount().compareTo(BigDecimal.ZERO) <= 0;
        LocalDateTime createdAt = event.getCreatedAt() != null ? event.getCreatedAt() : LocalDateTime.now();

        TicketOrder order = TicketOrder.builder()
                .orderNo(event.getOrderNo())
                .userId(event.getUserId())
                .spotId(event.getSpotId())
                .slotId(event.getSlotId())
                .visitorId(event.getVisitorId())
                .visitorName(event.getVisitorName())
                .idCardHash(event.getIdCardHash())
                .payAmount(event.getPayAmount())
                .status(isFreeOrder ? OrderStatus.PAID.getCode() : OrderStatus.UNPAID.getCode())
                .expireAt(event.getExpireAt())
                .createdAt(createdAt)
                .paidAt(isFreeOrder ? LocalDateTime.now() : null)
                .build();

        try {
            ticketOrderMapper.insert(order);
            if (isFreeOrder) {
                issueFreeETicket(order);
                return CreateOutcome.CREATED_PAID;
            }
            return CreateOutcome.CREATED;
        } catch (DuplicateKeyException dup) {
            log.info("Duplicate order insert detected for orderNo={}, treating as idempotent", event.getOrderNo());
            throw dup;
        }
    }

    private void issueFreeETicket(TicketOrder order) {
        TicketSlot slot = ticketSlotMapper.selectById(order.getSlotId());
        String holderBadge = resolveHolderBadge(order, slot);
        String ticketCode = "PT" + UUID.randomUUID().toString().replace("-", "").substring(0, 14).toUpperCase();

        ETicket ticket = ETicket.builder()
                .ticketCode(ticketCode)
                .orderNo(order.getOrderNo())
                .userId(order.getUserId())
                .spotId(order.getSpotId())
                .slotId(order.getSlotId())
                .visitorName(order.getVisitorName())
                .idCardMasked(holderBadge)
                .playDate(slot.getPlayDate())
                .timeSlot(slot.getTimeSlot())
                .ticketStatus(TicketStatus.UNUSED.getCode())
                .build();
        eTicketMapper.insert(ticket);
        log.info("Free reservation auto-issued e-ticket: orderNo={}, ticketCode={}",
                order.getOrderNo(), ticketCode);
    }

    private String resolveHolderBadge(TicketOrder order, TicketSlot slot) {
        if (slot != null && Integer.valueOf(TimeSlot.DIGITAL_PASS.getCode()).equals(slot.getTimeSlot())) {
            User account = userMapper.selectById(order.getUserId());
            return account != null ? "@" + account.getUsername() : "";
        }
        Visitor visitor = visitorMapper.selectByIdAndUserId(order.getVisitorId(), order.getUserId());
        if (visitor != null) {
            return visitor.getIdCardMasked();
        }
        User account = userMapper.selectById(order.getUserId());
        return account != null ? "@" + account.getUsername() : "";
    }
}
