package com.pulseticket.common;

import com.pulseticket.config.PulseTicketProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.function.LongSupplier;

/**
 * 64-bit Snowflake ID generator with bounded clock-rollback wait tolerance.
 * Layout: 1 bit sign (0) | 41 bits timestamp | 5 bits datacenter | 5 bits worker | 12 bits sequence
 */
@Component
public class SnowflakeIdGenerator {

    private static final long EPOCH = 1735689600000L; // 2025-01-01 00:00:00 UTC
    private static final long WORKER_ID_BITS = 5L;
    private static final long DATACENTER_ID_BITS = 5L;
    private static final long SEQUENCE_BITS = 12L;

    private static final long MAX_WORKER_ID = ~(-1L << WORKER_ID_BITS);
    private static final long MAX_DATACENTER_ID = ~(-1L << DATACENTER_ID_BITS);
    private static final long SEQUENCE_MASK = ~(-1L << SEQUENCE_BITS);

    private static final long WORKER_ID_SHIFT = SEQUENCE_BITS;
    private static final long DATACENTER_ID_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS;
    private static final long TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS + DATACENTER_ID_BITS;

    private static final long MAX_CLOCK_BACKWARD_WAIT_MS = 10L;

    private final long datacenterId;
    private final long workerId;
    private final LongSupplier clock;

    private long lastTimestamp = -1L;
    private long sequence = 0L;

    @Autowired
    public SnowflakeIdGenerator(PulseTicketProperties properties) {
        this(properties.getSnowflake().getDatacenterId(),
                properties.getSnowflake().getWorkerId(),
                System::currentTimeMillis);
    }

    public SnowflakeIdGenerator(long datacenterId, long workerId, LongSupplier clock) {
        if (datacenterId < 0 || datacenterId > MAX_DATACENTER_ID) {
            throw new IllegalArgumentException("datacenterId must be between 0 and " + MAX_DATACENTER_ID);
        }
        if (workerId < 0 || workerId > MAX_WORKER_ID) {
            throw new IllegalArgumentException("workerId must be between 0 and " + MAX_WORKER_ID);
        }
        this.datacenterId = datacenterId;
        this.workerId = workerId;
        this.clock = clock;
    }

    public synchronized long nextId() {
        long currentTimestamp = clock.getAsLong();

        if (currentTimestamp < lastTimestamp) {
            long offset = lastTimestamp - currentTimestamp;
            if (offset <= MAX_CLOCK_BACKWARD_WAIT_MS) {
                waitQuietly(offset + 1);
                currentTimestamp = clock.getAsLong();
                if (currentTimestamp < lastTimestamp) {
                    throw new IllegalStateException("Clock moved backwards by " + (lastTimestamp - currentTimestamp) + "ms after wait");
                }
            } else {
                throw new IllegalStateException("Clock moved backwards by " + offset + "ms, refusing to generate ID");
            }
        }

        if (currentTimestamp == lastTimestamp) {
            sequence = (sequence + 1) & SEQUENCE_MASK;
            if (sequence == 0L) {
                currentTimestamp = waitNextMillis(lastTimestamp);
            }
        } else {
            sequence = 0L;
        }

        lastTimestamp = currentTimestamp;
        return ((currentTimestamp - EPOCH) << TIMESTAMP_SHIFT)
                | (datacenterId << DATACENTER_ID_SHIFT)
                | (workerId << WORKER_ID_SHIFT)
                | sequence;
    }

    private long waitNextMillis(long lastTs) {
        long ts = clock.getAsLong();
        while (ts <= lastTs) {
            Thread.onSpinWait();
            ts = clock.getAsLong();
        }
        return ts;
    }

    private void waitQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for clock recovery", e);
        }
    }
}
