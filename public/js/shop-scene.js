/*
 * shop-scene.js — Cảnh nội thất cửa hàng 2D cozy + khách hàng đứng đợi theo thời gian thực
 *
 * Dùng AvatarRenderer (từ js/avatar.js) khi có, giúp nhân vật đồng bộ và biểu cảm theo độ kiên nhẫn (5 phút).
 * Hỗ trợ đầy đủ 6 loại hình kinh doanh:
 *   1: Trà sữa & đồ uống | 2: Quán ăn nhỏ | 3: Tiệm bánh | 4: Shop quần áo | 5: Tiệm hoa | 6: Tạp hóa nhỏ
 */
(function (global) {
  'use strict';

  const THEMES = {
    1: {
      name: 'Trà sữa & đồ uống',
      wallTop: '#fbf0d9', wallBot: '#d9ead3', awning1: '#e06358', awning2: '#fff7e6',
      accent: '#7ab567', equipment: 'tea'
    },
    2: {
      name: 'Quán ăn nhỏ',
      wallTop: '#fdf0dc', wallBot: '#f5cfa8', awning1: '#d96b38', awning2: '#fff5e4',
      accent: '#d96b38', equipment: 'food'
    },
    3: {
      name: 'Tiệm bánh',
      wallTop: '#faecd8', wallBot: '#ebd2b4', awning1: '#c87d4b', awning2: '#fff8ec',
      accent: '#c87d4b', equipment: 'bakery'
    },
    4: {
      name: 'Shop quần áo',
      wallTop: '#f3effa', wallBot: '#dce6f5', awning1: '#6c88c4', awning2: '#ffffff',
      accent: '#6c88c4', equipment: 'fashion'
    },
    5: {
      name: 'Tiệm hoa',
      wallTop: '#fdf0f4', wallBot: '#e3efd8', awning1: '#e285a3', awning2: '#fff9fb',
      accent: '#df7899', equipment: 'flower'
    },
    6: {
      name: 'Tạp hóa nhỏ',
      wallTop: '#f6eedb', wallBot: '#e8d7b3', awning1: '#4d9078', awning2: '#fff7e6',
      accent: '#4d9078', equipment: 'grocery'
    }
  };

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

  function equipmentSvg(kind) {
    if (kind === 'tea') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <!-- Bàn máy pha trà -->
        <rect x="6" y="92" width="328" height="34" rx="6" fill="#d9b384" stroke="#4a2a16" stroke-width="3"/>
        <rect x="14" y="98" width="312" height="8" rx="3" fill="#eccca2" opacity=".7"/>
        <!-- 4 bình ủ trà có vòi rót -->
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
        <!-- Máy dập nắp ly -->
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
        <!-- Bếp nướng than / vỉ nướng -->
        <rect x="20" y="44" width="128" height="48" rx="8" fill="#5a4a42" stroke="#4a2a16" stroke-width="2.5"/>
        <rect x="30" y="52" width="108" height="28" rx="4" fill="#2e2420"/>
        <path d="M40 52 V80 M60 52 V80 M80 52 V80 M100 52 V80 M120 52 V80" stroke="#999" stroke-width="2.5"/>
        <ellipse cx="62" cy="66" rx="14" ry="8" fill="#c95b36" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="102" cy="66" rx="15" ry="8" fill="#b84d2a" stroke="#4a2a16" stroke-width="1.5"/>
        <!-- Nồi nước dùng lớn bốc hơi -->
        <rect x="166" y="42" width="76" height="50" rx="10" fill="#c8d0d8" stroke="#4a2a16" stroke-width="2.5"/>
        <ellipse cx="204" cy="44" rx="36" ry="9" fill="#e87a42" stroke="#4a2a16" stroke-width="2"/>
        <path d="M188 26 Q183 18 190 10 M205 24 Q200 15 207 7 M220 27 Q215 19 222 12" stroke="#ffffff" stroke-width="2.5" fill="none" opacity=".8" stroke-linecap="round"/>
        <!-- Lọ gia vị & ống đũa -->
        <rect x="260" y="52" width="22" height="38" rx="5" fill="#e8b85a" stroke="#4a2a16" stroke-width="2"/>
        <rect x="290" y="48" width="26" height="42" rx="5" fill="#8a5a3b" stroke="#4a2a16" stroke-width="2"/>
        <path d="M298 30 L300 48 M304 28 L304 48 M310 31 L308 48" stroke="#f2d69b" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    }
    if (kind === 'bakery') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="92" width="328" height="34" rx="6" fill="#cfa072" stroke="#4a2a16" stroke-width="3"/>
        <!-- Lò nướng bánh gạch ấm -->
        <rect x="20" y="20" width="136" height="74" rx="12" fill="#c96b4b" stroke="#4a2a16" stroke-width="2.8"/>
        <path d="M40 82 V50 Q40 34 88 34 Q136 34 136 50 V82 Z" fill="#ffbe55" stroke="#4a2a16" stroke-width="2.5"/>
        <ellipse cx="70" cy="70" rx="14" ry="8" fill="#d9893e" stroke="#4a2a16" stroke-width="1.5"/>
        <ellipse cx="106" cy="70" rx="14" ry="8" fill="#d9893e" stroke="#4a2a16" stroke-width="1.5"/>
        <!-- Tủ kính trưng bày bánh -->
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
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="96" width="328" height="30" rx="6" fill="#d7c2a3" stroke="#4a2a16" stroke-width="3"/>
        <!-- Giá treo quần áo -->
        <line x1="26" y1="22" x2="200" y2="22" stroke="#4a2a16" stroke-width="4" stroke-linecap="round"/>
        <line x1="34" y1="22" x2="34" y2="96" stroke="#4a2a16" stroke-width="3.5"/>
        <line x1="192" y1="22" x2="192" y2="96" stroke="#4a2a16" stroke-width="3.5"/>
        <path d="M54 34 L70 26 L86 34 L82 74 H58 Z" fill="#6ca0dc" stroke="#4a2a16" stroke-width="2"/>
        <path d="M98 34 L114 26 L130 34 L136 80 H92 Z" fill="#ee869e" stroke="#4a2a16" stroke-width="2"/>
        <path d="M144 34 L160 26 L176 34 L172 74 H148 Z" fill="#f0c250" stroke="#4a2a16" stroke-width="2"/>
        <!-- Gương soi boutique -->
        <rect x="228" y="14" width="68" height="84" rx="34" fill="#d9f0fa" stroke="#b9835a" stroke-width="5"/>
        <path d="M244 38 L272 24 M242 54 L278 36" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>
      </svg>`;
    }
    if (kind === 'flower') {
      return `<svg viewBox="0 0 340 130" class="ss-equip-svg" aria-hidden="true">
        <rect x="6" y="94" width="328" height="32" rx="6" fill="#d9b28a" stroke="#4a2a16" stroke-width="3"/>
        <!-- Các xô hoa tươi -->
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
        <!-- Cuộn ruy băng & bình tưới -->
        <rect x="242" y="54" width="38" height="38" rx="6" fill="#f7e8c8" stroke="#4a2a16" stroke-width="2"/>
        <circle cx="261" cy="73" r="10" fill="#e65c72" stroke="#4a2a16" stroke-width="1.6"/>
        <ellipse cx="304" cy="78" rx="16" ry="12" fill="#7eb8d6" stroke="#4a2a16" stroke-width="2"/>
      </svg>`;
    }
    // grocery (6)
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
      <!-- Máy tính tiền -->
      <rect x="240" y="48" width="76" height="44" rx="7" fill="#5b6472" stroke="#4a2a16" stroke-width="2.4"/>
      <rect x="252" y="30" width="46" height="18" rx="4" fill="#3a4048" stroke="#4a2a16" stroke-width="2"/>
      <rect x="258" y="34" width="34" height="10" rx="2" fill="#9de89a"/>
    </svg>`;
  }

  const CSS = `
.ss-scene{--wood-d:#4a2a16;--wood:#8a5a3b;--wood-l:#b9835a;--cream:#fff6dd;--ok:#4c8a26;--no:#a63a31;
  --wall-top:#fbf0d9;--wall-bot:#d9ead3;--awn1:#e06358;--awn2:#fff7e6;
  position:relative;width:100%;height:100%;min-height:240px;overflow:hidden;isolation:isolate;
  background:var(--wall-top);font-family:'Baloo 2',system-ui,sans-serif;color:var(--wood-d);user-select:none}

/* Tường & sàn gỗ ấm áp */
.ss-wall{position:absolute;left:0;right:0;top:0;bottom:34%;
  background:linear-gradient(180deg,var(--wall-top) 0 60%,var(--wall-bot) 60% 100%);
  border-bottom:6px solid #7a5336}
.ss-wall::before{content:'';position:absolute;inset:0 0 40% 0;
  background:repeating-linear-gradient(90deg,#0000 0 46px,#b99d7320 46px 48px)}
.ss-wall::after{content:'';position:absolute;left:0;right:0;top:60%;height:6px;background:#b9835a;border-top:2px solid #7a5336}
.ss-floor{position:absolute;left:0;right:0;top:66%;bottom:0;
  background:repeating-linear-gradient(90deg,#0000 0 110px,#5e3a202e 110px 113px),
             repeating-linear-gradient(0deg,#d7a670 0 38px,#cb9761 38px 76px)}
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

/* Thiết bị cửa hàng theo loại hình */
.ss-equip{position:absolute;right:2.5%;bottom:34%;width:36%;max-width:390px;z-index:1;pointer-events:none}
.ss-equip-svg{display:block;width:100%;height:auto;filter:drop-shadow(0 3px 0 #0002)}

.ss-plant{position:absolute;z-index:1;bottom:34.5%;font-size:clamp(26px,4.5vh,46px);line-height:1;pointer-events:none}

/* Khách đang đứng tại quầy (vị trí giữa-trái rõ thoáng) */
.ss-active-cust{position:absolute;left:28%;bottom:-4%;height:clamp(155px,33vh,270px);aspect-ratio:3/4;z-index:5;
  transform:translateX(-50%) scale(1);transition:transform .35s ease,opacity .3s ease,left .55s ease}
.ss-active-cust.entering{left:9%;transform:translateX(-50%) scale(.5);opacity:.2}
.ss-active-cust.leaving{left:9%;transform:translateX(-50%) scale(.45);opacity:0}
.ss-active-cust .ss-body{width:100%;height:100%}
.ss-active-cust .ss-body svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 5px 4px #0003)}
.ss-active-cust.bob .ss-body{animation:ss-bob .5s ease-in-out infinite}
@keyframes ss-bob{50%{transform:translateY(-3%)}}

.ss-pay-pop{position:absolute;left:28%;bottom:54%;transform:translateX(-50%);z-index:8;
  font-weight:800;font-size:22px;color:#3d841c;background:#fffef5ee;border:3px solid #4c8a26;border-radius:12px;
  padding:2px 12px;white-space:nowrap;box-shadow:0 4px 12px #0002;pointer-events:none;opacity:0}
.ss-pay-pop.on{animation:ss-float 1.35s ease-out forwards}
@keyframes ss-float{0%{opacity:0;transform:translate(-50%,14px) scale(.85)}18%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-44px) scale(1.04)}}

.ss-closed{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:8px;
  background:#2a160ab8;backdrop-filter:blur(2px);font-weight:800;font-size:clamp(18px,3vw,30px);color:var(--cream);z-index:9;text-align:center;padding:16px}
.ss-closed small{font-size:14px;font-weight:600;opacity:.9}
.ss-scene.is-closed .ss-closed{display:flex}

@media(max-width:860px){.ss-menuboard{display:none}.ss-equip{width:46%}}
@media(max-width:600px){.ss-window{display:none}.ss-equip{width:58%}}
`;

  function injectCss() {
    if (document.getElementById('ss-css')) return;
    const s = document.createElement('style');
    s.id = 'ss-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount(root, opts) {
    injectCss();
    const o = Object.assign({ businessTypeId: 1, facade: null }, opts || {});

    root.classList.add('ss-scene', 'is-closed');
    root.innerHTML =
      '<div class="ss-wall"></div><div class="ss-floor"></div>' +
      '<div class="ss-valance"></div>' +
      '<div class="ss-fairy" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>' +
      '<i class="ss-lamp" style="left:28%"></i><i class="ss-lamp" style="left:66%"></i>' +
      '<div class="ss-door"><span class="ss-sign">MỞ CỬA</span></div>' +
      '<div class="ss-window"></div>' +
      '<div class="ss-menuboard"><h4>THỰC ĐƠN</h4><ul></ul></div>' +
      '<div class="ss-equip"></div>' +
      '<span class="ss-plant" style="left:13%" aria-hidden="true">🪴</span>' +
      '<div class="ss-active-cust" hidden><div class="ss-body"></div></div>' +
      '<div class="ss-pay-pop"></div>' +
      '<div class="ss-closed"><span>🔒 Quán đang đóng cửa</span><small>Bấm "Mở cửa quán" ở thanh trên để đón khách vào quầy</small></div>';

    const sign      = root.querySelector('.ss-sign');
    const windowEl  = root.querySelector('.ss-window');
    const menuUl    = root.querySelector('.ss-menuboard ul');
    const equipEl   = root.querySelector('.ss-equip');
    const custEl    = root.querySelector('.ss-active-cust');
    const custBody  = custEl.querySelector('.ss-body');
    const payPop    = root.querySelector('.ss-pay-pop');

    let currentCustomerKey = null;
    let currentMood = null;
    let wantOpen = false;
    let hasWaiting = false;

    function applyTheme(btId, facade) {
      const th = THEMES[btId] || THEMES[1];
      root.style.setProperty('--wall-top', th.wallTop);
      root.style.setProperty('--wall-bot', (facade && facade.facadeColor) ? facade.facadeColor : th.wallBot);
      root.style.setProperty('--awn1', (facade && facade.awningColor) ? facade.awningColor : th.awning1);
      root.style.setProperty('--awn2', th.awning2);
      equipEl.innerHTML = equipmentSvg(th.equipment);
    }
    applyTheme(o.businessTypeId, o.facade);

    function refreshOpenOverlay() {
      root.classList.toggle('is-closed', !wantOpen && !hasWaiting);
      sign.textContent = wantOpen ? 'MỞ CỬA' : 'ĐÓNG CỬA';
    }

    return {
      setTheme(btId, facade) { applyTheme(btId, facade); },

      setOpen(open, waitingCount) {
        wantOpen = !!open;
        if (typeof waitingCount === 'number') hasWaiting = waitingCount > 0;
        refreshOpenOverlay();
      },

      setMenu(products) {
        menuUl.innerHTML = '';
        (products || []).slice(0, 5).forEach(p => {
          const li = document.createElement('li');
          const priceK = Math.round(Number(p.selling_price || 0) / 1000) + 'k';
          li.innerHTML = `<span>${p.emoji || '📦'} ${String(p.product_name || '').replace(/</g, '&lt;')}</span><b>${priceK}</b>`;
          menuUl.appendChild(li);
        });
      },

      /** Hiển thị vị khách đang được phục vụ với biểu cảm theo mức kiên nhẫn. */
      showCustomer(order, mood) {
        hasWaiting = !!order;
        refreshOpenOverlay();
        if (!order) {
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
          custBody.innerHTML = avatarSvg(profile, { mood: nextMood });
          if (currentCustomerKey !== key) {
            custEl.classList.remove('leaving');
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

      /** Hiệu ứng khách nhận món, nhảy số tiền & tip, rồi vui vẻ bước ra cửa. */
      celebrateServe(total, tip) {
        payPop.textContent = '+' + Math.round(total).toLocaleString('vi-VN') + 'đ'
          + (tip > 0 ? ` (Tip +${Math.round(tip).toLocaleString('vi-VN')}đ!)` : '');
        payPop.classList.remove('on');
        void payPop.offsetWidth;
        payPop.classList.add('on');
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

      /* Giữ tương thích với shop-live.js nếu gọi setGoods/push */
      setGoods(items) { if (Array.isArray(items) && items.length && typeof items[0] === 'object') this.setMenu(items); },
      push() {}
    };
  }

  global.ShopScene = { mount, avatarSvg, randomProfile };
})(window);
