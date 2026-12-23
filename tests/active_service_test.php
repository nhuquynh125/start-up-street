<?php
// tests/active_service_test.php — kiểm thử luồng phục vụ trực tiếp tại quầy (khách đợi tối đa 5 phút)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit("CLI only\n");

$opts = getopt('', ['base-url:']);
$base = rtrim($opts['base-url'] ?? 'http://127.0.0.1:8099/api', '/');

$cfg = require dirname(__DIR__) . '/config/config.local.php';
$pdo = new PDO(
    sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $cfg['host'], $cfg['port'], $cfg['database']),
    $cfg['username'],
    $cfg['password'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);

final class TestHttp {
    private string $jar;
    public function __construct(private string $base) { $this->jar = tempnam(sys_get_temp_dir(), 'actjar'); }
    public function __destruct() { @unlink($this->jar); }
    public function call(string $method, string $path, ?array $body = null): array {
        $ch = curl_init($this->base . '/' . ltrim($path, '/'));
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_COOKIEJAR      => $this->jar,
            CURLOPT_COOKIEFILE     => $this->jar,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Accept: application/json'],
        ]);
        if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
        $raw = curl_exec($ch);
        if ($raw === false) throw new RuntimeException(curl_error($ch));
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return ['status' => $status, 'json' => json_decode($raw, true), 'raw' => $raw];
    }
}

$tag = 'act_' . substr(bin2hex(random_bytes(4)), 0, 8);
register_shutdown_function(function () use ($pdo, $tag) {
    try { $pdo->prepare("DELETE FROM users WHERE username LIKE ?")->execute([$tag . '\\_%']); } catch (Throwable $e) {}
});

$pass = 0; $fail = 0;
function ok(string $name, bool $cond, string $detail = ''): void {
    global $pass, $fail;
    if ($cond) { $pass++; echo "  PASS  $name\n"; }
    else { $fail++; echo "  FAIL  $name" . ($detail ? " -> $detail" : '') . "\n"; }
}

$A = new TestHttp($base);
$B = new TestHttp($base);

$rA = $A->call('POST', 'auth/register.php', ['username' => $tag . '_a', 'email' => $tag . '_a@example.test', 'password' => 'secret123']);
$rB = $B->call('POST', 'auth/register.php', ['username' => $tag . '_b', 'email' => $tag . '_b@example.test', 'password' => 'secret123']);
ok('register user A & B', $rA['status'] === 201 && $rB['status'] === 201);

$uidA = (int)$rA['json']['data']['user_id'];

// Thuê mặt bằng 7 và mở quán Trà sữa (business_type_id = 1)
$rent = $A->call('POST', 'rent-property.php', ['property_id' => 7]);
ok('rent property 7', $rent['status'] === 200 || $rent['status'] === 201, $rent['raw']);

$shop = $A->call('POST', 'create-shop.php', ['property_id' => 7, 'business_type_id' => 1, 'name' => 'Quán Test 5p']);
ok('create shop', $shop['status'] === 201, $shop['raw']);
$shopId = (int)$shop['json']['data']['shop_id'];

// Nhập 2 sản phẩm vào kho
$prods = $A->call('GET', 'get-shop-products.php?shop_id=' . $shopId);
$pList = $prods['json']['data']['products'];
$p1 = (int)$pList[0]['product_id'];
$p2 = (int)$pList[1]['product_id'];
$restock = $A->call('POST', 'restock-bulk.php', [
    'shop_id' => $shopId,
    'items'   => [
        ['product_id' => $p1, 'quantity' => 10, 'selling_price' => 25000],
        ['product_id' => $p2, 'quantity' => 10, 'selling_price' => 30000],
    ]
]);
ok('restock 2 products', $restock['status'] === 200, $restock['raw']);

$balBeforeOpen = (float)$A->call('GET', 'get-balance.php')['json']['data']['balance'];

