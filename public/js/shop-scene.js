/*
 * shop-scene.js — Cảnh nội thất cửa hàng 2D cozy đa tầng + khách hàng cầm món rời đi / lên tầng ăn uống / vào phòng thay đồ
 *
 * Dùng AvatarRenderer (từ js/avatar.js) khi có, giúp nhân vật đồng bộ và biểu cảm theo độ kiên nhẫn (5 phút).
 * Hỗ trợ đầy đủ 6 loại hình kinh doanh:
 *   1: Trà sữa & đồ uống (3 tầng: Quầy + Tầng 2 ăn uống + Tầng 3 sân thượng)
 *   2: Quán ăn nhỏ       (3 tầng: Quầy + Tầng 2 ăn uống + Tầng 3 sân thượng)
 *   3: Tiệm bánh         (3 tầng: Quầy + Tầng 2 ăn uống + Tầng 3 sân thượng)
 *   4: Shop quần áo      (2 tầng: Tầng 1 có Buồng thay đồ + Tầng 2 Phòng thay đồ VIP)
 *   5: Tiệm hoa          (Mua mang đi: khách cầm đúng bó hoa / chậu cây / hộp quà đi ra)
 *   6: Tạp hóa nhỏ       (Mua mang đi: khách cầm đúng túi gạo / dầu ăn / thùng mì / nước đi ra)
 */
