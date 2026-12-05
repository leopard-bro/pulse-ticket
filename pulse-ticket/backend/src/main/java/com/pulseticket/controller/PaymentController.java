package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.CreatePaymentRequest;
import com.pulseticket.domain.dto.MockPayNotifyRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.ETicketVO;
import com.pulseticket.domain.vo.PaymentCashierVO;
import com.pulseticket.service.PaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = "模拟收银台与支付异步回调")
@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @Operation(summary = "创建模拟支付单并返回收银台参数")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @PostMapping("/create")
    public ApiResult<PaymentCashierVO> create(@Valid @RequestBody CreatePaymentRequest request) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(paymentService.createPayment(userId, request));
    }

    @Operation(summary = "模拟支付渠道异步回调（HMAC-SHA256 验签 + CAS 状态机 + 事务出票）")
    @PostMapping("/mock/notify")
    public ApiResult<ETicketVO> mockNotify(@Valid @RequestBody MockPayNotifyRequest request) {
        return ApiResult.ok(paymentService.handleMockNotify(request));
    }
}