// Mở cửa quán -> sinh ngay ít nhất 1 khách ở trạng thái waiting với expires_ts = arrived_ts + 300
$open = $A->call('POST', 'shop-open.php', ['shop_id' => $shopId, 'open' => true]);
ok('open shop -> HTTP 200', $open['status'] === 200, $open['raw']);
$st = $open['json']['data'];
$waiting = $st['waiting_orders'] ?? [];
ok('spawns waiting customer immediately on open', count($waiting) >= 1, 'waiting_count=' . count($waiting));

$first = $waiting[0];
ok('customer wait max is 300s (5 minutes)', ((int)$first['expires_ts'] - (int)$first['arrived_ts']) === 300,
    'diff=' . ((int)$first['expires_ts'] - (int)$first['arrived_ts']));
ok('balance unchanged while customer is waiting', abs((float)$st['balance'] - $balBeforeOpen) < 0.01);
ok('stock unchanged while customer is waiting', (int)$st['stock'][$p1] === 10 && (int)$st['stock'][$p2] === 10);

// User B cố phục vụ đơn của User A -> 403
$atk = $B->call('POST', 'serve-order.php', ['shop_id' => $shopId, 'order_id' => $first['id'], 'action' => 'serve']);
ok('unowned shop serve-order rejected with 403', $atk['status'] === 403, 'HTTP ' . $atk['status']);

// Phục vụ sai món -> 422
$wrongPid = ((int)$first['product_id'] === $p1) ? $p2 : $p1;
$wrong = $A->call('POST', 'serve-order.php', [
    'shop_id' => $shopId, 'order_id' => $first['id'], 'action' => 'serve',
    'prep' => ['product_id' => $wrongPid, 'size' => 'M']
]);
ok('serving wrong product rejected with 422', $wrong['status'] === 422, 'HTTP ' . $wrong['status']);

// Phục vụ đúng món + đúng spec -> 200, trừ kho, cộng tiền + tip
$spec = $first['order_spec'];
$good = $A->call('POST', 'serve-order.php', [
    'shop_id' => $shopId, 'order_id' => $first['id'], 'action' => 'serve',
    'prep' => [
        'product_id' => (int)$first['product_id'],
        'size'       => $spec['size'],
        'topping'    => $spec['topping'],
        'level1'     => $spec['level1'],
        'level2'     => $spec['level2'],
    ]
]);
ok('perfect serve succeeds -> HTTP 200', $good['status'] === 200, $good['raw']);
$fb = $good['json']['data']['feedback'];
$newState = $good['json']['data']['state'];
ok('earned tip for accurate fast serve', (float)$fb['tip'] > 0 && $fb['grade'] === 'perfect', json_encode($fb));
ok('stock deducted by 1', (int)$newState['stock'][(int)$first['product_id']] === 9);
ok('balance credited by total', abs((float)$newState['balance'] - ($balBeforeOpen + (float)$fb['total'])) < 0.01);
ok('today served count = 1, missed = 0', (int)$newState['today']['served'] === 1 && (int)$newState['today']['missed'] === 0);

// Kiểm tra khách hết hạn 5 phút: chèn 1 đơn giả đã quá hạn expires_ts = time() - 5
$pastArr = time() - 305;
$pastExp = $pastArr + 300;
$pdo->prepare("INSERT INTO shop_orders (shop_id, product_id, product_name, quantity, unit_price, total, cost, day_number, status, customer_name, arrived_ts, expires_ts) VALUES (?, ?, 'Trà sữa trân châu', 1, 25000, 25000, 12000, 1, 'waiting', 'Khách Test Hết Hạn', ?, ?)")
    ->execute([$shopId, $p1, $pastArr, $pastExp]);
$expiredId = (int)$pdo->lastInsertId();

$tryExp = $A->call('POST', 'serve-order.php', [
    'shop_id' => $shopId, 'order_id' => $expiredId, 'action' => 'serve',
    'prep' => ['product_id' => $p1, 'size' => 'M']
]);
ok('expired waiting customer (>5m) rejected with 409', $tryExp['status'] === 409, $tryExp['raw']);
$rowAfter = $pdo->query("SELECT status FROM shop_orders WHERE id = $expiredId")->fetchColumn();
ok('expired order transitioned to missed', $rowAfter === 'missed', 'status=' . $rowAfter);

