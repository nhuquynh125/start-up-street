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

// ── Hằng số riêng cho Shop quần áo (khách lựa đồ -> thử đồ -> ưng mới ra quầy tính tiền) ──
const SIM_FASHION_BROWSE_MIN  = 4;     // Giây lựa đồ tối thiểu trên kệ
const SIM_FASHION_BROWSE_MAX  = 7;     // Giây lựa đồ tối đa
const SIM_FASHION_FIT_MIN     = 5;     // Giây thử đồ tối thiểu trong phòng thử
const SIM_FASHION_FIT_MAX     = 8;     // Giây thử đồ tối đa
const SIM_FASHION_LEAVE_GRACE = 5;     // Giây hiển thị khách không ưng bước ra cửa trước khi dọn
const SIM_FASHION_LIKE_RATE   = 0.72;  // Tỷ lệ khách ưng đồ sau khi thử (28% không ưng sẽ ra về)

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

/** Chuẩn hóa chuỗi tiếng Việt không dấu, chữ thường để nhận diện món ăn/thức uống. */
function simNormText(string $s): string
{
    static $map = [
        'à'=>'a','á'=>'a','ạ'=>'a','ả'=>'a','ã'=>'a','â'=>'a','ầ'=>'a','ấ'=>'a','ậ'=>'a','ẩ'=>'a','ẫ'=>'a','ă'=>'a','ằ'=>'a','ắ'=>'a','ặ'=>'a','ẳ'=>'a','ẵ'=>'a',
        'è'=>'e','é'=>'e','ẹ'=>'e','ẻ'=>'e','ẽ'=>'e','ê'=>'e','ề'=>'e','ế'=>'e','ệ'=>'e','ể'=>'e','ễ'=>'e',
        'ì'=>'i','í'=>'i','ị'=>'i','ỉ'=>'i','ĩ'=>'i',
        'ò'=>'o','ó'=>'o','ọ'=>'o','ỏ'=>'o','õ'=>'o','ô'=>'o','ồ'=>'o','ố'=>'o','ộ'=>'o','ổ'=>'o','ỗ'=>'o','ơ'=>'o','ờ'=>'o','ớ'=>'o','ợ'=>'o','ở'=>'o','ỡ'=>'o',
        'ù'=>'u','ú'=>'u','ụ'=>'u','ủ'=>'u','ũ'=>'u','ư'=>'u','ừ'=>'u','ứ'=>'u','ự'=>'u','ử'=>'u','ữ'=>'u',
        'ỳ'=>'y','ý'=>'y','ỵ'=>'y','ỷ'=>'y','ỹ'=>'y','đ'=>'d',
        'À'=>'a','Á'=>'a','Ạ'=>'a','Ả'=>'a','Ã'=>'a','Â'=>'a','Ầ'=>'a','Ấ'=>'a','Ậ'=>'a','Ẩ'=>'a','Ẫ'=>'a','Ă'=>'a','Ằ'=>'a','Ắ'=>'a','Ặ'=>'a','Ẳ'=>'a','Ẵ'=>'a',
        'È'=>'e','É'=>'e','Ẹ'=>'e','Ẻ'=>'e','Ẽ'=>'e','Ê'=>'e','Ề'=>'e','Ế'=>'e','Ệ'=>'e','Ể'=>'e','Ễ'=>'e',
        'Ì'=>'i','Í'=>'i','Ị'=>'i','Ỉ'=>'i','Ĩ'=>'i',
        'Ò'=>'o','Ó'=>'o','Ọ'=>'o','Ỏ'=>'o','Õ'=>'o','Ô'=>'o','Ồ'=>'o','Ố'=>'o','Ộ'=>'o','Ổ'=>'o','Ỗ'=>'o','Ơ'=>'o','Ờ'=>'o','Ớ'=>'o','Ợ'=>'o','Ở'=>'o','Ỡ'=>'o',
        'Ù'=>'u','Ú'=>'u','Ụ'=>'u','Ủ'=>'u','Ũ'=>'u','Ư'=>'u','Ừ'=>'u','Ứ'=>'u','Ự'=>'u','Ử'=>'u','Ữ'=>'u',
        'Ỳ'=>'y','Ý'=>'y','Ỵ'=>'y','Ỷ'=>'y','Ỹ'=>'y','Đ'=>'d',
    ];
    return strtolower(trim(strtr($s, $map)));
}

