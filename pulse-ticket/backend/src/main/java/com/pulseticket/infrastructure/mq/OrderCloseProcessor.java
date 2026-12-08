package com.pulseticket.infrastructure.mq;

import com.pulseticket.common.TransactionCommitHelper;
import com.pulseticket.domain.entity.TicketOrder;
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
     * Restores DB stock in-transaction and rolls back Redis stock strictly after commit.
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
        Long userId = event.getUserId();
        if (userId == null) {
            TicketOrder closedOrder = ticketOrderMapper.selectByOrderNo(event.getOrderNo());
            userId = closedOrder != null ? closedOrder.getUserId() : null;
        }
        Long finalUserId = userId;
        TransactionCommitHelper.afterCommit(() -> {
            int rollbackResult = seckillStockGate.rollback(
                    event.getSlotId(), event.getIdCardHash(), event.getOrderNo(), true);
            seckillStockGate.saveSeckillResult(event.getOrderNo(), finalUserId, "CLOSED_TIMEOUT");
            log.info("Closed timed-out orderNo={}, restored DB stock and Redis rollbackResult={}",
                    event.getOrderNo(), rollbackResult);
        });
        return true;
    }
}
