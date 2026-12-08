package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.CreateVisitorRequest;
import com.pulseticket.domain.dto.UpdateVisitorRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.VisitorVO;
import com.pulseticket.service.VisitorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Tag(name = "常用实名出行人管理")
@RestController
@RequestMapping("/api/v1/visitors")
@RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
@RequiredArgsConstructor
public class VisitorController {

    private final VisitorService visitorService;

    @Operation(summary = "查询当前用户的常用出行人列表")
    @GetMapping
    public ApiResult<List<VisitorVO>> list() {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(visitorService.listVisitors(userId));
    }

    @Operation(summary = "新增实名出行人（证件号脱敏+SHA256摘要存储）")
    @PostMapping
    public ApiResult<VisitorVO> create(@Valid @RequestBody CreateVisitorRequest request) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(visitorService.createVisitor(userId, request));
    }

    @Operation(summary = "编辑常用实名出行人信息")
    @PutMapping("/{visitorId}")
    public ApiResult<VisitorVO> update(@PathVariable Long visitorId,
                                       @Valid @RequestBody UpdateVisitorRequest request) {
        Long userId = AuthContext.require().userId();
        return ApiResult.ok(visitorService.updateVisitor(userId, visitorId, request));
    }

    @Operation(summary = "设为默认出行人")
    @PutMapping("/{visitorId}/default")
    public ApiResult<Void> setDefault(@PathVariable Long visitorId) {
        Long userId = AuthContext.require().userId();
        visitorService.setDefaultVisitor(userId, visitorId);
        return ApiResult.ok();
    }

    @Operation(summary = "删除常用出行人")
    @DeleteMapping("/{visitorId}")
    public ApiResult<Void> delete(@PathVariable Long visitorId) {
        Long userId = AuthContext.require().userId();
        visitorService.deleteVisitor(userId, visitorId);
        return ApiResult.ok();
    }
}
