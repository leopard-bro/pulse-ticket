package com.pulseticket.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.dto.SeckillRequest;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.domain.vo.OrderVO;
import com.pulseticket.domain.vo.PageResultVO;
import com.pulseticket.domain.vo.SeckillResultVO;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.infrastructure.mq.OrderCreateEvent;
import com.pulseticket.infrastructure.mq.ReliableMqProducer;
import com.pulseticket.mapper.ScenicSpotMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
public class SeckillService {

    private static final Duration DEFAULT_SLOT_TTL = Duration.ofHours(48);

    private final VisitorService visitorService;
    private final TicketSlotMapper ticketSlotMapper;
    private final TicketOrderMapper ticketOrderMapper;
    private final ScenicSpotMapper scenicSpotMapper;
    private final SeckillStockGate seckillStockGate;
    private final MultiLevelSpotCacheService spotCacheService;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final ReliableMqProducer reliableMqProducer;
    private final PulseTicketProperties properties;
    private final Cache<Long, TicketSlot> slotMetaL1Cache;

    public SeckillService(VisitorService visitorService,
                          TicketSlotMapper ticketSlotMapper,
                          TicketOrderMapper ticketOrderMapper,
                          ScenicSpotMapper scenicSpotMapper,
                          SeckillStockGate seckillStockGate,
                          MultiLevelSpotCacheService spotCacheService,
                          SnowflakeIdGenerator snowflakeIdGenerator,
                          ReliableMqProducer reliableMqProducer,
                          PulseTicketProperties properties,
                          @Qualifier("slotMetaL1Cache") Cache<Long, TicketSlot> slotMetaL1Cache) {
        this.visitorService = visitorService;
        this.ticketSlotMapper = ticketSlotMapper;
        this.ticketOrderMapper = ticketOrderMapper;
        this.scenicSpotMapper = scenicSpotMapper;
        this.seckillStockGate = seckillStockGate;
        this.spotCacheService = spotCacheService;
        this.snowflakeIdGenerator = snowflakeIdGenerator;
        this.reliableMqProducer = reliableMqProducer;
        this.properties = properties;
        this.slotMetaL1Cache = slotMetaL1Cache;
    }

    public int warmupSlot(Long slotId) {
        TicketSlot slot = ticketSlotMapper.selectById(slotId);
        if (slot == null) {
            throw new BizException(ErrorCode.SLOT_NOT_FOUND);
        }
        slotMetaL1Cache.put(slotId, slot);
        List<String> activeIdCardHashes = ticketOrderMapper.selectActiveIdCardHashesBySlotId(slotId);
        seckillStockGate.warmupSlot(slotId, slot.getAvailableStock(), activeIdCardHashes, DEFAULT_SLOT_TTL);
        spotCacheService.registerSpotId(slot.getSpotId());
        log.info("Warmed up slotId={} with availableStock={} and {} active booked visitors",
                slotId, slot.getAvailableStock(), activeIdCardHashes.size());
        return slot.getAvailableStock();
    }

    public SeckillResultVO seckill(Long userId, SeckillRequest req) {
        Visitor visitor = visitorService.requireVisitor(userId, req.getVisitorId());
        TicketSlot slot = slotMetaL1Cache.get(req.getSlotId(), ticketSlotMapper::selectById);
        if (slot == null) {
            throw new BizException(ErrorCode.SLOT_NOT_FOUND);
        }
        LocalDateTime now = LocalDateTime.now();
        if (!Integer.valueOf(1).equals(slot.getSaleStatus())
                || (slot.getSaleStartTime() != null && now.isBefore(slot.getSaleStartTime()))) {
            throw new BizException(ErrorCode.SLOT_NOT_ON_SALE);
        }

        // Atomic Redis Lua pre-deduction + one-ticket-per-ID-card check
        int deductCode = seckillStockGate.deduct(slot.getId(), visitor.getIdCardHash());
        switch (deductCode) {
            case SeckillStockGate.DEDUCT_NOT_WARMED_UP -> throw new BizException(ErrorCode.STOCK_NOT_WARMED_UP);
            case SeckillStockGate.DEDUCT_SOLD_OUT -> throw new BizException(ErrorCode.STOCK_SOLD_OUT);
            case SeckillStockGate.DEDUCT_DUPLICATE -> throw new BizException(ErrorCode.DUPLICATE_BOOKING);
            case SeckillStockGate.DEDUCT_SUCCESS -> { /* proceed */ }
            default -> throw new BizException(ErrorCode.INTERNAL_ERROR);
        }

        long orderNo = snowflakeIdGenerator.nextId();
        LocalDateTime expireAt = now.plusNanos(properties.getOrder().getCloseTtlMs() * 1_000_000L);
        OrderCreateEvent event = OrderCreateEvent.builder()
                .orderNo(orderNo)
                .userId(userId)
                .spotId(slot.getSpotId())
                .slotId(slot.getId())
                .visitorId(visitor.getId())
                .visitorName(visitor.getRealName())
                .idCardHash(visitor.getIdCardHash())
                .payAmount(slot.getPrice())
                .expireAt(expireAt)
                .createdAt(now)
                .build();

        try {
            seckillStockGate.saveSeckillResult(orderNo, "QUEUING");
            reliableMqProducer.publishOrderCreate(event);
        } catch (Exception ex) {
            // If Outbox persistence itself fails, immediately rollback Redis stock idempotently
            seckillStockGate.rollback(slot.getId(), visitor.getIdCardHash(), orderNo);
            seckillStockGate.saveSeckillResult(orderNo, "FAILED");
            throw new BizException(ErrorCode.INTERNAL_ERROR, "抢票排队提交失败，请重试");
        }

        return SeckillResultVO.builder()
                .orderNo(String.valueOf(orderNo))
                .status("QUEUING")
                .message("抢票请求已受理，正在为您生成订单")
                .build();
    }

