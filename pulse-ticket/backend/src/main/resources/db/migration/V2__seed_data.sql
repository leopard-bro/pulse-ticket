-- PulseTicket V2 Seed Scenic Spots & Ticket Slots
-- Note: Demo users (admin / gate01 / demo) are initialized idempotently at startup with BCrypt encoding.

INSERT INTO t_scenic_spot (id, code, name, city, address, cover_url, summary, open_hours, closed_days, base_price, refund_deadline_hours, status)
VALUES
    (1, 'PALACE_MUSEUM', '故宫博物院', '北京', '北京市东城区景山前街4号',
     'https://images.unsplash.com/photo-1508804185872-d7badad00f7d?auto=format&fit=crop&w=1200&q=80',
     '明清两代皇家宫殿建筑群，世界文化遗产。实行实名分时预约制，一人一证限购一张，周一全天闭馆（法定节假日除外）。',
     '08:30-17:00', '1', 60.00, 2, 1),
    (2, 'NATIONAL_MUSEUM', '中国国家博物馆', '北京', '北京市东城区东长安街16号',
     'https://images.unsplash.com/photo-1547981609-4b6bfe67ca0b?auto=format&fit=crop&w=1200&q=80',
     '代表国家收藏、研究、展示、阐释中华文化代表性物证的最高历史文化艺术殿堂。预约免费参观，整点放票，周一闭馆。',
     '09:00-17:00', '1', 0.00, 1, 1),
    (3, 'NANJING_MUSEUM', '南京博物院', '南京', '江苏省南京市玄武区中山东路321号',
     'https://images.unsplash.com/photo-1599571234909-29ed5d1321d6?auto=format&fit=crop&w=1200&q=80',
     '中国三大博物馆之一，一院六馆格局（历史馆、特展馆、数字馆、艺术馆、非遗馆、民国馆）。实行实名预约入馆，周一闭馆。',
     '09:00-17:00', '1', 20.00, 2, 1),
    (4, 'SANXINGDUI_MUSEUM', '三星堆博物馆', '成都', '四川省德阳市广汉市西安路133号',
     'https://images.unsplash.com/photo-1577706980260-3d8a3f6a0b05?auto=format&fit=crop&w=1200&q=80',
     '展现古蜀文明青铜神树、纵目面具与黄金权杖的专题博物馆。全年无休，热门时段需提前抢票，凭实名电子票扫码入园。',
     '08:30-18:00', '', 72.00, 2, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 为 4 个景区初始化未来 7 天的上下午分时票池（动态基于 CURRENT_DATE）
INSERT INTO t_ticket_slot (spot_id, play_date, time_slot, sale_start_time, total_stock, available_stock, price, sale_status)
SELECT s.id,
       DATE_ADD(CURDATE(), INTERVAL d.day_offset DAY),
       ts.slot_no,
       DATE_SUB(NOW(), INTERVAL 1 HOUR),
       200,
       200,
       s.base_price,
       1
FROM t_scenic_spot s
CROSS JOIN (SELECT 1 AS day_offset UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7) d
CROSS JOIN (SELECT 1 AS slot_no UNION ALL SELECT 2) ts
WHERE NOT EXISTS (
    SELECT 1 FROM t_ticket_slot existing
    WHERE existing.spot_id = s.id
      AND existing.play_date = DATE_ADD(CURDATE(), INTERVAL d.day_offset DAY)
      AND existing.time_slot = ts.slot_no
);
