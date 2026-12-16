-- ====================================================
-- STARTUP STREET — Mỗi người chơi có THẾ GIỚI RIÊNG (instanced world)
-- Chạy SAU 00..09. Idempotent: chạy lại nhiều lần vẫn an toàn. Nâng cấp được cả DB đã có dữ liệu.
--
-- Trước đây `rentals` UNIQUE(property_id) và `shops` UNIQUE(property_id) là TOÀN CỤC: người A thuê lô A7
-- thì người B không thể thuê A7 và thấy A7 "đã có chủ". Sau migration này:
--
--   BẢN MẪU (chỉ-đọc, dùng chung)         DỮ LIỆU LƯU CỦA TỪNG NGƯỜI CHƠI (user_id + ON DELETE CASCADE)
--   map_templates  (bản đồ)                player_maps   UNIQUE(user_id, map_template_id)
--   properties     (lô đất = plot template) player_plots  UNIQUE(user_id, property_id)   <- thay cho `rentals`
--   business_types, products (shop_id NULL) shops         UNIQUE(owner_user_id, property_id)
--                                          shop_runtime / shop_orders / shop_daily_reports / inventory (qua shop_id)
--
-- Không còn bảng dùng chung nào lưu "ai thuê / ai sở hữu". `properties.kind` chỉ là thuộc tính của bản mẫu
-- (lô NPC cố định, giống nhau với mọi người chơi), không phải trạng thái thuê.
-- ====================================================