/** Nhận diện món nước bên trong Quán ăn nhỏ (business_type_id = 2). */
function simIsDrinkProductName(string $productName, int $businessTypeId): bool
{
    if ($businessTypeId !== 2) {
        return false;
    }
    $n = simNormText($productName);
    if ($n === '') {
        return false;
    }
    // Loại trừ nước chấm / nước dùng trong món ăn
    if (preg_match('/\bnuoc\s+(mam|tuong|dung|leo|sot|cham|cot)\b/', $n)) {
        return false;
    }
    return (bool)preg_match(
        '/\b(nuoc\s+(ngot|suoi|cam|ep|chanh|mia|dua|khoang|tang\s*luc|yen|sam|giai\s*khat|dau|tao|oi|nho|soda|chanh\s*day)|coca|pepsi|sprite|fanta|sting|7up|redbull|monster|revive|aquafina|lavie|dasani|dr\s*thanh|c2|soda|yakult|milo|cacao|bia|beer|heineken|tiger|ca\s*phe|coffee|latte|americano|cappuccino|espresso|matcha|smoothie|sinh\s*to|juice|drink|milk\s*tea|chanh\s*(day|muoi|leo)|xi\s*muoi|rau\s*ma|sam\s*bo\s*luong|nha\s*dam|tra|sua)\b/',
        $n
    );
}

