package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.BatchScheduleSlotsRequest;
import com.pulseticket.domain.dto.SaveSpotRequest;
import com.pulseticket.domain.dto.UpdateSpotPassPoolRequest;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.StockReconcileLog;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.DashboardOverviewVO;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.service.AdminOpsService;
import com.pulseticket.service.SeckillService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@Tag(name = "运营管理、库存对账与消息监控")
@RestController
@RequestMapping("/api/v1/admin")
@RequireRole({UserRole.ADMIN})
@RequiredArgsConstructor
public class AdminOpsController {

    private final SeckillService seckillService;
    private final AdminOpsService adminOpsService;

    @Operation(summary = "运营总览大盘指标（订单状态分布 + Outbox 积压统计）")
    @RequireRole({UserRole.ADMIN, UserRole.GATE_STAFF})
    @GetMapping("/dashboard/overview")
    public ApiResult<DashboardOverviewVO> overview() {
        return ApiResult.ok(adminOpsService.getDashboardOverview());
    }

    @Operation(summary = "查询全部景区（含下架）")
    @GetMapping("/spots")
    public ApiResult<List<ScenicSpot>> listAllSpots() {
        return ApiResult.ok(adminOpsService.listAllSpots());
    }

    @Operation(summary = "查询全部 3D 景区数字票池配置与实时余票")
    @GetMapping("/pass-pools")
    public ApiResult<List<SpotDetailVO>> listSpotPassPools() {
        return ApiResult.ok(adminOpsService.listSpotPassPools());
    }

    @Operation(summary = "更新指定景区的 3D 数字票池（总量、票价、整点开售时间）并自动同步 Redis 缓存")
    @PutMapping("/spots/{spotId}/pass-pool")
    public ApiResult<SpotDetailVO> updateSpotPassPool(@PathVariable Long spotId,
                                                      @Valid @RequestBody UpdateSpotPassPoolRequest request) {
        return ApiResult.ok(adminOpsService.updateSpotPassPool(spotId, request));
    }

    @Operation(summary = "新增景区并同步注册布隆过滤器")
    @PostMapping("/spots")
    public ApiResult<ScenicSpot> createSpot(@Valid @RequestBody SaveSpotRequest request) {
        return ApiResult.ok(adminOpsService.createSpot(request));
    }

    @Operation(summary = "编辑景区信息并清理多级缓存")
    @PutMapping("/spots/{spotId}")
    public ApiResult<ScenicSpot> updateSpot(@PathVariable Long spotId, @Valid @RequestBody SaveSpotRequest request) {
        return ApiResult.ok(adminOpsService.updateSpot(spotId, request));
    }

    @Operation(summary = "按日期区间批量排期放票（自动跳过景区闭馆日并可选预热 Redis）")
    @PostMapping("/slots/batch")
    public ApiResult<Map<String, Object>> batchScheduleSlots(@Valid @RequestBody BatchScheduleSlotsRequest request) {
        List<TicketSlot> created = adminOpsService.batchScheduleSlots(request);
        return ApiResult.ok(Map.of(
                "createdCount", created.size(),
                "slots", created
        ));
    }

    @Operation(summary = "预热指定场次库存与活跃证件集合进 Redis")
    @PostMapping("/slots/{slotId}/warmup")
    public ApiResult<Map<String, Object>> warmupSlot(@PathVariable Long slotId) {
        int stock = seckillService.warmupSlot(slotId);
        return ApiResult.ok(Map.of(
                "slotId", slotId,
                "warmedStock", stock
        ));
    }

    @Operation(summary = "执行指定场次 Redis ↔ MySQL 零超卖守恒对账")
    @PostMapping("/reconcile/slots/{slotId}")
    public ApiResult<StockReconcileLog> reconcileSlot(@PathVariable Long slotId) {
        String operator = AuthContext.require().username();
        return ApiResult.ok(adminOpsService.reconcileSlot(slotId, operator));
    }

    @Operation(summary = "查询历史库存对账日志")
    @GetMapping("/reconcile/logs")
    public ApiResult<List<StockReconcileLog>> reconcileLogs(
            @RequestParam(required = false) Long slotId,
            @RequestParam(defaultValue = "20") int limit) {
        return ApiResult.ok(adminOpsService.listReconcileLogs(slotId, limit));
    }

    @Operation(summary = "查询本地消息表 Outbox 投递状态列表")
    @GetMapping("/outbox/messages")
    public ApiResult<List<LocalMessage>> outboxMessages(
            @RequestParam(required = false) Integer status,
            @RequestParam(defaultValue = "30") int limit) {
        return ApiResult.ok(adminOpsService.listOutboxMessages(status, limit));
    }

    @Operation(summary = "手动重置并重投指定 Outbox 消息")
    @PostMapping("/outbox/messages/{msgId}/retry")
    public ApiResult<Map<String, Object>> retryOutbox(@PathVariable String msgId) {
        boolean dispatched = adminOpsService.manualRetryOutbox(msgId);
        return ApiResult.ok(Map.of(
                "msgId", msgId,
                "dispatched", dispatched
        ));
    }
}
