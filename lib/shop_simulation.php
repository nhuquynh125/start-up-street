<?php
// lib/shop_simulation.php — Động cơ KHÁCH ĐẾN QUẦY & PHỤC VỤ TRỰC TIẾP
//
// Cách hoạt động:
//  - Quán có trạng thái mở/đóng cửa lưu ở MySQL (shop_runtime).
//  - Khi quán đang MỞ, mỗi lần tick (shop-tick.php), server sinh khách mới theo phân phối Poisson
//    (lưu lượng mặt bằng, giờ cao điểm, uy tín, giá bán) với trạng thái 'waiting' và hạn chờ tối đa 5 phút (300 giây).
//  - Khách đứng đợi tại quầy: nếu quá 300 giây chưa được phục vụ -> tự động chuyển thành 'missed' (bỏ về, giảm uy tín).
//  - Người chơi tự tay chuẩn bị đúng món / size / topping / yêu cầu rồi gọi serve-order.php để phục vụ:
//    kiểm tra tồn kho -> trừ kho -> cộng users.balance (kèm tiền tip nếu làm đúng và nhanh) -> ghi transactions + shop_orders.
//  - Mọi thứ nằm trong transaction với thứ tự khóa: ví -> cửa hàng -> shop_runtime -> shop_orders -> kho.

require_once __DIR__ . '/shop_helpers.php';
require_once __DIR__ . '/shop_reports.php';

// ── Hằng số cân bằng game ──
const SIM_TIMEZONE              = 'Asia/Ho_Chi_Minh';
const SIM_CUSTOMER_WAIT_SECONDS = 300;   // Khách đợi tối đa 5 phút (300 giây)
const SIM_MAX_WAITING_QUEUE     = 6;     // Tối đa 6 khách đứng xếp hàng cùng lúc
const SIM_MAX_CATCHUP_SECONDS   = 300;   // Bù tối đa 5 phút khi quay lại
const SIM_MAX_CUSTOMERS_TICK    = 12;    // Giới hạn số khách sinh mới trong 1 lần tick
const SIM_MIN_TICK_SECONDS      = 1;
const SIM_BASE_RATE             = 0.55;  // Khách/phút nền
const SIM_TRAFFIC_RATE          = 1.45;  // Khách/phút cộng thêm theo traffic (0-100)
const SIM_MARKET_MARKUP         = 1.8;   // Giá thị trường = giá vốn x 1.8
const SIM_USE_HOUR_FACTOR       = true;
const SIM_FEED_DEFAULT_LIMIT    = 20;
const SIM_FEED_MAX_LIMIT        = 50;
const SIM_LARGE_SIZE_MULTIPLIER = 1.25;  // Hệ số giá cho size L / phần đặc biệt / hộp lớn

function simRandFloat(): float
{
    return mt_rand() / mt_getrandmax();
}

function simPoisson(float $mean): int
{
    if ($mean <= 0) {
        return 0;
    }
    $limit = exp(-$mean);
    $k = 0;
    $p = 1.0;
    do {
        $k++;
        $p *= simRandFloat();
    } while ($p > $limit && $k < 1000);
    return $k - 1;
}

function simHour(int $ts): int
{
    return (int)(new DateTime('@' . $ts))->setTimezone(new DateTimeZone(SIM_TIMEZONE))->format('G');
}

function simHourFactor(int $ts): float
{
    if (!SIM_USE_HOUR_FACTOR) {
        return 1.0;
    }
    $h = simHour($ts);
    if ($h >= 7 && $h <= 8)   return 1.35;
    if ($h >= 11 && $h <= 13) return 1.45;
    if ($h >= 17 && $h <= 20) return 1.45;
    if ($h >= 22 || $h <= 5)  return 0.6;
    return 1.0;
}

function simPriceFactor(float $price, float $baseCost): float
{
    if ($price <= 0) {
        return 0.0;
    }
    if ($baseCost <= 0) {
        return 1.0;
    }
    $r = $price / ($baseCost * SIM_MARKET_MARKUP);
    return max(0.0, min(1.3, 1.0 + 1.2 * (1.0 - $r)));
}

function simCustomerName(): string
{
    static $names = [
        'Lan', 'Minh', 'Hùng', 'Mai', 'Tuấn', 'Hà', 'Nam', 'Linh', 'Phúc', 'Trang',
        'Khoa', 'Thảo', 'Bình', 'Vy', 'Đạt', 'Ngọc', 'Quân', 'Yến', 'Long', 'Chi',
        'Bảo', 'An', 'Khánh', 'Nhi', 'Huy', 'Trâm', 'Dũng', 'Phương'
    ];
    return 'Khách ' . $names[mt_rand(0, count($names) - 1)];
}

