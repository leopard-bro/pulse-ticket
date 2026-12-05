package com.pulseticket.infrastructure.cache;

public interface SpotBloomFilter {

    void initIfAbsent(long expectedInsertions, double falseProbability);

    boolean mightContain(Long spotId);

    void add(Long spotId);
}
