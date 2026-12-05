package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Local per-key ReentrantLock stand-in used in offline tests when Redisson is disabled.
 */
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class LocalDistributedLockProvider implements DistributedLockProvider {

    private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();

    @Override
    public LockHandle tryLock(String lockKey, long waitMs, long leaseMs) {
        ReentrantLock lock = locks.computeIfAbsent(lockKey, k -> new ReentrantLock());
        boolean acquired = false;
        try {
            acquired = lock.tryLock(waitMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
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