/** Cấu hình tùy chọn món theo từng loại hình kinh doanh (khớp frontend shop-counter). */
function simBusinessSpecOptions(int $businessTypeId): array
{
    switch ($businessTypeId) {
        case 1: // Trà sữa & đồ uống
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Trân châu đen', 'Trân châu trắng', 'Thạch dừa', 'Pudding trứng', 'Kem cheese', 'Không topping'],
                'level1'   => ['100% đường', '70% đường', '50% đường', '30% đường'],
                'level2'   => ['Đá vừa', 'Ít đá', 'Không đá'],
            ];
        case 2: // Quán ăn nhỏ
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Trứng ốp la', 'Chả thêm', 'Rau dưa thêm', 'Hành phi', 'Nước mắm ớt', 'Nguyên bản'],
                'level1'   => ['Không cay', 'Cay vừa', 'Cay nhiều'],
                'level2'   => ['Ăn tại quán', 'Mang về'],
            ];
        case 3: // Tiệm bánh
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Kem tươi', 'Sốt socola', 'Hạnh nhân lát', 'Mứt dâu', 'Đường bột', 'Nguyên vị'],
                'level1'   => ['Nướng mềm', 'Nướng giòn'],
                'level2'   => ['Túi giấy', 'Hộp quà'],
            ];
        case 4: // Shop quần áo
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Gói quà nơ', 'Túi canvas', 'Thiệp cảm ơn', 'Kẹp tag', 'Móc áo kèm', 'Túi thường'],
                'level1'   => ['Gấp gọn', 'Treo móc'],
                'level2'   => ['Mặc ngay', 'Quà tặng'],
            ];
        case 5: // Tiệm hoa
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Ruy băng đỏ', 'Giấy Kraft', 'Giấy pastel', 'Hoa baby kèm', 'Thiệp chúc', 'Bó mộc'],
                'level1'   => ['Xịt dưỡng ẩm', 'Giữ khô ráo'],
                'level2'   => ['Thắt nơ', 'Túi kính'],
            ];
        default: // 6: Tạp hóa nhỏ hoặc loại khác
            return [
                'sizes'    => ['M', 'L'],
                'toppings' => ['Túi sinh học', 'Bọc chống sốc', 'Hóa đơn giấy', 'Đóng thùng', 'Kiểm hạn dùng', 'Không túi'],
                'level1'   => ['Đóng 1 túi', 'Chia 2 túi'],
                'level2'   => ['Tiêu chuẩn', 'Giao nhanh'],
            ];
    }
}

function simGenerateOrderSpec(int $businessTypeId): array
{
    $opts = simBusinessSpecOptions($businessTypeId);
    return [
        'business_type_id' => $businessTypeId,
        'size'             => $opts['sizes'][mt_rand(0, count($opts['sizes']) - 1)],
        'topping'          => $opts['toppings'][mt_rand(0, count($opts['toppings']) - 1)],
        'level1'           => $opts['level1'][mt_rand(0, count($opts['level1']) - 1)],
        'level2'           => $opts['level2'][mt_rand(0, count($opts['level2']) - 1)],
        'avatar_seed'      => mt_rand(1000, 99999999),
    ];
}

function simPropertyTraffic(PDO $pdo, int $propertyId): int
{
    try {
        $stmt = $pdo->prepare('SELECT traffic FROM properties WHERE id = ?');
        $stmt->execute([$propertyId]);
        $v = $stmt->fetchColumn();
        return $v === false ? 50 : max(0, min(100, (int)$v));
    } catch (PDOException $e) {
        return 50;
    }
}

function simRethrowSchemaError(Throwable $e): void
{
    if ($e instanceof PDOException && in_array($e->getCode(), ['42S02', '42S22'], true)) {
        error_log('shop_simulation: thiếu bảng/cột: ' . $e->getMessage());
        throw new ApiException("Chưa cập nhật database vận hành quán. Hãy chạy php tools/run_migration.php", 500);
    }
}

/**
 * Xử lý khách hết hạn chờ (> 5 phút) và sinh khách mới vào hàng đợi 'waiting'.
 * PHẢI gọi trong transaction đã khóa ví + shop_runtime.
 *
 * @return array{balance:float, reputation:float, capped:bool, delta:array}
 */
