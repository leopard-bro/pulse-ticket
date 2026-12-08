-- PulseTicket V5: Per-Spot Unlimited-Time 3D Digital Pass Pools (time_slot = 0)
-- Preserves existing schema & historical benchmark rows while enabling pure account-bound
-- 3D virtual attraction passes (no date/morning-afternoon slot restriction).

INSERT INTO t_ticket_slot (spot_id, play_date, time_slot, sale_start_time, total_stock, available_stock, price, sale_status, version)
SELECT s.id,
       '2099-12-31',
       0,
       DATE_SUB(NOW(), INTERVAL 1 HOUR),
       200,
       200,
       s.base_price,
       1,
       0
FROM t_scenic_spot s
WHERE NOT EXISTS (
    SELECT 1 FROM t_ticket_slot existing
    WHERE existing.spot_id = s.id
      AND existing.time_slot = 0
);
