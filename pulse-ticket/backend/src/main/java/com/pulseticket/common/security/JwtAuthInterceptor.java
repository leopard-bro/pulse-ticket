package com.pulseticket.common.security;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.domain.enums.UserRole;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Arrays;

@Slf4j
@Component
@RequiredArgsConstructor
public class JwtAuthInterceptor implements HandlerInterceptor {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtTokenProvider jwtTokenProvider;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        AuthContext.clear();
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        RequireRole requireRole = (handler instanceof HandlerMethod hm) ? resolveRequireRole(hm) : null;

        String authHeader = request.getHeader("Authorization");
        AuthUser currentUser = null;
        if (StringUtils.hasText(authHeader) && authHeader.startsWith(BEARER_PREFIX)) {
            String token = authHeader.substring(BEARER_PREFIX.length()).trim();
            try {
                currentUser = jwtTokenProvider.parseToken(token);
            } catch (BizException ex) {
                // Protected routes reject invalid/expired tokens with 401;
                // public routes degrade gracefully to anonymous so stale client tokens don't break browsing.
                if (requireRole != null) {
                    throw ex;
                }
                log.debug("Ignoring expired/invalid bearer token on public endpoint {}: {}",
                        request.getRequestURI(), ex.getMessage());
            }
        }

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

        if (currentUser != null) {
            AuthContext.set(currentUser);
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