    public SeckillResultVO getSeckillResult(Long userId, Long orderNo) {
        String cached = seckillStockGate.getSeckillResult(orderNo);
        TicketOrder order = ticketOrderMapper.selectByOrderNoAndUserId(orderNo, userId);
        if (order != null) {
            String statusName = OrderStatus.values()[Math.min(order.getStatus(), OrderStatus.values().length - 1)].name();
            return SeckillResultVO.builder()
                    .orderNo(String.valueOf(orderNo))
                    .status(statusName)
                    .message(OrderStatus.labelOf(order.getStatus()))
                    .build();
        }
        if (cached != null) {
            String msg = switch (cached) {
                case "QUEUING" -> "排队建单中，请稍候";
                case "UNPAID" -> "下单成功，请尽快前往收银台支付";
                case "FAILED" -> "抢票未成功，库存已自动释放";
                default -> cached;
            };
            return SeckillResultVO.builder()
                    .orderNo(String.valueOf(orderNo))
                    .status(cached)
                    .message(msg)
                    .build();
        }
        throw new BizException(ErrorCode.ORDER_NOT_FOUND);
    }

    public PageResultVO<OrderVO> listMyOrders(Long userId, Integer status, int page, int size) {
        return listMyOrders(userId, status, null, page, size);
    }

    public PageResultVO<OrderVO> listMyOrders(Long userId, Integer status, Long cursor, int page, int size) {
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), 50);

        long total = ticketOrderMapper.countUserOrders(userId, status);
        if (total == 0) {
            return PageResultVO.<OrderVO>builder()
                    .total(0)
                    .page(safePage)
                    .size(safeSize)
                    .nextCursor(null)
                    .hasMore(false)
                    .records(List.of())
                    .build();
        }

        List<TicketOrder> pageOrders;
        boolean hasMore;
        if (cursor != null || safePage == 1) {
            List<TicketOrder> fetched = ticketOrderMapper.selectUserOrdersByCursor(userId, status, cursor, safeSize + 1);
            hasMore = fetched.size() > safeSize;
            pageOrders = hasMore ? fetched.subList(0, safeSize) : fetched;
        } else {
            int offset = (safePage - 1) * safeSize;
            pageOrders = ticketOrderMapper.selectUserOrders(userId, status, offset, safeSize);
            hasMore = (long) offset + pageOrders.size() < total;
        }

        String nextCursor = null;
        if (hasMore && !pageOrders.isEmpty()) {
            Long lastId = pageOrders.get(pageOrders.size() - 1).getId();
            if (lastId != null) {
                nextCursor = String.valueOf(lastId);
            }
        }

        Map<Long, ScenicSpot> spotMap = Map.of();
        Map<Long, TicketSlot> slotMap = Map.of();
        if (!pageOrders.isEmpty()) {
            Set<Long> spotIds = pageOrders.stream()
                    .map(TicketOrder::getSpotId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            if (!spotIds.isEmpty()) {
                spotMap = scenicSpotMapper.selectByIds(spotIds).stream()
                        .collect(Collectors.toMap(ScenicSpot::getId, Function.identity(), (a, b) -> a));
            }

            Set<Long> slotIds = pageOrders.stream()
                    .map(TicketOrder::getSlotId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            if (!slotIds.isEmpty()) {
                slotMap = ticketSlotMapper.selectByIds(slotIds).stream()
                        .collect(Collectors.toMap(TicketSlot::getId, Function.identity(), (a, b) -> a));
            }
        }

        Map<Long, ScenicSpot> finalSpotMap = spotMap;
        Map<Long, TicketSlot> finalSlotMap = slotMap;
        List<OrderVO> records = pageOrders.stream()
                .map(o -> toOrderVO(o, finalSpotMap.get(o.getSpotId()), finalSlotMap.get(o.getSlotId())))
                .toList();

        return PageResultVO.<OrderVO>builder()
                .total(total)
                .page(safePage)
                .size(safeSize)
                .nextCursor(nextCursor)
                .hasMore(hasMore)
                .records(records)
                .build();
    }

    public OrderVO getOrderDetail(Long userId, Long orderNo) {
        TicketOrder order = ticketOrderMapper.selectByOrderNoAndUserId(orderNo, userId);
        if (order == null) {
            throw new BizException(ErrorCode.ORDER_NOT_FOUND);
        }
        ScenicSpot spot = scenicSpotMapper.selectById(order.getSpotId());
        TicketSlot slot = ticketSlotMapper.selectById(order.getSlotId());
        return toOrderVO(order, spot, slot);
    }

    private OrderVO toOrderVO(TicketOrder o, ScenicSpot spot, TicketSlot slot) {
        return OrderVO.builder()
                .orderNo(String.valueOf(o.getOrderNo()))
                .spotId(o.getSpotId())
                .spotName(spot != null ? spot.getName() : "")
                .slotId(o.getSlotId())
                .playDate(slot != null ? slot.getPlayDate() : null)
                .timeSlot(slot != null ? slot.getTimeSlot() : null)
                .timeSlotLabel(slot != null ? TimeSlot.labelOf(slot.getTimeSlot()) : "")
                .visitorId(o.getVisitorId())
                .visitorName(o.getVisitorName())
                .payAmount(o.getPayAmount())
                .status(o.getStatus())
                .statusLabel(OrderStatus.labelOf(o.getStatus()))
                .expireAt(o.getExpireAt())
                .createdAt(o.getCreatedAt())
                .paidAt(o.getPaidAt())
                .closedAt(o.getClosedAt())
                .virtualTourEnabled(spot != null && VirtualTourService.isSceneReady(spot.getCode()))
                .build();
    }
}