-- 1. Bản đồ mẫu (chỉ-đọc). Hiện chỉ có 1 bản đồ: 48 lô A1..D12 trong map.php.
CREATE TABLE IF NOT EXISTS `map_templates` (
    `id`   INT AUTO_INCREMENT PRIMARY KEY,
    `code` VARCHAR(40)  NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    UNIQUE KEY `uniq_map_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `map_templates` (id, code, name) VALUES (1, 'startup-street', 'Startup Street');

-- 2. properties = plot templates: status ENUM('available','npc') -> kind ENUM('rentable','npc'); gắn vào map_templates.
SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'kind') = 0,
    'ALTER TABLE properties ADD COLUMN kind ENUM(''rentable'', ''npc'') NOT NULL DEFAULT ''rentable''', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'status') = 1,
    'UPDATE properties SET kind = IF(status = ''npc'', ''npc'', ''rentable'')', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'status') = 1,
    'ALTER TABLE properties DROP COLUMN status', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- Mặc định toàn bộ 48 lô trên bản đồ (A1..D12) đều trống/cho thuê khi người chơi mới vào lần đầu
UPDATE `properties` SET `kind` = 'rentable' WHERE `id` BETWEEN 1 AND 48 AND `kind` = 'npc';

SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'map_template_id') = 0,
    'ALTER TABLE properties ADD COLUMN map_template_id INT NOT NULL DEFAULT 1', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND CONSTRAINT_NAME = 'fk_properties_map') = 0,
    'ALTER TABLE properties ADD CONSTRAINT fk_properties_map FOREIGN KEY (map_template_id) REFERENCES map_templates (id)', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 3. player_maps: mỗi người chơi 1 bản đồ riêng (instance) cho mỗi map_template.
CREATE TABLE IF NOT EXISTS `player_maps` (
    `id`              INT AUTO_INCREMENT PRIMARY KEY,
    `user_id`         INT NOT NULL,
    `map_template_id` INT NOT NULL,
    `created_at`      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uniq_player_map` (`user_id`, `map_template_id`),
    INDEX `idx_player_maps_map` (`map_template_id`),
    CONSTRAINT `fk_player_maps_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_player_maps_map`  FOREIGN KEY (`map_template_id`) REFERENCES `map_templates` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. player_plots: lô đất mỗi người chơi đang thuê (thay cho `rentals`). Lô trống = KHÔNG có dòng.
CREATE TABLE IF NOT EXISTS `player_plots` (
    `id`          INT AUTO_INCREMENT PRIMARY KEY,
    `user_id`     INT NOT NULL,
    `property_id` INT NOT NULL,
    `price_paid`  DECIMAL(15, 2) NOT NULL,
    `created_at`  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uniq_player_plot` (`user_id`, `property_id`),
    INDEX `idx_player_plots_property` (`property_id`),
    CONSTRAINT `fk_player_plots_user`     FOREIGN KEY (`user_id`)     REFERENCES `users` (`id`)      ON DELETE CASCADE,
    CONSTRAINT `fk_player_plots_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Chuyển dữ liệu cũ: ai đang thuê gì thì GIỮ NGUYÊN cho người đó (chỉ còn hiện trên bản đồ của họ).
SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rentals') = 1,
    'INSERT IGNORE INTO player_plots (user_id, property_id, price_paid, created_at) SELECT r.user_id, r.property_id, r.price_paid, r.created_at FROM rentals r JOIN users u ON u.id = r.user_id JOIN properties p ON p.id = r.property_id',
    'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- Cửa hàng cũ mà chưa có dòng thuê tương ứng (dữ liệu lệch): tạo dòng thuê price_paid = 0 để không mất cửa hàng.
INSERT IGNORE INTO `player_plots` (user_id, property_id, price_paid)
SELECT s.owner_user_id, s.property_id, 0
FROM shops s JOIN users u ON u.id = s.owner_user_id JOIN properties p ON p.id = s.property_id;

-- Mọi người chơi hiện có đều có bản đồ riêng cho map mặc định.
INSERT IGNORE INTO `player_maps` (user_id, map_template_id) SELECT id, 1 FROM users;

-- 6. shops: unique theo (chủ, lô) thay vì toàn cục; cửa hàng chỉ được đặt trên lô MÀ CHÍNH CHỦ đang thuê (FK ghép).
SET @q = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shops' AND INDEX_NAME = 'uniq_shop_owner_property') = 0,
    'ALTER TABLE shops ADD UNIQUE KEY uniq_shop_owner_property (owner_user_id, property_id)', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- Cửa hàng mồ côi (chủ hoặc lô không còn tồn tại, vd. quán test bị bỏ lại) không thể hoạt động và sẽ làm FK lỗi -> dọn.
DELETE FROM `shops` WHERE owner_user_id NOT IN (SELECT id FROM users) OR property_id NOT IN (SELECT id FROM properties);

SET @q = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shops' AND INDEX_NAME = 'uniq_shop_property') = 1,
    'ALTER TABLE shops DROP INDEX uniq_shop_property', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'shops' AND CONSTRAINT_NAME = 'fk_shops_owner') = 0,
    'ALTER TABLE shops ADD CONSTRAINT fk_shops_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'shops' AND CONSTRAINT_NAME = 'fk_shops_plot') = 0,
    'ALTER TABLE shops ADD CONSTRAINT fk_shops_plot FOREIGN KEY (owner_user_id, property_id) REFERENCES player_plots (user_id, property_id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 7. Mọi bảng dữ liệu lưu của quán / người chơi gắn FK với chủ (ON DELETE CASCADE). Dọn dòng mồ côi trước khi thêm FK.
DELETE FROM `shop_runtime`       WHERE shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `shop_orders`        WHERE shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `shop_daily_reports` WHERE shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `inventory`          WHERE shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `cycle_reports`      WHERE shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `products`           WHERE shop_id IS NOT NULL AND shop_id NOT IN (SELECT id FROM shops);
DELETE FROM `transactions`       WHERE user_id NOT IN (SELECT id FROM users);
UPDATE `transactions` SET shop_id = NULL WHERE shop_id IS NOT NULL AND shop_id NOT IN (SELECT id FROM shops);

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_runtime' AND CONSTRAINT_NAME = 'fk_shop_runtime_shop') = 0,
    'ALTER TABLE shop_runtime ADD CONSTRAINT fk_shop_runtime_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_orders' AND CONSTRAINT_NAME = 'fk_shop_orders_shop') = 0,
    'ALTER TABLE shop_orders ADD CONSTRAINT fk_shop_orders_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'shop_daily_reports' AND CONSTRAINT_NAME = 'fk_shop_daily_reports_shop') = 0,
    'ALTER TABLE shop_daily_reports ADD CONSTRAINT fk_shop_daily_reports_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'inventory' AND CONSTRAINT_NAME = 'fk_inventory_shop') = 0,
    'ALTER TABLE inventory ADD CONSTRAINT fk_inventory_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cycle_reports' AND CONSTRAINT_NAME = 'fk_cycle_reports_shop') = 0,
    'ALTER TABLE cycle_reports ADD CONSTRAINT fk_cycle_reports_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND CONSTRAINT_NAME = 'fk_products_shop') = 0,
    'ALTER TABLE products ADD CONSTRAINT fk_products_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'transactions' AND CONSTRAINT_NAME = 'fk_transactions_user') = 0,
    'ALTER TABLE transactions ADD CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'transactions' AND CONSTRAINT_NAME = 'fk_transactions_shop') = 0,
    'ALTER TABLE transactions ADD CONSTRAINT fk_transactions_shop FOREIGN KEY (shop_id) REFERENCES shops (id) ON DELETE SET NULL', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 8. Bảng `rentals` cũ (toàn cục) đã được chuyển sang player_plots: đổi tên để giữ bản sao lưu, KHÔNG xóa dữ liệu.
--    Khi đã kiểm tra xong có thể tự xóa:  DROP TABLE _legacy_rentals;
SET @q = IF((SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rentals') = 1
        AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '_legacy_rentals') = 0,
    'RENAME TABLE rentals TO _legacy_rentals', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;
