package com.pulseticket.infrastructure.cache;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedisSpotL2CacheStore implements SpotL2CacheStore {

    public static final String KEY_PREFIX = "spot:detail:";

    private final StringRedisTemplate stringRedisTemplate;

    @Override
    public Optional<String> getRaw(Long spotId) {
        return Optional.ofNullable(stringRedisTemplate.opsForValue().get(KEY_PREFIX + spotId));
    }

    @Override
    public void putRaw(Long spotId, String rawValue, Duration ttl) {
        stringRedisTemplate.opsForValue().set(KEY_PREFIX + spotId, rawValue, ttl);
    }

    @Override
    public void evict(Long spotId) {
        stringRedisTemplate.delete(KEY_PREFIX + spotId);
    }
}
