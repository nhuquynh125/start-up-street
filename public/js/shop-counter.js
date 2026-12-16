// public/js/shop-counter.js — Trải nghiệm phục vụ khách trực tiếp tại quầy (chờ tối đa 5 phút)
(function () {
  'use strict';

  const SHOP_ID = Number(new URLSearchParams(location.search).get('shop_id')) || null;
  const POLL_MS = 3500;
  const MAX_WAIT_SEC = 300; // 5 phút tối đa

  const $ = id => document.getElementById(id);
  const vnd = n => Math.round(Number(n || 0)).toLocaleString('vi-VN') + 'đ';
  const norm = s => String(s || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const PE = [
    [/tra sua/, '🧋'], [/tra dao/, '🍑'], [/matcha/, '🍵'], [/ca phe/, '☕'], [/bun bo|mi goi/, '🍜'],
    [/com/, '🍗'], [/banh trang/, '🥟'], [/nuoc ngot/, '🥤'], [/banh mi/, '🥖'], [/banh kem/, '🎂'],
    [/croissant/, '🥐'], [/cookie/, '🍪'], [/\bao /, '👕'], [/quan/, '👖'], [/vay/, '👗'],
    [/non/, '👒'], [/hoa hong/, '🌹'], [/huong duong/, '🌻'], [/chau cay/, '🪴'], [/hop qua/, '🎁'],
    [/gao/, '🍚'], [/dau an/, '🫒'], [/nuoc suoi/, '💧']
  ];
  const pEmoji = (n, dbEmoji) => {
    if (dbEmoji) return dbEmoji;
    const k = norm(n);
    const p = PE.find(x => x[0].test(k));
    return p ? p[1] : '📦';
  };

  // Cấu hình giao diện bàn pha chế/chế biến cho đủ 6 loại hình (khớp lib/shop_simulation.php)
  const BIZ_UI = {
    1: {
      badge: '🧋 Trà sữa & đồ uống',
      stationTitle: 'QUẦY ĐỒ UỐNG',
      prepTitle: 'PHA LY',
      toppingTitle: 'KHAY TOPPING',
      sizeLabels: { M: 'Ly M (Chuẩn)', L: 'Ly L (+25%)' },
      level1Title: 'Độ ngọt',
      level2Title: 'Lượng đá',
      level1: ['100% đường', '70% đường', '50% đường', '30% đường'],
      level2: ['Đá vừa', 'Ít đá', 'Không đá'],
      toppings: [
        { name: 'Trân châu đen', icon: '⚫' },
        { name: 'Trân châu trắng', icon: '⚪' },
        { name: 'Thạch dừa', icon: '🟩' },
        { name: 'Pudding trứng', icon: '🍮' },
        { name: 'Kem cheese', icon: '🧀' },
        { name: 'Không topping', icon: '✨' }
      ],
      craftMode: 'drink'
    },
    2: {
      badge: '🍜 Quán ăn nhỏ',
      stationTitle: 'QUẦY MÓN NÓNG',
      prepTitle: 'RA MÓN',
      toppingTitle: 'MÓN ĂN KÈM',
      sizeLabels: { M: 'Phần thường', L: 'Đặc biệt (+25%)' },
      level1Title: 'Độ cay',
      level2Title: 'Hình thức',
      level1: ['Không cay', 'Cay vừa', 'Cay nhiều'],
      level2: ['Ăn tại quán', 'Mang về'],
      toppings: [
        { name: 'Trứng ốp la', icon: '🍳' },
        { name: 'Chả thêm', icon: '🍖' },
        { name: 'Rau dưa thêm', icon: '🥬' },
        { name: 'Hành phi', icon: '🧅' },
        { name: 'Nước mắm ớt', icon: '🌶️' },
        { name: 'Nguyên bản', icon: '✨' }
      ],
      craftMode: 'food'
    },
    3: {
      badge: '🥐 Tiệm bánh',
      stationTitle: 'TỦ BÁNH TƯƠI',
      prepTitle: 'TRANG TRÍ & GÓI',
      toppingTitle: 'PHỦ KEM & HẠT',
      sizeLabels: { M: 'Phần 1 cái', L: 'Hộp đôi (+25%)' },
      level1Title: 'Độ nướng',
      level2Title: 'Đóng gói',
      level1: ['Nướng mềm', 'Nướng giòn'],
      level2: ['Túi giấy', 'Hộp quà'],
      toppings: [
        { name: 'Kem tươi', icon: '🍦' },
        { name: 'Sốt socola', icon: '🍫' },
        { name: 'Hạnh nhân lát', icon: '🥜' },
        { name: 'Mứt dâu', icon: '🍓' },
        { name: 'Đường bột', icon: '❄️' },
        { name: 'Nguyên vị', icon: '✨' }
      ],
      craftMode: 'bakery'
    },
    4: {
      badge: '👗 Shop quần áo',
      stationTitle: 'KỆ THỜI TRANG',
      prepTitle: 'CHUẨN BỊ ĐỒ',
      toppingTitle: 'PHỤ KIỆN & GÓI',
      sizeLabels: { M: 'Size M', L: 'Size L (+25%)' },
      level1Title: 'Cách xếp',
      level2Title: 'Mục đích',
      level1: ['Gấp gọn', 'Treo móc'],
      level2: ['Mặc ngay', 'Quà tặng'],
      toppings: [
        { name: 'Gói quà nơ', icon: '🎀' },
        { name: 'Túi canvas', icon: '👜' },
        { name: 'Thiệp cảm ơn', icon: '💌' },
        { name: 'Kẹp tag', icon: '🏷️' },
        { name: 'Móc áo kèm', icon: '🪝' },
        { name: 'Túi thường', icon: '🛍️' }
      ],
      craftMode: 'fashion'
    },
    5: {
      badge: '🌷 Tiệm hoa',
      stationTitle: 'VƯỜN HOA TƯƠI',
      prepTitle: 'BÓ HOA',
      toppingTitle: 'GIẤY GÓI & NƠ',
      sizeLabels: { M: 'Bó vừa', L: 'Bó lớn (+25%)' },
      level1Title: 'Bảo quản',
      level2Title: 'Hoàn thiện',
      level1: ['Xịt dưỡng ẩm', 'Giữ khô ráo'],
      level2: ['Thắt nơ', 'Túi kính'],
      toppings: [
        { name: 'Ruy băng đỏ', icon: '🎀' },
        { name: 'Giấy Kraft', icon: '📜' },
        { name: 'Giấy pastel', icon: '🩷' },
        { name: 'Hoa baby kèm', icon: '🌼' },
        { name: 'Thiệp chúc', icon: '💌' },
        { name: 'Bó mộc', icon: '🌿' }
      ],
      craftMode: 'flower'
    },
    6: {
      badge: '🛒 Tạp hóa nhỏ',
      stationTitle: 'KỆ HÀNG HÓA',
      prepTitle: 'SOẠN ĐƠN',
      toppingTitle: 'ĐÓNG TÚI',
      sizeLabels: { M: 'Gói lẻ', L: 'Combo tiết kiệm (+25%)' },
      level1Title: 'Đóng gói',
      level2Title: 'Giao nhận',
      level1: ['Đóng 1 túi', 'Chia 2 túi'],
      level2: ['Tiêu chuẩn', 'Giao nhanh'],
      toppings: [
        { name: 'Túi sinh học', icon: '🛍️' },
        { name: 'Bọc chống sốc', icon: '📦' },
        { name: 'Hóa đơn giấy', icon: '🧾' },
        { name: 'Đóng thùng', icon: '📥' },
        { name: 'Kiểm hạn dùng', icon: '✅' },
        { name: 'Không túi', icon: '✨' }
      ],
      craftMode: 'grocery'
    }
  };

  // Màu sắc đồ uống/sản phẩm sinh động trên ly/khay
  function drinkColor(name) {
    const n = norm(name);
    if (/matcha|luc tra/.test(n)) return '#76b85a';
    if (/tra dao|cam|thai/.test(n)) return '#e5884a';
    if (/ca phe/.test(n)) return '#6f432b';
    if (/hong tra|dau/.test(n)) return '#c9534e';
    return '#d8a46c';
  }

  // Âm thanh Web Audio API nhẹ nhàng
  let soundOn = true;
  let audioCtx = null;
  function playTone(type) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      if (type === 'tap') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now); osc.stop(now + 0.08);
      } else if (type === 'pour') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now); osc.stop(now + 0.17);
      } else if (type === 'cash') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        osc.frequency.setValueAtTime(1174, now + 0.16);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now); osc.stop(now + 0.35);
      } else if (type === 'err') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.16);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now); osc.stop(now + 0.19);
      }
    } catch (e) {}
  }

  let shopInfo = null;
  let products = [];
  let isOpen = false;
  let waitingOrders = [];
  let selectedOrderId = null;
  let serverOffsetMs = 0; // server_ts*1000 - Date.now()
  let lastId = 0;
  let busy = false;
  let serving = false;
  let pollTimer = null;
  let toastT = null;
  let scene = null;

  // Trạng thái món đang chế biến trên bàn
  const prep = {
    product_id: null,
    size: 'M',
    topping: '',
    level1: '',
    level2: ''
  };

  function toast(msg, kind) {
    const t = $('toast');
    t.textContent = msg;
    t.className = kind ? 'show ' + kind : 'show';
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.className = ''; }, 3000);
  }

  function notice(msg) {
    const n = $('notice');
    n.textContent = msg;
    n.style.display = msg ? 'block' : 'none';
  }

  async function api(path, body) {
    let res;
    try {
      res = await fetch('api/' + path, body ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      } : undefined);
    } catch (e) {
      throw new Error('Không kết nối được server');
    }
    if (res.status === 401) {
      location.href = 'login.html';
      throw new Error('Bạn chưa đăng nhập');
    }
    const json = await res.json().catch(() => null);
    if (!json) throw new Error('Server không trả về JSON (HTTP ' + res.status + ')');
    if (!json.success) {
      const err = new Error(json.message || 'Lỗi API');
      err.status = res.status;
      err.data = json.data;
      throw err;
    }
    return json.data;
  }

  function currentBizConfig() {
    const bt = shopInfo ? Number(shopInfo.business_type_id) : 1;
    return BIZ_UI[bt] || BIZ_UI[1];
  }

  function resetPrep() {
    const cfg = currentBizConfig();
    prep.product_id = null;
    prep.size = 'M';
    prep.topping = '';
    prep.level1 = cfg.level1[0] || '';
    prep.level2 = cfg.level2[0] || '';
    renderPrepArea();
  }

  function activeOrder() {
    if (!waitingOrders.length) return null;
    const found = waitingOrders.find(o => o.id === selectedOrderId);
    return found || waitingOrders[0];
  }

  function remainingSec(order) {
    const nowSec = Math.floor((Date.now() + serverOffsetMs) / 1000);
    return Math.max(0, Number(order.expires_ts) - nowSec);
  }

  function moodFor(sec) {
    const pct = sec / MAX_WAIT_SEC;
    if (pct > 0.6) return 'happy';
    if (pct > 0.3) return 'waiting';
    if (pct > 0.12) return 'urgent';
    return 'angry';
  }

  function fmtMMSS(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  // ── Vẽ sản phẩm đang chế biến trên bàn (SVG sống động) ──
  function renderCraftSvg() {
    const cfg = currentBizConfig();
    const p = products.find(x => Number(x.product_id) === Number(prep.product_id));
    const hasItem = !!p;
    const isLarge = prep.size === 'L';

    if (cfg.craftMode === 'drink') {
      const fill = hasItem ? drinkColor(p.product_name) : 'transparent';
      const w = isLarge ? 78 : 68;
      const h = isLarge ? 104 : 88;
      const x = (140 - w) / 2;
      const y = 128 - h;
      let inner = '';
      if (hasItem) {
        inner += `<rect x="${x + 4}" y="${y + 22}" width="${w - 8}" height="${h - 28}" rx="8" fill="${fill}" opacity=".9"/>`;
        // Đá viên
        if (prep.level2 !== 'Không đá') {
          const iceCount = prep.level2 === 'Ít đá' ? 3 : 5;
          for (let i = 0; i < iceCount; i++) {
            inner += `<rect x="${x + 12 + (i % 3) * 18}" y="${y + 26 + Math.floor(i / 3) * 14}" width="13" height="11" rx="3" fill="#dff5ff" opacity=".75" stroke="#8fd0ef" stroke-width="1"/>`;
          }
        }
        // Topping dưới đáy / trên mặt
        if (prep.topping === 'Trân châu đen') {
          for (let i = 0; i < 7; i++) inner += `<circle cx="${x + 14 + i * 8}" cy="${118 - (i % 2) * 6}" r="4.2" fill="#2d1d17"/>`;
        } else if (prep.topping === 'Trân châu trắng') {
          for (let i = 0; i < 7; i++) inner += `<circle cx="${x + 14 + i * 8}" cy="${118 - (i % 2) * 6}" r="4.2" fill="#fffaf0" stroke="#d9c6a5" stroke-width="1"/>`;
        } else if (prep.topping === 'Thạch dừa') {
          for (let i = 0; i < 5; i++) inner += `<rect x="${x + 12 + i * 11}" y="112" width="8" height="8" rx="2" fill="#a8e890" stroke="#5ea844" stroke-width="1"/>`;
        } else if (prep.topping === 'Pudding trứng') {
          inner += `<path d="M${x + 14} 122 L${x + 22} 106 H${x + w - 22} L${x + w - 14} 122 Z" fill="#f7cf62" stroke="#c98f22" stroke-width="1.4"/>`;
        } else if (prep.topping === 'Kem cheese') {
          inner += `<path d="M${x + 4} ${y + 22} Q70 ${y + 15} ${x + w - 4} ${y + 22} V${y + 34} Q70 ${y + 38} ${x + 4} ${y + 34} Z" fill="#fff7dc" stroke="#e0cb94" stroke-width="1.2"/>`;
        }
        // Ống hút
        inner += `<path d="M84 ${y + 12} L96 ${y - 16}" stroke="#d95b4f" stroke-width="5" stroke-linecap="round"/>`;
      }
      return `<svg viewBox="0 0 140 140" class="craft-svg">
        <ellipse cx="70" cy="130" rx="44" ry="7" fill="#5e3a2033"/>
        ${inner}
        <path d="M${x} ${y + 10} L${x + 7} 126 Q70 131 ${x + w - 7} 126 L${x + w} ${y + 10} Z"
              fill="${hasItem ? 'none' : '#ffffff55'}" stroke="#4a2a16" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="70" cy="${y + 10}" rx="${w / 2}" ry="6" fill="#fff9ee" stroke="#4a2a16" stroke-width="2.5"/>
        <text x="70" y="137" text-anchor="middle" font-size="10" font-weight="800" fill="#4a2a16">${prep.size}</text>
      </svg>`;
    }

    // Các ngành khác: vẽ khay/hộp/bó sinh động với emoji món + size + topping
    const em = hasItem ? pEmoji(p.product_name, p.emoji) : '🍽️';
    const topObj = currentBizConfig().toppings.find(t => t.name === prep.topping);
    const topEm = topObj ? topObj.icon : '';
    const boxCol = isLarge ? '#f6d186' : '#fff5df';
    return `<svg viewBox="0 0 140 140" class="craft-svg">
      <ellipse cx="70" cy="126" rx="52" ry="9" fill="#5e3a202e"/>
      <rect x="20" y="34" width="100" height="86" rx="16" fill="${boxCol}" stroke="#4a2a16" stroke-width="3.2"/>
      <rect x="28" y="42" width="84" height="70" rx="11" fill="#fffdf7" stroke="#c8a97e" stroke-width="2"/>
      <text x="70" y="88" text-anchor="middle" font-size="${hasItem ? 44 : 30}">${em}</text>
      ${topEm ? `<circle cx="104" cy="48" r="15" fill="#fff3d1" stroke="#4a2a16" stroke-width="2"/><text x="104" y="54" text-anchor="middle" font-size="18">${topEm}</text>` : ''}
      <rect x="44" y="16" width="52" height="20" rx="8" fill="#4a2a16"/>
      <text x="70" y="30" text-anchor="middle" font-size="11" font-weight="800" fill="#fff6dd">${isLarge ? 'CỠ L' : 'CỠ M'}</text>
    </svg>`;
  }

  function renderStationControls() {
    const cfg = currentBizConfig();
    $('station-title').textContent = cfg.stationTitle;
    $('prep-title').textContent = cfg.prepTitle;
    $('topping-title').textContent = cfg.toppingTitle;
    $('biz-badge').textContent = cfg.badge;

    // 1) Size buttons
    const sizeBox = $('size-buttons');
    sizeBox.innerHTML = '';
    ['M', 'L'].forEach(sz => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'size-btn' + (prep.size === sz ? ' sel' : '');
      b.textContent = cfg.sizeLabels[sz] || ('Size ' + sz);
      b.onclick = () => {
        prep.size = sz;
        playTone('tap');
        renderPrepArea();
      };
      sizeBox.appendChild(b);
    });

    // 2) Product dispenser / item cards
    const grid = $('product-bins');
    grid.innerHTML = '';
    if (!products.length) {
      grid.innerHTML = '<div class="empty-bins">Quán chưa có sản phẩm. Hãy vào <b>Nhập hàng</b> trước!</div>';
    } else {
      const ord = activeOrder();
      products.forEach(p => {
        const stock = Number(p.stock_quantity || 0);
        const isSel = Number(prep.product_id) === Number(p.product_id);
        const isWanted = ord && Number(ord.product_id) === Number(p.product_id);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'prod-bin' + (isSel ? ' sel' : '') + (stock <= 0 ? ' out' : '') + (isWanted ? ' wanted' : '');
        b.innerHTML = `
          <span class="bin-stock ${stock <= 5 ? 'low' : ''}">${stock <= 0 ? 'HẾT' : 'x' + stock}</span>
          <span class="bin-em">${pEmoji(p.product_name, p.emoji)}</span>
          <strong class="bin-name"></strong>
          <small class="bin-price">${vnd(p.selling_price)}</small>
        `;
        b.querySelector('.bin-name').textContent = p.product_name;
        b.onclick = () => {
          if (stock <= 0) {
            playTone('err');
            toast('⚠️ Món "' + p.product_name + '" đã hết trong kho! Hãy nhập hàng hoặc bấm Báo hết món.');
            return;
          }
          prep.product_id = Number(p.product_id);
          playTone('pour');
          renderPrepArea();
        };
        grid.appendChild(b);
      });
    }

    // 3) Topping tray
    const topGrid = $('topping-bins');
    topGrid.innerHTML = '';
    cfg.toppings.forEach(tp => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'top-bin' + (prep.topping === tp.name ? ' sel' : '');
      b.innerHTML = `<span class="t-em">${tp.icon}</span><span class="t-nm">${tp.name}</span>`;
      b.onclick = () => {
        prep.topping = (prep.topping === tp.name) ? '' : tp.name;
        playTone('tap');
        renderPrepArea();
      };
      topGrid.appendChild(b);
    });

    // 4) Level 1 & Level 2 pills
    $('lvl1-label').textContent = cfg.level1Title;
    $('lvl2-label').textContent = cfg.level2Title;
    const l1 = $('lvl1-pills');
    l1.innerHTML = '';
    cfg.level1.forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-pill' + (prep.level1 === val ? ' sel' : '');
      b.textContent = val;
      b.onclick = () => { prep.level1 = val; playTone('tap'); renderPrepArea(); };
      l1.appendChild(b);
    });
    const l2 = $('lvl2-pills');
    l2.innerHTML = '';
    cfg.level2.forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-pill' + (prep.level2 === val ? ' sel' : '');
      b.textContent = val;
      b.onclick = () => { prep.level2 = val; playTone('tap'); renderPrepArea(); };
      l2.appendChild(b);
    });
  }

  function renderPrepArea() {
    renderStationControls();
    $('craft-stage').innerHTML = renderCraftSvg();

    const ord = activeOrder();
    const serveBtn = $('btn-serve');
    const dismissBtn = $('btn-dismiss');
    const trashBtn = $('btn-trash');

    trashBtn.disabled = !prep.product_id && !prep.topping;
    dismissBtn.disabled = !ord || serving;

    if (!ord) {
      serveBtn.disabled = true;
      serveBtn.textContent = '🛎️ Đang chờ khách…';
      return;
    }

    const p = products.find(x => Number(x.product_id) === Number(prep.product_id));
    if (!p) {
      serveBtn.disabled = true;
      serveBtn.textContent = '🛎️ Chọn món để phục vụ';
      return;
    }
    const mult = prep.size === 'L' ? 1.25 : 1.0;
    const estPrice = Math.round(Number(p.selling_price || 0) * mult);
    serveBtn.disabled = serving;
    serveBtn.textContent = `🛎️ Giao món (+${vnd(estPrice)})`;
  }

  // ── Hàng đợi khách (trên đầu sân khấu) & thẻ yêu cầu của khách đang phục vụ ──
  function renderQueueAndOrder() {
    const qBar = $('queue-strip');
    qBar.innerHTML = '';

    waitingOrders.forEach((o, idx) => {
      const rem = remainingSec(o);
      const pct = Math.max(0, Math.min(100, (rem / MAX_WAIT_SEC) * 100));
      const mood = moodFor(rem);
      const ringCol = pct > 50 ? '#6fb23f' : pct > 20 ? '#e8a020' : '#d95b4f';
      const isAct = activeOrder() && activeOrder().id === o.id;
      const seed = (o.order_spec && o.order_spec.avatar_seed) || o.id;
      const prof = window.AvatarRenderer ? window.AvatarRenderer.randomAvatarProfile(seed) : {};
      const faceSvg = window.AvatarRenderer
        ? window.AvatarRenderer.avatarSVG(prof, '45 14 90 92', 44, 44, { mood })
        : '';

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'q-card' + (isAct ? ' active' : '');
      item.title = `${o.customer} — còn ${fmtMMSS(rem)}`;
      item.innerHTML = `
        <div class="q-ring" style="--p:${pct}%;--rc:${ringCol}">
          <div class="q-ava">${faceSvg}</div>
        </div>
        <span class="q-badge">${pEmoji(o.product_name)}</span>
        <span class="q-time">${fmtMMSS(rem)}</span>
      `;
      item.onclick = () => {
        selectedOrderId = o.id;
        playTone('tap');
        renderQueueAndOrder();
        renderPrepArea();
      };
      qBar.appendChild(item);
    });

    const ord = activeOrder();
    const card = $('order-card');
    if (!ord) {
      card.hidden = true;
      if (scene) scene.showCustomer(null);
      return;
    }

    card.hidden = false;
    const rem = remainingSec(ord);
    const pct = Math.max(0, Math.min(100, (rem / MAX_WAIT_SEC) * 100));
    const mood = moodFor(rem);
    if (scene) scene.showCustomer(ord, mood);

    const spec = ord.order_spec || {};
    const cfg = currentBizConfig();
    const pObj = products.find(x => Number(x.product_id) === Number(ord.product_id));
    const em = pEmoji(ord.product_name, pObj && pObj.emoji);
    const stockNow = pObj ? Number(pObj.stock_quantity || 0) : 0;

    $('ord-cust-name').textContent = `${ord.customer} · Đơn #${ord.id}`;
    $('ord-main-item').innerHTML = `<span class="ord-em">${em}</span> <b>${ord.product_name}</b> <small>(${vnd(ord.unit_price)})</small>`
      + (stockNow <= 0 ? ' <span class="out-tag">HẾT KHO</span>' : '');

    // Các chip yêu cầu chi tiết (có dấu ✓ xanh khi người chơi chọn khớp!)
    const chips = [
      { label: cfg.sizeLabels[spec.size] || ('Size ' + (spec.size || 'M')), ok: prep.size === spec.size },
      { label: spec.topping || 'Không topping', ok: prep.topping === spec.topping },
      { label: spec.level1 || '', ok: prep.level1 === spec.level1 },
      { label: spec.level2 || '', ok: prep.level2 === spec.level2 }
    ].filter(c => c.label);

    $('ord-chips').innerHTML = chips.map(c =>
      `<span class="ord-chip ${c.ok ? 'match' : ''}">${c.ok ? '✓ ' : ''}${c.label}</span>`
    ).join('');

    // Thanh KIÊN NHẪN 5 phút
    const bar = $('patience-fill');
    bar.style.width = pct + '%';
    bar.className = 'p-fill ' + (pct > 50 ? 'ok' : pct > 20 ? 'warn' : 'crit');
    $('patience-text').textContent = fmtMMSS(rem) + ' / 05:00';
  }

  // ── Áp state từ server ──
  function handleState(s) {
    isOpen = !!s.is_open;
    if (s.server_ts) {
      serverOffsetMs = Number(s.server_ts) * 1000 - Date.now();
    }
    const fresh = (s.orders || []).filter(o => o.id > lastId);
    if (fresh.length) lastId = Math.max(lastId, ...fresh.map(o => o.id));

    waitingOrders = Array.isArray(s.waiting_orders) ? s.waiting_orders : [];
    if (waitingOrders.length && !waitingOrders.some(o => o.id === selectedOrderId)) {
      selectedOrderId = waitingOrders[0].id;
    } else if (!waitingOrders.length) {
      selectedOrderId = null;
    }

    // Cập nhật tồn kho từ server
    Object.entries(s.stock || {}).forEach(([pid, qty]) => {
      const p = products.find(x => String(x.product_id) === String(pid));
      if (p) p.stock_quantity = Number(qty);
    });

    $('hud-day').textContent = 'Ngày ' + s.day;
    $('rep').textContent = Number(s.reputation).toFixed(1);
    $('balance').textContent = vnd(s.balance);
    $('status-line').textContent =
      (isOpen ? '🟢 Đang mở cửa' : '🔴 Đang đóng cửa')
      + ` · Đang đợi: ${waitingOrders.length} · Hôm nay: ${s.today.served} đã phục vụ, ${s.today.missed} bỏ về · Doanh thu: ${vnd(s.today.revenue)}`;

    const tog = $('toggle');
    tog.textContent = isOpen ? '🔒 Đóng cửa' : '🔓 Mở cửa';
    tog.className = 'btn ' + (isOpen ? 'no' : 'ok');
    tog.disabled = false;

    if (scene) {
      scene.setOpen(isOpen, waitingOrders.length);
      if (s.walked_by > 0) scene.walkBy(s.walked_by);
    }

    renderQueueAndOrder();
    renderPrepArea();

    if (isOpen || waitingOrders.length > 0) startPolling();
    else stopPolling();
  }

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const s = await api('shop-tick.php', { shop_id: SHOP_ID, since_id: lastId });
      handleState(s);
    } catch (e) {
      toast('❌ ' + e.message, 'err');
    } finally {
      busy = false;
    }
  }

  function startPolling() {
    if (!pollTimer) {
      pollTimer = setInterval(() => { if (!document.hidden) tick(); }, POLL_MS);
    }
  }
  function stopPolling() {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  // Đếm ngược thanh kiên nhẫn mượt mỗi giây ở client
  setInterval(() => {
    if (!waitingOrders.length) return;
    renderQueueAndOrder();
    if (waitingOrders.some(o => remainingSec(o) === 0)) {
      tick();
    }
  }, 1000);

  // Phục vụ khách
  async function submitServe(action) {
    const ord = activeOrder();
    if (!ord || serving) return;
    serving = true;
    renderPrepArea();
    try {
      const res = await api('serve-order.php', {
        shop_id: SHOP_ID,
        order_id: ord.id,
        action,
        prep: action === 'serve' ? prep : undefined,
        since_id: lastId
      });
      if (action === 'serve') {
        playTone('cash');
        if (scene && res.feedback) scene.celebrateServe(res.feedback.total, res.feedback.tip);
        toast(`✅ ${res.feedback.message} (+${vnd(res.feedback.total)})`, 'ok');
        resetPrep();
      } else {
        playTone('tap');
        toast(`😔 ${res.feedback.message}`);
      }
      handleState(res.state);
    } catch (e) {
      playTone('err');
      toast('❌ ' + e.message, 'err');
      if (e.status === 409) tick();
    } finally {
      serving = false;
      renderPrepArea();
    }
  }

  // Đọc thiết kế mặt tiền từ map.php (localStorage) để đồng bộ màu sắc vào trong quán
  function loadSavedFacade(shopId) {
    try {
      const designs = JSON.parse(localStorage.getItem('ss_designs') || '{}');
      return Object.values(designs).find(d => Number(d.shopId) === Number(shopId)) || null;
    } catch (e) {
      return null;
    }
  }

  function fillShopSelect(shops, currentId) {
    const sel = $('shopSelect');
    sel.innerHTML = '';
    shops.forEach(s => {
      const o = document.createElement('option');
      o.value = s.shop_id;
      o.textContent = s.name + ' (' + s.business_type_name + ')';
      sel.append(o);
    });
    sel.value = String(currentId);
    sel.hidden = false;
  }

  function goToShop(id, replace) {
    const u = new URL(location.href);
    u.searchParams.set('shop_id', id);
    if (replace) location.replace(u.toString()); else location.href = u.toString();
  }

  function bindEvents() {
    $('shopSelect').addEventListener('change', e => {
      if (e.target.value) goToShop(e.target.value, false);
    });
    $('toggle').addEventListener('click', async () => {
      const b = $('toggle');
      b.disabled = true;
      try {
        const s = await api('shop-open.php', { shop_id: SHOP_ID, open: !isOpen });
        handleState(s);
        playTone(s.is_open ? 'cash' : 'tap');
        toast(s.is_open ? '🔓 Quán đã mở cửa! Khách đang bước vào quầy.' : '🔒 Quán đã đóng cửa.');
      } catch (e) {
        toast('❌ ' + e.message, 'err');
        b.disabled = false;
      }
    });
    $('btn-trash').addEventListener('click', () => { playTone('tap'); resetPrep(); });
    $('btn-serve').addEventListener('click', () => submitServe('serve'));
    $('btn-dismiss').addEventListener('click', () => submitServe('dismiss'));

    $('btn-sound').addEventListener('click', () => {
      soundOn = !soundOn;
      $('btn-sound').textContent = soundOn ? '🔊' : '🔇';
      if (soundOn) playTone('tap');
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (isOpen || waitingOrders.length)) tick();
    });
  }

  async function init() {
    bindEvents();
    let shops;
    try {
      shops = (await api('get-shops.php')).shops;
    } catch (e) {
      notice('❌ ' + e.message);
      $('status-line').textContent = 'Không tải được danh sách cửa hàng.';
      return;
    }
    if (!shops.length) {
      notice('Bạn chưa có cửa hàng nào. Hãy thuê mặt bằng và mở cửa hàng trên bản đồ.');
      $('status-line').textContent = 'Chưa có cửa hàng.';
      return;
    }
    if (!SHOP_ID) {
      goToShop(shops[0].shop_id, true);
      return;
    }
    fillShopSelect(shops, SHOP_ID);
    const curShop = shops.find(s => Number(s.shop_id) === SHOP_ID);
    if (!curShop) {
      notice('Không tìm thấy cửa hàng #' + SHOP_ID + '. Hãy chọn cửa hàng khác ở thanh trên.');
      return;
    }

    $('lnkStock').href = 'business-management.html?shop_id=' + SHOP_ID;
    $('lnkOps').href = 'startup-street-ui.html?shop_id=' + SHOP_ID;

    try {
      const d = await api('get-shop-products.php?shop_id=' + SHOP_ID);
      shopInfo = d.shop;
      products = d.products || [];
      $('shopName').textContent = d.shop.name;

      const facade = loadSavedFacade(SHOP_ID);
      scene = ShopScene.mount($('stage'), {
        businessTypeId: Number(d.shop.business_type_id),
        facade
      });
      scene.setMenu(products.map(p => ({ ...p, emoji: pEmoji(p.product_name, p.emoji) })));
      resetPrep();
    } catch (e) {
      notice('❌ ' + e.message);
      return;
    }

    await tick();
  }

  init();
})();
