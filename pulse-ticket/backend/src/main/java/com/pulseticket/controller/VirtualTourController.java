package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.VirtualTourAccessVO;
import com.pulseticket.service.VirtualTourService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "3D 虚拟景点漫游准入与场景配置")
@RestController
@RequestMapping("/api/v1/spots")
@RequiredArgsConstructor
public class VirtualTourController {

    private final VirtualTourService virtualTourService;

    @Operation(summary = "校验持票准入并返回 3D 虚拟景点场景元数据与导览热点（不自动核销电子票）")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @GetMapping("/{spotId}/virtual-tour/access")
    public ApiResult<VirtualTourAccessVO> access(@PathVariable Long spotId) {
        AuthUser currentUser = AuthContext.require();
        return ApiResult.ok(virtualTourService.verifyAndGetAccess(currentUser, spotId));
    }
}
