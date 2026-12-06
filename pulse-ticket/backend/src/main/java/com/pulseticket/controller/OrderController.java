package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.RateLimit;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.SeckillRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.OrderVO;
import com.pulseticket.domain.vo.PageResultVO;
import com.pulseticket.domain.vo.SeckillResultVO;
import com.pulseticket.service.PaymentService;
import com.pulseticket.service.SeckillService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = "高并发抢票与订单查询")
@RestController
@RequestMapping("/api/v1/orders")
@RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
@RequiredArgsConstructor
public class OrderController {

    private final SeckillService seckillService;
    private final PaymentService paymentService;

    @Operation(summary = "高并发秒杀抢票（限流 + Redis Lua 原子预扣 + Outbox + RabbitMQ 异步建单）")
    @RateLimit(scope = "seckill", limit = 15, windowSeconds = 10)
    @PostMapping("/seckill")
    public ApiResult<SeckillResultVO> seckill(@Valid @RequestBody SeckillRequest request) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(seckillService.seckill(userId, request));
    }

    @Operation(summary = "轮询异步抢票排队结果")
    @GetMapping("/{orderNo}/result")
    public ApiResult<SeckillResultVO> result(@PathVariable Long orderNo) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(seckillService.getSeckillResult(userId, orderNo));
    }

    @Operation(summary = "游标/分页查询我的订单（批量查询消除 N+1，优先基于主键游标无 OFFSET 检索）")
    @GetMapping("/my")
    public ApiResult<PageResultVO<OrderVO>> myOrders(@RequestParam(required = false) Integer status,
                                                     @RequestParam(required = false) Long cursor,
                                                     @RequestParam(defaultValue = "1") int page,
                                                     @RequestParam(defaultValue = "10") int size) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(seckillService.listMyOrders(userId, status, cursor, page, size));
    }

    @Operation(summary = "查询订单详情")
    @GetMapping("/{orderNo}")
    public ApiResult<OrderVO> detail(@PathVariable Long orderNo) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(seckillService.getOrderDetail(userId, orderNo));
    }

    @Operation(summary = "主动取消待支付订单或规则内退票（CAS + 作废电子票 + 双端回补库存）")
    @PostMapping("/{orderNo}/cancel")
    public ApiResult<Void> cancel(@PathVariable Long orderNo) {
        Long userId = AuthContext.require().userId();
        paymentService.cancelOrRefund(userId, orderNo);
        return ApiResult.ok();
    }
}
