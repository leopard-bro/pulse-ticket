package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.domain.dto.BatchScheduleSlotsRequest;
import com.pulseticket.domain.dto.SaveSpotRequest;
import com.pulseticket.domain.dto.UpdateSpotPassPoolRequest;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.StockReconcileLog;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.vo.DashboardOverviewVO;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.infrastructure.mq.ReliableMqProducer;
import com.pulseticket.mapper.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminOpsService {

    private final ScenicSpotMapper scenicSpotMapper;
    private final TicketSlotMapper ticketSlotMapper;
    private final TicketOrderMapper ticketOrderMapper;
    private final LocalMessageMapper localMessageMapper;
    private final StockReconcileLogMapper reconcileLogMapper;
    private final MultiLevelSpotCacheService spotCacheService;
    private final SeckillStockGate seckillStockGate;
    private final SeckillService seckillService;
    private final SpotService spotService;
    private final ReliableMqProducer reliableMqProducer;

    public List<ScenicSpot> listAllSpots() {
        return scenicSpotMapper.selectAllForAdmin();
    }

    public List<SpotDetailVO> listSpotPassPools() {
        List<ScenicSpot> spots = scenicSpotMapper.selectAllForAdmin();
        if (spots.isEmpty()) {
            return List.of();
        }
        java.util.Map<Long, TicketSlot> poolMap = spotService.loadOrProvisionDigitalPassMap(spots);
        LocalDateTime now = LocalDateTime.now();
        return spots.stream()
                .map(s -> {
                    TicketSlot pool = poolMap.get(s.getId());
                    return SpotDetailVO.builder()
                            .id(s.getId())
                            .code(s.getCode())
                            .name(s.getName())
                            .city(s.getCity())
                            .address(s.getAddress())
                            .coverUrl(s.getCoverUrl())
                            .summary(s.getSummary())
                            .openHours(s.getOpenHours())
                            .closedDays(s.getClosedDays())
                            .basePrice(pool != null ? pool.getPrice() : s.getBasePrice())
                            .refundDeadlineHours(s.getRefundDeadlineHours())
                            .status(s.getStatus())
                            .virtualTourEnabled(VirtualTourService.isSceneReady(s.getCode()))
                            .passSlotId(pool != null ? pool.getId() : null)
                            .totalStock(pool != null ? pool.getTotalStock() : 0)
                            .availableStock(pool != null ? pool.getAvailableStock() : 0)
                            .saleStartTime(pool != null ? pool.getSaleStartTime() : null)
                            .saleStatus(pool != null ? pool.getSaleStatus() : 0)
                            .bookable(pool != null && SpotService.isSlotBookable(pool, now))
                            .build();
                })
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public SpotDetailVO updateSpotPassPool(Long spotId, UpdateSpotPassPoolRequest req) {
        ScenicSpot spot = scenicSpotMapper.selectById(spotId);
        if (spot == null) {
            throw new BizException(ErrorCode.SPOT_NOT_FOUND);
        }
        TicketSlot pool = spotService.ensureDigitalPassSlot(spot);
        int activeOrders = ticketOrderMapper.countActiveBySlotId(pool.getId());
        if (req.getTotalStock() < activeOrders) {
            throw new BizException(ErrorCode.BAD_REQUEST,
                    "总放票量不能低于当前已售/锁定有效订单数（" + activeOrders + "）");
        }
        int newAvailable = req.getTotalStock() - activeOrders;
        pool.setTotalStock(req.getTotalStock());
        pool.setAvailableStock(newAvailable);
        pool.setPrice(req.getPrice());
        pool.setSaleStartTime(req.getSaleStartTime() != null
                ? req.getSaleStartTime()
                : LocalDateTime.now().minusMinutes(5));
        pool.setSaleStatus(req.getSaleStatus() != null ? req.getSaleStatus() : 1);
        ticketSlotMapper.updatePassPool(pool);

        // Keep scenic spot base_price consistent and refresh multi-level & Redis stock caches
        spot.setBasePrice(req.getPrice());
        scenicSpotMapper.update(spot);
        spotCacheService.evictSpot(spotId);
        seckillService.evictSlotMetaCache(pool.getId());
        seckillService.warmupSlot(pool.getId());

        return SpotDetailVO.builder()
                .id(spot.getId())
                .code(spot.getCode())
                .name(spot.getName())
                .city(spot.getCity())
                .basePrice(pool.getPrice())
                .status(spot.getStatus())
                .virtualTourEnabled(VirtualTourService.isSceneReady(spot.getCode()))
                .passSlotId(pool.getId())
                .totalStock(pool.getTotalStock())
                .availableStock(pool.getAvailableStock())
                .saleStartTime(pool.getSaleStartTime())
                .saleStatus(pool.getSaleStatus())
                .bookable(SpotService.isSlotBookable(pool, LocalDateTime.now()))
                .build();
    }

    @Transactional(rollbackFor = Exception.class)
    public ScenicSpot createSpot(SaveSpotRequest req) {
        ScenicSpot spot = ScenicSpot.builder()
                .code(req.getCode().trim().toUpperCase())
                .name(req.getName().trim())
                .city(req.getCity().trim())
                .address(req.getAddress() == null ? "" : req.getAddress().trim())
                .coverUrl(req.getCoverUrl() == null ? "" : req.getCoverUrl().trim())
                .summary(req.getSummary() == null ? "" : req.getSummary().trim())
                .openHours(req.getOpenHours() == null ? "08:30-17:00" : req.getOpenHours().trim())
                .closedDays(req.getClosedDays() == null ? "" : req.getClosedDays().trim())
                .basePrice(req.getBasePrice())
                .refundDeadlineHours(req.getRefundDeadlineHours() == null ? 2 : req.getRefundDeadlineHours())
                .status(req.getStatus() == null ? 1 : req.getStatus())
                .build();
        scenicSpotMapper.insert(spot);
        spotCacheService.registerSpotId(spot.getId());
        return spot;
    }

    @Transactional(rollbackFor = Exception.class)
    public ScenicSpot updateSpot(Long spotId, SaveSpotRequest req) {
        ScenicSpot existing = scenicSpotMapper.selectById(spotId);
        if (existing == null) {
            throw new BizException(ErrorCode.SPOT_NOT_FOUND);
        }
        existing.setName(req.getName().trim());
        existing.setCity(req.getCity().trim());
        existing.setAddress(req.getAddress() == null ? "" : req.getAddress().trim());
        existing.setCoverUrl(req.getCoverUrl() == null ? "" : req.getCoverUrl().trim());
        existing.setSummary(req.getSummary() == null ? "" : req.getSummary().trim());
        existing.setOpenHours(req.getOpenHours() == null ? "08:30-17:00" : req.getOpenHours().trim());
        existing.setClosedDays(req.getClosedDays() == null ? "" : req.getClosedDays().trim());
        existing.setBasePrice(req.getBasePrice());
        existing.setRefundDeadlineHours(req.getRefundDeadlineHours() == null ? 2 : req.getRefundDeadlineHours());
        existing.setStatus(req.getStatus() == null ? 1 : req.getStatus());

        scenicSpotMapper.update(existing);
        // Evict multi-level cache so updates take effect immediately
        spotCacheService.evictSpot(spotId);
        if (Integer.valueOf(1).equals(existing.getStatus())) {
            spotCacheService.registerSpotId(spotId);
        }
        return existing;
    }

    @Transactional(rollbackFor = Exception.class)
    public List<TicketSlot> batchScheduleSlots(BatchScheduleSlotsRequest req) {
        ScenicSpot spot = scenicSpotMapper.selectById(req.getSpotId());
        if (spot == null) {
            throw new BizException(ErrorCode.SPOT_NOT_FOUND);
        }
        if (req.getEndDate().isBefore(req.getStartDate())) {
            throw new BizException(ErrorCode.BAD_REQUEST, "结束日期不能早于开始日期");
        }
        if (req.getStartDate().plusDays(30).isBefore(req.getEndDate())) {
            throw new BizException(ErrorCode.BAD_REQUEST, "单次批量排期最多支持 30 天");
        }

        Set<Integer> closedWeekdays = parseClosedWeekdays(spot.getClosedDays());
        BigDecimal effectivePrice = req.getPrice() != null ? req.getPrice() : spot.getBasePrice();
        LocalDateTime effectiveSaleStart = req.getSaleStartTime() != null
                ? req.getSaleStartTime()
                : LocalDateTime.now().minusMinutes(5);

        List<TicketSlot> created = new ArrayList<>();
        for (LocalDate date = req.getStartDate(); !date.isAfter(req.getEndDate()); date = date.plusDays(1)) {
            if (closedWeekdays.contains(date.getDayOfWeek().getValue())) {
                continue;
            }
            for (int timeSlot : new int[]{1, 2}) {
                if (ticketSlotMapper.selectBySpotDateSlot(spot.getId(), date, timeSlot) != null) {
                    continue;
                }
                TicketSlot slot = TicketSlot.builder()
                        .spotId(spot.getId())
                        .playDate(date)
                        .timeSlot(timeSlot)
                        .saleStartTime(effectiveSaleStart)
                        .totalStock(req.getTotalStock())
                        .availableStock(req.getTotalStock())
                        .price(effectivePrice)
                        .saleStatus(1)
                        .version(0)
                        .build();
                ticketSlotMapper.insert(slot);
                created.add(slot);
            }
        }

        if (Boolean.TRUE.equals(req.getAutoWarmup())) {
            for (TicketSlot slot : created) {
                seckillService.warmupSlot(slot.getId());
            }
        }
        log.info("Batch scheduled {} slots for spotId={} ({} to {})",
                created.size(), spot.getId(), req.getStartDate(), req.getEndDate());
        return created;
    }

    /**
     * Reconciles DB available_stock + active orders == total_stock and compares against Redis stock.
     */
    @Transactional(rollbackFor = Exception.class)
    public StockReconcileLog reconcileSlot(Long slotId, String operator) {
        TicketSlot slot = ticketSlotMapper.selectById(slotId);
        if (slot == null) {
            throw new BizException(ErrorCode.SLOT_NOT_FOUND);
        }
        int activeOrders = ticketOrderMapper.countActiveBySlotId(slotId);
        Integer redisAvailable = seckillStockGate.getRemainingStock(slotId);

        boolean dbConserved = (slot.getAvailableStock() + activeOrders == slot.getTotalStock())
                && slot.getAvailableStock() >= 0;
        boolean redisMatched = (redisAvailable == null) || redisAvailable.equals(slot.getAvailableStock());
        boolean consistent = dbConserved && redisMatched;

        String detail;
        if (consistent) {
            detail = redisAvailable == null
                    ? "DB 库存与有效订单完全守恒（Redis 尚未预热）"
                    : "DB 与 Redis 库存、有效订单数三方完全一致（零超卖）";
        } else if (!dbConserved) {
            detail = String.format("DB 守恒异常: total=%d, mysqlAvailable=%d, activeOrders=%d",
                    slot.getTotalStock(), slot.getAvailableStock(), activeOrders);
        } else {
            detail = String.format("Redis 与 MySQL 余票不一致: mysqlAvailable=%d, redisAvailable=%d（可能存在排队建单中或需重新预热）",
                    slot.getAvailableStock(), redisAvailable);
        }

        StockReconcileLog entry = StockReconcileLog.builder()
                .slotId(slotId)
                .totalStock(slot.getTotalStock())
                .mysqlAvailable(slot.getAvailableStock())
                .redisAvailable(redisAvailable)
                .activeOrderCount(activeOrders)
                .consistent(consistent ? 1 : 0)
                .detail(detail)
                .operator(operator)
                .build();
        reconcileLogMapper.insert(entry);
        return entry;
    }

    public List<StockReconcileLog> listReconcileLogs(Long slotId, int limit) {
        return reconcileLogMapper.selectRecent(slotId, Math.min(Math.max(limit, 1), 100));
    }

    public List<LocalMessage> listOutboxMessages(Integer status, int limit) {
        return localMessageMapper.selectRecent(status, Math.min(Math.max(limit, 1), 100));
    }

    public boolean manualRetryOutbox(String msgId) {
        LocalMessage msg = localMessageMapper.selectById(msgId);
        if (msg == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "本地消息记录不存在");
        }
        localMessageMapper.resetForManualRetry(msgId, LocalDateTime.now());
        LocalMessage refreshed = localMessageMapper.selectById(msgId);
        return reliableMqProducer.republish(refreshed);
    }

    public DashboardOverviewVO getDashboardOverview() {
        return DashboardOverviewVO.builder()
                .activeSpotCount(scenicSpotMapper.selectAllActiveIds().size())
                .totalOrders(ticketOrderMapper.countTotalOrders())
                .unpaidOrders(ticketOrderMapper.countOrdersByStatus(OrderStatus.UNPAID.getCode()))
                .paidOrders(ticketOrderMapper.countOrdersByStatus(OrderStatus.PAID.getCode()))
                .checkedInOrders(ticketOrderMapper.countOrdersByStatus(OrderStatus.CHECKED_IN.getCode()))
                .refundedOrders(ticketOrderMapper.countOrdersByStatus(OrderStatus.REFUNDED.getCode()))
                .closedOrders(ticketOrderMapper.countOrdersByStatus(OrderStatus.CLOSED_TIMEOUT.getCode()))
                .outboxPending(localMessageMapper.countByStatus(LocalMessage.STATUS_PENDING))
                .outboxConfirmed(localMessageMapper.countByStatus(LocalMessage.STATUS_CONFIRMED))
                .outboxFailed(localMessageMapper.countByStatus(LocalMessage.STATUS_FAILED))
                .build();
    }

    private Set<Integer> parseClosedWeekdays(String closedDays) {
        if (closedDays == null || closedDays.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(closedDays.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Integer::valueOf)
                .collect(Collectors.toSet());
    }
}
