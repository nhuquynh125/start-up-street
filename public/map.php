<?php
// Auth guard: dùng CÙNG cấu hình session với login/register (lib/auth_session.php)
// và CÙNG cách kiểm tra user_id với getCurrentUserId() (lib/shop_helpers.php): phải là số nguyên dương.
// Không require shop_helpers.php ở đây vì nó kéo theo db.php (kết nối MySQL + header JSON) — trang HTML không cần.
require_once dirname(__DIR__) . '/lib/auth_session.php';

// Trang đã đăng nhập: không cho trình duyệt giữ bản cache (tránh bấm Back vẫn thấy bản đồ sau khi đăng xuất)
header('Cache-Control: no-store');

$currentUserId = null;
// Không có cookie phiên thì khỏi mở session (không tạo session rỗng cho khách vãng lai)
if (isset($_COOKIE[session_name()])) {
    // read_and_close: chỉ đọc rồi nhả khóa file session ngay, để các API gọi song song từ trang này không bị xếp hàng
    if (session_start(authSessionOptions() + ['read_and_close' => true])) {
        $rawUserId = $_SESSION['user_id'] ?? null;
        // Chỉ nhận int/string số (bool, mảng... bị loại) và phải >= 1
        if (is_int($rawUserId) || is_string($rawUserId)) {
            $validUserId = filter_var($rawUserId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if ($validUserId !== false) {
                $currentUserId = $validUserId;
            }
        }
    }
}
if ($currentUserId === null) {
    header('Location: login.html');
    exit;
}
?>
<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Startup Street — Bản đồ phố</title>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/shop-customizer.css">
<style>
:root{--free:#5eb85c;--owned:#eb7c2f;--mine:#f59238;--sel:#2b6cb0;
 --wood-d:#4a2a16;--wood:#8a5a3b;--wood-l:#b9835a;--paper:#f7e8c8;--paper-d:#e6cb98;--cream:#fff6dd;--sky:#bfe3f5;--leaf:#4f8f3a;
 --ok:#6fb23f;--ok-d:#4c8a26;--no:#d95b4f;--no-d:#a63a31;--ink:#4a2a16;--font:"Baloo 2","Nunito","Segoe UI",system-ui,sans-serif}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%;margin:0;overflow:hidden;font-family:var(--font);color:var(--ink);background:#cfe0c3}
button,select,input{font-family:inherit}button{cursor:pointer}
:focus-visible{outline:3px solid #ffb703;outline-offset:2px}

/* HUD + bản đồ */
.hud{position:fixed;inset:0 0 auto 0;height:52px;display:flex;justify-content:space-between;align-items:center;padding:0 14px;gap:10px;z-index:5;background:var(--paper);border-bottom:4px solid var(--wood);font-weight:800}
.keys{font-weight:500;font-size:14px;opacity:.8}
.coin{display:inline-block;width:16px;height:16px;border-radius:50%;background:#7a4fb5;border:3px solid #4b2d78;margin-right:6px;vertical-align:-2px}
#view{position:fixed;inset:52px 0 0 0;overflow:hidden;cursor:grab;touch-action:none}
#view.dragging{cursor:grabbing}
#world{position:absolute;left:0;top:0;width:3840px;height:2160px;transform-origin:0 0;will-change:transform}
.map-legend{position:fixed;left:16px;bottom:74px;z-index:5;display:flex;align-items:center;gap:10px;padding:5px 11px;background:var(--paper);border:3px solid var(--wood);border-radius:12px;box-shadow:0 3px 0 var(--wood-d);font-size:12px;font-weight:700}
.map-legend span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.lg-sw{display:inline-block;width:13px;height:13px;border-radius:4px;border:2px solid #3b2a1c}
.zoom-ctrl{position:fixed;left:16px;bottom:20px;z-index:5;display:flex;align-items:center;gap:4px;padding:5px 7px;background:var(--paper);border:4px solid var(--wood);border-radius:14px;box-shadow:0 4px 0 var(--wood-d)}
.zoom-btn{min-width:34px;height:34px;border:2px solid var(--wood-d);border-radius:10px;background:var(--cream);color:var(--ink);font-weight:800;font-size:17px;line-height:1;display:grid;place-items:center;padding:0 8px;transition:transform .08s,background .12s}
.zoom-btn:hover{background:#ffe9ad}
.zoom-btn:active{transform:translateY(2px)}
.zoom-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
.zoom-pct{min-width:54px;font-size:14px}
.grass{fill:#cfe0c3}
.tree-m{fill:#4c9a4c;stroke:#2f6b2f;stroke-width:2}
.shadow{fill:rgba(0,0,0,.25)}

/* nhà: mái + mặt tiền */
.lot{cursor:pointer}
.lot.available{--r1:#78cf76;--r2:#4da64c;--wall:#f4e8ce}
.lot.owned{--r1:#ee8840;--r2:#cc5e18;--wall:#efe0cb}
.lot.mine{--r1:#ffa347;--r2:#e06e19;--wall:#fff0cf}
.lot .mine-tag{display:none}
.lot.mine .mine-tag{display:block}
.lot.mine .out{stroke:#d97706;stroke-width:3.5}
.house{cursor:pointer}
.house:hover .hr1,.house:hover .hr2{filter:brightness(1.08)}
.house .hwin{transition:fill .35s}
.house.visitor-in .hwin{fill:#ffe58f}
.npc{transition:opacity .28s ease}
.r1{fill:var(--r1)}.r2{fill:var(--r2)}.wall{fill:var(--wall)}
.ridge{stroke:rgba(0,0,0,.28);stroke-width:3}
.eave{fill:rgba(0,0,0,.2)}
.out{fill:none;stroke:#3b2a1c;stroke-width:2.5}
.door{fill:#6b4a2b;stroke:#3b2a1c;stroke-width:1.5}
.win{fill:#bfe3f5;stroke:#3b2a1c;stroke-width:1.5}
.board{fill:#fff6dd;stroke:#4a2a16;stroke-width:2}
.sh{fill:rgba(0,0,0,.18);pointer-events:none}
.lot:hover .r1,.lot:hover .r2{filter:brightness(1.1)}
.lot.near .out{stroke:var(--sel);stroke-width:5}
.lot text{text-anchor:middle;font-weight:800;pointer-events:none}
.code{font-size:24px;fill:#fff;stroke:rgba(0,0,0,.35);stroke-width:4px;paint-order:stroke}
.sgn{font-size:11px;fill:#4a2a16}
.pbody{fill:#2b6cb0;stroke:#fff;stroke-width:2}.phead{fill:#ffd6a5;stroke:#173f66;stroke-width:1.5}
#hint{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--wood-d);color:var(--cream);padding:6px 18px;border-radius:14px;border:3px solid var(--wood-l);font-weight:800;z-index:5;display:none}

/* nút gỗ */
.btn{border:3px solid var(--wood-d);border-radius:12px;padding:6px 18px;font-weight:800;font-size:17px;color:#fff;background:var(--wood);box-shadow:0 4px 0 var(--wood-d);transition:transform .08s,box-shadow .08s}
.btn:active{transform:translateY(3px);box-shadow:0 1px 0 var(--wood-d)}
.btn.ok{background:var(--ok);border-color:var(--ok-d);box-shadow:0 4px 0 var(--ok-d)}
.btn.no{background:var(--no);border-color:var(--no-d);box-shadow:0 4px 0 var(--no-d)}
.btn.big{width:100%;font-size:20px;padding:9px;background:linear-gradient(#f2b441,#e19a1f);border-color:#8a5a12;box-shadow:0 5px 0 #8a5a12;color:var(--wood-d)}
.btn.big:disabled{background:#c9c0ad;border-color:#8c8470;box-shadow:0 5px 0 #8c8470;color:#6d664f;cursor:not-allowed}
.x{position:absolute;top:8px;right:10px;width:30px;height:30px;border-radius:50%;border:3px solid var(--no-d);background:var(--no);color:#fff;font-weight:800;line-height:1;padding:0}

/* panel mặt tiền */
#panel{position:fixed;right:16px;top:64px;width:360px;max-width:calc(100vw - 24px);max-height:calc(100vh - 76px);overflow:auto;z-index:6;display:none;
 background:var(--paper);border:5px solid var(--wood);border-radius:20px;padding:14px;box-shadow:0 6px 0 var(--wood-d),0 18px 30px #0004;animation:pop .2s ease-out}
@keyframes pop{from{transform:scale(.94);opacity:0}}
.tag{display:inline-block;background:var(--wood);color:var(--cream);border-radius:10px;padding:0 12px;font-weight:800;font-size:14px;margin-bottom:8px}
.title{display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px}
.title h2{margin:0;font-size:21px}
.badge{background:#d9efc4;border:2px solid var(--ok-d);color:#2f5f12;border-radius:999px;padding:0 10px;font-weight:800;font-size:14px;white-space:nowrap}
.sub{margin:0 0 8px;font-size:14px;opacity:.8}
dl{display:block;margin:0 0 4px;background:var(--cream);border:3px solid var(--paper-d);border-radius:12px;padding:6px 12px}
.r{display:flex;justify-content:space-between;padding:2px 0;font-weight:600}.r+.r{border-top:2px dashed var(--paper-d)}
dt,dd{margin:0}dd{font-weight:800}
label.l{display:block;margin:10px 0 4px;font-weight:800}
select,input[type=text]{width:100%;font-weight:600;font-size:15px;padding:7px 10px;border:3px solid var(--wood);border-radius:12px;background:var(--cream);color:var(--ink)}
.note{font-size:13px;margin:4px 0 10px;opacity:.75}
#msg{margin-top:8px;font-size:14px;font-weight:600;color:var(--no-d);min-height:18px}

/* cảnh mặt tiền */
.scene{position:relative;height:210px;border:4px solid var(--wood);border-radius:14px;overflow:hidden;
 background:linear-gradient(var(--sky) 0 52%,transparent 52%),repeating-linear-gradient(90deg,#0000 0 38px,#0001 38px 40px),repeating-linear-gradient(0deg,#d8ccb0 0 18px,#cfc2a3 18px 20px)}
.scene::before{content:"";position:absolute;left:0;right:0;top:34%;height:20%;background:linear-gradient(90deg,#d9cdbb 0 18%,#c7b8a4 18% 34%,#e2d6c0 34% 60%,#cdbfa8 60% 80%,#dccfb9 80%)}
.cloud{position:absolute;top:14px;width:60px;height:18px;border-radius:12px;background:#fff;box-shadow:16px -8px 0 2px #fff}
.tree{position:absolute;bottom:34px;width:46px;height:96px}
.tree::before{content:"";position:absolute;left:50%;bottom:0;width:10px;height:44px;margin-left:-5px;background:var(--wood);border-radius:3px}
.tree::after{content:"";position:absolute;left:0;top:0;width:46px;height:60px;border-radius:50%;background:var(--leaf);border:3px solid #35692a}
.tree.l{left:6px}.tree.r{right:6px}
.shop{position:absolute;left:50%;bottom:30px;width:210px;height:128px;transform:translateX(-50%);background:var(--body);border:4px solid var(--wood-d);border-radius:8px 8px 0 0}
.shop .sign{position:absolute;left:12px;right:12px;top:-14px;height:34px;background:var(--cream);border:3px solid var(--wood-d);border-radius:8px;display:grid;place-items:center;font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;padding:0 4px}
.shop .awn{position:absolute;left:-6px;right:-6px;top:24px;height:20px;border:3px solid var(--wood-d);border-radius:4px 4px 10px 10px;background:repeating-linear-gradient(90deg,var(--a1) 0 22px,var(--a2) 22px 44px)}
.shop .dr{position:absolute;left:12px;bottom:0;width:44px;height:62px;background:#f6dca4;border:3px solid var(--wood-d);border-bottom:0;border-radius:6px 6px 0 0}
.shop .wn{position:absolute;right:12px;bottom:8px;width:118px;height:62px;background:#f3e3bd;border:3px solid var(--wood-d);border-radius:6px;display:grid;grid-template-columns:repeat(4,1fr);place-items:center;font-size:19px;padding:2px;align-content:space-around}
.shop.empty .sign{color:#9a8660}.shop.empty .wn{background:var(--sky)}.shop.empty .dr{background:#aee0f2}
.deco{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);font-size:22px;letter-spacing:150px;white-space:nowrap}
.scene.lights .sign{box-shadow:0 0 18px #ffe69a}

/* modal tùy chỉnh được định nghĩa trong css/shop-customizer.css */
@media(max-width:760px){.keys{display:none}#panel{right:8px;left:8px;width:auto;max-width:none}.zoom-ctrl{left:10px;bottom:12px;padding:4px 6px}.map-legend{left:10px;bottom:64px;gap:7px;font-size:11px;padding:4px 8px}#hint{bottom:98px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
</head>
<body>
<div class="hud">
  <span style="display:flex;align-items:center;gap:8px"><img src="logo.png" alt="Startup Street Logo" style="height:36px;display:block"></span>
  <span class="keys">WASD / mũi tên: di chuyển &nbsp;·&nbsp; E: xem mặt bằng &nbsp;·&nbsp; Cuộn / +/-: thu phóng</span>
  <span style="display:flex;align-items:center;gap:10px">
    <span><i class="coin"></i>Vốn: <strong id="money"></strong></span>
    <button class="btn" style="font-size:14px;padding:3px 12px" onclick="location.href='profile.html'">👤 <span id="hud-username">…</span></button>
    <button class="btn no" style="font-size:14px;padding:3px 12px" onclick="doLogout()">🚪</button>
  </span>
</div>
<div id="view"><div id="world"></div></div>
<div class="map-legend" aria-label="Chú giải bản đồ">
  <span><i class="lg-sw" style="background:#5eb85c"></i>Chưa thuê</span>
  <span><i class="lg-sw" style="background:#eb7c2f"></i>Đã thuê</span>
  <span><i class="lg-sw" style="background:#b55245"></i>Nhà dân</span>
</div>
<div class="zoom-ctrl" role="group" aria-label="Thu phóng bản đồ">
  <button class="zoom-btn" id="zoom-out" type="button" title="Thu nhỏ (-)" aria-label="Thu nhỏ bản đồ">−</button>
  <button class="zoom-btn zoom-pct" id="zoom-reset" type="button" title="Đặt lại 100% và về nhân vật (phím 0)" aria-label="Đặt lại tỷ lệ 100%">100%</button>
  <button class="zoom-btn" id="zoom-in" type="button" title="Phóng to (+)" aria-label="Phóng to bản đồ">+</button>
  <button class="zoom-btn" id="zoom-fit" type="button" title="Xem toàn bộ bản đồ" aria-label="Xem toàn bộ bản đồ">⛶</button>
</div>
<div id="hint"></div>

<aside id="panel" aria-label="Góc nhìn mặt tiền">
<button class="x" id="close" type="button" aria-label="Đóng">×</button>
<span class="tag">Góc nhìn mặt tiền</span>
<div class="scene svg-scene" id="sceneP"></div>
<div class="title"><h2 id="pTitle"></h2><span id="statusPill" class="badge">Còn trống</span></div>
<p class="sub">Tọa lạc tại trung tâm Phố Startup</p>
<dl>
<div class="r"><dt>Giá thuê / tháng</dt><dd id="pPrice"></dd></div>
<div class="r"><dt>Diện tích</dt><dd id="pArea"></dd></div>
<div class="r"><dt>Lượng khách qua lại</dt><dd id="pTraffic"></dd></div>
<div class="r"><dt>Tình trạng</dt><dd id="pStatus"></dd></div>
</dl>
<label class="l" for="business-type-select">Chọn mô hình kinh doanh</label>
<select id="business-type-select"><option value="">Đang tải mô hình...</option></select>
<p id="business-type-note" class="note">Chọn mô hình để xem trước mặt tiền phù hợp.</p>
<p class="note">Giá thuê tính theo THÁNG (30 ngày chơi): tháng đầu trả ngay khi thuê, các tháng sau hệ thống tự trừ vào ví khi bạn chốt ca sang tháng mới.</p>
<button class="btn big" id="buy" type="button">Thuê mặt bằng ngay</button>
<a class="btn" id="manage" hidden style="display:block;text-align:center;text-decoration:none;margin-top:10px">Quản lý kho hàng</a>
<a class="btn" id="enter" hidden style="display:block;text-align:center;text-decoration:none;margin-top:10px">🏪 Vào cửa hàng</a>
<div id="msg" role="status"></div>
</aside>

<section id="customizer" role="dialog" aria-modal="true" aria-labelledby="customizer-title">
<div class="cz-card">
<h2 class="banner" id="customizer-title">Tùy chỉnh cửa hàng</h2>
<span class="cz-wallet-pill" title="Số dư hiện tại"><i class="cz-wallet-dot"></i><span id="cz-wallet-val">…</span></span>
<button class="x" id="customizer-close" type="button" aria-label="Đóng">×</button>

<div class="cz-layout">
 <!-- Cột trái: Khay lưới hàng hóa trưng bày -->
 <div class="cz-catalog">
  <div class="cz-catalog-head"><span>Kho trưng bày</span><small id="cz-placed-count">0/9 món</small></div>
  <div class="cz-goods-grid" id="goods-grid" aria-label="Chọn hàng đặt lên kệ"></div>
 </div>

 <!-- Cột giữa: Tab + Khung xem trước sống động + Thanh quản lý 3 tầng kệ -->
 <div class="cz-center">
  <div class="cz-tabs" role="tablist">
   <button class="cz-tab active" type="button" role="tab" data-tab="front">Mặt tiền</button>
   <button class="cz-tab" type="button" role="tab" data-tab="inside">Nội thất</button>
   <button class="cz-tab" type="button" role="tab" data-tab="goods">Hàng hóa</button>
   <button class="cz-tab" type="button" role="tab" data-tab="decor">Trang trí</button>
  </div>
  <div class="cz-stage">
   <div class="cz-stage-toggle" role="group" aria-label="Chuyển góc nhìn">
    <button type="button" class="cz-stage-btn active" id="view-front-btn">🏪 Mặt tiền</button>
    <button type="button" class="cz-stage-btn" id="view-inside-btn">🪑 Nội thất</button>
   </div>
   <div id="sceneC" style="width:100%;height:100%"></div>
   <div id="room" style="width:100%;height:100%" hidden></div>
  </div>
  <div class="cz-shelf-bar" id="cz-shelf-bar">
   <div class="cz-shelf-bar-head">
    <span>Kệ trưng bày (chạm món để gỡ)</span>
    <button class="cz-shelf-clear" id="clear-shelf" type="button">Dọn kệ</button>
   </div>
   <div class="cz-shelf-rows" id="cz-shelf-rows"></div>
  </div>
 </div>

 <!-- Cột phải: Bảng điều khiển tùy chỉnh -->
 <div class="cz-controls">
  <!-- Tab Mặt tiền -->
  <div class="pane" data-pane="front">
   <div class="cz-group">
    <h4>Tên trên biển hiệu <small id="name-len">0/32</small></h4>
    <input type="text" class="cz-text-input" id="shop-name-custom" maxlength="32" placeholder="Ví dụ: Tiệm bánh Mây">
   </div>
   <div class="cz-group">
    <h4>Kiểu mái hiên</h4>
    <div class="cz-thumb-grid cols-3" id="awning-style-grid"></div>
   </div>
   <div class="cz-group">
    <h4>Màu mặt tiền</h4>
    <div class="cz-swatches" id="facade-swatches"></div>
   </div>
   <div class="cz-group">
    <h4>Màu mái hiên</h4>
    <div class="cz-swatches" id="awning-swatches"></div>
   </div>
  </div>

  <!-- Tab Nội thất -->
  <div class="pane" data-pane="inside" hidden>
   <div class="cz-group">
    <h4>Bố cục quầy & kệ</h4>
    <div class="cz-slider-row">
     <div class="cz-slider-label"><label for="ch">Chiều cao quầy</label><strong id="ch-val">50%</strong></div>
     <input id="ch" class="cz-range" type="range" min="0" max="100">
    </div>
    <div class="cz-slider-row">
     <div class="cz-slider-label"><label for="sh">Vị trí kệ</label><strong id="sh-val">45%</strong></div>
     <input id="sh" class="cz-range" type="range" min="0" max="100">
    </div>
   </div>
   <div class="cz-group">
    <h4>Mẫu quầy</h4>
    <div class="cz-thumb-grid" id="counter-style-grid"></div>
   </div>
   <div class="cz-group">
    <h4>Loại kệ</h4>
    <div class="cz-thumb-grid cols-3" id="shelf-style-grid"></div>
   </div>
   <div class="cz-group">
    <h4>Màu sắc sàn</h4>
    <div class="cz-swatches" id="floor-swatches"></div>
   </div>
   <div class="cz-group">
    <h4>Màu tường trong</h4>
    <div class="cz-swatches" id="wall-swatches"></div>
   </div>
  </div>

  <!-- Tab Hàng hóa -->
  <div class="pane" data-pane="goods" hidden>
   <div class="cz-group">
    <h4>Chọn tầng muốn bày</h4>
    <div class="cz-pill-grid" id="tier-target-grid">
     <button type="button" class="cz-pill-btn" data-tier="auto" aria-pressed="true">Tự động</button>
     <button type="button" class="cz-pill-btn" data-tier="0" aria-pressed="false">Tầng trên</button>
     <button type="button" class="cz-pill-btn" data-tier="1" aria-pressed="false">Tầng giữa</button>
     <button type="button" class="cz-pill-btn" data-tier="2" aria-pressed="false">Tầng dưới</button>
    </div>
   </div>
   <div class="cz-group">
    <h4>Mẹo bày trí</h4>
    <p style="margin:0;font-size:12px;line-height:1.45;color:#5c3a21;font-weight:600">
     Bấm vào món ở <strong>Kho trưng bày</strong> bên trái để đặt lên kệ (tối đa 3 món/tầng). Hàng sẽ hiện đồng bộ ở cả tủ kính <strong>Mặt tiền</strong> lẫn <strong>Nội thất</strong>!
    </p>
   </div>
   <div class="cz-group">
    <h4>Thao tác nhanh</h4>
    <div class="cz-pill-grid">
     <button type="button" class="cz-pill-btn" id="auto-fill-shelf">✨ Gợi ý đẹp</button>
     <button type="button" class="cz-pill-btn" id="clear-shelf-2">🗑️ Dọn sạch</button>
    </div>
   </div>
  </div>

  <!-- Tab Trang trí -->
  <div class="pane" data-pane="decor" hidden>
   <div class="cz-group">
    <h4>Đạo cụ vỉa hè</h4>
    <div class="cz-pill-grid" id="decor-opts"></div>
   </div>
   <div class="cz-group">
    <h4>Đèn trang trí</h4>
    <div class="cz-pill-grid" id="light-opts"></div>
   </div>
   <div class="cz-group">
    <h4>Biển treo cửa</h4>
    <div class="cz-pill-grid cols-3" id="badge-opts"></div>
   </div>
   <div class="cz-group">
    <h4>Chậu cây trong tiệm</h4>
    <div class="cz-pill-grid">
     <button class="cz-pill-btn" id="plant-on-btn" type="button" aria-pressed="true">🪴 Có cây</button>
     <button class="cz-pill-btn" id="plant-off-btn" type="button" aria-pressed="false">Không đặt</button>
    </div>
   </div>
  </div>
 </div>
</div>

<div class="cz-foot">
 <div id="customizer-message" role="status"></div>
 <div class="cz-actions">
  <button class="cz-btn cz-btn-reset" id="reset-design" type="button">Đặt lại</button>
  <button class="cz-btn cz-btn-confirm" id="save-design" type="button">Xác nhận</button>
  <button class="cz-btn cz-btn-cancel" id="cancel-design" type="button">Hủy</button>
 </div>
</div>
</div>
</section>

<script src="js/avatar.js"></script>
<script src="js/shop-art.js"></script>
<script>
const W=3840,H=2160,R=12,SPEED=260,OX=700,OY=460;
const rows=[{y:170+OY,h:170,face:'down',letter:'A'},{y:460+OY,h:150,face:'up',letter:'B'},{y:630+OY,h:150,face:'down',letter:'C'},{y:900+OY,h:170,face:'up',letter:'D'}];
const xs=[];for(let i=0;i<6;i++)xs.push(40+OX+i*190);for(let i=0;i<6;i++)xs.push(1280+OX+i*190);
const labels={available:'Còn trống',owned:'Đã có chủ',mine:'Của bạn'};
let businessTypes=[
{id:1,name:'Trà sữa & đồ uống',description:'Pha chế đồ uống',required_capital:12000000},
{id:2,name:'Quán ăn nhỏ',description:'Món ăn nhanh và đồ ăn vặt',required_capital:15000000},
{id:3,name:'Tiệm bánh',description:'Bánh ngọt và bánh mì',required_capital:10000000},
{id:4,name:'Shop quần áo',description:'Thời trang và phụ kiện',required_capital:18000000},
{id:5,name:'Tiệm hoa',description:'Hoa tươi và quà tặng',required_capital:8000000},
{id:6,name:'Tạp hóa nhỏ',description:'Hàng hóa thiết yếu',required_capital:14000000}];
let selectedBusinessType=null;
const API='api/';

/* Chưa đăng nhập / phiên hết hạn -> về trang đăng nhập (một chỗ duy nhất để mọi nơi dùng chung) */
const goLogin=()=>{location.href='login.html'};

const apiJson=async(path,opt)=>{
 let r;try{r=await fetch(API+path,opt)}catch(e){throw new Error('Không kết nối được server')}
 if(r.status===401){goLogin();throw new Error('Bạn chưa đăng nhập')} /* server là nơi quyết định: 401 = hết phiên */
 const j=await r.json().catch(()=>null);
 if(!j)throw new Error('Server không trả về JSON (HTTP '+r.status+')');
 if(!j.success)throw new Error(j.message||'Lỗi API');
 return j};

/* kiểu mặt tiền theo id loại hình (id lạ dùng kiểu mặc định = tiệm bánh) */
const STYLES={
1:{body:'#6f8f5a',a1:'#4f6f3d',a2:'#cfe0bd',goods:['🧋','🍵','🥤','🍹','🫖','🍯','🧊','🍓']},
2:{body:'#c9794a',a1:'#d95b4f',a2:'#fff3d6',goods:['🍜','🍲','🍢','🍙','🥟','🍤','🍗','🥤']},
3:{body:'#a8714c',a1:'#d6a46a',a2:'#fff3d6',goods:['🍰','🥐','🍞','🧁','🥧','🍪','🎂','🥖']},
4:{body:'#5f7d9c',a1:'#9bb4cf',a2:'#fff3d6',goods:['👗','👒','👕','🧣','👖','🧢','👜','👟']},
5:{body:'#c98aa5',a1:'#e9a7bd',a2:'#fff3d6',goods:['💐','🌷','🌹','🌻','🪴','🌸','🎁','🌼']},
6:{body:'#d9b57a',a1:'#e8894a',a2:'#6fb0d6',goods:['🥕','🍎','🥫','🧺','🥬','🧅','🍋','🥚']}};
/* DB có thể đánh id khác với bảng STYLES ở trên -> ưu tiên nhận diện theo TÊN mô hình, id chỉ là phương án dự phòng */
const normName=s=>String(s||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const styleIdByName=n=>{n=normName(n);if(!n)return null;
 if(/tap hoa/.test(n))return 6;            /* phải xét trước 'hoa' */
 if(/tra sua|do uong/.test(n))return 1;
 if(/quan an|do an|an nho/.test(n))return 2;
 if(/banh/.test(n))return 3;
 if(/quan ao|thoi trang/.test(n))return 4;
 if(/hoa/.test(n))return 5;
 return null};
const styleOf=(id,name)=>STYLES[styleIdByName(name)]||STYLES[id]||STYLES[3];
const DECOR={plants:['Cây xanh','🌿🪴'],lights:['Đèn','✨💡'],flowers:['Chậu hoa','🌷🌸'],none:['Tối giản','']};
const FACADES=['#a8714c','#e9a7bd','#74b9a5','#f0c75e','#7899d4'];
const FLOORS=['#c99567','#a8714c','#8a5a3b','#e0c9a0','#6f5a48'];
const AWNINGS=[['#f4c95d','Vàng kem'],['#e76f51','Cam san hô'],['#8ecae6','Xanh da trời'],['#d8a7ca','Hồng pastel'],['#ffffff','Trắng']];

let seed=20260117;
function rnd(){seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}
const lots=[];
rows.forEach((r,ri)=>xs.forEach((x,c)=>{
 const traffic=20+Math.floor(rnd()*76),area=30+Math.floor(rnd()*41);
 const price=Math.round((traffic*220000+area*180000)/100000)*100000;
 rnd(); // giữ đúng chuỗi Mulberry32 khớp với 48 lô trong 03_properties_rentals.sql (trước đây gọi rnd() cho status)
 const status='available'; // trạng thái ban đầu: tất cả available, API sẽ override sau
 const roadIdx=(ri<2)?1:2;
 const doorX=x+85,doorY=r.face==='down'?r.y+r.h-6:r.y+6;
 const entryY=r.face==='down'?(ri===0?832:1272):(ri===1?888:1328);
 lots.push({id:lots.length+1,code:r.letter+(c+1),x,y:r.y,w:170,h:r.h,face:r.face,traffic,area,price,status,
  roadAxis:'h',roadIdx,entryX:doorX,entryY,doorX,doorY,visitors:0});
}));

/* Tra cứu mặt bằng theo ID (khớp property_id của server) — KHÔNG suy ra từ chỉ số mảng (property_id - 1).
   Nếu sau này id không còn liên tục 1..N hoặc thứ tự mảng đổi, việc khớp vẫn đúng.
   Trả về chỉ số trong `lots`, hoặc undefined nếu server gửi id không có trên bản đồ. */
const lotIndexById=new Map(lots.map((l,i)=>[l.id,i]));
const lotIndexOf=pid=>{const n=Number(pid);return Number.isInteger(n)?lotIndexById.get(n):undefined};

const CURRENT_USER_ID=<?= (int)$currentUserId ?>;
const DESIGNS_KEY='startupStreetDesigns_u'+CURRENT_USER_ID;
const loadDesigns=()=>JSON.parse(localStorage.getItem(DESIGNS_KEY)||'{}');
const saveDesigns=d=>localStorage.setItem(DESIGNS_KEY,JSON.stringify(d));
const d0=loadDesigns();
// Chỉ khôi phục shopName và thiết kế tùy chỉnh từ localStorage, không khôi phục status (status do server quyết định)


const fmt=n=>n.toLocaleString('vi-VN')+'đ';
let balance=null; /* chỉ là bản sao để hiển thị; số dư thật = users.balance trong MySQL */
localStorage.removeItem('startupStreetBalance'); /* xóa số dư cũ còn sót ở trình duyệt */
const doorPoint=l=>({x:l.x+l.w/2,y:l.face==='down'?l.y+l.h+20:l.y-20});

/* ---- vẽ mặt bằng cho thuê: chưa thuê = mái ngói xanh, đã thuê = mái ngói cam ---- */
const FH=54,AWN=['#e76f51','#f4c95d','#6fb0d6','#d8a7ca','#7fc97f'];
function lotSvg(l,i){
 const up=l.face==='up',rh=l.h-FH,ry=up?l.y+FH:l.y,fy=up?l.y:l.y+rh,cx=l.x+l.w/2,mid=ry+rh/2;
 const fo=(off,h)=>up?fy+FH-off-h:fy+off; /* y theo khoảng cách tới mép mái hiên */
 let stripes='';
 for(let s=0;s<10;s++)stripes+=`<rect x="${l.x+s*17}" y="${fo(22,10)}" width="17" height="10" fill="${s%2?'#fff6dd':AWN[i%5]}"/>`;
 const extra=(i*5)%3===0?`<rect x="${l.x+l.w-48}" y="${mid-24}" width="26" height="18" rx="3" fill="#bfe3f5" stroke="#3b2a1c" stroke-width="2"/>`
  :(i*3)%4===1?`<rect x="${l.x+22}" y="${mid-30}" width="16" height="22" fill="#6b4a3a" stroke="#3b2a1c" stroke-width="2"/>`:'';
 return `<g class="lot ${l.status}" data-i="${i}">
<rect class="sh" x="${l.x+8}" y="${l.y+10}" width="${l.w}" height="${l.h}" rx="6"/>
<g class="lot-building">
 <rect class="r2" x="${l.x}" y="${ry}" width="${l.w}" height="${rh}"/>
 <rect class="r1" x="${l.x}" y="${ry}" width="${l.w}" height="${rh/2}"/>
 <rect fill="url(#shingle)" x="${l.x}" y="${ry}" width="${l.w}" height="${rh}"/>
 <line class="ridge" x1="${l.x}" y1="${mid}" x2="${l.x+l.w}" y2="${mid}"/>
 ${extra}
 <rect class="wall" x="${l.x}" y="${fy}" width="${l.w}" height="${FH}"/>
 <rect class="win hwin" x="${l.x+14}" y="${fo(26,22)}" width="30" height="22" rx="3"/>
 <rect class="win hwin" x="${l.x+l.w-44}" y="${fo(26,22)}" width="30" height="22" rx="3"/>
 <rect class="door" x="${cx-13}" y="${fo(30,24)}" width="26" height="24" rx="3"/>
 <rect class="board" x="${cx-56}" y="${fo(4,16)}" width="112" height="16" rx="4"/>
 <text class="sgn" x="${cx}" y="${fo(4,16)+12}"></text>
 ${stripes}
 <rect class="eave" x="${l.x}" y="${up?fy+FH-5:fy}" width="${l.w}" height="5"/>
 <text class="code" x="${cx}" y="${mid+8}">${l.code}</text>
 <g class="mine-tag" transform="translate(${cx},${ry+13})">
  <rect x="-32" y="-9" width="64" height="17" rx="8" fill="#fff7d6" stroke="#b45309" stroke-width="1.8"/>
  <text x="0" y="3" text-anchor="middle" font-size="9.5" font-weight="800" fill="#92400e">★ CỦA BẠN</text>
 </g>
</g>
<rect class="out" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="6"/>
</g>`;
}

/* ---- mạng lưới đường thành phố: 4 đường ngang + 5 đường dọc ---- */
const HY=[290,860,1300,1825];
const VX=[225,645,1920,3195,3615];
const H_BANDS=[[0,245,W,90],[0,810,W,100],[0,1250,W,100],[0,1780,W,90]];
const V_BANDS=[[180,0,90,2085],[600,0,90,2160],[1870,0,100,2160],[3150,0,90,2160],[3570,0,90,2085]];
const ALL_BANDS=[...H_BANDS,...V_BANDS];

/* vạch sang đường tại các ngã tư */
let crosswalks='';
HY.forEach((hy,ri)=>{
 const hh=ri===1||ri===2?100:90,y0=hy-hh/2;
 VX.forEach((vx,ci)=>{
  const vw=ci===2?100:90,x0=vx-vw/2;
  for(let s=8;s<vw-10;s+=16){
   crosswalks+=`<rect x="${x0+s}" y="${y0-10}" width="8" height="10" rx="2" fill="#f3ebd6" opacity=".7"/>`;
   crosswalks+=`<rect x="${x0+s}" y="${y0+hh}" width="8" height="10" rx="2" fill="#f3ebd6" opacity=".7"/>`;
  }
  for(let s=8;s<hh-10;s+=16){
   crosswalks+=`<rect x="${x0-10}" y="${y0+s}" width="10" height="8" rx="2" fill="#f3ebd6" opacity=".7"/>`;
   crosswalks+=`<rect x="${x0+vw}" y="${y0+s}" width="10" height="8" rx="2" fill="#f3ebd6" opacity=".7"/>`;
  }
 });
});

/* ---- khu dân cư: nhà dân xung quanh khu phố kinh doanh ---- */
const HOUSE_THEMES=[
 {r1:'#c96456',r2:'#a14438',wall:'#faeed7',trim:'#6b3c2e'},
 {r1:'#647f99',r2:'#465d73',wall:'#f4f1ea',trim:'#34495e'},
 {r1:'#9e6d49',r2:'#784d2e',wall:'#f9edd6',trim:'#4a2a16'},
 {r1:'#8e5d70',r2:'#6b4052',wall:'#f7ebe8',trim:'#4d2b38'},
 {r1:'#52858a',r2:'#386166',wall:'#eef5f4',trim:'#27474a'},
 {r1:'#b88652',r2:'#8f6234',wall:'#faf0d7',trim:'#573a1d'}
];
const houses=[];
function addHouse(x,y,w,h,face,roadAxis,roadIdx){
 const hi=houses.length,th=HOUSE_THEMES[(hi*5+Math.floor(rnd()*3))%HOUSE_THEMES.length];
 const bw=face==='left'||face==='right'?w-22:w-12;
 const bh=face==='up'||face==='down'?h-22:h-12;
 const bx=face==='left'?x+22:x+6;
 const by=face==='up'?y+22:y+6;
 let doorX=bx+bw/2,doorY=by+bh/2,entryX=doorX,entryY=doorY;
 if(face==='down'){doorX=bx+bw/2;doorY=by+bh-4;entryX=doorX;entryY=HY[roadIdx]-26;}
 else if(face==='up'){doorX=bx+bw/2;doorY=by+4;entryX=doorX;entryY=HY[roadIdx]+26;}
 else if(face==='right'){doorX=bx+bw-4;doorY=by+bh/2;entryX=VX[roadIdx]-24;entryY=doorY;}
 else{doorX=bx+4;doorY=by+bh/2;entryX=VX[roadIdx]+24;entryY=doorY;}
 houses.push({id:'H'+(hi+1),x,y,w,h,bx,by,bw,bh,face,th,roadAxis,roadIdx,doorX,doorY,entryX,entryY,visitors:0});
}

// Dãy nhà dân phía Bắc (trên H0, quay xuống H0)
[295,445].forEach(x=>addHouse(x,75,135,150,'down','h',0));
[740,930,1120,1310,1500,1690,1980,2170,2360,2550,2740,2930].forEach(x=>addHouse(x,75,165,150,'down','h',0));
[3260,3410].forEach(x=>addHouse(x,75,135,150,'down','h',0));

// Dãy nhà dân Bắc trong (dưới H0, quay lên H0) + 2 nhà Đông quay xuống H1
[740,930,1120,1310,1500,1690,1980,2170,2360,2550,2740,2930].forEach(x=>addHouse(x,355,165,150,'up','h',0));
[3260,3410].forEach(x=>addHouse(x,355,135,150,'up','h',0));
[3260,3410].forEach(x=>addHouse(x,640,135,150,'down','h',1));

// Khu nhà dân phía Tây giữa H1 và H2
[295,445].forEach(x=>addHouse(x,930,135,140,'up','h',1));
[295,445].forEach(x=>addHouse(x,1090,135,140,'down','h',2));

// Khu nhà dân phía Nam giữa H2 và H3
[295,445,3260,3410].forEach(x=>addHouse(x,1370,135,145,'up','h',2));
[295,445,3260,3410].forEach(x=>addHouse(x,1615,135,145,'down','h',3));
[740,930,1120,1310,1500,1690,1980,2170,2360,2550,2740,2930].forEach(x=>addHouse(x,1615,165,145,'down','h',3));

// Dãy nhà dân ngoài cùng phía Nam (dưới H3, quay lên H3)
[295,445,3260,3410].forEach(x=>addHouse(x,1890,135,145,'up','h',3));
[740,930,1120,1310,1500,1690,1980,2170,2360,2550,2740,2930].forEach(x=>addHouse(x,1890,165,145,'up','h',3));

// Nhà dân dọc đại lộ ngoài phía Tây (quay sang phải V0) và phía Đông (quay sang trái V4)
[365,585,930,1095,1375,1605].forEach(y=>{
 addHouse(25,y,138,145,'right','v',0);
 addHouse(3677,y,138,145,'left','v',4);
});

function houseSvg(h,i){
 const {bx,by,bw,bh,face,th,doorX,doorY,entryX,entryY}=h;
 const horiz=face==='up'||face==='down';
 // lối đi đá nối từ cửa ra vỉa hè
 const pathX=Math.min(doorX,entryX)-8,pathY=Math.min(doorY,entryY)-8;
 const pathW=Math.abs(doorX-entryX)+16,pathH=Math.abs(doorY-entryY)+16;
 // chia phần mái và mặt tường theo hướng nhà
 const fw=34;
 let roof='',wall='',ridge='',win='',door='',garden='';
 if(horiz){
  const up=face==='up',rh=bh-fw,ry=up?by+fw:by,fy=up?by:by+rh,cx=bx+bw/2,mid=ry+rh/2;
  roof=`<rect x="${bx}" y="${ry}" width="${bw}" height="${rh}" fill="${th.r2}"/><rect x="${bx}" y="${ry}" width="${bw}" height="${rh/2}" fill="${th.r1}"/><rect x="${bx}" y="${ry}" width="${bw}" height="${rh}" fill="url(#shingle)"/>`;
  ridge=`<line class="ridge" x1="${bx}" y1="${mid}" x2="${bx+bw}" y2="${mid}"/>`;
  wall=`<rect x="${bx}" y="${fy}" width="${bw}" height="${fw}" fill="${th.wall}"/>`;
  const wy=up?fy+6:fy+10,dy=up?fy:fy+12;
  win=`<rect class="win hwin" x="${bx+12}" y="${wy}" width="22" height="16" rx="3"/><rect class="win hwin" x="${bx+bw-34}" y="${wy}" width="22" height="16" rx="3"/>`;
  door=`<rect x="${cx-10}" y="${dy}" width="20" height="22" rx="3" fill="${th.trim}" stroke="#3b2a1c" stroke-width="1.5"/>`;
  const gy=up?by-12:by+bh+6;
  garden=`<circle cx="${bx+18}" cy="${gy}" r="6" fill="#5da652"/><circle cx="${bx+18}" cy="${gy}" r="2.5" fill="#f9a8d4"/><circle cx="${bx+bw-18}" cy="${gy}" r="6" fill="#5da652"/><circle cx="${bx+bw-18}" cy="${gy}" r="2.5" fill="#fde047"/>`;
 }else{
  const left=face==='left',rw=bw-fw,rx=left?bx+fw:bx,fx=left?bx:bx+rw,cy=by+bh/2,mid=rx+rw/2;
  roof=`<rect x="${rx}" y="${by}" width="${rw}" height="${bh}" fill="${th.r2}"/><rect x="${rx}" y="${by}" width="${rw/2}" height="${bh}" fill="${th.r1}"/><rect x="${rx}" y="${by}" width="${rw}" height="${bh}" fill="url(#shingle)"/>`;
  ridge=`<line class="ridge" x1="${mid}" y1="${by}" x2="${mid}" y2="${by+bh}"/>`;
  wall=`<rect x="${fx}" y="${by}" width="${fw}" height="${bh}" fill="${th.wall}"/>`;
  const wx=left?fx+8:fx+10,dx=left?fx:fx+12;
  win=`<rect class="win hwin" x="${wx}" y="${by+12}" width="16" height="22" rx="3"/><rect class="win hwin" x="${wx}" y="${by+bh-34}" width="16" height="22" rx="3"/>`;
  door=`<rect x="${dx}" y="${cy-10}" width="22" height="20" rx="3" fill="${th.trim}" stroke="#3b2a1c" stroke-width="1.5"/>`;
  const gx=left?bx-10:bx+bw+10;
  garden=`<circle cx="${gx}" cy="${by+20}" r="6" fill="#5da652"/><circle cx="${gx}" cy="${by+20}" r="2.5" fill="#f9a8d4"/><circle cx="${gx}" cy="${by+bh-20}" r="6" fill="#5da652"/><circle cx="${gx}" cy="${by+bh-20}" r="2.5" fill="#fde047"/>`;
 }
 const chimney=(i%3===0)?`<rect x="${bx+18}" y="${by+18}" width="14" height="14" rx="2" fill="#8c584c" stroke="#3b2a1c" stroke-width="1.8"/>`:'';
 return `<g class="house" data-hi="${i}">
  <rect x="${pathX}" y="${pathY}" width="${pathW}" height="${pathH}" rx="4" fill="#d9cdb4" stroke="#b8aa8f" stroke-width="1.5"/>
  <rect class="sh" x="${bx+7}" y="${by+8}" width="${bw}" height="${bh}" rx="6"/>
  ${roof}${ridge}${wall}${win}${door}${chimney}${garden}
  <rect class="out" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6"/>
 </g>`;
}

/* ---- công viên, hồ nước & kênh đào phía Nam ---- */
const parksSvg=`
<!-- Công viên Trung tâm phía Tây (đài phun nước) -->
<g>
 <rect x="290" y="360" width="290" height="425" rx="22" fill="#bfe0b0" stroke="#7fb36e" stroke-width="4"/>
 <path d="M435 360 V785 M290 572 H580" stroke="#e2d5b7" stroke-width="26" stroke-linecap="round"/>
 <circle cx="435" cy="572" r="56" fill="#e8dec4" stroke="#b8a888" stroke-width="4"/>
 <circle cx="435" cy="572" r="34" fill="#7ec4e8" stroke="#5a9bc2" stroke-width="4"/>
 <circle cx="435" cy="572" r="14" fill="#b7e3f7"/>
 <circle cx="435" cy="572" r="5" fill="#fff"/>
</g>
<!-- Công viên Hồ phía Đông -->
<g>
 <rect x="3260" y="935" width="290" height="290" rx="22" fill="#bfe0b0" stroke="#7fb36e" stroke-width="4"/>
 <ellipse cx="3405" cy="1080" rx="95" ry="68" fill="#77bfe3" stroke="#5397bd" stroke-width="5"/>
 <ellipse cx="3385" cy="1068" rx="48" ry="24" fill="#9cd6f0" opacity=".6"/>
 <rect x="3315" y="1064" width="44" height="32" rx="4" fill="#a87449" stroke="#5c3a1e" stroke-width="2.5"/>
 <circle cx="3445" cy="1095" r="9" fill="#5da652"/><circle cx="3458" cy="1068" r="7" fill="#5da652"/>
</g>
<!-- Kênh đào xanh phía Nam + 3 cây cầu bắc qua -->
<g>
 <rect x="0" y="2082" width="${W}" height="78" fill="#a89e82"/>
 <rect x="0" y="2092" width="${W}" height="68" fill="#6ab5dc"/>
 <path d="M40 2120 Q120 2112 200 2120 T360 2120 M760 2132 Q860 2124 960 2132 T1160 2132 M1460 2118 Q1560 2110 1660 2118 M2180 2128 Q2300 2120 2420 2128 T2680 2128 M2900 2116 Q3000 2108 3100 2116 M3340 2130 Q3440 2122 3540 2130" stroke="#b3e2f7" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
 ${[600,1870,3150].map((bx,bi)=>{const bw=bi===1?100:90;return `<rect x="${bx-6}" y="2080" width="${bw+12}" height="80" rx="4" fill="#b8986b" stroke="#5c3a1e" stroke-width="3"/><rect x="${bx}" y="2080" width="${bw}" height="80" fill="url(#cob)"/>`}).join('')}
</g>`;

/* ---- cây xanh, đèn đường, ghế đá toàn thành phố ---- */
let trees='';
function addTree(tx,ty,r){
 trees+=`<ellipse cx="${(tx+4).toFixed(0)}" cy="${(ty+r*.6).toFixed(0)}" rx="${(r*1.1).toFixed(0)}" ry="${(r*.6).toFixed(0)}" fill="rgba(0,0,0,.15)"/><circle class="tree-m" cx="${tx.toFixed(0)}" cy="${ty.toFixed(0)}" r="${r}"/><circle cx="${(tx-3).toFixed(0)}" cy="${(ty-3).toFixed(0)}" r="${(r*.55).toFixed(0)}" fill="#66b366"/>`;
}
// cây viền Bắc, hai bên công viên, dải xanh giữa khu dân cư và bờ kênh Nam
for(let i=0;i<145;i++){
 let tx,ty,r=11+Math.floor(rnd()*6);
 const zone=i%5;
 if(zone===0){tx=30+rnd()*(W-60);ty=18+rnd()*42;}
 else if(zone===1){tx=730+rnd()*2360;ty=530+rnd()*75;}
 else if(zone===2){tx=730+rnd()*2360;ty=1545+rnd()*52;}
 else if(zone===3){tx=30+rnd()*(W-60);ty=2045+rnd()*28;}
 else{tx=(i%2===0?310+rnd()*250:3280+rnd()*250);ty=(i%4===0?80+rnd()*130:380+rnd()*360);}
 if(ALL_BANDS.some(b=>tx>b[0]-18&&tx<b[0]+b[2]+18&&ty>b[1]-18&&ty<b[1]+b[3]+18))continue;
 if(tx>350&&tx<520&&ty>500&&ty<645)continue;
 addTree(tx,ty,r);
}
// thêm cụm cây ở 2 công viên góc Tây Bắc & Đông Bắc
[[55,80],[120,75],[90,145],[45,190],[140,195],[3715,85],[3780,75],[3745,150],[3705,195],[3790,190],[320,400],[550,400],[320,745],[550,745],[3295,975],[3515,975],[3295,1185],[3515,1185]].forEach(([x,y])=>addTree(x,y,14));

let lamps='';
HY.forEach((hy,ri)=>{
 const half=ri===1||ri===2?50:45;
 for(let x=90;x<W;x+=360){
  if(VX.some(vx=>Math.abs(x-vx)<75))continue;
  [hy-half+4,hy+half-4].forEach(y=>{lamps+=`<circle cx="${x}" cy="${y}" r="22" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="4.5" fill="#2b2f33" stroke="#111" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="2.2" fill="#ffe9a8"/>`});
 }
});
const benches=[
 [415,435],[455,705],[335,555],[510,555],[3310,965],[3465,965],[3310,1190],[3465,1190],
 [920,814],[1500,900],[2450,814],[1180,1254],[2280,1340],[1400,2060],[2400,2060]
].map(([x,y])=>`<rect x="${x}" y="${y}" width="44" height="11" rx="3" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>`).join('');

/* ---- người đi bộ: đi khắp các tuyến phố và có thể đi vào nhà dân / cửa hàng ---- */
function closestCol(x){let bi=0,bd=1e9;VX.forEach((vx,i)=>{const d=Math.abs(x-vx);if(d<bd){bd=d;bi=i}});return bi}
function closestRow(y){let bi=0,bd=1e9;HY.forEach((hy,i)=>{const d=Math.abs(y-hy);if(d<bd){bd=d;bi=i}});return bi}
function setBuildingGlow(target,delta){
 if(!target)return;
 target.visitors=Math.max(0,(target.visitors||0)+delta);
 const el=target.el;
 if(el)el.classList.toggle('visitor-in',target.visitors>0);
}
function pickNpcGoal(n){
 const openShops=lots.filter(l=>l.status!=='available');
 const roll=Math.random();
 let target=null;
 if(roll<0.62&&houses.length){
  target=houses[Math.floor(Math.random()*houses.length)];
 }else if(roll<0.88&&openShops.length){
  target=openShops[Math.floor(Math.random()*openShops.length)];
 }else if(houses.length){
  target=houses[Math.floor(Math.random()*houses.length)];
 }
 const r0=n.curAxis==='h'?n.curIdx:closestRow(n.y);
 const c0=n.curAxis==='v'?n.curIdx:closestCol(n.x);
 let r1,c1,endPt,goalTarget=null;
 if(target&&Math.random()<0.84){
  goalTarget=target;
  r1=target.roadAxis==='h'?target.roadIdx:closestRow(target.entryY);
  c1=target.roadAxis==='v'?target.roadIdx:closestCol(target.entryX);
  endPt={x:target.entryX,y:target.entryY,axis:target.roadAxis,idx:target.roadIdx};
 }else{
  r1=Math.floor(Math.random()*HY.length);
  c1=Math.floor(Math.random()*VX.length);
  endPt={x:VX[c1]+n.off,y:HY[r1]+n.off,axis:'h',idx:r1};
 }
 const pts=[];
 if(goalTarget&&n.curAxis===goalTarget.roadAxis&&n.curIdx===goalTarget.roadIdx){
  pts.push({x:endPt.x,y:endPt.y});
 }else{
  // đi tới giao lộ gần nhất trên đường hiện tại
  if(n.curAxis==='h'){
   const nc=closestCol(n.x+(endPt.x>=n.x?40:-40));
   pts.push({x:VX[nc]+n.off,y:HY[n.curIdx]+n.off});
   if(Math.random()<0.5){
    if(r1!==n.curIdx)pts.push({x:VX[nc]+n.off,y:HY[r1]+n.off});
    if(c1!==nc)pts.push({x:VX[c1]+n.off,y:HY[r1]+n.off});
   }else{
    if(c1!==nc)pts.push({x:VX[c1]+n.off,y:HY[n.curIdx]+n.off});
    if(r1!==n.curIdx)pts.push({x:VX[c1]+n.off,y:HY[r1]+n.off});
   }
  }else{
   const nr=closestRow(n.y+(endPt.y>=n.y?40:-40));
   pts.push({x:VX[n.curIdx]+n.off,y:HY[nr]+n.off});
   if(Math.random()<0.5){
    if(c1!==n.curIdx)pts.push({x:VX[c1]+n.off,y:HY[nr]+n.off});
    if(r1!==nr)pts.push({x:VX[c1]+n.off,y:HY[r1]+n.off});
   }else{
    if(r1!==nr)pts.push({x:VX[n.curIdx]+n.off,y:HY[r1]+n.off});
    if(c1!==n.curIdx)pts.push({x:VX[c1]+n.off,y:HY[r1]+n.off});
   }
  }
  pts.push({x:endPt.x,y:endPt.y});
 }
 n.waypoints=pts;
 n.target=goalTarget;
 n.endAxis=endPt.axis;
 n.endIdx=endPt.idx;
 n.state='walking';
}

const npcs=Array.from({length:52},(_,k)=>{
 const onH=k%5<3;
 const curAxis=onH?'h':'v';
 const curIdx=onH?(k%HY.length):(k%VX.length);
 const off=(Math.random()-.5)*28;
 const x=onH?(80+Math.random()*(W-160)):(VX[curIdx]+off);
 const y=onH?(HY[curIdx]+off):(80+Math.random()*1920);
 const profile=window.AvatarRenderer?window.AvatarRenderer.randomAvatarProfile():{};
 const n={
  x,y,curAxis,curIdx,off,
  facing:Math.random()<.5?-1:1,
  sp:34+Math.random()*28,
  t:Math.random()*6.28,
  profile,
  state:'walking',
  waypoints:[],
  target:null,
  timer:0,
  opacity:1
 };
 return n;
});

const npcSvg=(n,k)=>{
 const scale = 0.21;
 const innerSvg = window.AvatarRenderer ? window.AvatarRenderer.avatarInner(n.profile) : '';
 return `<g class="npc" data-k="${k}" transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})">
  <ellipse class="shadow" cx="0" cy="10" rx="12" ry="5" fill="rgba(0,0,0,.22)"/>
  <g class="npc-body" transform="translate(0, 10) scale(${n.facing * scale}, ${scale}) translate(-90, -226)">
   ${innerSvg}
  </g>
 </g>`;
};

const world=document.getElementById('world');
world.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns:xlink="http://www.w3.org/1999/xlink">
<defs>
<pattern id="cob" width="48" height="32" patternUnits="userSpaceOnUse"><rect width="48" height="32" fill="#d9cdb4"/>
<g fill="#e8decb" stroke="#c4b69a" stroke-width="1.5"><rect x="2" y="2" width="20" height="13" rx="5"/><rect x="26" y="2" width="20" height="13" rx="5"/><rect x="14" y="18" width="20" height="12" rx="5"/><rect x="-10" y="18" width="20" height="12" rx="5"/><rect x="38" y="18" width="20" height="12" rx="5"/></g></pattern>
<pattern id="shingle" width="16" height="10" patternUnits="userSpaceOnUse"><path d="M0 .5H16M0 5.5H16M8 .5V5.5M0 5.5V10M16 5.5V10" stroke="rgba(0,0,0,.14)" fill="none"/></pattern>
<radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
</defs>
<rect class="grass" width="${W}" height="${H}"/>
${parksSvg}
${ALL_BANDS.map(b=>`<rect x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" fill="#a89c80" stroke="#a89c80" stroke-width="8"/>`).join('')}
${ALL_BANDS.map(b=>`<rect x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" fill="url(#cob)"/>`).join('')}
${crosswalks}${trees}${benches}${houses.map(houseSvg).join('')}${lots.map(lotSvg).join('')}${lamps}
${npcs.map(npcSvg).join('')}
<g id="player">
  <ellipse class="shadow" cx="0" cy="10" rx="14" ry="5.5" fill="rgba(0,0,0,.28)"/>
  <circle cx="0" cy="2" r="15" fill="rgba(255,255,255,.26)"/>
  <g id="player-avatar-body" transform="translate(0, 10) scale(0.24) translate(-90, -226)"></g>
  <text id="player-nametag" x="0" y="-46" text-anchor="middle" font-size="11" font-weight="800" fill="#2b1b12" stroke="#fff" stroke-width="2.5" paint-order="stroke fill"></text>
</g></svg>`;

const $=id=>document.getElementById(id);
let playerProfile = null;
try { playerProfile = JSON.parse(localStorage.getItem('playerProfile')); } catch(e){}
if(!playerProfile) playerProfile = { avatar_skin_tone: 2, avatar_hair_style: 0, avatar_outfit: 0, avatar_outfit_color: '#5b8dd9' };

function updatePlayerAvatarVisual(p){
 if(p) playerProfile = p;
 const bodyEl = $('player-avatar-body');
 if(bodyEl && window.AvatarRenderer) {
  bodyEl.innerHTML = window.AvatarRenderer.avatarInner(playerProfile);
 }
}
updatePlayerAvatarVisual(playerProfile);

const els=world.querySelectorAll('.lot'),houseEls=world.querySelectorAll('.house'),playerEl=$('player'),hint=$('hint'),panel=$('panel'),view=$('view'),moneyEl=$('money');
els.forEach((el,i)=>{if(lots[i])lots[i].el=el});
houseEls.forEach((el,i)=>{if(houses[i])houses[i].el=el});
world.querySelectorAll('.npc').forEach((el,k)=>{
 if(npcs[k]){
  npcs[k].el=el;
  npcs[k].bodyEl=el.querySelector('.npc-body');
  if(k<10&&houses.length){
   const h=houses[(k*7)%houses.length];
   npcs[k].x=h.entryX;npcs[k].y=h.entryY;
   npcs[k].target=h;npcs[k].endAxis=h.roadAxis;npcs[k].endIdx=h.roadIdx;
   npcs[k].state='entering';setBuildingGlow(h,1);
  }else{
   pickNpcGoal(npcs[k]);
  }
 }
});
const MAX_ZOOM=2.0,ZOOM_STEP=0.15;
const player={x:1920,y:860},cam={x:0,y:0,z:1,tz:1},keys=new Set();
let near=-1,open=-1,manualPan=false,zoomAnchor=null,suppressLotClick=false,houseToastUntil=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const onBridge=px=>(px>=600&&px<=690)||(px>=1870&&px<=1970)||(px>=3150&&px<=3240);
const blocked=(px,py)=>
 lots.some(l=>px+R>l.x&&px-R<l.x+l.w&&py+R>l.y&&py-R<l.y+l.h)||
 houses.some(h=>px+R>h.bx&&px-R<h.bx+h.bw&&py+R>h.by&&py-R<h.by+h.bh)||
 (Math.hypot(px-435,py-572)<40)||
 (((px-3405)/96)**2+((py-1080)/70)**2<1)||
 (py+R>2090&&!onBridge(px));
function getMinZoom(){
 const vw=view.clientWidth||window.innerWidth,vh=view.clientHeight||(window.innerHeight-52);
 return clamp(Math.max(0.28,Math.max(vw/W,vh/H)),0.28,1);
}
const fitZoom=()=>getMinZoom();
function clampCam(x,y,z){
 const vw=view.clientWidth,vh=view.clientHeight,sw=W*z,sh=H*z;
 return{
  x:sw<=vw?(sw-vw)/2:clamp(x,0,sw-vw),
  y:sh<=vh?(sh-vh)/2:clamp(y,0,sh-vh)
 };
}
function updateZoomUi(){
 const minZ=getMinZoom();
 $('zoom-reset').textContent=Math.round(cam.tz*100)+'%';
 $('zoom-in').disabled=cam.tz>=MAX_ZOOM-0.001;
 $('zoom-out').disabled=cam.tz<=minZ+0.001;
}
function setTargetZoom(newZ,clientX,clientY){
 cam.tz=clamp(Math.round(newZ*100)/100,getMinZoom(),MAX_ZOOM);
 if(typeof clientX==='number'&&typeof clientY==='number'){
  const rect=view.getBoundingClientRect();
  zoomAnchor={ax:clientX-rect.left,ay:clientY-rect.top};
 }else{
  zoomAnchor=null;
 }
 updateZoomUi();
}
window.addEventListener('resize',()=>{
 const minZ=getMinZoom();
 if(cam.tz<minZ)cam.tz=minZ;
 if(cam.z<minZ)cam.z=minZ;
 updateZoomUi();
});
updateZoomUi();

/* biển hiệu trên nhà: tên cửa hàng nếu đã thuê */
function refreshSign(i,ds){
 const l=lots[i],d=(ds||loadDesigns())[l.code];
 const t=l.status==='mine'?(d&&d.shopName)||'CỦA BẠN':l.status==='owned'?'ĐÃ CÓ CHỦ':'CHO THUÊ';
 els[i].querySelector('.sgn').textContent=t.toLocaleUpperCase('vi-VN').slice(0,14);
}
lots.forEach((l,i)=>refreshSign(i,d0));

/* ---- vẽ mặt tiền (dùng cho panel và modal) ---- */
function defaultDecorFor(btId,btName){
 const k=ShopArt.resolveStyleKey(btId,btName);
 return ({1:'tea_table',2:'tea_table',3:'flower_cart',4:'mirror_rack',5:'flower_cart',6:'produce_crates'})[k]||'plants';
}
function defaultAwningStyleFor(btId,btName){
 const k=ShopArt.resolveStyleKey(btId,btName);
 return ({1:'fluted',2:'striped',3:'parapet',4:'parapet',5:'striped',6:'striped'})[k]||'parapet';
}
function renderShop(el,o){
 el.innerHTML=ShopArt.renderStorefrontSVG(o);
}
function updateFacadePreview(){
 const t=selectedBusinessType;
 if(!t){renderShop($('sceneP'),{empty:true,sign:'Cửa hàng của bạn'});return}
 const s=styleOf(t.id,t.name);
 renderShop($('sceneP'),{
  sign:t.name.toLocaleUpperCase('vi-VN').slice(0,26),
  facadeColor:s.body,
  awningColor:s.a1,
  awningStyle:defaultAwningStyleFor(t.id,t.name),
  decor:defaultDecorFor(t.id,t.name),
  lights:'lantern',
  businessTypeId:t.id,
  businessTypeName:t.name
 });
}

function fillTypeSelect(keep){
 const sel=$('business-type-select');
 sel.innerHTML='<option value="">– Chọn mô hình kinh doanh –</option>'+businessTypes.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
 if(keep)sel.value=keep;
}
function showPanel(i){
 open=i;const l=lots[i];
 $('pTitle').textContent=l.code+' – Mặt bằng '+l.code;
 $('pPrice').textContent=fmt(l.price)+' / tháng';$('pArea').textContent=l.area+' m²';$('pTraffic').textContent=l.traffic+'/100';
 $('pStatus').textContent=labels[l.status];$('statusPill').textContent=labels[l.status];
 const saved=loadDesigns();
 fillTypeSelect(saved[l.code]?String(saved[l.code].businessTypeId||''):'');
 selectedBusinessType=businessTypes.find(t=>String(t.id)===$('business-type-select').value)||null;
 $('business-type-note').textContent=selectedBusinessType?selectedBusinessType.description:'Chọn mô hình để xem trước mặt tiền phù hợp.';
 updateFacadePreview();
 const buy=$('buy');
 buy.disabled=l.status==='owned';
 buy.textContent=l.status==='available'?'Thuê mặt bằng ngay':l.status==='mine'?'Tùy chỉnh cửa hàng':labels[l.status];
 const mg=$('manage'),sid=(saved[l.code]||{}).shopId;mg.hidden=!(l.status==='mine'&&sid);
 if(sid)mg.href='business-management.html?shop_id='+sid;
 const en=$('enter');en.hidden=!(l.status==='mine'&&sid);if(sid)en.href='shop-counter.html?shop_id='+sid;
 $('msg').textContent='';
 panel.style.display='block';
}
function closePanel(){open=-1;panel.style.display='none'}
function updateMoney(){moneyEl.textContent=balance===null?'…':fmt(balance)}
async function refreshBalance(){
 try{balance=Number((await apiJson('get-balance.php')).data.balance);updateMoney()}
 catch(e){/* giữ nguyên số đang hiển thị, không tự đoán số dư (401 đã được apiJson chuyển về trang đăng nhập) */}}
$('close').addEventListener('click',closePanel);

$('business-type-select').addEventListener('change',ev=>{
 selectedBusinessType=businessTypes.find(t=>String(t.id)===ev.target.value)||null;
 $('business-type-note').textContent=selectedBusinessType?selectedBusinessType.description+' · Vốn tham khảo: '+fmt(Number(selectedBusinessType.required_capital||0)):'Chọn mô hình để xem trước mặt tiền phù hợp.';
 updateFacadePreview();
});

$('buy').addEventListener('click',async()=>{
 if(open<0)return;const l=lots[open];
 if(l.status==='mine'){const code=l.code;closePanel();openCustomizer(code,'');return}
 if(l.status!=='available')return;
 if(balance!==null&&balance<l.price){$('msg').textContent='Bạn không đủ vốn để thuê mặt bằng này.';return}
 const typeId=$('business-type-select').value;
 if(!typeId){$('msg').textContent='Hãy chọn mô hình kinh doanh trước khi thuê.';return}
 selectedBusinessType=businessTypes.find(t=>String(t.id)===String(typeId));
 const idx=open,buyBtn=$('buy');buyBtn.disabled=true;$('msg').textContent='Đang tạo cửa hàng...';
 let shop,rent;
 try{
  rent=(await apiJson('rent-property.php',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({property_id:l.id})})).data;
  balance=Number(rent.balance);updateMoney();
 }catch(err){$('msg').textContent='Không thể thuê mặt bằng: '+err.message;buyBtn.disabled=false;refreshBalance();return}
 try{
  shop=(await apiJson('create-shop.php',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({property_id:l.id,business_type_id:selectedBusinessType.id,name:selectedBusinessType.name})})).data;
 }catch(err){$('msg').textContent='Đã thuê mặt bằng nhưng chưa tạo được cửa hàng: '+err.message+'. Bấm lại để thử tiếp (không bị trừ tiền thuê lần 2).';buyBtn.disabled=false;return}
 buyBtn.disabled=false;
 /* tiền thuê đã được server trừ trong rent-property.php */
 l.status='mine';els[idx].setAttribute('class','lot mine'+(idx===near?' near':''));updateMoney();
 const s=styleOf(selectedBusinessType.id,selectedBusinessType.name),designs=loadDesigns();
 designs[l.code]=Object.assign({lotCode:l.code,propertyPrice:l.price,businessTypeId:selectedBusinessType.id,businessTypeName:selectedBusinessType.name,rented:true,shopId:shop.shop_id},buildDefaultDesign({businessTypeId:selectedBusinessType.id,businessTypeName:selectedBusinessType.name}));
 saveDesigns(designs);refreshSign(idx,designs);
 const code=l.code;closePanel();
 openCustomizer(code,'Đã thuê mặt bằng '+code+'. Bắt đầu tùy chỉnh cửa hàng!');
});

/* ---- modal tùy chỉnh cửa hàng (giao diện 3 cột cozy) ---- */
let cd=null,curCode=null,previewMode='front',tierTarget='auto';

function buildDefaultDesign(saved){
 const btId=saved.businessTypeId,btName=saved.businessTypeName;
 const s=styleOf(btId,btName);
 const pool=ShopArt.getItemKeys(btId,btName);
 return {
  shopName:saved.businessTypeName||'Cửa hàng của bạn',
  facadeColor:s.body,
  awningColor:s.a1,
  awningStyle:defaultAwningStyleFor(btId,btName),
  wallColor:ShopArt.WALL_SWATCHES[0].c,
  floorColor:ShopArt.FLOOR_SWATCHES[0].c,
  counterStyle:ShopArt.resolveStyleKey(btId,btName)===3?'bakery':'marble',
  shelfStyle:'open',
  counterHeight:50,
  shelfPos:45,
  decor:defaultDecorFor(btId,btName),
  lights:'lantern',
  signBadge:'open',
  plant:true,
  shelfGoods:[pool.slice(0,3),pool.slice(3,6),pool.slice(6,8)]
 };
}

function setPreviewMode(mode){
 previewMode=mode==='inside'?'inside':'front';
 $('sceneC').hidden=previewMode!=='front';
 $('room').hidden=previewMode!=='inside';
 $('view-front-btn').classList.toggle('active',previewMode==='front');
 $('view-inside-btn').classList.toggle('active',previewMode==='inside');
}

function setTab(t){
 document.querySelectorAll('.cz-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===t));
 document.querySelectorAll('#customizer .pane').forEach(p=>p.hidden=p.dataset.pane!==t);
 setPreviewMode(t==='inside'||t==='goods'?'inside':'front');
}

function renderShelfBar(){
 const styleKey=ShopArt.resolveStyleKey(cd.businessTypeId,cd.businessTypeName);
 const names=['Tầng trên','Tầng giữa','Tầng dưới'];
 let total=0;
 $('cz-shelf-rows').innerHTML=names.map((nm,ri)=>{
  const row=cd.shelfGoods[ri]||[];
  total+=row.length;
  const chips=row.map((it,ci)=>
   `<button type="button" class="cz-slot-chip" data-r="${ri}" data-c="${ci}" title="Bấm để gỡ">${ShopArt.renderItemSVG(it,22,styleKey)}</button>`
  ).join('');
  return `<div class="cz-shelf-tier">
   <span class="cz-shelf-tier-label">${nm} (${row.length}/3)</span>
   <div class="cz-shelf-slots">${chips||'<span class="cz-slot-empty">Trống</span>'}</div>
  </div>`;
 }).join('');
 $('cz-placed-count').textContent=total+'/9 món';
 document.querySelectorAll('.cz-slot-chip').forEach(btn=>btn.onclick=()=>{
  const r=Number(btn.dataset.r),c=Number(btn.dataset.c);
  if(cd.shelfGoods[r]){cd.shelfGoods[r].splice(c,1);drawC()}
 });
}

function renderCatalogGrid(){
 const styleKey=ShopArt.resolveStyleKey(cd.businessTypeId,cd.businessTypeName);
 const pool=ShopArt.getItemKeys(cd.businessTypeId,cd.businessTypeName);
 const counts={};
 (cd.shelfGoods||[]).forEach(r=>(r||[]).forEach(k=>{counts[k]=(counts[k]||0)+1}));
 $('goods-grid').innerHTML=pool.map(k=>{
  const item=ShopArt.ITEMS[k];
  const cnt=counts[k]||0;
  return `<button type="button" class="cz-item-tile${cnt?' is-placed':''}" data-item="${k}" title="Thêm ${item.label} lên kệ">
   ${cnt?`<i class="cz-count">${cnt}</i>`:''}
   ${ShopArt.renderItemSVG(k,46,styleKey)}
   <span>${item.label}</span>
  </button>`;
 }).join('');
 document.querySelectorAll('#goods-grid .cz-item-tile').forEach(btn=>btn.onclick=()=>{
  const key=btn.dataset.item;
  let r=-1;
  if(tierTarget==='auto'){
   r=cd.shelfGoods.findIndex(a=>a.length<3);
  }else{
   const t=Number(tierTarget);
   if(cd.shelfGoods[t]&&cd.shelfGoods[t].length<3)r=t;
  }
  if(r<0){
   $('customizer-message').textContent='⚠️ Tầng kệ đã đầy (tối đa 3 món/tầng). Chạm món ở kệ để gỡ bớt.';
   return;
  }
  cd.shelfGoods[r].push(key);
  $('customizer-message').textContent='';
  drawC();
 });
}

function drawC(){
 if(!cd)return;
 renderShop($('sceneC'),{
  sign:(cd.shopName||'Cửa hàng của bạn').toLocaleUpperCase('vi-VN'),
  facadeColor:cd.facadeColor,
  awningColor:cd.awningColor,
  awningStyle:cd.awningStyle,
  decor:cd.decor,
  lights:cd.lights,
  signBadge:cd.signBadge,
  shelfGoods:cd.shelfGoods,
  businessTypeId:cd.businessTypeId,
  businessTypeName:cd.businessTypeName
 });
 $('room').innerHTML=ShopArt.renderInteriorSVG({
  wallColor:cd.wallColor,
  floorColor:cd.floorColor,
  counterStyle:cd.counterStyle,
  counterHeight:cd.counterHeight,
  shelfStyle:cd.shelfStyle,
  shelfPos:cd.shelfPos,
  shelfGoods:cd.shelfGoods,
  plant:cd.plant,
  lights:cd.lights,
  businessTypeId:cd.businessTypeId,
  businessTypeName:cd.businessTypeName
 });

 $('name-len').textContent=(cd.shopName||'').length+'/32';
 $('ch-val').textContent=cd.counterHeight+'%';
 $('sh-val').textContent=cd.shelfPos+'%';
 $('cz-wallet-val').textContent=balance===null?'…':fmt(balance);

 document.querySelectorAll('#facade-swatches .cz-swatch').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===cd.facadeColor));
 document.querySelectorAll('#awning-swatches .cz-swatch').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===cd.awningColor));
 document.querySelectorAll('#floor-swatches .cz-swatch').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===cd.floorColor));
 document.querySelectorAll('#wall-swatches .cz-swatch').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===cd.wallColor));
 document.querySelectorAll('#awning-style-grid .cz-thumb-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.awningStyle));
 document.querySelectorAll('#counter-style-grid .cz-thumb-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.counterStyle));
 document.querySelectorAll('#shelf-style-grid .cz-thumb-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.shelfStyle));
 document.querySelectorAll('#decor-opts .cz-pill-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.decor));
 document.querySelectorAll('#light-opts .cz-pill-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.lights));
 document.querySelectorAll('#badge-opts .cz-pill-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===cd.signBadge));
 document.querySelectorAll('#tier-target-grid .cz-pill-btn').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tier===tierTarget));
 $('plant-on-btn').setAttribute('aria-pressed',!!cd.plant);
 $('plant-off-btn').setAttribute('aria-pressed',!cd.plant);

 renderShelfBar();
 renderCatalogGrid();
}

function openCustomizer(code,msg){
 const saved=loadDesigns()[code];if(!saved)return;
 curCode=code;
 const defaults=buildDefaultDesign(saved);
 const merged=Object.assign({},defaults,saved);
 if(!Array.isArray(merged.shelfGoods)||merged.shelfGoods.length!==3){
  merged.shelfGoods=defaults.shelfGoods;
 }else{
  merged.shelfGoods=merged.shelfGoods.map(r=>Array.isArray(r)?r.slice(0,3):[]);
 }
 // Tương thích dữ liệu cũ: lights từng là decor='lights'
 if(saved.decor==='lights'&&!saved.lights){merged.lights='fairy';merged.decor=defaults.decor}
 cd=merged;
 $('customizer-title').textContent='Tùy chỉnh '+(cd.shopName||'cửa hàng');
 $('shop-name-custom').value=cd.shopName||'';
 $('ch').value=cd.counterHeight;$('sh').value=cd.shelfPos;
 $('customizer-message').textContent=msg||'';
 $('customizer').style.display='block';
 setTab('front');drawC();
}

/* Khởi tạo các bộ chọn giao diện */
$('facade-swatches').innerHTML=ShopArt.FACADE_SWATCHES.map(x=>`<button type="button" class="cz-swatch" data-c="${x.c}" style="background:${x.c}" title="${x.n}" aria-label="${x.n}"></button>`).join('');
$('awning-swatches').innerHTML=ShopArt.AWNING_SWATCHES.map(x=>`<button type="button" class="cz-swatch" data-c="${x.c}" style="background:${x.c}" title="${x.n}" aria-label="${x.n}"></button>`).join('');
$('floor-swatches').innerHTML=ShopArt.FLOOR_SWATCHES.map(x=>`<button type="button" class="cz-swatch" data-c="${x.c}" style="background:${x.c}" title="${x.n}" aria-label="${x.n}"></button>`).join('');
$('wall-swatches').innerHTML=ShopArt.WALL_SWATCHES.map(x=>`<button type="button" class="cz-swatch" data-c="${x.c}" style="background:${x.c}" title="${x.n}" aria-label="${x.n}"></button>`).join('');
$('awning-style-grid').innerHTML=ShopArt.AWNING_STYLES.map(x=>`<button type="button" class="cz-thumb-btn" data-k="${x.id}" aria-pressed="false">${ShopArt.awningThumbSVG(x.id)}<span>${x.name}</span></button>`).join('');
$('counter-style-grid').innerHTML=ShopArt.COUNTER_STYLES.map(x=>`<button type="button" class="cz-thumb-btn" data-k="${x.id}" aria-pressed="false">${ShopArt.counterThumbSVG(x.id)}<span>${x.name}</span></button>`).join('');
$('shelf-style-grid').innerHTML=ShopArt.SHELF_STYLES.map(x=>`<button type="button" class="cz-thumb-btn" data-k="${x.id}" aria-pressed="false">${ShopArt.shelfThumbSVG(x.id)}<span>${x.name}</span></button>`).join('');
$('decor-opts').innerHTML=ShopArt.SIDEWALK_PROPS.map(x=>`<button type="button" class="cz-pill-btn" data-k="${x.id}" aria-pressed="false">${x.name}</button>`).join('');
$('light-opts').innerHTML=ShopArt.LIGHT_MODES.map(x=>`<button type="button" class="cz-pill-btn" data-k="${x.id}" aria-pressed="false">${x.name}</button>`).join('');
$('badge-opts').innerHTML=ShopArt.SIGN_BADGES.map(x=>`<button type="button" class="cz-pill-btn" data-k="${x.id}" aria-pressed="false">${x.name}</button>`).join('');

document.querySelectorAll('.cz-tab').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
$('view-front-btn').addEventListener('click',()=>setPreviewMode('front'));
$('view-inside-btn').addEventListener('click',()=>setPreviewMode('inside'));
document.querySelectorAll('#facade-swatches .cz-swatch').forEach(b=>b.addEventListener('click',()=>{cd.facadeColor=b.dataset.c;drawC()}));
document.querySelectorAll('#awning-swatches .cz-swatch').forEach(b=>b.addEventListener('click',()=>{cd.awningColor=b.dataset.c;drawC()}));
document.querySelectorAll('#floor-swatches .cz-swatch').forEach(b=>b.addEventListener('click',()=>{cd.floorColor=b.dataset.c;drawC()}));
document.querySelectorAll('#wall-swatches .cz-swatch').forEach(b=>b.addEventListener('click',()=>{cd.wallColor=b.dataset.c;drawC()}));
document.querySelectorAll('#awning-style-grid .cz-thumb-btn').forEach(b=>b.addEventListener('click',()=>{cd.awningStyle=b.dataset.k;drawC()}));
document.querySelectorAll('#counter-style-grid .cz-thumb-btn').forEach(b=>b.addEventListener('click',()=>{cd.counterStyle=b.dataset.k;drawC()}));
document.querySelectorAll('#shelf-style-grid .cz-thumb-btn').forEach(b=>b.addEventListener('click',()=>{cd.shelfStyle=b.dataset.k;drawC()}));
document.querySelectorAll('#decor-opts .cz-pill-btn').forEach(b=>b.addEventListener('click',()=>{cd.decor=b.dataset.k;drawC()}));
document.querySelectorAll('#light-opts .cz-pill-btn').forEach(b=>b.addEventListener('click',()=>{cd.lights=b.dataset.k;drawC()}));
document.querySelectorAll('#badge-opts .cz-pill-btn').forEach(b=>b.addEventListener('click',()=>{cd.signBadge=b.dataset.k;drawC()}));
document.querySelectorAll('#tier-target-grid .cz-pill-btn').forEach(b=>b.addEventListener('click',()=>{tierTarget=b.dataset.tier;drawC()}));
$('shop-name-custom').addEventListener('input',e=>{cd.shopName=e.target.value;drawC()});
$('ch').addEventListener('input',e=>{cd.counterHeight=+e.target.value;drawC()});
$('sh').addEventListener('input',e=>{cd.shelfPos=+e.target.value;drawC()});
$('plant-on-btn').addEventListener('click',()=>{cd.plant=true;drawC()});
$('plant-off-btn').addEventListener('click',()=>{cd.plant=false;drawC()});
const clearShelfFn=()=>{cd.shelfGoods=[[],[],[]];$('customizer-message').textContent='Đã dọn sạch kệ.';drawC()};
$('clear-shelf').addEventListener('click',clearShelfFn);
$('clear-shelf-2').addEventListener('click',clearShelfFn);
$('auto-fill-shelf').addEventListener('click',()=>{
 const pool=ShopArt.getItemKeys(cd.businessTypeId,cd.businessTypeName);
 cd.shelfGoods=[pool.slice(0,3),pool.slice(3,6),pool.slice(5,8)];
 $('customizer-message').textContent='✨ Đã xếp gợi ý hàng hóa đẹp mắt lên kệ!';
 drawC();
});
$('reset-design').addEventListener('click',()=>{
 if(!curCode)return;
 const saved=loadDesigns()[curCode]||cd;
 const keepName=cd.shopName;
 cd=Object.assign({},saved,buildDefaultDesign(saved),{shopName:keepName});
 $('ch').value=cd.counterHeight;$('sh').value=cd.shelfPos;
 $('customizer-message').textContent='Đã đặt lại thiết kế mặc định.';
 drawC();
});
$('save-design').addEventListener('click',async()=>{
 const designs=loadDesigns();if(!curCode||!designs[curCode])return;
 cd.shopName=(cd.shopName||'').trim()||'Cửa hàng của bạn';
 designs[curCode]=Object.assign(designs[curCode],cd,{designSaved:true});saveDesigns(designs);
 const li=lots.findIndex(x=>x.code===curCode);if(li>=0)refreshSign(li,designs);
 $('customizer-title').textContent='Tùy chỉnh '+cd.shopName;
 $('customizer-message').textContent='Đang lưu...';
 // Đồng bộ tên cửa hàng lên DB nếu có shop_id
 const shopId=designs[curCode]?.shopId;
 if(shopId){
  try{
   await apiJson('update-shop-name.php',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({shop_id:shopId,name:cd.shopName})});
   $('customizer-message').textContent='✅ Đã lưu thiết kế và cập nhật tên cửa hàng!';
  }catch(e){
   $('customizer-message').textContent='⚠️ Lưu thiết kế thành công nhưng chưa đồng bộ tên lên server: '+e.message;
  }
 }else{
  $('customizer-message').textContent='Đã lưu thiết kế trên trình duyệt.';
 }
});

const closeC=()=>$('customizer').style.display='none';
$('customizer-close').addEventListener('click',closeC);$('cancel-design').addEventListener('click',closeC);

/* ---- điều khiển & vòng lặp game ---- */
world.addEventListener('click',ev=>{
 if(suppressLotClick){suppressLotClick=false;return}
 const g=ev.target.closest('.lot');if(g){showPanel(Number(g.dataset.i));return}
 const h=ev.target.closest('.house');
 if(h){
  const hi=Number(h.dataset.hi),house=houses[hi];
  hint.textContent='🏠 Nhà dân '+(house?house.id:'')+' · Khu dân cư Phố Startup (chỉ để ở, không cho thuê)';
  hint.style.display='block';
  houseToastUntil=performance.now()+2600;
 }
});
$('zoom-in').addEventListener('click',()=>setTargetZoom(cam.tz+ZOOM_STEP));
$('zoom-out').addEventListener('click',()=>setTargetZoom(cam.tz-ZOOM_STEP));
$('zoom-reset').addEventListener('click',()=>{manualPan=false;setTargetZoom(1)});
$('zoom-fit').addEventListener('click',()=>{manualPan=false;setTargetZoom(fitZoom())});

view.addEventListener('wheel',ev=>{
 ev.preventDefault();
 const factor=ev.deltaY<0?1.12:1/1.12;
 manualPan=true;
 setTargetZoom(cam.tz*factor,ev.clientX,ev.clientY);
},{passive:false});

const activePointers=new Map();
let dragState=null,pinchState=null;
view.addEventListener('pointerdown',ev=>{
 if(ev.button!==0&&ev.pointerType==='mouse')return;
 activePointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
 if(activePointers.size===1){
  dragState={id:ev.pointerId,sx:ev.clientX,sy:ev.clientY,cx:cam.x,cy:cam.y,moved:false};
  pinchState=null;
 }else if(activePointers.size===2){
  const pts=[...activePointers.values()];
  dragState=null;
  pinchState={dist:Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y)||1,tz:cam.tz};
 }
});
window.addEventListener('pointermove',ev=>{
 if(!activePointers.has(ev.pointerId))return;
 activePointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
 if(activePointers.size===2&&pinchState){
  const pts=[...activePointers.values()];
  const dist=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y)||1;
  const cx=(pts[0].x+pts[1].x)/2,cy=(pts[0].y+pts[1].y)/2;
  manualPan=true;
  setTargetZoom(pinchState.tz*(dist/pinchState.dist),cx,cy);
  return;
 }
 if(dragState&&dragState.id===ev.pointerId){
  const dx=ev.clientX-dragState.sx,dy=ev.clientY-dragState.sy;
  if(!dragState.moved&&Math.hypot(dx,dy)>5){
   dragState.moved=true;manualPan=true;view.classList.add('dragging');
  }
  if(dragState.moved){
   const next=clampCam(dragState.cx-dx,dragState.cy-dy,cam.z);
   cam.x=next.x;cam.y=next.y;
  }
 }
});
const endPointer=ev=>{
 if(dragState&&dragState.id===ev.pointerId){
  if(dragState.moved)suppressLotClick=true;
  dragState=null;view.classList.remove('dragging');
 }
 activePointers.delete(ev.pointerId);
 if(activePointers.size<2)pinchState=null;
};
window.addEventListener('pointerup',endPointer);
window.addEventListener('pointercancel',endPointer);

window.addEventListener('keydown',ev=>{
 if(/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName))return; /* gõ tên cửa hàng không làm nhân vật di chuyển */
 const k=ev.key.toLowerCase();
 if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))ev.preventDefault();
 if(k==='e'&&near>=0&&$('customizer').style.display!=='block')showPanel(near);
 if(k==='escape'){closePanel();closeC()}
 if(ev.key==='+'||ev.key==='='){ev.preventDefault();setTargetZoom(cam.tz+ZOOM_STEP)}
 if(ev.key==='-'||ev.key==='_'){ev.preventDefault();setTargetZoom(cam.tz-ZOOM_STEP)}
 if(ev.key==='0'){ev.preventDefault();manualPan=false;setTargetZoom(1)}
 keys.add(k);
});
window.addEventListener('keyup',ev=>keys.delete(ev.key.toLowerCase()));
window.addEventListener('blur',()=>keys.clear());

let playerFacing = 1, playerWalkTimer = 0;
function step(dt){
 let dx=0,dy=0;
 if(keys.has('a')||keys.has('arrowleft'))dx-=1;if(keys.has('d')||keys.has('arrowright'))dx+=1;
 if(keys.has('w')||keys.has('arrowup'))dy-=1;if(keys.has('s')||keys.has('arrowdown'))dy+=1;
 if(dx&&dy){dx*=Math.SQRT1_2;dy*=Math.SQRT1_2}
 const nx=clamp(player.x+dx*SPEED*dt,R,W-R);if(!blocked(nx,player.y))player.x=nx;
 const ny=clamp(player.y+dy*SPEED*dt,R,H-R);if(!blocked(player.x,ny))player.y=ny;

 if(dx > 0) playerFacing = 1;
 else if(dx < 0) playerFacing = -1;

 if(dx||dy){
  manualPan=false;
  playerWalkTimer += dt * 14;
 } else {
  playerWalkTimer = 0;
 }
 const bob = (dx || dy) ? Math.abs(Math.sin(playerWalkTimer)) * 2.5 : 0;
 const bodyEl = $('player-avatar-body');
 if(bodyEl) {
  bodyEl.setAttribute('transform', `translate(0, ${(10 - bob).toFixed(1)}) scale(${(playerFacing * 0.24).toFixed(3)}, 0.24) translate(-90, -226)`);
 }
}
/* người đi bộ: dạo phố theo ngã tư và có thể đi vào nhà dân / cửa hàng */
function moveToward(n,tx,ty,dt){
 const dx=tx-n.x,dy=ty-n.y,dist=Math.hypot(dx,dy);
 if(Math.abs(dx)>0.5)n.facing=dx>=0?1:-1;
 if(dist<=n.sp*dt){
  n.x=tx;n.y=ty;
  return true;
 }
 n.x+=dx/dist*n.sp*dt;
 n.y+=dy/dist*n.sp*dt;
 n.t+=dt*n.sp*0.24;
 return false;
}
function stepNpcs(dt){
 npcs.forEach(n=>{
  if(n.state==='inside'){
   n.timer-=dt;
   if(n.timer<=0){
    n.state='exiting';
    n.opacity=1;
    if(n.el)n.el.style.opacity='1';
   }
   return;
  }
  if(n.state==='entering'){
   if(moveToward(n,n.target.doorX,n.target.doorY,dt)){
    n.state='inside';
    n.timer=3.5+Math.random()*6.5;
    n.opacity=0;
    if(n.el)n.el.style.opacity='0';
   }
  }else if(n.state==='exiting'){
   if(moveToward(n,n.target.entryX,n.target.entryY,dt)){
    setBuildingGlow(n.target,-1);
    n.curAxis=n.endAxis;
    n.curIdx=n.endIdx;
    pickNpcGoal(n);
   }
  }else{
   if(!n.waypoints.length){
    if(n.target){
     n.state='entering';
     setBuildingGlow(n.target,1);
    }else{
     n.curAxis=n.endAxis;n.curIdx=n.endIdx;
     pickNpcGoal(n);
    }
   }else{
    const wp=n.waypoints[0];
    if(moveToward(n,wp.x,wp.y,dt)){
     n.waypoints.shift();
     if(!n.waypoints.length){
      if(n.target){
       n.state='entering';
       setBuildingGlow(n.target,1);
      }else{
       n.curAxis=n.endAxis;n.curIdx=n.endIdx;
       pickNpcGoal(n);
      }
     }
    }
   }
  }
  const bob=Math.abs(Math.sin(n.t*3.2))*2.2;
  if(n.el){
   n.el.setAttribute('transform',`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`);
  }
  if(n.bodyEl){
   n.bodyEl.setAttribute('transform',`translate(0, ${(10 - bob).toFixed(1)}) scale(${(n.facing * 0.21).toFixed(3)}, 0.21) translate(-90, -226)`);
  }
 });
}
function updateNear(){
 let best=-1,bestD=70;
 lots.forEach((l,i)=>{const p=doorPoint(l),d=Math.hypot(player.x-p.x,player.y-p.y);if(d<bestD){best=i;bestD=d}});
 if(best!==near){if(near>=0)els[near].classList.remove('near');if(best>=0)els[best].classList.add('near');near=best}
 if(near>=0){hint.textContent='Nhấn E để xem mặt bằng '+lots[near].code;hint.style.display='block';houseToastUntil=0;}
 else if(performance.now()<houseToastUntil){hint.style.display='block';}
 else hint.style.display='none';
}
function follow(dt,snap){
 const vw=view.clientWidth,vh=view.clientHeight;
 const zf=snap?1:Math.min(1,dt*12),prevZ=cam.z;
 cam.z+=(cam.tz-cam.z)*zf;
 if(Math.abs(cam.tz-cam.z)<0.0005)cam.z=cam.tz;
 if(manualPan){
  if(cam.z!==prevZ){
   const ax=zoomAnchor?zoomAnchor.ax:vw/2,ay=zoomAnchor?zoomAnchor.ay:vh/2;
   const wx=(cam.x+ax)/prevZ,wy=(cam.y+ay)/prevZ;
   const next=clampCam(wx*cam.z-ax,wy*cam.z-ay,cam.z);
   cam.x=next.x;cam.y=next.y;
  }else{
   const next=clampCam(cam.x,cam.y,cam.z);
   cam.x=next.x;cam.y=next.y;
  }
 }else{
  const sw=W*cam.z,sh=H*cam.z;
  const tx=sw<=vw?(sw-vw)/2:clamp(player.x*cam.z-vw/2,0,sw-vw),ty=sh<=vh?(sh-vh)/2:clamp(player.y*cam.z-vh/2,0,sh-vh);
  const f=snap?1:Math.min(1,dt*8);cam.x+=(tx-cam.x)*f;cam.y+=(ty-cam.y)*f;
 }
 world.style.transform=`translate(${-cam.x.toFixed(2)}px, ${-cam.y.toFixed(2)}px) scale(${cam.z.toFixed(4)})`;
}
let last=performance.now();
function frame(now){
 const dt=Math.min(0.05,(now-last)/1000);last=now;
 step(dt);stepNpcs(dt);playerEl.setAttribute('transform',`translate(${player.x.toFixed(1)} ${player.y.toFixed(1)})`);
 updateNear();follow(dt,false);requestAnimationFrame(frame);
}

fetch('api/business-types.php').then(r=>r.json()).then(data=>{
 if(data&&data.success&&data.data&&Array.isArray(data.data.business_types)&&data.data.business_types.length){
  businessTypes=data.data.business_types;
  if(open>=0)fillTypeSelect($('business-type-select').value);
 }
}).catch(()=>{});

updateMoney();refreshBalance();window.addEventListener('focus',refreshBalance);updateFacadePreview();
// Bước 1: Lấy tất cả mặt bằng đã có người thuê (is_mine = true/false) để tô màu đúng
// Khớp theo ID (lotIndexOf), không dùng property_id - 1. ID lạ (không có trên bản đồ) bị bỏ qua.
apiJson('get-occupied-properties.php').then(res=>{
 const designs=loadDesigns();
 res.data.properties.forEach(p=>{
  const i=lotIndexOf(p.property_id);if(i===undefined)return;
  const l=lots[i];
  l.status=p.is_mine?'mine':'owned';
  els[i].setAttribute('class','lot '+l.status+(i===near?' near':''));
  refreshSign(i,designs);
 });
}).catch(()=>{});

// Bước 2: Lấy thông tin chi tiết cửa hàng của chính người chơi (shop_id, business_type, v.v.)
// Cũng khớp theo ID: lot.id === shop.property_id.
apiJson('get-shops.php').then(res=>{
 const designs=loadDesigns(),activeCodes=new Set();let changed=false;
 res.data.shops.forEach(s=>{
  const i=lotIndexOf(s.property_id);if(i===undefined)return;
  const l=lots[i];
  activeCodes.add(l.code);
  l.status='mine'; // khẳng định lại
  const d=designs[l.code]||(designs[l.code]=Object.assign({lotCode:l.code,propertyPrice:l.price,businessTypeId:Number(s.business_type_id),businessTypeName:s.business_type_name},buildDefaultDesign({businessTypeId:Number(s.business_type_id),businessTypeName:s.business_type_name})));
  Object.assign(d,{rented:true,shopId:Number(s.shop_id),businessTypeId:Number(s.business_type_id),businessTypeName:s.business_type_name});
  if(!d.shopName)d.shopName=s.name;
  changed=true;
  els[i].setAttribute('class','lot mine'+(i===near?' near':''));
  refreshSign(i,designs);
 });
 Object.keys(designs).forEach(code=>{if(!activeCodes.has(code)){delete designs[code];changed=true;}});
 if(changed)saveDesigns(designs);
}).catch(()=>{});
playerEl.setAttribute('transform',`translate(${player.x} ${player.y})`);
follow(0,true);requestAnimationFrame(frame);

/* ---- đăng xuất ---- */
async function doLogout(){
 try{await fetch('api/auth/logout.php',{method:'POST'})}catch(e){}
 goLogin();
}

/* ---- hiển thị tên người dùng trên HUD, nametag và cập nhật avatar ---- */
fetch('api/auth/me.php').then(r=>{
 if(r.status===401){goLogin();return null}
 return r.json();
}).then(d=>{
 if(!d)return;
 if(!d.success){goLogin();return}
 const p = d.data.profile;
 const pName = (p?.display_name)||d.data.username;
 const el=document.getElementById('hud-username');
 if(el)el.textContent=pName;
 const tag=$('player-nametag');
 if(tag)tag.textContent=pName;
 if(p){
  localStorage.setItem('playerProfile', JSON.stringify(p));
  updatePlayerAvatarVisual(p);
 }
}).catch(()=>{});
</script>
</body>
</html>
