package com.pulseticket.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Data
@Component
@ConfigurationProperties(prefix = "pulseticket")
public class PulseTicketProperties {

    private Jwt jwt = new Jwt();
    private Snowflake snowflake = new Snowflake();
    private Security security = new Security();
    private Cache cache = new Cache();
    private Order order = new Order();

    @Data
    public static class Jwt {
        private String secret = "PulseTicket2026UltraSecureJwtSecretKeyForHS256MustBeAtLeast32Bytes!";
        private long expirationSeconds = 86400L;
    }

    @Data
    public static class Snowflake {
        private long datacenterId = 1L;
        private long workerId = 1L;
    }

    @Data
    public static class Security {
        private String idCardSalt = "PulseTicket-IdCard-Hash-Salt-v1";
        private String paymentCallbackSecret = "PulseTicket-MockPay-HMAC-Secret-v1";
        private boolean trustForwardedHeaders = false;
    }

    @Data
    public static class Cache {
        private long l1TtlSeconds = 5L;
        private long l1MaxSize = 1000L;
        private long l2BaseTtlSeconds = 3600L;
        private long l2JitterSeconds = 300L;
        private long nullTtlSeconds = 60L;
        private long rebuildLockWaitMs = 1500L;
        private long rebuildLockLeaseMs = 10000L;
        private boolean redissonEnabled = true;
        private boolean bloomWarmupOnStartup = true;
    }

    @Data
    public static class Order {
        private long closeTtlMs = 900000L;
    }
}
