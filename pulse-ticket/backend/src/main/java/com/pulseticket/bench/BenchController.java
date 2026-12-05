package com.pulseticket.bench;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.SeckillRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.SeckillResultVO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Benchmark & SQL-tuning experiment endpoints.
 * Activated ONLY when Spring profile 'bench' is enabled, keeping production API surface clean.
 */
@Tag(name = "压测对照与慢 SQL 调优实验（仅 bench Profile 生效）")
@RestController
@Profile("bench")
@RequestMapping("/api/bench")
@RequiredArgsConstructor
public class BenchController {

    private final BenchSeckillService benchSeckillService;
    private final BenchSqlTuningService benchSqlTuningService;

    @Operation(summary = "【压测 Baseline】纯 MySQL 同步行锁事务秒杀接口")
    @RequireRole({UserRole.USER, UserRole.ADMIN})
    @PostMapping("/orders/seckill-sync")
    public ApiResult<SeckillResultVO> seckillSync(@Valid @RequestBody SeckillRequest request) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(benchSeckillService.seckillSyncBaseline(userId, request));
    }

    @Operation(summary = "高速批量灌入模拟历史订单数据（支持最高 100 万行）")
    @RequireRole({UserRole.ADMIN})
    @PostMapping("/orders/seed")
    public ApiResult<Map<String, Object>> seedOrders(
            @RequestParam(defaultValue = "1") long spotId,
            @RequestParam(defaultValue = "1") long slotId,
            @RequestParam(defaultValue = "100000") int count,
            @RequestParam(defaultValue = "20000") int batchSize) {
        return ApiResult.ok(benchSqlTuningService.seedHistoricalOrders(spotId, slotId, count, batchSize));
    }

    @Operation(summary = "【慢 SQL 对照组】传统 OFFSET 深分页查询")
    @GetMapping("/orders/scan-legacy")
    public ApiResult<Map<String, Object>> scanLegacy(
            @RequestParam(defaultValue = "1") Long slotId,
            @RequestParam(defaultValue = "800000") int offset,
            @RequestParam(defaultValue = "20") int limit) {
        return ApiResult.ok(benchSqlTuningService.scanLegacy(slotId, offset, limit));
    }

    @Operation(summary = "【调优组 1】延迟关联（Deferred Join）深分页查询")
    @GetMapping("/orders/scan-deferred")
    public ApiResult<Map<String, Object>> scanDeferred(
            @RequestParam(defaultValue = "1") Long slotId,
            @RequestParam(defaultValue = "800000") int offset,
            @RequestParam(defaultValue = "20") int limit) {
        return ApiResult.ok(benchSqlTuningService.scanDeferredJoin(slotId, offset, limit));
    }

    @Operation(summary = "【调优组 2】游标法（Seek Method）深分页查询")
    @GetMapping("/orders/scan-cursor")
    public ApiResult<Map<String, Object>> scanCursor(
            @RequestParam(defaultValue = "1") Long slotId,
            @RequestParam(defaultValue = "800000") long lastId,
            @RequestParam(defaultValue = "20") int limit) {
        return ApiResult.ok(benchSqlTuningService.scanCursor(slotId, lastId, limit));
    }

    @Operation(summary = "输出三组深分页 SQL 的实时 EXPLAIN 执行计划")
    @GetMapping("/orders/explain")
    public ApiResult<Map<String, Object>> explain(
            @RequestParam(defaultValue = "1") Long slotId,
            @RequestParam(defaultValue = "800000") int offset,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(defaultValue = "800000") long lastId) {
        return ApiResult.ok(benchSqlTuningService.explainAll(slotId, offset, limit, lastId));
    }
}