(function (global) {
  'use strict';

  const THEMES = {
    1: {
      name: 'Trà sữa & đồ uống',
      wallTop: '#fbf0d9', wallBot: '#d9ead3', awning1: '#e06358', awning2: '#fff7e6',
      accent: '#7ab567', equipment: 'tea', floors: [1, 2, 3], mode: 'dine'
    },
    2: {
      name: 'Quán ăn nhỏ',
      wallTop: '#fdf0dc', wallBot: '#f5cfa8', awning1: '#d96b38', awning2: '#fff5e4',
      accent: '#d96b38', equipment: 'food', floors: [1, 2, 3], mode: 'dine'
    },
    3: {
      name: 'Tiệm bánh',
      wallTop: '#faecd8', wallBot: '#ebd2b4', awning1: '#c87d4b', awning2: '#fff8ec',
      accent: '#c87d4b', equipment: 'bakery', floors: [1, 2, 3], mode: 'dine'
    },
    4: {
      name: 'Shop quần áo',
      wallTop: '#f3effa', wallBot: '#dce6f5', awning1: '#6c88c4', awning2: '#ffffff',
      accent: '#6c88c4', equipment: 'fashion', floors: [1, 2], mode: 'fashion'
    },
    5: {
      name: 'Tiệm hoa',
      wallTop: '#fdf0f4', wallBot: '#e3efd8', awning1: '#e285a3', awning2: '#fff9fb',
      accent: '#df7899', equipment: 'flower', floors: [1], mode: 'takeaway'
    },
    6: {
      name: 'Tạp hóa nhỏ',
      wallTop: '#f6eedb', wallBot: '#e8d7b3', awning1: '#4d9078', awning2: '#fff7e6',
      accent: '#4d9078', equipment: 'grocery', floors: [1], mode: 'takeaway'
    }
  };

  // Vị trí các bàn ngồi trên Tầng 2 (tối đa 4 bàn) và Tầng 3 sân thượng (tối đa 3 bàn)
  const FLOOR2_SLOTS = [
    { left: 22, label: 'Bàn 1' },
    { left: 42, label: 'Bàn 2' },
    { left: 62, label: 'Bàn 3' },
    { left: 82, label: 'Bàn 4' }
  ];
  const FLOOR3_SLOTS = [
    { left: 25, label: 'Bàn A' },
    { left: 52, label: 'Bàn B' },
    { left: 79, label: 'Bàn C' }
  ];

  const DINER_TTL_MS = 180000; // Khách ngồi ăn/uống trên tầng trong ~3 phút thực

  function normText(s) {
    return String(s || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function avatarSvg(profile, opts) {
    if (global.AvatarRenderer && typeof global.AvatarRenderer.avatarSVG === 'function') {
      return global.AvatarRenderer.avatarSVG(profile, '0 0 180 240', 180, 240, opts);
    }
    return '<svg viewBox="0 0 180 240"><circle cx="90" cy="70" r="28" fill="#ffd6a5"/></svg>';
  }

  function randomProfile(seed) {
    if (global.AvatarRenderer && typeof global.AvatarRenderer.randomAvatarProfile === 'function') {
      return global.AvatarRenderer.randomAvatarProfile(seed);
    }
    return { avatar_skin_tone: 2, avatar_hair_style: 0, avatar_outfit: 0 };
  }

  function drinkLiquidColor(name) {
    const n = normText(name);
    if (/matcha|luc tra/.test(n)) return '#76b85a';
    if (/tra dao|cam|thai/.test(n)) return '#e5884a';
    if (/ca phe|coca|pepsi|coffee/.test(n)) return '#5c3420';
    if (/nuoc suoi|khoang|lavie|aquafina|dasani/.test(n)) return '#9ee0ff';
    if (/sting|dau|hong tra/.test(n)) return '#d94848';
    if (/sprite|7up|chanh|soda/.test(n)) return '#b8eb9b';
    if (/nuoc ngot/.test(n)) return '#e05a47';
    return '#d8a46c';
  }

  /**
   * Vẽ vật phẩm khách ĐANG CẦM TRÊN TAY (đồ ăn, ly nước, bó hoa, túi gạo, chai dầu, thùng mì, túi quần áo...).
   * Trả về chuỗi SVG nhỏ gọn để gắn vào tay khách khi rời quầy hoặc đặt trên bàn tầng 2/3.
   */
  function heldItemSvg(info) {
    const bt = Number((info && info.businessTypeId) || 1);
    const name = String((info && info.productName) || '');
    const n = normText(name);
    const em = (info && info.emoji) || '📦';
    const isDrink = !!(info && info.isDrink) || bt === 1;
    const spec = (info && info.spec) || {};

    // ── Tiệm hoa (btId = 5): cầm đúng bó hoa / chậu cây / hộp quà ──
    if (bt === 5) {
      if (/chau cay|cay mini|sen da/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <path d="M22 46 H58 L52 72 H28 Z" fill="#cf7650" stroke="#4a2a16" stroke-width="3" stroke-linejoin="round"/>
          <rect x="19" y="40" width="42" height="9" rx="4" fill="#df8962" stroke="#4a2a16" stroke-width="2.5"/>
          <path d="M40 42 C30 28 20 30 20 18 C32 16 40 28 40 42 Z" fill="#6ab04c" stroke="#3a5e28" stroke-width="2.2"/>
          <path d="M40 42 C50 28 60 30 60 18 C48 16 40 28 40 42 Z" fill="#81c764" stroke="#3a5e28" stroke-width="2.2"/>
          <ellipse cx="40" cy="24" rx="7" ry="12" fill="#92d474" stroke="#3a5e28" stroke-width="2"/>
        </svg>`;
      }
      if (/hop qua/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <rect x="16" y="32" width="48" height="38" rx="6" fill="#f7a8bc" stroke="#4a2a16" stroke-width="3"/>
          <rect x="13" y="24" width="54" height="12" rx="4" fill="#e86f8f" stroke="#4a2a16" stroke-width="2.6"/>
          <rect x="35" y="24" width="10" height="46" fill="#ffe07d" stroke="#4a2a16" stroke-width="2"/>
          <path d="M40 24 C26 8 18 22 40 24 C62 22 54 8 40 24 Z" fill="#ffe07d" stroke="#4a2a16" stroke-width="2.2"/>
        </svg>`;
      }
      if (/huong duong/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <path d="M22 30 L58 30 L44 74 H36 Z" fill="#e6c496" stroke="#4a2a16" stroke-width="2.8" stroke-linejoin="round"/>
          <circle cx="30" cy="26" r="11" fill="#ffcf33" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="30" cy="26" r="5" fill="#6b4423"/>
          <circle cx="50" cy="26" r="11" fill="#ffcf33" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="50" cy="26" r="5" fill="#6b4423"/>
          <circle cx="40" cy="17" r="12" fill="#ffe047" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="40" cy="17" r="5.5" fill="#5e3a1e"/>
          <path d="M31 54 Q40 48 49 54" stroke="#e25d70" stroke-width="5" stroke-linecap="round" fill="none"/>
        </svg>`;
      }
      // Hoa hồng hoặc bó hoa nói chung
      const petal1 = /hong/.test(n) ? '#e84c65' : '#e495c4';
      const petal2 = /hong/.test(n) ? '#ff7b90' : '#f7b8db';
      const wrapCol = spec.topping === 'Giấy pastel' ? '#ffdbe8' : '#e6c496';
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M18 30 L62 30 L44 75 H36 Z" fill="${wrapCol}" stroke="#4a2a16" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="29" cy="25" r="9" fill="${petal1}" stroke="#4a2a16" stroke-width="2"/>
        <circle cx="51" cy="25" r="9" fill="${petal1}" stroke="#4a2a16" stroke-width="2"/>
        <circle cx="40" cy="18" r="10" fill="${petal2}" stroke="#4a2a16" stroke-width="2"/>
        <circle cx="40" cy="28" r="8" fill="${petal1}" stroke="#4a2a16" stroke-width="2"/>
        <path d="M30 53 L50 53" stroke="#d9425c" stroke-width="5" stroke-linecap="round"/>
        <circle cx="40" cy="53" r="4.5" fill="#ff7c92" stroke="#4a2a16" stroke-width="1.8"/>
      </svg>`;
    }

    // ── Tạp hóa nhỏ (btId = 6): cầm đúng túi gạo / chai dầu / thùng mì / nước suối / túi hàng ──
    if (bt === 6) {
      if (/gao/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <path d="M22 22 Q40 14 58 22 L62 66 Q40 74 18 66 Z" fill="#fffaf0" stroke="#4a2a16" stroke-width="3"/>
          <path d="M26 22 Q40 28 54 22" stroke="#d96b38" stroke-width="4" fill="none"/>
          <rect x="24" y="34" width="32" height="20" rx="5" fill="#e86f51"/>
          <text x="40" y="48" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">GẠO</text>
        </svg>`;
      }
      if (/dau an|chai/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <rect x="33" y="10" width="14" height="9" rx="3" fill="#e04338" stroke="#4a2a16" stroke-width="2.4"/>
          <path d="M33 19 L24 32 V66 Q24 72 30 72 H50 Q56 72 56 66 V32 L47 19 Z" fill="#f5c43d" stroke="#4a2a16" stroke-width="2.8"/>
          <rect x="27" y="40" width="26" height="18" rx="4" fill="#fff6dd" stroke="#d96b38" stroke-width="2"/>
          <text x="40" y="53" text-anchor="middle" font-size="9" font-weight="800" fill="#c94a2a">DẦU</text>
        </svg>`;
      }
      if (/mi goi|thung/.test(n) && !/nuoc/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <rect x="10" y="24" width="60" height="44" rx="6" fill="#d9a168" stroke="#4a2a16" stroke-width="3"/>
          <line x1="10" y1="36" x2="70" y2="36" stroke="#4a2a16" stroke-width="2.2"/>
          <rect x="20" y="42" width="40" height="18" rx="4" fill="#e04f3a"/>
          <text x="40" y="55" text-anchor="middle" font-size="11" font-weight="800" fill="#fff6aa">MÌ</text>
        </svg>`;
      }
      if (/nuoc suoi|nuoc khoang|nuoc/.test(n)) {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <rect x="12" y="26" width="56" height="42" rx="8" fill="#52b6e8" stroke="#4a2a16" stroke-width="3"/>
          <rect x="18" y="34" width="12" height="26" rx="4" fill="#dff5ff" opacity=".9"/>
          <rect x="34" y="34" width="12" height="26" rx="4" fill="#dff5ff" opacity=".9"/>
          <rect x="50" y="34" width="12" height="26" rx="4" fill="#dff5ff" opacity=".9"/>
          <rect x="18" y="42" width="44" height="12" rx="3" fill="#1e6fa8"/>
          <text x="40" y="51" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff">NƯỚC</text>
        </svg>`;
      }
      // Túi tạp hóa hiển thị đúng emoji sản phẩm
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M26 28 Q26 12 40 12 Q54 12 54 28" stroke="#4a2a16" stroke-width="3.5" fill="none"/>
        <path d="M16 28 H64 L60 72 H20 Z" fill="#f0d39a" stroke="#4a2a16" stroke-width="3" stroke-linejoin="round"/>
        <text x="40" y="56" text-anchor="middle" font-size="28">${escHtml(em)}</text>
      </svg>`;
    }

    // ── Shop quần áo (btId = 4): túi thời trang xinh xắn có emoji món ──
    if (bt === 4) {
      const bagCol = spec.level2 === 'Quà tặng' ? '#f7b2c4' : '#7ea2dc';
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M27 28 Q27 11 40 11 Q53 11 53 28" stroke="#4a2a16" stroke-width="3.5" fill="none"/>
        <rect x="15" y="28" width="50" height="44" rx="7" fill="${bagCol}" stroke="#4a2a16" stroke-width="3"/>
        <text x="40" y="58" text-anchor="middle" font-size="26">${escHtml(em)}</text>
      </svg>`;
    }

    // ── Đồ uống (Trà sữa btId=1 HOẶC món nước trong Quán ăn btId=2) ──
    if (isDrink) {
      const liq = drinkLiquidColor(name);
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M48 24 L56 6" stroke="#d95b4f" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M22 24 H58 L52 70 Q40 74 28 70 Z" fill="#fffaf2" stroke="#4a2a16" stroke-width="3" stroke-linejoin="round"/>
        <path d="M25 32 H55 L50 66 Q40 69 30 66 Z" fill="${liq}"/>
        <ellipse cx="40" cy="24" rx="19" ry="5" fill="#fff" stroke="#4a2a16" stroke-width="2.6"/>
        <rect x="29" y="34" width="9" height="8" rx="2" fill="#dff5ff" opacity=".8"/>
        <rect x="42" y="36" width="8" height="7" rx="2" fill="#dff5ff" opacity=".8"/>
      </svg>`;
    }

    // ── Tiệm bánh (btId = 3): túi giấy / hộp bánh ──
    if (bt === 3) {
      if (spec.level2 === 'Hộp quà') {
        return `<svg viewBox="0 0 80 80" class="ss-item-svg">
          <rect x="12" y="30" width="56" height="40" rx="7" fill="#fff1d4" stroke="#4a2a16" stroke-width="3"/>
          <rect x="36" y="30" width="8" height="40" fill="#d96b4b"/>
          <path d="M40 30 C24 14 20 28 40 30 C60 28 56 14 40 30 Z" fill="#d96b4b" stroke="#4a2a16" stroke-width="2.2"/>
          <text x="40" y="57" text-anchor="middle" font-size="22">${escHtml(em)}</text>
        </svg>`;
      }
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M20 26 L60 26 L56 72 H24 Z" fill="#e6c496" stroke="#4a2a16" stroke-width="3" stroke-linejoin="round"/>
        <text x="40" y="56" text-anchor="middle" font-size="26">${escHtml(em)}</text>
      </svg>`;
    }

    // ── Quán ăn nhỏ (btId = 2, món ăn) ──
    if (spec.level2 === 'Mang về') {
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M26 28 Q26 13 40 13 Q54 13 54 28" stroke="#4a2a16" stroke-width="3.5" fill="none"/>
        <path d="M16 28 H64 L60 71 H20 Z" fill="#fff4d6" stroke="#4a2a16" stroke-width="3"/>
        <text x="40" y="56" text-anchor="middle" font-size="26">${escHtml(em)}</text>
      </svg>`;
    }
    // Ăn tại quán: cầm tô / khay món ăn bốc hơi!
    return `<svg viewBox="0 0 80 80" class="ss-item-svg">
      <path d="M28 22 Q25 14 30 8 M40 20 Q37 12 42 6 M52 22 Q49 14 54 8" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".9"/>
      <ellipse cx="40" cy="64" rx="34" ry="8" fill="#b87c4b" stroke="#4a2a16" stroke-width="2.6"/>
      <path d="M14 40 H66 Q66 64 40 64 Q14 64 14 40 Z" fill="#fff8ea" stroke="#4a2a16" stroke-width="2.8"/>
      <ellipse cx="40" cy="40" rx="26" ry="9" fill="#f09a4a" stroke="#4a2a16" stroke-width="2.4"/>
      <text x="40" y="45" text-anchor="middle" font-size="20">${escHtml(em)}</text>
    </svg>`;
  }

  function equipmentSvg(kind) {
    if (kind === 'tea') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="92" width="328" height="34" rx="6" fill="#d9b384" stroke="#4a2a16" stroke-width="3"/>
        <rect x="14" y="98" width="312" height="8" rx="3" fill="#eccca2" opacity=".7"/>
        <g transform="translate(18,16)">
          <rect x="0" y="10" width="44" height="68" rx="8" fill="#f7eedb" stroke="#4a2a16" stroke-width="2.5"/>
          <rect x="6" y="28" width="32" height="36" rx="4" fill="#d6a36c"/>
          <rect x="-2" y="4" width="48" height="9" rx="4" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
          <rect x="18" y="68" width="8" height="14" rx="2" fill="#5b4a42"/>
          <text x="22" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#4a2a16">TRÀ SỮA</text>
        </g>
        <g transform="translate(72,16)">
          <rect x="0" y="10" width="44" height="68" rx="8" fill="#f7eedb" stroke="#4a2a16" stroke-width="2.5"/>
          <rect x="6" y="26" width="32" height="38" rx="4" fill="#77b35d"/>
          <rect x="-2" y="4" width="48" height="9" rx="4" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
          <rect x="18" y="68" width="8" height="14" rx="2" fill="#5b4a42"/>
          <text x="22" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#4a2a16">MATCHA</text>
        </g>
        <g transform="translate(126,16)">
          <rect x="0" y="10" width="44" height="68" rx="8" fill="#f7eedb" stroke="#4a2a16" stroke-width="2.5"/>
          <rect x="6" y="30" width="32" height="34" rx="4" fill="#e5884a"/>
          <rect x="-2" y="4" width="48" height="9" rx="4" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
          <rect x="18" y="68" width="8" height="14" rx="2" fill="#5b4a42"/>
          <text x="22" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#4a2a16">TRÀ ĐÀO</text>
        </g>
        <g transform="translate(180,16)">
          <rect x="0" y="10" width="44" height="68" rx="8" fill="#f7eedb" stroke="#4a2a16" stroke-width="2.5"/>
          <rect x="6" y="32" width="32" height="32" rx="4" fill="#6f432b"/>
          <rect x="-2" y="4" width="48" height="9" rx="4" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
          <rect x="18" y="68" width="8" height="14" rx="2" fill="#5b4a42"/>
          <text x="22" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#4a2a16">CÀ PHÊ</text>
        </g>
        <g transform="translate(244,12)">
          <rect x="4" y="16" width="66" height="68" rx="10" fill="#e67e5a" stroke="#4a2a16" stroke-width="2.5"/>
          <rect x="14" y="28" width="46" height="22" rx="4" fill="#3a2a24"/>
          <circle cx="24" cy="39" r="4" fill="#7ce070"/>
          <rect x="34" y="35" width="20" height="8" rx="3" fill="#f7d36a"/>
          <ellipse cx="37" cy="10" rx="22" ry="7" fill="#fff7e6" stroke="#4a2a16" stroke-width="2"/>
          <rect x="20" y="54" width="34" height="26" rx="4" fill="#fbe9cf" stroke="#4a2a16" stroke-width="2"/>
        </g>
      </svg>`;
    }
    if (kind === 'food') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="90" width="328" height="36" rx="6" fill="#d49e6a" stroke="#4a2a16" stroke-width="3"/>
        <rect x="20" y="44" width="128" height="48" rx="8" fill="#5a4a42" stroke="#4a2a16" stroke-width="2.5"/>
        <rect x="30" y="52" width="108" height="28" rx="4" fill="#2e2420"/>
        <path d="M40 52 V80 M60 52 V80 M80 52 V80 M100 52 V80 M120 52 V80" stroke="#999" stroke-width="2.5"/>
        <ellipse cx="62" cy="66" rx="14" ry="8" fill="#c95b36" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="102" cy="66" rx="15" ry="8" fill="#b84d2a" stroke="#4a2a16" stroke-width="1.5"/>
        <rect x="166" y="42" width="76" height="50" rx="10" fill="#c8d0d8" stroke="#4a2a16" stroke-width="2.5"/>
        <ellipse cx="204" cy="44" rx="36" ry="9" fill="#e87a42" stroke="#4a2a16" stroke-width="2"/>
        <path d="M188 26 Q183 18 190 10 M205 24 Q200 15 207 7 M220 27 Q215 19 222 12" stroke="#ffffff" stroke-width="2.5" fill="none" opacity=".8" stroke-linecap="round"/>
        <rect x="260" y="52" width="22" height="38" rx="5" fill="#e8b85a" stroke="#4a2a16" stroke-width="2"/>
        <rect x="290" y="48" width="26" height="42" rx="5" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
        <path d="M298 30 L300 48 M304 28 L304 48 M310 31 L308 48" stroke="#f2d69b" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    }
    if (kind === 'bakery') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="92" width="328" height="34" rx="6" fill="#cfa072" stroke="#4a2a16" stroke-width="3"/>
        <rect x="20" y="20" width="136" height="74" rx="12" fill="#c96b4b" stroke="#4a2a16" stroke-width="2.8"/>
        <path d="M40 82 V50 Q40 34 88 34 Q136 34 136 50 V82 Z" fill="#ffbe55" stroke="#4a2a16" stroke-width="2.5"/>
        <ellipse cx="70" cy="70" rx="14" ry="8" fill="#d9893e" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="106" cy="70" rx="14" ry="8" fill="#d9893e" stroke="#4a2a16" stroke-width="1.5"/>
        <rect x="172" y="26" width="146" height="68" rx="8" fill="#dff3fa" fill-opacity=".85" stroke="#4a2a16" stroke-width="2.5"/>
        <line x1="174" y1="60" x2="316" y2="60" stroke="#4a2a16" stroke-width="2.2"/>
        <circle cx="204" cy="49" r="9" fill="#f4b6c2" stroke="#4a2a16" stroke-width="1.5"/>
        <circle cx="244" cy="49" r="9" fill="#f7d378" stroke="#4a2a16" stroke-width="1.5"/>
        <circle cx="284" cy="49" r="9" fill="#8b5a3c" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="214" cy="80" rx="16" ry="8" fill="#d9944a" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="272" cy="80" rx="16" ry="8" fill="#e5a760" stroke="#4a2a16" stroke-width="1.5"/>
      </svg>`;
    }
    if (kind === 'fashion') {
      return `<svg viewBox="0 0 230 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="96" width="218" height="30" rx="6" fill="#d7c2a3" stroke="#4a2a16" stroke-width="3"/>
        <line x1="20" y1="22" x2="152" y2="22" stroke="#4a2a16" stroke-width="4" stroke-linecap="round"/>
        <line x1="26" y1="22" x2="26" y2="96" stroke="#4a2a16" stroke-width="3.5"/>
        <line x1="146" y1="22" x2="146" y2="96" stroke="#4a2a16" stroke-width="3.5"/>
        <path d="M36 34 L50 26 L64 34 L60 74 H40 Z" fill="#6ca0dc" stroke="#4a2a16" stroke-width="2"/>
        <path d="M72 34 L86 26 L100 34 L106 80 H66 Z" fill="#ee869e" stroke="#4a2a16" stroke-width="2"/>
        <path d="M108 34 L122 26 L136 34 L132 74 H112 Z" fill="#f0c250" stroke="#4a2a16" stroke-width="2"/>
        <rect x="164" y="16" width="52" height="80" rx="26" fill="#d9f0fa" stroke="#b9835a" stroke-width="4.5"/>
        <path d="M178 40 L198 28 M176 56 L204 40" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>
      </svg>`;
    }
    if (kind === 'flower') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="94" width="328" height="32" rx="6" fill="#d9b28a" stroke="#4a2a16" stroke-width="3"/>
        <g transform="translate(26,38)">
          <path d="M6 26 H46 L40 56 H12 Z" fill="#c7956d" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="18" cy="18" r="9" fill="#e96a7c" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="34" cy="18" r="9" fill="#f48498" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="26" cy="10" r="9" fill="#e95267" stroke="#4a2a16" stroke-width="1.6"/>
        </g>
        <g transform="translate(96,34)">
          <path d="M6 30 H46 L40 60 H12 Z" fill="#9fc088" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="18" cy="20" r="9" fill="#f7c844" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="34" cy="20" r="9" fill="#f7c844" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="26" cy="11" r="9" fill="#ffda66" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="26" cy="11" r="4" fill="#6b4423"/>
        </g>
        <g transform="translate(166,40)">
          <path d="M6 24 H46 L40 54 H12 Z" fill="#e8b8c8" stroke="#4a2a16" stroke-width="2"/>
          <circle cx="18" cy="16" r="8" fill="#b49be8" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="34" cy="16" r="8" fill="#d6c2ff" stroke="#4a2a16" stroke-width="1.6"/>
          <circle cx="26" cy="8" r="8" fill="#ffffff" stroke="#4a2a16" stroke-width="1.6"/>
        </g>
        <rect x="242" y="54" width="38" height="38" rx="6" fill="#f7e8c8" stroke="#4a2a16" stroke-width="2"/>
        <circle cx="261" cy="73" r="10" fill="#e65c72" stroke="#4a2a16" stroke-width="1.6"/>
        <ellipse cx="304" cy="78" rx="16" ry="12" fill="#7eb8d6" stroke="#4a2a16" stroke-width="2"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
      <rect x="6" y="94" width="328" height="32" rx="6" fill="#c99b6a" stroke="#4a2a16" stroke-width="3"/>
      <rect x="20" y="14" width="196" height="80" rx="6" fill="#b9835a" stroke="#4a2a16" stroke-width="2.5"/>
      <line x1="22" y1="54" x2="214" y2="54" stroke="#4a2a16" stroke-width="3"/>
      <rect x="34" y="24" width="24" height="28" rx="4" fill="#f0c85a" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="68" y="24" width="24" height="28" rx="4" fill="#e06f5a" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="102" y="24" width="24" height="28" rx="4" fill="#77b56b" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="138" y="22" width="22" height="30" rx="5" fill="#78b7e0" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="172" y="22" width="28" height="30" rx="5" fill="#f2a25c" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="36" y="64" width="34" height="26" rx="4" fill="#fff6dd" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="82" y="64" width="34" height="26" rx="4" fill="#f5d57a" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="128" y="62" width="20" height="28" rx="4" fill="#82c9b0" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="160" y="62" width="38" height="28" rx="4" fill="#e89a70" stroke="#4a2a16" stroke-width="1.6"/>
      <rect x="240" y="48" width="76" height="44" rx="7" fill="#5b6472" stroke="#4a2a16" stroke-width="2.4"/>
      <rect x="252" y="30" width="46" height="18" rx="4" fill="#3a4048" stroke="#4a2a16" stroke-width="2"/>
      <rect x="258" y="34" width="34" height="10" rx="2" fill="#9de89a"/>
    </svg>`;
  }

  function fittingBoothHtml(id, label, occupied, note) {
    return `<button type="button" class="ss-booth ${occupied ? 'is-busy' : ''}" data-booth="${escHtml(id)}" title="${occupied ? 'Khách đang thay đồ' : 'Phòng thay đồ trống'}">
      <div class="ss-booth-sign">
        <span class="ss-booth-dot"></span>
        <span>${escHtml(label)}</span>
      </div>
      <div class="ss-booth-inside">
        <div class="ss-booth-mirror"></div>
        <div class="ss-booth-hook">🪝</div>
        <div class="ss-booth-stool"></div>
      </div>
      <div class="ss-curtain ss-curtain-l"></div>
      <div class="ss-curtain ss-curtain-r"></div>
      <div class="ss-booth-status">${occupied ? escHtml(note || 'Đang thử đồ…') : 'Trống'}</div>
    </button>`;
  }

  const CSS = `
.ss-scene{--wood-d:#4a2a16;--wood:#8a5a3b;--wood-l:#b9835a;--cream:#fff6dd;--ok:#4c8a26;--no:#a63a31;
  --wall-top:#fbf0d9;--wall-bot:#d9ead3;--awn1:#e06358;--awn2:#fff7e6;
  position:relative;width:100%;height:100%;min-height:240px;overflow:hidden;isolation:isolate;
  background:var(--wall-top);font-family:'Baloo 2',system-ui,sans-serif;color:var(--wood-d);user-select:none}

/* Thanh chuyển tầng (góc trên phải sân khấu) */
.ss-floor-bar{position:absolute;right:10px;top:30px;z-index:16;display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.ss-fl-btn{display:inline-flex;align-items:center;gap:4px;border:2.5px solid var(--wood-d);border-radius:999px;
  padding:2px 10px;font:800 11.5px/1.25 'Baloo 2',system-ui,sans-serif;background:#fff8eaf0;color:var(--wood-d);
  box-shadow:0 2px 0 #4a2a1644;cursor:pointer;transition:transform .12s,background .15s}
.ss-fl-btn:hover{transform:translateY(-1px)}
.ss-fl-btn.active{background:#ffd970;border-color:#8a4f12;box-shadow:0 2px 0 #8a4f12}
.ss-fl-btn .ss-fl-cnt{background:#4c8a26;color:#fff;font-size:10px;border-radius:999px;padding:0 5px}
.ss-fl-btn .ss-fl-wait{background:#d95b4f;color:#fff;font-size:10px;border-radius:999px;padding:0 5px;animation:ss-pulse-b .9s ease-in-out infinite alternate}
.ss-fl-tag{border:2px solid var(--wood);border-radius:999px;padding:2px 10px;font:800 11px/1.25 'Baloo 2',system-ui,sans-serif;
  background:#fff6dded;color:var(--wood-d)}
@keyframes ss-pulse-b{to{transform:scale(1.12)}}

/* Layer từng tầng */
.ss-layer{position:absolute;inset:0;display:none}
.ss-scene[data-floor="1"] .ss-layer-f1,
.ss-scene[data-floor="2"] .ss-layer-f2,
.ss-scene[data-floor="3"] .ss-layer-f3{display:block}

/* Tường & sàn gỗ ấm áp */
.ss-wall{position:absolute;left:0;right:0;top:0;bottom:34%;
  background:linear-gradient(180deg,var(--wall-top) 0 60%,var(--wall-bot) 60% 100%);
  border-bottom:6px solid #7a5336}
.ss-wall::before{content:'';position:absolute;inset:0 0 40% 0;
  background:repeating-linear-gradient(90deg,#0000 0 46px,#b99d7320 46px 48px)}
.ss-wall::after{content:'';position:absolute;left:0;right:0;top:60%;height:6px;background:#b9835a;border-top:2px solid #7a5336}
.ss-floor{position:absolute;left:0;right:0;top:66%;bottom:0;
  background:repeating-linear-gradient(90deg,#0000 0 110px,#5e3a202e 110px 113px),
             repeating-linear-gradient(0deg,var(--floor-a,#d7a670) 0 38px,var(--floor-b,#cb9761) 38px 76px)}
.ss-floor::after{content:'';position:absolute;inset:0;background:linear-gradient(#0002,#0000 45%)}

/* Mái hiên & dây đèn trang trí */
.ss-valance{position:absolute;left:0;right:0;top:0;height:24px;z-index:4;
  background:repeating-linear-gradient(90deg,var(--awn1) 0 26px,var(--awn2) 26px 52px);
  border-bottom:4px solid var(--wood-d);box-shadow:0 3px 0 #0002}
.ss-fairy{position:absolute;left:0;right:0;top:24px;height:18px;z-index:3;pointer-events:none;
  display:flex;justify-content:space-around;padding:0 4%}
.ss-fairy i{width:9px;height:11px;border-radius:50%;background:#ffe27a;border:2px solid var(--wood-d);
  box-shadow:0 0 10px 3px #ffd34d88;margin-top:3px;animation:ss-glow 2.4s ease-in-out infinite alternate}
.ss-fairy i:nth-child(even){background:#ff9f87;box-shadow:0 0 10px 3px #ff9f8788;animation-delay:.8s}
@keyframes ss-glow{from{opacity:.75}to{opacity:1;transform:scale(1.08)}}

/* Đèn thả trần */
.ss-lamp{position:absolute;top:24px;width:3px;height:8%;background:var(--wood-d);z-index:2}
.ss-lamp::after{content:'';position:absolute;left:-16px;top:100%;width:35px;height:19px;border-radius:18px 18px 5px 5px;
  background:#ffd468;border:2.5px solid var(--wood-d);box-shadow:0 10px 30px 8px #ffd36b66}

/* Cửa ra vào */
.ss-door{position:absolute;left:2.5%;bottom:34%;width:10.5%;max-width:110px;min-width:74px;height:52%;z-index:1;
  background:linear-gradient(90deg,#a66f43,#c08654 50%,#a66f43);border:4px solid var(--wood-d);border-bottom:0;border-radius:10px 10px 0 0}
.ss-door::before{content:'';position:absolute;left:14%;right:14%;top:11%;height:34%;background:#bfe3f5;border:3.5px solid var(--wood-d);border-radius:6px}
.ss-door::after{content:'';position:absolute;right:10%;top:57%;width:8px;height:8px;border-radius:50%;background:#f2b441;border:2px solid var(--wood-d)}
.ss-sign{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;padding:1px 7px;border-radius:7px;
  background:var(--cream);border:2.5px solid var(--wood-d);font-weight:800;font-size:11px;white-space:nowrap;color:var(--ok)}
.ss-scene.is-closed .ss-sign{color:var(--no)}

/* Cửa sổ phố */
.ss-window{position:absolute;left:16%;top:18%;width:22%;height:32%;z-index:1;border:5px solid var(--wood-d);border-radius:10px;overflow:hidden;
  background:linear-gradient(#bde3f7 0 58%,#cfc0a9 58% 100%);box-shadow:inset 0 0 0 3px #fff6dd88}
.ss-window::after{content:'';position:absolute;left:50%;top:0;bottom:0;width:4px;margin-left:-2px;background:var(--wood-d)}
.ss-walker{position:absolute;bottom:2%;left:-22%;height:68%;aspect-ratio:3/4;transition:left 6s linear}
.ss-walker svg{display:block;width:100%;height:100%}
.ss-walker i{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font:700 10px/1 'Baloo 2',system-ui,sans-serif;font-style:normal;
  white-space:nowrap;background:var(--cream);border:2px solid var(--wood);border-radius:8px;padding:2px 6px}

/* Bảng menu treo tường */
.ss-menuboard{position:absolute;left:41%;top:17%;width:18%;min-width:130px;max-height:38%;z-index:1;
  background:#36493a;border:5px solid var(--wood-d);border-radius:10px;padding:5px 8px;color:#fff8e6;
  box-shadow:0 4px 0 #0002;overflow:hidden}
.ss-menuboard h4{font-size:10px;text-align:center;color:#ffd978;letter-spacing:.5px;border-bottom:1px dashed #ffffff44;margin-bottom:3px;padding-bottom:1px}
.ss-menuboard ul{list-style:none;font-size:10px;line-height:1.35;display:flex;flex-direction:column;gap:1px}
.ss-menuboard li{display:flex;justify-content:space-between;gap:4px;white-space:nowrap;overflow:hidden}
.ss-menuboard li span{overflow:hidden;text-overflow:ellipsis}

/* Cầu thang gỗ dẫn lên tầng 2 / xuống tầng 1 */
.ss-stairs{position:absolute;right:1.5%;bottom:34%;width:92px;height:52%;z-index:3;border:3.5px solid var(--wood-d);border-bottom:0;
  border-radius:10px 10px 0 0;background:linear-gradient(135deg,#c99463 0 22%,#b07a4b 22% 44%,#c99463 44% 66%,#b07a4b 66% 100%);
  cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:6px;
  box-shadow:inset 0 0 0 2px #fff6dd44,0 3px 0 #0002;transition:filter .15s,transform .12s}
.ss-stairs:hover{filter:brightness(1.06);transform:translateY(-2px)}
.ss-stairs::after{content:'';position:absolute;left:10px;right:10px;bottom:8px;top:36%;
  background:repeating-linear-gradient(0deg,#8a5a3b 0 6px,#e6c294 6px 14px);border:2px solid var(--wood-d);border-radius:4px}
.ss-stairs span{position:relative;z-index:1;background:#ffd970;border:2px solid var(--wood-d);border-radius:8px;
  padding:1px 6px;font:800 10px/1.2 'Baloo 2',system-ui,sans-serif;color:var(--wood-d);white-space:nowrap}

/* Thiết bị cửa hàng theo loại hình */
.ss-equip{position:absolute;right:11%;bottom:34%;width:30%;max-width:340px;z-index:1;pointer-events:none}
.ss-scene[data-mode="takeaway"] .ss-equip{right:2.5%;width:36%;max-width:390px}
.ss-scene[data-mode="fashion"] .ss-equip{right:24%;width:22%;max-width:240px}
.ss-equip-svg{display:block;width:100%;height:auto;filter:drop-shadow(0 3px 0 #0002)}

.ss-plant{position:absolute;z-index:1;bottom:34.5%;font-size:clamp(26px,4.5vh,46px);line-height:1;pointer-events:none}

/* ── Phòng / buồng thay đồ (Shop quần áo) ── */
.ss-booth{position:relative;width:106px;height:152px;border:4px solid var(--wood-d);border-bottom:0;border-radius:14px 14px 0 0;
  background:#3f2c25;padding:0;overflow:hidden;cursor:pointer;box-shadow:0 4px 0 #0003}
.ss-booth-f1{position:absolute;right:11%;bottom:34%;z-index:2;width:98px;height:52%;min-height:122px;max-height:164px}
.ss-booth-sign{position:absolute;left:50%;top:5px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:4px;
  background:#fff6dd;border:2px solid var(--wood-d);border-radius:999px;padding:1px 7px;font:800 9.5px/1.2 'Baloo 2',system-ui,sans-serif;white-space:nowrap;color:var(--wood-d)}
.ss-booth-dot{width:7px;height:7px;border-radius:50%;background:#4ea832;border:1px solid var(--wood-d)}
.ss-booth.is-busy .ss-booth-dot{background:#e89b1e;box-shadow:0 0 6px #ffbe40}
.ss-booth-inside{position:absolute;inset:24px 6px 0 6px;background:linear-gradient(#f8e8c8,#e2c69c);border-radius:6px 6px 0 0;overflow:hidden}
.ss-booth-mirror{position:absolute;left:50%;top:10px;transform:translateX(-50%);width:48%;height:62%;border-radius:18px 18px 6px 6px;
  background:linear-gradient(135deg,#dff4ff,#b8dff2);border:2.5px solid #8c6244}
.ss-booth-hook{position:absolute;right:8px;top:16px;font-size:13px}
.ss-booth-stool{position:absolute;left:12%;bottom:0;width:28%;height:20%;border-radius:5px 5px 0 0;background:#b97f56;border:2px solid var(--wood-d);border-bottom:0}
.ss-curtain{position:absolute;top:24px;bottom:0;width:48%;z-index:4;
  background:repeating-linear-gradient(90deg,#a75372 0 7px,#c46d8d 7px 14px);border-top:3px solid var(--wood-d);
  transition:transform .55s cubic-bezier(.34,1.2,.64,1)}
.ss-curtain-l{left:0;transform-origin:left center;transform:scaleX(.36);border-right:2px solid var(--wood-d)}
.ss-curtain-r{right:0;transform-origin:right center;transform:scaleX(.36);border-left:2px solid var(--wood-d)}
.ss-booth.is-busy .ss-curtain-l,.ss-booth.is-busy .ss-curtain-r{transform:scaleX(1.06)}
.ss-booth-status{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:6;
  background:#fffdf6ee;border:2px solid var(--wood-d);border-radius:999px;padding:1px 7px;
  font:800 9.5px/1.2 'Baloo 2',system-ui,sans-serif;color:#3d7a1d;white-space:nowrap}
.ss-booth.is-busy .ss-booth-status{background:#fff0c4;color:#8a4f12;animation:ss-glow .8s ease-in-out infinite alternate}

/* ── Khách đang đứng tại quầy ── */
.ss-active-cust{position:absolute;left:28%;bottom:-4%;height:clamp(155px,33vh,270px);aspect-ratio:3/4;z-index:5;
  transform:translateX(-50%) scale(1);transition:transform .35s ease,opacity .3s ease,left .55s ease}
.ss-active-cust.entering{left:9%;transform:translateX(-50%) scale(.5);opacity:.2}
.ss-active-cust .ss-body{width:100%;height:100%}
.ss-active-cust .ss-body svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 5px 4px #0003)}
.ss-active-cust.bob .ss-body{animation:ss-bob .5s ease-in-out infinite}
@keyframes ss-bob{50%{transform:translateY(-3%)}}

/* ── Khách đã nhận món & đang CẦM MÓN trên tay đi ra / lên tầng / vào phòng thay đồ ── */
.ss-depart-cust{position:absolute;left:28%;bottom:-4%;height:clamp(150px,31vh,250px);aspect-ratio:3/4;z-index:7;
  transform:translateX(-50%);pointer-events:none;transition:left 2.1s linear,opacity .5s ease,transform .5s ease}
.ss-depart-cust .ss-body{width:100%;height:100%;animation:ss-walk-bob .32s ease-in-out infinite}
.ss-depart-cust .ss-body svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 5px 4px #0003)}
.ss-held-item{position:absolute;right:-6%;top:36%;width:52%;aspect-ratio:1;z-index:9;
  filter:drop-shadow(0 4px 4px #0003);transform-origin:center bottom;animation:ss-item-sway .55s ease-in-out infinite alternate}
.ss-held-item .ss-item-svg{display:block;width:100%;height:100%}
.ss-depart-bubble{position:absolute;left:50%;top:-14px;transform:translateX(-50%);z-index:10;
  background:#fffdf4;border:2.5px solid var(--wood-d);border-radius:12px;padding:2px 9px;
  font:800 11px/1.2 'Baloo 2',system-ui,sans-serif;color:var(--wood-d);white-space:nowrap;box-shadow:0 3px 0 #0002}
@keyframes ss-walk-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4.5%)}}
@keyframes ss-item-sway{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}

/* ── Tầng 2: Khu ăn uống cozy ── */
.ss-f2-wall{position:absolute;left:0;right:0;top:0;bottom:30%;
  background:linear-gradient(180deg,#fdf1dc 0 62%,#e2e8d0 62% 100%);border-bottom:6px solid #7a5336}
.ss-f2-floor{position:absolute;left:0;right:0;top:70%;bottom:0;
  background:repeating-linear-gradient(90deg,#0000 0 110px,#5e3a2026 110px 113px),
             repeating-linear-gradient(0deg,#cfa06a 0 34px,#c3925c 34px 68px)}
.ss-f2-title{position:absolute;left:50%;top:32px;transform:translateX(-50%);z-index:4;
  background:#36493a;border:3px solid var(--wood-d);border-radius:10px;padding:2px 14px;color:#ffd978;
  font:800 12.5px/1.2 'Baloo 2',system-ui,sans-serif;box-shadow:0 3px 0 #0002;white-space:nowrap}
.ss-f2-win{position:absolute;top:22%;height:34%;width:18%;border:5px solid var(--wood-d);border-radius:10px;
  background:linear-gradient(#bde3f7 0 62%,#d7ccb7 62% 100%);box-shadow:inset 0 0 0 3px #fff6dd88}
.ss-f2-win::after{content:'';position:absolute;left:50%;top:0;bottom:0;width:4px;margin-left:-2px;background:var(--wood-d)}

/* ── Tầng 3: Sân thượng view phố ── */
.ss-f3-sky{position:absolute;left:0;right:0;top:0;bottom:28%;
  background:linear-gradient(180deg,#7ec8f5 0%,#bce5fb 58%,#ffe9c8 100%)}
.ss-cloud{position:absolute;background:#ffffffdd;border-radius:999px;height:22px;width:72px;opacity:.9;animation:ss-drift 18s linear infinite}
.ss-cloud::before,.ss-cloud::after{content:'';position:absolute;background:inherit;border-radius:50%}
.ss-cloud::before{width:34px;height:34px;top:-16px;left:12px}
.ss-cloud::after{width:26px;height:26px;top:-10px;right:12px}
@keyframes ss-drift{from{transform:translateX(-15vw)}to{transform:translateX(115vw)}}
.ss-skyline{position:absolute;left:0;right:0;bottom:28%;height:26%;pointer-events:none;opacity:.55;
  background:repeating-linear-gradient(90deg,#89b0cb 0 42px,#0000 42px 58px,#9ac0d8 58px 94px,#0000 94px 124px);
  mask-image:linear-gradient(0deg,#000 0 70%,#0000 100%)}
.ss-rail{position:absolute;left:0;right:0;bottom:26%;height:42px;z-index:2;border-top:5px solid #6b4423;border-bottom:4px solid #6b4423;
  background:repeating-linear-gradient(90deg,#8a5a3b 0 6px,#0000 6px 32px)}
.ss-f3-deck{position:absolute;left:0;right:0;top:72%;bottom:0;
  background:repeating-linear-gradient(90deg,#0000 0 90px,#5e3a202e 90px 92px),
             repeating-linear-gradient(0deg,#b88354 0 26px,#a87446 26px 52px)}
.ss-umbrella{position:absolute;bottom:48%;width:92px;height:30px;border-radius:999px 999px 10px 10px;
  background:repeating-linear-gradient(90deg,#e06358 0 18px,#fff7e6 18px 36px);border:3px solid var(--wood-d);transform:translateX(-50%);z-index:3}
.ss-umbrella::after{content:'';position:absolute;left:50%;top:100%;width:4px;height:86px;margin-left:-2px;background:var(--wood-d)}

/* ── Bộ bàn ghế & khách đang ngồi ăn/uống ── */
.ss-table-spot{position:absolute;bottom:8%;transform:translateX(-50%);width:130px;height:142px;z-index:5;pointer-events:none}
.ss-chair-l,.ss-chair-r{position:absolute;bottom:6px;width:22px;height:52px;border:3px solid var(--wood-d);border-radius:8px 8px 3px 3px;background:#9e6942}
.ss-chair-l{left:4px}
.ss-chair-r{right:4px}
.ss-diner{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:82px;height:110px;z-index:1}
.ss-diner svg{display:block;width:100%;height:100%}
.ss-diner-bubble{position:absolute;left:50%;top:-12px;transform:translateX(-50%);z-index:4;
  background:#fffdf6;border:2px solid var(--wood-d);border-radius:999px;padding:1px 7px;
  font:800 9.5px/1.2 'Baloo 2',system-ui,sans-serif;white-space:nowrap;color:var(--wood-d)}
.ss-table-top{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);width:96px;height:14px;z-index:2;
  background:#e6be8a;border:3px solid var(--wood-d);border-radius:6px;box-shadow:0 3px 0 #0002}
.ss-table-leg{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:14px;height:30px;z-index:1;
  background:#7c4f2e;border:2.5px solid var(--wood-d);border-top:0}
.ss-table-dish{position:absolute;left:50%;bottom:40px;transform:translateX(-50%);width:42px;height:42px;z-index:3;filter:drop-shadow(0 2px 2px #0003)}
.ss-table-dish .ss-item-svg{display:block;width:100%;height:100%}
.ss-table-empty{position:absolute;left:50%;bottom:48px;transform:translateX(-50%);z-index:2;font-size:10px;font-weight:800;color:#6e4728aa;white-space:nowrap}

/* ── Tầng 2 của Shop quần áo: Phòng thay đồ VIP ── */
.ss-vip-wrap{position:absolute;left:18%;right:18%;bottom:30%;display:flex;justify-content:space-around;align-items:flex-end;gap:16px;z-index:3}
.ss-vip-wrap .ss-booth{width:128px;height:178px}
.ss-sofa{position:absolute;left:50%;bottom:8%;transform:translateX(-50%);width:220px;height:66px;z-index:4;
  background:#c9738c;border:4px solid var(--wood-d);border-radius:20px 20px 10px 10px;box-shadow:0 4px 0 #0002}
.ss-sofa::before{content:'';position:absolute;left:10px;right:10px;bottom:8px;height:26px;background:#e093aa;border:2.5px solid var(--wood-d);border-radius:10px}
.ss-sofa-lbl{position:absolute;left:50%;top:8px;transform:translateX(-50%);font:800 10px/1 'Baloo 2',system-ui,sans-serif;color:#fff8ea;white-space:nowrap}

.ss-pay-pop{position:absolute;left:28%;bottom:54%;transform:translateX(-50%);z-index:11;
  font-weight:800;font-size:22px;color:#3d841c;background:#fffef5ee;border:3px solid #4c8a26;border-radius:12px;
  padding:2px 12px;white-space:nowrap;box-shadow:0 4px 12px #0002;pointer-events:none;opacity:0}
.ss-pay-pop.on{animation:ss-float 1.35s ease-out forwards}
@keyframes ss-float{0%{opacity:0;transform:translate(-50%,14px) scale(.85)}18%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-44px) scale(1.04)}}

.ss-closed{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:8px;
  background:#2a160ab8;backdrop-filter:blur(2px);font-weight:800;font-size:clamp(18px,3vw,30px);color:var(--cream);z-index:18;text-align:center;padding:16px}
.ss-closed small{font-size:14px;font-weight:600;opacity:.9}
.ss-scene.is-closed .ss-closed{display:flex}

/* ── Khách động trong Shop quần áo: lựa đồ -> vào phòng thử -> ưng ra quầy / không ưng ra về ── */
.ss-fashion-layer{position:absolute;inset:0;pointer-events:none;z-index:4}
.ss-fash-cust{position:absolute;bottom:-4%;height:clamp(142px,29vh,235px);aspect-ratio:3/4;
  transform:translateX(-50%);transition:left 1.6s ease-in-out,opacity .45s ease}
.ss-fash-cust .ss-body{width:100%;height:100%}
.ss-fash-cust .ss-body svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 5px 4px #0003)}
.ss-fash-cust.is-browsing .ss-body{animation:ss-browse 1.3s ease-in-out infinite alternate}
.ss-fash-cust.is-leaving .ss-body{animation:ss-walk-bob .34s ease-in-out infinite}
.ss-fash-cust.is-queued{z-index:3;opacity:.9;transform:translateX(-50%) scale(.88)}
.ss-fash-bubble{position:absolute;left:50%;top:-14px;transform:translateX(-50%);z-index:10;
  background:#fffdf4;border:2.5px solid var(--wood-d);border-radius:12px;padding:2px 9px;
  font:800 10.5px/1.2 'Baloo 2',system-ui,sans-serif;color:var(--wood-d);white-space:nowrap;box-shadow:0 3px 0 #0002}
.ss-fash-bubble.dislike{background:#f7eceb;border-color:#9e5c56;color:#6e322c}
.ss-fash-bubble.browse{background:#eef5ff;border-color:#4c6fa8;color:#27477a}
.ss-fash-bubble.ready{background:#eefbe8;border-color:#4c8a26;color:#2a5c12}
.ss-fash-garment{position:absolute;right:-4%;top:36%;width:46%;aspect-ratio:1;z-index:9;filter:drop-shadow(0 3px 3px #0003)}
.ss-fash-garment svg{display:block;width:100%;height:100%}
@keyframes ss-browse{from{transform:translateX(-4px) rotate(-1.5deg)}to{transform:translateX(4px) rotate(1.5deg)}}

@media(max-width:860px){.ss-menuboard{display:none}.ss-equip{width:40%}.ss-booth-f1{width:82px;right:12%}}
@media(max-width:600px){.ss-window{display:none}.ss-equip{width:48%}.ss-table-spot{width:96px}.ss-table-top{width:76px}}
`;

  function injectCss() {
    if (document.getElementById('ss-css')) return;
    const s = document.createElement('style');
    s.id = 'ss-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function storageKey(shopId) {
    return shopId ? 'ss_diners_v1_' + shopId : null;
  }

  function loadDiners(shopId) {
    const k = storageKey(shopId);
    if (!k) return [];
    try {
      const arr = JSON.parse(sessionStorage.getItem(k) || '[]');
      const now = Date.now();
      return Array.isArray(arr) ? arr.filter(d => d && d.expiresAt > now) : [];
    } catch (e) {
      return [];
    }
  }

  function saveDiners(shopId, diners) {
    const k = storageKey(shopId);
    if (!k) return;
    try {
      sessionStorage.setItem(k, JSON.stringify(diners));
    } catch (e) {}
  }

  function mount(root, opts) {
    injectCss();
    const o = Object.assign({ shopId: null, businessTypeId: 1, facade: null }, opts || {});

    let btId = Number(o.businessTypeId) || 1;
    let currentFloor = 1;
    let wantOpen = false;
    let waitingCount = 0;
    let hasWaitingOrder = false;
    let currentCustomerKey = null;
    let currentMood = null;
    let diners = loadDiners(o.shopId);
    let seededFromHistory = false;
    let fittingBusy = { f1: null, v1: null, v2: null }; // lưu ghi chú khách đang thay đồ

    root.classList.add('ss-scene', 'is-closed');
    root.dataset.floor = '1';
    root.dataset.mode = (THEMES[btId] || THEMES[1]).mode;

    root.innerHTML =
      // Thanh chuyển tầng trên góc phải
      '<div class="ss-floor-bar" aria-label="Chọn tầng cửa hàng"></div>' +

      // ── TẦNG 1: QUẦY PHỤC VỤ ──
      '<div class="ss-layer ss-layer-f1">' +
        '<div class="ss-wall"></div><div class="ss-floor"></div>' +
        '<div class="ss-valance"></div>' +
        '<div class="ss-fairy" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>' +
        '<i class="ss-lamp" style="left:28%"></i><i class="ss-lamp" style="left:66%"></i>' +
        '<div class="ss-door"><span class="ss-sign">MỞ CỬA</span></div>' +
        '<div class="ss-window"></div>' +
        '<div class="ss-menuboard"><h4>THỰC ĐƠN</h4><ul></ul></div>' +
        '<div class="ss-equip"></div>' +
        '<div class="ss-f1-booth-slot"></div>' +
        '<button type="button" class="ss-stairs ss-stairs-up" hidden title="Lên Tầng 2"><span>Tầng 2 ↑</span></button>' +
        '<span class="ss-plant" style="left:13%" aria-hidden="true">🪴</span>' +
        '<div class="ss-fashion-layer"></div>' +
        '<div class="ss-active-cust" hidden><div class="ss-body"></div></div>' +
        '<div class="ss-depart-layer"></div>' +
        '<div class="ss-pay-pop"></div>' +
      '</div>' +

      // ── TẦNG 2: KHU ĂN UỐNG (hoặc PHÒNG THAY ĐỒ VIP cho shop quần áo) ──
      '<div class="ss-layer ss-layer-f2"></div>' +

      // ── TẦNG 3: SÂN THƯỢNG ──
      '<div class="ss-layer ss-layer-f3"></div>' +

      // Overlay đóng cửa
      '<div class="ss-closed"><span>🔒 Quán đang đóng cửa</span><small>Bấm "Mở cửa quán" ở thanh trên để đón khách vào quầy</small></div>';

    const floorBar    = root.querySelector('.ss-floor-bar');
    const layerF2     = root.querySelector('.ss-layer-f2');
    const layerF3     = root.querySelector('.ss-layer-f3');
    const sign        = root.querySelector('.ss-sign');
    const windowEl    = root.querySelector('.ss-window');
    const menuUl      = root.querySelector('.ss-menuboard ul');
    const fairyEl     = root.querySelector('.ss-fairy');
    const plantEl     = root.querySelector('.ss-plant');
    const equipEl     = root.querySelector('.ss-equip');
    const boothSlotF1  = root.querySelector('.ss-f1-booth-slot');
    const stairsUpF1   = root.querySelector('.ss-stairs-up');
    const fashionLayer = root.querySelector('.ss-fashion-layer');
    const custEl       = root.querySelector('.ss-active-cust');
    const custBody     = custEl.querySelector('.ss-body');
    const departLayer  = root.querySelector('.ss-depart-layer');
    const payPop       = root.querySelector('.ss-pay-pop');
    const fashionNodes = new Map(); // orderId -> { el, stage }
    let fashionFittingKey = '';

    /** Vẽ món quần áo đang cầm trên tay (có móc & tag giá, trước khi thanh toán bỏ túi). */
    function garmentOnHangerSvg(name, emoji) {
      const em = escHtml(emoji || '👕');
      return `<svg viewBox="0 0 80 80" class="ss-item-svg">
        <path d="M35 12 Q40 4 45 12 Q45 17 40 20 L18 32 H62 L40 20" fill="none" stroke="#6b4423" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="16" y="30" width="48" height="40" rx="10" fill="#fffdf6" stroke="#4a2a16" stroke-width="2.6"/>
        <text x="40" y="57" text-anchor="middle" font-size="28">${em}</text>
        <g transform="translate(50,48) rotate(12)">
          <rect x="0" y="0" width="18" height="12" rx="2.5" fill="#ffd970" stroke="#4a2a16" stroke-width="1.8"/>
          <circle cx="4" cy="6" r="1.6" fill="#4a2a16"/>
        </g>
      </svg>`;
    }

    function theme() { return THEMES[btId] || THEMES[1]; }

    function pruneDiners() {
      const now = Date.now();
      const next = diners.filter(d => d && d.expiresAt > now);
      if (next.length !== diners.length) {
        diners = next;
        saveDiners(o.shopId, diners);
      }
    }

    function countDinersOn(floor) {
      pruneDiners();
      return diners.filter(d => d.floor === floor).length;
    }

    function renderFloorBar() {
      const th = theme();
      if (th.mode === 'takeaway') {
        floorBar.innerHTML = `<span class="ss-fl-tag">🛍️ Mua mang đi</span>`;
        return;
      }
      const html = th.floors.map(fl => {
        let label = '';
        let badge = '';
        if (fl === 1) {
          label = th.mode === 'fashion' ? 'Tầng 1 · Quầy & Thử đồ' : 'Tầng 1 · Quầy';
          if (currentFloor !== 1 && waitingCount > 0) {
            badge = `<span class="ss-fl-wait">${waitingCount} chờ</span>`;
          }
        } else if (fl === 2) {
          if (th.mode === 'fashion') {
            label = 'Tầng 2 · Thử đồ VIP';
            const busyCnt = (fittingBusy.v1 ? 1 : 0) + (fittingBusy.v2 ? 1 : 0);
            if (busyCnt > 0) badge = `<span class="ss-fl-cnt">${busyCnt} thử</span>`;
          } else {
            const cnt = countDinersOn(2);
            label = 'Tầng 2 · Ăn uống';
            if (cnt > 0) badge = `<span class="ss-fl-cnt">${cnt}</span>`;
          }
        } else if (fl === 3) {
          const cnt = countDinersOn(3);
          label = 'Tầng 3 · Sân thượng';
          if (cnt > 0) badge = `<span class="ss-fl-cnt">${cnt}</span>`;
        }
        return `<button type="button" class="ss-fl-btn ${currentFloor === fl ? 'active' : ''}" data-go-floor="${fl}">${label}${badge}</button>`;
      }).join('');
      floorBar.innerHTML = html;
      floorBar.querySelectorAll('[data-go-floor]').forEach(btn => {
        btn.addEventListener('click', () => setFloor(Number(btn.dataset.goFloor)));
      });
    }

    function renderF1Extras() {
      const th = theme();
      root.dataset.mode = th.mode;
      stairsUpF1.hidden = !th.floors.includes(2);
      if (th.mode === 'fashion') {
        boothSlotF1.innerHTML = `<div class="ss-booth-f1">${fittingBoothHtml('f1', 'THỬ ĐỒ', !!fittingBusy.f1, fittingBusy.f1)}</div>`;
        bindBoothClicks(boothSlotF1);
      } else {
        boothSlotF1.innerHTML = '';
      }
    }

    function bindBoothClicks(container) {
      container.querySelectorAll('.ss-booth').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.dataset.booth;
          if (fittingBusy[id]) return;
          el.classList.toggle('is-busy');
          const st = el.querySelector('.ss-booth-status');
          if (st) st.textContent = el.classList.contains('is-busy') ? 'Đã kéo rèm' : 'Trống';
        });
      });
    }

    function tableSpotHtml(slot, diner) {
      const dish = diner ? `<div class="ss-table-dish">${heldItemSvg(diner)}</div>` : '';
      const person = diner
        ? `<div class="ss-diner">
             <span class="ss-diner-bubble">${escHtml(diner.bubble || 'Ngon quá! 😋')}</span>
             ${avatarSvg(randomProfile(diner.avatarSeed || diner.orderId || 1), { mood: 'happy' })}
           </div>`
        : `<span class="ss-table-empty">${escHtml(slot.label)} · Trống</span>`;
      return `<div class="ss-table-spot" style="left:${slot.left}%">
        <div class="ss-chair-l"></div>
        <div class="ss-chair-r"></div>
        ${person}
        ${dish}
        <div class="ss-table-top"></div>
        <div class="ss-table-leg"></div>
      </div>`;
    }

    function renderUpperFloors() {
      pruneDiners();
      const th = theme();
      if (th.mode === 'takeaway') {
        layerF2.innerHTML = '';
        layerF3.innerHTML = '';
        return;
      }

      if (th.mode === 'fashion') {
        layerF2.innerHTML =
          '<div class="ss-f2-wall"></div><div class="ss-f2-floor"></div>' +
          '<div class="ss-valance"></div>' +
          '<div class="ss-fairy" aria-hidden="true">' + '<i></i>'.repeat(10) + '</div>' +
          '<div class="ss-f2-title">🚪 Tầng 2 — Phòng thay đồ VIP &amp; Ghế chờ</div>' +
          '<button type="button" class="ss-stairs" style="left:2%;right:auto" data-go-floor="1"><span>↓ Tầng 1</span></button>' +
          '<div class="ss-vip-wrap">' +
            fittingBoothHtml('v1', 'BUỒNG 1', !!fittingBusy.v1, fittingBusy.v1) +
            fittingBoothHtml('v2', 'BUỒNG 2', !!fittingBusy.v2, fittingBusy.v2) +
          '</div>' +
          '<div class="ss-sofa"><span class="ss-sofa-lbl">🛋️ Khu chờ bạn đồng hành</span></div>' +
          '<span class="ss-plant" style="right:4%;bottom:30%" aria-hidden="true">🪴</span>';
        layerF2.querySelector('[data-go-floor="1"]').addEventListener('click', () => setFloor(1));
        bindBoothClicks(layerF2);
        layerF3.innerHTML = '';
        return;
      }

      // ── Quán ăn / Trà sữa / Tiệm bánh: Tầng 2 & Tầng 3 ăn uống ──
      const f2Diners = diners.filter(d => d.floor === 2);
      const f3Diners = diners.filter(d => d.floor === 3);

      layerF2.innerHTML =
        '<div class="ss-f2-wall"></div><div class="ss-f2-floor"></div>' +
        '<div class="ss-valance"></div>' +
        '<i class="ss-lamp" style="left:22%"></i><i class="ss-lamp" style="left:52%"></i><i class="ss-lamp" style="left:80%"></i>' +
        '<div class="ss-f2-win" style="left:16%"></div><div class="ss-f2-win" style="left:66%"></div>' +
        '<div class="ss-f2-title">🪑 Tầng 2 — Khu ăn uống trong quán</div>' +
        '<button type="button" class="ss-stairs" style="left:1.5%;right:auto;bottom:30%" data-go-floor="1"><span>↓ Tầng 1</span></button>' +
        '<button type="button" class="ss-stairs" style="right:1.5%;bottom:30%" data-go-floor="3"><span>Tầng 3 ↑</span></button>' +
        FLOOR2_SLOTS.map((slot, i) => tableSpotHtml(slot, f2Diners[i] || null)).join('') +
        '<span class="ss-plant" style="left:12%;bottom:30%" aria-hidden="true">🪴</span>' +
        '<span class="ss-plant" style="right:12%;bottom:30%" aria-hidden="true">🌿</span>';
      layerF2.querySelectorAll('[data-go-floor]').forEach(b => b.addEventListener('click', () => setFloor(Number(b.dataset.goFloor))));

      layerF3.innerHTML =
        '<div class="ss-f3-sky"></div>' +
        '<div class="ss-cloud" style="top:14%;left:10%"></div><div class="ss-cloud" style="top:24%;left:55%;animation-delay:-7s;transform:scale(.8)"></div>' +
        '<div class="ss-skyline"></div>' +
        '<div class="ss-fairy" style="top:16%" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>' +
        '<div class="ss-rail"></div><div class="ss-f3-deck"></div>' +
        '<div class="ss-f2-title">🌇 Tầng 3 — Sân thượng view phố</div>' +
        '<button type="button" class="ss-stairs" style="left:1.5%;right:auto;bottom:28%" data-go-floor="2"><span>↓ Tầng 2</span></button>' +
        FLOOR3_SLOTS.map(s => `<div class="ss-umbrella" style="left:${s.left}%"></div>`).join('') +
        FLOOR3_SLOTS.map((slot, i) => tableSpotHtml(slot, f3Diners[i] || null)).join('') +
        '<span class="ss-plant" style="right:4%;bottom:28%" aria-hidden="true">🌴</span>';
      layerF3.querySelectorAll('[data-go-floor]').forEach(b => b.addEventListener('click', () => setFloor(Number(b.dataset.goFloor))));
    }

    function setFloor(floor) {
      const th = theme();
      if (!th.floors.includes(floor)) floor = 1;
      currentFloor = floor;
      root.dataset.floor = String(floor);
      if (root.parentElement && root.parentElement.classList.contains('stage-wrap')) {
        root.parentElement.dataset.floor = String(floor);
      }
      renderFloorBar();
      renderUpperFloors();
    }

    stairsUpF1.addEventListener('click', () => setFloor(2));

    function assignDinerSeat(info) {
      pruneDiners();
      const th = theme();
      if (th.mode !== 'dine') return null;
      const f2Count = diners.filter(d => d.floor === 2).length;
      const f3Count = diners.filter(d => d.floor === 3).length;
      let targetFloor = 2;
      if (f2Count >= FLOOR2_SLOTS.length && f3Count < FLOOR3_SLOTS.length) {
        targetFloor = 3;
      } else if (f2Count < FLOOR2_SLOTS.length && f3Count < FLOOR3_SLOTS.length) {
        targetFloor = (f2Count >= 2 && f3Count < f2Count) ? 3 : 2;
      } else if (f2Count >= FLOOR2_SLOTS.length && f3Count >= FLOOR3_SLOTS.length) {
        diners.shift();
        targetFloor = 2;
      }
      const diner = {
        orderId: info.orderId || Date.now(),
        floor: targetFloor,
        avatarSeed: info.avatarSeed || info.orderId || Math.floor(Math.random() * 1e7),
        productName: info.productName || '',
        emoji: info.emoji || '🍽️',
        businessTypeId: btId,
        isDrink: !!info.isDrink || btId === 1,
        spec: info.spec || {},
        bubble: info.isDrink || btId === 1 ? 'Nước ngon! 🥤' : (btId === 3 ? 'Bánh thơm quá! 😋' : 'Ngon tuyệt! 😋'),
        expiresAt: Date.now() + DINER_TTL_MS
      };
      diners.push(diner);
      saveDiners(o.shopId, diners);
      renderFloorBar();
      renderUpperFloors();
      return diner;
    }

    function applyTheme(nextBtId, facade) {
      btId = Number(nextBtId) || 1;
      const th = theme();
      root.style.setProperty('--wall-top', (facade && facade.wallColor) ? facade.wallColor : th.wallTop);
      root.style.setProperty('--wall-bot', (facade && facade.facadeColor) ? facade.facadeColor : th.wallBot);
      root.style.setProperty('--awn1', (facade && facade.awningColor) ? facade.awningColor : th.awning1);
      root.style.setProperty('--awn2', th.awning2);
      if (facade && facade.floorColor) {
        root.style.setProperty('--floor-a', facade.floorColor);
        root.style.setProperty('--floor-b', facade.floorColor);
      }
      if (fairyEl && facade && typeof facade.lights === 'string') {
        fairyEl.style.display = (facade.lights === 'fairy' || facade.lights === 'both') ? '' : 'none';
      }
      if (plantEl && facade && typeof facade.plant === 'boolean') {
        plantEl.style.display = facade.plant ? '' : 'none';
      }
      equipEl.innerHTML = equipmentSvg(th.equipment);
      if (!th.floors.includes(currentFloor)) currentFloor = 1;
      root.dataset.floor = String(currentFloor);
      if (root.parentElement && root.parentElement.classList.contains('stage-wrap')) {
        root.parentElement.dataset.floor = String(currentFloor);
      }
      renderF1Extras();
      renderFloorBar();
      renderUpperFloors();
    }
    applyTheme(btId, o.facade);

    function refreshOpenOverlay() {
      root.classList.toggle('is-closed', !wantOpen && !hasWaitingOrder);
      sign.textContent = wantOpen ? 'MỞ CỬA' : 'ĐÓNG CỬA';
    }

    /** Tạo nhân vật cầm đúng món đã mua đi ra cửa, lên tầng ăn uống, hoặc vào buồng thay đồ. */
    function playCustomerDeparture(info) {
      if (!info) return;
      const bt = Number(info.businessTypeId || btId);
      const spec = info.spec || {};
      const level2 = String(spec.level2 || '');
      const seed = info.avatarSeed || info.orderId || Math.floor(Math.random() * 1e7);
      const isDrink = !!info.isDrink || bt === 1;

      // Xác định hướng đi sau khi nhận món
      let mode = 'door'; // 'door' | 'stairs' | 'fitting'
      let bubble = 'Cảm ơn quán! 😊';
      let seated = null;

      if (bt === 5) {
        // Tiệm hoa: mua mang đi, cầm đúng hoa/cây/quà đi ra
        mode = 'door';
        bubble = `Cầm ${info.productName || 'bó hoa'} về thôi!`;
      } else if (bt === 6) {
        // Tạp hóa: mua mang đi, cầm đúng đồ đã mua đi ra
        mode = 'door';
        bubble = `Cầm ${info.productName || 'túi đồ'} về!`;
      } else if (bt === 4) {
        // Shop quần áo: khách đã thanh toán xong -> cầm túi đồ vui vẻ bước ra cửa!
        mode = 'door';
        bubble = spec.level2 === 'Quà tặng'
          ? 'Gói quà xinh quá! Cảm ơn shop 🎁'
          : 'Mặc đẹp lắm, cảm ơn shop! 💖';
      } else if (bt === 2) {
        // Quán ăn nhỏ: "Ăn tại quán" -> cầm món trên tay đi ra & lên tầng ngồi ăn!
        if (level2 === 'Ăn tại quán') {
          mode = 'stairs';
          seated = assignDinerSeat(info);
          bubble = seated
            ? (isDrink ? `Cầm nước lên T${seated.floor} uống! 🥤` : `Cầm món lên T${seated.floor} ăn! 🍽️`)
            : (isDrink ? 'Cầm nước ra bàn ngồi! 🥤' : 'Cầm món đi ăn tại quán! 🍽️');
        } else {
          mode = 'door';
          bubble = 'Mang về thôi! Cảm ơn quán 🛍️';
        }
      } else if (bt === 1 || bt === 3) {
        // Trà sữa / Tiệm bánh: cầm món lên tầng ngồi thưởng thức hoặc mang đi
        const goUp = Math.random() < 0.65;
        if (goUp) {
          mode = 'stairs';
          seated = assignDinerSeat(info);
          bubble = seated
            ? `Lên tầng ${seated.floor} thưởng thức! ${info.emoji || '✨'}`
            : `Mang món lên bàn ngồi! ${info.emoji || '✨'}`;
        } else {
          mode = 'door';
          bubble = `Cầm ${info.productName || 'món'} về! ${info.emoji || '😊'}`;
        }
      }

      const walker = document.createElement('div');
      walker.className = 'ss-depart-cust';
      walker.innerHTML =
        `<span class="ss-depart-bubble">${escHtml(bubble)}</span>` +
        `<div class="ss-body">${avatarSvg(randomProfile(seed), { mood: 'delighted' })}</div>` +
        `<div class="ss-held-item">${heldItemSvg({ ...info, businessTypeId: bt, isDrink })}</div>`;
      departLayer.appendChild(walker);

      // Giữ thoáng tại quầy rồi bước đi để người chơi nhìn rõ món khách cầm trên tay
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (mode === 'stairs') {
            walker.style.left = '86%';
          } else if (mode === 'fitting') {
            walker.style.left = '79%';
          } else {
            walker.style.left = '5%';
          }
        }, 120);

        if (mode === 'fitting') {
          // Khách bước vào buồng thay đồ -> kéo rèm -> chờ thử -> bước ra vui vẻ!
          setTimeout(() => {
            walker.remove();
            fittingBusy.f1 = 'Đang thử đồ…';
            renderF1Extras();
            renderFloorBar();
            setTimeout(() => {
              fittingBusy.f1 = null;
              renderF1Extras();
              renderFloorBar();

              const out = document.createElement('div');
              out.className = 'ss-depart-cust';
              out.style.left = '79%';
              out.innerHTML =
                `<span class="ss-depart-bubble">Vừa vặn &amp; đẹp quá! 😍</span>` +
                `<div class="ss-body">${avatarSvg(randomProfile(seed), { mood: 'delighted' })}</div>` +
                `<div class="ss-held-item">${heldItemSvg({ ...info, businessTypeId: bt })}</div>`;
              departLayer.appendChild(out);
              setTimeout(() => { out.style.left = '5%'; }, 80);
              setTimeout(() => { out.style.opacity = '0'; }, 2150);
              setTimeout(() => out.remove(), 2700);
            }, 2200);
          }, 2100);
        } else {
          setTimeout(() => { walker.style.opacity = '0'; }, 2100);
          setTimeout(() => walker.remove(), 2700);
        }
      });
    }

    // Định kỳ cập nhật ghế khi khách ngồi đủ 3 phút
    const pruneTimer = setInterval(() => {
      if (document.hidden) return;
      const before = diners.length;
      pruneDiners();
      if (before !== diners.length) {
        renderFloorBar();
        if (currentFloor !== 1) renderUpperFloors();
      }
    }, 10000);

    return {
      setTheme(nextBtId, facade) { applyTheme(nextBtId, facade); },

      setFloor,
      getFloor() { return currentFloor; },

      setOpen(open, nextWaitingCount) {
        wantOpen = !!open;
        if (typeof nextWaitingCount === 'number') {
          waitingCount = nextWaitingCount;
          hasWaitingOrder = nextWaitingCount > 0;
        }
        refreshOpenOverlay();
        renderFloorBar();
      },

      setMenu(products) {
        menuUl.innerHTML = '';
        (products || []).slice(0, 5).forEach(p => {
          const li = document.createElement('li');
          const priceK = Math.round(Number(p.selling_price || 0) / 1000) + 'k';
          li.innerHTML = `<span>${p.emoji || '📦'} ${escHtml(p.product_name || '')}</span><b>${priceK}</b>`;
          menuUl.appendChild(li);
        });
      },

      /** Hiển thị khách đang chờ tại quầy. */
      showCustomer(order, mood) {
        hasWaitingOrder = !!order;
        refreshOpenOverlay();
        if (!order || (btId === 4 && order.stage && order.stage !== 'checkout')) {
          custEl.hidden = true;
          currentCustomerKey = null;
          currentMood = null;
          return;
        }
        const seed = (order.order_spec && order.order_spec.avatar_seed) || order.id || 1;
        const key = String(order.id);
        const nextMood = mood || 'normal';
        if (currentCustomerKey !== key || currentMood !== nextMood) {
          const profile = randomProfile(seed);
          const garmentOverlay = btId === 4
            ? `<div class="ss-fash-garment" style="right:-10%;top:35%">${garmentOnHangerSvg(order.product_name, order.emoji)}</div>`
            : '';
          custBody.innerHTML = avatarSvg(profile, { mood: nextMood }) + garmentOverlay;
          if (currentCustomerKey !== key) {
            custEl.classList.add('entering', 'bob');
            custEl.hidden = false;
            void custEl.offsetWidth;
            requestAnimationFrame(() => {
              custEl.classList.remove('entering');
              setTimeout(() => custEl.classList.remove('bob'), 600);
            });
          }
          currentCustomerKey = key;
          currentMood = nextMood;
        } else {
          custEl.hidden = false;
        }
      },

      /** Đồng bộ toàn bộ khách đang trong Shop quần áo: lựa đồ -> phòng thử đồ -> ra quầy / ra về. */
      setFashionOrders(orders, activeOrderId) {
        if (btId !== 4) return;
        const list = Array.isArray(orders) ? orders : [];
        const activeIds = new Set();

        // Cập nhật trạng thái 3 buồng thử đồ (ưu tiên buồng f1 tầng 1 trước để dễ thấy!)
        const nextBusy = { f1: null, v1: null, v2: null };
        const boothOrder = ['f1', 'v1', 'v2'];
        let boothIdx = 0;
        list.forEach(ord => {
          if (ord.stage === 'fitting' && boothIdx < boothOrder.length) {
            nextBusy[boothOrder[boothIdx++]] = `Đang thử ${ord.product_name}`;
          }
        });
        const busyKey = JSON.stringify(nextBusy);
        if (busyKey !== fashionFittingKey) {
          fashionFittingKey = busyKey;
          fittingBusy = nextBusy;
          renderF1Extras();
          renderFloorBar();
          if (currentFloor === 2) renderUpperFloors();
        }

        // Vẽ khách đang lựa đồ, đang xếp hàng ở quầy hoặc không ưng đang ra về
        let browseIdx = 0;
        let queuedIdx = 0;
        list.forEach(ord => {
          const id = String(ord.id);
          activeIds.add(id);
          const stage = ord.stage || 'checkout';
          const spec = ord.order_spec || {};
          const seed = spec.avatar_seed || ord.id || 1;
          const isMainCheckout = (stage === 'checkout' && String(ord.id) === String(activeOrderId));

          if (stage === 'fitting' || isMainCheckout) {
            if (fashionNodes.has(id)) {
              const entry = fashionNodes.get(id);
              entry.el.remove();
              fashionNodes.delete(id);
            }
            return;
          }

          let entry = fashionNodes.get(id);
          if (!entry) {
            const el = document.createElement('div');
            el.className = 'ss-fash-cust';
            el.style.left = stage === 'leaving' ? '79%' : (stage === 'browsing' ? '10%' : '42%');
            fashionLayer.appendChild(el);
            entry = { el, stage: null };
            fashionNodes.set(id, entry);
          }

          if (entry.stage !== stage) {
            entry.stage = stage;
            const el = entry.el;
            if (stage === 'browsing') {
              el.className = 'ss-fash-cust is-browsing';
              el.innerHTML =
                `<span class="ss-fash-bubble browse">Đang lựa ${escHtml(ord.product_name)} 👀</span>` +
                `<div class="ss-body">${avatarSvg(randomProfile(seed), { mood: 'normal' })}</div>` +
                `<div class="ss-fash-garment">${garmentOnHangerSvg(ord.product_name, ord.emoji)}</div>`;
              requestAnimationFrame(() => {
                el.style.left = `${Math.min(68, 56 + browseIdx * 6)}%`;
              });
            } else if (stage === 'leaving') {
              el.className = 'ss-fash-cust is-leaving';
              const reason = spec.dislike_reason || 'Chưa hợp lắm, cảm ơn shop!';
              el.innerHTML =
                `<span class="ss-fash-bubble dislike">${escHtml(reason)} 👋</span>` +
                `<div class="ss-body">${avatarSvg(randomProfile(seed), { mood: 'waiting' })}</div>`;
              el.style.left = '79%';
              requestAnimationFrame(() => {
                setTimeout(() => { el.style.left = '5%'; }, 80);
                setTimeout(() => { el.style.opacity = '0.25'; }, 1800);
              });
            } else {
              el.className = 'ss-fash-cust is-queued';
              el.innerHTML =
                `<span class="ss-fash-bubble ready">Chờ tính tiền 💖</span>` +
                `<div class="ss-body">${avatarSvg(randomProfile(seed), { mood: 'happy' })}</div>` +
                `<div class="ss-fash-garment">${garmentOnHangerSvg(ord.product_name, ord.emoji)}</div>`;
              el.style.left = `${Math.min(48, 39 + queuedIdx * 5)}%`;
            }
          }
          if (stage === 'browsing') browseIdx++;
          if (stage === 'checkout' && !isMainCheckout) queuedIdx++;
        });

        Array.from(fashionNodes.keys()).forEach(id => {
          if (!activeIds.has(id)) {
            fashionNodes.get(id).el.remove();
            fashionNodes.delete(id);
          }
        });
      },

      /** Khi mở lại quán, đưa các khách đã phục vụ gần đây (ăn tại quán) lên ngồi trên tầng 2/3 cho sinh động. */
      seedDiners(recentOrders) {
        if (seededFromHistory || !Array.isArray(recentOrders)) return;
        const th = theme();
        if (th.mode !== 'dine') return;
        seededFromHistory = true;
        pruneDiners();
        if (diners.length > 0) return;

        const nowSec = Math.floor(Date.now() / 1000);
        const candidates = recentOrders.filter(ord => {
          if (ord.status !== 'served') return false;
          const age = ord.served_ts ? (nowSec - Number(ord.served_ts)) : 0;
          if (age > 900) return false; // trong 15 phút gần đây
          const spec = ord.order_spec || {};
          if (btId === 2) return spec.level2 === 'Ăn tại quán';
          return true;
        }).slice(-5);

        candidates.forEach(ord => {
          assignDinerSeat({
            orderId: ord.id,
            productName: ord.product_name,
            emoji: ord.emoji || '🍽️',
            businessTypeId: btId,
            isDrink: !!(ord.order_spec && ord.order_spec.is_drink) || btId === 1,
            spec: ord.order_spec || {},
            avatarSeed: (ord.order_spec && ord.order_spec.avatar_seed) || ord.id
          });
        });
      },

      /** Hiệu ứng khách nhận món trên tay, nhảy tiền + tip rồi bước ra cửa / lên tầng ăn / vào buồng thay đồ. */
      celebrateServe(total, tip, servedInfo) {
        payPop.textContent = '+' + Math.round(total).toLocaleString('vi-VN') + 'đ'
          + (tip > 0 ? ` (Tip +${Math.round(tip).toLocaleString('vi-VN')}đ!)` : '');
        payPop.classList.remove('on');
        void payPop.offsetWidth;
        payPop.classList.add('on');
        if (servedInfo) playCustomerDeparture(servedInfo);
      },

      walkBy(n) {
        if (document.hidden) return;
        for (let i = 0; i < Math.min(n | 0, 3); i++) {
          setTimeout(() => {
            const w = document.createElement('div');
            w.className = 'ss-walker';
            w.innerHTML = avatarSvg(randomProfile(Math.floor(Math.random() * 1e9)), { mood: 'normal' });
            if (i === 0) {
              const t = document.createElement('i');
              t.textContent = 'đắt quá 💸';
              w.appendChild(t);
            }
            windowEl.appendChild(w);
            void w.offsetWidth;
            w.style.left = '115%';
            setTimeout(() => w.remove(), 6200);
          }, i * 900);
        }
      },

      destroy() { clearInterval(pruneTimer); },

      /* Giữ tương thích với shop-live.js */
      setGoods(items) { if (Array.isArray(items) && items.length && typeof items[0] === 'object') this.setMenu(items); },
      push() {}
    };
  }

  global.ShopScene = { mount, avatarSvg, randomProfile, heldItemSvg };
})(window);
