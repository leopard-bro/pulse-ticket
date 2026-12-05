package com.pulseticket.infrastructure.cache;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.ResourceScriptSource;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedisRateLimiter implements RateLimiter {

    private static final String PREFIX = "ratelimit:";

    private final StringRedisTemplate stringRedisTemplate;
    private DefaultRedisScript<Long> rateLimitScript;

    @PostConstruct
    public void init() {
        rateLimitScript = new DefaultRedisScript<>();
        rateLimitScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/rate_limit.lua")));
        rateLimitScript.setResultType(Long.class);
    }

    @Override
    public boolean tryAcquire(String key, int limit, long windowMillis) {
        Long allowed = stringRedisTemplate.execute(
                rateLimitScript,
                List.of(PREFIX + key),
                String.valueOf(limit),
                String.valueOf(windowMillis)
        );
        return Long.valueOf(1L).equals(allowed);
    }
}
