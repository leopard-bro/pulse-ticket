package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * Thread-safe in-memory stand-in for RedisSpotLikeStore used in offline tests.
 */
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class InMemorySpotLikeStore implements SpotLikeStore {

    private final ConcurrentHashMap<Long, Set<Long>> store = new ConcurrentHashMap<>();

    @Override
    public ToggleResult toggleLike(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader) {
        Set<Long> users = getOrLoad(spotId, dbUserIdsLoader);
        synchronized (users) {
            boolean liked;
            if (users.contains(userId)) {
                users.remove(userId);
                liked = false;
            } else {
                users.add(userId);
                liked = true;
            }
            return new ToggleResult(liked, users.size());
        }
    }

    @Override
    public void syncLike(Long spotId, Long userId, boolean liked) {
        Set<Long> users = store.get(spotId);
        if (users == null) {
            return;
        }
        synchronized (users) {
            if (liked) {
                users.add(userId);
            } else {
                users.remove(userId);
            }
        }
    }

    @Override
    public long countLikes(Long spotId, Supplier<Collection<Long>> dbUserIdsLoader) {
        Set<Long> users = getOrLoad(spotId, dbUserIdsLoader);
        synchronized (users) {
            return users.size();
        }
    }

    @Override
    public boolean isLikedBy(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader) {
        if (userId == null) {
            return false;
        }
        Set<Long> users = getOrLoad(spotId, dbUserIdsLoader);
        synchronized (users) {
            return users.contains(userId);
        }
    }

    @Override
    public void evict(Long spotId) {
        store.remove(spotId);
    }

    public void clear() {
        store.clear();
    }

    private Set<Long> getOrLoad(Long spotId, Supplier<Collection<Long>> dbUserIdsLoader) {
        return store.computeIfAbsent(spotId, id -> {
            Set<Long> loaded = new HashSet<>();
            Collection<Long> fromDb = dbUserIdsLoader.get();
            if (fromDb != null) {
                loaded.addAll(fromDb);
            }
            return loaded;
        });
    }
}
