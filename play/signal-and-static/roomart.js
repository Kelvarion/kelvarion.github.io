// Ruling 309: drawings for the Intercepts, Crew and Workshop rooms, all SVG by hand. No ids or gradients, so any number
// of copies can share a page.
(function () {
  const S = (d, stroke, w = 2.2, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const R = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
  const svg = (cls, box, body, more = '') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true" ${more}>${body}</svg>`;
  const line = (d, w = 2.4) => S(d, 'currentColor', w);
  const ring = (x, y, r, w = 2.4) => C(x, y, r, 'none', `stroke="currentColor" stroke-width="${w}"`);
  const dot = (x, y, r) => C(x, y, r, 'currentColor');
  const tint = (d, o = .2) => P(d, 'currentColor', `opacity="${o}"`);
  const teeth = (x, y, r, n) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return line(`M${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)} L${(x + Math.cos(a) * (r + 5)).toFixed(1)} ${(y + Math.sin(a) * (r + 5)).toFixed(1)}`, 4); }).join('');

  // the eight refits' mechanical parts, 64×64, in currentColor
  const PART = {
    treads: tint('M14 22 H50 C62 22 62 46 50 46 H14 C2 46 2 22 14 22Z') + line('M14 22 H50 C62 22 62 46 50 46 H14 C2 46 2 22 14 22Z', 3.4) + [15, 32, 49].map(x => ring(x, 34, 7) + dot(x, 34, 2)).join('') + [12, 22, 32, 42, 52].map(x => line(`M${x} 18 V22 M${x} 46 V50`, 3)).join(''),
    pumps: tint('M18 30 H42 V54 H18Z') + line('M18 30 H42 V54 H18Z M14 56 H46 M30 30 V16 M14 16 H46 M46 16 L56 24 V34') + ring(30, 42, 7) + dot(30, 42, 2) + line('M14 16 L10 30 M56 40 C53 45 53 48 56 49 C59 48 59 45 56 40Z', 2),
    sorting: tint('M8 14 H56 L40 34 V44 L24 52 V34Z') + line('M8 14 H56 L40 34 V44 L24 52 V34Z M14 20 H50') + [[22, 9], [34, 7], [45, 10]].map(([x, y]) => line(`M${x - 3} ${y} l3 -3 l3 3 l-3 3Z`, 1.8)).join('') + line('M10 58 H26 M38 58 H54', 3),
    scrubbers: tint('M12 12 H52 V52 H12Z', .12) + line('M12 12 H52 V52 H12Z M6 22 H12 M6 32 H12 M6 42 H12 M52 22 H58 M52 32 H58 M52 42 H58') + line('M20 22 H44 M20 30 H36 M20 38 H42', 2) + line('M46 26 L36 46 L30 44 L40 26Z', 2.2),
    jigs: ring(24, 38, 12) + ring(24, 38, 4, 2) + teeth(24, 38, 12, 8) + ring(47, 19, 7) + teeth(47, 19, 7, 6),
    rifling: tint('M6 26 H54 V40 H6Z') + line('M6 26 H54 V40 H6Z M54 22 H60 V44 H54Z') + [12, 22, 32, 42].map(x => line(`M${x} 40 L${x + 8} 26`, 2)).join('') + line('M14 40 L10 54 H20 L24 40 M6 20 H20', 2.4),
    lamina: [16, 28, 40].map((y, i) => tint(`M10 ${y + 8} L32 ${y - 2} L54 ${y + 8} L32 ${y + 18}Z`, .12 + i * .1) + line(`M10 ${y + 8} L32 ${y - 2} L54 ${y + 8} L32 ${y + 18}Z`, 2.2)).join(''),
    emitters: tint('M22 20 L42 20 L48 32 L42 44 H22 L16 32Z') + line('M22 20 H42 L48 32 L42 44 H22 L16 32Z M32 44 V56 M22 58 H42') + dot(32, 32, 5) + line('M10 14 C4 24 4 40 10 50 M54 14 C60 24 60 40 54 50', 2.4),
  };
  // one AI core portrait per Subroutine
  const AVATAR = {
    quartermaster: ['#fbbf24', P('M20 22 H44 V44 H20Z', 'currentColor', 'opacity=".25"') + line('M20 22 H44 V44 H20Z M20 30 H44 M32 22 V44') + dot(26, 37, 2.6) + dot(38, 37, 2.6)],
    forgemaster: ['#fb923c', P('M32 12 C44 26 48 34 42 44 C38 50 26 50 22 44 C16 34 24 30 26 22 C30 28 34 26 32 12Z', 'currentColor', 'opacity=".25"') + line('M32 12 C44 26 48 34 42 44 C38 50 26 50 22 44 C16 34 24 30 26 22 C30 28 34 26 32 12Z') + dot(27, 40, 2.4) + dot(37, 40, 2.4)],
    vanguard: ['#f87171', P('M32 12 L50 24 L44 46 L32 54 L20 46 L14 24Z', 'currentColor', 'opacity=".22"') + line('M32 12 L50 24 L44 46 L32 54 L20 46 L14 24Z M20 30 L32 37 L44 30') + line('M32 37 V46', 2)],
    lookout: ['#22d3ee', ring(32, 32, 17) + ring(32, 32, 7) + dot(32, 32, 3) + line('M32 8 V15 M32 49 V56 M8 32 H15 M49 32 H56 M42 22 L50 14', 2.2)],
    archivist: ['#c4b5fd', P('M18 16 H46 V48 H18Z', 'currentColor', 'opacity=".2"') + line('M18 16 H46 V48 H18Z M24 16 V48 M30 25 H40 M30 32 H40 M30 39 H36') + dot(21, 24, 1.6) + dot(21, 40, 1.6)],
    cantor: ['#f0abfc', line('M14 26 V38 M22 18 V46 M32 10 V54 M42 20 V44 M50 27 V37', 3.4) + ring(32, 32, 24, 1.2)],
  };
  // biome panoramas, 200×64
  const sky = c => R(0, 0, 200, 64, c);
  const glow = (x, y, r, c) => C(x, y, r, c, 'opacity=".18"') + C(x, y, r * .55, c, 'opacity=".3"');
  const BIOME = {
    cinder: sky('#1c0d0a') + glow(150, 22, 22, '#fb923c') + P('M0 46 L28 30 L52 44 L88 24 L120 46 L158 34 L200 48 V64 H0Z', '#3b1a12') + P('M0 56 L40 46 L90 58 L140 48 L200 58 V64 H0Z', '#160806') + S('M30 56 L34 40 L28 34 M34 45 L40 39 M112 58 L110 38 L116 30 M110 44 L103 38', '#0c0403', 3) + [[18, 20], [46, 12], [78, 34], [96, 14], [130, 40], [176, 16], [60, 50]].map(([x, y], i) => C(x, y, 1 + i % 2, '#fdba74')).join(''),
    drowned: sky('#07162a') + glow(52, 16, 14, '#7dd3fc') + P('M132 50 L138 12 L150 12 L156 50Z', '#1e3a5f') + S('M138 12 L150 30 M150 12 L138 30 M135 34 L154 46 M144 12 V3', '#3b6591', 2) + C(144, 4, 2, '#f87171') + P('M70 48 L74 30 L84 34 L86 48Z', '#173152') + R(0, 44, 200, 20, '#0c2d4a') + [49, 55, 60].map((y, i) => S(`M${8 + i * 14} ${y} h30 M${96 + i * 9} ${y + 2} h44`, '#38bdf8', 1.2, 'opacity=".55"')).join(''),
    orchard: sky('#06170f') + [30, 72, 118, 164].map((x, i) => glow(x, 26 + i % 2 * 6, 17, '#6ee7b7') + S(`M${x} 58 V${30 + i % 2 * 6} M${x} ${44} L${x - 9} 36 M${x} 40 L${x + 9} 32`, '#a7f3d0', 1.8) + [[-9, 34], [9, 30], [0, 26], [-5, 24], [6, 38]].map(([dx, y]) => P(`M${x + dx} ${y - 4} l3 4 l-3 4 l-3 -4Z`, '#d1fae5', 'opacity=".8"')).join('')).join('') + P('M0 56 C50 50 150 62 200 54 V64 H0Z', '#0b2a1d'),
    choir: sky('#140a26') + glow(100, 26, 26, '#c084fc') + P('M0 64 V8 L22 12 L30 34 L48 40 L52 64Z', '#2a1546') + P('M200 64 V6 L176 14 L170 36 L150 42 L146 64Z', '#2a1546') + S('M52 58 C60 16 140 16 148 58', '#7c4bb3', 5) + S('M70 58 C76 30 124 30 130 58', '#a472d8', 3) + [[82, 20], [100, 12], [118, 20]].map(([x, y]) => C(x, y, 2.2, '#f5d0fe') + S(`M${x} ${y + 4} v9`, '#f5d0fe', 1)).join(''),
    deep: sky('#0b0f16') + [14, 46, 138, 170].map(x => R(x, 10, 16, 54, '#1c2533') + R(x - 3, 8, 22, 4, '#2b3950') + [20, 30, 40, 50].map(y => R(x + 4, y, 8, 2, '#fbbf24', 'opacity=".55"')).join('')).join('') + C(100, 38, 23, '#18202d', 'stroke="#fbbf24" stroke-width="2.5"') + C(100, 38, 13, 'none', 'stroke="#8aa0bf" stroke-width="2"') + S('M100 25 V51 M87 38 H113 M91 29 L109 47 M109 29 L91 47', '#8aa0bf', 1.6) + C(100, 38, 4, '#fde68a'),
  };
  // the squad chassis the five gear sockets surround, 120×180
  const CHASSIS = svg('chassis', '0 0 120 180', [30, 60, 90, 120, 150].map(y => S(`M4 ${y} H116`, '#1e3353', 1)).join('') + [30, 60, 90].map(x => S(`M${x} 6 V174`, '#1e3353', 1)).join('')
    + S('M48 30 C48 8 72 8 72 30 V40 H48Z M52 27 H68 M40 46 H80 L86 92 H34Z M50 46 L60 62 L70 46 M40 50 L22 62 L18 100 H28 L32 72 L38 66 M80 50 L98 62 L102 100 H92 L88 72 L82 66 M42 92 L38 130 L34 168 H50 L56 130 L60 104 L64 130 L70 168 H86 L82 130 L78 92Z', '#7dd3fc', 2)
    + S('M92 100 L96 78 L112 40 M104 46 L116 52 M94 88 L84 84', '#fbbf24', 3) + C(60, 72, 5, 'none', 'stroke="#7dd3fc" stroke-width="2"') + C(60, 72, 2, '#7dd3fc'));

  const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
  window.RoomArt = {
    part: id => svg('part-ic', '0 0 64 64', PART[id] || PART.jigs),
    avatar(id) { const [col, art] = AVATAR[id] || AVATAR.archivist; return svg('av', '0 0 64 64', C(32, 32, 30, '#08121f', `stroke="currentColor" stroke-width="1.6" stroke-dasharray="14 5"`) + art, `style="color:${col}"`); },
    biome: id => svg('biome', '0 0 200 64', BIOME[id] || BIOME.deep, 'preserveAspectRatio="xMidYMid slice"'),
    chassis: () => CHASSIS,
    // one channel's signal: static at level 0, a clean locked carrier at full
    wave(id, level, max) {
      const k = Math.max(0, Math.min(1, level / max)), seed = hash(id);
      let d = '', r = seed;
      for (let x = 0; x <= 200; x += 4) {
        r = (r * 73 + 41) % 997;
        const noise = (r / 997 - .5) * 30 * (1 - k), sine = Math.sin(x / 200 * Math.PI * (4 + seed % 4)) * (5 + 9 * k);
        d += (x ? 'L' : 'M') + x + ' ' + (18 - sine * (.35 + .65 * k) - noise).toFixed(1);
      }
      return svg('wave', '0 0 200 36', S('M0 18 H200', 'currentColor', .6, 'opacity=".3" stroke-dasharray="3 4"') + S(d, 'currentColor', 1.8), 'preserveAspectRatio="none"');
    },
  };
})();
