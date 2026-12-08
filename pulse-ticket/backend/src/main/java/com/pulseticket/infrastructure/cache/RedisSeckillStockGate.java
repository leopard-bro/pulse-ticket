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
import java.util.ArrayList;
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
    private static final long FALLBACK_TTL_SECONDS = 48 * 3600L;

    private final StringRedisTemplate stringRedisTemplate;

    private DefaultRedisScript<Long> warmupScript;
    private DefaultRedisScript<Long> deductScript;
    private DefaultRedisScript<Long> rollbackScript;

    @PostConstruct
    public void initScripts() {
        warmupScript = new DefaultRedisScript<>();
        warmupScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/seckill_warmup.lua")));
        warmupScript.setResultType(Long.class);

        deductScript = new DefaultRedisScript<>();
        deductScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/seckill_deduct.lua")));
        deductScript.setResultType(Long.class);

        rollbackScript = new DefaultRedisScript<>();
        rollbackScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/seckill_rollback.lua")));
        rollbackScript.setResultType(Long.class);
    }

    @Override
    public void warmupSlot(Long slotId, int availableStock, Collection<String> activeIdCardHashes, Duration ttl) {
        long ttlSeconds = (ttl != null && ttl.getSeconds() > 0) ? ttl.getSeconds() : FALLBACK_TTL_SECONDS;
        List<String> args = new ArrayList<>((activeIdCardHashes == null ? 0 : activeIdCardHashes.size()) + 2);
        args.add(String.valueOf(availableStock));
        args.add(String.valueOf(ttlSeconds));
        if (activeIdCardHashes != null && !activeIdCardHashes.isEmpty()) {
            args.addAll(activeIdCardHashes);
        }
        stringRedisTemplate.execute(
                warmupScript,
                List.of(STOCK_KEY_PREFIX + slotId, USERS_KEY_PREFIX + slotId, ROLLBACK_KEY_PREFIX + slotId),
                args.toArray()
        );
    }

    @Override
    public int deduct(Long slotId, String idCardHash) {
        Long res = stringRedisTemplate.execute(
                deductScript,
                List.of(STOCK_KEY_PREFIX + slotId, USERS_KEY_PREFIX + slotId),
                idCardHash,
                String.valueOf(FALLBACK_TTL_SECONDS)
        );
        return res == null ? DEDUCT_NOT_WARMED_UP : res.intValue();
    }

    @Override
    public int rollback(Long slotId, String idCardHash, Long orderNo, boolean releaseUser) {
        Long res = stringRedisTemplate.execute(
                rollbackScript,
                List.of(STOCK_KEY_PREFIX + slotId, USERS_KEY_PREFIX + slotId, ROLLBACK_KEY_PREFIX + slotId),
                idCardHash,
                String.valueOf(orderNo),
                releaseUser ? "1" : "0",
                String.valueOf(FALLBACK_TTL_SECONDS)
        );
        return res == null ? ROLLBACK_KEY_EXPIRED : res.intValue();
    }

    @Override
    public Integer getRemainingStock(Long slotId) {
        String val = stringRedisTemplate.opsForValue().get(STOCK_KEY_PREFIX + slotId);
        return val == null ? null : Integer.parseInt(val);
    }

    @Override
    public void saveSeckillResult(Long orderNo, Long userId, String status) {
        String encoded = userId != null ? (userId + ":" + status) : status;
        stringRedisTemplate.opsForValue().set(RESULT_KEY_PREFIX + orderNo, encoded, RESULT_TTL);
    }

    @Override
    public String getSeckillResultForUser(Long orderNo, Long userId) {
        if (userId == null) {
            return null;
        }
        String raw = stringRedisTemplate.opsForValue().get(RESULT_KEY_PREFIX + orderNo);
        if (raw == null) {
            return null;
        }
        String prefix = userId + ":";
        return raw.startsWith(prefix) ? raw.substring(prefix.length()) : null;
    }

    @Override
    public String getSeckillResult(Long orderNo) {
        String raw = stringRedisTemplate.opsForValue().get(RESULT_KEY_PREFIX + orderNo);
        if (raw == null) {
            return null;
        }
        int sep = raw.indexOf(':');
        return sep >= 0 ? raw.substring(sep + 1) : raw;
    }
}
