package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory BloomFilter stand-in used only in offline tests when Redisson is disabled.
 */
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class InMemorySpotBloomFilter implements SpotBloomFilter {

    private final Set<Long> ids = ConcurrentHashMap.newKeySet();

    @Override
    public void initIfAbsent(long expectedInsertions, double falseProbability) {
        // no-op for in-memory set
    }

    @Override
    public boolean mightContain(Long spotId) {
        return spotId != null && ids.contains(spotId);
    }

    @Override
    public void add(Long spotId) {
        if (spotId != null) {
            ids.add(spotId);
        }
    }

    public void clear() {
        ids.clear();
    }
}
