-- ====================================================
-- STARTUP STREET — Chế độ phục vụ trực tiếp (khách chờ tối đa 5 phút)
-- Chạy SAU 04 và 08. Idempotent: chạy lại nhiều lần vẫn an toàn.
-- ====================================================

-- 1. Mở rộng status: 'waiting' (đang đứng đợi ở quầy) | 'served' | 'missed'
SET @q = IF(
    (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND COLUMN_NAME = 'status') NOT LIKE '%waiting%',
    "ALTER TABLE shop_orders MODIFY COLUMN status ENUM('waiting','served','missed') NOT NULL",
    'SELECT 1'
);
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 2. Mốc hết kiên nhẫn (arrived_ts + 300s), chi tiết đơn (size, topping, mức đường/đá...), giờ phục vụ, tiền tip
SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND COLUMN_NAME = 'expires_ts') = 0,
    'ALTER TABLE shop_orders ADD COLUMN expires_ts BIGINT NOT NULL DEFAULT 0 AFTER arrived_ts', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND COLUMN_NAME = 'served_ts') = 0,
    'ALTER TABLE shop_orders ADD COLUMN served_ts BIGINT NULL DEFAULT NULL AFTER expires_ts', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND COLUMN_NAME = 'tip_amount') = 0,
    'ALTER TABLE shop_orders ADD COLUMN tip_amount DECIMAL(15, 2) NOT NULL DEFAULT 0 AFTER total', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND COLUMN_NAME = 'order_spec') = 0,
    'ALTER TABLE shop_orders ADD COLUMN order_spec JSON NULL DEFAULT NULL AFTER customer_name', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 3. Index để truy vấn hàng đợi khách đang chờ nhanh
SET @q = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND INDEX_NAME = 'idx_orders_shop_status') = 0,
    'ALTER TABLE shop_orders ADD INDEX idx_orders_shop_status (shop_id, status, expires_ts)', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;
