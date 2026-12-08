package com.pulseticket.infrastructure.cache;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.mapper.ScenicSpotMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Multi-level scenic spot detail cache:
 * 1. BloomFilter (bf:spot:ids) -> blocks nonexistent spotIds (anti-penetration)
 * 2. Caffeine L1 (5s short TTL) -> nanosecond local reads absorbing 90%+ hot traffic
 * 3. Redis L2 (base TTL + random jitter) -> shared cache preventing avalanche
 * 4. Redisson distributed mutex lock + Double-Checked Locking -> single-flight rebuild preventing cache breakdown
 */
@Slf4j
@Service
public class MultiLevelSpotCacheService {

    public static final String NULL_SENTINEL = "__NULL__";
    public static final String REBUILD_LOCK_PREFIX = "lock:spot:rebuild:";

    private final SpotBloomFilter spotBloomFilter;
    private final Cache<Long, Optional<ScenicSpot>> spotL1Cache;
    private final SpotL2CacheStore spotL2CacheStore;
    private final DistributedLockProvider lockProvider;
    private final ScenicSpotMapper scenicSpotMapper;
    private final ObjectMapper objectMapper;
    private final PulseTicketProperties properties;

    public MultiLevelSpotCacheService(SpotBloomFilter spotBloomFilter,
                                      @Qualifier("spotL1Cache") Cache<Long, Optional<ScenicSpot>> spotL1Cache,
                                      SpotL2CacheStore spotL2CacheStore,
                                      DistributedLockProvider lockProvider,
                                      ScenicSpotMapper scenicSpotMapper,
                                      ObjectMapper objectMapper,
                                      PulseTicketProperties properties) {
        this.spotBloomFilter = spotBloomFilter;
        this.spotL1Cache = spotL1Cache;
        this.spotL2CacheStore = spotL2CacheStore;
        this.lockProvider = lockProvider;
        this.scenicSpotMapper = scenicSpotMapper;
        this.objectMapper = objectMapper;
        this.properties = properties;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        if (properties.getCache().isBloomWarmupOnStartup()) {
            try {
                warmupBloomFilter();
            } catch (Exception ex) {
                log.warn("Bloom filter startup warmup skipped due to infra unavailability: {}", ex.getMessage());
            }
        }
    }

    public int warmupBloomFilter() {
        spotBloomFilter.initIfAbsent(100_000L, 0.01);
        List<Long> ids = scenicSpotMapper.selectAllActiveIds();
        for (Long id : ids) {
            spotBloomFilter.add(id);
            evictSpot(id);
        }
        log.info("Warmed up spot BloomFilter with {} active scenic spot IDs", ids.size());
        return ids.size();
    }

    public void registerSpotId(Long spotId) {
        if (spotId != null && spotId > 0) {
            spotBloomFilter.add(spotId);
        }
    }

    public void evictSpot(Long spotId) {
        if (spotId == null) {
            return;
        }
        spotL1Cache.invalidate(spotId);
        spotL2CacheStore.evict(spotId);
    }