function simulateCustomers(PDO $pdo, array $shop, int $ownerId, array $rt, int $now, float $balance, bool $allowSpawn = true, bool $justOpened = false): array
{
    $shopId     = (int)$shop['id'];
    $day        = (int)($rt['day_number'] ?? 1);
    $reputation = (float)$rt['reputation'];
    $elapsed    = max(0, $now - (int)$rt['last_tick_ts']);
    $capped     = $elapsed > SIM_MAX_CATCHUP_SECONDS;
    if ($capped) {
        $elapsed = SIM_MAX_CATCHUP_SECONDS;
    }
    $windowStart = $now - $elapsed;
    $delta = ['customers' => 0, 'served' => 0, 'missed' => 0, 'walkby' => 0, 'revenue' => 0.0];

    // 1) Khách đã đợi quá 5 phút (expires_ts <= $now) -> chuyển sang 'missed', mất uy tín
    $stmt = $pdo->prepare("SELECT id FROM shop_orders WHERE shop_id = ? AND status = 'waiting' AND expires_ts <= ? FOR UPDATE");
    $stmt->execute([$shopId, $now]);
    $expiredIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    if ($expiredIds) {
        $placeholders = implode(',', array_fill(0, count($expiredIds), '?'));
        $pdo->prepare("UPDATE shop_orders SET status = 'missed' WHERE id IN ($placeholders)")->execute($expiredIds);
        $expiredCount = count($expiredIds);
        $delta['missed'] += $expiredCount;
        $reputation = max(0.0, $reputation - 1.0 * $expiredCount);
    }

    if (!$allowSpawn) {
        return ['balance' => $balance, 'reputation' => $reputation, 'capped' => $capped, 'delta' => $delta];
    }

    // 2) Kiểm tra số chỗ còn trống trong hàng đợi
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM shop_orders WHERE shop_id = ? AND status = 'waiting' AND expires_ts > ?");
    $stmt->execute([$shopId, $now]);
    $waitingCount = (int)$stmt->fetchColumn();
    $freeSlots = max(0, SIM_MAX_WAITING_QUEUE - $waitingCount);
    if ($freeSlots <= 0) {
        return ['balance' => $balance, 'reputation' => $reputation, 'capped' => $capped, 'delta' => $delta];
    }

    // 3) Thực đơn hiện tại của quán
    $stmt = $pdo->prepare('SELECT id, product_id, quantity, selling_price FROM inventory WHERE shop_id = ? AND selling_price > 0');
    $stmt->execute([$shopId]);
    $menu = [];
    foreach ($stmt->fetchAll() as $row) {
        $menu[(int)$row['product_id']] = [
            'inv_id' => (int)$row['id'],
            'stock'  => (int)$row['quantity'],
            'price'  => (float)$row['selling_price'],
        ];
    }
    if (!$menu) {
        return ['balance' => $balance, 'reputation' => $reputation, 'capped' => $capped, 'delta' => $delta];
    }

    $btId = (int)$shop['business_type_id'];
    $stmt = $pdo->prepare('SELECT id, name, base_cost FROM products WHERE business_type_id = ? AND (shop_id IS NULL OR shop_id = ?)');
    $stmt->execute([$btId, $shopId]);
    $valid = [];
    $inStockIds = [];
    foreach ($stmt->fetchAll() as $p) {
        $pid = (int)$p['id'];
        if (isset($menu[$pid])) {
            $valid[$pid] = $menu[$pid] + ['name' => $p['name'], 'base_cost' => (float)$p['base_cost']];
            if ($menu[$pid]['stock'] > 0) {
                $inStockIds[] = $pid;
            }
        }
    }
    $menu = $valid;
    if (!$menu) {
        return ['balance' => $balance, 'reputation' => $reputation, 'capped' => $capped, 'delta' => $delta];
    }

    // 4) Tính số khách ghé từ lần tick trước
    $traffic = simPropertyTraffic($pdo, (int)$shop['property_id']);
    $perMinute = (SIM_BASE_RATE + SIM_TRAFFIC_RATE * $traffic / 100.0)
               * (0.65 + 0.7 * $reputation / 100.0)
               * simHourFactor($windowStart + intdiv($elapsed, 2));
    $count = min(simPoisson($perMinute * $elapsed / 60.0), SIM_MAX_CUSTOMERS_TICK);

    // Vừa mở cửa mà chưa có khách nào -> mời ngay 1 vị khách đầu tiên bước vào cho sống động
    if ($justOpened && $waitingCount === 0 && $count <= 0 && !empty($inStockIds)) {
        $count = 1;
    }
    if ($count <= 0) {
        return ['balance' => $balance, 'reputation' => $reputation, 'capped' => $capped, 'delta' => $delta];
    }

    $times = [];
    for ($i = 0; $i < $count; $i++) {
        $times[] = $justOpened ? $now : ($windowStart + mt_rand(0, max(1, $elapsed)));
    }
    sort($times);

    $allIds  = array_keys($menu);
    $ins     = $pdo->prepare(
        'INSERT INTO shop_orders (shop_id, product_id, product_name, quantity, unit_price, total, tip_amount, cost, day_number, status, customer_name, order_spec, arrived_ts, expires_ts)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, \'waiting\', ?, ?, ?, ?)'
    );

    $spawned = 0;
    foreach ($times as $ts) {
        if ($spawned >= $freeSlots) {
            break;
        }
        $ts = min($ts, $now);
        // Tránh tạo khách đã hết hạn sẵn nếu quay lại sau thời gian dài
        $expiresTs = $ts + SIM_CUSTOMER_WAIT_SECONDS;
        if ($expiresTs <= $now + 15) {
            $ts = $now - mt_rand(0, 30);
            $expiresTs = $ts + SIM_CUSTOMER_WAIT_SECONDS;
        }

        $delta['customers']++;
        // Ưu tiên 88% chọn món còn hàng trong kho
        if (!empty($inStockIds) && (simRandFloat() < 0.88 || $justOpened)) {
            $pid = $inStockIds[mt_rand(0, count($inStockIds) - 1)];
        } else {
            $pid = $allIds[mt_rand(0, count($allIds) - 1)];
        }

        $item = $menu[$pid];
        $f    = simPriceFactor($item['price'], $item['base_cost']);
        if (!$justOpened && simRandFloat() >= min(1.0, $f)) {
            $delta['walkby']++;
            continue;
        }

        $spec      = simGenerateOrderSpec($btId);
        $qty       = 1;
        $unitPrice = round($item['price'] * ($spec['size'] === 'L' ? SIM_LARGE_SIZE_MULTIPLIER : 1.0), 2);
        $total     = round($qty * $unitPrice, 2);
        $cost      = round($qty * $item['base_cost'], 2);
        $customer  = simCustomerName();

        $ins->execute([
            $shopId, $pid, $item['name'], $qty, $unitPrice, $total, $cost,
            $day, $customer, json_encode($spec, JSON_UNESCAPED_UNICODE), $ts, $expiresTs
        ]);
        $spawned++;
    }

    return [
        'balance'    => $balance,
        'reputation' => $reputation,
        'capped'     => $capped,
        'delta'      => $delta,
    ];
}

