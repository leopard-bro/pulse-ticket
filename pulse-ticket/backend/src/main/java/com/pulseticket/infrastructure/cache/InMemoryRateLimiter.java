package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class InMemoryRateLimiter implements RateLimiter {

    private static final class WindowCounter {
        long windowEndMillis;
        int count;
    }

    private final ConcurrentHashMap<String, WindowCounter> counters = new ConcurrentHashMap<>();

    @Override
    public boolean tryAcquire(String key, int limit, long windowMillis) {
        long now = System.currentTimeMillis();
        WindowCounter counter = counters.computeIfAbsent(key, k -> new WindowCounter());
        synchronized (counter) {
            if (now >= counter.windowEndMillis) {
                counter.windowEndMillis = now + windowMillis;
                counter.count = 0;
            }
            counter.count++;
            return counter.count <= limit;
        }
    }

    public void clear() {
        counters.clear();
    }
}