    public Optional<ScenicSpot> getSpotDetail(Long spotId) {
        if (spotId == null || spotId <= 0) {
            return Optional.empty();
        }

        // Layer 0: BloomFilter anti-penetration guard
        if (!spotBloomFilter.mightContain(spotId)) {
            log.debug("BloomFilter rejected nonexistent spotId={}", spotId);
            return Optional.empty();
        }

        // Layer 1: Caffeine local cache
        Optional<ScenicSpot> l1Hit = spotL1Cache.getIfPresent(spotId);
        if (l1Hit != null) {
            return l1Hit;
        }

        // Layer 2: Redis distributed cache
        Optional<ScenicSpot> l2Hit = readFromL2AndPopulateL1(spotId);
        if (l2Hit != null) {
            return l2Hit;
        }

        // Layer 3: Single-flight cache rebuild with distributed mutex lock + Double-Checked Locking
        String lockKey = REBUILD_LOCK_PREFIX + spotId;
        long waitMs = properties.getCache().getRebuildLockWaitMs();
        long leaseMs = properties.getCache().getRebuildLockLeaseMs();

        try (DistributedLockProvider.LockHandle handle = lockProvider.tryLock(lockKey, waitMs, leaseMs)) {
            if (!handle.isAcquired()) {
                // Re-check caches once before falling back to DB to protect hot keys
                Optional<ScenicSpot> retryL1 = spotL1Cache.getIfPresent(spotId);
                if (retryL1 != null) {
                    return retryL1;
                }
                Optional<ScenicSpot> retryL2 = readFromL2AndPopulateL1(spotId);
                if (retryL2 != null) {
                    return retryL2;
                }
                return loadDirectlyWithoutCaching(spotId);
            }

            // Double-check L1 & L2 inside mutex lock
            Optional<ScenicSpot> doubleCheckL1 = spotL1Cache.getIfPresent(spotId);
            if (doubleCheckL1 != null) {
                return doubleCheckL1;
            }
            Optional<ScenicSpot> doubleCheckL2 = readFromL2AndPopulateL1(spotId);
            if (doubleCheckL2 != null) {
                return doubleCheckL2;
            }

            // Query DB once and populate both L2 (with randomized TTL) and L1
            ScenicSpot spot = scenicSpotMapper.selectById(spotId);
            if (spot == null || !Integer.valueOf(1).equals(spot.getStatus())) {
                Duration nullTtl = Duration.ofSeconds(properties.getCache().getNullTtlSeconds());
                spotL2CacheStore.putRaw(spotId, NULL_SENTINEL, nullTtl);
                spotL1Cache.put(spotId, Optional.empty());
                return Optional.empty();
            }

            Duration jitteredTtl = computeJitteredL2Ttl();
            spotL2CacheStore.putRaw(spotId, serialize(spot), jitteredTtl);
            Optional<ScenicSpot> result = Optional.of(spot);
            spotL1Cache.put(spotId, result);
            return result;
        }
    }

    /**
     * Returns null on cache miss, Optional.empty() on cached null sentinel, or Optional.of(spot) on hit.
     */
    private Optional<ScenicSpot> readFromL2AndPopulateL1(Long spotId) {
        Optional<String> rawOpt = spotL2CacheStore.getRaw(spotId);
        if (rawOpt.isEmpty()) {
            return null;
        }
        String raw = rawOpt.get();
        if (NULL_SENTINEL.equals(raw)) {
            spotL1Cache.put(spotId, Optional.empty());
            return Optional.empty();
        }
        ScenicSpot spot = deserialize(raw);
        if (spot == null) {
            spotL2CacheStore.evict(spotId);
            return null;
        }
        Optional<ScenicSpot> result = Optional.of(spot);
        spotL1Cache.put(spotId, result);
        return result;
    }

    private Optional<ScenicSpot> loadDirectlyWithoutCaching(Long spotId) {
        ScenicSpot spot = scenicSpotMapper.selectById(spotId);
        if (spot == null || !Integer.valueOf(1).equals(spot.getStatus())) {
            return Optional.empty();
        }
        return Optional.of(spot);
    }

    private Duration computeJitteredL2Ttl() {
        long base = properties.getCache().getL2BaseTtlSeconds();
        long jitter = properties.getCache().getL2JitterSeconds();
        long extra = jitter > 0 ? ThreadLocalRandom.current().nextLong(jitter + 1) : 0L;
        return Duration.ofSeconds(base + extra);
    }

    private String serialize(ScenicSpot spot) {
        try {
            return objectMapper.writeValueAsString(spot);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize ScenicSpot", e);
        }
    }

    private ScenicSpot deserialize(String json) {
        try {
            return objectMapper.readValue(json, ScenicSpot.class);
        } catch (JsonProcessingException e) {
            log.warn("Corrupted ScenicSpot JSON in L2 cache, evicting: {}", e.getMessage());
            return null;
        }
    }
}
