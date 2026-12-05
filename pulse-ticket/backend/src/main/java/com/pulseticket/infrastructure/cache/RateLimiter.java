package com.pulseticket.infrastructure.cache;

public interface RateLimiter {

    boolean tryAcquire(String key, int limit, long windowMillis);
}
