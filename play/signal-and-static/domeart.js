// Ruling 307: the Reclamation Dome's six strains, drawn by hand as SVG. One plant per strain in four growth stages
// (sprout, young, budding, bloom) on a 120×120 sheet with the soil line at y=108; the bloom doubles as the list badge.
// Flat fills and opacity only: no gradient ids, so any number of copies can share a page.
(function () {
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const S = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
  const halo = (x, y, r, col) => C(x, y, r, col, 'opacity=".14"') + C(x, y, r * 0.62, col, 'opacity=".22"');

  const ART = {
    // copper-amber ember root with smoky, veined fronds
    ashroot: {
      sproutK: 0.95,
      color: '#f59e42', lit: '#ffd9a0',
      // Ruling 324-B: a split ember nub under two jagged, ash-dusted seed leaves
      sprout() {
        const coty = (d, vein) => P(d, '#6b514a', 'stroke="#b89a8c" stroke-width="1.2" stroke-linejoin="round"') + S(vein, '#ffb257', 1.6);
        return halo(60, 100, 26, '#ff8a2a') + S('M60 108 C52 109 46 112 40 115 M60 108 C68 109 74 111 82 115', '#b4561f', 3.2)
          + S('M58 98 C56 88 52 84 50 82 M62 98 C64 88 68 84 70 82', '#8d5a3c', 3.4)
          + coty('M51 84 L40 86 L42 80 L31 78 L36 73 L27 66 L39 67 L40 61 L46 69 L52 70Z', 'M51 82 L33 69')
          + coty('M69 84 L80 86 L78 80 L89 78 L84 73 L93 66 L81 67 L80 61 L74 69 L68 70Z', 'M69 82 L87 69')
          + P('M44 108 C42 96 50 93 55 97 L60 92 L65 97 C70 93 78 96 76 108 C70 113 50 113 44 108Z', '#8a4520', 'stroke="#c2641f" stroke-width="1.6"')
          + S('M60 93 L56 101 L62 105 L58 111', '#ffd08a', 3) + S('M56 101 L49 103 M62 105 L70 102', '#ff9f43', 1.8) + E(60, 103, 4, 5, '#ffe0a8', 'opacity=".85"')
          + C(36, 92, 1.8, '#ffc070') + C(85, 56, 1.5, '#ffe0a8') + C(62, 74, 1.4, '#ffc070') + C(79, 96, 1.3, '#ffc070');
      },
      grow(n) {
        const frond = (d, vein, f) => P(d, f) + S(vein, '#ffb257', 1.3, 'opacity=".9"');
        const root = S('M60 108 C52 110 44 112 36 116 M60 108 C68 110 76 111 86 116 M60 108 V118', '#b4561f', 3.2);
        const bulb = (r) => halo(60, 104, r * 2.1, '#ff8a2a') + P(`M60 ${104 - r * 1.3} C${60 + r * 1.5} ${104 - r} ${60 + r} ${104 + r * .8} 60 ${104 + r * .8} C${60 - r} ${104 + r * .8} ${60 - r * 1.5} ${104 - r} 60 ${104 - r * 1.3}Z`, '#c2641f') + S(`M60 ${104 - r} V${104 + r * .4} M${60 - r * .5} ${104 - r * .4} L60 ${104}`, '#ffd08a', 1.6);
        if (n === 2) return root + bulb(8) + S('M60 96 C58 84 52 80 46 76 M60 96 C62 82 68 78 74 74', '#8d5a3c', 3) + frond('M46 76 C34 76 30 68 28 62 C40 60 48 66 46 76Z', 'M46 76 L32 65', '#5d4a48') + frond('M74 74 C86 74 90 64 93 58 C80 57 72 63 74 74Z', 'M74 74 L89 61', '#6d544e');
        const leaves = frond('M55 92 C34 94 18 84 12 68 C34 66 52 76 55 92Z', 'M55 92 C40 84 26 76 16 70 M38 83 L32 72 M27 76 L18 78', '#4f4144')
          + frond('M65 92 C86 94 102 84 108 68 C86 66 68 76 65 92Z', 'M65 92 C80 84 94 76 104 70 M82 83 L88 72 M93 76 L102 78', '#5a4647')
          + frond('M58 88 C40 72 36 52 40 32 C56 46 64 68 58 88Z', 'M58 88 C52 70 46 52 42 38 M50 66 L40 56', '#6b514a')
          + frond('M62 88 C80 72 86 56 84 36 C68 48 58 68 62 88Z', 'M62 88 C70 70 78 54 82 42 M73 64 L84 56', '#715548');
        const bud = (x, y, r) => halo(x, y, r * 2.4, '#ff8a2a') + E(x, y, r, r * 1.45, '#e8772a') + E(x, y - r * .3, r * .45, r * .7, '#ffe0a8');
        const stalk = S('M60 96 C58 70 62 48 60 30', '#9a5c35', 3.4);
        if (n === 3) return root + bulb(11) + leaves + stalk + bud(60, 27, 7);
        return root + bulb(13) + leaves + stalk + S('M60 56 C50 48 44 40 40 24 M60 50 C70 42 78 36 84 22', '#9a5c35', 2.6)
          + bud(40, 22, 7) + bud(84, 20, 7) + bud(60, 24, 11) + C(30, 40, 2, '#ffc070') + C(92, 46, 1.6, '#ffc070') + C(52, 8, 2.2, '#ffe0a8') + C(72, 36, 1.4, '#ffc070');
      },
    },
    // electric cyan spiral tendrils and charged buds
    voltvine: {
      sproutK: 0.8,
      color: '#22d3ee', lit: '#e0fbff',
      // Ruling 324-B: one tight coil of live tendril just clear of the soil, throwing sparks
      sprout() {
        const d = 'M54 110 C50 94 48 74 66 68 C82 64 90 82 78 90 C68 96 58 88 63 81 C66 77 73 79 71 83';
        return halo(68, 80, 28, '#22d3ee') + S(d, '#0e7490', 8.4) + S(d, '#22d3ee', 5.4) + S(d, '#e0fbff', 1.7, 'opacity=".85"')
          + S('M46 108 Q52 102 60 108', '#0e7490', 3) + C(71, 83, 4, '#e0fbff')
          + [['M48 76 L40 70 L45 68 L36 60'], ['M84 68 L90 58 L93 63 L100 54'], ['M88 92 L96 94 L94 99 L104 101']].map(([a]) => S(a, '#e0fbff', 1.8, 'class="arc"')).join('');
      },
      grow(n) {
        const vine = (d, w) => S(d, '#0e7490', w + 2.6) + S(d, '#22d3ee', w) + S(d, '#e0fbff', w * .3, 'opacity=".85"');
        const leaf = (x, y, a) => P(`M${x} ${y} q9 -9 19 -3 q-7 10 -19 3z`, '#0f8aa3', `transform="rotate(${a} ${x} ${y})"`);
        const bud = (x, y, r) => halo(x, y, r * 2.6, '#22d3ee') + P(`M${x} ${y - r * 1.5} L${x + r} ${y} L${x} ${y + r * 1.2} L${x - r} ${y}Z`, '#67e8f9') + C(x, y, r * .4, '#fff');
        const arc = d => S(d, '#e0fbff', 1.4, 'class="arc"');
        if (n === 2) return vine('M60 108 C58 92 46 90 46 80 C46 72 58 72 56 80', 3.4) + vine('M60 108 C64 88 78 88 76 74 C75 66 66 68 68 74', 3) + leaf(52, 94, 190) + leaf(68, 90, -20) + bud(56, 79, 3.5) + bud(68, 73, 3.5);
        const base = vine('M58 108 C50 86 28 90 30 68 C32 52 52 54 48 66 C45 73 38 70 40 64', 3.8) + vine('M62 108 C72 84 96 84 92 62 C89 46 70 50 74 62 C77 69 85 65 82 59', 3.8) + vine('M60 108 C66 82 46 70 56 46 C62 32 78 36 72 48', 4) + leaf(46, 92, 200) + leaf(74, 90, -15) + leaf(33, 62, 215) + leaf(92, 70, 20) + leaf(56, 58, -40);
        if (n === 3) return base + bud(40, 64, 5) + bud(82, 59, 5) + bud(72, 48, 6);
        return base + vine('M56 46 C50 26 62 14 72 20 C80 26 72 34 68 28', 2.8) + bud(40, 63, 8) + bud(83, 58, 8) + bud(72, 47, 7) + bud(69, 24, 10)
          + arc('M45 58 L52 46 L48 44 L58 36') + arc('M77 52 L70 40 L76 38 L70 30') + arc('M24 56 L32 50 L28 46 L36 40') + arc('M100 48 L92 44 L97 38 L90 32');
      },
    },
    // a bioluminescent teal-violet mushroom cluster with rising spore motes
    glowcap: {
      sproutK: 0.72,
      color: '#2dd4bf', lit: '#d9fffa',
      // Ruling 324-B: three baby mushroom pins, round caps on short stems (no leaves)
      sprout() {
        const pin = (x, h, r, col, gill) => halo(x, 110 - h, r * 2, col)
          + S(`M${x} 110 Q${x - 2} ${110 - h / 2} ${x} ${110 - h}`, '#b9d6e2', r * .72)
          + E(x, 110 - h + 1, r * .9, r * .28, gill)
          + P(`M${x - r} ${110 - h} C${x - r} ${110 - h - r * 1.6} ${x + r} ${110 - h - r * 1.6} ${x + r} ${110 - h}Z`, col, 'stroke="#d9fffa" stroke-width="1"')
          + C(x - r * .35, 110 - h - r * .65, r * .18, '#eafffb');
        return pin(42, 16, 10, '#8b5cf6', '#99f6e4') + pin(78, 21, 11, '#8b5cf6', '#99f6e4') + pin(60, 31, 15, '#2dd4bf', '#c4b5fd')
          + [[36, 68, 1.5], [83, 62, 1.8], [66, 50, 1.3]].map(([x, y, r]) => C(x, y, r, '#b8fff2', 'class="mote"')).join('');
      },
      grow(n) {
        const cap = (x, base, h, w, col, gill) => halo(x, base - h, w * 1.25, col)
          + S(`M${x} ${base} C${x - 4} ${base - h * .4} ${x + 4} ${base - h * .7} ${x} ${base - h}`, '#8fb7c9', Math.max(3.5, w * .24))
          + E(x, base - h + 1, w * .82, w * .2, gill)
          + P(`M${x - w} ${base - h} C${x - w * .9} ${base - h - w * 1.05} ${x + w * .9} ${base - h - w * 1.05} ${x + w} ${base - h} C${x + w * .4} ${base - h - w * .22} ${x - w * .4} ${base - h - w * .22} ${x - w} ${base - h}Z`, col)
          + C(x - w * .38, base - h - w * .48, w * .13, '#e6fffb') + C(x + w * .26, base - h - w * .62, w * .1, '#e6fffb') + C(x + w * .55, base - h - w * .3, w * .08, '#e6fffb');
        const motes = a => a.map(([x, y, r]) => C(x, y, r, '#b8fff2', 'class="mote"')).join('');
        if (n === 2) return cap(50, 108, 22, 13, '#2dd4bf', '#c4b5fd') + cap(72, 108, 14, 10, '#8b5cf6', '#99f6e4') + cap(61, 108, 8, 6, '#2dd4bf', '#c4b5fd');
        if (n === 3) return cap(52, 108, 44, 21, '#2dd4bf', '#c4b5fd') + cap(80, 108, 30, 16, '#8b5cf6', '#99f6e4') + cap(32, 108, 20, 12, '#8b5cf6', '#99f6e4') + cap(66, 108, 14, 9, '#2dd4bf', '#c4b5fd') + motes([[36, 62, 1.6], [76, 56, 1.8]]);
        return cap(54, 108, 62, 30, '#2dd4bf', '#c4b5fd') + cap(89, 108, 40, 20, '#8b5cf6', '#99f6e4') + cap(24, 108, 30, 17, '#8b5cf6', '#99f6e4') + cap(70, 108, 22, 13, '#2dd4bf', '#c4b5fd') + cap(40, 108, 14, 9, '#a78bfa', '#99f6e4') + motes([[18, 46, 2.2], [32, 22, 1.6], [86, 34, 2.4], [102, 56, 1.6], [72, 8, 2], [56, 4, 1.4]]);
      },
    },
    // a terracotta-gold desert lotus of layered crystal petals
    siltbloom: {
      sproutK: 1,
      color: '#e8a33d', lit: '#fff0c2',
      // Ruling 324-B: a squat golden rosette bud pushing up through a ring of warm silt
      sprout() {
        const leaf = (a, len, w, col) => `<g transform="translate(60 104) rotate(${a})">` + P(`M0 2 C${-w * 1.5} ${-len * .3} ${-w * .7} ${-len * .85} 0 ${-len} C${w * .7} ${-len * .85} ${w * 1.5} ${-len * .3} 0 2Z`, col, 'stroke="#ffe2a0" stroke-width="1.1"') + '</g>';
        return halo(60, 92, 30, '#ffc14d') + E(60, 108, 36, 8, '#7a4a2b')
          + leaf(-78, 30, 9, '#a84e33') + leaf(78, 30, 9, '#a84e33') + leaf(-46, 32, 10, '#c96f38') + leaf(46, 32, 10, '#c96f38')
          + leaf(-18, 34, 9, '#eaa53f') + leaf(18, 34, 9, '#eaa53f') + leaf(0, 30, 7.5, '#ffd25e')
          + P('M24 108 Q34 101 44 108 Q52 103 60 109 Q69 103 77 108 Q86 101 96 108 Q80 116 60 116 Q40 116 24 108Z', '#a86a3a')
          + C(30, 100, 1.8, '#ffe9a8') + C(92, 92, 1.5, '#ffe9a8');
      },
      grow(n) {
        const petal = (x, y, a, len, w, col, edge) => `<g transform="translate(${x} ${y}) rotate(${a})">` + P(`M0 0 L${-w} ${-len * .45} L0 ${-len} L${w} ${-len * .45}Z`, col, `stroke="${edge}" stroke-width="1" stroke-linejoin="round"`) + P(`M0 0 L0 ${-len} L${w} ${-len * .45}Z`, '#000', 'opacity=".16"') + '</g>';
        const pad = (x, y, rx) => E(x, y, rx, rx * .28, '#7a4a2b') + E(x, y - 2, rx * .82, rx * .2, '#a86a3a');
        const fan = (y, angles, len, w, col, edge) => angles.map(a => petal(60, y, a, len, w, col, edge)).join('');
        if (n === 2) return pad(44, 106, 16) + pad(78, 107, 13) + S('M60 108 V92', '#8a5a34', 3) + fan(94, [-52, 52], 24, 7, '#b85c38', '#f2b36b') + fan(94, [-20, 20, 0], 28, 7, '#d98a3d', '#ffd995');
        const stem = pad(34, 106, 22) + pad(88, 107, 19) + pad(60, 110, 24) + S('M60 108 V80', '#8a5a34', 4.5);
        if (n === 3) return stem + fan(84, [-56, 56], 34, 10, '#a84e33', '#e89a62') + fan(84, [-32, 32], 40, 10, '#c96f38', '#ffc37f') + fan(84, [-10, 10], 42, 9, '#eaa53f', '#ffe2a0');
        return stem + halo(60, 52, 46, '#ffc14d') + fan(84, [-88, 88], 46, 12, '#9c4530', '#e0895a') + fan(84, [-64, 64], 52, 12, '#b85c36', '#f2ad6d') + fan(84, [-40, 40], 58, 12, '#d67d38', '#ffcd85') + fan(84, [-17, 17], 62, 11, '#eaa53f', '#ffe6a8') + petal(60, 84, 0, 66, 10, '#ffd25e', '#fff3c4') + fan(86, [-48, 48, -16, 16], 30, 8, '#f6c04f', '#fff0bd') + C(60, 74, 7, '#fff4cc') + C(60, 74, 3.4, '#ff9f43') + C(32, 18, 1.8, '#ffe9a8') + C(94, 28, 2.2, '#ffe9a8');
      },
    },
    // steel-emerald crystalline lichen and forged fern blades
    ironmoss: {
      sproutK: 0.95,
      color: '#34d399', lit: '#dffff0',
      // Ruling 324-B: a low cushion of faceted silver moss gripping a dark pebble; wide, never a stem
      sprout() {
        const facet = (x, y, s, col) => P(`M${x} ${y - s} L${x + s * .9} ${y - s * .35} L${x + s * .75} ${y + s * .5} L${x - s * .75} ${y + s * .5} L${x - s * .9} ${y - s * .35}Z`, col, 'stroke="#e2f7ef" stroke-width=".9" stroke-linejoin="round"')
          + P(`M${x} ${y - s} L${x} ${y + s * .5} L${x + s * .75} ${y + s * .5} L${x + s * .9} ${y - s * .35}Z`, '#000', 'opacity=".2"');
        return halo(60, 100, 34, '#34d399') + P('M26 110 C28 98 44 94 62 95 C82 95 96 101 95 111 C84 117 40 117 26 110Z', '#27343d', 'stroke="#4a5d68" stroke-width="1.4"')
          + facet(33, 101, 9, '#5b8f8a') + facet(87, 102, 9, '#7aa7a6') + facet(46, 94, 11, '#9fc3c4') + facet(73, 94, 11.5, '#6f9f98') + facet(60, 91, 12, '#b8d4d6')
          + facet(39, 106, 7, '#2f9d74') + facet(54, 102, 9, '#3f8f78') + facet(68, 103, 8.5, '#8fb5b8') + facet(80, 108, 6.5, '#2f9d74')
          + C(57, 85, 1.7, '#ffffff') + C(72, 89, 1.5, '#ffffff') + C(44, 89, 1.3, '#ffffff');
      },
      grow(n) {
        const tuft = (x, y, r) => [[-1, 0, .7], [0, -.4, 1], [1, 0, .75], [-.4, .15, .65], [.5, .2, .6]].map(([dx, dy, k], i) => { const cx = x + dx * r, cy = y + dy * r, s = r * k; return P(`M${cx} ${cy - s} L${cx + s * .87} ${cy - s * .5} L${cx + s * .87} ${cy + s * .4} L${cx - s * .87} ${cy + s * .4} L${cx - s * .87} ${cy - s * .5}Z`, i % 2 ? '#3f6d68' : '#2f8a6a', 'stroke="#9fd9c4" stroke-width=".8"') + C(cx - s * .25, cy - s * .35, s * .16, '#dffff0'); }).join('');
        const blade = (x, a, len) => { let d = ''; const k = len / 70; for (let i = 1; i <= 5; i++) { const y = -len * i / 6.4, w = (17 - i * 2.4) * k; d += P(`M0 ${y + 4 * k} L${-w} ${y - 6 * k} L${-w * .35} ${y - 3 * k} L0 ${y - 5 * k}Z`, '#5b8f8a', 'stroke="#c8efe4" stroke-width=".7"') + P(`M0 ${y + 4 * k} L${w} ${y - 6 * k} L${w * .35} ${y - 3 * k} L0 ${y - 5 * k}Z`, '#2f9d74', 'stroke="#a7f3d0" stroke-width=".7"'); } return `<g transform="translate(${x} 106) rotate(${a})">` + S(`M0 0 V${-len}`, '#8aa6b5', 3 * k + 1) + d + P(`M-3 ${-len + 2} L0 ${-len - 9 * k} L3 ${-len + 2}Z`, '#d1fae5') + '</g>'; };
        if (n === 2) return blade(52, -24, 34) + blade(68, 22, 30) + tuft(42, 106, 9) + tuft(76, 107, 8) + tuft(60, 108, 8);
        if (n === 3) return blade(46, -34, 54) + blade(74, 32, 52) + blade(60, -3, 66) + tuft(32, 105, 12) + tuft(86, 106, 11) + tuft(60, 108, 12);
        return halo(60, 60, 48, '#34d399') + blade(36, -52, 56) + blade(84, 52, 56) + blade(46, -28, 74) + blade(74, 26, 72) + blade(60, -2, 90) + tuft(24, 104, 13) + tuft(96, 105, 12) + tuft(46, 108, 13) + tuft(74, 108, 13) + C(20, 44, 1.8, '#dffff0') + C(100, 36, 2, '#dffff0') + C(78, 12, 1.5, '#dffff0');
      },
    },
    // translucent magenta-cyan bell lilies under resonant halo rings
    choirlily: {
      sproutK: 0.72,
      color: '#e879f9', lit: '#fbe7ff',
      // Ruling 324-B: a tall folded violet-silver bud between two curled, pointed sepals
      sprout() {
        const sepal = (d, mid) => P(d, '#2b7f8c', 'stroke="#8ff0ff" stroke-width="1.1" stroke-linejoin="round"') + S(mid, '#a5f3fc', 1);
        return halo(60, 80, 28, '#e879f9') + S('M60 110 V94', '#4bb6b0', 4)
          + sepal('M58 108 C38 108 30 92 34 74 C36 66 44 66 44 72 C39 74 41 92 58 100Z', 'M55 104 C40 100 35 88 38 74')
          + sepal('M62 108 C82 108 90 92 86 74 C84 66 76 66 76 72 C81 74 79 92 62 100Z', 'M65 104 C80 100 85 88 82 74')
          + P('M60 52 C74 66 76 88 60 100 C44 88 46 66 60 52Z', '#c026d3', 'stroke="#f5d0fe" stroke-width="1.4"')
          + P('M60 52 C68 68 68 88 60 100 C52 88 52 68 60 52Z', '#e879f9', 'opacity=".75"')
          + S('M60 54 V98 M52 66 C50 78 53 90 59 96', '#f5e9ff', 1.3) + C(60, 46, 2.6, '#cffafe') + C(46, 52, 1.3, '#fbe7ff') + C(75, 58, 1.5, '#cffafe');
      },
      grow(n) {
        const leaf = (d, mid) => P(d, '#2b7f8c', 'opacity=".92"') + S(mid, '#8ff0ff', 1.1);
        const leaves = k => leaf(`M58 108 C${58 - 26 * k} ${108 - 6 * k} ${58 - 38 * k} ${108 - 28 * k} ${58 - 40 * k} ${108 - 46 * k} C${58 - 14 * k} ${108 - 34 * k} ${58 - 2 * k} ${108 - 18 * k} 58 108Z`, `M58 108 Q${58 - 24 * k} ${108 - 20 * k} ${58 - 38 * k} ${108 - 43 * k}`) + leaf(`M62 108 C${62 + 26 * k} ${108 - 6 * k} ${62 + 38 * k} ${108 - 28 * k} ${62 + 40 * k} ${108 - 46 * k} C${62 + 14 * k} ${108 - 34 * k} ${62 + 2 * k} ${108 - 18 * k} 62 108Z`, `M62 108 Q${62 + 24 * k} ${108 - 20 * k} ${62 + 38 * k} ${108 - 43 * k}`);
        const bell = (x, y, s) => halo(x, y + 8 * s, 17 * s, '#e879f9')
          + P(`M${x} ${y} C${x - 13 * s} ${y} ${x - 9 * s} ${y + 14 * s} ${x - 17 * s} ${y + 22 * s} Q${x - 8 * s} ${y + 17 * s} ${x - 5 * s} ${y + 24 * s} Q${x} ${y + 18 * s} ${x + 5 * s} ${y + 24 * s} Q${x + 8 * s} ${y + 17 * s} ${x + 17 * s} ${y + 22 * s} C${x + 9 * s} ${y + 14 * s} ${x + 13 * s} ${y} ${x} ${y}Z`, '#d946ef', 'opacity=".72" stroke="#f5d0fe" stroke-width="1.1"')
          + S(`M${x - 4 * s} ${y + 3 * s} Q${x - 6 * s} ${y + 14 * s} ${x - 10 * s} ${y + 19 * s} M${x + 4 * s} ${y + 3 * s} Q${x + 6 * s} ${y + 14 * s} ${x + 10 * s} ${y + 19 * s}`, '#a5f3fc', 1, 'opacity=".8"')
          + S(`M${x} ${y + 8 * s} V${y + 25 * s}`, '#cffafe', 1) + C(x, y + 27 * s, 2.4 * s, '#cffafe');
        const ring = (x, y, rx) => E(x, y, rx, rx * .3, 'none', 'stroke="#a5f3fc" stroke-width="1.3" opacity=".8" class="ring"');
        const stem = d => S(d, '#4bb6b0', 3);
        if (n === 2) return leaves(.62) + stem('M60 108 C60 84 56 68 68 66') + P('M68 66 C76 68 78 80 72 86 C64 82 62 72 68 66Z', '#c026d3', 'stroke="#f5d0fe" stroke-width="1"');
        if (n === 3) return leaves(.9) + stem('M60 108 C60 78 46 44 36 50') + stem('M60 108 C62 72 72 40 84 46') + bell(36, 50, .72) + bell(84, 46, .72);
        return leaves(1) + stem('M60 108 C58 76 34 40 27 44') + stem('M60 108 C64 74 86 36 95 42') + stem('M60 108 C58 70 56 28 66 22') + ring(66, 14, 26) + ring(66, 7, 14) + bell(27, 44, .92) + bell(95, 42, .92) + bell(66, 22, 1.3) + C(12, 30, 1.6, '#fbe7ff') + C(108, 22, 2, '#cffafe');
      },
    },
  };

  const art = key => ART[key] || ART.ashroot;
  // each stage stands taller than the last: the sprouts are sized per strain, and the young plant is drawn up to sit between them and the bud
  const atSoil = (svg, k) => `<g transform="translate(60 108) scale(${k}) translate(-60 -108)">${svg}</g>`;
  const stageSvg = (a, n) => n === 1 ? atSoil(a.sprout(), a.sproutK) : n === 2 ? atSoil(a.grow(2), 1.3) : a.grow(n);
  window.DomeArt = {
    color: key => art(key).color,
    // harvest fraction -> growth stage 1..4
    stageOf: f => f >= 0.85 ? 4 : f >= 0.55 ? 3 : f >= 0.25 ? 2 : 1,
    // all four stages in one sheet; the planter's data-stage says which one shows
    plant(key) { const a = art(key); return `<svg class="gb-plant" viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${[1, 2, 3, 4].map(n => `<g class="st st${n}">${stageSvg(a, n)}</g>`).join('')}</svg>`; },
    badge(key) { return `<svg class="sbadge-art" viewBox="0 0 120 120" aria-hidden="true">${art(key).grow(4)}</svg>`; },
  };
})();
