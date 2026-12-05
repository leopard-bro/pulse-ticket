package com.pulseticket.common.security;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.domain.enums.UserRole;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Arrays;

@Component
@RequiredArgsConstructor
public class JwtAuthInterceptor implements HandlerInterceptor {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtTokenProvider jwtTokenProvider;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String authHeader = request.getHeader("Authorization");
        AuthUser currentUser = null;
        if (StringUtils.hasText(authHeader) && authHeader.startsWith(BEARER_PREFIX)) {
            String token = authHeader.substring(BEARER_PREFIX.length()).trim();
            currentUser = jwtTokenProvider.parseToken(token);
            AuthContext.set(currentUser);
        }

        if (handler instanceof HandlerMethod handlerMethod) {
            RequireRole requireRole = resolveRequireRole(handlerMethod);
            if (requireRole != null) {
                if (currentUser == null) {
                    throw new BizException(ErrorCode.UNAUTHORIZED);
                }
                UserRole userRole = currentUser.role();
                boolean allowed = Arrays.stream(requireRole.value()).anyMatch(r -> r == userRole);
                if (!allowed) {
                    throw new BizException(ErrorCode.FORBIDDEN, "当前角色无权执行此操作");
                }
            }
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        AuthContext.clear();
    }

    private RequireRole resolveRequireRole(HandlerMethod handlerMethod) {
        RequireRole methodAnn = handlerMethod.getMethodAnnotation(RequireRole.class);
        if (methodAnn != null) {
            return methodAnn;
        }
        return handlerMethod.getBeanType().getAnnotation(RequireRole.class);
    }
}
