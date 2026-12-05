package com.pulseticket.infrastructure.mq;

import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderCloseProcessor {

    private final TicketOrderMapper ticketOrderMapper;
    private final TicketSlotMapper ticketSlotMapper;
    private final SeckillStockGate seckillStockGate;

    /**
     * Atomically transitions UNPAID (0) -> CLOSED_TIMEOUT (2) using SQL CAS.
     * Only restores DB & Redis stock if this call actually won the CAS transition.
     */
    @Transactional(rollbackFor = Exception.class)
    public boolean closeIfUnpaid(OrderCloseEvent event) {
        int updated = ticketOrderMapper.casCloseTimeout(event.getOrderNo(), LocalDateTime.now());
        if (updated == 0) {
            log.info("Order {} is no longer UNPAID (already paid/refunded/closed); skipping timeout close",
                    event.getOrderNo());
            return false;
        }

        ticketSlotMapper.restoreStock(event.getSlotId());
        int rollbackResult = seckillStockGate.rollback(event.getSlotId(), event.getIdCardHash(), event.getOrderNo());
        seckillStockGate.saveSeckillResult(event.getOrderNo(), "CLOSED_TIMEOUT");
        log.info("Closed timed-out orderNo={}, restored DB stock and Redis rollbackResult={}",
                event.getOrderNo(), rollbackResult);
        return true;
    }
}
