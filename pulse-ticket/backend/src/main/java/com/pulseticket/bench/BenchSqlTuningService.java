package com.pulseticket.bench;

import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.mapper.BenchOrderMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Million-row order seeder and deep-pagination SQL tuning experiment runner.
 * Strictly isolated under @Profile("bench").
 */
@Slf4j
@Service
@Profile("bench")
@RequiredArgsConstructor
public class BenchSqlTuningService {

    private static final String INSERT_SQL = """
            INSERT INTO t_ticket_order (order_no, user_id, spot_id, slot_id, visitor_id, visitor_name,
                                        id_card_hash, pay_amount, status, expire_at, created_at, closed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final JdbcTemplate jdbcTemplate;
    private final BenchOrderMapper benchOrderMapper;
    private final SnowflakeIdGenerator snowflakeIdGenerator;

    /**
     * High-speed JDBC batch seeder (leverages MySQL rewriteBatchedStatements=true).
     * Inserts historical CLOSED_TIMEOUT (2) / REFUNDED (3) rows so active booking constraints stay unaffected.
     */
    public Map<String, Object> seedHistoricalOrders(long spotId, long slotId, int totalRows, int batchSize) {
        int safeTotal = Math.min(Math.max(totalRows, 1), 1_000_000);
        int safeBatch = Math.min(Math.max(batchSize, 100), 50_000);
        long startNanos = System.nanoTime();

        LocalDateTime baseTime = LocalDateTime.now().minusDays(90);
        BigDecimal price = new BigDecimal("60.00");
        int inserted = 0;

        while (inserted < safeTotal) {
            int chunk = Math.min(safeBatch, safeTotal - inserted);
            List<Object[]> args = new ArrayList<>(chunk);
            for (int i = 0; i < chunk; i++) {
                int seq = inserted + i;
                long orderNo = snowflakeIdGenerator.nextId();
                long userId = (seq % 1000) + 1L;
                LocalDateTime createdAt = baseTime.plusSeconds(seq * 7L);
                Timestamp tsCreated = Timestamp.valueOf(createdAt);
                Timestamp tsExpire = Timestamp.valueOf(createdAt.plusMinutes(15));
                int historicalStatus = (seq % 2 == 0) ? 2 : 3; // CLOSED_TIMEOUT or REFUNDED
                String hash = String.format("%064x", seq + 1L);

                args.add(new Object[]{
                        orderNo, userId, spotId, slotId, 1L, "历史测试游客",
                        hash, price, historicalStatus, tsExpire, tsCreated, tsExpire
                });
            }
            jdbcTemplate.batchUpdate(INSERT_SQL, args);
            inserted += chunk;
            if (inserted % 100_000 == 0 || inserted == safeTotal) {
                log.info("Bench seeder progress: {}/{} rows inserted", inserted, safeTotal);
            }
        }

        double elapsedMs = (System.nanoTime() - startNanos) / 1_000_000.0;
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("slotId", slotId);
        summary.put("insertedRows", inserted);
        summary.put("batchSize", safeBatch);
        summary.put("elapsedMs", Math.round(elapsedMs * 100.0) / 100.0);
        summary.put("rowsPerSecond", Math.round(inserted / Math.max(elapsedMs / 1000.0, 0.001)));
        return summary;
    }

    public Map<String, Object> scanLegacy(Long slotId, int offset, int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), 100);
        long start = System.nanoTime();
        List<TicketOrder> rows = benchOrderMapper.selectLegacyDeepPage(slotId, Math.max(offset, 0), safeLimit);
        double elapsedMs = (System.nanoTime() - start) / 1_000_000.0;
        return buildScanResult("LEGACY_OFFSET", offset, null, elapsedMs, rows);
    }

    public Map<String, Object> scanDeferredJoin(Long slotId, int offset, int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), 100);
        long start = System.nanoTime();
        List<TicketOrder> rows = benchOrderMapper.selectDeferredJoinDeepPage(slotId, Math.max(offset, 0), safeLimit);
        double elapsedMs = (System.nanoTime() - start) / 1_000_000.0;
        return buildScanResult("DEFERRED_JOIN", offset, null, elapsedMs, rows);
    }

    public Map<String, Object> scanCursor(Long slotId, long lastId, int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), 100);
        long start = System.nanoTime();
        List<TicketOrder> rows = benchOrderMapper.selectCursorDeepPage(slotId, Math.max(lastId, 0L), safeLimit);
        double elapsedMs = (System.nanoTime() - start) / 1_000_000.0;
        return buildScanResult("CURSOR_SEEK", null, lastId, elapsedMs, rows);
    }

    public Map<String, Object> explainAll(Long slotId, int offset, int limit, long lastId) {
        Map<String, Object> plans = new LinkedHashMap<>();
        plans.put("legacyOffset", jdbcTemplate.queryForList(
                "EXPLAIN SELECT * FROM t_ticket_order WHERE slot_id = ? ORDER BY id ASC LIMIT ? OFFSET ?",
                slotId, limit, offset));
        plans.put("deferredJoin", jdbcTemplate.queryForList(
                "EXPLAIN SELECT o.* FROM t_ticket_order o INNER JOIN (SELECT id FROM t_ticket_order WHERE slot_id = ? ORDER BY id ASC LIMIT ? OFFSET ?) t ON o.id = t.id ORDER BY o.id ASC",
                slotId, limit, offset));
        plans.put("cursorSeek", jdbcTemplate.queryForList(
                "EXPLAIN SELECT * FROM t_ticket_order WHERE slot_id = ? AND id > ? ORDER BY id ASC LIMIT ?",
                slotId, lastId, limit));
        return plans;
    }

    private Map<String, Object> buildScanResult(String mode, Integer offset, Long lastId,
                                                double elapsedMs, List<TicketOrder> rows) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("mode", mode);
        if (offset != null) res.put("offset", offset);
        if (lastId != null) res.put("lastId", lastId);
        res.put("count", rows.size());
        res.put("elapsedMs", Math.round(elapsedMs * 1000.0) / 1000.0);
        res.put("firstId", rows.isEmpty() ? null : rows.get(0).getId());
        res.put("lastReturnedId", rows.isEmpty() ? null : rows.get(rows.size() - 1).getId());
        res.put("records", rows);
        return res;
    }
}
