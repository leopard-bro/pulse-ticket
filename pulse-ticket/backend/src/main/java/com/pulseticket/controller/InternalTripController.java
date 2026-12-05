package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.domain.vo.SlotAvailabilityVO;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.domain.vo.TripAvailabilityVO;
import com.pulseticket.service.SpotService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@Tag(name = "跨项目联动接口（TripWeaver Agent）")
@RestController
@RequestMapping("/api/v1/internal")
@RequiredArgsConstructor
public class InternalTripController {

    private final SpotService spotService;

    @Operation(summary = "供 TripWeaver 多智能体行程规划引擎查询目标城市景区余票与闭馆规则")
    @GetMapping("/availability")
    public ApiResult<List<TripAvailabilityVO>> availability(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        List<SpotDetailVO> spots = spotService.listActiveSpots(city, null);
        List<TripAvailabilityVO> result = spots.stream().map(spot -> {
            List<SlotAvailabilityVO> slots = spotService.listSpotSlots(spot.getId(), startDate, endDate);
            return TripAvailabilityVO.builder()
                    .spotId(spot.getId())
                    .spotCode(spot.getCode())
                    .spotName(spot.getName())
                    .city(spot.getCity())
                    .openHours(spot.getOpenHours())
                    .closedDays(spot.getClosedDays())
                    .basePrice(spot.getBasePrice())
                    .slots(slots)
                    .build();
        }).toList();
        return ApiResult.ok(result);
    }
}
