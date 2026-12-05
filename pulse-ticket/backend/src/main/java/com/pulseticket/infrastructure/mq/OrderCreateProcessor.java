package com.pulseticket.infrastructure.mq;

import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderCreateProcessor {

    public enum CreateOutcome {
        CREATED,
        ALREADY_EXISTS,
        STOCK_EXHAUSTED,
        DUPLICATE_ACTIVE_BOOKING
    }

    private final TicketOrderMapper ticketOrderMapper;
    private final TicketSlotMapper ticketSlotMapper;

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

        TicketOrder order = TicketOrder.builder()
                .orderNo(event.getOrderNo())
                .userId(event.getUserId())
                .spotId(event.getSpotId())
                .slotId(event.getSlotId())
                .visitorId(event.getVisitorId())
                .visitorName(event.getVisitorName())
                .idCardHash(event.getIdCardHash())
                .payAmount(event.getPayAmount())
                .status(OrderStatus.UNPAID.getCode())
                .expireAt(event.getExpireAt())
                .createdAt(event.getCreatedAt() != null ? event.getCreatedAt() : LocalDateTime.now())
                .build();

        try {
            ticketOrderMapper.insert(order);
            return CreateOutcome.CREATED;
        } catch (DuplicateKeyException dup) {
            log.info("Duplicate order insert detected for orderNo={}, treating as idempotent", event.getOrderNo());
            throw dup;
        }
    }
}
