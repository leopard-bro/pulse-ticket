package com.pulseticket.infrastructure.mq;

import com.pulseticket.config.RabbitMqConfig;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.mapper.TicketOrderMapper;
import com.rabbitmq.client.Channel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderCreateConsumer {

    private static final int MAX_LOCAL_RETRIES = 3;

    private final OrderCreateProcessor orderCreateProcessor;
    private final TicketOrderMapper ticketOrderMapper;
    private final SeckillStockGate seckillStockGate;
    private final ReliableMqProducer reliableMqProducer;

    @RabbitListener(queues = RabbitMqConfig.ORDER_CREATE_QUEUE)
    public void onMessage(OrderCreateEvent event,
                          Channel channel,
                          @Header(AmqpHeaders.DELIVERY_TAG) long deliveryTag) throws IOException {
        try {
            processEvent(event);
            channel.basicAck(deliveryTag, false);
        } catch (Exception ex) {
            log.error("Exhausted retries for OrderCreateEvent orderNo={}, sending to error queue",
                    event.getOrderNo(), ex);
            channel.basicNack(deliveryTag, false, false);
        }
    }

    /**
     * Core consumption logic with finite retry, idempotent DuplicateKey handling,
     * automatic Redis rollback on stock failure, and delay-close dispatch.
     */
    public OrderCreateProcessor.CreateOutcome processEvent(OrderCreateEvent event) {
        RuntimeException lastTransientError = null;
        for (int attempt = 1; attempt <= MAX_LOCAL_RETRIES; attempt++) {
            try {
                OrderCreateProcessor.CreateOutcome outcome = orderCreateProcessor.createOrderAtomically(event);
                handleOutcome(event, outcome);
                return outcome;
            } catch (DuplicateKeyException dup) {
                // Distinguish duplicate orderNo delivery vs duplicate active booking
                TicketOrder existing = ticketOrderMapper.selectByOrderNo(event.getOrderNo());
                if (existing != null) {
                    log.info("Idempotent duplicate delivery ignored for orderNo={}", event.getOrderNo());
                    handleAlreadyExists(event, existing);
                    return OrderCreateProcessor.CreateOutcome.ALREADY_EXISTS;
                }
                handleOutcome(event, OrderCreateProcessor.CreateOutcome.DUPLICATE_ACTIVE_BOOKING);
                return OrderCreateProcessor.CreateOutcome.DUPLICATE_ACTIVE_BOOKING;
            } catch (RuntimeException ex) {
                lastTransientError = ex;
                log.warn("Transient failure consuming orderNo={} (attempt {}/{}): {}",
                        event.getOrderNo(), attempt, MAX_LOCAL_RETRIES, ex.getMessage());
            }
        }
        throw lastTransientError;
    }

    private void handleOutcome(OrderCreateEvent event, OrderCreateProcessor.CreateOutcome outcome) {
        switch (outcome) {
            case CREATED -> {
                seckillStockGate.saveSeckillResult(event.getOrderNo(), event.getUserId(), "UNPAID");
                log.info("Order created asynchronously: orderNo={}, slotId={}",
                        event.getOrderNo(), event.getSlotId());
            }
            case CREATED_PAID -> {
                seckillStockGate.saveSeckillResult(event.getOrderNo(), event.getUserId(), "PAID");
                log.info("Free reservation issued asynchronously without cashier: orderNo={}, slotId={}",
                        event.getOrderNo(), event.getSlotId());
            }
            case ALREADY_EXISTS -> {
                TicketOrder existing = ticketOrderMapper.selectByOrderNo(event.getOrderNo());
                handleAlreadyExists(event, existing);
            }
            case STOCK_EXHAUSTED -> {
                seckillStockGate.rollback(event.getSlotId(), event.getIdCardHash(), event.getOrderNo(), true);
                seckillStockGate.saveSeckillResult(event.getOrderNo(), event.getUserId(), "FAILED");
            }
            case DUPLICATE_ACTIVE_BOOKING -> {
                // Restore stock only (releaseUser = false) so the existing active buyer stays guarded in Redis.
                seckillStockGate.rollback(event.getSlotId(), event.getIdCardHash(), event.getOrderNo(), false);
                seckillStockGate.saveSeckillResult(event.getOrderNo(), event.getUserId(), "FAILED");
            }
        }
    }

    private void handleAlreadyExists(OrderCreateEvent event, TicketOrder existing) {
        String status = existing != null
                ? OrderStatus.of(existing.getStatus()).name()
                : "UNPAID";
        seckillStockGate.saveSeckillResult(event.getOrderNo(), event.getUserId(), status);
        // Self-healing safety net: ensure UNPAID order has a delay-close Outbox record
        if (existing != null && Integer.valueOf(OrderStatus.UNPAID.getCode()).equals(existing.getStatus())) {
            reliableMqProducer.publishOrderCloseDelay(OrderCloseEvent.builder()
                    .orderNo(event.getOrderNo())
                    .slotId(event.getSlotId())
                    .idCardHash(event.getIdCardHash())
                    .userId(event.getUserId())
                    .build());
        }
    }
}
