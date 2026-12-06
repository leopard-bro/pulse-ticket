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
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SpotService {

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

        return scenicSpotMapper.selectActiveList(city, keyword).stream()
                .map(s -> toSpotVO(s, currentUserId, isAdmin || validSpotIds.contains(s.getId())))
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
        return toSpotVO(spot, currentUserId, hasValidTicket);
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

    private SpotDetailVO toSpotVO(ScenicSpot s, Long currentUserId, boolean hasValidTicket) {
        SpotInteractionService.SpotInteractionStats stats =
                spotInteractionService.getSpotStats(s.getId(), currentUserId);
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
                .basePrice(s.getBasePrice())
                .refundDeadlineHours(s.getRefundDeadlineHours())
                .status(s.getStatus())
                .likeCount(stats.likeCount())
                .likedByMe(stats.likedByMe())
                .commentCount(stats.commentCount())
                .avgRating(stats.avgRating())
                .virtualTourEnabled(VirtualTourService.isSceneReady(s.getCode()))
                .hasValidTicket(hasValidTicket)
                .build();
    }

    private SlotAvailabilityVO toSlotVO(TicketSlot slot, LocalDateTime now) {
        boolean started = slot.getSaleStartTime() == null || !now.isBefore(slot.getSaleStartTime());
        boolean bookable = Integer.valueOf(1).equals(slot.getSaleStatus())
                && started
                && slot.getAvailableStock() != null
                && slot.getAvailableStock() > 0;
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
                .bookable(bookable)
                .build();
    }
}
