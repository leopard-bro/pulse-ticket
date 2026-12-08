package com.pulseticket.infrastructure.cache;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class SeckillStockGateTest {

    private InMemorySeckillStockGate gate;

    @BeforeEach
    void setUp() {
        gate = new InMemorySeckillStockGate();
    }

    @Test
    void shouldEnforceLuaReturnCodesAndIdempotentRollback() {
        Long slotId = 10L;
        String userA = "hash-user-A";
        String userB = "hash-user-B";

        // 1. Not warmed up -> -1
        assertThat(gate.deduct(slotId, userA)).isEqualTo(SeckillStockGate.DEDUCT_NOT_WARMED_UP);

        // 2. Warmup with 1 ticket
        gate.warmupSlot(slotId, 1, List.of(), Duration.ofHours(1));
        assertThat(gate.deduct(slotId, userA)).isEqualTo(SeckillStockGate.DEDUCT_SUCCESS);
        assertThat(gate.getRemainingStock(slotId)).isEqualTo(0);

        // 3. Duplicate booking by same ID card -> -3
        assertThat(gate.deduct(slotId, userA)).isEqualTo(SeckillStockGate.DEDUCT_DUPLICATE);

        // 4. Sold out for another user -> -2
        assertThat(gate.deduct(slotId, userB)).isEqualTo(SeckillStockGate.DEDUCT_SOLD_OUT);

        // 5. Idempotent rollback: calling twice for same orderNo restores stock strictly ONCE
        long orderNo = 100001L;
        assertThat(gate.rollback(slotId, userA, orderNo)).isEqualTo(SeckillStockGate.ROLLBACK_SUCCESS);
        assertThat(gate.rollback(slotId, userA, orderNo)).isEqualTo(SeckillStockGate.ROLLBACK_ALREADY_DONE);
        assertThat(gate.getRemainingStock(slotId)).isEqualTo(1);

        // 6. After rollback releases userA's seat, userA can book again
        assertThat(gate.deduct(slotId, userA)).isEqualTo(SeckillStockGate.DEDUCT_SUCCESS);
        assertThat(gate.getRemainingStock(slotId)).isEqualTo(0);

        // 7. Partial rollback (releaseUser=false) restores stock while preserving active user guard
        long dupOrderNo = 100002L;
        assertThat(gate.rollback(slotId, userA, dupOrderNo, false)).isEqualTo(SeckillStockGate.ROLLBACK_SUCCESS);
        assertThat(gate.getRemainingStock(slotId)).isEqualTo(1);
        assertThat(gate.deduct(slotId, userA)).isEqualTo(SeckillStockGate.DEDUCT_DUPLICATE);

        // 8. User-scoped seckill result prevents cross-user IDOR reads
        gate.saveSeckillResult(dupOrderNo, 101L, "QUEUING");
        assertThat(gate.getSeckillResultForUser(dupOrderNo, 101L)).isEqualTo("QUEUING");
        assertThat(gate.getSeckillResultForUser(dupOrderNo, 202L)).isNull();
    }

    @Test
    void shouldNeverOversellUnder100ConcurrentThreads() throws Exception {
        Long slotId = 20L;
        int initialStock = 20;
        gate.warmupSlot(slotId, initialStock, List.of(), Duration.ofHours(1));

        int totalRequests = 100;
        ExecutorService pool = Executors.newFixedThreadPool(32);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(totalRequests);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger duplicateCount = new AtomicInteger(0);
        AtomicInteger soldOutCount = new AtomicInteger(0);

        for (int i = 0; i < totalRequests; i++) {
            // Deliberately introduce duplicate ID cards (60 distinct users across 100 requests)
            String idCardHash = "visitor-" + (i % 60);
            pool.submit(() -> {
                try {
                    start.await();
                    int code = gate.deduct(slotId, idCardHash);
                    if (code == SeckillStockGate.DEDUCT_SUCCESS) {
                        successCount.incrementAndGet();
                    } else if (code == SeckillStockGate.DEDUCT_DUPLICATE) {
                        duplicateCount.incrementAndGet();
                    } else if (code == SeckillStockGate.DEDUCT_SOLD_OUT) {
                        soldOutCount.incrementAndGet();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    done.countDown();
                }
            });
        }

        start.countDown();
        assertThat(done.await(10, TimeUnit.SECONDS)).isTrue();
        pool.shutdownNow();

        assertThat(successCount.get()).isEqualTo(initialStock);
        assertThat(gate.getRemainingStock(slotId)).isEqualTo(0);
        assertThat(successCount.get() + duplicateCount.get() + soldOutCount.get()).isEqualTo(totalRequests);
    }
}
