<?php
// GET api/get-occupied-properties.php
// Bản đồ RIÊNG của người chơi đang đăng nhập: trả các lô mà CHÍNH HỌ đã thuê (is_mine = true)
// và các lô NPC cố định của bản mẫu (is_mine = false, giống nhau với mọi người chơi).
// Lô do người chơi KHÁC thuê KHÔNG bao giờ xuất hiện ở đây: với người này lô đó vẫn trống.
// Lần đầu vào bản đồ, bản đồ riêng được khởi tạo trống (player_maps).
require_once dirname(__DIR__, 2) . '/lib/shop_helpers.php';

requireMethod('GET');

try {
    $userId = getCurrentUserId(); // 401 nếu chưa đăng nhập

    // Khởi tạo bản đồ riêng nếu đây là lần đầu (idempotent, chỉ ghi dòng của chính người chơi này)
    try {
        ensurePlayerMap($pdo, $userId);
    } catch (PDOException $e) {
        error_log('get-occupied-properties: không khởi tạo được player_maps (migration 10 chưa chạy?): ' . $e->getMessage());
    }

    // Lô người chơi NÀY đã thuê — lọc cứng theo user_id
    $stmt = $pdo->prepare(
        'SELECT pp.property_id
         FROM player_plots pp
         JOIN properties p ON p.id = pp.property_id
         WHERE pp.user_id = ? AND p.map_template_id = ?
         ORDER BY pp.property_id'
    );
    $stmt->execute([$userId, DEFAULT_MAP_TEMPLATE_ID]);

    $properties = [];
    $taken = [];
    foreach ($stmt->fetchAll() as $row) {
        $pid = (int)$row['property_id'];
        $taken[$pid] = true;
        $properties[] = ["property_id" => $pid, "is_mine" => true];
    }

    // Lô NPC: thuộc tính cố định của bản mẫu (không phải trạng thái do người chơi tạo ra)
    $stmt = $pdo->prepare("SELECT id AS property_id FROM properties WHERE kind = 'npc' AND map_template_id = ? ORDER BY id");
    $stmt->execute([DEFAULT_MAP_TEMPLATE_ID]);
    foreach ($stmt->fetchAll() as $row) {
        $pid = (int)$row['property_id'];
        if (isset($taken[$pid])) continue;
        $properties[] = ["property_id" => $pid, "is_mine" => false];
    }

    apiRespond(true, "Lấy danh sách mặt bằng đã thuê thành công", ["properties" => $properties]);
} catch (ApiException $e) {
    apiRespond(false, $e->getMessage(), $e->data, $e->getCode());
} catch (Throwable $e) {
    error_log('get-occupied-properties: ' . $e->getMessage());
    apiRespond(false, "Lỗi truy vấn mặt bằng", null, 500);
}
