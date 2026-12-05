package com.pulseticket.infrastructure.cache;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.mapper.ScenicSpotMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MultiLevelSpotCacheServiceTest {

    @Mock
    private ScenicSpotMapper scenicSpotMapper;

    private InMemorySpotBloomFilter bloomFilter;
    private Cache<Long, Optional<ScenicSpot>> l1Cache;
    private InMemorySpotL2CacheStore l2Store;
    private LocalDistributedLockProvider lockProvider;
    private MultiLevelSpotCacheService cacheService;

    @BeforeEach
    void setUp() {
        bloomFilter = new InMemorySpotBloomFilter();
        l1Cache = Caffeine.newBuilder()
                .maximumSize(1000)
                .expireAfterWrite(Duration.ofSeconds(5))
                .build();
        l2Store = new InMemorySpotL2CacheStore();
        lockProvider = new LocalDistributedLockProvider();
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        PulseTicketProperties props = new PulseTicketProperties();

        cacheService = new MultiLevelSpotCacheService(
                bloomFilter, l1Cache, l2Store, lockProvider, scenicSpotMapper, objectMapper, props);
    }

    @Test
    void shouldBlockNonexistentIdAtBloomFilterWithoutHittingDatabase() {
        Optional<ScenicSpot> result = cacheService.getSpotDetail(999999L);

        assertThat(result).isEmpty();
        verifyNoInteractions(scenicSpotMapper);
    }

    @Test
    void shouldPreventCacheBreakdownUnder50ConcurrentThreadsSingleFlight() throws Exception {
        Long spotId = 1L;
        bloomFilter.add(spotId);
        ScenicSpot spot = ScenicSpot.builder()
                .id(spotId)
                .code("PALACE_MUSEUM")
                .name("故宫博物院")
                .city("北京")
                .basePrice(new BigDecimal("60.00"))
                .status(1)
                .build();

        AtomicInteger dbCallCount = new AtomicInteger(0);
        when(scenicSpotMapper.selectById(spotId)).thenAnswer(inv -> {
            dbCallCount.incrementAndGet();
            Thread.sleep(40); // simulate DB latency during cache rebuild
            return spot;
        });

        int threads = 50;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<Optional<ScenicSpot>>> futures = new CopyOnWriteArrayList<>();

        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                startLatch.await();
                return cacheService.getSpotDetail(spotId);
            }));
        }

        startLatch.countDown();
        for (Future<Optional<ScenicSpot>> future : futures) {
            Optional<ScenicSpot> res = future.get(10, TimeUnit.SECONDS);
            assertThat(res).isPresent();
            assertThat(res.get().getName()).isEqualTo("故宫博物院");
        }
        pool.shutdownNow();

        // Key single-flight assertion: 50 concurrent cache misses hit DB strictly once!
        assertThat(dbCallCount.get()).isEqualTo(1);
        verify(scenicSpotMapper, times(1)).selectById(spotId);
    }

    @Test
    void shouldCacheNullSentinelWhenBloomFilterHasFalsePositive() {
        Long ghostId = 888L;
        bloomFilter.add(ghostId); // simulate bloom filter false positive or off-shelf spot
        when(scenicSpotMapper.selectById(ghostId)).thenReturn(null);

        assertThat(cacheService.getSpotDetail(ghostId)).isEmpty();
        // Clear L1 to verify L2 null sentinel prevents a second DB hit
        l1Cache.invalidateAll();
        assertThat(cacheService.getSpotDetail(ghostId)).isEmpty();

        verify(scenicSpotMapper, times(1)).selectById(ghostId);
    }
}