// ── Kiểm tra Quán ăn nhỏ (bt=2): món nước KHÔNG có độ cay & KHÔNG thêm topping đồ ăn ──
$rent2 = $A->call('POST', 'rent-property.php', ['property_id' => 8]);
ok('rent property 8 for food shop', $rent2['status'] === 200 || $rent2['status'] === 201, $rent2['raw']);
$shop2 = $A->call('POST', 'create-shop.php', ['property_id' => 8, 'business_type_id' => 2, 'name' => 'Quán Ăn Test']);
ok('create food shop (bt=2)', $shop2['status'] === 201, $shop2['raw']);
$shop2Id = (int)$shop2['json']['data']['shop_id'];

$prods2 = $A->call('GET', 'get-shop-products.php?shop_id=' . $shop2Id)['json']['data']['products'];
$drinkProd = null;
foreach ($prods2 as $p) {
    if ($p['product_name'] === 'Nước ngọt') { $drinkProd = $p; break; }
}
ok('food shop has Nước ngọt product', $drinkProd !== null);
if ($drinkProd) {
    $dpId = (int)$drinkProd['product_id'];
    $A->call('POST', 'restock-bulk.php', [
        'shop_id' => $shop2Id,
        'items'   => [['product_id' => $dpId, 'quantity' => 5, 'selling_price' => 12000]],
    ]);
    // Chèn đơn nước giả cũ bị lưu sai (có độ cay + topping trứng ốp la)
    $now = time();
    $legacySpec = json_encode(['business_type_id' => 2, 'size' => 'M', 'topping' => 'Trứng ốp la', 'level1' => 'Cay nhiều', 'level2' => 'Ăn tại quán'], JSON_UNESCAPED_UNICODE);
    $pdo->prepare("INSERT INTO shop_orders (shop_id, product_id, product_name, quantity, unit_price, total, cost, day_number, status, customer_name, order_spec, arrived_ts, expires_ts) VALUES (?, ?, 'Nước ngọt', 1, 12000, 12000, 5000, 1, 'waiting', 'Khách Nước', ?, ?, ?)")
        ->execute([$shop2Id, $dpId, $legacySpec, $now, $now + 300]);
    $drinkOrdId = (int)$pdo->lastInsertId();

    // Tick snapshot phải tự động làm sạch topping & độ cay
    $tick2 = $A->call('POST', 'shop-tick.php', ['shop_id' => $shop2Id]);
    $w2 = $tick2['json']['data']['waiting_orders'] ?? [];
    $foundDrinkOrd = null;
    foreach ($w2 as $wo) {
        if ((int)$wo['id'] === $drinkOrdId) { $foundDrinkOrd = $wo; break; }
    }
    ok('snapshot strips legacy topping & spicy from drink order',
        $foundDrinkOrd !== null && $foundDrinkOrd['order_spec']['topping'] === '' && $foundDrinkOrd['order_spec']['level1'] === 'Đá vừa',
        json_encode($foundDrinkOrd, JSON_UNESCAPED_UNICODE));

    // Cố gửi topping đồ ăn cho món nước -> 422
    $badTop = $A->call('POST', 'serve-order.php', [
        'shop_id' => $shop2Id, 'order_id' => $drinkOrdId, 'action' => 'serve',
        'prep' => ['product_id' => $dpId, 'size' => 'M', 'topping' => 'Trứng ốp la', 'level1' => 'Đá vừa', 'level2' => 'Ăn tại quán']
    ]);
    ok('drink with food topping rejected with 422', $badTop['status'] === 422, 'HTTP ' . $badTop['status'] . ' ' . $badTop['raw']);

    // Cố gửi độ cay cho món nước -> 422
    $badSpicy = $A->call('POST', 'serve-order.php', [
        'shop_id' => $shop2Id, 'order_id' => $drinkOrdId, 'action' => 'serve',
        'prep' => ['product_id' => $dpId, 'size' => 'M', 'topping' => '', 'level1' => 'Cay vừa', 'level2' => 'Ăn tại quán']
    ]);
    ok('drink with spicy level rejected with 422', $badSpicy['status'] === 422, 'HTTP ' . $badSpicy['status'] . ' ' . $badSpicy['raw']);

    // Phục vụ món nước chuẩn (không topping, không cay) -> 200 perfect + tip
    $okDrink = $A->call('POST', 'serve-order.php', [
        'shop_id' => $shop2Id, 'order_id' => $drinkOrdId, 'action' => 'serve',
        'prep' => ['product_id' => $dpId, 'size' => 'M', 'topping' => '', 'level1' => 'Đá vừa', 'level2' => 'Ăn tại quán']
    ]);
    ok('clean drink order served perfectly -> HTTP 200',
        $okDrink['status'] === 200 && ($okDrink['json']['data']['feedback']['grade'] ?? '') === 'perfect',
        $okDrink['raw']);
}

