<?php
// POST api/serve-order.php
// { shop_id, order_id, action?: 'serve'|'dismiss', prep?: { product_id, size, topping, level1, level2 }, since_id? }
// Chủ quán tự tay chuẩn bị và giao món cho khách đang chờ tại quầy (tối đa 5 phút).
require_once dirname(__DIR__, 2) . '/lib/shop_simulation.php';

requireMethod('POST');

try {
    $ownerId = getCurrentUserId(); // 401 nếu chưa đăng nhập

    $input   = readJsonBody();
    $shopId  = toPositiveInt($input['shop_id'] ?? null);
    $orderId = toPositiveInt($input['order_id'] ?? null);
    if (!$shopId || !$orderId) {
        throw new ApiException("Thiếu hoặc sai shop_id / order_id", 400);
    }

    $action  = isset($input['action']) && is_string($input['action']) ? $input['action'] : 'serve';
    $prep    = isset($input['prep']) && is_array($input['prep']) ? $input['prep'] : [];
    $sinceId  = toPositiveInt($input['since_id'] ?? null) ?? 0;
    $watchIds = simCleanWatchIds($input['watch_ids'] ?? []);

    $result = shopServeOrder($pdo, $shopId, $ownerId, $orderId, $action, $prep, $sinceId, $watchIds);
    $msg    = $result['feedback']['message'] ?? 'Đã xử lý đơn hàng';
    apiRespond(true, $msg, $result);
} catch (ApiException $e) {
    apiRespond(false, $e->getMessage(), $e->data, $e->getCode());
} catch (Throwable $e) {
    error_log('serve-order: ' . $e->getMessage());
    apiRespond(false, "Lỗi xử lý phục vụ khách hàng", null, 500);
}
