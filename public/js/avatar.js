// public/js/avatar.js — Bộ vẽ nhân vật 2D phong cách cozy anime/life-sim dùng chung cho Profile, Map và Quầy cửa hàng
(function (global) {
  'use strict';

  const SKIN_TONES  = ['#ffe0bd', '#f3c69f', '#d99e73', '#a66e4a', '#6e3f22'];
  const HAIR_COLORS = ['#2b1b14', '#5c3822', '#b8761c', '#dfc26d', '#e8e8ec', '#c9656d'];
  const OUTFIT_COLORS = [
    '#5b8dd9', '#e76f51', '#4a8a3a', '#9c7ac9',
    '#f0b832', '#c94040', '#ffffff', '#2a1800',
    '#20b2aa', '#e87a90', '#34495e', '#d35400'
  ];

  function norm(c) {
    c = String(c || '');
    return c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c;
  }

  function mix(a, b, t) {
    a = norm(a); b = norm(b);
    const q = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
    const A = q(a), B = q(b);
    return '#' + A.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i] - v) * t)))
      .toString(16).padStart(2, '0')).join('');
  }

  const dark  = (c, t = 0.2) => mix(c, '#231005', t);
  const light = (c, t = 0.28) => mix(c, '#ffffff', t);

  /**
   * Vẽ thân nhân vật trong viewBox 0 0 180 240 (chân ở y~226).
   * opts = { mood?: 'normal'|'happy'|'waiting'|'urgent'|'angry'|'delighted', apronColor?: string }
   */
  function avatarInner(p, opts) {
    p = p || {};
    opts = opts || {};

    const skinIdx = Number(p.avatar_skin_tone ?? p.skin ?? 2);
    const skin    = norm(SKIN_TONES[skinIdx] || SKIN_TONES[2]);
    const skinS   = dark(skin, 0.14);
    const skinH   = light(skin, 0.22);

    const age     = p.avatar_age_group ?? p.age ?? 'adult';
    const grey    = { teen: 0, young: 0, adult: 0, middle: 0.18, senior: 0.48, elder: 0.78 }[age] || 0;
    const hColIdx = Number(p.avatar_hair_color ?? p.hairColor ?? 0);
    const hair    = mix(norm(HAIR_COLORS[hColIdx] || HAIR_COLORS[0]), '#dedede', grey);
    const hairD   = dark(hair, 0.28);
    const hairL   = light(hair, 0.34);

    const oc      = norm(p.avatar_outfit_color ?? p.outfitColor ?? '#5b8dd9');
    const ocD     = dark(oc, 0.24);
    const ocL     = light(oc, 0.46);

    const o   = (p.avatar_outfit ?? p.outfit ?? 0) | 0;
    const hs  = (p.avatar_hair_style ?? p.hairStyle ?? 0) | 0;
    const es  = (p.avatar_eye_style ?? p.eyes ?? 0) | 0;
    const hat = (p.avatar_hat ?? p.hat ?? 0) | 0;
    const gl  = (p.avatar_glasses ?? p.glasses ?? 0) | 0;

    const ageScale = { teen: 0.90, young: 0.97, adult: 1.0, middle: 1.0, senior: 0.97, elder: 0.94 }[age] || 1.0;
    const hScale   = Math.max(0.88, Math.min(1.12, Number(p.avatar_height || p.height || 100) / 100)) * ageScale;
    const wScale   = Math.max(0.88, Math.min(1.18, Number(p.avatar_weight || p.weight || 100) / 100));

    const mood = opts.mood || p.mood || 'normal';
    const OL   = 'stroke="#3f2314" stroke-opacity=".82" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"';
    const OL2  = 'stroke="#3f2314" stroke-opacity=".65" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
    const ink  = '#2b160c';

    let g = '';

    // Bóng chân trên sàn
    g += '<ellipse cx="90" cy="226" rx="34" ry="6.5" fill="#3a210f" opacity=".2"/>';

    // ── Tóc phía sau (trước khi vẽ thân & đầu) ──
    if (hs === 1) {
      g += `<path d="M55 62 Q48 95 62 104 L118 104 Q132 95 125 62 Q122 22 90 22 Q58 22 55 62Z" fill="${hairD}" ${OL}/>`;
    } else if (hs === 2) {
      g += `<path d="M54 58 Q43 116 58 144 Q74 150 90 148 Q106 150 122 144 Q137 116 126 58 Q122 20 90 20 Q58 20 54 58Z" fill="${hairD}" ${OL}/>`;
      g += `<path d="M62 84 Q56 120 65 138 M118 84 Q124 120 115 138" stroke="${hair}" stroke-width="2" fill="none" opacity=".55" stroke-linecap="round"/>`;
    } else if (hs === 4) {
      g += `<circle cx="58" cy="70" r="15" fill="${hairD}" ${OL}/><circle cx="122" cy="70" r="15" fill="${hairD}" ${OL}/>`;
    }

    // ── Chân & Giày ──
    const pants = o === 4 ? '#f6efe2' : (o === 2 ? '#3f4d63' : '#4a6b98');
    const pantsD = dark(pants, 0.2);
    if (o === 1 || o === 5) {
      // Chân váy / đồ thể thao: chân trần + tất cao cổ
      g += `<rect x="74" y="152" width="13.5" height="58" rx="6.5" fill="${skin}" ${OL}/>`;
      g += `<rect x="92.5" y="152" width="13.5" height="58" rx="6.5" fill="${skin}" ${OL}/>`;
      g += `<path d="M74 196 H87.5 V210 H74 Z M92.5 196 H106 V210 H92.5 Z" fill="#fffaf0" ${OL2}/>`;
      g += `<path d="M74 199 H87.5 M92.5 199 H106" stroke="${oc}" stroke-width="2.4"/>`;
    } else {
      g += `<path d="M70 146 L68 210 Q68 214 75 214 L87 214 L89 162 L91 162 L93 214 L105 214 Q112 214 112 210 L110 146 Z" fill="${pants}" ${OL}/>`;
      g += `<path d="M79 160 L78 210 M101 160 L102 210" stroke="${pantsD}" stroke-width="1.3" opacity=".5"/>`;
    }

    // Giày sneaker cozy
    const shoeCol = o === 1 ? '#b84b44' : (o === 4 ? '#7a4a2b' : '#c65a44');
    for (const [sx, dir] of [[78, -1], [102, 1]]) {
      g += `<ellipse cx="${sx}" cy="218" rx="13.5" ry="7.5" fill="${shoeCol}" ${OL}/>`;
      g += `<path d="M${sx - 12} 220 Q${sx} 226 ${sx + 12} 220" stroke="#fffdf7" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
      g += `<path d="M${sx - 4} 214 L${sx + 4} 214 M${sx - 3} 216.5 L${sx + 3} 216.5" stroke="#fff7eb" stroke-width="1.5" stroke-linecap="round"/>`;
    }

    // ── Thân áo & Tay ──
    const longSleeve = [0, 2, 4, 5].includes(o);
    const armL = 'M66 104 Q51 127 57 149';
    const armR = 'M114 104 Q129 127 123 149';

    // Vẽ tay sau (trước thân áo để vai khớp mượt)
    for (const d of [armL, armR]) {
      if (longSleeve) {
        g += `<path d="${d}" stroke="#3f2314" stroke-opacity=".82" stroke-width="17" fill="none" stroke-linecap="round"/>`;
        g += `<path d="${d}" stroke="${o === 2 ? ocD : oc}" stroke-width="13.5" fill="none" stroke-linecap="round"/>`;
      } else {
        g += `<path d="${d}" stroke="#3f2314" stroke-opacity=".82" stroke-width="14.5" fill="none" stroke-linecap="round"/>`;
        g += `<path d="${d}" stroke="${skin}" stroke-width="11.2" fill="none" stroke-linecap="round"/>`;
      }
    }
    if (!longSleeve) {
      for (const d of ['M67 104 Q60 114 58 122', 'M113 104 Q120 114 122 122']) {
        g += `<path d="${d}" stroke="#3f2314" stroke-opacity=".82" stroke-width="16" fill="none" stroke-linecap="round"/>`;
        g += `<path d="${d}" stroke="${oc}" stroke-width="12.5" fill="none" stroke-linecap="round"/>`;
      }
    }
    // Bàn tay
    g += `<circle cx="57" cy="151" r="6.8" fill="${skin}" ${OL}/><circle cx="123" cy="151" r="6.8" fill="${skin}" ${OL}/>`;

    // Cổ áo & thân áo
    if (o === 1) {
      // Váy đầm Peter Pan + nơ eo
      g += `<path d="M67 98 Q90 92 113 98 L116 130 L132 184 Q90 194 48 184 L64 130Z" fill="${oc}" ${OL}/>`;
      g += `<path d="M64 130 Q90 135 116 130" stroke="${ocD}" stroke-width="3" fill="none"/>`;
      g += `<path d="M74 96 Q82 108 90 100 Q98 108 106 96" fill="#fffaf2" ${OL2}/>`;
      g += `<path d="M84 129 L90 133 L96 129 L93 136 L87 136Z" fill="${light(oc, 0.6)}" ${OL2}/>`;
      g += `<path d="M72 150 Q70 170 66 184 M108 150 Q110 170 114 184 M90 144 L90 185" stroke="${ocD}" stroke-width="1.2" fill="none" opacity=".4"/>`;
    } else if (o === 4) {
      // Áo dài / trang phục truyền thống thanh lịch
      g += `<path d="M67 98 Q90 92 113 98 L117 148 L114 202 Q90 198 66 202 L63 148Z" fill="${oc}" ${OL}/>`;
      g += `<rect x="81" y="92" width="18" height="9" rx="4" fill="${ocL}" ${OL}/>`;
      g += `<path d="M90 101 Q102 116 105 148 L105 198" stroke="#f5d370" stroke-width="2" fill="none" opacity=".85"/>`;
      g += `<circle cx="90" cy="112" r="2.2" fill="#f5d370"/><circle cx="90" cy="126" r="2.2" fill="#f5d370"/>`;
    } else {
      g += `<path d="M65 98 Q90 91 115 98 L118 153 Q90 159 62 153Z" fill="${oc}" ${OL}/>`;
      if (o === 0) {
        // Sơ mi + cổ bẻ + cúc áo + túi ngực
        g += `<path d="M78 94 L90 109 L102 94 L100 102 L90 113 L80 102Z" fill="${ocL}" ${OL2}/>`;
        g += `<path d="M90 113 L90 153" stroke="${ocD}" stroke-width="1.4"/>`;
        g += `<circle cx="90" cy="123" r="1.7" fill="${ocD}"/><circle cx="90" cy="135" r="1.7" fill="${ocD}"/><circle cx="90" cy="147" r="1.7" fill="${ocD}"/>`;
        g += `<rect x="97" y="116" width="12" height="12" rx="2.5" fill="${ocL}" ${OL2}/>`;
      } else if (o === 2) {
        // Áo khoác cardigan mở ngoài áo thun trắng
        g += `<path d="M80 96 L100 96 L99 154 L81 154Z" fill="#fffaf2" ${OL2}/>`;
        g += `<path d="M80 96 L82 154 M100 96 L98 154" stroke="${ocD}" stroke-width="2.2"/>`;
        g += `<rect x="67" y="132" width="10" height="11" rx="2" fill="${ocD}" opacity=".45"/>`;
        g += `<rect x="103" y="132" width="10" height="11" rx="2" fill="${ocD}" opacity=".45"/>`;
      } else if (o === 3) {
        // Áo thun + cổ tròn + sọc ngang cozy
        g += `<path d="M77 96 Q90 109 103 96" fill="${skin}" ${OL2}/>`;
        g += `<path d="M64 123 H116 M63 131 H117" stroke="${ocL}" stroke-width="3.5" opacity=".75"/>`;
      } else if (o === 5) {
        // Hoodie / thể thao có dây mũ & túi trước
        g += `<path d="M76 96 Q90 108 104 96" fill="${ocD}" ${OL2}/>`;
        g += `<path d="M84 102 V117 M96 102 V117" stroke="#fffaf0" stroke-width="2" stroke-linecap="round"/>`;
        g += `<path d="M73 130 H107 L111 150 H69 Z" fill="${ocD}" ${OL2}/>`;
        g += `<rect x="67" y="152" width="46" height="25" rx="7" fill="${ocD}" ${OL}/>`;
      }
    }

    // Tạp dề chủ quán (tùy chọn)
    if (opts.apronColor) {
      const ap = norm(opts.apronColor);
      g += `<path d="M73 114 H107 L112 164 Q90 168 68 164Z" fill="${ap}" ${OL2}/>`;
      g += `<path d="M75 100 V114 M105 100 V114" stroke="${ap}" stroke-width="3.5"/>`;
      g += `<rect x="81" y="132" width="18" height="14" rx="3" fill="${light(ap, 0.35)}" ${OL2}/>`;
    }

    // ── Cổ & Tai ──
    g += `<rect x="82.5" y="84" width="15" height="17" rx="6" fill="${skinS}" ${OL2}/>`;
    g += `<path d="M82.5 89 Q90 95 97.5 89" fill="${dark(skin, 0.25)}" opacity=".55"/>`;
    g += `<circle cx="59.5" cy="65" r="5.8" fill="${skin}" ${OL}/><circle cx="120.5" cy="65" r="5.8" fill="${skin}" ${OL}/>`;
    g += `<path d="M58 64 Q60 65 59 68 M122 64 Q120 65 121 68" stroke="${dark(skin, 0.28)}" stroke-width="1.2" fill="none"/>`;

    // ── Khuôn mặt (dáng cằm V nhẹ kiểu anime cozy) ──
    g += `<path d="M60 58 Q60 30 90 30 Q120 30 120 58 Q120 83 102 91 Q90 95 78 91 Q60 83 60 58Z" fill="${skin}" ${OL}/>`;
    // Má hồng nhẹ
    const blushOp = (mood === 'happy' || mood === 'delighted') ? '.48' : '.30';
    g += `<ellipse cx="70" cy="74.5" rx="6.2" ry="3.4" fill="#ff8474" opacity="${blushOp}"/>`;
    g += `<ellipse cx="110" cy="74.5" rx="6.2" ry="3.4" fill="#ff8474" opacity="${blushOp}"/>`;
    if (mood === 'happy' || mood === 'delighted') {
      g += `<path d="M67 74.5 L69 73 M71 75 L73 73.5 M107 74.5 L109 73 M111 75 L113 73.5" stroke="#ff5e57" stroke-width="1" opacity=".5"/>`;
    }

    // ── Lông mày theo tâm trạng ──
    const browCol = dark(hair, 0.12);
    let browL = 'M71 54.5 Q78 51 84.5 54', browR = 'M95.5 54 Q102 51 109 54.5';
    if (mood === 'urgent') {
      browL = 'M71 51.5 Q78 55 84.5 55.5'; browR = 'M95.5 55.5 Q102 55 109 51.5';
    } else if (mood === 'angry') {
      browL = 'M70 50.5 L85 56'; browR = 'M110 50.5 L95 56';
    } else if (mood === 'happy' || mood === 'delighted') {
      browL = 'M71 53 Q78 49 84.5 53'; browR = 'M95.5 53 Q102 49 109 53';
    }
    g += `<path d="${browL}" stroke="${browCol}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    g += `<path d="${browR}" stroke="${browCol}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;

    // ── Mắt anime cozy (có lòng trắng, tròng đen, ánh sáng, mi trên) ──
    const eyeCol = es === 1 ? '#4a3525' : (es === 3 ? '#2d4a3e' : '#2f2018');
    for (const [x, side] of [[77.5, -1], [102.5, 1]]) {
      if (mood === 'delighted' || (es === 2 && mood !== 'angry' && mood !== 'urgent')) {
        // Mắt cười cong
        g += `<path d="M${x - 5.5} 66.5 Q${x} 59 ${x + 5.5} 66.5" stroke="${ink}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
        g += `<path d="M${x + side * 4.5} 64.5 L${x + side * 6.8} 63" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/>`;
      } else {
        const ry = es === 1 ? 5.6 : (es === 3 ? 3.5 : 4.8);
        const rx = es === 1 ? 4.8 : 4.2;
        g += `<ellipse cx="${x}" cy="65.5" rx="${rx + 1.2}" ry="${ry + 0.5}" fill="#fffdf9"/>`;
        g += `<ellipse cx="${x}" cy="65.8" rx="${rx}" ry="${ry}" fill="${eyeCol}"/>`;
        g += `<ellipse cx="${x}" cy="66.2" rx="${rx * 0.55}" ry="${ry * 0.55}" fill="#140c07"/>`;
        g += `<circle cx="${x + 1.4}" cy="${65.5 - ry * 0.35}" r="1.6" fill="#fff"/>`;
        g += `<circle cx="${x - 1.3}" cy="${65.5 + ry * 0.35}" r="0.9" fill="#fff" opacity=".85"/>`;
        // Mi trên cong
        g += `<path d="M${x - rx - 1.5} ${64.5 - ry * 0.45} Q${x} ${61.5 - ry * 0.6} ${x + rx + 1.5} ${64.5 - ry * 0.45}" stroke="${ink}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;
      }
    }

    // Mũi nhỏ tinh tế
    g += `<path d="M89 71.5 Q90.5 74.5 92 71.5" stroke="${dark(skin, 0.32)}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;

    // Miệng theo tâm trạng
    if (mood === 'delighted' || mood === 'happy') {
      g += `<path d="M83 78.5 Q90 86.5 97 78.5 Z" fill="#d96b62" stroke="#7c2e28" stroke-width="1.6" stroke-linejoin="round"/>`;
      g += `<path d="M85.5 79.2 H94.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`;
    } else if (mood === 'waiting') {
      g += `<path d="M86 80.5 Q90 82 94 80.5" stroke="#853c34" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    } else if (mood === 'urgent') {
      g += `<path d="M85 82 Q90 79 95 82" stroke="#853c34" stroke-width="2" fill="none" stroke-linecap="round"/>`;
      // Giọt mồ hôi lo lắng
      g += `<path d="M115 47 Q118 53 115 56 Q112 53 115 47Z" fill="#7ec8f8" stroke="#3b82b6" stroke-width="1"/>`;
    } else if (mood === 'angry') {
      g += `<path d="M84 83 Q90 77.5 96 83" stroke="#7c2e28" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;
      // Giọt mồ hôi + dấu tức giận
      g += `<path d="M116 42 L119 45 M119 42 L116 45" stroke="#e04338" stroke-width="1.6" stroke-linecap="round"/>`;
    } else {
      g += `<path d="M83.5 79 Q90 84.5 96.5 79" stroke="#853c34" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    }

    // Nếp tuổi cho người lớn tuổi
    if (grey >= 0.45) {
      g += `<path d="M68 63 L64 61 M68 68 L64 69 M112 63 L116 61 M112 68 L116 69 M79 78 Q77 83 80 87 M101 78 Q103 83 100 87" stroke="${dark(skin, 0.24)}" stroke-width="1.1" fill="none" opacity=".65" stroke-linecap="round"/>`;
    }

    // ── Tóc mái phía trước + highlight bóng ──
    const cap = 'M58 61 Q54 26 90 23 Q126 26 122 61 Q118 46 106 42 Q96 48 89 41 Q78 48 70 43 Q62 49 58 61Z';
    if (hs === 0) {
      g += `<path d="${cap}" fill="${hair}" ${OL}/>`;
      g += `<path d="M73 35 Q90 29 107 35" stroke="${hairL}" stroke-width="2.8" fill="none" opacity=".75" stroke-linecap="round"/>`;
    } else if (hs === 1) {
      g += `<path d="M58 60 Q54 25 90 23 Q126 25 122 60 Q114 43 100 41 Q90 48 80 41 Q66 43 58 60Z" fill="${hair}" ${OL}/>`;
      g += `<path d="M58 60 Q53 84 63 92 L65 62Z M122 60 Q127 84 117 92 L115 62Z" fill="${hair}" ${OL}/>`;
      g += `<path d="M72 34 Q90 28 108 34" stroke="${hairL}" stroke-width="2.8" fill="none" opacity=".75" stroke-linecap="round"/>`;
    } else if (hs === 2) {
      g += `<path d="M58 60 Q54 25 90 23 Q126 25 122 60 Q111 42 98 44 Q90 38 82 44 Q69 42 58 60Z" fill="${hair}" ${OL}/>`;
      g += `<path d="M58 60 Q53 92 61 104 L65 65Z M122 60 Q127 92 119 104 L115 65Z" fill="${hair}" ${OL}/>`;
      g += `<path d="M72 33 Q90 28 108 33" stroke="${hairL}" stroke-width="2.8" fill="none" opacity=".75" stroke-linecap="round"/>`;
      g += `<rect x="104" y="45" width="9" height="4" rx="2" transform="rotate(-14 108 47)" fill="#ff7d78" ${OL2}/>`;
    } else if (hs === 3) {
      g += `<circle cx="90" cy="18" r="11.5" fill="${hair}" ${OL}/>`;
      g += `<path d="${cap}" fill="${hair}" ${OL}/>`;
      g += `<rect x="81" y="25" width="18" height="5" rx="2.5" fill="#e76f51" ${OL2}/>`;
      g += `<path d="M73 35 Q90 29 107 35" stroke="${hairL}" stroke-width="2.5" fill="none" opacity=".75" stroke-linecap="round"/>`;
    } else if (hs === 4) {
      g += `<ellipse cx="90" cy="43" rx="31" ry="17" fill="${hair}"/>`;
      for (const [x, y, r] of [[64, 41, 11], [77, 32, 12], [91, 28, 12], [105, 32, 12], [116, 42, 11], [59, 57, 9], [121, 57, 9]]) {
        g += `<circle cx="${x}" cy="${y}" r="${r}" fill="${hair}" ${OL}/>`;
      }
      g += `<path d="M75 34 Q90 28 105 34" stroke="${hairL}" stroke-width="2.4" fill="none" opacity=".65" stroke-linecap="round"/>`;
    } else if (hs === 5) {
      g += `<path d="M58 59 L60 35 L71 43 L76 21 L86 38 L92 17 L101 38 L111 23 L113 43 L122 35 L122 59 Q111 45 90 43 Q69 45 58 59Z" fill="${hair}" ${OL}/>`;
      g += `<path d="M76 34 Q90 29 104 34" stroke="${hairL}" stroke-width="2.2" fill="none" opacity=".6" stroke-linecap="round"/>`;
    }

    // ── Mũ ──
    if (hat === 1) {
      g += `<path d="M59 48 Q61 21 90 20 Q119 21 121 48 Q90 41 59 48Z" fill="#ee8e3a" ${OL}/>`;
      g += `<path d="M88 46 Q121 41 138 52 Q121 57 88 50Z" fill="#c96b22" ${OL}/>`;
      g += `<circle cx="90" cy="21" r="2.8" fill="#c96b22" ${OL2}/>`;
    } else if (hat === 2) {
      g += `<ellipse cx="90" cy="39" rx="46" ry="9" fill="#ecd08c" ${OL}/>`;
      g += `<path d="M65 39 Q66 15 90 15 Q114 15 115 39Z" fill="#f5dc9d" ${OL}/>`;
      g += `<rect x="65" y="30" width="50" height="6" fill="#c94c46" ${OL2}/>`;
    } else if (hat === 3) {
      g += `<ellipse cx="90" cy="37" rx="36" ry="7" fill="#2b2b34" ${OL}/>`;
      g += `<rect x="67" y="6" width="46" height="31" rx="5" fill="#2b2b34" ${OL}/>`;
      g += `<rect x="67" y="27" width="46" height="6" fill="#c2523d" ${OL2}/>`;
    }

    // ── Kính ──
    if (gl === 1) {
      g += `<rect x="67" y="57.5" width="20" height="14" rx="5" fill="#1e2029" opacity=".92" stroke="#111" stroke-width="1.4"/>`;
      g += `<rect x="93" y="57.5" width="20" height="14" rx="5" fill="#1e2029" opacity=".92" stroke="#111" stroke-width="1.4"/>`;
      g += `<path d="M70 61 L77 68 M96 61 L103 68" stroke="#fff" stroke-width="1.5" opacity=".35" stroke-linecap="round"/>`;
      g += `<path d="M87 63 L93 63 M67 62 L59 60 M113 62 L121 60" stroke="#1e2029" stroke-width="2.2"/>`;
    } else if (gl === 2) {
      g += `<circle cx="77.5" cy="65" r="9.5" fill="#fff" fill-opacity=".22" stroke="#6b4826" stroke-width="2.1"/>`;
      g += `<circle cx="102.5" cy="65" r="9.5" fill="#fff" fill-opacity=".22" stroke="#6b4826" stroke-width="2.1"/>`;
      g += `<path d="M87 64 L93 64 M68 63 L60 61 M112 63 L120 61" stroke="#6b4826" stroke-width="2"/>`;
    }

    return `<g transform="translate(90 228) scale(${(hScale * wScale).toFixed(3)}, ${hScale.toFixed(3)}) translate(-90 -228)">${g}</g>`;
  }

  function avatarSVG(p, vb = '0 0 180 240', w = 180, h = 240, opts) {
    return `<svg viewBox="${vb}" width="${w}" height="${h}" style="display:block">${avatarInner(p, opts)}</svg>`;
  }

  function randomAvatarProfile(seed) {
    const r = seed !== undefined ? (function () {
      let s = (seed | 0) ^ 0x9e3779b9;
      return function () {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })() : Math.random;

    const pick = arr => arr[Math.floor(r() * arr.length)];
    const randInt = max => Math.floor(r() * max);
    const AGES = ['teen', 'young', 'young', 'adult', 'adult', 'middle', 'senior'];

    return {
      avatar_age_group: pick(AGES),
      avatar_skin_tone: randInt(SKIN_TONES.length),
      avatar_hair_style: randInt(6),
      avatar_hair_color: r() < 0.08 ? 5 : randInt(4),
      avatar_eye_style: randInt(4),
      avatar_outfit: randInt(6),
      avatar_outfit_color: pick(OUTFIT_COLORS),
      avatar_hat: r() < 0.25 ? (1 + randInt(3)) : 0,
      avatar_glasses: r() < 0.22 ? (1 + randInt(2)) : 0,
    };
  }

  global.AvatarRenderer = {
    SKIN_TONES,
    HAIR_COLORS,
    OUTFIT_COLORS,
    norm,
    mix,
    dark,
    light,
    avatarInner,
    avatarSVG,
    randomAvatarProfile
  };
})(window);