// ── Kiểm tra Shop quần áo (bt=4): lựa đồ -> phòng thử đồ -> ưng ra quầy check giá / không ưng ra về ──
$rent3 = $A->call('POST', 'rent-property.php', ['property_id' => 9]);
ok('rent property 9 for fashion shop', $rent3['status'] === 200 || $rent3['status'] === 201, $rent3['raw']);
$shop3 = $A->call('POST', 'create-shop.php', ['property_id' => 9, 'business_type_id' => 4, 'name' => 'Shop Quần Áo Test']);
ok('create fashion shop (bt=4)', $shop3['status'] === 201, $shop3['raw']);
$shop3Id = (int)$shop3['json']['data']['shop_id'];

$prods3 = $A->call('GET', 'get-shop-products.php?shop_id=' . $shop3Id)['json']['data']['products'];
$shirtProd = $prods3[0] ?? null;
ok('fashion shop has clothing product', $shirtProd !== null);
if ($shirtProd) {
    $spId = (int)$shirtProd['product_id'];
    $A->call('POST', 'restock-bulk.php', [
        'shop_id' => $shop3Id,
        'items'   => [['product_id' => $spId, 'quantity' => 5, 'selling_price' => 150000]],
    ]);

    // Mở cửa -> khách đầu tiên bắt đầu ở giai đoạn browsing (đang lựa đồ)
    $open3 = $A->call('POST', 'shop-open.php', ['shop_id' => $shop3Id, 'open' => true]);
    $w3 = $open3['json']['data']['waiting_orders'] ?? [];
    $fOrd = $w3[0] ?? null;
    ok('fashion shop spawns browsing customer on open',
        $fOrd !== null && ($fOrd['stage'] ?? '') === 'browsing' && is_array($fOrd['price_info'] ?? null),
        json_encode($fOrd, JSON_UNESCAPED_UNICODE));

    if ($fOrd) {
        $fId = (int)$fOrd['id'];
        // Đang lựa đồ mà tính tiền -> 409
        $tryBrowse = $A->call('POST', 'serve-order.php', [
            'shop_id' => $shop3Id, 'order_id' => $fId, 'action' => 'serve',
            'prep' => ['product_id' => $spId, 'size' => $fOrd['order_spec']['size'], 'checked_price' => true]
        ]);
        ok('cannot checkout while customer is browsing (409)', $tryBrowse['status'] === 409, 'HTTP ' . $tryBrowse['status']);

        // Chuyển khách sang phòng thử đồ -> chưa tính tiền được (409)
        $now = time();
        $fitSpec = $fOrd['order_spec'];
        $fitSpec['browse_end_ts'] = $now - 2;
        $fitSpec['fit_end_ts'] = $now + 10;
        $fitSpec['likes_item'] = true;
        $pdo->prepare("UPDATE shop_orders SET order_spec = ? WHERE id = ?")
            ->execute([json_encode($fitSpec, JSON_UNESCAPED_UNICODE), $fId]);
        $tryFit = $A->call('POST', 'serve-order.php', [
            'shop_id' => $shop3Id, 'order_id' => $fId, 'action' => 'serve',
            'prep' => ['product_id' => $spId, 'size' => $fitSpec['size'], 'checked_price' => true]
        ]);
        ok('cannot checkout while customer is fitting (409)', $tryFit['status'] === 409, 'HTTP ' . $tryFit['status']);

        // Khách ưng & mang ra quầy (checkout), thử thanh toán khi CHƯA check giá -> 422
        $fitSpec['fit_end_ts'] = $now - 1;
        $pdo->prepare("UPDATE shop_orders SET order_spec = ?, expires_ts = ? WHERE id = ?")
            ->execute([json_encode($fitSpec, JSON_UNESCAPED_UNICODE), $now + 300, $fId]);
        $noCheck = $A->call('POST', 'serve-order.php', [
            'shop_id' => $shop3Id, 'order_id' => $fId, 'action' => 'serve',
            'prep' => ['product_id' => $spId, 'size' => $fitSpec['size'], 'checked_price' => false]
        ]);
        ok('fashion checkout without price check rejected (422)', $noCheck['status'] === 422, 'HTTP ' . $noCheck['status']);

        // Đã check giá & tính tiền -> 200 thành công + trừ kho
        $okBuy = $A->call('POST', 'serve-order.php', [
            'shop_id' => $shop3Id, 'order_id' => $fId, 'action' => 'serve',
            'prep' => [
                'product_id'    => $spId,
                'size'          => $fitSpec['size'],
                'topping'       => $fitSpec['topping'],
                'level1'        => $fitSpec['level1'],
                'level2'        => $fitSpec['level2'],
                'checked_price' => true,
            ]
        ]);
        ok('fashion checkout with price check succeeds (200)', $okBuy['status'] === 200, $okBuy['raw']);
        ok('fashion stock deducted by 1', (int)($okBuy['json']['data']['state']['stock'][$spId] ?? -1) === 4);
    }

    // Khách không ưng sau khi thử đồ -> tự ra về, KHÔNG tăng missed, KHÔNG trừ uy tín
    $now = time();
    $repBefore = (float)$pdo->query("SELECT reputation FROM shop_runtime WHERE shop_id = $shop3Id")->fetchColumn();
    $disSpec = json_encode([
        'business_type_id' => 4, 'mode' => 'fashion', 'size' => 'M',
        'topping' => 'Túi thường', 'level1' => 'Gấp gọn', 'level2' => 'Mặc ngay',
        'browse_end_ts' => $now - 20, 'fit_end_ts' => $now - 10,
        'likes_item' => false, 'dislike_reason' => 'Hơi rộng một chút, cảm ơn shop nha!',
        'tag_code' => 'AO-1234', 'avatar_seed' => 54321
    ], JSON_UNESCAPED_UNICODE);
    $pdo->prepare("INSERT INTO shop_orders (shop_id, product_id, product_name, quantity, unit_price, total, cost, day_number, status, customer_name, order_spec, arrived_ts, expires_ts) VALUES (?, ?, ?, 1, 150000, 150000, 60000, 1, 'waiting', 'Khách Không Ưng', ?, ?, ?)")
        ->execute([$shop3Id, $spId, $shirtProd['product_name'], $disSpec, $now - 25, $now + 50]);
    $disId = (int)$pdo->lastInsertId();

    $tickDis = $A->call('POST', 'shop-tick.php', ['shop_id' => $shop3Id]);
    $stillThere = (int)$pdo->query("SELECT COUNT(*) FROM shop_orders WHERE id = $disId")->fetchColumn();
    $repAfter = (float)$pdo->query("SELECT reputation FROM shop_runtime WHERE shop_id = $shop3Id")->fetchColumn();
    ok('disliked fashion customer leaves cleanly without penalty',
        $stillThere === 0 && abs($repAfter - $repBefore) < 0.01 && (int)$tickDis['json']['data']['today']['missed'] === 0,
        "stillThere=$stillThere repBefore=$repBefore repAfter=$repAfter missed=" . $tickDis['json']['data']['today']['missed']);
}

echo "\nSummary: $pass passed, $fail failed\n";
exit($fail > 0 ? 1 : 0);
