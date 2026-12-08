package com.pulseticket.infrastructure.cache;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.ResourceScriptSource;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.function.Supplier;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedisSpotLikeStore implements SpotLikeStore {

    private static final String KEY_PREFIX = "spot:like:users:";
    private static final String INIT_SENTINEL = "__INIT__";
    private static final long TTL_SECONDS = 86400L;

    private final StringRedisTemplate stringRedisTemplate;
    private DefaultRedisScript<List> toggleScript;

    @PostConstruct
    public void init() {
        toggleScript = new DefaultRedisScript<>();
        toggleScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/spot_like_toggle.lua")));
        toggleScript.setResultType(List.class);
    }

    @Override
    public ToggleResult toggleLike(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader) {
        String key = KEY_PREFIX + spotId;
        List<?> res = executeToggle(key, userId);
        if (res == null || res.size() < 2 || ((Number) res.get(0)).longValue() == -1L) {
            hydrateFromDb(key, dbUserIdsLoader);
            res = executeToggle(key, userId);
        }
        boolean liked = res != null && ((Number) res.get(0)).longValue() == 1L;
        long count = res == null ? 0L : Math.max(0L, ((Number) res.get(1)).longValue());
        return new ToggleResult(liked, count);
    }

    @Override
    public void syncLike(Long spotId, Long userId, boolean liked) {
        String key = KEY_PREFIX + spotId;
        if (!Boolean.TRUE.equals(stringRedisTemplate.hasKey(key))) {
            return;
        }
        if (liked) {
            stringRedisTemplate.opsForSet().add(key, String.valueOf(userId));
        } else {
            stringRedisTemplate.opsForSet().remove(key, String.valueOf(userId));
        }
        stringRedisTemplate.expire(key, Duration.ofSeconds(TTL_SECONDS));
    }

    @Override
    public long countLikes(Long spotId, Supplier<Collection<Long>> dbUserIdsLoader) {
        String key = KEY_PREFIX + spotId;
        ensureHydrated(key, dbUserIdsLoader);
        Long size = stringRedisTemplate.opsForSet().size(key);
        return size == null ? 0L : Math.max(0L, size - 1L);
    }

    @Override
    public boolean isLikedBy(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader) {
        if (userId == null) {
            return false;
        }
        String key = KEY_PREFIX + spotId;
        ensureHydrated(key, dbUserIdsLoader);
        return Boolean.TRUE.equals(stringRedisTemplate.opsForSet().isMember(key, String.valueOf(userId)));
    }

    @Override
    public void evict(Long spotId) {
        stringRedisTemplate.delete(KEY_PREFIX + spotId);
    }

    private List<?> executeToggle(String key, Long userId) {
        return stringRedisTemplate.execute(
                toggleScript,
                List.of(key),
                String.valueOf(userId),
                String.valueOf(TTL_SECONDS)
        );
    }

    private void ensureHydrated(String key, Supplier<Collection<Long>> dbUserIdsLoader) {
        if (!Boolean.TRUE.equals(stringRedisTemplate.hasKey(key))) {
            hydrateFromDb(key, dbUserIdsLoader);
        }
    }

    private void hydrateFromDb(String key, Supplier<Collection<Long>> dbUserIdsLoader) {
        Collection<Long> dbUserIds = dbUserIdsLoader.get();
        List<String> members = new ArrayList<>((dbUserIds == null ? 0 : dbUserIds.size()) + 1);
        members.add(INIT_SENTINEL);
        if (dbUserIds != null) {
            for (Long uid : dbUserIds) {
                members.add(String.valueOf(uid));
            }
        }
        stringRedisTemplate.opsForSet().add(key, members.toArray(String[]::new));
        stringRedisTemplate.expire(key, Duration.ofSeconds(TTL_SECONDS));
    }
}
