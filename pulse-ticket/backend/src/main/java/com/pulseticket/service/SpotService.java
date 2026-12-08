package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.SlotAvailabilityVO;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.ScenicSpotMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SpotService {

    public static final LocalDate DIGITAL_PASS_SENTINEL_DATE = LocalDate.of(2099, 12, 31);
    private static final int DEFAULT_DIGITAL_PASS_STOCK = 200;

    private final ScenicSpotMapper scenicSpotMapper;
    private final TicketSlotMapper ticketSlotMapper;
    private final ETicketMapper eTicketMapper;
    private final MultiLevelSpotCacheService multiLevelSpotCacheService;
    private final SpotInteractionService spotInteractionService;

    public List<SpotDetailVO> listActiveSpots(String city, String keyword) {
        AuthUser user = AuthContext.get();
        Long currentUserId = user == null ? null : user.userId();
        boolean isAdmin = user != null && user.role() == UserRole.ADMIN;
        Set<Long> validSpotIds = (currentUserId != null && !isAdmin)
                ? new HashSet<>(eTicketMapper.selectValidSpotIdsByUserId(currentUserId))
                : Set.of();

        List<ScenicSpot> spots = scenicSpotMapper.selectActiveList(city, keyword);
        if (spots.isEmpty()) {
            return List.of();
        }

        Map<Long, TicketSlot> passSlotMap = loadOrProvisionDigitalPassMap(spots);
        List<Long> spotIds = spots.stream().map(ScenicSpot::getId).toList();
        Map<Long, SpotInteractionService.SpotInteractionStats> statsMap =
                spotInteractionService.getSpotStatsBatch(spotIds, currentUserId);
        LocalDateTime now = LocalDateTime.now();

        return spots.stream()
                .map(s -> toSpotVO(
                        s,
                        statsMap.getOrDefault(s.getId(), new SpotInteractionService.SpotInteractionStats(0L, false, 0L, null)),
                        isAdmin || validSpotIds.contains(s.getId()),
                        passSlotMap.get(s.getId()),
                        now))
                .toList();
    }

    public SpotDetailVO getSpotDetail(Long spotId) {
        ScenicSpot spot = multiLevelSpotCacheService.getSpotDetail(spotId)
                .orElseThrow(() -> new BizException(ErrorCode.SPOT_NOT_FOUND));
        AuthUser user = AuthContext.get();
        Long currentUserId = user == null ? null : user.userId();
        boolean hasValidTicket = false;
        if (user != null) {
            hasValidTicket = user.role() == UserRole.ADMIN
                    || eTicketMapper.selectLatestValidByUserAndSpot(currentUserId, spotId) != null;
        }
        TicketSlot passSlot = ensureDigitalPassSlot(spot);
        SpotInteractionService.SpotInteractionStats stats =
                spotInteractionService.getSpotStats(spot.getId(), currentUserId);
        return toSpotVO(spot, stats, hasValidTicket, passSlot, LocalDateTime.now());
    }

    public TicketSlot ensureDigitalPassSlot(ScenicSpot spot) {
        TicketSlot existing = ticketSlotMapper.selectDigitalPassSlotBySpotId(spot.getId());
        if (existing != null) {
            return existing;
        }
        TicketSlot created = TicketSlot.builder()
                .spotId(spot.getId())
                .playDate(DIGITAL_PASS_SENTINEL_DATE)
                .timeSlot(TimeSlot.DIGITAL_PASS.getCode())
                .saleStartTime(LocalDateTime.now().minusMinutes(5))
                .totalStock(DEFAULT_DIGITAL_PASS_STOCK)
                .availableStock(DEFAULT_DIGITAL_PASS_STOCK)
                .price(spot.getBasePrice() != null ? spot.getBasePrice() : BigDecimal.ZERO)
                .saleStatus(1)
                .version(0)
                .build();
        try {
            ticketSlotMapper.insert(created);
            return created;
        } catch (DuplicateKeyException dup) {
            return ticketSlotMapper.selectDigitalPassSlotBySpotId(spot.getId());
        }
    }

    public Map<Long, TicketSlot> loadOrProvisionDigitalPassMap(List<ScenicSpot> spots) {
        if (spots.isEmpty()) {
            return Map.of();
        }
        List<Long> spotIds = spots.stream().map(ScenicSpot::getId).toList();
        Map<Long, TicketSlot> map = new HashMap<>(
                ticketSlotMapper.selectDigitalPassSlotsBySpotIds(spotIds).stream()
                        .collect(Collectors.toMap(TicketSlot::getSpotId, Function.identity(), (a, b) -> a))
        );
        for (ScenicSpot s : spots) {
            if (!map.containsKey(s.getId())) {
                map.put(s.getId(), ensureDigitalPassSlot(s));
            }
        }
        return map;
    }

    public List<SlotAvailabilityVO> listSpotSlots(Long spotId, LocalDate startDate, LocalDate endDate) {
        // Ensure spot exists via multi-level cache first (rejects invalid spotId at BloomFilter)
        getSpotDetail(spotId);

        LocalDate effectiveStart = startDate != null ? startDate : LocalDate.now();
        LocalDate effectiveEnd = endDate != null ? endDate : effectiveStart.plusDays(7);
        if (effectiveEnd.isBefore(effectiveStart)) {
            throw new BizException(ErrorCode.BAD_REQUEST, "结束日期不能早于开始日期");
        }
        if (effectiveStart.plusDays(31).isBefore(effectiveEnd)) {
            throw new BizException(ErrorCode.BAD_REQUEST, "单次查询日期跨度不能超过 31 天");
        }

        LocalDateTime now = LocalDateTime.now();
        return ticketSlotMapper.selectBySpotAndDateRange(spotId, effectiveStart, effectiveEnd).stream()
                .map(slot -> toSlotVO(slot, now))
                .toList();
    }

    private SpotDetailVO toSpotVO(ScenicSpot s,
                                  SpotInteractionService.SpotInteractionStats stats,
                                  boolean hasValidTicket,
                                  TicketSlot passSlot,
                                  LocalDateTime now) {
        boolean passBookable = passSlot != null && isSlotBookable(passSlot, now);
        BigDecimal displayPrice = (passSlot != null && passSlot.getPrice() != null)
                ? passSlot.getPrice()
                : s.getBasePrice();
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
                .basePrice(displayPrice)
                .refundDeadlineHours(s.getRefundDeadlineHours())
                .status(s.getStatus())
                .likeCount(stats.likeCount())
                .likedByMe(stats.likedByMe())
                .commentCount(stats.commentCount())
                .avgRating(stats.avgRating())
                .virtualTourEnabled(VirtualTourService.isSceneReady(s.getCode()))
                .hasValidTicket(hasValidTicket)
                .passSlotId(passSlot != null ? passSlot.getId() : null)
                .totalStock(passSlot != null ? passSlot.getTotalStock() : 0)
                .availableStock(passSlot != null ? passSlot.getAvailableStock() : 0)
                .saleStartTime(passSlot != null ? passSlot.getSaleStartTime() : null)
                .saleStatus(passSlot != null ? passSlot.getSaleStatus() : 0)
                .bookable(passBookable)
                .build();
    }

    public static boolean isSlotExpired(TicketSlot slot, LocalDateTime now) {
        if (slot == null || slot.getPlayDate() == null) {
            return false;
        }
        if (Integer.valueOf(TimeSlot.DIGITAL_PASS.getCode()).equals(slot.getTimeSlot())) {
            return false;
        }
        int endHour = Integer.valueOf(2).equals(slot.getTimeSlot()) ? 16 : 12;
        int endMinute = Integer.valueOf(2).equals(slot.getTimeSlot()) ? 30 : 0;
        LocalDateTime slotEnd = slot.getPlayDate().atTime(endHour, endMinute);
        return now.isAfter(slotEnd);
    }

    public static boolean isSlotBookable(TicketSlot slot, LocalDateTime now) {
        boolean started = slot.getSaleStartTime() == null || !now.isBefore(slot.getSaleStartTime());
        boolean expired = isSlotExpired(slot, now);
        return Integer.valueOf(1).equals(slot.getSaleStatus())
                && started
                && !expired
                && slot.getAvailableStock() != null
                && slot.getAvailableStock() > 0;
    }

    private SlotAvailabilityVO toSlotVO(TicketSlot slot, LocalDateTime now) {
        return SlotAvailabilityVO.builder()
                .slotId(slot.getId())
                .spotId(slot.getSpotId())
                .playDate(slot.getPlayDate())
                .timeSlot(slot.getTimeSlot())
                .timeSlotLabel(TimeSlot.labelOf(slot.getTimeSlot()))
                .saleStartTime(slot.getSaleStartTime())
                .totalStock(slot.getTotalStock())
                .availableStock(slot.getAvailableStock())
                .price(slot.getPrice())
                .saleStatus(slot.getSaleStatus())
                .bookable(isSlotBookable(slot, now))
                .build();
    }
}
