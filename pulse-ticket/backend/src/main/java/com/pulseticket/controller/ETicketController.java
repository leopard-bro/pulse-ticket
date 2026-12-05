package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.ETicketVO;
import com.pulseticket.service.ETicketService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Tag(name = "电子票夹与闸机检票")
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ETicketController {

    private final ETicketService eTicketService;

    @Operation(summary = "查询我的电子门票列表")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @GetMapping("/tickets/my")
    public ApiResult<List<ETicketVO>> myTickets(@RequestParam(required = false) Integer status) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(eTicketService.listMyTickets(userId, status));
    }

    @Operation(summary = "闸机查验电子票详情（需 GATE_STAFF 或 ADMIN）")
    @RequireRole({UserRole.GATE_STAFF, UserRole.ADMIN})
    @GetMapping("/admin/tickets/{ticketCode}")
    public ApiResult<ETicketVO> inspect(@PathVariable String ticketCode) {
        return ApiResult.ok(eTicketService.inspectTicket(ticketCode));
    }

    @Operation(summary = "闸机扫码/输码核销入园（CAS 同步核销门票与订单）")
    @RequireRole({UserRole.GATE_STAFF, UserRole.ADMIN})
    @PostMapping("/admin/tickets/{ticketCode}/check-in")
    public ApiResult<ETicketVO> checkIn(@PathVariable String ticketCode) {
        String operator = AuthContext.require().username();
        return ApiResult.ok(eTicketService.checkIn(ticketCode, operator));
    }
}