/** Cấu hình tùy chọn món theo từng loại hình kinh doanh (khớp frontend shop-counter). */
function simBusinessSpecOptions(int $businessTypeId, string $productName = ''): array
{
    if ($businessTypeId === 2 && simIsDrinkProductName($productName, $businessTypeId)) {
        // Món nước trong quán ăn: không có độ cay, không có topping đồ ăn
        return [
            'is_drink' => true,
            'sizes'    => ['M', 'L'],
            'toppings' => [],
            'level1'   => ['Đá vừa', 'Ít đá', 'Không đá'],
            'level2'   => ['Ăn tại quán', 'Mang về'],
        ];
    }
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

/** Sinh mã tag / mã vạch quần áo ngắn gọn cho máy check giá. */
function simFashionTagCode(string $productName, int $seed): string
{
    $n = simNormText($productName);
    $prefix = 'SP';
    if (strpos($n, 'ao') !== false) $prefix = 'AO';
    elseif (strpos($n, 'quan') !== false) $prefix = 'QJ';
    elseif (strpos($n, 'vay') !== false || strpos($n, 'dam') !== false) $prefix = 'VY';
    elseif (strpos($n, 'non') !== false || strpos($n, 'mu') !== false) $prefix = 'NN';
    elseif (strpos($n, 'giay') !== false || strpos($n, 'dep') !== false) $prefix = 'GD';
    elseif (strpos($n, 'tui') !== false) $prefix = 'TT';
    $num = 1000 + (abs($seed) % 9000);
    return $prefix . '-' . $num;
}

/** Lý do lịch sự khi khách thử đồ không ưng và ra về. */
function simFashionDislikeReason(): string
{
    static $reasons = [
        'Hơi rộng một chút, cảm ơn shop nha!',
        'Hơi chật rồi, để hôm khác mình ghé lại!',
        'Màu này chưa hợp với mình lắm.',
        'Form hơi dài một chút, cảm ơn shop!',
        'Mình cân nhắc thêm rồi quay lại nhé!',
    ];
    return $reasons[mt_rand(0, count($reasons) - 1)];
}

/** Tính giai đoạn hiện tại của khách trong Shop quần áo từ mốc thời gian server. */
function simFashionStage(array $spec, int $arrivedTs, int $now): string
{
    $browseEnd = (int)($spec['browse_end_ts'] ?? $arrivedTs);
    $fitEnd    = (int)($spec['fit_end_ts'] ?? $browseEnd);
    $likes     = !array_key_exists('likes_item', $spec) || !empty($spec['likes_item']);
    if ($now < $browseEnd) {
        return 'browsing';
    }
    if ($now < $fitEnd) {
        return 'fitting';
    }
    return $likes ? 'checkout' : 'leaving';
}

/** Chuẩn hóa order_spec để các đơn nước cũ trong quán ăn không còn topping đồ ăn hay độ cay. */
function simNormalizeOrderSpec(int $businessTypeId, string $productName, $rawSpec, int $arrivedTs = 0): array
{
    $spec = is_array($rawSpec) ? $rawSpec : json_decode((string)($rawSpec ?? ''), true);
    if (!is_array($spec)) {
        $spec = ['size' => 'M', 'topping' => '', 'level1' => '', 'level2' => ''];
    }
    $spec['business_type_id'] = $businessTypeId;
    $spec['size'] = (($spec['size'] ?? 'M') === 'L') ? 'L' : 'M';
    if ($businessTypeId === 2 && simIsDrinkProductName($productName, $businessTypeId)) {
        $opts = simBusinessSpecOptions($businessTypeId, $productName);
        $spec['is_drink'] = true;
        $spec['topping']  = '';
        if (!in_array((string)($spec['level1'] ?? ''), $opts['level1'], true)) {
            $spec['level1'] = $opts['level1'][0];
        }
        if (!in_array((string)($spec['level2'] ?? ''), $opts['level2'], true)) {
            $spec['level2'] = $opts['level2'][0];
        }
    } elseif ($businessTypeId === 4) {
        $spec['mode'] = 'fashion';
        $seed = (int)($spec['avatar_seed'] ?? crc32($productName . ':' . $arrivedTs));
        if (empty($spec['tag_code'])) {
            $spec['tag_code'] = simFashionTagCode($productName, $seed);
        }
        if (!isset($spec['browse_end_ts'])) {
            $spec['browse_end_ts'] = $arrivedTs > 0 ? $arrivedTs : 0;
        }
        if (!isset($spec['fit_end_ts'])) {
            $spec['fit_end_ts'] = (int)$spec['browse_end_ts'];
        }
        if (!array_key_exists('likes_item', $spec)) {
            $spec['likes_item'] = true;
        }
        if (!isset($spec['dislike_reason'])) {
            $spec['dislike_reason'] = '';
        }
    }
    return $spec;
}

function simGenerateOrderSpec(int $businessTypeId, string $productName = '', int $arrivedTs = 0, ?bool $forceLike = null): array
{
    $opts = simBusinessSpecOptions($businessTypeId, $productName);
    $seed = mt_rand(1000, 99999999);
    $spec = [
        'business_type_id' => $businessTypeId,
        'size'             => $opts['sizes'][mt_rand(0, count($opts['sizes']) - 1)],
        'topping'          => !empty($opts['toppings']) ? $opts['toppings'][mt_rand(0, count($opts['toppings']) - 1)] : '',
        'level1'           => $opts['level1'][mt_rand(0, count($opts['level1']) - 1)],
        'level2'           => $opts['level2'][mt_rand(0, count($opts['level2']) - 1)],
        'avatar_seed'      => $seed,
    ];
    if (!empty($opts['is_drink'])) {
        $spec['is_drink'] = true;
    }
    if ($businessTypeId === 4) {
        $ts        = $arrivedTs > 0 ? $arrivedTs : time();
        $browseSec = mt_rand(SIM_FASHION_BROWSE_MIN, SIM_FASHION_BROWSE_MAX);
        $fitSec    = mt_rand(SIM_FASHION_FIT_MIN, SIM_FASHION_FIT_MAX);
        $likes     = $forceLike !== null ? $forceLike : (simRandFloat() < SIM_FASHION_LIKE_RATE);
        $spec['mode']           = 'fashion';
        $spec['browse_end_ts']  = $ts + $browseSec;
        $spec['fit_end_ts']     = $ts + $browseSec + $fitSec;
        $spec['likes_item']     = $likes;
        $spec['dislike_reason'] = $likes ? '' : simFashionDislikeReason();
        $spec['tag_code']       = simFashionTagCode($productName, $seed);
    }
    return $spec;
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

    $btId = (int)$shop['business_type_id'];

    // 0) Shop quần áo: khách thử đồ xong mà KHÔNG ưng -> tự ra về nhẹ nhàng (không trừ uy tín, không tính missed)
    if ($btId === 4) {
        $stmt = $pdo->prepare("SELECT id, arrived_ts, order_spec FROM shop_orders WHERE shop_id = ? AND status = 'waiting' FOR UPDATE");
        $stmt->execute([$shopId]);
        $dislikedDoneIds = [];
        foreach ($stmt->fetchAll() as $row) {
            $rowSpec = json_decode((string)($row['order_spec'] ?? ''), true);
            if (!is_array($rowSpec)) continue;
            if (array_key_exists('likes_item', $rowSpec) && empty($rowSpec['likes_item'])) {
                $fitEnd = (int)($rowSpec['fit_end_ts'] ?? $row['arrived_ts']);
                if ($now >= $fitEnd + SIM_FASHION_LEAVE_GRACE) {
                    $dislikedDoneIds[] = (int)$row['id'];
                }
            }
        }
        if ($dislikedDoneIds) {
            $ph = implode(',', array_fill(0, count($dislikedDoneIds), '?'));
            $pdo->prepare("DELETE FROM shop_orders WHERE id IN ($ph)")->execute($dislikedDoneIds);
            $delta['walkby'] += count($dislikedDoneIds);
        }
    }

    // 1) Khách đã đợi quá 5 phút (expires_ts <= $now) -> chuyển sang 'missed', mất uy tín
    $stmt = $pdo->prepare("SELECT id FROM shop_orders WHERE shop_id = ? AND status = 'waiting' AND expires_ts <= ? FOR UPDATE");
    $stmt->execute([$shopId, $now]);
    $expiredIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    if ($expiredIds) {
        $placeholders = implode(',', array_fill(0, count($expiredIds), '?'));
        $pdo->prepare("UPDATE shop_orders SET status = 'missed', served_ts = ? WHERE id IN ($placeholders)")->execute(array_merge([$now], $expiredIds));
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

        $forceLike = ($btId === 4 && $justOpened && $spawned === 0) ? true : null;
        $spec      = simGenerateOrderSpec($btId, (string)$item['name'], $ts, $forceLike);
        if ($btId === 4) {
            $fitEndTs  = (int)$spec['fit_end_ts'];
            $expiresTs = !empty($spec['likes_item'])
                ? ($fitEndTs + SIM_CUSTOMER_WAIT_SECONDS)
                : ($fitEndTs + 60);
        }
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

/** Làm sạch danh sách order ID đang chờ để đảm bảo không bỏ sót đơn khi phục vụ không theo thứ tự. */
function simCleanWatchIds($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $clean = [];
    foreach ($raw as $v) {
        $id = toPositiveInt($v);
        if ($id !== null) {
            $clean[$id] = $id;
        }
        if (count($clean) >= SIM_FEED_MAX_LIMIT) {
            break;
        }
    }
    return array_values($clean);
}

/**
 * Cập nhật quán đến thời điểm hiện tại (và tùy chọn mở/đóng cửa) rồi trả trạng thái để client vẽ.
 */
function shopRuntimeTick(PDO $pdo, int $shopId, int $ownerId, ?bool $setOpen = null, int $sinceOrderId = 0, array $watchIds = []): array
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

        $isOpen         = (int)$rt['is_open'] === 1;
        $openedTs       = (int)$rt['opened_ts'];
        $lastTick       = (int)$rt['last_tick_ts'];
        $reputation     = (float)$rt['reputation'];
        $justOpened     = false;
        $expiredChecked = false;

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
            $reputation     = $r['reputation'];
            $delta          = $r['delta'];
            $isOpen         = false;
            $lastTick       = $now;
            $expiredChecked = true;
        }

        if ($isOpen && ($justOpened || $now - $lastTick >= SIM_MIN_TICK_SECONDS)) {
            $r = simulateCustomers($pdo, $shop, $ownerId, $rt, $now, $balance, true, $justOpened);
            $balance    = $r['balance'];
            $reputation = $r['reputation'];
            $delta      = $r['delta'];
            $capped     = $r['capped'];
            $lastTick   = $now;
        } elseif (!$expiredChecked) {
            // Dù đóng cửa vẫn kiểm tra xem khách đang đứng đợi (nếu có) có hết hạn 5 phút chưa
            $r = simulateCustomers($pdo, $shop, $ownerId, $rt, $now, $balance, false, false);
            $reputation       = $r['reputation'];
            $delta['missed'] += $r['delta']['missed'];
            $delta['walkby'] += $r['delta']['walkby'];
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

    return shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, $delta['customers'], $delta['walkby'], $capped, $watchIds);
}

/**
 * NGƯỜI CHƠI PHỤC VỤ KHÁCH ĐANG CHỜ TẠI QUẦY (hoặc báo hết món).
 *
 * @param string $action 'serve' | 'dismiss'
 * @param array  $prep   ['product_id', 'size', 'topping', 'level1', 'level2']
 */
function shopServeOrder(PDO $pdo, int $shopId, int $ownerId, int $orderId, string $action = 'serve', array $prep = [], int $sinceOrderId = 0, array $watchIds = []): array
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
            $pdo->prepare("UPDATE shop_orders SET status = 'missed', served_ts = ? WHERE id = ?")->execute([$now, $orderId]);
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

            $state = shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, 0, 0, false, $watchIds);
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

        $shopBtId = (int)$shop['business_type_id'];
        $isDrinkInFoodShop = ($shopBtId === 2 && simIsDrinkProductName((string)$order['product_name'], $shopBtId));
        if ($isDrinkInFoodShop) {
            if (trim((string)($prep['topping'] ?? '')) !== '') {
                throw new ApiException("Món nước không thể thêm topping đồ ăn!", 422);
            }
            if (isset($prep['level1']) && strpos(simNormText((string)$prep['level1']), 'cay') !== false) {
                throw new ApiException("Món nước không có tùy chọn độ cay!", 422);
            }
        }

        $spec = simNormalizeOrderSpec($shopBtId, (string)$order['product_name'], $order['order_spec'] ?? '', (int)$order['arrived_ts']);

        if ($shopBtId === 4) {
            $stage = simFashionStage($spec, (int)$order['arrived_ts'], $now);
            if ($stage === 'browsing') {
                throw new ApiException("Khách đang lựa đồ trên kệ, chưa mang ra quầy tính tiền!", 409, ['stage' => $stage]);
            }
            if ($stage === 'fitting') {
                throw new ApiException("Khách đang ở trong phòng thử đồ, vui lòng đợi khách bước ra!", 409, ['stage' => $stage]);
            }
            if ($stage === 'leaving') {
                throw new ApiException("Khách không ưng món này và đang ra về!", 409, ['stage' => $stage]);
            }
            if (array_key_exists('checked_price', $prep) && empty($prep['checked_price'])) {
                throw new ApiException("Hãy cầm món hàng để check giá trước khi tính tiền!", 422);
            }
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

    $state = shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $newBalance, 0, 0, false, $watchIds);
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
function shopEndDay(PDO $pdo, int $shopId, int $ownerId, int $sinceOrderId = 0, array $watchIds = []): array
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
            $pdo->prepare("UPDATE shop_orders SET status = 'missed', served_ts = ? WHERE id IN ($ph)")->execute(array_merge([$now], $leftIds));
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
        'state'         => shopRuntimeSnapshot($pdo, $shopId, $now, $sinceOrderId, $balance, $delta['customers'], $delta['walkby'], $capped, $watchIds),
    ];
}

