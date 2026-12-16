-- ====================================================
-- STARTUP STREET — Mặt bằng (BẢN MẪU chỉ-đọc, dùng chung cho mọi người chơi)
-- Chạy được nhiều lần (idempotent). Số liệu 48 mặt bằng được sinh từ ĐÚNG bộ random (seed 20260117)
-- mà map.php đang dùng, nên mã/giá/diện tích khớp với những gì người chơi thấy trên bản đồ.
--
-- QUAN TRỌNG: bảng `properties` chỉ là ĐỊNH NGHĨA lô đất (plot template). Nó KHÔNG lưu ai thuê.
-- Việc ai đang thuê lô nào nằm ở `player_plots` (migration 10): mỗi người chơi có bản đồ riêng.
-- ====================================================

CREATE TABLE IF NOT EXISTS `properties` (
    `id` INT PRIMARY KEY,
    `code` VARCHAR(10) NOT NULL,
    `traffic` INT NOT NULL,
    `area` INT NOT NULL,
    `price` DECIMAL(15, 2) NOT NULL,
    `kind` ENUM('rentable', 'npc') NOT NULL DEFAULT 'rentable',  -- npc = lô cố định của NPC, giống nhau với mọi người chơi (không cho thuê)
    UNIQUE KEY `uniq_property_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- DB cũ (đã có `status` từ bản trước): thêm `kind` trước để INSERT IGNORE bên dưới chạy được; migration 10 sẽ chuyển status -> kind rồi bỏ status.
SET @q = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'kind') = 0,
    'ALTER TABLE properties ADD COLUMN kind ENUM(''rentable'', ''npc'') NOT NULL DEFAULT ''rentable''', 'SELECT 1');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

INSERT IGNORE INTO `properties` (id, code, traffic, area, price, kind) VALUES
    (1, 'A1', 88, 69, 31800000, 'rentable'),
    (2, 'A2', 73, 52, 25400000, 'rentable'),
    (3, 'A3', 21, 35, 10900000, 'rentable'),
    (4, 'A4', 65, 43, 22000000, 'rentable'),
    (5, 'A5', 33, 69, 19700000, 'rentable'),
    (6, 'A6', 62, 66, 25500000, 'rentable'),
    (7, 'A7', 28, 47, 14600000, 'rentable'),
    (8, 'A8', 87, 55, 29000000, 'rentable'),
    (9, 'A9', 78, 60, 28000000, 'rentable'),
    (10, 'A10', 28, 50, 15200000, 'rentable'),
    (11, 'A11', 72, 33, 21800000, 'rentable'),
    (12, 'A12', 71, 36, 22100000, 'rentable'),
    (13, 'B1', 36, 31, 13500000, 'rentable'),
    (14, 'B2', 70, 53, 24900000, 'rentable'),
    (15, 'B3', 24, 46, 13600000, 'rentable'),
    (16, 'B4', 28, 60, 17000000, 'rentable'),
    (17, 'B5', 87, 50, 28100000, 'rentable'),
    (18, 'B6', 79, 53, 26900000, 'rentable'),
    (19, 'B7', 78, 55, 27100000, 'rentable'),
    (20, 'B8', 85, 52, 28100000, 'rentable'),
    (21, 'B9', 55, 64, 23600000, 'rentable'),
    (22, 'B10', 73, 45, 24200000, 'rentable'),
    (23, 'B11', 26, 64, 17200000, 'rentable'),
    (24, 'B12', 24, 36, 11800000, 'rentable'),
    (25, 'C1', 27, 65, 17600000, 'rentable'),
    (26, 'C2', 45, 54, 19600000, 'rentable'),
    (27, 'C3', 46, 39, 17100000, 'rentable'),
    (28, 'C4', 63, 31, 19400000, 'rentable'),
    (29, 'C5', 29, 44, 14300000, 'rentable'),
    (30, 'C6', 39, 34, 14700000, 'rentable'),
    (31, 'C7', 66, 57, 24800000, 'rentable'),
    (32, 'C8', 70, 32, 21200000, 'rentable'),
    (33, 'C9', 23, 69, 17500000, 'rentable'),
    (34, 'C10', 44, 61, 20700000, 'rentable'),
    (35, 'C11', 20, 65, 16100000, 'rentable'),
    (36, 'C12', 65, 68, 26500000, 'rentable'),
    (37, 'D1', 60, 39, 20200000, 'rentable'),
    (38, 'D2', 42, 56, 19300000, 'rentable'),
    (39, 'D3', 57, 40, 19700000, 'rentable'),
    (40, 'D4', 41, 30, 14400000, 'rentable'),
    (41, 'D5', 23, 56, 15100000, 'rentable'),
    (42, 'D6', 27, 33, 11900000, 'rentable'),
    (43, 'D7', 90, 52, 29200000, 'rentable'),
    (44, 'D8', 31, 51, 16000000, 'rentable'),
    (45, 'D9', 61, 47, 21900000, 'rentable'),
    (46, 'D10', 84, 68, 30700000, 'rentable'),
    (47, 'D11', 82, 61, 29000000, 'rentable'),
    (48, 'D12', 27, 69, 18400000, 'rentable');
