package com.pulseticket.bench;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.dto.SeckillRequest;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.vo.SeckillResultVO;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.service.VisitorService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Pure MySQL synchronous locking baseline for JMeter QPS / P99 comparison against
 * the Redis Lua + RabbitMQ asynchronous seckill pipeline.
 * Strictly isolated under @Profile("bench").
 */
@Service
@Profile("bench")
@RequiredArgsConstructor
public class BenchSeckillService {

    private final VisitorService visitorService;
    private final TicketSlotMapper ticketSlotMapper;
    private final TicketOrderMapper ticketOrderMapper;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final PulseTicketProperties properties;

    @Transactional(rollbackFor = Exception.class)
    public SeckillResultVO seckillSyncBaseline(Long userId, SeckillRequest req) {
        Visitor visitor = visitorService.requireVisitor(userId, req.getVisitorId());
        TicketSlot slot = ticketSlotMapper.selectById(req.getSlotId());
        if (slot == null) {
            throw new BizException(ErrorCode.SLOT_NOT_FOUND);
        }
        LocalDateTime now = LocalDateTime.now();
        if (!Integer.valueOf(1).equals(slot.getSaleStatus())
                || (slot.getSaleStartTime() != null && now.isBefore(slot.getSaleStartTime()))) {
            throw new BizException(ErrorCode.SLOT_NOT_ON_SALE);
        }

        if (ticketOrderMapper.countActiveBySlotAndIdCard(slot.getId(), visitor.getIdCardHash()) > 0) {
            throw new BizException(ErrorCode.DUPLICATE_BOOKING);
        }

        // Synchronous InnoDB row-lock stock deduction
        int updated = ticketSlotMapper.deductStock(slot.getId());
        if (updated == 0) {
            throw new BizException(ErrorCode.STOCK_SOLD_OUT);
        }

        long orderNo = snowflakeIdGenerator.nextId();
        TicketOrder order = TicketOrder.builder()
                .orderNo(orderNo)
                .userId(userId)
                .spotId(slot.getSpotId())
                .slotId(slot.getId())
                .visitorId(visitor.getId())
                .visitorName(visitor.getRealName())
                .idCardHash(visitor.getIdCardHash())
                .payAmount(slot.getPrice())
                .status(OrderStatus.UNPAID.getCode())
                .expireAt(now.plusNanos(properties.getOrder().getCloseTtlMs() * 1_000_000L))
                .createdAt(now)
                .build();
        try {
            ticketOrderMapper.insert(order);
        } catch (DuplicateKeyException dup) {
            throw new BizException(ErrorCode.DUPLICATE_BOOKING);
        }

        return SeckillResultVO.builder()
                .orderNo(String.valueOf(orderNo))
                .status("UNPAID")
                .message("同步 DB 事务下单成功（Baseline）")
                .build();
    }
}
