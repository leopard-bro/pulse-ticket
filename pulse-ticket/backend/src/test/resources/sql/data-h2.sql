INSERT INTO t_scenic_spot (id, code, name, city, address, cover_url, summary, open_hours, closed_days, base_price, refund_deadline_hours, status)
VALUES
    (1, 'PALACE_MUSEUM', '故宫博物院', '北京', '北京市东城区景山前街4号', 'https://example.com/palace.jpg', '明清皇家宫殿', '08:30-17:00', '1', 60.00, 2, 1),
    (2, 'NATIONAL_MUSEUM', '中国国家博物馆', '北京', '北京市东城区东长安街16号', 'https://example.com/nmc.jpg', '国家级博物馆', '09:00-17:00', '1', 0.00, 1, 1);

INSERT INTO t_ticket_slot (id, spot_id, play_date, time_slot, sale_start_time, total_stock, available_stock, price, sale_status, version)
VALUES
    (1, 1, CURRENT_DATE + 1, 1, CURRENT_TIMESTAMP - INTERVAL '1' HOUR, 200, 200, 60.00, 1, 0),
    (2, 1, CURRENT_DATE + 1, 2, CURRENT_TIMESTAMP - INTERVAL '1' HOUR, 200, 200, 60.00, 1, 0);
