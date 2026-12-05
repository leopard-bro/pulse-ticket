package com.pulseticket.infrastructure.cache;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.concurrent.TimeUnit;

@Slf4j
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedissonDistributedLockProvider implements DistributedLockProvider {

    private final RedissonClient redissonClient;

    @Override
    public LockHandle tryLock(String lockKey, long waitMs, long leaseMs) {
        RLock lock = redissonClient.getLock(lockKey);
        boolean acquired = false;
        try {
            acquired = lock.tryLock(waitMs, leaseMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Interrupted while acquiring Redisson lock {}", lockKey);
        }
        final boolean isAcquired = acquired;
        return new LockHandle() {
            @Override
            public boolean isAcquired() {
                return isAcquired;
            }

            @Override
            public void close() {
                if (isAcquired && lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
        };
    }
}
