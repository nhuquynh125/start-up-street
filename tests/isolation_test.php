<?php
// ============================================================================
// tests/isolation_test.php — kiểm tra "mỗi người chơi có thế giới riêng"
//
//   php -S 127.0.0.1:8000 -t public        (terminal 1)
//   php tests/isolation_test.php           (terminal 2)
//   Tùy chọn: --base-url=http://127.0.0.1:8000/api   --force (cho phép host không phải localhost)   -v
//
// Test tự đăng ký 2 tài khoản tạm (username ngẫu nhiên, tiền tố "iso_") qua API thật, kiểm tra bằng cả HTTP lẫn SQL,
// rồi XÓA tài khoản tạm (ON DELETE CASCADE dọn sạch phần còn lại). Không đụng dữ liệu của người chơi thật.
// Cần: PHP curl + pdo_mysql, đã chạy migration tới 10 (php tools/run_migration.php).
// ============================================================================

if (PHP_SAPI !== 'cli') { exit("CLI only\n"); }

$opts   = getopt('v', ['base-url:', 'force']);
$base   = rtrim($opts['base-url'] ?? 'http://127.0.0.1:8000/api', '/');
$host   = strtolower((string)parse_url($base, PHP_URL_HOST));
$verbose = isset($opts['v']);
if (!in_array($host, ['127.0.0.1', 'localhost', '::1', '[::1]'], true) && !isset($opts['force'])) {
    fwrite(STDERR, "Refusing to run against \"$host\" (this suite writes to the database). Use --force.\n");
    exit(2);
}
if (!extension_loaded('curl')) { fwrite(STDERR, "PHP curl extension is required.\n"); exit(2); }

// ── DB (để kiểm tra trực tiếp trạng thái, không chỉ tin vào API) ──
$cfgPath = dirname(__DIR__) . '/config/config.local.php';
if (!is_file($cfgPath)) { fwrite(STDERR, "Missing config/config.local.php\n"); exit(2); }
$cfg = require $cfgPath;
$pdoOpts = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
if (!empty($cfg['ssl_ca']) && is_file($cfg['ssl_ca'])) {
    $pdoOpts[PHP_VERSION_ID >= 80400 ? \Pdo\Mysql::ATTR_SSL_CA : PDO::MYSQL_ATTR_SSL_CA] = $cfg['ssl_ca'];
}
$pdo = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $cfg['host'], $cfg['port'], $cfg['database']), $cfg['username'], $cfg['password'], $pdoOpts);

function q(PDO $pdo, string $sql, array $p = []): array { $s = $pdo->prepare($sql); $s->execute($p); return $s->fetchAll(); }
function val(PDO $pdo, string $sql, array $p = []) { $s = $pdo->prepare($sql); $s->execute($p); $v = $s->fetchColumn(); return $v === false ? null : $v; }

// ── HTTP client với cookie jar riêng cho từng người chơi ──
final class Client
{
    private string $jar;
    public function __construct(private string $base) { $this->jar = tempnam(sys_get_temp_dir(), 'isojar'); }
    public function call(string $method, string $path, ?array $body = null): array
    {
        $ch = curl_init($this->base . '/' . ltrim($path, '/'));
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_TIMEOUT => 20,
            CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
        ]);
        if ($body !== null) { curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body)); }
        $raw = curl_exec($ch);
        if ($raw === false) { throw new RuntimeException('HTTP error: ' . curl_error($ch)); }
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return ['status' => $status, 'json' => json_decode($raw, true), 'raw' => $raw];
    }
    public function __destruct() { @unlink($this->jar); }
}

// ── Mini test harness ──
$pass = 0; $fail = 0; $failures = [];
function section(string $t): void { echo "\n\033[1m$t\033[0m\n"; }
function check(string $name, bool $ok, string $detail = ''): bool
{
    global $pass, $fail, $failures;
    if ($ok) { $pass++; echo "  \033[32mPASS\033[0m  $name\n"; }
    else { $fail++; $failures[] = $name; echo "  \033[31mFAIL\033[0m  $name" . ($detail !== '' ? "\n        → $detail" : '') . "\n"; }
    return $ok;
}
function snip(array $r): string { return 'HTTP ' . $r['status'] . ' ' . substr((string)$r['raw'], 0, 200); }
function fnum($v): float { return round((float)$v, 2); }

