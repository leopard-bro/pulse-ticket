package com.pulseticket.task;

import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.infrastructure.cache.DistributedLockProvider;
import com.pulseticket.infrastructure.mq.ReliableMqProducer;
import com.pulseticket.mapper.LocalMessageMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Periodically scans unconfirmed Outbox messages and republishes them with exponential backoff.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxCompensateScheduler {

    public static final int MAX_RETRIES = 5;
    private static final int BATCH_SIZE = 50;
    private static final String LOCK_KEY = "lock:outbox:compensate";

    private final LocalMessageMapper localMessageMapper;
    private final ReliableMqProducer reliableMqProducer;
    private final DistributedLockProvider distributedLockProvider;

    @Scheduled(fixedDelay = 15000L, initialDelay = 15000L)
    public void scheduledCompensate() {
        try (DistributedLockProvider.LockHandle lock = distributedLockProvider.tryLock(LOCK_KEY, 0L, 14000L)) {
            if (!lock.isAcquired()) {
                log.debug("Outbox compensator lock held by another instance; skipping this tick");
                return;
            }
            compensateOnce(LocalDateTime.now());
        }
    }

    public int compensateOnce(LocalDateTime now) {
        List<LocalMessage> pending = localMessageMapper.selectPendingForRetry(now, BATCH_SIZE);
        if (pending.isEmpty()) {
            return 0;
        }
        int processed = 0;
        for (LocalMessage msg : pending) {
            int nextAttempt = (msg.getRetryCount() == null ? 0 : msg.getRetryCount()) + 1;
            if (nextAttempt > MAX_RETRIES) {
                localMessageMapper.markFailed(msg.getMsgId(), msg.getRetryCount(),
                        "Exceeded max retry attempts (" + MAX_RETRIES + ")");
                log.error("Outbox message {} exhausted max retries and moved to FAILED", msg.getMsgId());
                processed++;
                continue;
            }

            boolean dispatched = reliableMqProducer.republish(msg);
            long backoffSeconds = 15L * (1L << (nextAttempt - 1)); // 15s, 30s, 60s, 120s, 240s
            LocalDateTime nextRetryTime = now.plusSeconds(backoffSeconds);
            String reason = dispatched
                    ? "Dispatched attempt #" + nextAttempt + ", awaiting broker confirm"
                    : "Broker publish exception on attempt #" + nextAttempt;
            localMessageMapper.markRetryScheduled(msg.getMsgId(), nextAttempt, nextRetryTime, reason);
            processed++;
        }
        log.info("Outbox compensator processed {} pending messages", processed);
        return processed;
    }
}
