package com.pulseticket.infrastructure.cache;

import lombok.RequiredArgsConstructor;
import org.redisson.api.RBloomFilter;
import org.redisson.api.RedissonClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedissonSpotBloomFilter implements SpotBloomFilter {

    public static final String BLOOM_KEY = "bf:spot:ids";

    private final RedissonClient redissonClient;

    private RBloomFilter<Long> bloomFilter() {
        return redissonClient.getBloomFilter(BLOOM_KEY);
    }

    @Override
    public void initIfAbsent(long expectedInsertions, double falseProbability) {
        bloomFilter().tryInit(expectedInsertions, falseProbability);
    }

    @Override
    public boolean mightContain(Long spotId) {
        if (spotId == null || spotId <= 0) {
            return false;
        }
        return bloomFilter().contains(spotId);
    }

    @Override
    public void add(Long spotId) {
        if (spotId != null && spotId > 0) {
            bloomFilter().add(spotId);
        }
    }
}
