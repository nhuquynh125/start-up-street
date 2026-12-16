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

echo "\nSummary: $pass passed, $fail failed\n";
exit($fail > 0 ? 1 : 0);
