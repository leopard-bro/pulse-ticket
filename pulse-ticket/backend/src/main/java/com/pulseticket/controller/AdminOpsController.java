package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.service.SeckillService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@Tag(name = "运营管理与高并发预热")
@RestController
@RequestMapping("/api/v1/admin")
@RequireRole({UserRole.ADMIN})
@RequiredArgsConstructor
public class AdminOpsController {

    private final SeckillService seckillService;

    @Operation(summary = "预热指定场次库存与活跃证件集合进 Redis")
    @PostMapping("/slots/{slotId}/warmup")
    public ApiResult<Map<String, Object>> warmupSlot(@PathVariable Long slotId) {
        int stock = seckillService.warmupSlot(slotId);
        return ApiResult.ok(Map.of(
                "slotId", slotId,
                "warmedStock", stock
        ));
    }
}