const PLOT       = 7;      // A7 (14.600.000) — rentable, cùng lô cho cả 2 người chơi
const PLOT_OTHER = 13;     // B1 — A và B sẽ KHÔNG thuê lô này
const PLOT_NPC   = 9900003; // lô NPC tổng hợp để kiểm thử chặn thuê

$tag = 'iso_' . substr(bin2hex(random_bytes(4)), 0, 8);
$userA = $tag . '_a'; $userB = $tag . '_b';
$sharedName = 'Người Chơi Trùng Tên';
$ids = [];
register_shutdown_function(function () use ($pdo, $tag) {
    try {
        $pdo->prepare("DELETE FROM users WHERE username LIKE ?")->execute([$tag . '\\_%']);
        $pdo->prepare("DELETE FROM properties WHERE id = ?")->execute([PLOT_NPC]);
    } catch (Throwable $e) { fwrite(STDERR, "cleanup failed: " . $e->getMessage() . "\n"); }
});

echo "\033[1mPer-player isolated world tests\033[0m  base=$base  users=$userA / $userB\n";

try {
    // Điều kiện tiên quyết: migration 10 đã chạy
    foreach (['player_maps', 'player_plots', 'map_templates'] as $t) {
        if (val($pdo, 'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [$t]) < 1) {
            fwrite(STDERR, "Table `$t` missing — run: php tools/run_migration.php\n"); exit(2);
        }
    }

    // ═════════ 1. Danh tính: username UNIQUE, display_name KHÔNG unique ═════════
    section('1. Identity: username UNIQUE, display_name NOT unique');
    $A = new Client($base); $B = new Client($base);
    $rA = $A->call('POST', 'auth/register.php', ['username' => $userA, 'email' => "$userA@example.test", 'password' => 'secret123', 'display_name' => $sharedName]);
    $rB = $B->call('POST', 'auth/register.php', ['username' => $userB, 'email' => "$userB@example.test", 'password' => 'secret123', 'display_name' => $sharedName]);
    check('player A registers (HTTP 201)', $rA['status'] === 201, snip($rA));
    check('player B registers with the SAME display_name (HTTP 201)', $rB['status'] === 201, snip($rB));
    $idA = (int)($rA['json']['data']['user_id'] ?? 0); $idB = (int)($rB['json']['data']['user_id'] ?? 0);
    if (!$idA || !$idB) { throw new RuntimeException('could not register test players, cannot continue'); }
    check('two different accounts (different user ids and usernames)', $idA !== $idB && $userA !== $userB);
    $dn = q($pdo, 'SELECT user_id, display_name FROM player_profiles WHERE user_id IN (?, ?) ORDER BY user_id', [$idA, $idB]);
    check('both profiles store the identical display_name', count($dn) === 2 && $dn[0]['display_name'] === $sharedName && $dn[1]['display_name'] === $sharedName, json_encode($dn));
    $meB = $B->call('GET', 'auth/me.php');
    check('me.php of B reports the shared display_name and B\'s own username', ($meB['json']['data']['profile']['display_name'] ?? null) === $sharedName && ($meB['json']['data']['username'] ?? null) === $userB, snip($meB));

    $dupExact = (new Client($base))->call('POST', 'auth/register.php', ['username' => $userA, 'email' => "other_$userA@example.test", 'password' => 'secret123']);
    check('registering an existing username is rejected (HTTP 409)', $dupExact['status'] === 409, snip($dupExact));
    $dupCase = (new Client($base))->call('POST', 'auth/register.php', ['username' => strtoupper($userA), 'email' => "case_$userA@example.test", 'password' => 'secret123']);
    check('username uniqueness is case-insensitive (HTTP 409)', $dupCase['status'] === 409, snip($dupCase));
    check('still exactly one user row per username', (int)val($pdo, 'SELECT COUNT(*) FROM users WHERE username = ?', [$userA]) === 1);

    $uniqUsername = (int)val($pdo, "SELECT COUNT(*) FROM (SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' GROUP BY INDEX_NAME HAVING SUM(NON_UNIQUE) = 0 AND COUNT(*) = 1 AND MAX(COLUMN_NAME) = 'username') t");
    check('schema: UNIQUE index on users.username', $uniqUsername >= 1);
    $uniqDisplay = (int)val($pdo, "SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'player_profiles' AND COLUMN_NAME = 'display_name' AND NON_UNIQUE = 0");
    check('schema: NO unique index on player_profiles.display_name', $uniqDisplay === 0);

    // ═════════ 2. Fresh start ═════════
    section('2. Fresh start: every new player gets an empty private map');
    foreach ([['A', $idA, $A], ['B', $idB, $B]] as [$n, $id, $c]) {
        check("player $n has a player_maps row", (int)val($pdo, 'SELECT COUNT(*) FROM player_maps WHERE user_id = ?', [$id]) === 1);
        check("player $n has 0 rented plots", (int)val($pdo, 'SELECT COUNT(*) FROM player_plots WHERE user_id = ?', [$id]) === 0);
        $occ = $c->call('GET', 'get-occupied-properties.php');
        $props = $occ['json']['data']['properties'] ?? [];
        check("player $n's map starts 100% empty (all 48 plots available)", $occ['status'] === 200 && count($props) === 0, snip($occ));
    }
    $anon = (new Client($base))->call('GET', 'get-occupied-properties.php');
    check('map endpoint requires login (HTTP 401)', $anon['status'] === 401, snip($anon));

    // ═════════ 3. Thuê cùng một lô ═════════
    section('3. Player A rents plot #' . PLOT . ' — only A\'s state changes');
    $balA0 = fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idA]));
    $balB0 = fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idB]));
    $price = fnum(val($pdo, 'SELECT price FROM properties WHERE id = ?', [PLOT]));
    $rent = $A->call('POST', 'rent-property.php', ['property_id' => PLOT]);
    check('A rents the plot (HTTP 201)', $rent['status'] === 201, snip($rent));
    check('A\'s balance dropped by exactly the plot price', fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idA])) === round($balA0 - $price, 2));
    check('exactly one player_plots row for A on that plot', (int)val($pdo, 'SELECT COUNT(*) FROM player_plots WHERE user_id = ? AND property_id = ?', [$idA, PLOT]) === 1);
    check('NO player_plots row for B on that plot', (int)val($pdo, 'SELECT COUNT(*) FROM player_plots WHERE user_id = ? AND property_id = ?', [$idB, PLOT]) === 0);
    check('B\'s balance is untouched', fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idB])) === $balB0);
    $occA = $A->call('GET', 'get-occupied-properties.php')['json']['data']['properties'] ?? [];
    $occB = $B->call('GET', 'get-occupied-properties.php')['json']['data']['properties'] ?? [];
    $inA = array_values(array_filter($occA, fn($p) => (int)$p['property_id'] === PLOT));
    $inB = array_values(array_filter($occB, fn($p) => (int)$p['property_id'] === PLOT));
    check('A\'s map shows the plot as rented by A (is_mine = true)', count($inA) === 1 && $inA[0]['is_mine'] === true, json_encode($inA));
    check('B\'s map shows the SAME plot as completely empty/unrented', count($inB) === 0, json_encode($inB));

    // ═════════ 4. B thuê cùng lô ═════════
    section('4. Player B can rent the very same plot independently');
    $planA = q($pdo, 'SELECT id, price_paid, created_at FROM player_plots WHERE user_id = ? ORDER BY id', [$idA]);
    $rentB = $B->call('POST', 'rent-property.php', ['property_id' => PLOT]);
    check('B rents plot #' . PLOT . ' too (HTTP 201, NOT 409 "already rented")', $rentB['status'] === 201, snip($rentB));
    check('B\'s balance dropped by the plot price', fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idB])) === round($balB0 - $price, 2));
    check('A\'s plot rows are byte-for-byte unchanged by B\'s action', q($pdo, 'SELECT id, price_paid, created_at FROM player_plots WHERE user_id = ? ORDER BY id', [$idA]) === $planA);
    check('A\'s balance unchanged by B\'s action', fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idA])) === round($balA0 - $price, 2));
    check('plot #' . PLOT . ' now has two independent rows (one per player)', (int)val($pdo, 'SELECT COUNT(DISTINCT user_id) FROM player_plots WHERE property_id = ? AND user_id IN (?, ?)', [PLOT, $idA, $idB]) === 2);
    $again = $A->call('POST', 'rent-property.php', ['property_id' => PLOT]);
    check('A renting the same plot again is idempotent (already_rented, no second charge)', $again['status'] === 200 && ($again['json']['data']['already_rented'] ?? false) === true && fnum(val($pdo, 'SELECT balance FROM users WHERE id = ?', [$idA])) === round($balA0 - $price, 2), snip($again));
    q($pdo, "INSERT IGNORE INTO properties (id, code, traffic, area, price, kind) VALUES (?, 'T_NPC', 50, 40, 1000000, 'npc')", [PLOT_NPC]);
    $npc = $A->call('POST', 'rent-property.php', ['property_id' => PLOT_NPC]);
    check('fixed NPC plots stay unrentable for everyone (HTTP 409)', $npc['status'] === 409, snip($npc));

    // ═════════ 5. Cửa hàng độc lập ═════════
    section('5. Shops are private too (same plot, two independent shops)');
    $bt = (int)val($pdo, 'SELECT id FROM business_types ORDER BY required_capital ASC, id ASC LIMIT 1');
    $sA = $A->call('POST', 'create-shop.php', ['property_id' => PLOT, 'business_type_id' => $bt, 'name' => 'Quán của A']);
    $sB = $B->call('POST', 'create-shop.php', ['property_id' => PLOT, 'business_type_id' => $bt, 'name' => 'Quán của B']);
    check('A opens a shop on the plot (HTTP 201)', $sA['status'] === 201, snip($sA));
    check('B opens a shop on the SAME plot (HTTP 201, not 409)', $sB['status'] === 201, snip($sB));
    $shopA = (int)($sA['json']['data']['shop_id'] ?? 0); $shopB = (int)($sB['json']['data']['shop_id'] ?? 0);
    check('two distinct shops with distinct owners', $shopA && $shopB && $shopA !== $shopB && (int)val($pdo, 'SELECT owner_user_id FROM shops WHERE id = ?', [$shopA]) === $idA && (int)val($pdo, 'SELECT owner_user_id FROM shops WHERE id = ?', [$shopB]) === $idB);
    $dupShop = $A->call('POST', 'create-shop.php', ['property_id' => PLOT, 'business_type_id' => $bt, 'name' => 'Trùng']);
    check('A cannot open a second shop on their own plot (HTTP 409)', $dupShop['status'] === 409, snip($dupShop));
    $listB = $B->call('GET', 'get-shops.php')['json']['data']['shops'] ?? [];
    check('B\'s shop list contains only B\'s shop', count($listB) === 1 && (int)$listB[0]['shop_id'] === $shopB, json_encode($listB));
    $peek = $B->call('GET', 'get-shops.php?shop_id=' . $shopA);
    check('B cannot read A\'s shop (HTTP 403/404)', in_array($peek['status'], [403, 404], true), snip($peek));
    $noPlot = $B->call('POST', 'create-shop.php', ['property_id' => PLOT_OTHER, 'business_type_id' => $bt, 'name' => 'Chưa thuê']);
    check('cannot open a shop on a plot you have not rented (HTTP 403)', $noPlot['status'] === 403, snip($noPlot));

    // ═════════ 6. Ràng buộc DB ═════════
    section('6. Database constraints (defence in depth, bypassing the API)');
    $threw = function (callable $f): ?string { try { $f(); return null; } catch (PDOException $e) { return (string)$e->getCode(); } };
    check('DB rejects a duplicate (user_id, property_id) in player_plots', $threw(fn() => q($pdo, 'INSERT INTO player_plots (user_id, property_id, price_paid) VALUES (?, ?, 0)', [$idA, PLOT])) === '23000');
    check('DB rejects a shop on a plot its owner does not rent (composite FK)', $threw(fn() => q($pdo, 'INSERT INTO shops (owner_user_id, property_id, business_type_id, name) VALUES (?, ?, ?, ?)', [$idB, PLOT_OTHER, $bt, 'x'])) === '23000');
    check('DB rejects two shops by one owner on one plot', $threw(fn() => q($pdo, 'INSERT INTO shops (owner_user_id, property_id, business_type_id, name) VALUES (?, ?, ?, ?)', [$idA, PLOT, $bt, 'x'])) === '23000');
    check('DB rejects a player_maps duplicate', $threw(fn() => q($pdo, 'INSERT INTO player_maps (user_id, map_template_id) VALUES (?, 1)', [$idA])) === '23000');

    // ═════════ 7. Đóng cửa hàng chỉ ảnh hưởng người đóng ═════════
    section('7. A closes their shop — B\'s world is untouched');
    $close = $A->call('POST', 'close-shop.php', ['shop_id' => $shopA, 'confirm_name' => 'Quán của A']);
    check('A closes the shop (HTTP 200)', $close['status'] === 200, snip($close));
    check('A\'s plot is released', (int)val($pdo, 'SELECT COUNT(*) FROM player_plots WHERE user_id = ? AND property_id = ?', [$idA, PLOT]) === 0);
    check('B still rents the plot and still owns their shop', (int)val($pdo, 'SELECT COUNT(*) FROM player_plots WHERE user_id = ? AND property_id = ?', [$idB, PLOT]) === 1 && (int)val($pdo, 'SELECT COUNT(*) FROM shops WHERE id = ? AND owner_user_id = ?', [$shopB, $idB]) === 1);
    $occB2 = $B->call('GET', 'get-occupied-properties.php')['json']['data']['properties'] ?? [];
    check('B\'s map still shows the plot as theirs', count(array_filter($occB2, fn($p) => (int)$p['property_id'] === PLOT && $p['is_mine'] === true)) === 1);

    // ═════════ 8. Xóa tài khoản dọn sạch (CASCADE) ═════════
    section('8. ON DELETE CASCADE: deleting a player removes only that player\'s world');
    q($pdo, 'DELETE FROM users WHERE id = ?', [$idB]);
    $left = [];
    foreach (['player_maps' => 'user_id', 'player_plots' => 'user_id', 'shops' => 'owner_user_id', 'player_profiles' => 'user_id', 'transactions' => 'user_id'] as $t => $col) {
        $left[$t] = (int)val($pdo, "SELECT COUNT(*) FROM `$t` WHERE `$col` = ?", [$idB]);
    }
    check('no rows left for deleted player B in any save table', array_sum($left) === 0, json_encode($left));
    check('no orphan shop children for B\'s shop', (int)val($pdo, 'SELECT COUNT(*) FROM shop_runtime WHERE shop_id = ?', [$shopB]) + (int)val($pdo, 'SELECT COUNT(*) FROM inventory WHERE shop_id = ?', [$shopB]) === 0);
    check('player A (and their map) is unaffected by B\'s deletion', (int)val($pdo, 'SELECT COUNT(*) FROM player_maps WHERE user_id = ?', [$idA]) === 1 && (int)val($pdo, 'SELECT COUNT(*) FROM users WHERE id = ?', [$idA]) === 1);
} catch (Throwable $e) {
    check('suite ran to completion without an unexpected exception', false, get_class($e) . ': ' . $e->getMessage());
}

echo "\n" . str_repeat('-', 64) . "\n";
echo "\033[32m$pass passed\033[0m, " . ($fail ? "\033[1;31m$fail failed\033[0m" : '0 failed') . "\n";
foreach ($failures as $f) { echo "  - $f\n"; }
exit($fail > 0 ? 1 : 0);
