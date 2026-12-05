package com.pulseticket.config;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.entity.Visitor;
import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.redisson.config.SingleServerConfig;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.data.redis.RedisProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.Optional;

@Configuration
public class CacheConfig {

    @Bean("spotL1Cache")
    public Cache<Long, Optional<ScenicSpot>> spotL1Cache(PulseTicketProperties properties) {
        return Caffeine.newBuilder()
                .maximumSize(properties.getCache().getL1MaxSize())
                .expireAfterWrite(Duration.ofSeconds(properties.getCache().getL1TtlSeconds()))
                .recordStats()
                .build();
    }

    @Bean("slotMetaL1Cache")
    public Cache<Long, TicketSlot> slotMetaL1Cache() {
        return Caffeine.newBuilder()
                .maximumSize(2000)
                .expireAfterWrite(Duration.ofSeconds(10))
                .build();
    }

    @Bean("visitorL1Cache")
    public Cache<String, Visitor> visitorL1Cache() {
        return Caffeine.newBuilder()
                .maximumSize(50_000)
                .expireAfterWrite(Duration.ofMinutes(5))
                .build();
    }

    @Bean(destroyMethod = "shutdown")
    @ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
    public RedissonClient redissonClient(RedisProperties redisProperties) {
        Config config = new Config();
        String address = "redis://" + redisProperties.getHost() + ":" + redisProperties.getPort();
        SingleServerConfig single = config.useSingleServer()
                .setAddress(address)
                .setDatabase(redisProperties.getDatabase())
                .setConnectionMinimumIdleSize(4)
                .setConnectionPoolSize(32)
                .setConnectTimeout(3000)
                .setTimeout(3000);
        if (StringUtils.hasText(redisProperties.getPassword())) {
            single.setPassword(redisProperties.getPassword());
        }
        return Redisson.create(config);
    }
}
