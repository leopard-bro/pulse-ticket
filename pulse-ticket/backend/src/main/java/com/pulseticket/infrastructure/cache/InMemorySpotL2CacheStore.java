package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory L2 cache stand-in for offline tests when Redis is disabled.
 */
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class InMemorySpotL2CacheStore implements SpotL2CacheStore {

    private record Entry(String value, long expireAtMillis) {
    }

    private final ConcurrentHashMap<Long, Entry> store = new ConcurrentHashMap<>();

    @Override
    public Optional<String> getRaw(Long spotId) {
        Entry entry = store.get(spotId);
        if (entry == null) {
            return Optional.empty();
        }
        if (System.currentTimeMillis() > entry.expireAtMillis()) {
            store.remove(spotId);
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }

    @Override
    public void putRaw(Long spotId, String rawValue, Duration ttl) {
        store.put(spotId, new Entry(rawValue, System.currentTimeMillis() + ttl.toMillis()));
    }

    @Override
    public void evict(Long spotId) {
        store.remove(spotId);
    }

    public void clear() {
        store.clear();
    }
}
