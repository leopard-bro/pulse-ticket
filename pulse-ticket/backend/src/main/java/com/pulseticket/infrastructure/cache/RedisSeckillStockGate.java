package com.pulseticket.infrastructure.cache;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.ResourceScriptSource;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Collection;
import java.util.List;

@Component
@ConditionalOnProperty(prefix = "pulseticket.cache", name = "redisson-enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class RedisSeckillStockGate implements SeckillStockGate {

    public static final String STOCK_KEY_PREFIX = "seckill:stock:";
    public static final String USERS_KEY_PREFIX = "seckill:users:";
    public static final String ROLLBACK_KEY_PREFIX = "seckill:rollback:";
    public static final String RESULT_KEY_PREFIX = "seckill:result:";
    private static final Duration RESULT_TTL = Duration.ofMinutes(30);

    private final StringRedisTemplate stringRedisTemplate;

    private DefaultRedisScript<Long> deductScript;
    private DefaultRedisScript<Long> rollbackScript;

    @PostConstruct
    public void initScripts() {
        deductScript = new DefaultRedisScript<>();
        deductScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/seckill_deduct.lua")));
        deductScript.setResultType(Long.class);

        rollbackScript = new DefaultRedisScript<>();
        rollbackScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/seckill_rollback.lua")));
        rollbackScript.setResultType(Long.class);
    }

    @Override
    public void warmupSlot(Long slotId, int availableStock, Collection<String> activeIdCardHashes, Duration ttl) {
        String stockKey = STOCK_KEY_PREFIX + slotId;
        String usersKey = USERS_KEY_PREFIX + slotId;
        String rollbackKey = ROLLBACK_KEY_PREFIX + slotId;

        stringRedisTemplate.opsForValue().set(stockKey, String.valueOf(availableStock), ttl);
        stringRedisTemplate.delete(List.of(usersKey, rollbackKey));
        if (activeIdCardHashes != null && !activeIdCardHashes.isEmpty()) {
            stringRedisTemplate.opsForSet().add(usersKey, activeIdCardHashes.toArray(String[]::new));
            stringRedisTemplate.expire(usersKey, ttl);
        }
    }

    @Override
    public int deduct(Long slotId, String idCardHash) {
        Long res = stringRedisTemplate.execute(
                deductScript,
                List.of(STOCK_KEY_PREFIX + slotId, USERS_KEY_PREFIX + slotId),
                idCardHash
        );
        return res == null ? DEDUCT_NOT_WARMED_UP : res.intValue();
    }

    @Override
    public int rollback(Long slotId, String idCardHash, Long orderNo) {
        Long res = stringRedisTemplate.execute(
                rollbackScript,
                List.of(STOCK_KEY_PREFIX + slotId, USERS_KEY_PREFIX + slotId, ROLLBACK_KEY_PREFIX + slotId),
                idCardHash,
                String.valueOf(orderNo)
        );
        return res == null ? ROLLBACK_KEY_EXPIRED : res.intValue();
    }

    @Override
    public Integer getRemainingStock(Long slotId) {
        String val = stringRedisTemplate.opsForValue().get(STOCK_KEY_PREFIX + slotId);
        return val == null ? null : Integer.parseInt(val);
    }

    @Override
    public void saveSeckillResult(Long orderNo, String status) {
        stringRedisTemplate.opsForValue().set(RESULT_KEY_PREFIX + orderNo, status, RESULT_TTL);
    }

    @Override
    public String getSeckillResult(Long orderNo) {
        return stringRedisTemplate.opsForValue().get(RESULT_KEY_PREFIX + orderNo);
    }
}
