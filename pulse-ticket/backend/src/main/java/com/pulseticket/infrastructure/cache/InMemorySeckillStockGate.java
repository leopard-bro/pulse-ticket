package com.pulseticket.infrastructure.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Thread-safe in-memory equivalent of seckill_warmup/deduct/rollback Lua scripts for offline tests.
 */
@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "false")
public class InMemorySeckillStockGate implements SeckillStockGate {

    private static final class SlotState {
        int stock;
        final Set<String> users = new HashSet<>();
        final Set<String> rollbacks = new HashSet<>();

        SlotState(int stock) {
            this.stock = stock;
        }
    }

    private final ConcurrentHashMap<Long, SlotState> slots = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, String> results = new ConcurrentHashMap<>();

    @Override
    public void warmupSlot(Long slotId, int availableStock, Collection<String> activeIdCardHashes, Duration ttl) {
        SlotState state = new SlotState(availableStock);
        if (activeIdCardHashes != null) {
            state.users.addAll(activeIdCardHashes);
        }
        slots.put(slotId, state);
    }

    @Override
    public int deduct(Long slotId, String idCardHash) {
        SlotState state = slots.get(slotId);
        if (state == null) {
            return DEDUCT_NOT_WARMED_UP;
        }
        synchronized (state) {
            if (state.users.contains(idCardHash)) {
                return DEDUCT_DUPLICATE;
            }
            if (state.stock <= 0) {
                return DEDUCT_SOLD_OUT;
            }
            state.stock--;
            state.users.add(idCardHash);
            return DEDUCT_SUCCESS;
        }
    }

    @Override
    public int rollback(Long slotId, String idCardHash, Long orderNo, boolean releaseUser) {
        SlotState state = slots.get(slotId);
        if (state == null) {
            return ROLLBACK_KEY_EXPIRED;
        }
        String orderKey = String.valueOf(orderNo);
        synchronized (state) {
            if (state.rollbacks.contains(orderKey)) {
                return ROLLBACK_ALREADY_DONE;
            }
            state.rollbacks.add(orderKey);
            state.stock++;
            if (releaseUser) {
                state.users.remove(idCardHash);
            }
            return ROLLBACK_SUCCESS;
        }
    }

    @Override
    public Integer getRemainingStock(Long slotId) {
        SlotState state = slots.get(slotId);
        if (state == null) {
            return null;
        }
        synchronized (state) {
            return state.stock;
        }
    }

    @Override
    public void saveSeckillResult(Long orderNo, Long userId, String status) {
        String encoded = userId != null ? (userId + ":" + status) : status;
        results.put(orderNo, encoded);
    }

    @Override
    public String getSeckillResultForUser(Long orderNo, Long userId) {
        if (userId == null) {
            return null;
        }
        String raw = results.get(orderNo);
        if (raw == null) {
            return null;
        }
        String prefix = userId + ":";
        return raw.startsWith(prefix) ? raw.substring(prefix.length()) : null;
    }

    @Override
    public String getSeckillResult(Long orderNo) {
        String raw = results.get(orderNo);
        if (raw == null) {
            return null;
        }
        int sep = raw.indexOf(':');
        return sep >= 0 ? raw.substring(sep + 1) : raw;
    }

    public void clear() {
        slots.clear();
        results.clear();
    }
}