/**
 * Cập nhật quán đến thời điểm hiện tại (và tùy chọn mở/đóng cửa) rồi trả trạng thái để client vẽ.
 */
function shopRuntimeTick(PDO $pdo, int $shopId, int $ownerId, ?bool $setOpen = null, int $sinceOrderId = 0): array
{
    $shop   = requireOwnedShop($pdo, $shopId, $ownerId);
    $now    = time();
    $delta  = ['customers' => 0, 'served' => 0, 'missed' => 0, 'walkby' => 0, 'revenue' => 0.0];
    $capped = false;

    try {
        $pdo->beginTransaction();

        $balance = getWalletBalance($pdo, $ownerId, true);
        if ($balance === null) {
            throw new ApiException("Không tìm thấy người chơi", 404);
        }

        $pdo->prepare('INSERT IGNORE INTO shop_runtime (shop_id, day_started_ts) VALUES (?, ?)')->execute([$shopId, $now]);
        $stmt = $pdo->prepare('SELECT * FROM shop_runtime WHERE shop_id = ? FOR UPDATE');
        $stmt->execute([$shopId]);
        $rt = $stmt->fetch();

        $isOpen     = (int)$rt['is_open'] === 1;
        $openedTs   = (int)$rt['opened_ts'];
        $lastTick   = (int)$rt['last_tick_ts'];
        $reputation = (float)$rt['reputation'];
        $justOpened = false;

        // Mở / đóng cửa trước khi tick
        if ($setOpen === true && !$isOpen) {
            $stmt = $pdo->prepare('SELECT COALESCE(SUM(quantity), 0) FROM inventory WHERE shop_id = ?');
            $stmt->execute([$shopId]);
            if ((int)$stmt->fetchColumn() <= 0) {
                throw new ApiException("Kho đang trống. Hãy nhập hàng trước khi mở cửa.", 409);
            }
            $isOpen     = true;
            $openedTs   = $now;
            $lastTick   = $now;
            $justOpened = true;
        } elseif ($setOpen === false && $isOpen) {
            // Đóng cửa: vẫn xử lý khách quá hạn, không nhận khách mới nữa
            $r = simulateCustomers($pdo, $shop, $ownerId, $rt, $now, $balance, false, false);
            $reputation = $r['reputation'];
            $delta      = $r['delta'];
            $isOpen     = false;
            $lastTick   = $now;
        }

        if ($isOpen && ($justOpened || $now - $lastTick >= SIM_MIN_TICK_SECONDS)) {
            $r = simulateCustomers($pdo, $shop, $ownerId, $rt, $now, $balance, true, $justOpened);
            $balance    = $r['balance'];
            $reputation = $r['reputation'];
            $delta      = $r['delta'];
            $capped     = $r['capped'];
            $lastTick   = $now;
        } else {
            // Dù đóng cửa vẫn kiểm tra xem khách đang đứng đợi (nếu có) có hết hạn 5 phút chưa
            $r = simulateCustomers($pdo, $shop, $ownerId, $rt, $now, $balance, false, false);
            $reputation = $r['reputation'];
            $delta['missed'] += $r['delta']['missed'];
        }

        $pdo->prepare('UPDATE shop_runtime SET is_open = ?, opened_ts = ?, last_tick_ts = ?, reputation = ?,
                           customers_total = customers_total + ?, served_total = served_total + ?,
                           missed_total = missed_total + ?, walkby_total = walkby_total + ?,
                           revenue_total = revenue_total + ?
                       WHERE shop_id = ?')
            ->execute([
                $isOpen ? 1 : 0, $openedTs, $lastTick, $reputation,
                $delta['customers'], $delta['served'], $delta['missed'], $delta['walkby'],
                round($delta['revenue'], 2), $shopId
            ]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        simRethrowSchemaError($e);
        throw $e;
    }

    return shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, $delta['customers'], $delta['walkby'], $capped);
}

/**
 * NGƯỜI CHƠI PHỤC VỤ KHÁCH ĐANG CHỜ TẠI QUẦY (hoặc báo hết món).
 *
 * @param string $action 'serve' | 'dismiss'
 * @param array  $prep   ['product_id', 'size', 'topping', 'level1', 'level2']
 */
function shopServeOrder(PDO $pdo, int $shopId, int $ownerId, int $orderId, string $action = 'serve', array $prep = [], int $sinceOrderId = 0): array
{
    $shop = requireOwnedShop($pdo, $shopId, $ownerId);
    $now  = time();

    if (!in_array($action, ['serve', 'dismiss'], true)) {
        throw new ApiException("Hành động không hợp lệ (serve hoặc dismiss)", 400);
    }

    $feedback = null;

    try {
        $pdo->beginTransaction();

        // Thứ tự khóa chuẩn: ví -> cửa hàng -> shop_runtime -> shop_orders -> kho
        $balance = getWalletBalance($pdo, $ownerId, true);
        if ($balance === null) {
            throw new ApiException("Không tìm thấy người chơi", 404);
        }

        $pdo->prepare('INSERT IGNORE INTO shop_runtime (shop_id, day_started_ts) VALUES (?, ?)')->execute([$shopId, $now]);
        $stmt = $pdo->prepare('SELECT * FROM shop_runtime WHERE shop_id = ? FOR UPDATE');
        $stmt->execute([$shopId]);
        $rt = $stmt->fetch();
        $reputation = (float)$rt['reputation'];

        $stmt = $pdo->prepare('SELECT * FROM shop_orders WHERE id = ? AND shop_id = ? FOR UPDATE');
        $stmt->execute([$orderId, $shopId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException("Không tìm thấy đơn khách hàng này", 404);
        }
        if ($order['status'] !== 'waiting') {
            throw new ApiException("Khách hàng này đã được xử lý trước đó", 409);
        }

        $expiresTs = (int)$order['expires_ts'];
        if ($expiresTs > 0 && $expiresTs <= $now) {
            $pdo->prepare("UPDATE shop_orders SET status = 'missed' WHERE id = ?")->execute([$orderId]);
            $reputation = max(0.0, $reputation - 1.0);
            $pdo->prepare('UPDATE shop_runtime SET missed_total = missed_total + 1, reputation = ? WHERE shop_id = ?')
                ->execute([$reputation, $shopId]);
            $pdo->commit();
            throw new ApiException("Khách đã đợi quá 5 phút và bỏ về mất rồi!", 409, ['expired' => true]);
        }

        if ($action === 'dismiss') {
            $pdo->prepare("UPDATE shop_orders SET status = 'missed', served_ts = ? WHERE id = ?")->execute([$now, $orderId]);
            $reputation = max(0.0, $reputation - 0.5);
            $pdo->prepare('UPDATE shop_runtime SET missed_total = missed_total + 1, reputation = ? WHERE shop_id = ?')
                ->execute([$reputation, $shopId]);
            $pdo->commit();

            $state = shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, 0, 0, false);
            return [
                'action'   => 'dismiss',
                'order_id' => $orderId,
                'feedback' => ['grade' => 'dismiss', 'message' => 'Đã báo hết món cho ' . $order['customer_name'], 'tip' => 0, 'total' => 0],
                'state'    => $state,
            ];
        }

        // ── Phục vụ đơn ('serve') ──
        $expectedPid = (int)$order['product_id'];
        $submittedPid = toPositiveInt($prep['product_id'] ?? $expectedPid);
        if (!$submittedPid || $submittedPid !== $expectedPid) {
            throw new ApiException("Sai món rồi! Khách gọi \"" . $order['product_name'] . "\". Hãy bấm Làm lại để chọn đúng món.", 422);
        }

        $qty = max(1, (int)$order['quantity']);
        $stmt = $pdo->prepare('SELECT id, quantity, selling_price FROM inventory WHERE shop_id = ? AND product_id = ? FOR UPDATE');
        $stmt->execute([$shopId, $expectedPid]);
        $inv = $stmt->fetch();
        $available = $inv ? (int)$inv['quantity'] : 0;
        if (!$inv || $available < $qty) {
            throw new ApiException("Hết hàng \"" . $order['product_name'] . "\" trong kho! Hãy nhập hàng hoặc bấm Báo hết món.", 409, [
                'available' => $available,
                'requested' => $qty,
            ]);
        }

        $spec = json_decode((string)($order['order_spec'] ?? ''), true);
        if (!is_array($spec)) {
            $spec = ['size' => 'M', 'topping' => '', 'level1' => '', 'level2' => ''];
        }

        // Chấm độ chính xác của phần chuẩn bị
        $matches = 0;
        $checks  = 0;
        foreach (['size', 'topping', 'level1', 'level2'] as $k) {
            if (!empty($spec[$k])) {
                $checks++;
                if (isset($prep[$k]) && (string)$prep[$k] === (string)$spec[$k]) {
                    $matches++;
                }
            }
        }

        $size       = ($spec['size'] ?? 'M') === 'L' ? 'L' : 'M';
        $basePrice  = (float)$inv['selling_price'];
        if ($basePrice <= 0) {
            $basePrice = (float)$order['unit_price'];
        } else {
            $basePrice = round($basePrice * ($size === 'L' ? SIM_LARGE_SIZE_MULTIPLIER : 1.0), 2);
        }
        $baseTotal  = round($qty * $basePrice, 2);
        $remaining  = max(0, $expiresTs - $now);

        if ($checks === 0 || $matches === $checks) {
            $grade   = 'perfect';
            $tipRate = $remaining >= 150 ? 0.15 : 0.10;
            $tip     = max(1000.0, round($baseTotal * $tipRate, -2));
            $repGain = 0.5;
            $msg     = $remaining >= 150 ? 'Tuyệt vời! Làm nhanh & chuẩn gu 😍' : 'Chuẩn vị rồi! Cảm ơn bạn nha 🥰';
        } elseif ($matches >= max(1, $checks - 1)) {
            $grade   = 'good';
            $tip     = 0.0;
            $repGain = 0.2;
            $msg     = 'Cũng ngon lắm, cảm ơn quán! 😊';
        } else {
            $grade   = 'off';
            $tip     = 0.0;
            $repGain = -0.3;
            $msg     = 'Hơi khác yêu cầu một chút nhưng vẫn ổn 😅';
        }

        $finalTotal = round($baseTotal + $tip, 2);
        $reputation = max(0.0, min(100.0, $reputation + $repGain));

        // Đọc giá vốn sản phẩm
        $stmt = $pdo->prepare('SELECT base_cost FROM products WHERE id = ?');
        $stmt->execute([$expectedPid]);
        $baseCost = (float)($stmt->fetchColumn() ?: 0);
        $cost     = round($qty * $baseCost, 2);

        // Trừ kho
        $upd = $pdo->prepare('UPDATE inventory SET quantity = quantity - ? WHERE id = ? AND quantity >= ?');
        $upd->execute([$qty, $inv['id'], $qty]);
        if ($upd->rowCount() !== 1) {
            throw new ApiException("Không đủ hàng trong kho", 409);
        }

        // Cộng ví
        if (!creditWallet($pdo, $ownerId, $finalTotal)) {
            throw new ApiException("Không thể cộng tiền vào ví", 500);
        }
        $newBalance = round($balance + $finalTotal, 2);

        // Cập nhật đơn
        $pdo->prepare(
            "UPDATE shop_orders
             SET status = 'served', served_ts = ?, unit_price = ?, total = ?, tip_amount = ?, cost = ?
             WHERE id = ?"
        )->execute([$now, $basePrice, $finalTotal, $tip, $cost, $orderId]);

        // Cập nhật runtime
        $pdo->prepare(
            'UPDATE shop_runtime SET served_total = served_total + 1, revenue_total = revenue_total + ?, reputation = ? WHERE shop_id = ?'
        )->execute([$finalTotal, $reputation, $shopId]);

        // Sổ cái tài chính
        try {
            $desc = $order['customer_name'] . ' mua ' . $qty . ' x ' . $order['product_name'] . ($tip > 0 ? ' (+tip ' . number_format($tip, 0, ',', '.') . 'đ)' : '');
            $pdo->prepare(
                "INSERT INTO transactions (user_id, shop_id, type, category, amount, balance_after, description)
                 VALUES (?, ?, 'income', 'sale', ?, ?, ?)"
            )->execute([$ownerId, $shopId, $finalTotal, $newBalance, $desc]);
        } catch (Exception $e) {
            error_log('shop_serve_order: không ghi được transactions: ' . $e->getMessage());
        }

        $pdo->commit();

        $feedback = [
            'grade'   => $grade,
            'message' => $msg,
            'tip'     => $tip,
            'total'   => $finalTotal,
            'rep_delta' => $repGain,
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        simRethrowSchemaError($e);
        throw $e;
    }

    $state = shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $newBalance, 0, 0, false);
    return [
        'action'   => 'serve',
        'order_id' => $orderId,
        'feedback' => $feedback,
        'state'    => $state,
    ];
}

/**
 * CHỐT CA: kết thúc ngày chơi hiện tại và sang ngày mới.
 */
function shopEndDay(PDO $pdo, int $shopId, int $ownerId, int $sinceOrderId = 0): array
{
    requireOwnedShop($pdo, $shopId, $ownerId);
    $now    = time();
    $delta  = ['customers' => 0, 'served' => 0, 'missed' => 0, 'walkby' => 0, 'revenue' => 0.0];
    $capped = false;

    try {
        $pdo->beginTransaction();

        $balance = getWalletBalance($pdo, $ownerId, true);
        if ($balance === null) {
            throw new ApiException("Không tìm thấy người chơi", 404);
        }
        $shop = requireOwnedShop($pdo, $shopId, $ownerId, true);

        $pdo->prepare('INSERT IGNORE INTO shop_runtime (shop_id, day_started_ts) VALUES (?, ?)')->execute([$shopId, $now]);
        $stmt = $pdo->prepare('SELECT * FROM shop_runtime WHERE shop_id = ? FOR UPDATE');
        $stmt->execute([$shopId]);
        $rt = $stmt->fetch();

        $day            = (int)$rt['day_number'];
        $dayStartedTs   = (int)$rt['day_started_ts'] ?: $now;
        $lastTick       = (int)$rt['last_tick_ts'];
        $reputation     = (float)$rt['reputation'];
        $rentPaidUntil  = (int)$rt['rent_paid_until_day'];

        // 1) Khách đang đợi khi chốt ca sẽ ra về (missed) và đóng cửa ca cũ
        $stmt = $pdo->prepare("SELECT id FROM shop_orders WHERE shop_id = ? AND status = 'waiting' FOR UPDATE");
        $stmt->execute([$shopId]);
        $leftIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
        if ($leftIds) {
            $ph = implode(',', array_fill(0, count($leftIds), '?'));
            $pdo->prepare("UPDATE shop_orders SET status = 'missed' WHERE id IN ($ph)")->execute($leftIds);
            $delta['missed'] += count($leftIds);
            $reputation = max(0.0, $reputation - 0.5 * count($leftIds));
        }

        // 2) Tổng kết ngày vừa kết
        $t         = shopDayOrderTotals($pdo, $shopId, $day);
        $existing  = shopDayReportRow($pdo, $shopId, $day);
        $rentOfDay = $existing ? (float)$existing['rent_cost'] : shopDefaultRent($pdo, $shop, $day);
        $pdo->prepare('INSERT INTO shop_daily_reports (shop_id, day_number, started_ts, closed_ts, served, missed, revenue, cost, rent_cost)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                       ON DUPLICATE KEY UPDATE started_ts = VALUES(started_ts), closed_ts = VALUES(closed_ts),
                           served = VALUES(served), missed = VALUES(missed), revenue = VALUES(revenue),
                           cost = VALUES(cost), rent_cost = VALUES(rent_cost)')
            ->execute([$shopId, $day, $dayStartedTs, $now, $t['served'], $t['missed'], $t['revenue'], $t['cost'], $rentOfDay]);
        $closed = shopReportRowOut($day, $dayStartedTs, $now, $t['served'], $t['missed'], $t['revenue'], $t['cost'], $rentOfDay, false);

        // 3) Sang ngày mới; bước sang tháng mới thì trừ tiền thuê mặt bằng
        $newDay      = $day + 1;
        $rentCharged = 0.0;
        $monthlyRent = shopMonthlyRent($pdo, (int)$shop['property_id']);
        while ($newDay > $rentPaidUntil) {
            if ($monthlyRent > 0) {
                if ($balance < $monthlyRent || !deductWallet($pdo, $ownerId, $monthlyRent)) {
                    throw new ApiException(
                        "Không đủ tiền trả tiền thuê mặt bằng tháng mới (cần " . number_format($monthlyRent, 0, ',', '.')
                        . "đ, hiện có " . number_format($balance, 0, ',', '.') . "đ). Hãy bán thêm hàng rồi chốt ca lại.",
                        409,
                        ["required" => $monthlyRent, "balance" => $balance]
                    );
                }
                $balance      = round($balance - $monthlyRent, 2);
                $rentCharged += $monthlyRent;
                try {
                    $pdo->prepare('INSERT INTO transactions (user_id, shop_id, type, category, amount, balance_after, description)
                                   VALUES (?, ?, \'expense\', \'rent\', ?, ?, ?)')
                        ->execute([
                            $ownerId, $shopId, $monthlyRent, $balance,
                            'Tiền thuê mặt bằng #' . (int)$shop['property_id'] . ' tháng ' . (intdiv($newDay - 1, RENT_CYCLE_DAYS) + 1)
                            . ' (Ngày ' . $newDay . ')'
                        ]);
                } catch (Exception $e) {
                    error_log('shop_end_day: không ghi được bảng transactions: ' . $e->getMessage());
                }
            }
            $rentPaidUntil += RENT_CYCLE_DAYS;
        }
        $rentCharged = round($rentCharged, 2);

        $pdo->prepare('INSERT INTO shop_daily_reports (shop_id, day_number, started_ts, rent_cost) VALUES (?, ?, ?, ?)
                       ON DUPLICATE KEY UPDATE started_ts = VALUES(started_ts), closed_ts = NULL, rent_cost = VALUES(rent_cost)')
            ->execute([$shopId, $newDay, $now, $rentCharged]);

        $pdo->prepare('UPDATE shop_runtime SET day_number = ?, day_started_ts = ?, rent_paid_until_day = ?,
                           last_tick_ts = ?, is_open = 0, reputation = ?,
                           missed_total = missed_total + ?
                       WHERE shop_id = ?')
            ->execute([$newDay, $now, $rentPaidUntil, $now, $reputation, $delta['missed'], $shopId]);

        // 4) Xóa nhật ký khách quá hạn
        $purged = 0;
        $oldestDeleted = $newDay - ORDER_RETENTION_DAYS;
        if ($oldestDeleted >= 1) {
            $del = $pdo->prepare('DELETE FROM shop_orders WHERE shop_id = ? AND day_number <= ?');
            $del->execute([$shopId, $oldestDeleted]);
            $purged = $del->rowCount();
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        simRethrowSchemaError($e);
        throw $e;
    }

    return [
        'closed'        => $closed,
        'new_day'       => $newDay,
        'rent_charged'  => $rentCharged,
        'purged_orders' => $purged,
        'state'         => shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, $delta['customers'], $delta['walkby'], $capped),
    ];
}

/** Đọc trạng thái quán (bao gồm hàng đợi khách đang chờ + lịch sử đơn vừa hoàn tất). */
function shopRuntimeSnapshot(PDO $pdo, int $shopId, int $now, int $sinceOrderId, float $balance, int $newCustomers, int $walkedBy, bool $capped): array
{
    $stmt = $pdo->prepare('SELECT * FROM shop_runtime WHERE shop_id = ?');
    $stmt->execute([$shopId]);
    $rt = $stmt->fetch();

    // 1) Hàng đợi khách đang chờ phục vụ (tối đa 5 phút)
    $stmt = $pdo->prepare(
        "SELECT id, product_id, product_name, quantity, unit_price, total, status, customer_name, order_spec, arrived_ts, expires_ts, day_number
         FROM shop_orders
         WHERE shop_id = ? AND status = 'waiting' AND expires_ts > ?
         ORDER BY id ASC"
    );
    $stmt->execute([$shopId, $now]);
    $waitingOrders = array_map(function ($o) use ($now) {
        $spec = json_decode((string)($o['order_spec'] ?? ''), true);
        if (!is_array($spec)) {
            $spec = ['size' => 'M', 'topping' => '', 'level1' => '', 'level2' => ''];
        }
        $expiresTs = (int)$o['expires_ts'];
        return [
            'id'            => (int)$o['id'],
            'product_id'    => $o['product_id'] === null ? null : (int)$o['product_id'],
            'product_name'  => $o['product_name'],
            'quantity'      => (int)$o['quantity'],
            'unit_price'    => (float)$o['unit_price'],
            'total'         => (float)$o['total'],
            'status'        => 'waiting',
            'customer'      => $o['customer_name'],
            'order_spec'    => $spec,
            'arrived_ts'    => (int)$o['arrived_ts'],
            'expires_ts'    => $expiresTs,
            'remaining_sec' => max(0, $expiresTs - $now),
            'max_wait_sec'  => SIM_CUSTOMER_WAIT_SECONDS,
            'day_number'    => (int)$o['day_number'],
        ];
    }, $stmt->fetchAll());

    // 2) Đơn đã phục vụ / đã bỏ về (cho nhật ký & hiệu ứng)
    $cols = 'id, product_id, product_name, quantity, unit_price, total, tip_amount, status, customer_name, order_spec, arrived_ts, served_ts, day_number';
    if ($sinceOrderId > 0) {
        $stmt = $pdo->prepare("SELECT $cols FROM shop_orders WHERE shop_id = ? AND status IN ('served', 'missed') AND id > ? ORDER BY id ASC LIMIT " . SIM_FEED_MAX_LIMIT);
        $stmt->execute([$shopId, $sinceOrderId]);
    } else {
        $stmt = $pdo->prepare("SELECT * FROM (SELECT $cols FROM shop_orders WHERE shop_id = ? AND status IN ('served', 'missed') ORDER BY id DESC LIMIT " . SIM_FEED_DEFAULT_LIMIT . ") t ORDER BY id ASC");
        $stmt->execute([$shopId]);
    }
    $orders = array_map(function ($o) {
        $spec = json_decode((string)($o['order_spec'] ?? ''), true);
        return [
            'id'           => (int)$o['id'],
            'product_id'   => $o['product_id'] === null ? null : (int)$o['product_id'],
            'product_name' => $o['product_name'],
            'quantity'     => (int)$o['quantity'],
            'unit_price'   => (float)$o['unit_price'],
            'total'        => (float)$o['total'],
            'tip_amount'   => (float)($o['tip_amount'] ?? 0),
            'status'       => $o['status'],
            'customer'     => $o['customer_name'],
            'order_spec'   => is_array($spec) ? $spec : null,
            'arrived_ts'   => (int)$o['arrived_ts'],
            'served_ts'    => $o['served_ts'] !== null ? (int)$o['served_ts'] : null,
            'day_number'   => (int)$o['day_number'],
        ];
    }, $stmt->fetchAll());

    $stmt = $pdo->prepare('SELECT product_id, quantity FROM inventory WHERE shop_id = ?');
    $stmt->execute([$shopId]);
    $stock = [];
    foreach ($stmt->fetchAll() as $row) {
        $stock[(int)$row['product_id']] = (int)$row['quantity'];
    }

    $day   = (int)$rt['day_number'];
    $t     = shopDayOrderTotals($pdo, $shopId, $day);
    $today = [
        'served'  => $t['served'],
        'missed'  => $t['missed'],
        'revenue' => $t['revenue'],
        'cost'    => $t['cost'],
        'profit'  => round($t['revenue'] - $t['cost'], 2),
    ];

    return [
        'shop_id'          => $shopId,
        'is_open'          => (int)$rt['is_open'] === 1,
        'opened_ts'        => (int)$rt['opened_ts'],
        'server_ts'        => $now,
        'day'              => $day,
        'next_rent_day'    => (int)$rt['rent_paid_until_day'] + 1,
        'reputation'       => round((float)$rt['reputation'], 1),
        'balance'          => round($balance, 2),
        'new_customers'    => $newCustomers,
        'walked_by'        => $walkedBy,
        'catchup_capped'   => $capped,
        'max_wait_sec'     => SIM_CUSTOMER_WAIT_SECONDS,
        'waiting_orders'   => $waitingOrders,
        'waiting_count'    => count($waitingOrders),
        'orders'           => $orders,
        'stock'            => $stock,
        'today'            => $today,
        'totals'           => [
            'customers' => (int)$rt['customers_total'],
            'served'    => (int)$rt['served_total'],
            'missed'    => (int)$rt['missed_total'],
            'walkby'    => (int)$rt['walkby_total'],
            'revenue'   => (float)$rt['revenue_total'],
        ],
    ];
}