/** Đọc trạng thái quán (bao gồm hàng đợi khách đang chờ + lịch sử đơn vừa hoàn tất). */
function shopRuntimeSnapshot(PDO $pdo, int $shopId, int $now, int $sinceOrderId, float $balance, int $newCustomers, int $walkedBy, bool $capped, array $watchIds = []): array
{
    $stmt = $pdo->prepare('SELECT * FROM shop_runtime WHERE shop_id = ?');
    $stmt->execute([$shopId]);
    $rt = $stmt->fetch();

    $stmt = $pdo->prepare('SELECT business_type_id FROM shops WHERE id = ?');
    $stmt->execute([$shopId]);
    $shopBtId = (int)($stmt->fetchColumn() ?: 1);

    // Lấy tồn kho + giá hiện tại để cung cấp thông tin check giá tự động cho Shop quần áo
    $stmt = $pdo->prepare('SELECT product_id, quantity, selling_price FROM inventory WHERE shop_id = ?');
    $stmt->execute([$shopId]);
    $stock = [];
    $invPrices = [];
    foreach ($stmt->fetchAll() as $row) {
        $pid = (int)$row['product_id'];
        $stock[$pid] = (int)$row['quantity'];
        $invPrices[$pid] = (float)$row['selling_price'];
    }

    // 1) Hàng đợi khách đang chờ phục vụ (tối đa 5 phút)
    $stmt = $pdo->prepare(
        "SELECT id, product_id, product_name, quantity, unit_price, total, status, customer_name, order_spec, arrived_ts, expires_ts, day_number
         FROM shop_orders
         WHERE shop_id = ? AND status = 'waiting' AND expires_ts > ?
         ORDER BY id ASC"
    );
    $stmt->execute([$shopId, $now]);
    $waitingOrders = array_map(function ($o) use ($now, $shopBtId, $stock, $invPrices) {
        $arrivedTs = (int)$o['arrived_ts'];
        $expiresTs = (int)$o['expires_ts'];
        $spec      = simNormalizeOrderSpec($shopBtId, (string)$o['product_name'], $o['order_spec'] ?? '', $arrivedTs);
        $pid       = $o['product_id'] === null ? null : (int)$o['product_id'];

        $stage = null;
        $stageRemainingSec = 0;
        $remainingSec = max(0, $expiresTs - $now);
        $priceInfo = null;

        if ($shopBtId === 4) {
            $stage = simFashionStage($spec, $arrivedTs, $now);
            $spec['stage'] = $stage;
            $browseEnd = (int)($spec['browse_end_ts'] ?? $arrivedTs);
            $fitEnd    = (int)($spec['fit_end_ts'] ?? $browseEnd);
            if ($stage === 'browsing') {
                $stageRemainingSec = max(0, $browseEnd - $now);
                $remainingSec = SIM_CUSTOMER_WAIT_SECONDS;
            } elseif ($stage === 'fitting') {
                $stageRemainingSec = max(0, $fitEnd - $now);
                $remainingSec = SIM_CUSTOMER_WAIT_SECONDS;
            } elseif ($stage === 'leaving') {
                $stageRemainingSec = max(0, ($fitEnd + SIM_FASHION_LEAVE_GRACE) - $now);
                $remainingSec = 0;
            } else {
                $remainingSec = max(0, $expiresTs - $now);
            }
            $size = ($spec['size'] ?? 'M') === 'L' ? 'L' : 'M';
            $basePrice = ($pid !== null && isset($invPrices[$pid]) && $invPrices[$pid] > 0)
                ? $invPrices[$pid]
                : ($size === 'L' ? round((float)$o['unit_price'] / SIM_LARGE_SIZE_MULTIPLIER, 2) : (float)$o['unit_price']);
            $finalUnit = round($basePrice * ($size === 'L' ? SIM_LARGE_SIZE_MULTIPLIER : 1.0), 2);
            $priceInfo = [
                'tag_code'       => (string)($spec['tag_code'] ?? simFashionTagCode((string)$o['product_name'], (int)$o['id'])),
                'product_name'   => $o['product_name'],
                'size'           => $size,
                'base_price'     => $basePrice,
                'size_surcharge' => round($finalUnit - $basePrice, 2),
                'unit_price'     => $finalUnit,
                'stock'          => $pid !== null ? ($stock[$pid] ?? 0) : 0,
            ];
        }

        return [
            'id'                  => (int)$o['id'],
            'product_id'          => $pid,
            'product_name'        => $o['product_name'],
            'quantity'            => (int)$o['quantity'],
            'unit_price'          => (float)$o['unit_price'],
            'total'               => (float)$o['total'],
            'status'              => 'waiting',
            'stage'               => $stage,
            'stage_remaining_sec' => $stageRemainingSec,
            'price_info'          => $priceInfo,
            'customer'            => $o['customer_name'],
            'order_spec'          => $spec,
            'arrived_ts'          => $arrivedTs,
            'expires_ts'          => $expiresTs,
            'remaining_sec'       => $remainingSec,
            'max_wait_sec'        => SIM_CUSTOMER_WAIT_SECONDS,
            'day_number'          => (int)$o['day_number'],
        ];
    }, $stmt->fetchAll());

    // 2) Đơn đã phục vụ / đã bỏ về (cho nhật ký & hiệu ứng)
    //    Khi client truyền watch_ids (các đơn đang chờ đã biết), trả thêm các đơn watch_ids đã hoàn tất
    //    dù id <= since_id để không bỏ sót khi người chơi phục vụ khách không theo thứ tự.
    $cols = 'id, product_id, product_name, quantity, unit_price, total, tip_amount, status, customer_name, order_spec, arrived_ts, served_ts, day_number';
    if ($sinceOrderId > 0) {
        $stmt = $pdo->prepare("SELECT $cols FROM shop_orders WHERE shop_id = ? AND status IN ('served', 'missed') AND id > ? ORDER BY id ASC LIMIT " . SIM_FEED_MAX_LIMIT);
        $stmt->execute([$shopId, $sinceOrderId]);
        $orderRows = $stmt->fetchAll();

        $watchIds = simCleanWatchIds($watchIds);
        $olderWatch = array_values(array_filter($watchIds, fn($id) => $id <= $sinceOrderId));
        if ($olderWatch) {
            $ph = implode(',', array_fill(0, count($olderWatch), '?'));
            $wStmt = $pdo->prepare("SELECT $cols FROM shop_orders WHERE shop_id = ? AND status IN ('served', 'missed') AND id IN ($ph) ORDER BY id ASC");
            $wStmt->execute(array_merge([$shopId], $olderWatch));
            $orderRows = array_merge($wStmt->fetchAll(), $orderRows);
            usort($orderRows, fn($a, $b) => (int)$a['id'] <=> (int)$b['id']);
        }
    } else {
        $stmt = $pdo->prepare("SELECT * FROM (SELECT $cols FROM shop_orders WHERE shop_id = ? AND status IN ('served', 'missed') ORDER BY id DESC LIMIT " . SIM_FEED_DEFAULT_LIMIT . ") t ORDER BY id ASC");
        $stmt->execute([$shopId]);
        $orderRows = $stmt->fetchAll();
    }
    $orders = array_map(function ($o) use ($shopBtId) {
        $spec = simNormalizeOrderSpec($shopBtId, (string)$o['product_name'], $o['order_spec'] ?? '', (int)$o['arrived_ts']);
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
            'order_spec'   => $spec,
            'arrived_ts'   => (int)$o['arrived_ts'],
            'served_ts'    => $o['served_ts'] !== null ? (int)$o['served_ts'] : null,
            'day_number'   => (int)$o['day_number'],
        ];
    }, $orderRows);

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
