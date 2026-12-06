-- Optimize user order cursor pagination (seek method without OFFSET)
CREATE INDEX idx_user_id_desc ON t_ticket_order (user_id, id DESC);
CREATE INDEX idx_user_status_id_desc ON t_ticket_order (user_id, status, id DESC);
