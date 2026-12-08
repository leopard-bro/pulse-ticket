package com.pulseticket.infrastructure.mq;

import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.service.ETicketService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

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
    private final ETicketService eTicketService;
    private final ReliableMqProducer reliableMqProducer;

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
                eTicketService.issueTicketForOrder(order);
                return CreateOutcome.CREATED_PAID;
            }
            // Persist delay-close Outbox record inside the SAME DB transaction (dispatched afterCommit)
            // so a consumer crash right after order creation can never orphan an UNPAID order.
            reliableMqProducer.publishOrderCloseDelay(OrderCloseEvent.builder()
                    .orderNo(event.getOrderNo())
                    .slotId(event.getSlotId())
                    .idCardHash(event.getIdCardHash())
                    .userId(event.getUserId())
                    .build());
            return CreateOutcome.CREATED;
        } catch (DuplicateKeyException dup) {
            log.info("Duplicate order insert detected for orderNo={}, treating as idempotent", event.getOrderNo());
            throw dup;
        }
    }
}
