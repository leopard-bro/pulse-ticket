package com.pulseticket.task;

import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.infrastructure.cache.DistributedLockProvider;
import com.pulseticket.infrastructure.mq.ReliableMqProducer;
import com.pulseticket.mapper.LocalMessageMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OutboxCompensateSchedulerTest {

    @Mock
    private LocalMessageMapper localMessageMapper;

    @Mock
    private ReliableMqProducer reliableMqProducer;

    @Mock
    private DistributedLockProvider distributedLockProvider;

    @InjectMocks
    private OutboxCompensateScheduler scheduler;

    @Test
    void shouldRetryWithExponentialBackoffAndMarkFailedAfterMaxRetries() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 5, 12, 0, 0);

        LocalMessage retryable = LocalMessage.builder()
                .msgId("OC-1001")
                .bizType("ORDER_CREATE")
                .status(LocalMessage.STATUS_PENDING)
                .retryCount(1)
                .nextRetryTime(now.minusSeconds(1))
                .build();

        LocalMessage exhausted = LocalMessage.builder()
                .msgId("OC-1002")
                .bizType("ORDER_CREATE")
                .status(LocalMessage.STATUS_PENDING)
                .retryCount(OutboxCompensateScheduler.MAX_RETRIES)
                .nextRetryTime(now.minusSeconds(1))
                .build();

        when(localMessageMapper.selectPendingForRetry(now, 50)).thenReturn(List.of(retryable, exhausted));
        when(reliableMqProducer.republish(retryable)).thenReturn(true);

        int processed = scheduler.compensateOnce(now);
        assertThat(processed).isEqualTo(2);

        // Retry #2 should back off by 15 * 2^(2-1) = 30 seconds
        ArgumentCaptor<LocalDateTime> nextTimeCaptor = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(localMessageMapper).markRetryScheduled(eq("OC-1001"), eq(2), nextTimeCaptor.capture(), anyString());
        assertThat(nextTimeCaptor.getValue()).isEqualTo(now.plusSeconds(30));

        // Exhausted message moves to STATUS_FAILED without republishing
        verify(localMessageMapper).markFailed(eq("OC-1002"), eq(OutboxCompensateScheduler.MAX_RETRIES), anyString());
        verify(reliableMqProducer, never()).republish(exhausted);
    }

    @Test
    void shouldSkipScheduledTickWhenDistributedLockIsHeldElsewhere() {
        DistributedLockProvider.LockHandle unacquired = new DistributedLockProvider.LockHandle() {
            @Override
            public boolean isAcquired() {
                return false;
            }

            @Override
            public void close() {
            }
        };
        when(distributedLockProvider.tryLock(eq("lock:outbox:compensate"), eq(0L), eq(14000L)))
                .thenReturn(unacquired);

        scheduler.scheduledCompensate();

        verify(localMessageMapper, never()).selectPendingForRetry(any(), anyInt());
    }
}
