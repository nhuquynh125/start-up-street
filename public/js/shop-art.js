/* =====================================================================
 * shop-art.js — Thư viện minh họa SVG cozy cho cửa hàng (Startup Street)
 * Dùng chung cho:
 *   - Panel xem trước mặt tiền (#sceneP) trên map.php
 *   - Modal tùy chỉnh cửa hàng 3 cột (#customizer) trên map.php
 *   - Thumbnail mẫu quầy, loại kệ, mái hiên, đạo cụ vỉa hè & sản phẩm
 * ===================================================================== */
(function (global) {
  'use strict';

  const INK = '#4a2a16';

  /* ── Tiện ích pha màu hex để tạo sáng/tối tự động cho gỗ, mái hiên, sàn ── */
  function hexToRgb(hex) {
    const h = String(hex || '#a8714c').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return [168, 113, 76];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const cl = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + cl(r) + cl(g) + cl(b);
  }
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    if (amt >= 0) return rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
    const k = 1 + amt;
    return rgbToHex(r * k, g * k, b * k);
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  /* ── Bảng tùy chọn tùy chỉnh cửa hàng ── */
  const FACADE_SWATCHES = [
    { c: '#a8714c', n: 'Gỗ tiệm bánh' },
    { c: '#6e8496', n: 'Xanh đá cổ điển' },
    { c: '#7a8f63', n: 'Xanh rêu trà' },
    { c: '#d8b482', n: 'Vàng mật ong' },
    { c: '#c98aa5', n: 'Hồng phấn' },
    { c: '#e5d5bc', n: 'Kem ấm' }
  ];
  const AWNING_SWATCHES = [
    { c: '#e58e54', n: 'Cam đất' },
    { c: '#f2c75c', n: 'Vàng kem' },
    { c: '#7ca7c7', n: 'Xanh da trời' },
    { c: '#739869', n: 'Xanh lá trà' },
    { c: '#d8899f', n: 'Hồng pastel' },
    { c: '#8a6246', n: 'Nâu gỗ ấm' }
  ];
  const WALL_SWATCHES = [
    { c: '#f6ebd2', n: 'Kem vani' },
    { c: '#ebe2cd', n: 'Be ấm' },
    { c: '#e3ecda', n: 'Xanh mint nhạt' },
    { c: '#f6e1dc', n: 'Hồng đào nhạt' },
    { c: '#dde8f0', n: 'Xanh trời nhạt' }
  ];
  const FLOOR_SWATCHES = [
    { c: '#dfb98a', n: 'Gỗ sồi sáng' },
    { c: '#c99765', n: 'Gỗ thông ấm' },
    { c: '#ab784d', n: 'Gỗ mật' },
    { c: '#8f5e39', n: 'Gỗ óc chó' },
    { c: '#d9ccb2', n: 'Gỗ tẩy trắng' },
    { c: '#6e4e39', n: 'Gỗ trầm cổ điển' }
  ];
  const COUNTER_STYLES = [
    { id: 'oak', name: 'Gỗ sồi' },
    { id: 'walnut', name: 'Gỗ đậm' },
    { id: 'marble', name: 'Đá kem' },
    { id: 'bakery', name: 'Tủ kính' }
  ];
  const SHELF_STYLES = [
    { id: 'closed', name: 'Tủ ô vuông' },
    { id: 'open', name: 'Kệ mở gỗ' },
    { id: 'glass', name: 'Tủ kính' }
  ];
  const AWNING_STYLES = [
    { id: 'parapet', name: 'Viền gỗ' },
    { id: 'striped', name: 'Mái sọc' },
    { id: 'fluted', name: 'Mái ngói' }
  ];
  const SIDEWALK_PROPS = [
    { id: 'flower_cart', name: 'Xe hoa' },
    { id: 'tea_table', name: 'Bàn trà' },
    { id: 'mirror_rack', name: 'Gương & móc' },
    { id: 'produce_crates', name: 'Kệ rau củ' },
    { id: 'plants', name: 'Chậu cây' },
    { id: 'none', name: 'Tối giản' }
  ];
  const SIGN_BADGES = [
    { id: 'open', name: 'Mở cửa' },
    { id: 'welcome', name: 'Welcome' },
    { id: 'none', name: 'Không biển' }
  ];
  const LIGHT_MODES = [
    { id: 'lantern', name: 'Đèn lồng' },
    { id: 'fairy', name: 'Dây đèn' },
    { id: 'both', name: 'Cả hai' },
    { id: 'none', name: 'Tắt' }
  ];

  /* ── Danh mục sản phẩm minh họa SVG (6 loại hình x 8 món) ── */
  const ITEMS = {
    // 1: Trà sữa & đồ uống
    tea_milk: { label: 'Trà sữa trân châu', emoji: '🧋', svg: `
      <rect x="21" y="20" width="22" height="33" rx="5" fill="#e5b887" stroke="${INK}" stroke-width="2.4"/>
      <path d="M21 25 H43 V28 C43 32 39 30 37 32 C34 34 31 30 28 33 C25 35 21 31 21 28 Z" fill="#fff7e6"/>
      <rect x="19" y="16" width="26" height="6" rx="3" fill="#fff2d6" stroke="${INK}" stroke-width="2.2"/>
      <rect x="33" y="5" width="4.5" height="14" rx="2" transform="rotate(14 35 12)" fill="#d96b5c" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="27" cy="46" r="2.7" fill="#4a2a16"/><circle cx="33" cy="48" r="2.7" fill="#4a2a16"/><circle cx="38" cy="45" r="2.5" fill="#4a2a16"/><circle cx="30" cy="42" r="2.3" fill="#4a2a16"/>
      <path d="M24 27 H26 V40" stroke="#ffffffaa" stroke-width="2" stroke-linecap="round"/>` },
    tea_matcha: { label: 'Matcha đá xay', emoji: '🍵', svg: `
      <path d="M20 24 L23 52 H41 L44 24 Z" fill="#8cbf6d" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M20 24 C20 14 44 14 44 24 Z" fill="#fffaf0" stroke="${INK}" stroke-width="2.2"/>
      <path d="M26 19 C30 12 37 13 38 20" fill="none" stroke="#e4d6bd" stroke-width="2"/>
      <rect x="34" y="6" width="4" height="14" rx="1.8" transform="rotate(12 36 13)" fill="#5c8a47" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="28" cy="37" r="4" fill="#fff6dd88"/><circle cx="36" cy="42" r="3" fill="#fff6dd66"/>` },
    tea_peach: { label: 'Trà đào cam sả', emoji: '🍑', svg: `
      <path d="M20 20 L23 52 H41 L44 20 Z" fill="#f09a54" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M21 20 H43 V26 H21 Z" fill="#f9d494" opacity=".6"/>
      <circle cx="28" cy="32" r="5" fill="#ffcf70" stroke="${INK}" stroke-width="1.8"/>
      <rect x="31" y="39" width="7" height="7" rx="2" fill="#e6f7ff99" stroke="${INK}" stroke-width="1.5"/>
      <rect x="19" y="16" width="26" height="5" rx="2.5" fill="#7ab360" stroke="${INK}" stroke-width="2"/>
      <path d="M35 16 L38 7" stroke="#c89e52" stroke-width="3" stroke-linecap="round"/>` },
    tea_coffee: { label: 'Cà phê sữa đá', emoji: '☕', svg: `
      <path d="M21 22 L24 52 H40 L43 22 Z" fill="#7c4a2d" stroke="${INK}" stroke-width="2.4"/>
      <path d="M23 41 H41 L40 51 H24 Z" fill="#f5e3c3"/>
      <ellipse cx="32" cy="22" rx="11" ry="4" fill="#d9b28a" stroke="${INK}" stroke-width="2"/>
      <rect x="25" y="29" width="6" height="6" rx="1.5" fill="#ffffff99" stroke="${INK}" stroke-width="1.4"/>
      <rect x="33" y="32" width="6" height="6" rx="1.5" fill="#ffffff99" stroke="${INK}" stroke-width="1.4"/>
      <path d="M35 19 L39 7" stroke="#4a2a16" stroke-width="2.5" stroke-linecap="round"/>` },
    tea_pot: { label: 'Ấm trà gốm', emoji: '🫖', svg: `
      <ellipse cx="32" cy="37" rx="16" ry="13" fill="#e8e2d0" stroke="${INK}" stroke-width="2.4"/>
      <path d="M46 31 C54 27 55 40 46 42" fill="none" stroke="${INK}" stroke-width="3"/>
      <path d="M17 34 L10 27 L14 25 L19 30" fill="#e8e2d0" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <ellipse cx="32" cy="24" rx="8" ry="3.5" fill="#d7ceb6" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="19" r="3" fill="#9c6c46" stroke="${INK}" stroke-width="1.8"/>
      <path d="M24 37 C28 41 36 41 40 37" fill="none" stroke="#859c6b" stroke-width="2.2" stroke-linecap="round"/>` },
    tea_pot_green: { label: 'Ấm trà xanh', emoji: '🍵', svg: `
      <ellipse cx="32" cy="38" rx="15" ry="12" fill="#829b6a" stroke="${INK}" stroke-width="2.4"/>
      <path d="M22 28 C22 14 42 14 42 28" fill="none" stroke="${INK}" stroke-width="3"/>
      <path d="M18 35 L11 30 L13 27 L20 31" fill="#829b6a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <ellipse cx="32" cy="27" rx="7" ry="3" fill="#6d8556" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="32" cy="23" r="2.6" fill="#e6cb98" stroke="${INK}" stroke-width="1.6"/>` },
    tea_honey: { label: 'Lọ mật ong', emoji: '🍯', svg: `
      <rect x="20" y="23" width="24" height="28" rx="8" fill="#f0b643" stroke="${INK}" stroke-width="2.4"/>
      <path d="M21 29 C26 35 32 28 36 33 C40 37 42 30 43 29" fill="#ffe188"/>
      <rect x="22" y="15" width="20" height="8" rx="3" fill="#d9a66c" stroke="${INK}" stroke-width="2.2"/>
      <rect x="24" y="34" width="16" height="10" rx="2" fill="#fff6dd" stroke="${INK}" stroke-width="1.6"/>
      <line x1="27" y1="39" x2="37" y2="39" stroke="#a66f38" stroke-width="2" stroke-linecap="round"/>` },
    tea_berry: { label: 'Soda dâu tây', emoji: '🍓', svg: `
      <path d="M21 22 L24 52 H40 L43 22 Z" fill="#f27a8b" stroke="${INK}" stroke-width="2.4"/>
      <path d="M21 22 H43 V31 C39 34 34 29 30 33 C26 35 23 30 21 31 Z" fill="#ffd9df"/>
      <circle cx="29" cy="40" r="2.4" fill="#fff9"/><circle cx="36" cy="45" r="2" fill="#fff9"/><circle cx="34" cy="36" r="1.8" fill="#fff9"/>
      <circle cx="32" cy="18" r="5" fill="#d9485f" stroke="${INK}" stroke-width="2"/>
      <path d="M29 14 L32 10 L35 14" fill="#6ca64f" stroke="${INK}" stroke-width="1.5"/>` },

    // 2: Quán ăn nhỏ
    food_noodle: { label: 'Bún bò nóng', emoji: '🍜', svg: `
      <path d="M12 31 H52 C50 47 41 53 32 53 C23 53 14 47 12 31 Z" fill="#e58c56" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="31" rx="20" ry="7" fill="#f5c678" stroke="${INK}" stroke-width="2.2"/>
      <path d="M21 30 Q26 24 31 30 T42 30" fill="none" stroke="#fff3c9" stroke-width="3" stroke-linecap="round"/>
      <circle cx="24" cy="30" r="4" fill="#b54b35" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="38" cy="29" r="3.5" fill="#6eb054" stroke="${INK}" stroke-width="1.4"/>
      <path d="M36 16 L47 26 M40 13 L51 23" stroke="#8a5a3b" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 20 Q20 15 23 11 M31 19 Q29 14 32 10" fill="none" stroke="#a68a6d" stroke-width="2" stroke-linecap="round"/>` },
    food_rice: { label: 'Cơm gà xối mỡ', emoji: '🍛', svg: `
      <ellipse cx="32" cy="40" rx="21" ry="11" fill="#fff6dd" stroke="${INK}" stroke-width="2.4"/>
      <path d="M19 39 C19 28 33 26 36 39 Z" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
      <path d="M31 37 C34 25 48 27 46 39 Z" fill="#c97236" stroke="${INK}" stroke-width="2"/>
      <circle cx="25" cy="42" r="3.5" fill="#70b356" stroke="${INK}" stroke-width="1.4"/>
      <circle cx="32" cy="43" r="3" fill="#e65c4a" stroke="${INK}" stroke-width="1.4"/>` },
    food_skewer: { label: 'Xiên nướng BBQ', emoji: '🍢', svg: `
      <line x1="15" y1="49" x2="49" y2="15" stroke="#b9835a" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="24" cy="40" r="6" fill="#c96b38" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="32" cy="32" r="6" fill="#e59e4c" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="40" cy="24" r="6" fill="#7db054" stroke="${INK}" stroke-width="2.2"/>` },
    food_onigiri: { label: 'Cơm nắm onigiri', emoji: '🍙', svg: `
      <path d="M32 14 L52 46 Q53 50 48 50 H16 Q11 50 12 46 Z" fill="#fffaf0" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="23" y="37" width="18" height="13" rx="3" fill="#3a4038" stroke="${INK}" stroke-width="2"/>` },
    food_dumpling: { label: 'Há cảo hấp', emoji: '🥟', svg: `
      <path d="M13 40 C13 24 27 19 32 19 C37 19 51 24 51 40 C47 47 17 47 13 40 Z" fill="#f7e3bc" stroke="${INK}" stroke-width="2.4"/>
      <path d="M22 23 L25 30 M32 20 L32 28 M42 23 L39 30" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
      <path d="M17 40 C26 45 38 45 47 40" fill="none" stroke="#d4b37e" stroke-width="2.4"/>` },
    food_shrimp: { label: 'Tôm chiên giòn', emoji: '🍤', svg: `
      <path d="M19 35 C15 21 30 14 41 21 C50 27 48 41 37 45 C31 47 28 41 31 36 C36 33 36 27 31 26" fill="#f2a249" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M19 35 L12 41 L19 46 L23 40 Z" fill="#e05c43" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` },
    food_chicken: { label: 'Đùi gà rán', emoji: '🍗', svg: `
      <path d="M26 35 L15 46" stroke="#fff6dd" stroke-width="7" stroke-linecap="round"/>
      <path d="M26 35 L15 46" stroke="${INK}" stroke-width="2.2" fill="none"/>
      <circle cx="13" cy="44" r="4" fill="#fff6dd" stroke="${INK}" stroke-width="2"/>
      <circle cx="17" cy="49" r="4" fill="#fff6dd" stroke="${INK}" stroke-width="2"/>
      <ellipse cx="36" cy="26" rx="15" ry="12" transform="rotate(-35 36 26)" fill="#c96d32" stroke="${INK}" stroke-width="2.5"/>
      <ellipse cx="39" cy="22" rx="6" ry="3" transform="rotate(-35 39 22)" fill="#e89a56"/>` },
    food_soda: { label: 'Nước ngọt mát', emoji: '🥤', svg: `
      <path d="M21 20 L24 52 H40 L43 20 Z" fill="#d95b4f" stroke="${INK}" stroke-width="2.4"/>
      <rect x="23" y="31" width="18" height="9" fill="#fff6dd" stroke="${INK}" stroke-width="1.6"/>
      <path d="M18 19 H46 V23 H18 Z" fill="#fff6dd" stroke="${INK}" stroke-width="2"/>
      <path d="M32 19 L36 7" stroke="#f2c75c" stroke-width="3" stroke-linecap="round"/>` },

    // 3: Tiệm bánh (sát ảnh mẫu nhất!)
    cake_pink: { label: 'Bánh kem dâu', emoji: '🍰', svg: `
      <ellipse cx="32" cy="51" rx="22" ry="6" fill="#fff6dd" stroke="${INK}" stroke-width="2"/>
      <rect x="16" y="29" width="32" height="20" rx="5" fill="#f7a8b8" stroke="${INK}" stroke-width="2.4"/>
      <path d="M16 34 C16 25 48 25 48 34 C44 39 40 33 36 37 C32 41 28 33 24 37 C20 40 16 37 16 34 Z" fill="#fffaf0" stroke="${INK}" stroke-width="2"/>
      <circle cx="24" cy="24" r="4" fill="#e64b5c" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="32" cy="22" r="4.5" fill="#e64b5c" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="40" cy="24" r="4" fill="#e64b5c" stroke="${INK}" stroke-width="1.8"/>
      <path d="M32 17 L34 14 M24 19 L22 16" stroke="#5b8f44" stroke-width="2" stroke-linecap="round"/>` },
    cake_cream: { label: 'Bánh kem vani', emoji: '🎂', svg: `
      <ellipse cx="32" cy="51" rx="22" ry="6" fill="#f2e6cf" stroke="${INK}" stroke-width="2"/>
      <rect x="15" y="28" width="34" height="21" rx="5" fill="#f7e3bc" stroke="${INK}" stroke-width="2.4"/>
      <line x1="15" y1="39" x2="49" y2="39" stroke="#f09db0" stroke-width="3.5"/>
      <path d="M15 31 C20 35 24 27 28 32 C32 37 36 27 40 32 C44 36 47 31 49 31 L49 26 C49 21 15 21 15 26 Z" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="20" r="4.5" fill="#d94452" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="22" cy="23" r="3" fill="#e85866" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="42" cy="23" r="3" fill="#e85866" stroke="${INK}" stroke-width="1.5"/>` },
    cake_matcha: { label: 'Bánh matcha', emoji: '🧁', svg: `
      <ellipse cx="32" cy="51" rx="22" ry="6" fill="#f2e6cf" stroke="${INK}" stroke-width="2"/>
      <rect x="16" y="29" width="32" height="20" rx="5" fill="#9bc27c" stroke="${INK}" stroke-width="2.4"/>
      <path d="M16 32 C22 36 26 28 32 33 C38 37 42 29 48 32 L48 26 C48 21 16 21 16 26 Z" fill="#fffaf0" stroke="${INK}" stroke-width="2"/>
      <circle cx="25" cy="23" r="3.4" fill="#d94452" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="39" cy="23" r="3.4" fill="#d94452" stroke="${INK}" stroke-width="1.6"/>
      <path d="M32 23 C28 15 36 15 32 23" fill="#5e9644" stroke="${INK}" stroke-width="1.6"/>` },
    cake_choco: { label: 'Bánh socola', emoji: '🍫', svg: `
      <ellipse cx="32" cy="51" rx="22" ry="6" fill="#f2e6cf" stroke="${INK}" stroke-width="2"/>
      <rect x="15" y="29" width="34" height="20" rx="5" fill="#70432b" stroke="${INK}" stroke-width="2.4"/>
      <line x1="15" y1="39" x2="49" y2="39" stroke="#d9a87c" stroke-width="3"/>
      <path d="M15 31 C20 38 25 29 30 35 C35 40 40 28 45 34 C47 36 49 32 49 31 L49 26 C49 21 15 21 15 26 Z" fill="#4f2c1b" stroke="${INK}" stroke-width="2"/>
      <circle cx="24" cy="24" r="3" fill="#fff0cf" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="32" cy="22" r="3" fill="#fff0cf" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="40" cy="24" r="3" fill="#fff0cf" stroke="${INK}" stroke-width="1.5"/>` },
    cake_tiramisu: { label: 'Bánh tiramisu', emoji: '🍰', svg: `
      <ellipse cx="32" cy="51" rx="22" ry="6" fill="#f2e6cf" stroke="${INK}" stroke-width="2"/>
      <rect x="16" y="29" width="32" height="20" rx="5" fill="#d9a66c" stroke="${INK}" stroke-width="2.4"/>
      <path d="M16 29 C16 22 48 22 48 29 Z" fill="#8f542c" stroke="${INK}" stroke-width="2"/>
      <path d="M23 24 L41 31 M25 31 L39 24" stroke="#592e14" stroke-width="1.8" stroke-linecap="round"/>
      <rect x="28" y="16" width="8" height="10" rx="2" transform="rotate(-10 32 21)" fill="#f0c894" stroke="${INK}" stroke-width="1.8"/>` },
    bread_baguette: { label: 'Giỏ bánh mì', emoji: '🥖', svg: `
      <ellipse cx="24" cy="28" rx="6" ry="15" transform="rotate(-18 24 28)" fill="#e0a458" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="33" cy="25" rx="6" ry="16" transform="rotate(-4 33 25)" fill="#ebb467" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="42" cy="29" rx="6" ry="14" transform="rotate(14 42 29)" fill="#d69648" stroke="${INK}" stroke-width="2.2"/>
      <path d="M16 33 H48 L43 52 H21 Z" fill="#a8714c" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M19 41 H45 M28 33 V52 M36 33 V52" stroke="${INK}" stroke-width="1.6"/>` },
    bread_loaf: { label: 'Bánh mì gối', emoji: '🍞', svg: `
      <path d="M14 29 C14 19 21 15 32 15 C43 15 50 19 50 29 V46 Q50 50 45 50 H19 Q14 50 14 46 Z" fill="#d9934c" stroke="${INK}" stroke-width="2.5"/>
      <path d="M22 25 C22 18 46 18 46 25 V48 H22 Z" fill="#f7e3bc" stroke="${INK}" stroke-width="2"/>
      <path d="M19 22 L28 19" stroke="#f0be7a" stroke-width="2.4" stroke-linecap="round"/>` },
    bread_croissant: { label: 'Bánh croissant', emoji: '🥐', svg: `
      <path d="M12 42 C10 27 22 18 32 18 C42 18 54 27 52 42 C46 47 41 44 39 39 C35 42 29 42 25 39 C23 44 18 47 12 42 Z" fill="#e59e4c" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M25 20 L25 39 M39 20 L39 39 M32 18 V41" stroke="${INK}" stroke-width="1.8" opacity=".6"/>
      <path d="M20 26 C24 23 28 22 32 22" stroke="#ffe1a3" stroke-width="2.4" stroke-linecap="round"/>` },

    // 4: Shop quần áo
    cloth_pink_dress: { label: 'Váy hồng pastel', emoji: '👗', svg: `
      <rect x="30" y="45" width="4" height="8" fill="#8a5a3b"/><ellipse cx="32" cy="53" rx="9" ry="3" fill="#b9835a" stroke="${INK}" stroke-width="1.8"/>
      <path d="M25 18 H39 L37 29 H27 Z" fill="#f5a6b8" stroke="${INK}" stroke-width="2.2"/>
      <path d="M27 29 L16 46 Q32 51 48 46 L37 29 Z" fill="#f7b6c6" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M25 19 L19 26 L23 28 L27 23 M39 19 L45 26 L41 28 L37 23" fill="#f5a6b8" stroke="${INK}" stroke-width="1.8"/>
      <rect x="27" y="28" width="10" height="3.5" fill="#e86f8c" stroke="${INK}" stroke-width="1.4"/>` },
    cloth_blue_dress: { label: 'Đầm xanh dịu', emoji: '👗', svg: `
      <rect x="30" y="45" width="4" height="8" fill="#8a5a3b"/><ellipse cx="32" cy="53" rx="9" ry="3" fill="#b9835a" stroke="${INK}" stroke-width="1.8"/>
      <path d="M25 18 H39 L37 30 H27 Z" fill="#fffaf0" stroke="${INK}" stroke-width="2.2"/>
      <path d="M27 30 L17 47 Q32 51 47 47 L37 30 Z" fill="#7aa3cf" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M28 18 L32 24 L36 18" fill="#7aa3cf" stroke="${INK}" stroke-width="1.6"/>
      <rect x="27" y="29" width="10" height="3" fill="#4f749c"/>` },
    cloth_shirt: { label: 'Áo sơ mi kem', emoji: '👕', svg: `
      <path d="M22 18 L32 14 L42 18 L51 27 L45 33 L41 28 V49 H23 V28 L19 33 L13 27 Z" fill="#f5e6cc" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M26 16 L32 24 L38 16" fill="none" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="30" r="1.6" fill="${INK}"/><circle cx="32" cy="38" r="1.6" fill="${INK}"/>` },
    cloth_hat: { label: 'Mũ cói rộng vành', emoji: '👒', svg: `
      <ellipse cx="32" cy="40" rx="22" ry="9" fill="#f2cf88" stroke="${INK}" stroke-width="2.4"/>
      <path d="M20 38 C20 20 44 20 44 38 Z" fill="#f5d896" stroke="${INK}" stroke-width="2.4"/>
      <path d="M20 34 Q32 39 44 34" fill="none" stroke="#d96b5c" stroke-width="4.5"/>` },
    cloth_beret: { label: 'Mũ nồi xanh', emoji: '🧢', svg: `
      <path d="M13 38 C13 24 27 21 38 22 C49 23 53 31 50 39 C42 46 21 45 13 38 Z" fill="#6b8096" stroke="${INK}" stroke-width="2.4"/>
      <path d="M32 22 L34 15" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M18 33 C25 28 38 28 45 33" fill="none" stroke="#8ca2b8" stroke-width="2"/>` },
    cloth_scarf: { label: 'Áo khoác khăn', emoji: '🧣', svg: `
      <path d="M24 20 H40 V48 H24 Z" fill="#e5d4b7" stroke="${INK}" stroke-width="2.2"/>
      <path d="M22 19 C22 28 42 28 42 19 L44 24 C38 32 26 32 20 24 Z" fill="#c95b48" stroke="${INK}" stroke-width="2"/>
      <rect x="33" y="25" width="7" height="19" rx="2" fill="#c95b48" stroke="${INK}" stroke-width="2"/>` },
    cloth_jeans: { label: 'Quần jean xanh', emoji: '👖', svg: `
      <path d="M20 14 H44 L47 50 H35 L32 30 L29 50 H17 Z" fill="#6993bd" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <line x1="20" y1="20" x2="44" y2="20" stroke="#f5d57a" stroke-width="2" stroke-dasharray="3 2"/>
      <line x1="32" y1="14" x2="32" y2="28" stroke="${INK}" stroke-width="1.8"/>` },
    cloth_bag: { label: 'Túi tote da', emoji: '👜', svg: `
      <path d="M24 26 C24 14 40 14 40 26" fill="none" stroke="${INK}" stroke-width="3"/>
      <path d="M16 26 H48 L45 50 H19 Z" fill="#c98b55" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="28" y="34" width="8" height="6" rx="1.5" fill="#f2cf7e" stroke="${INK}" stroke-width="1.6"/>` },

    // 5: Tiệm hoa
    flw_rose: { label: 'Bó hoa hồng', emoji: '💐', svg: `
      <path d="M20 32 L32 54 L44 32 Z" fill="#ebd6b3" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="24" cy="24" r="7" fill="#e65c72" stroke="${INK}" stroke-width="2"/>
      <circle cx="39" cy="24" r="7" fill="#f28598" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="18" r="8" fill="#d9445b" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="29" r="6" fill="#f7a6b6" stroke="${INK}" stroke-width="1.8"/>
      <rect x="25" y="39" width="14" height="4" rx="2" fill="#d95b73" stroke="${INK}" stroke-width="1.5"/>` },
    flw_sun: { label: 'Hoa hướng dương', emoji: '🌻', svg: `
      <path d="M32 30 V52" stroke="#5c8f44" stroke-width="4" stroke-linecap="round"/>
      <path d="M32 42 C24 38 22 44 27 46" fill="#6ca64f" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="32" cy="24" r="14" fill="#f7c844" stroke="${INK}" stroke-width="2.2" stroke-dasharray="5 2.5"/>
      <circle cx="32" cy="24" r="10" fill="#f7c844" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="24" r="6" fill="#6b4022" stroke="${INK}" stroke-width="2"/>` },
    flw_tulip: { label: 'Chậu hoa tulip', emoji: '🌷', svg: `
      <path d="M20 36 H44 L40 52 H24 Z" fill="#c97b52" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="27" y1="24" x2="27" y2="36" stroke="#5e9644" stroke-width="3"/>
      <line x1="37" y1="22" x2="37" y2="36" stroke="#5e9644" stroke-width="3"/>
      <path d="M22 25 C22 14 32 14 32 25 Z" fill="#f27a96" stroke="${INK}" stroke-width="2"/>
      <path d="M32 23 C32 12 42 12 42 23 Z" fill="#f7c85c" stroke="${INK}" stroke-width="2"/>` },
    flw_pot: { label: 'Chậu cây mini', emoji: '🪴', svg: `
      <path d="M21 37 H43 L40 52 H24 Z" fill="#d4895f" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
      <ellipse cx="32" cy="37" rx="12" ry="3.5" fill="#c4784d" stroke="${INK}" stroke-width="2"/>
      <path d="M32 35 C22 29 19 18 29 22 C28 11 38 11 36 22 C46 18 42 29 32 35 Z" fill="#6ba854" stroke="${INK}" stroke-width="2.2"/>` },
    flw_gift: { label: 'Hộp quà nơ', emoji: '🎁', svg: `
      <rect x="16" y="26" width="32" height="25" rx="4" fill="#f2a7b8" stroke="${INK}" stroke-width="2.4"/>
      <rect x="14" y="22" width="36" height="8" rx="3" fill="#e6899e" stroke="${INK}" stroke-width="2.2"/>
      <rect x="29" y="22" width="6" height="29" fill="#f7d574" stroke="${INK}" stroke-width="1.6"/>
      <path d="M32 22 C22 12 18 18 26 22 M32 22 C42 12 46 18 38 22" fill="#f7d574" stroke="${INK}" stroke-width="2"/>` },
    flw_sakura: { label: 'Cành hoa đào', emoji: '🌸', svg: `
      <circle cx="32" cy="31" r="9" fill="#ffd9e2" stroke="${INK}" stroke-width="2"/>
      <circle cx="24" cy="24" r="6" fill="#f7a8bc" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="40" cy="24" r="6" fill="#f7a8bc" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="24" cy="39" r="6" fill="#f7a8bc" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="40" cy="39" r="6" fill="#f7a8bc" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="32" cy="31" r="4" fill="#f7c844" stroke="${INK}" stroke-width="1.6"/>` },
    flw_lavender: { label: 'Hoa oải hương', emoji: '🪻', svg: `
      <path d="M22 36 H42 L39 52 H25 Z" fill="#fff6dd" stroke="${INK}" stroke-width="2.2"/>
      <line x1="27" y1="16" x2="27" y2="36" stroke="#6d9c56" stroke-width="2.4"/>
      <line x1="32" y1="12" x2="32" y2="36" stroke="#6d9c56" stroke-width="2.4"/>
      <line x1="37" y1="17" x2="37" y2="36" stroke="#6d9c56" stroke-width="2.4"/>
      <ellipse cx="27" cy="20" rx="4" ry="7" fill="#a288d6" stroke="${INK}" stroke-width="1.8"/>
      <ellipse cx="32" cy="17" rx="4" ry="8" fill="#8f72c7" stroke="${INK}" stroke-width="1.8"/>
      <ellipse cx="37" cy="21" rx="4" ry="7" fill="#b49be8" stroke="${INK}" stroke-width="1.8"/>` },
    flw_daisy: { label: 'Giỏ hoa cúc', emoji: '🌼', svg: `
      <path d="M16 34 H48 L43 52 H21 Z" fill="#c79564" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="24" cy="28" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/><circle cx="24" cy="28" r="3" fill="#f2bd3e"/>
      <circle cx="39" cy="28" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/><circle cx="39" cy="28" r="3" fill="#f2bd3e"/>
      <circle cx="32" cy="22" r="7" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/><circle cx="32" cy="22" r="3" fill="#f2bd3e"/>` },

    // 6: Tạp hóa nhỏ
    grc_tomato: { label: 'Cà chua tươi', emoji: '🍅', svg: `
      <rect x="13" y="34" width="38" height="17" rx="3" fill="#b88456" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="23" cy="29" r="7" fill="#d94f3d" stroke="${INK}" stroke-width="2"/>
      <circle cx="33" cy="26" r="7.5" fill="#e65c47" stroke="${INK}" stroke-width="2"/>
      <circle cx="42" cy="30" r="7" fill="#cf4838" stroke="${INK}" stroke-width="2"/>
      <path d="M31 19 L33 15 L35 19" fill="#5e9644"/>` },
    grc_carrot: { label: 'Cà rốt sạch', emoji: '🥕', svg: `
      <rect x="13" y="34" width="38" height="17" rx="3" fill="#b88456" stroke="${INK}" stroke-width="2.2"/>
      <path d="M22 20 L27 36 L17 36 Z" fill="#e87f38" stroke="${INK}" stroke-width="1.9"/>
      <path d="M32 18 L38 36 L27 36 Z" fill="#f08c42" stroke="${INK}" stroke-width="1.9"/>
      <path d="M42 20 L47 36 L37 36 Z" fill="#de7330" stroke="${INK}" stroke-width="1.9"/>
      <path d="M22 20 V14 M32 18 V12 M42 20 V14" stroke="#5e9644" stroke-width="2.5" stroke-linecap="round"/>` },
    grc_greens: { label: 'Rau củ xanh', emoji: '🥬', svg: `
      <rect x="13" y="34" width="38" height="17" rx="3" fill="#b88456" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="23" cy="29" r="8" fill="#6ea854" stroke="${INK}" stroke-width="2"/>
      <circle cx="33" cy="26" r="8.5" fill="#7fc261" stroke="${INK}" stroke-width="2"/>
      <circle cx="42" cy="30" r="7.5" fill="#63994a" stroke="${INK}" stroke-width="2"/>` },
    grc_jar: { label: 'Lọ gia vị', emoji: '🥫', svg: `
      <rect x="20" y="18" width="24" height="33" rx="5" fill="#e8e2d0" stroke="${INK}" stroke-width="2.4"/>
      <rect x="22" y="13" width="20" height="7" rx="2.5" fill="#d96b5c" stroke="${INK}" stroke-width="2"/>
      <rect x="23" y="29" width="18" height="13" rx="2" fill="#f7e3bc" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="32" cy="35" r="3.5" fill="#77b35d"/>` },
    grc_oil: { label: 'Chai dầu ăn', emoji: '🫙', svg: `
      <path d="M28 11 H36 V19 L42 27 V49 Q42 52 38 52 H26 Q22 52 22 49 V27 L28 19 Z" fill="#f2c752" stroke="${INK}" stroke-width="2.4"/>
      <rect x="27" y="9" width="10" height="5" rx="2" fill="#d96b43" stroke="${INK}" stroke-width="1.8"/>
      <rect x="25" y="33" width="14" height="11" rx="2" fill="#fff6dd" stroke="${INK}" stroke-width="1.5"/>` },
    grc_rice: { label: 'Túi gạo thơm', emoji: '🍚', svg: `
      <path d="M18 22 H46 L48 49 Q48 52 44 52 H20 Q16 52 16 49 Z" fill="#f5e6cc" stroke="${INK}" stroke-width="2.4"/>
      <path d="M20 22 L24 14 H40 L44 22 Z" fill="#d9b282" stroke="${INK}" stroke-width="2"/>
      <rect x="23" y="30" width="18" height="13" rx="2" fill="#6d9c56" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="32" cy="36.5" r="3" fill="#fff6dd"/>` },
    grc_eggs: { label: 'Rổ trứng gà', emoji: '🥚', svg: `
      <path d="M15 34 H49 L44 51 H20 Z" fill="#c79564" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="24" cy="31" rx="5.5" ry="7" fill="#fff0d4" stroke="${INK}" stroke-width="1.9"/>
      <ellipse cx="32" cy="29" rx="5.5" ry="7" fill="#fae2be" stroke="${INK}" stroke-width="1.9"/>
      <ellipse cx="40" cy="31" rx="5.5" ry="7" fill="#fff0d4" stroke="${INK}" stroke-width="1.9"/>` },
    grc_box: { label: 'Thùng mì gói', emoji: '📦', svg: `
      <rect x="14" y="23" width="36" height="28" rx="4" fill="#d99f62" stroke="${INK}" stroke-width="2.4"/>
      <rect x="14" y="23" width="36" height="8" rx="2" fill="#e8b87d" stroke="${INK}" stroke-width="2"/>
      <line x1="32" y1="23" x2="32" y2="51" stroke="${INK}" stroke-width="1.8" opacity=".4"/>
      <rect x="21" y="35" width="22" height="9" rx="2" fill="#d95b4f" stroke="${INK}" stroke-width="1.5"/>` }
  };

  /* Map id loại hình -> 8 item key phù hợp */
  const ITEMS_BY_STYLE = {
    1: ['tea_milk', 'tea_matcha', 'tea_peach', 'tea_coffee', 'tea_pot', 'tea_pot_green', 'tea_honey', 'tea_berry'],
    2: ['food_noodle', 'food_rice', 'food_skewer', 'food_onigiri', 'food_dumpling', 'food_shrimp', 'food_chicken', 'food_soda'],
    3: ['cake_pink', 'cake_cream', 'cake_matcha', 'cake_choco', 'cake_tiramisu', 'bread_baguette', 'bread_loaf', 'bread_croissant'],
    4: ['cloth_pink_dress', 'cloth_blue_dress', 'cloth_shirt', 'cloth_hat', 'cloth_beret', 'cloth_scarf', 'cloth_jeans', 'cloth_bag'],
    5: ['flw_rose', 'flw_sun', 'flw_tulip', 'flw_pot', 'flw_gift', 'flw_sakura', 'flw_lavender', 'flw_daisy'],
    6: ['grc_tomato', 'grc_carrot', 'grc_greens', 'grc_jar', 'grc_oil', 'grc_rice', 'grc_eggs', 'grc_box']
  };

  function resolveStyleKey(businessTypeId, businessTypeName) {
    const n = String(businessTypeName || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (n) {
      if (/tap hoa/.test(n)) return 6;
      if (/tra sua|do uong/.test(n)) return 1;
      if (/quan an|do an|an nho/.test(n)) return 2;
      if (/banh/.test(n)) return 3;
      if (/quan ao|thoi trang/.test(n)) return 4;
      if (/hoa/.test(n)) return 5;
    }
    const id = Number(businessTypeId);
    return ITEMS_BY_STYLE[id] ? id : 3;
  }

  function getItemKeys(businessTypeId, businessTypeName) {
    return ITEMS_BY_STYLE[resolveStyleKey(businessTypeId, businessTypeName)] || ITEMS_BY_STYLE[3];
  }

  /* Cho phép đọc cả item key lẫn emoji cũ (để tương thích dữ liệu đã lưu trong localStorage) */
  function resolveItem(keyOrEmoji, styleKey) {
    if (keyOrEmoji && ITEMS[keyOrEmoji]) return ITEMS[keyOrEmoji];
    const pool = ITEMS_BY_STYLE[styleKey] || ITEMS_BY_STYLE[3];
    for (const k of pool) {
      if (ITEMS[k] && ITEMS[k].emoji === keyOrEmoji) return ITEMS[k];
    }
    for (const k of Object.keys(ITEMS)) {
      if (ITEMS[k].emoji === keyOrEmoji) return ITEMS[k];
    }
    return null;
  }

  function renderItemSVG(keyOrEmoji, size = 48, styleKey = 3) {
    const item = resolveItem(keyOrEmoji, styleKey);
    if (!item) {
      return `<span style="font-size:${Math.round(size * 0.65)}px;line-height:1">${esc(keyOrEmoji)}</span>`;
    }
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${item.svg}</svg>`;
  }

  function placeItemInSVG(keyOrEmoji, x, y, size, styleKey) {
    const item = resolveItem(keyOrEmoji, styleKey);
    if (!item) {
      return `<text x="${x + size / 2}" y="${y + size * 0.72}" text-anchor="middle" font-size="${size * 0.72}">${esc(keyOrEmoji)}</text>`;
    }
    const s = size / 64;
    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${s.toFixed(4)})">${item.svg}</g>`;
  }

  /* ── Đạo cụ vỉa hè (tham khảo ảnh 1) ── */
  function sidewalkPropsSVG(kind) {
    if (kind === 'none') return '';
    if (kind === 'flower_cart') {
      return `
      <!-- Xe hoa gỗ -->
      <g transform="translate(262,158)">
        <path d="M12 34 L50 34 L46 52 H16 Z" fill="#b9835a" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M48 34 L58 24 M58 24 L62 28" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="23" cy="29" r="6" fill="#f29cb0" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="32" cy="26" r="7" fill="#f7c85c" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="42" cy="29" r="6" fill="#82b86d" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="27" cy="23" r="5" fill="#d96b85" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="37" cy="22" r="5" fill="#f5e6d2" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="20" cy="54" r="9" fill="#d9b282" stroke="${INK}" stroke-width="2.4"/>
        <circle cx="20" cy="54" r="3" fill="${INK}"/>
        <circle cx="42" cy="55" r="7.5" fill="#d9b282" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="42" cy="55" r="2.5" fill="${INK}"/>
      </g>
      <!-- Chậu cây nhỏ bên trái -->
      <g transform="translate(52,184)">
        <rect x="6" y="20" width="24" height="16" rx="3" fill="#c9855a" stroke="${INK}" stroke-width="2.2"/>
        <path d="M18 20 C6 15 6 4 15 8 C15 0 24 0 24 8 C32 4 32 15 18 20 Z" fill="#639c52" stroke="${INK}" stroke-width="2"/>
      </g>`;
    }
    if (kind === 'tea_table') {
      return `
      <!-- Bàn trà & 2 ghế đẩu -->
      <g transform="translate(154,174)">
        <rect x="0" y="24" width="22" height="6" rx="2" fill="#c79564" stroke="${INK}" stroke-width="2"/>
        <line x1="4" y1="30" x2="4" y2="46" stroke="${INK}" stroke-width="2.4"/>
        <line x1="18" y1="30" x2="18" y2="46" stroke="${INK}" stroke-width="2.4"/>
        <rect x="74" y="24" width="22" height="6" rx="2" fill="#c79564" stroke="${INK}" stroke-width="2"/>
        <line x1="78" y1="30" x2="78" y2="46" stroke="${INK}" stroke-width="2.4"/>
        <line x1="92" y1="30" x2="92" y2="46" stroke="${INK}" stroke-width="2.4"/>
        <rect x="26" y="14" width="44" height="7" rx="2" fill="#d9a873" stroke="${INK}" stroke-width="2.2"/>
        <rect x="31" y="21" width="5" height="26" fill="#a8754a" stroke="${INK}" stroke-width="1.8"/>
        <rect x="60" y="21" width="5" height="26" fill="#a8754a" stroke="${INK}" stroke-width="1.8"/>
        <ellipse cx="48" cy="10" rx="8" ry="5" fill="#e8e2d0" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="48" cy="4" r="2" fill="${INK}"/>
      </g>`;
    }
    if (kind === 'mirror_rack') {
      return `
      <!-- Gương soi nghiêng bên trái -->
      <g transform="translate(50,152)">
        <rect x="12" y="10" width="26" height="54" rx="3" transform="skewX(-8)" fill="#b9835a" stroke="${INK}" stroke-width="2.4"/>
        <rect x="16" y="14" width="18" height="46" rx="2" transform="skewX(-8)" fill="#cfe8f5" stroke="${INK}" stroke-width="1.6"/>
        <path d="M16 42 L26 24 M18 50 L30 30" stroke="#ffffffaa" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <!-- Giá treo mũ bên phải -->
      <g transform="translate(292,146)">
        <line x1="16" y1="12" x2="16" y2="66" stroke="#8a5a3b" stroke-width="4" stroke-linecap="round"/>
        <path d="M16 64 L6 70 M16 64 L26 70" stroke="#8a5a3b" stroke-width="3.5" stroke-linecap="round"/>
        <ellipse cx="22" cy="12" rx="12" ry="5" fill="#e5ba73" stroke="${INK}" stroke-width="1.8"/>
        <path d="M16 11 C16 3 28 3 28 11" fill="#e5ba73" stroke="${INK}" stroke-width="1.8"/>
        <rect x="4" y="28" width="11" height="20" rx="3" fill="#7aa3cf" stroke="${INK}" stroke-width="1.8"/>
      </g>`;
    }
    if (kind === 'produce_crates') {
      return `
      <!-- Kệ gỗ rau củ quả -->
      <g transform="translate(52,168)">
        <rect x="4" y="10" width="46" height="40" rx="3" fill="#a8754a" stroke="${INK}" stroke-width="2.2"/>
        <rect x="8" y="14" width="18" height="14" rx="2" fill="#c99564" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="13" cy="14" r="4" fill="#d94f3d"/><circle cx="21" cy="14" r="4" fill="#e65c47"/>
        <rect x="28" y="14" width="18" height="14" rx="2" fill="#c99564" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="33" cy="14" r="4" fill="#e87f38"/><circle cx="41" cy="14" r="4" fill="#f08c42"/>
        <rect x="8" y="32" width="18" height="14" rx="2" fill="#c99564" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="13" cy="32" r="4" fill="#6ea854"/><circle cx="21" cy="32" r="4" fill="#7fc261"/>
        <rect x="28" y="32" width="18" height="14" rx="2" fill="#c99564" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="33" cy="32" r="4" fill="#f2c75c"/><circle cx="41" cy="32" r="4" fill="#d99f42"/>
      </g>
      <!-- Bàn nhỏ có cân đồng hồ -->
      <g transform="translate(274,174)">
        <rect x="4" y="14" width="38" height="30" rx="3" fill="#b9835a" stroke="${INK}" stroke-width="2.2"/>
        <rect x="14" y="0" width="18" height="14" rx="4" fill="#82a898" stroke="${INK}" stroke-width="2"/>
        <circle cx="23" cy="7" r="5" fill="#fff6dd" stroke="${INK}" stroke-width="1.5"/>
        <line x1="23" y1="7" x2="26" y2="4" stroke="#d94f3d" stroke-width="1.5"/>
        <rect x="8" y="20" width="8" height="12" rx="1.5" fill="#e87f38" stroke="${INK}" stroke-width="1.4"/>
        <rect x="19" y="20" width="8" height="12" rx="1.5" fill="#6ea854" stroke="${INK}" stroke-width="1.4"/>
        <rect x="30" y="20" width="8" height="12" rx="1.5" fill="#d95b4f" stroke="${INK}" stroke-width="1.4"/>
      </g>`;
    }
    // default: plants
    return `
    <g transform="translate(50,178)">
      <path d="M8 22 H30 L26 40 H12 Z" fill="#c97e54" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M19 22 C6 18 4 6 15 10 C15 0 23 0 23 10 C34 6 32 18 19 22 Z" fill="#629e4f" stroke="${INK}" stroke-width="2"/>
    </g>
    <g transform="translate(292,178)">
      <path d="M8 22 H30 L26 40 H12 Z" fill="#c97e54" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M19 22 C6 18 4 6 15 10 C15 0 23 0 23 10 C34 6 32 18 19 22 Z" fill="#548c44" stroke="${INK}" stroke-width="2"/>
      <circle cx="14" cy="10" r="3" fill="#f7a8bc"/><circle cx="24" cy="12" r="2.8" fill="#f7d574"/>
    </g>`;
  }

  /* ── Mái hiên / Viền nóc cửa hàng (tham khảo ảnh 1) ── */
  function awningTopSVG(style, bodyColor, a1, a2) {
    const bDark = shade(bodyColor, -0.2);
    const bLight = shade(bodyColor, 0.14);
    if (style === 'striped') {
      let stripes = '';
      for (let i = 0; i < 8; i++) {
        const x = 76 + i * 28.5;
        const c = i % 2 === 0 ? a1 : a2;
        stripes += `<path d="M${x.toFixed(1)} 78 H${(x + 28.5).toFixed(1)} V99 Q${(x + 14.25).toFixed(1)} 107 ${x.toFixed(1)} 99 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`;
      }
      return `
      <!-- Mái nóc gỗ nhẹ trên biển hiệu -->
      <rect x="78" y="34" width="224" height="16" rx="4" fill="${bDark}" stroke="${INK}" stroke-width="2.6"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => `<line x1="${90 + i * 18}" y1="35" x2="${90 + i * 18}" y2="49" stroke="${INK}" stroke-width="1.2" opacity=".35"/>`).join('')}
      <!-- Mái hiên sọc vải -->
      <g>${stripes}</g>`;
    }
    if (style === 'fluted') {
      let ribs = '';
      for (let i = 0; i < 12; i++) {
        ribs += `<rect x="${76 + i * 19}" y="30" width="19" height="24" rx="2" fill="${i % 2 ? shade(a1, 0.08) : a1}" stroke="${INK}" stroke-width="1.8"/>`;
      }
      return `
      <!-- Mái ngói gờ đứng kiểu Tiệm Trà ảnh 1 -->
      <g>${ribs}</g>
      <rect x="72" y="83" width="236" height="10" rx="3" fill="${bDark}" stroke="${INK}" stroke-width="2.4"/>`;
    }
    // default: parapet (giống Tiệm Bánh & Trang Phục ảnh 1)
    return `
    <rect x="72" y="28" width="236" height="12" rx="4" fill="${bLight}" stroke="${INK}" stroke-width="2.6"/>
    <rect x="76" y="40" width="228" height="46" rx="2" fill="${bodyColor}" stroke="${INK}" stroke-width="2.4"/>
    <rect x="72" y="84" width="236" height="9" rx="3" fill="${bDark}" stroke="${INK}" stroke-width="2.2"/>`;
  }

  /* ── RENDER MẶT TIỀN CỬA HÀNG COZY (SVG) ── */
  function renderStorefrontSVG(o) {
    const opts = Object.assign({
      sign: 'CỬA HÀNG CỦA BẠN',
      facadeColor: '#a8714c',
      awningColor: '#e58e54',
      awningStyle: 'parapet',
      lights: 'lantern',
      decor: 'flower_cart',
      signBadge: 'open',
      businessTypeId: 3,
      businessTypeName: '',
      shelfGoods: null,
      empty: false,
      compact: false
    }, o || {});

    const styleKey = resolveStyleKey(opts.businessTypeId, opts.businessTypeName);
    const body = opts.empty ? '#c8bca6' : opts.facadeColor;
    const bDark = shade(body, -0.22);
    const bWarm = shade(body, 0.18);
    const a1 = opts.empty ? '#b8ad99' : opts.awningColor;
    const a2 = '#fff5e0';
    const signText = String(opts.sign || 'CỬA HÀNG').toLocaleUpperCase('vi-VN').trim() || 'CỬA HÀNG';
    const fs = signText.length > 22 ? 12 : signText.length > 17 ? 14 : signText.length > 13 ? 16 : 18.5;

    // Chọn hàng hiển thị trong tủ kính mặt tiền
    let winItems = [];
    if (!opts.empty) {
      if (Array.isArray(opts.shelfGoods) && opts.shelfGoods.some(row => row && row.length)) {
        winItems = opts.shelfGoods.slice(0, 3);
      } else {
        const pool = getItemKeys(opts.businessTypeId, opts.businessTypeName);
        winItems = [pool.slice(0, 3), pool.slice(3, 6), pool.slice(6, 8)];
      }
    }

    let windowShelfSVG = '';
    if (!opts.empty) {
      const shelfYs = [129, 159, 189];
      shelfYs.forEach((sy, ri) => {
        windowShelfSVG += `<rect x="176" y="${sy}" width="114" height="5" rx="1.5" fill="#9c6c42" stroke="${INK}" stroke-width="1.5"/>`;
        const row = winItems[ri] || [];
        const gap = row.length === 2 ? 42 : 34;
        const startX = row.length === 2 ? 196 : 183;
        row.slice(0, 3).forEach((it, ci) => {
          windowShelfSVG += placeItemInSVG(it, startX + ci * gap, sy - 27, 29, styleKey);
        });
      });
    }

    const showLantern = !opts.empty && (opts.lights === 'lantern' || opts.lights === 'both');
    const showFairy = !opts.empty && (opts.lights === 'fairy' || opts.lights === 'both');

    let fairySVG = '';
    if (showFairy) {
      const bulbs = [];
      for (let i = 0; i < 9; i++) {
        const bx = 92 + i * 24.5;
        const by = 96 + Math.sin(i * 0.78) * 4;
        const glowColor = i % 2 ? '#ffd978' : '#ffb870';
        bulbs.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="7" fill="${glowColor}" opacity=".35"/>`);
        bulbs.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="3.4" fill="${glowColor}" stroke="${INK}" stroke-width="1.2"/>`);
      }
      fairySVG = `<path d="M84 93 Q135 104 190 94 T296 93" fill="none" stroke="${INK}" stroke-width="1.6"/>${bulbs.join('')}`;
    }

    const lanternSVG = showLantern ? `
      <g transform="translate(88,118)">
        <circle cx="0" cy="14" r="18" fill="#ffd86e" opacity=".32"/>
        <path d="M-8 6 H8 L12 20 H-12 Z" fill="#ffd268" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <line x1="-3" y1="6" x2="-4" y2="20" stroke="${INK}" stroke-width="1" opacity=".4"/>
        <line x1="3" y1="6" x2="4" y2="20" stroke="${INK}" stroke-width="1" opacity=".4"/>
        <path d="M-5 6 V2 H5 V6" fill="#5c4230" stroke="${INK}" stroke-width="1.6"/>
        <line x1="-10" y1="22" x2="-10" y2="27" stroke="#d9893e" stroke-width="1.8"/>
        <line x1="0" y1="22" x2="0" y2="27" stroke="#d9893e" stroke-width="1.8"/>
        <line x1="10" y1="22" x2="10" y2="27" stroke="#d9893e" stroke-width="1.8"/>
      </g>` : '';

    const signBadgeSVG = !opts.empty && opts.signBadge !== 'none' ? `
      <g transform="translate(131,150)">
        <path d="M-8 0 L0 -6 L8 0" fill="none" stroke="${INK}" stroke-width="1.4"/>
        <rect x="-15" y="0" width="30" height="12" rx="3" fill="#fff6dd" stroke="${INK}" stroke-width="1.5"/>
        <text x="0" y="9" text-anchor="middle" font-size="6.4" font-weight="800" fill="${INK}">${opts.signBadge === 'welcome' ? 'WELCOME' : 'OPEN'}</text>
      </g>` : '';

    return `<svg viewBox="0 0 380 240" class="ss-storefront-svg" role="img" aria-label="${esc(signText)}">
      <defs>
        <linearGradient id="ssSkyG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#b8dff0"/><stop offset="100%" stop-color="#e8f3f2"/>
        </linearGradient>
        <linearGradient id="ssWinGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffeec7"/><stop offset="100%" stop-color="#f2cf94"/>
        </linearGradient>
      </defs>

      <!-- Bầu trời & mây bồng bềnh -->
      <rect width="380" height="240" fill="url(#ssSkyG)"/>
      <g fill="#ffffff" opacity=".82">
        <path d="M18 32 Q26 16 42 22 Q54 12 68 24 Q80 24 80 34 H18 Z"/>
        <path d="M294 26 Q304 12 318 18 Q332 8 346 20 Q360 22 360 32 H294 Z"/>
      </g>

      <!-- Dãy nhà xa mờ (tạo chiều sâu phố cổ cozy) -->
      <g stroke="#7d8f8e" stroke-width="1.4" opacity=".48">
        <rect x="6" y="88" width="54" height="106" fill="#d8e0d6"/>
        <rect x="18" y="102" width="12" height="14" fill="#edf4f7"/>
        <rect x="38" y="102" width="12" height="14" fill="#edf4f7"/>
        <rect x="318" y="76" width="58" height="118" fill="#e6d8cc"/>
        <polygon points="314,76 347,54 380,76" fill="#cfb3a2"/>
        <rect x="330" y="92" width="12" height="16" fill="#f7efe8"/>
        <rect x="350" y="92" width="12" height="16" fill="#f7efe8"/>
      </g>

      <!-- Cây xanh hai bên phố -->
      <g stroke="${INK}" stroke-width="2.2">
        <!-- Cây trái -->
        <rect x="20" y="116" width="14" height="78" fill="#7c563a"/>
        <circle cx="14" cy="96" r="24" fill="#6d9c54"/>
        <circle cx="38" cy="100" r="22" fill="#7db062"/>
        <circle cx="24" cy="74" r="24" fill="#82b867"/>
        <circle cx="20" cy="68" r="10" fill="#a2cf82" stroke="none" opacity=".6"/>
        <!-- Cây phải -->
        <rect x="346" y="116" width="14" height="78" fill="#7c563a"/>
        <circle cx="342" cy="98" r="22" fill="#6d9c54"/>
        <circle cx="366" cy="94" r="24" fill="#7db062"/>
        <circle cx="352" cy="74" r="24" fill="#82b867"/>
        <circle cx="348" cy="68" r="10" fill="#a2cf82" stroke="none" opacity=".6"/>
      </g>

      <!-- Vỉa hè lát đá ấm -->
      <rect x="0" y="190" width="380" height="50" fill="#dfd4be"/>
      <line x1="0" y1="190" x2="380" y2="190" stroke="${INK}" stroke-width="2"/>
      <rect x="0" y="218" width="380" height="22" fill="#c9bca4"/>
      <line x1="0" y1="218" x2="380" y2="218" stroke="#998b73" stroke-width="2"/>
      <g stroke="#b8aa90" stroke-width="1.4" opacity=".65">
        <line x1="48" y1="190" x2="36" y2="218"/>
        <line x1="112" y1="190" x2="108" y2="218"/>
        <line x1="190" y1="190" x2="190" y2="218"/>
        <line x1="268" y1="190" x2="272" y2="218"/>
        <line x1="332" y1="190" x2="344" y2="218"/>
        <line x1="0" y1="204" x2="380" y2="204"/>
      </g>

      <!-- Bóng đổ mặt tiền -->
      <ellipse cx="190" cy="199" rx="132" ry="8" fill="#4a2a16" opacity=".14"/>

      <!-- Đèn đường cổ điển 2 bên -->
      <g stroke="${INK}" stroke-width="2">
        <rect x="26" y="128" width="5" height="72" fill="#454a4d"/>
        <rect x="21" y="195" width="15" height="6" rx="2" fill="#5b6266"/>
        <path d="M20 128 H37 L34 114 H23 Z" fill="#ffe48f"/>
        <path d="M18 114 L28.5 107 L39 114 Z" fill="#454a4d"/>

        <rect x="349" y="128" width="5" height="72" fill="#454a4d"/>
        <rect x="344" y="195" width="15" height="6" rx="2" fill="#5b6266"/>
        <path d="M343 128 H360 L357 114 H346 Z" fill="#ffe48f"/>
        <path d="M341 114 L351.5 107 L362 114 Z" fill="#454a4d"/>
      </g>

      <!-- Thân tòa nhà mặt tiền -->
      <rect x="78" y="88" width="224" height="109" fill="${body}" stroke="${INK}" stroke-width="2.8"/>
      <rect x="82" y="92" width="216" height="101" fill="${bWarm}" opacity=".22"/>
      <!-- Bậc thềm chân tường -->
      <rect x="74" y="190" width="232" height="9" rx="2" fill="${bDark}" stroke="${INK}" stroke-width="2.4"/>

      <!-- Cột gỗ trang trí 2 mép -->
      <rect x="78" y="88" width="12" height="103" fill="${bDark}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="290" y="88" width="12" height="103" fill="${bDark}" stroke="${INK}" stroke-width="2.2"/>

      <!-- Cửa ra vào bên trái -->
      <g>
        <rect x="98" y="106" width="66" height="85" fill="${bDark}" stroke="${INK}" stroke-width="2.4"/>
        <rect x="104" y="112" width="54" height="79" rx="3" fill="#b38054" stroke="${INK}" stroke-width="2.2"/>
        <!-- Ô kính cửa -->
        <rect x="111" y="119" width="40" height="32" rx="2" fill="${opts.empty ? '#b8ddf0' : '#d6eaf2'}" stroke="${INK}" stroke-width="2"/>
        <line x1="131" y1="119" x2="131" y2="151" stroke="${INK}" stroke-width="1.8"/>
        <line x1="111" y1="135" x2="151" y2="135" stroke="${INK}" stroke-width="1.8"/>
        <path d="M114 146 L124 123" stroke="#ffffffaa" stroke-width="2.2" stroke-linecap="round"/>
        <!-- Pano gỗ dưới cửa -->
        <rect x="113" y="159" width="36" height="24" rx="2" fill="#9c6c42" stroke="${INK}" stroke-width="1.8"/>
        <!-- Tay nắm đồng -->
        <circle cx="151" cy="158" r="3" fill="#f2c75c" stroke="${INK}" stroke-width="1.4"/>
        ${signBadgeSVG}
      </g>

      <!-- Tủ kính trưng bày lớn bên phải -->
      <g>
        <rect x="172" y="103" width="122" height="88" rx="4" fill="#9c6d46" stroke="${INK}" stroke-width="2.5"/>
        <rect x="176" y="107" width="114" height="80" rx="2" fill="${opts.empty ? '#b8ddf0' : 'url(#ssWinGlow)'}" stroke="${INK}" stroke-width="2"/>
        ${windowShelfSVG}
        <!-- Phản quang kính chéo nhẹ -->
        <polygon points="178,109 208,109 180,174 178,154" fill="#ffffff" opacity=".24"/>
        <polygon points="216,109 226,109 194,185 184,185" fill="#ffffff" opacity=".15"/>
        <!-- Bệ cửa sổ -->
        <rect x="169" y="186" width="128" height="7" rx="2" fill="${bDark}" stroke="${INK}" stroke-width="2"/>
      </g>

      <!-- Mái hiên / Viền nóc cửa hàng -->
      ${awningTopSVG(opts.awningStyle, body, a1, a2)}

      <!-- Biển hiệu gỗ khung kem -->
      <g>
        <rect x="86" y="46" width="208" height="32" rx="8" fill="${bDark}" stroke="${INK}" stroke-width="2.4"/>
        <rect x="90" y="50" width="200" height="24" rx="6" fill="#fff6dd" stroke="${INK}" stroke-width="2"/>
        <circle cx="96" cy="62" r="1.6" fill="#a8754a"/>
        <circle cx="284" cy="62" r="1.6" fill="#a8754a"/>
        <text x="190" y="67.5" text-anchor="middle" font-family="'Baloo 2','Nunito',sans-serif" font-weight="800" font-size="${fs}" fill="${opts.empty ? '#99876d' : INK}">${esc(signText.slice(0, 28))}</text>
      </g>

      <!-- Đèn lồng treo & dây đèn fairy -->
      ${fairySVG}
      ${lanternSVG}

      <!-- Đạo cụ vỉa hè -->
      ${opts.empty ? '' : sidewalkPropsSVG(opts.decor)}
    </svg>`;
  }

  /* ── RENDER PHÒNG NỘI THẤT 2.5D COZY (tham khảo ảnh 2) ── */
  function renderCounterSVG(style, ch) {
    // ch: 0..100 điều chỉnh chiều cao quầy
    const h = 44 + Math.round((Number(ch ?? 50) / 100) * 32);
    const y = 200 - h;
    let bodyFill = '#d4a373', frontFill = '#c28d5b', topFill = '#f0cfa0', glass = false;
    if (style === 'walnut') {
      bodyFill = '#8f5f3c'; frontFill = '#704628'; topFill = '#b3825c';
    } else if (style === 'marble') {
      bodyFill = '#ede6d8'; frontFill = '#dcd3c2'; topFill = '#ffffff';
    } else if (style === 'bakery') {
      bodyFill = '#c99364'; frontFill = '#b07b4d'; topFill = '#f5e1c0'; glass = true;
    }

    const panel = glass
      ? `<polygon points="94,${y + 12} 174,${y + 42} 174,${y + h - 8} 94,${y + h - 38}" fill="#d6edf5" opacity=".78" stroke="${INK}" stroke-width="1.8"/>
         <line x1="94" y1="${y + h * 0.48}" x2="174" y2="${y + h * 0.48 + 30}" stroke="${INK}" stroke-width="1.8"/>
         <circle cx="116" cy="${y + h * 0.48 - 4}" r="6" fill="#f7a8b8" stroke="${INK}" stroke-width="1.4"/>
         <circle cx="136" cy="${y + h * 0.48 + 4}" r="6" fill="#f7d574" stroke="${INK}" stroke-width="1.4"/>
         <circle cx="154" cy="${y + h * 0.48 + 11}" r="5.5" fill="#9bc27c" stroke="${INK}" stroke-width="1.4"/>`
      : `<polygon points="96,${y + 14} 130,${y + 27} 130,${y + h - 10} 96,${y + h - 23}" fill="${frontFill}" stroke="${INK}" stroke-width="1.4" opacity=".75"/>
         <polygon points="138,${y + 30} 172,${y + 43} 172,${y + h - 4} 138,${y + h - 17}" fill="${frontFill}" stroke="${INK}" stroke-width="1.4" opacity=".75"/>`;

    // Máy tính tiền retro đặt trên mặt quầy
    const regY = y - 16;
    return `
    <g>
      <!-- Bóng đổ quầy -->
      <polygon points="80,${y + h + 2} 182,${y + h + 40} 230,${y + h + 20} 132,${y + h - 16}" fill="#4a2a16" opacity=".16"/>
      <!-- Mặt trước & hông quầy (isometric) -->
      <polygon points="84,${y} 182,${y + 38} 182,${y + h + 34} 84,${y + h - 4}" fill="${bodyFill}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="182,${y + 38} 226,${y + 20} 226,${y + h + 16} 182,${y + h + 34}" fill="${shade(bodyFill, -0.18)}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      ${panel}
      <!-- Mặt bàn trên -->
      <polygon points="80,${y} 126,${y - 18} 230,${y + 20} 182,${y + 40}" fill="${topFill}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <!-- Máy tính tiền vintage -->
      <g transform="translate(152,${regY + 8})">
        <rect x="4" y="14" width="32" height="16" rx="3" fill="#6f7a7d" stroke="${INK}" stroke-width="2"/>
        <polygon points="8,14 14,4 32,4 34,14" fill="#8b9699" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
        <rect x="14" y="6" width="14" height="5" rx="1" fill="#9de89a" stroke="${INK}" stroke-width="1.2"/>
        <rect x="8" y="21" width="24" height="5" rx="1" fill="#4f595c"/>
        <rect x="24" y="1" width="10" height="7" rx="1.5" fill="#fff6dd" stroke="${INK}" stroke-width="1.4"/>
      </g>
    </g>`;
  }

  function renderShelfSVG(style, sh, shelfGoods, styleKey) {
    // sh: 0..100 trượt kệ dọc tường phải
    const sx = 216 + Math.round((Number(sh ?? 50) / 100) * 52);
    const sy = 62;
    let body = '#b57e4e', back = '#8a5b35';
    if (style === 'open') { body = '#cfa06e'; back = 'none'; }
    else if (style === 'glass') { body = '#a87d56'; back = '#d6edf5'; }

    const shelfYs = [sy + 32, sy + 64, sy + 96];
    let goodsSvg = '';
    const rows = Array.isArray(shelfGoods) ? shelfGoods : [[], [], []];
    shelfYs.forEach((ry, ri) => {
      const items = rows[ri] || [];
      items.slice(0, 3).forEach((it, ci) => {
        goodsSvg += placeItemInSVG(it, sx + 8 + ci * 27, ry - 27, 26, styleKey);
      });
    });

    return `
    <g>
      <rect x="${sx - 4}" y="${sy + 2}" width="98" height="106" rx="4" fill="#4a2a16" opacity=".14"/>
      ${back !== 'none' ? `<rect x="${sx + 4}" y="${sy + 4}" width="88" height="96" rx="3" fill="${back}" opacity="${style === 'glass' ? '.65' : '1'}" stroke="${INK}" stroke-width="1.8"/>` : ''}
      <!-- 2 trụ bên -->
      <rect x="${sx}" y="${sy}" width="6" height="102" rx="2" fill="${body}" stroke="${INK}" stroke-width="2"/>
      <rect x="${sx + 90}" y="${sy}" width="6" height="102" rx="2" fill="${body}" stroke="${INK}" stroke-width="2"/>
      <!-- Nóc & 3 tầng kệ -->
      <rect x="${sx - 2}" y="${sy}" width="100" height="6" rx="2" fill="${shade(body, 0.12)}" stroke="${INK}" stroke-width="2"/>
      <rect x="${sx + 2}" y="${sy + 32}" width="92" height="5" fill="${body}" stroke="${INK}" stroke-width="1.8"/>
      <rect x="${sx + 2}" y="${sy + 64}" width="92" height="5" fill="${body}" stroke="${INK}" stroke-width="1.8"/>
      <rect x="${sx + 2}" y="${sy + 96}" width="92" height="6" fill="${body}" stroke="${INK}" stroke-width="2"/>
      ${style === 'closed' ? `<line x1="${sx + 34}" y1="${sy + 6}" x2="${sx + 34}" y2="${sy + 96}" stroke="${INK}" stroke-width="1.4" opacity=".45"/><line x1="${sx + 62}" y1="${sy + 6}" x2="${sx + 62}" y2="${sy + 96}" stroke="${INK}" stroke-width="1.4" opacity=".45"/>` : ''}
      ${goodsSvg}
      ${style === 'glass' ? `<polygon points="${sx + 8},${sy + 8} ${sx + 28},${sy + 8} ${sx + 10},${sy + 92} ${sx + 8},${sy + 66}" fill="#ffffff" opacity=".28"/>` : ''}
    </g>`;
  }

  function renderInteriorSVG(o) {
    const opts = Object.assign({
      wallColor: '#f6ebd2',
      floorColor: '#dfb98a',
      counterStyle: 'marble',
      counterHeight: 50,
      shelfStyle: 'open',
      shelfPos: 45,
      shelfGoods: [[], [], []],
      plant: true,
      lights: 'lantern',
      businessTypeId: 3,
      businessTypeName: ''
    }, o || {});

    const styleKey = resolveStyleKey(opts.businessTypeId, opts.businessTypeName);
    const wDark = shade(opts.wallColor, -0.09);
    const fDark = shade(opts.floorColor, -0.18);
    const fLight = shade(opts.floorColor, 0.08);
    const showGlow = opts.lights !== 'none';

    return `<svg viewBox="0 0 380 240" class="ss-interior-svg" role="img" aria-label="Xem trước nội thất cửa hàng">
      <defs>
        <radialGradient id="ssLampGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffe58f" stop-opacity=".75"/>
          <stop offset="100%" stop-color="#ffe58f" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Tường sau & tường trái -->
      <rect width="380" height="164" fill="${opts.wallColor}"/>
      <g stroke="${wDark}" stroke-width="1.5">
        ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => `<line x1="${i * 34}" y1="0" x2="${i * 34}" y2="164"/>`).join('')}
      </g>
      <!-- Ốp chân tường gỗ -->
      <rect x="0" y="138" width="380" height="24" fill="#d9c3a2" stroke="${INK}" stroke-width="1.6"/>
      <rect x="0" y="156" width="380" height="8" fill="#8f633e" stroke="${INK}" stroke-width="1.8"/>

      <!-- Sàn gỗ kẻ ván theo màu chọn -->
      <rect x="0" y="164" width="380" height="76" fill="${opts.floorColor}"/>
      <g stroke="${fDark}" stroke-width="1.8">
        <line x1="0" y1="180" x2="380" y2="180"/>
        <line x1="0" y1="198" x2="380" y2="198"/>
        <line x1="0" y1="218" x2="380" y2="218"/>
        <line x1="48" y1="164" x2="26" y2="240"/>
        <line x1="126" y1="164" x2="112" y2="240"/>
        <line x1="208" y1="164" x2="206" y2="240"/>
        <line x1="286" y1="164" x2="300" y2="240"/>
        <line x1="350" y1="164" x2="374" y2="240"/>
      </g>
      <polygon points="0,164 140,164 90,240 0,240" fill="${fLight}" opacity=".3"/>

      <!-- Cửa sổ gỗ bên trái hắt nắng ấm -->
      <g transform="translate(24,26)">
        <rect width="74" height="92" rx="4" fill="#b38054" stroke="${INK}" stroke-width="2.6"/>
        <rect x="7" y="7" width="60" height="78" fill="#d6eef8" stroke="${INK}" stroke-width="2"/>
        <line x1="37" y1="7" x2="37" y2="85" stroke="${INK}" stroke-width="2.5"/>
        <line x1="7" y1="44" x2="67" y2="44" stroke="${INK}" stroke-width="2.5"/>
        <polygon points="9,83 35,83 18,9 9,9" fill="#ffffff" opacity=".32"/>
      </g>
      <!-- Tia nắng xiên từ cửa sổ -->
      <polygon points="31,118 92,118 175,240 50,240" fill="#fff3c4" opacity=".2"/>

      <!-- Bảng menu treo tường -->
      <g transform="translate(122,30)">
        <rect width="68" height="46" rx="5" fill="#8a5a3b" stroke="${INK}" stroke-width="2.2"/>
        <rect x="5" y="5" width="58" height="36" rx="3" fill="#3a4c3e" stroke="${INK}" stroke-width="1.5"/>
        <line x1="14" y1="14" x2="54" y2="14" stroke="#ffd978" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="14" y1="22" x2="48" y2="22" stroke="#f5ebd6" stroke-width="2" stroke-linecap="round"/>
        <line x1="14" y1="29" x2="42" y2="29" stroke="#f5ebd6" stroke-width="2" stroke-linecap="round"/>
        <line x1="14" y1="36" x2="50" y2="36" stroke="#f5ebd6" stroke-width="2" stroke-linecap="round"/>
      </g>

      <!-- Đèn thả trần ấm áp -->
      <line x1="196" y1="0" x2="196" y2="44" stroke="${INK}" stroke-width="2.4"/>
      ${showGlow ? `<circle cx="196" cy="58" r="46" fill="url(#ssLampGlow)"/>` : ''}
      <path d="M178 52 C178 36 214 36 214 52 Z" fill="${showGlow ? '#ffd86e' : '#e0d3bc'}" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="196" cy="52" rx="18" ry="4.5" fill="${showGlow ? '#fff6c4' : '#b8ad98'}" stroke="${INK}" stroke-width="1.8"/>

      <!-- Kệ trưng bày hàng hóa (trượt bằng thanh vị trí kệ) -->
      ${renderShelfSVG(opts.shelfStyle, opts.shelfPos, opts.shelfGoods, styleKey)}

      <!-- Chậu cây trang trí góc trái -->
      ${opts.plant ? `
      <g transform="translate(18,136)">
        <ellipse cx="22" cy="54" rx="16" ry="5" fill="#4a2a16" opacity=".16"/>
        <path d="M10 34 H34 L30 54 H14 Z" fill="#c97d52" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <ellipse cx="22" cy="34" rx="13" ry="3.5" fill="#b56c43" stroke="${INK}" stroke-width="1.8"/>
        <path d="M22 32 C6 26 2 10 17 15 C14 2 28 0 27 14 C42 9 38 26 22 32 Z" fill="#68a354" stroke="${INK}" stroke-width="2"/>
        <line x1="22" y1="32" x2="22" y2="12" stroke="#457035" stroke-width="1.6"/>
      </g>` : ''}

      <!-- Quầy thu ngân (thay đổi chiều cao & kiểu quầy) -->
      ${renderCounterSVG(opts.counterStyle, opts.counterHeight)}
    </svg>`;
  }

  /* ── THUMBNAIL NHỎ CHO NÚT CHỌN MẪU (giống ảnh 2) ── */
  function counterThumbSVG(style) {
    let f1 = '#d4a373', f2 = '#b3825c', top = '#f2d3a8';
    if (style === 'walnut') { f1 = '#8f5f3c'; f2 = '#633d22'; top = '#b88862'; }
    else if (style === 'marble') { f1 = '#ede6d8'; f2 = '#d4c9b4'; top = '#ffffff'; }
    else if (style === 'bakery') { f1 = '#c99364'; f2 = '#d6edf5'; top = '#f5e1c0'; }
    return `<svg viewBox="0 0 56 38" width="46" height="32" aria-hidden="true">
      <polygon points="8,14 28,6 48,14 28,22" fill="${top}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="8,14 28,22 28,34 8,26" fill="${f1}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="28,22 48,14 48,26 28,34" fill="${f2}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      ${style === 'bakery' ? `<circle cx="34" cy="24" r="2.2" fill="#f7a8b8"/><circle cx="40" cy="22" r="2.2" fill="#f7d574"/>` : ''}
    </svg>`;
  }

  function shelfThumbSVG(style) {
    const body = style === 'open' ? '#cfa06e' : style === 'glass' ? '#a87d56' : '#a8714c';
    const back = style === 'open' ? 'none' : style === 'glass' ? '#d6edf5' : '#805230';
    return `<svg viewBox="0 0 50 42" width="42" height="35" aria-hidden="true">
      ${back !== 'none' ? `<rect x="9" y="5" width="32" height="33" rx="2" fill="${back}" stroke="${INK}" stroke-width="1.8"/>` : ''}
      <rect x="7" y="4" width="4" height="35" rx="1.5" fill="${body}" stroke="${INK}" stroke-width="1.8"/>
      <rect x="39" y="4" width="4" height="35" rx="1.5" fill="${body}" stroke="${INK}" stroke-width="1.8"/>
      <rect x="6" y="4" width="38" height="4" rx="1" fill="${body}" stroke="${INK}" stroke-width="1.6"/>
      <rect x="8" y="16" width="34" height="3.5" fill="${body}" stroke="${INK}" stroke-width="1.5"/>
      <rect x="8" y="27" width="34" height="3.5" fill="${body}" stroke="${INK}" stroke-width="1.5"/>
      <rect x="8" y="36" width="34" height="3.5" fill="${body}" stroke="${INK}" stroke-width="1.6"/>
      ${style === 'closed' ? `<line x1="25" y1="8" x2="25" y2="36" stroke="${INK}" stroke-width="1.5"/>` : ''}
    </svg>`;
  }

  function awningThumbSVG(style) {
    if (style === 'striped') {
      return `<svg viewBox="0 0 52 30" width="44" height="25" aria-hidden="true">
        <path d="M4 6 H48 V20 Q42 26 37 20 Q32 26 26 20 Q20 26 15 20 Q9 26 4 20 Z" fill="#e58e54" stroke="${INK}" stroke-width="2"/>
        <path d="M15 6 H26 V20 Q20 26 15 20 Z" fill="#fff5e0" stroke="${INK}" stroke-width="1.6"/>
        <path d="M37 6 H48 V20 Q42 26 37 20 Z" fill="#fff5e0" stroke="${INK}" stroke-width="1.6"/>
      </svg>`;
    }
    if (style === 'fluted') {
      return `<svg viewBox="0 0 52 30" width="44" height="25" aria-hidden="true">
        ${[0, 1, 2, 3, 4].map(i => `<rect x="${4 + i * 8.8}" y="5" width="8.8" height="19" rx="1.5" fill="${i % 2 ? '#8ca875' : '#73915d'}" stroke="${INK}" stroke-width="1.6"/>`).join('')}
      </svg>`;
    }
    return `<svg viewBox="0 0 52 30" width="44" height="25" aria-hidden="true">
      <rect x="4" y="6" width="44" height="6" rx="2" fill="#c9956b" stroke="${INK}" stroke-width="1.8"/>
      <rect x="6" y="12" width="40" height="12" rx="1.5" fill="#a8714c" stroke="${INK}" stroke-width="1.8"/>
      <rect x="12" y="16" width="28" height="5" rx="2" fill="#fff6dd" stroke="${INK}" stroke-width="1.2"/>
    </svg>`;
  }

  global.ShopArt = {
    FACADE_SWATCHES,
    AWNING_SWATCHES,
    WALL_SWATCHES,
    FLOOR_SWATCHES,
    COUNTER_STYLES,
    SHELF_STYLES,
    AWNING_STYLES,
    SIDEWALK_PROPS,
    SIGN_BADGES,
    LIGHT_MODES,
    ITEMS,
    resolveStyleKey,
    getItemKeys,
    resolveItem,
    renderItemSVG,
    renderStorefrontSVG,
    renderInteriorSVG,
    counterThumbSVG,
    shelfThumbSVG,
    awningThumbSVG
  };
})(window);
