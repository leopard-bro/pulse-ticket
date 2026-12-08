package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import com.pulseticket.common.RateLimit;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.common.security.RequireRole;
import com.pulseticket.domain.dto.LoginRequest;
import com.pulseticket.domain.dto.RegisterRequest;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.AuthTokenVO;
import com.pulseticket.domain.vo.UserProfileVO;
import com.pulseticket.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = "认证与账号管理")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @Operation(summary = "游客账号注册（支持同步绑定实名出行人）")
    @RateLimit(scope = "auth-register", limit = 15, windowSeconds = 60)
    @PostMapping("/register")
    public ApiResult<AuthTokenVO> register(@Valid @RequestBody RegisterRequest request) {
        return ApiResult.ok(authService.register(request));
    }

    @Operation(summary = "账号密码登录签发 JWT")
    @RateLimit(scope = "auth-login", limit = 30, windowSeconds = 60)
    @PostMapping("/login")
    public ApiResult<AuthTokenVO> login(@Valid @RequestBody LoginRequest request) {
        return ApiResult.ok(authService.login(request));
    }

    @Operation(summary = "获取当前登录用户信息")
    @RequireRole({UserRole.USER, UserRole.GATE_STAFF, UserRole.ADMIN})
    @GetMapping("/me")
    public ApiResult<UserProfileVO> me() {
        AuthUser current = AuthContext.require();
        return ApiResult.ok(authService.getProfile(current.userId()));
    }
}
