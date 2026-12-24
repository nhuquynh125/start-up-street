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

  // Nhận diện món nước bên trong Quán ăn nhỏ (khớp simIsDrinkProductName ở lib/shop_simulation.php)
  function isDrinkInFoodShop(name) {
    const bt = shopInfo ? Number(shopInfo.business_type_id) : 1;
    if (bt !== 2) return false;
    const n = norm(name).trim();
    if (!n) return false;
    if (/\bnuoc\s+(mam|tuong|dung|leo|sot|cham|cot)\b/.test(n)) return false;
    return /\b(nuoc\s+(ngot|suoi|cam|ep|chanh|mia|dua|khoang|tang\s*luc|yen|sam|giai\s*khat|dau|tao|oi|nho|soda|chanh\s*day)|coca|pepsi|sprite|fanta|sting|7up|redbull|monster|revive|aquafina|lavie|dasani|dr\s*thanh|c2|soda|yakult|milo|cacao|bia|beer|heineken|tiger|ca\s*phe|coffee|latte|americano|cappuccino|espresso|matcha|smoothie|sinh\s*to|juice|drink|milk\s*tea|chanh\s*(day|muoi|leo)|xi\s*muoi|rau\s*ma|sam\s*bo\s*luong|nha\s*dam|tra|sua)\b/.test(n);
  }

  const FOOD_DRINK_UI = {
    isDrink: true,
    badge: '🍜 Quán ăn nhỏ',
    stationTitle: 'QUẦY MÓN NÓNG & NƯỚC',
    prepTitle: 'LẤY / PHA NƯỚC',
    toppingTitle: 'KHÔNG CÓ TOPPING ĐỒ ĂN',
    sizeLabels: { M: 'Ly / Chai vừa', L: 'Cỡ lớn (+25%)' },
    level1Title: 'Lượng đá',
    level2Title: 'Hình thức',
    level1: ['Đá vừa', 'Ít đá', 'Không đá'],
    level2: ['Ăn tại quán', 'Mang về'],
    toppings: [],
    craftMode: 'drink'
  };

  function drinkColor(name) {
    const n = norm(name);
    if (/matcha|luc tra/.test(n)) return '#76b85a';
    if (/tra dao|cam|thai/.test(n)) return '#e5884a';
    if (/ca phe|coca|pepsi|coffee/.test(n)) return '#5c3420';
    if (/nuoc suoi|khoang|lavie|aquafina|dasani/.test(n)) return '#b8e8ff';
    if (/sting|dau|hong tra/.test(n)) return '#d94848';
    if (/sprite|7up|chanh|soda/.test(n)) return '#d8f3c6';
    if (/nuoc ngot/.test(n)) return '#e05a47';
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
      } else if (type === 'scan') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.setValueAtTime(1480, now + 0.055);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.start(now); osc.stop(now + 0.14);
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
  const seenOrderIds = new Set();
  const pendingOrderIds = new Set();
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
  // Trạng thái riêng cho Shop quần áo: đã cầm hàng lên check giá cho đơn hiện tại chưa
  let checkedPriceOrderId = null;
  let lastFashionTickReqAt = 0;

  function isFashionShop() {
    return !!(shopInfo && Number(shopInfo.business_type_id) === 4);
  }

  function fashionStageOf(order) {
    if (!isFashionShop() || !order) return null;
    const spec = order.order_spec || {};
    const nowSec = Math.floor((Date.now() + serverOffsetMs) / 1000);
    const browseEnd = Number(spec.browse_end_ts || order.arrived_ts || 0);
    const fitEnd = Number(spec.fit_end_ts || browseEnd);
    const likes = spec.likes_item === undefined ? true : !!spec.likes_item;
    if (nowSec < browseEnd) return 'browsing';
    if (nowSec < fitEnd) return 'fitting';
    return likes ? 'checkout' : 'leaving';
  }

  function fashionStageRemaining(order, stage) {
    const spec = order.order_spec || {};
    const nowSec = Math.floor((Date.now() + serverOffsetMs) / 1000);
    if (stage === 'browsing') return Math.max(0, Number(spec.browse_end_ts || 0) - nowSec);
    if (stage === 'fitting') return Math.max(0, Number(spec.fit_end_ts || 0) - nowSec);
    if (stage === 'leaving') return Math.max(0, Number(spec.fit_end_ts || 0) + 5 - nowSec);
    return remainingSec(order);
  }

  function enrichFashionOrder(order) {
    if (!isFashionShop() || !order) return order;
    const pObj = products.find(x => Number(x.product_id) === Number(order.product_id));
    const stage = fashionStageOf(order);
    return {
      ...order,
      stage,
      stage_remaining_sec: fashionStageRemaining(order, stage),
      emoji: pEmoji(order.product_name, pObj && pObj.emoji)
    };
  }

  function pickFashionItemToCheck(ord) {
    if (!ord || ord.stage !== 'checkout') return;
    const spec = ord.order_spec || {};
    checkedPriceOrderId = ord.id;
    prep.product_id = Number(ord.product_id);
    prep.size = spec.size === 'L' ? 'L' : 'M';
    if (!prep.level1) prep.level1 = BIZ_UI[4].level1[0];
    if (!prep.level2) prep.level2 = BIZ_UI[4].level2[0];
    playTone('scan');
    renderFashionWorkstation();
    renderQueueAndOrder();
    const pos = $('fw-pos');
    if (pos) {
      pos.classList.remove('scanning');
      void pos.offsetWidth;
      pos.classList.add('scanning');
    }
  }

  function renderFashionWorkstation() {
    const stdWs = $('std-workstation');
    const fwWs = $('fashion-workstation');
    if (!isFashionShop()) {
      stdWs.hidden = false;
      fwWs.hidden = true;
      return;
    }
    stdWs.hidden = true;
    fwWs.hidden = false;
    $('biz-badge').textContent = BIZ_UI[4].badge;
    $('counter-tip').innerHTML = '💡 Khách <b>lựa đồ → vào phòng thử → ưng</b> sẽ mang ra quầy. Bạn <b>cầm món hàng để check giá tự động</b> rồi thu tiền!';

    const rawOrd = activeOrder();
    const ord = rawOrd ? enrichFashionOrder(rawOrd) : null;
    const itemStage = $('fw-item-stage');
    const pos = $('fw-pos');
    const btnRescan = $('fw-btn-rescan');
    const btnDismiss = $('fw-btn-dismiss');
    const btnPay = $('fw-btn-pay');

    if (!ord) {
      itemStage.className = 'fw-item-stage';
      itemStage.innerHTML = `<div class="fw-idle-icon">🛍️</div><div class="fw-idle-txt">Chưa có khách ở quầy.<br>Khi khách lựa &amp; thử đồ xong và ưng ý, họ sẽ mang ra đây!</div>`;
      pos.innerHTML = `<div class="fw-pos-idle">🏷️ MÁY CHECK GIÁ ĐANG CHỜ<br>Cầm món hàng trên quầy để hệ thống tự hiện giá &amp; thông tin!</div>`;
      btnRescan.disabled = true;
      btnDismiss.disabled = true;
      btnPay.disabled = true;
      btnPay.textContent = '💳 Thu tiền & Giao đồ';
    } else if (ord.stage === 'browsing') {
      itemStage.className = 'fw-item-stage';
      itemStage.innerHTML = `<div class="fw-idle-icon">👀</div><div class="fw-idle-txt"><b>${ord.customer}</b> đang lựa<br>${ord.emoji} <b>${ord.product_name}</b> trên kệ (~${ord.stage_remaining_sec}s)…</div>`;
      pos.innerHTML = `<div class="fw-pos-idle">⏳ Khách đang lựa đồ trong shop.<br>Chờ khách vào phòng thử đồ trước khi tính tiền.</div>`;
      btnRescan.disabled = true;
      btnDismiss.disabled = true;
      btnPay.disabled = true;
      btnPay.textContent = '⏳ Khách đang lựa đồ…';
    } else if (ord.stage === 'fitting') {
      itemStage.className = 'fw-item-stage';
      itemStage.innerHTML = `<div class="fw-idle-icon">🚪</div><div class="fw-idle-txt"><b>${ord.customer}</b> đang ở trong <b>phòng thử đồ</b><br>thử ${ord.emoji} <b>${ord.product_name}</b> (~${ord.stage_remaining_sec}s)…</div>`;
      pos.innerHTML = `<div class="fw-pos-idle">🪞 Đang chờ khách thử đồ…<br>Nếu ưng khách sẽ đem ra quầy, không ưng sẽ ra về.</div>`;
      btnRescan.disabled = true;
      btnDismiss.disabled = true;
      btnPay.disabled = true;
      btnPay.textContent = '🪞 Đang thử đồ…';
    } else if (ord.stage === 'leaving') {
      const reason = (ord.order_spec && ord.order_spec.dislike_reason) || 'Chưa hợp lắm, cảm ơn shop nha!';
      itemStage.className = 'fw-item-stage';
      itemStage.innerHTML = `<div class="fw-idle-icon">👋</div><div class="fw-idle-txt"><b>${ord.customer}</b> không ưng món này và đang ra về.<br><em>"${reason}"</em></div>`;
      pos.innerHTML = `<div class="fw-pos-idle">🕊️ Không sao cả! Khách không ưng sẽ tự ra về,<br>shop không bị trừ uy tín hay tồn kho.</div>`;
      btnRescan.disabled = true;
      btnDismiss.disabled = true;
      btnPay.disabled = true;
      btnPay.textContent = '👋 Khách đang ra về…';
    } else {
      const spec = ord.order_spec || {};
      const pObj = products.find(x => Number(x.product_id) === Number(ord.product_id));
      const pi = ord.price_info || {};
      const stockNow = pObj ? Number(pObj.stock_quantity || 0) : Number(pi.stock || 0);
      const size = (pi.size || spec.size || 'M') === 'L' ? 'L' : 'M';
      const basePrice = Number(pi.base_price || (pObj && pObj.selling_price) || ord.unit_price || 0);
      const surcharge = Number(pi.size_surcharge || (size === 'L' ? Math.round(basePrice * 0.25) : 0));
      const unitPrice = Number(pi.unit_price || (basePrice + surcharge));
      const tagCode = pi.tag_code || spec.tag_code || ('SP-' + ord.id);
      const isChecked = (checkedPriceOrderId === ord.id);

      itemStage.className = 'fw-item-stage ' + (isChecked ? 'held' : 'ready');
      itemStage.innerHTML = `
        <button type="button" class="fw-hang-btn ${isChecked ? 'held' : ''}" id="fw-pickup-btn">
          <span class="fw-hang-em">${ord.emoji}</span>
          <span class="fw-hang-name">${ord.product_name}</span>
          <span class="fw-hang-sub">Size ${size} · ${ord.customer} mang ra quầy</span>
          <span class="fw-pickup-cta">${isChecked ? '✅ Đang cầm kiểm tra giá' : '✋ Cầm món hàng để check giá'}</span>
        </button>
      `;
      $('fw-pickup-btn').onclick = () => {
        if (isChecked) {
          checkedPriceOrderId = null;
          playTone('tap');
          renderFashionWorkstation();
        } else {
          pickFashionItemToCheck(ord);
        }
      };

      if (!isChecked) {
        pos.innerHTML = `<div class="fw-pos-idle">🏷️ Khách đã đặt <b>${ord.product_name}</b> lên quầy!<br>Bấm <b>"Cầm món hàng để check giá"</b> bên trái để hệ thống tự hiện giá &amp; thông tin.</div>`;
        btnRescan.disabled = true;
        btnDismiss.disabled = serving;
        btnPay.disabled = true;
        btnPay.textContent = '✋ Hãy cầm hàng check giá trước';
      } else {
        pos.innerHTML = `
          <div class="fw-pos-head">
            <span class="fw-pos-title">${ord.emoji} ${ord.product_name}</span>
            <span class="fw-pos-tag">#${tagCode}</span>
          </div>
          <div class="fw-pos-grid">
            <span>Size khách chọn</span><b>Size ${size}</b>
            <span>Giá niêm yết</span><b>${vnd(basePrice)}</b>
            ${surcharge > 0 ? `<span>Phụ thu size L (+25%)</span><b>+${vnd(surcharge)}</b>` : ''}
            <span>Tồn kho hiện tại</span><b class="${stockNow <= 0 ? 'low' : ''}">${stockNow <= 0 ? 'HẾT HÀNG' : 'Còn ' + stockNow + ' sp'}</b>
            <span>Yêu cầu khách</span><b>${spec.level1 || 'Gấp gọn'} · ${spec.level2 || 'Mặc ngay'}</b>
          </div>
          <div class="fw-pos-total">
            <span>TỔNG CẦN THU</span>
            <strong>${vnd(unitPrice)}</strong>
          </div>
        `;
        btnRescan.disabled = serving;
        btnDismiss.disabled = serving;
        btnPay.disabled = serving || stockNow <= 0;
        btnPay.textContent = stockNow <= 0 ? '⚠️ Hết hàng trong kho' : `💳 Thu tiền & Giao đồ (+${vnd(unitPrice)})`;
      }
    }

    // Zone C: Cách xếp / mục đích / túi gói (tùy chọn để nhận tip)
    const cfg = BIZ_UI[4];
    const packBox = $('fw-pack-pills');
    packBox.innerHTML = `
      <div class="fw-pack-row"><span>${cfg.level1Title}:</span><div id="fw-l1"></div></div>
      <div class="fw-pack-row"><span>${cfg.level2Title}:</span><div id="fw-l2"></div></div>
    `;
    cfg.level1.forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-pill' + (prep.level1 === val ? ' sel' : '');
      b.textContent = val;
      b.onclick = () => { prep.level1 = val; playTone('tap'); renderFashionWorkstation(); renderQueueAndOrder(); };
      $('fw-l1').appendChild(b);
    });
    cfg.level2.forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-pill' + (prep.level2 === val ? ' sel' : '');
      b.textContent = val;
      b.onclick = () => { prep.level2 = val; playTone('tap'); renderFashionWorkstation(); renderQueueAndOrder(); };
      $('fw-l2').appendChild(b);
    });
    const fwTop = $('fw-topping-bins');
    fwTop.innerHTML = '';
    cfg.toppings.forEach(tp => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'top-bin' + (prep.topping === tp.name ? ' sel' : '');
      b.innerHTML = `<span class="t-em">${tp.icon}</span><span class="t-nm">${tp.name}</span>`;
      b.onclick = () => {
        prep.topping = (prep.topping === tp.name) ? '' : tp.name;
        playTone('tap');
        renderFashionWorkstation();
        renderQueueAndOrder();
      };
      fwTop.appendChild(b);
    });
  }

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

  function currentBizConfig(productNameOverride) {
    const bt = shopInfo ? Number(shopInfo.business_type_id) : 1;
    if (bt === 2) {
      let nm = productNameOverride;
      if (nm === undefined) {
        const p = products.find(x => Number(x.product_id) === Number(prep.product_id));
        if (p) nm = p.product_name;
        else {
          const ord = activeOrder();
          if (ord) nm = ord.product_name;
        }
      }
      if (nm && isDrinkInFoodShop(nm)) return FOOD_DRINK_UI;
    }
    return BIZ_UI[bt] || BIZ_UI[1];
  }

  function resetPrep(productNameOverride) {
    const cfg = currentBizConfig(productNameOverride !== undefined ? productNameOverride : '');
    prep.product_id = null;
    prep.size = 'M';
    prep.topping = '';
    prep.level1 = cfg.level1[0] || '';
    prep.level2 = cfg.level2[0] || '';
    checkedPriceOrderId = null;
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
        // Đá viên (với trà sữa đá nằm ở level2; với nước trong quán ăn đá nằm ở level1)
        const iceVal = cfg.isDrink ? prep.level1 : prep.level2;
        if (iceVal !== 'Không đá') {
          const iceCount = iceVal === 'Ít đá' ? 2 : 5;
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
          const newCfg = currentBizConfig(p.product_name);
          if (newCfg.isDrink) {
            prep.topping = '';
            if (!newCfg.level1.includes(prep.level1)) prep.level1 = newCfg.level1[0];
          } else {
            if (!newCfg.level1.includes(prep.level1)) prep.level1 = newCfg.level1[0];
          }
          if (!newCfg.level2.includes(prep.level2)) prep.level2 = newCfg.level2[0];
          playTone('pour');
          renderPrepArea();
          renderQueueAndOrder();
        };
        grid.appendChild(b);
      });
    }

    // 3) Topping tray (ẩn/khóa với món nước trong quán ăn)
    const topGrid = $('topping-bins');
    topGrid.innerHTML = '';
    if (cfg.isDrink) {
      topGrid.classList.add('is-locked');
      topGrid.innerHTML = `<div class="no-topping-note">🥤 <b>Món nước trong quán ăn</b><br>Không chọn độ cay &amp; không thể thêm topping đồ ăn!</div>`;
    } else {
      topGrid.classList.remove('is-locked');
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
    }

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
    if (isFashionShop()) {
      renderFashionWorkstation();
      return;
    }
    $('std-workstation').hidden = false;
    $('fashion-workstation').hidden = true;
    $('counter-tip').innerHTML = '💡 Chọn đúng món, size, topping &amp; yêu cầu rồi bấm <b>Giao món</b> để nhận tiền tip!';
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
    const fashionMode = isFashionShop();
    const enrichedList = fashionMode ? waitingOrders.map(enrichFashionOrder) : waitingOrders;

    enrichedList.forEach(o => {
      const rem = remainingSec(o);
      const pct = fashionMode && o.stage !== 'checkout' ? 100 : Math.max(0, Math.min(100, (rem / MAX_WAIT_SEC) * 100));
      const mood = fashionMode
        ? (o.stage === 'leaving' ? 'waiting' : o.stage === 'checkout' ? moodFor(rem) : 'happy')
        : moodFor(rem);
      const ringCol = fashionMode && o.stage !== 'checkout'
        ? (o.stage === 'browsing' ? '#5c85c7' : o.stage === 'fitting' ? '#e6a022' : '#c46a63')
        : (pct > 50 ? '#6fb23f' : pct > 20 ? '#e8a020' : '#d95b4f');
      const isAct = activeOrder() && activeOrder().id === o.id;
      const seed = (o.order_spec && o.order_spec.avatar_seed) || o.id;
      const prof = window.AvatarRenderer ? window.AvatarRenderer.randomAvatarProfile(seed) : {};
      const faceSvg = window.AvatarRenderer
        ? window.AvatarRenderer.avatarSVG(prof, '45 14 90 92', 44, 44, { mood })
        : '';

      let timeLbl = fmtMMSS(rem);
      let timeCls = 'q-time';
      if (fashionMode) {
        if (o.stage === 'browsing') { timeLbl = '👀 Lựa'; timeCls += ' stage-browsing'; }
        else if (o.stage === 'fitting') { timeLbl = '🚪 Thử'; timeCls += ' stage-fitting'; }
        else if (o.stage === 'leaving') { timeLbl = '👋 Về'; timeCls += ' stage-leaving'; }
        else { timeLbl = '💳 ' + fmtMMSS(rem); timeCls += ' stage-checkout'; }
      }

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'q-card' + (isAct ? ' active' : '');
      item.title = `${o.customer} — ${fashionMode && o.stage !== 'checkout' ? timeLbl : ('còn ' + fmtMMSS(rem))}`;
      item.innerHTML = `
        <div class="q-ring" style="--p:${pct}%;--rc:${ringCol}">
          <div class="q-ava">${faceSvg}</div>
        </div>
        <span class="q-badge">${pEmoji(o.product_name)}</span>
        <span class="${timeCls}">${timeLbl}</span>
      `;
      item.onclick = () => {
        selectedOrderId = o.id;
        if (!fashionMode && !prep.product_id) {
          const nextCfg = currentBizConfig(o.product_name);
          if (!nextCfg.level1.includes(prep.level1)) prep.level1 = nextCfg.level1[0] || '';
          if (!nextCfg.level2.includes(prep.level2)) prep.level2 = nextCfg.level2[0] || '';
          if (nextCfg.isDrink) prep.topping = '';
        }
        playTone('tap');
        renderQueueAndOrder();
        renderPrepArea();
      };
      qBar.appendChild(item);
    });

    const rawOrd = activeOrder();
    const ord = fashionMode && rawOrd ? enrichFashionOrder(rawOrd) : rawOrd;
    if (scene && fashionMode && typeof scene.setFashionOrders === 'function') {
      scene.setFashionOrders(enrichedList, ord ? ord.id : null);
    }

    const card = $('order-card');
    if (!ord) {
      card.hidden = true;
      if (scene) scene.showCustomer(null);
      return;
    }

    card.hidden = false;
    const rem = remainingSec(ord);
    const pct = Math.max(0, Math.min(100, (rem / MAX_WAIT_SEC) * 100));
    const mood = fashionMode && ord.stage !== 'checkout' ? 'happy' : moodFor(rem);
    if (scene) scene.showCustomer(ord, mood);

    const spec = ord.order_spec || {};
    const ordCfg = currentBizConfig(ord.product_name);
    const pObj = products.find(x => Number(x.product_id) === Number(ord.product_id));
    const em = pEmoji(ord.product_name, pObj && pObj.emoji);
    const stockNow = pObj ? Number(pObj.stock_quantity || 0) : 0;

    if (fashionMode) {
      const stageMap = {
        browsing: { cls: 'browse', head: '👀 Đang lựa đồ', text: `Khách đang xem <b>${ord.product_name}</b> trên kệ (~${ord.stage_remaining_sec}s)…` },
        fitting:  { cls: 'fit', head: '🚪 Đang thử đồ', text: `Khách đang thử <b>${ord.product_name}</b> trong phòng thử đồ (~${ord.stage_remaining_sec}s)…` },
        leaving:  { cls: 'leave', head: '👋 Không ưng', text: `<em>"${spec.dislike_reason || 'Chưa hợp lắm, cảm ơn shop!'}"</em> — khách ra về.` },
        checkout: { cls: 'check', head: '💳 Chờ check giá', text: checkedPriceOrderId === ord.id ? 'Đã check giá trên máy! Thu tiền & giao đồ cho khách nha.' : 'Khách ưng món này & mang ra quầy! Hãy <b>cầm hàng check giá</b> ở bên dưới.' }
      };
      const stInfo = stageMap[ord.stage] || stageMap.checkout;
      $('ord-cust-name').textContent = `${ord.customer} · ${stInfo.head}`;
      $('ord-main-item').innerHTML = `<span class="ord-em">${em}</span> <b>${ord.product_name}</b> <small>(Size ${spec.size || 'M'})</small>`
        + (ord.stage === 'checkout' && stockNow <= 0 ? ' <span class="out-tag">HẾT KHO</span>' : '');
      const chips = ord.stage === 'checkout'
        ? [
            { label: spec.topping || 'Túi thường', ok: prep.topping === spec.topping },
            { label: spec.level1 || '', ok: prep.level1 === spec.level1 },
            { label: spec.level2 || '', ok: prep.level2 === spec.level2 }
          ].filter(c => c.label)
        : [];
      $('ord-chips').innerHTML = `<div class="ord-stage-note ${stInfo.cls}" style="width:100%">${stInfo.text}</div>`
        + chips.map(c => `<span class="ord-chip ${c.ok ? 'match' : ''}">${c.ok ? '✓ ' : ''}${c.label}</span>`).join('');
      const patRow = $('patience-fill').closest('.patience-row');
      if (patRow) patRow.hidden = (ord.stage !== 'checkout');
      if (ord.stage === 'checkout') {
        const bar = $('patience-fill');
        bar.style.width = pct + '%';
        bar.className = 'p-fill ' + (pct > 50 ? 'ok' : pct > 20 ? 'warn' : 'crit');
        $('patience-text').textContent = fmtMMSS(rem) + ' / 05:00';
      }
      return;
    }

    const patRow = $('patience-fill').closest('.patience-row');
    if (patRow) patRow.hidden = false;

    $('ord-cust-name').textContent = `${ord.customer} · Đơn #${ord.id}`;
    $('ord-main-item').innerHTML = `<span class="ord-em">${em}</span> <b>${ord.product_name}</b> <small>(${vnd(ord.unit_price)})</small>`
      + (ordCfg.isDrink ? ' <span class="drink-tag">🥤 Đồ uống</span>' : '')
      + (stockNow <= 0 ? ' <span class="out-tag">HẾT KHO</span>' : '');

    // Các chip yêu cầu chi tiết (có dấu ✓ xanh khi người chơi chọn khớp!)
    const chips = [
      { label: ordCfg.sizeLabels[spec.size] || ('Size ' + (spec.size || 'M')), ok: prep.size === spec.size },
      ...(ordCfg.isDrink ? [] : [{ label: spec.topping || 'Không topping', ok: prep.topping === spec.topping }]),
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
  function handleState(s, sentWatchIds) {
    isOpen = !!s.is_open;
    if (s.server_ts) {
      serverOffsetMs = Number(s.server_ts) * 1000 - Date.now();
    }
    const fresh = (s.orders || []).filter(o => !seenOrderIds.has(o.id));
    fresh.forEach(o => {
      seenOrderIds.add(o.id);
      pendingOrderIds.delete(o.id);
    });
    if (fresh.length) lastId = Math.max(lastId, ...fresh.map(o => o.id));

    if (Array.isArray(sentWatchIds)) {
      sentWatchIds.forEach(id => pendingOrderIds.delete(id));
    }
    (s.waiting_orders || []).forEach(w => {
      if (w.id && !seenOrderIds.has(w.id)) pendingOrderIds.add(w.id);
    });

    waitingOrders = Array.isArray(s.waiting_orders) ? s.waiting_orders : [];
    if (waitingOrders.length && !waitingOrders.some(o => o.id === selectedOrderId)) {
      selectedOrderId = waitingOrders[0].id;
      if (!prep.product_id) {
        const nextCfg = currentBizConfig(waitingOrders[0].product_name);
        if (!nextCfg.level1.includes(prep.level1)) prep.level1 = nextCfg.level1[0] || '';
        if (!nextCfg.level2.includes(prep.level2)) prep.level2 = nextCfg.level2[0] || '';
        if (nextCfg.isDrink) prep.topping = '';
      }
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
      if (typeof scene.seedDiners === 'function' && Array.isArray(s.orders) && s.orders.length) {
        scene.seedDiners(s.orders.map(o => ({
          ...o,
          emoji: pEmoji(o.product_name, (products.find(x => Number(x.product_id) === Number(o.product_id)) || {}).emoji)
        })));
      }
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
      const sentWatch = [...pendingOrderIds];
      const s = await api('shop-tick.php', { shop_id: SHOP_ID, since_id: lastId, watch_ids: sentWatch });
      handleState(s, sentWatch);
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

  // Đếm ngược thanh kiên nhẫn & chuyển pha lựa đồ -> thử đồ -> ra quầy/ra về mỗi giây
  let lastFashionStageKey = '';
  setInterval(() => {
    if (!waitingOrders.length) return;
    renderQueueAndOrder();
    if (isFashionShop()) {
      const ord = activeOrder();
      const stKey = ord ? `${ord.id}:${fashionStageOf(ord)}` : '';
      const ordStage = ord ? fashionStageOf(ord) : null;
      if (stKey !== lastFashionStageKey || (ordStage && ordStage !== 'checkout')) {
        lastFashionStageKey = stKey;
        renderFashionWorkstation();
      }
      const nowSec = Math.floor((Date.now() + serverOffsetMs) / 1000);
      const shouldSync = waitingOrders.some(o => {
        const sp = o.order_spec || {};
        if (sp.likes_item === false && nowSec >= Number(sp.fit_end_ts || 0) + 5) return true;
        return remainingSec(o) === 0;
      });
      if (shouldSync && Date.now() - lastFashionTickReqAt > 1800) {
        lastFashionTickReqAt = Date.now();
        tick();
      }
      return;
    }
    if (waitingOrders.some(o => remainingSec(o) === 0)) {
      tick();
    }
  }, 1000);

  // Phục vụ khách
  async function submitServe(action) {
    const ord = activeOrder();
    if (!ord || serving) return;
    const fashionMode = isFashionShop();
    if (fashionMode && action === 'serve') {
      const stage = fashionStageOf(ord);
      if (stage !== 'checkout') {
        playTone('err');
        toast(stage === 'browsing' ? '⏳ Khách đang lựa đồ!' : stage === 'fitting' ? '🚪 Khách đang trong phòng thử đồ!' : '👋 Khách không ưng và đang ra về!');
        return;
      }
      if (checkedPriceOrderId !== ord.id) {
        playTone('err');
        toast('✋ Hãy cầm món hàng trên quầy để check giá trước khi tính tiền!');
        return;
      }
    }
    serving = true;
    renderPrepArea();
    try {
      const prepPayload = action === 'serve'
        ? (fashionMode ? { ...prep, product_id: Number(ord.product_id), size: (ord.order_spec && ord.order_spec.size) || 'M', checked_price: true } : prep)
        : undefined;
      const sentWatch = [...pendingOrderIds];
      const res = await api('serve-order.php', {
        shop_id: SHOP_ID,
        order_id: ord.id,
        action,
        prep: prepPayload,
        since_id: lastId,
        watch_ids: sentWatch
      });
      if (action === 'serve') {
        playTone('cash');
        const pObj = products.find(x => Number(x.product_id) === Number(ord.product_id));
        const servedInfo = {
          orderId: ord.id,
          customer: ord.customer,
          productName: ord.product_name,
          emoji: pEmoji(ord.product_name, pObj && pObj.emoji),
          businessTypeId: shopInfo ? Number(shopInfo.business_type_id) : 1,
          isDrink: isDrinkInFoodShop(ord.product_name),
          spec: { ...(ord.order_spec || {}), size: prep.size, topping: prep.topping, level1: prep.level1, level2: prep.level2 },
          avatarSeed: (ord.order_spec && ord.order_spec.avatar_seed) || ord.id
        };
        if (scene && res.feedback) scene.celebrateServe(res.feedback.total, res.feedback.tip, servedInfo);
        toast(`✅ ${res.feedback.message} (+${vnd(res.feedback.total)})`, 'ok');
        resetPrep('');
      } else {
        playTone('tap');
        toast(`😔 ${res.feedback.message}`);
      }
      handleState(res.state, sentWatch);
    } catch (e) {
      playTone('err');
      toast('❌ ' + e.message, 'err');
      if (e.status === 409) tick();
    } finally {
      serving = false;
      renderPrepArea();
    }
  }

  // Đọc thiết kế từ map.php (localStorage theo user_id) để đồng bộ màu sắc & trang trí vào trong quán
  function loadSavedFacade(shopId, userId) {
    try {
      const keys = [];
      if (userId) keys.push('startupStreetDesigns_u' + userId);
      keys.push('ss_designs');
      for (const k of keys) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const designs = JSON.parse(raw || '{}');
        const hit = Object.values(designs).find(d => Number(d.shopId) === Number(shopId));
        if (hit) return hit;
      }
      return null;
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
        const sentWatch = [...pendingOrderIds];
        const s = await api('shop-open.php', { shop_id: SHOP_ID, open: !isOpen, since_id: lastId, watch_ids: sentWatch });
        handleState(s, sentWatch);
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

    $('fw-btn-rescan').addEventListener('click', () => {
      const ord = activeOrder();
      if (ord) pickFashionItemToCheck(enrichFashionOrder(ord));
    });
    $('fw-btn-dismiss').addEventListener('click', () => submitServe('dismiss'));
    $('fw-btn-pay').addEventListener('click', () => submitServe('serve'));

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
      const [d, me] = await Promise.all([
        api('get-shop-products.php?shop_id=' + SHOP_ID),
        api('auth/me.php').catch(() => null)
      ]);
      shopInfo = d.shop;
      products = d.products || [];
      $('shopName').textContent = d.shop.name;

      const facade = loadSavedFacade(SHOP_ID, me && me.user_id);
      scene = ShopScene.mount($('stage'), {
        shopId: SHOP_ID,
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
