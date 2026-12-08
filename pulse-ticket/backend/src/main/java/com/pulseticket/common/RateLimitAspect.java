package com.pulseticket.common;

import com.pulseticket.common.security.AuthContext;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.infrastructure.cache.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Aspect
@Component
@RequiredArgsConstructor
public class RateLimitAspect {

    private final RateLimiter rateLimiter;
    private final PulseTicketProperties properties;

    @Around("@annotation(rateLimit)")
    public Object enforce(ProceedingJoinPoint joinPoint, RateLimit rateLimit) throws Throwable {
        String identity = resolveIdentity();
        String key = rateLimit.scope() + ":" + identity;
        long windowMs = rateLimit.windowSeconds() * 1000L;
        if (!rateLimiter.tryAcquire(key, rateLimit.limit(), windowMs)) {
            throw new BizException(ErrorCode.TOO_MANY_REQUESTS, "操作过于频繁，请稍后再试");
        }
        return joinPoint.proceed();
    }

    private String resolveIdentity() {
        AuthUser user = AuthContext.get();
        if (user != null) {
            return "u:" + user.userId();
        }
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            if (properties.getSecurity().isTrustForwardedHeaders()) {
                String forwarded = request.getHeader("X-Forwarded-For");
                if (forwarded != null && !forwarded.isBlank()) {
                    return "ip:" + forwarded.split(",")[0].trim();
                }
            }
            return "ip:" + request.getRemoteAddr();
        }
        return "anon";
    }
}
