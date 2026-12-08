package com.pulseticket.infrastructure.cache;

import java.time.Duration;
import java.util.Collection;

public interface SeckillStockGate {

    int DEDUCT_SUCCESS = 1;
    int DEDUCT_NOT_WARMED_UP = -1;
    int DEDUCT_SOLD_OUT = -2;
    int DEDUCT_DUPLICATE = -3;

    int ROLLBACK_SUCCESS = 1;
    int ROLLBACK_ALREADY_DONE = 0;
    int ROLLBACK_KEY_EXPIRED = -1;

    void warmupSlot(Long slotId, int availableStock, Collection<String> activeIdCardHashes, Duration ttl);

    int deduct(Long slotId, String idCardHash);

    int rollback(Long slotId, String idCardHash, Long orderNo, boolean releaseUser);

    default int rollback(Long slotId, String idCardHash, Long orderNo) {
        return rollback(slotId, idCardHash, orderNo, true);
    }

    Integer getRemainingStock(Long slotId);

    void saveSeckillResult(Long orderNo, Long userId, String status);

    default void saveSeckillResult(Long orderNo, String status) {
        saveSeckillResult(orderNo, null, status);
    }

    /**
     * Returns the cached seckill result ONLY when it belongs to {@code userId}, preventing cross-user IDOR probing.
     */
    String getSeckillResultForUser(Long orderNo, Long userId);

    String getSeckillResult(Long orderNo);
}
