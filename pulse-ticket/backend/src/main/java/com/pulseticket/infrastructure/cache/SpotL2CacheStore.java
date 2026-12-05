package com.pulseticket.infrastructure.cache;

import java.time.Duration;
import java.util.Optional;

public interface SpotL2CacheStore {

    Optional<String> getRaw(Long spotId);

    void putRaw(Long spotId, String rawValue, Duration ttl);

    void evict(Long spotId);
}
