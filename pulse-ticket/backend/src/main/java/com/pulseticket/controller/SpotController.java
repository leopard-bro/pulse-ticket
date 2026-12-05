package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.domain.vo.SlotAvailabilityVO;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.service.SpotService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@Tag(name = "景区与分时余票（高频读链路）")
@RestController
@RequestMapping("/api/v1/spots")
@RequiredArgsConstructor
public class SpotController {

    private final SpotService spotService;

    @Operation(summary = "查询开放景区列表（支持城市/关键词筛选）")
    @GetMapping
    public ApiResult<List<SpotDetailVO>> list(@RequestParam(required = false) String city,
                                              @RequestParam(required = false) String keyword) {
        return ApiResult.ok(spotService.listActiveSpots(city, keyword));
    }

    @Operation(summary = "查询景区详情（BloomFilter -> Caffeine L1 -> Redis L2 + Redisson 防击穿锁）")
    @GetMapping("/{spotId}")
    public ApiResult<SpotDetailVO> detail(@PathVariable Long spotId) {
        return ApiResult.ok(spotService.getSpotDetail(spotId));
    }

    @Operation(summary = "查询指定日期区间景区上下午分时余票")
    @GetMapping("/{spotId}/slots")
    public ApiResult<List<SlotAvailabilityVO>> slots(
            @PathVariable Long spotId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return ApiResult.ok(spotService.listSpotSlots(spotId, startDate, endDate));
    }
}
