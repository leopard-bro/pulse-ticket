package com.pulseticket.infrastructure.cache;

public interface DistributedLockProvider {

    LockHandle tryLock(String lockKey, long waitMs, long leaseMs);

    interface LockHandle extends AutoCloseable {
        boolean isAcquired();

        @Override
        void close();
    }
}
