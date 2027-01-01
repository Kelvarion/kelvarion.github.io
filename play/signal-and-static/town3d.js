// ---------------------------------------------------------------- the people SIGNAL protects (1.1.2, items 8 and 8b)
// Three small hamlets stand on the hills north and west of Forward Command, where its citizens live. One stands from the start,
// a second at 4 Signal Nodes, a third at 10, and the older ones grow as well. They are scenery: nothing here can be picked,
// has a name tag or a health bar, or wears a team colour. Plaster, timber, clay tiles and warm windows only.
// plan(stage) is pure numbers (tests/town_test.cjs reads it); make() draws it. world3d.js decides when an attack is on.
// Draw calls: everything solid 1, windows and lamps 1, their light on the ground at night 1, the walkers 1, the ward domes 1 (an attack only).
(function () {
'use strict';
const NODES = [0, 4, 10];   // Signal Nodes for the first, second and third stage
const stageOf = n => (n >= NODES[2] ? 3 : n >= NODES[1] ? 2 : 1);
const VIEW = { x: 0.565, z: -0.825 };   // the way the home camera looks (world3d.js GROVE_VIEW)

// ---- what stands where. u runs to the right along the hill and v up the hill, both seen from the base; yaw is the way the
// front looks in the world (0 = south). Nothing repeats and nothing lines up: the Founder sees an even row at once.
// kind: cot (cottage), arc (workshop with a curved solar roof), ter (stacked homes with roof gardens, st storeys)
const P = { cream: 0xe6d6b4, sand: 0xd2b184, chalk: 0xeee2c8, ochre: 0xcf9f5c, blush: 0xd9ae8c, clay: 0xa9654a, terra: 0x9d5439, rust: 0x8e4b35, slate: 0x70604f, straw: 0xab8552, timber: 0x6d4a2e, dark: 0x4a3323, stone: 0x9a8f7c, soil: 0x5b4230, leaf: 0x6f8a45, sage: 0x8a9a6a, sun: 0x3d3128, cloth: 0xe9d6a6, door: 0x7d4b2a };
const SITES = [
  { id: 'hollow', from: 1, at: 247, R: 44.0,
    homes: [
      { u: -4.6, v: 1.3, yaw: -0.05, w: 3.3, d: 2.6, kind: 'cot', wall: P.cream, roof: P.terra, door: 0.55, stack: -1, attic: 1 },
      { u: -0.8, v: 4.7, yaw: 0.31, w: 2.9, d: 2.4, kind: 'cot', wall: P.sand, roof: P.slate, door: -0.4, stack: 1 },
      { u: 4.7, v: 4.6, yaw: -0.33, w: 3.5, d: 2.7, kind: 'cot', wall: P.chalk, roof: P.clay, door: -0.5, stack: 1, annex: 1, attic: 1 },
      { u: 4.7, v: -0.9, yaw: -0.84, w: 2.5, d: 2.2, kind: 'arc', wall: P.ochre, door: 0.1 },
      { u: 0.5, v: 9.6, yaw: 0.17, w: 5.2, d: 2.9, kind: 'ter', st: 3, wall: P.cream, roof: P.terra, from: 2 },
      { u: -5.9, v: 5.9, yaw: 0.63, w: 2.7, d: 2.3, kind: 'cot', wall: P.blush, roof: P.straw, door: 0.3, stack: -1, from: 2 },
    ],
    court: { u: 0.3, v: -0.7, r: 1.6 }, well: { u: 0.2, v: 1.4 }, pylon: { u: -1.3, v: -3.7 },
    gardens: [{ u: -5.4, v: -2.6, yaw: 0.2, w: 2.3, d: 1.3 }], wash: { u: -7.5, v: 0.6, yaw: 1.5, len: 1.9 }, bench: { u: -1.9, v: 0.9, yaw: 0.9 },
    canopy: { u: 1.5, v: -3.1, yaw: 0.2, w: 2.2, d: 1.5, hex: P.cloth, hex2: 0xc98a4a, from: 2 },
    lamps: [{ u: -2.6, v: -1.9, from: 2 }, { u: -2.4, v: 2.9, from: 2 }, { u: 2.7, v: 0.6, from: 2 }, { u: 1.9, v: 6.6, from: 2 }],
    trees: [{ u: -3.8, v: 9.4, h: 2.9 }, { u: 9.0, v: 6.3, h: 3.4 }, { u: 8.5, v: -0.9, h: 4.6, pine: 1 }, { u: -9.3, v: 4.3, h: 5.0, pine: 1 }, { u: 5.7, v: 10.8, h: 5.6, pine: 1 }, { u: -6.7, v: 10.5, h: 4.9, pine: 1 }],
    road: [-6.6, -23.6] },
  { id: 'rise', from: 2, at: 282, R: 44.3,
    homes: [
      { u: -4.1, v: 0.7, yaw: -0.46, w: 3.1, d: 2.5, kind: 'cot', wall: P.chalk, roof: P.rust, door: 0.5, stack: -1, attic: 1 },
      { u: 4.7, v: 0.6, yaw: -0.91, w: 2.9, d: 2.4, kind: 'cot', wall: P.sand, roof: P.clay, door: 0.3, stack: 1 },
      { u: -1.5, v: 5.6, yaw: -0.16, w: 4.9, d: 2.7, kind: 'ter', st: 2, wall: P.blush, roof: P.straw },
      { u: 4.3, v: 5.5, yaw: -0.58, w: 2.6, d: 2.3, kind: 'arc', wall: P.cream, door: -0.2 },
      { u: 2.0, v: 10.4, yaw: 0.0, w: 4.4, d: 2.9, kind: 'ter', st: 3, wall: P.sand, roof: P.terra, from: 3 },
      { u: -5.7, v: 9.9, yaw: -0.52, w: 2.8, d: 2.3, kind: 'cot', wall: P.cream, roof: P.slate, door: 0, stack: 1, from: 3 },
    ],
    court: { u: 0.3, v: -0.9, r: 1.5 }, well: { u: 0.8, v: 1.5 }, pylon: { u: -0.9, v: -3.9 },
    gardens: [{ u: 4.9, v: -2.9, yaw: -0.4, w: 2.0, d: 1.2 }], wash: { u: -6.5, v: 3.2, yaw: 1.1, len: 1.8 }, bench: { u: -1.5, v: 1.3, yaw: 0.1 },
    canopy: { u: 1.5, v: -3.2, yaw: 0.0, w: 2.0, d: 1.4, hex: 0xd9a25c, hex2: P.cloth },
    lamps: [{ u: -2.3, v: -2.2 }, { u: 2.5, v: 2.6 }, { u: -2.3, v: 8.9, from: 3 }],
    trees: [{ u: -7.6, v: -0.6, h: 3.0 }, { u: 7.9, v: 3.4, h: 3.2 }, { u: -8.4, v: 6.0, h: 5.1, pine: 1 }, { u: 7.4, v: 8.9, h: 4.9, pine: 1 }, { u: -2.5, v: 13.0, h: 5.4, pine: 1 }],
    road: [3.4, -23.8] },
  { id: 'terrace', from: 3, at: 222, R: 44.6,
    homes: [
      { u: -5.0, v: 1.3, yaw: 0.52, w: 3.2, d: 2.6, kind: 'cot', wall: P.sand, roof: P.clay, door: 0.5, stack: -1, attic: 1 },
      { u: 5.0, v: 1.5, yaw: 0.24, w: 3.4, d: 2.6, kind: 'cot', wall: P.cream, roof: P.slate, door: 0.6, stack: -1 },
      { u: -0.3, v: 6.3, yaw: 0.60, w: 5.6, d: 3.0, kind: 'ter', st: 3, wall: P.chalk, roof: P.rust },
      { u: 6.3, v: 6.9, yaw: 0.33, w: 2.8, d: 2.4, kind: 'cot', wall: P.ochre, roof: P.terra, door: 0, stack: 1, attic: 1 },
      { u: -6.6, v: 6.4, yaw: 1.02, w: 2.6, d: 2.3, kind: 'arc', wall: P.blush, door: 0.2 },
      { u: -2.9, v: 11.9, yaw: 0.97, w: 4.2, d: 2.6, kind: 'ter', st: 2, wall: P.sand, roof: P.straw },
    ],
    court: { u: 0.1, v: -0.7, r: 1.7 }, well: { u: -0.9, v: 1.7 }, pylon: { u: 0.9, v: -4.0 },
    gardens: [{ u: -4.5, v: -2.75, yaw: 0.6, w: 2.1, d: 1.3 }], wash: { u: -8.0, v: 2.4, yaw: 2.1, len: 1.8 }, bench: { u: 1.8, v: 1.8, yaw: 0.4 }, wood: { u: 7.5, v: 2.9, yaw: 1.8 },
    canopy: { u: 2.6, v: -2.5, yaw: 0.7, w: 2.2, d: 1.5, hex: P.cloth, hex2: 0xa8b07a },
    lamps: [{ u: -1.3, v: -2.9 }, { u: -2.9, v: 3.0 }, { u: 3.0, v: 3.7 }, { u: -5.3, v: 8.8 }],
    trees: [{ u: 8.6, v: -0.9, h: 3.1 }, { u: -9.8, v: 9.4, h: 4.9, pine: 1 }, { u: 3.3, v: 11.4, h: 5.5, pine: 1 }, { u: 9.5, v: 9.3, h: 5.0, pine: 1 }],
    road: [-21.4, -9.6] },
];
const WALKERS = [0, 8, 10, 12];
const SHELF = { v: 4.2, ru: 10.2, rv: 10.0, edge: 1.42, tilt: 0.17 };   // the eased ground under a hamlet: half width, half depth, how far it eases out, its slope
const WARD = { v: 5.2, r: 10.0, h: 7.2 };                              // the ward dome: round, from the pylon to behind the last house
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ---- the plan: every building and thing in world places, the rounds that keep others off, and the ways people walk
function plan(stage) {
  const out = { stage, hamlets: [], rounds: [], fold: [] };
  for (const S of SITES) {
    if (S.from > stage) continue;
    const a = S.at * Math.PI / 180, ox = Math.cos(a), oz = Math.sin(a), tx = -oz, tz = ox, cx = ox * S.R, cz = oz * S.R;
    const W = q => ({ ...q, x: cx + tx * q.u + ox * q.v, z: cz + tz * q.u + oz * q.v });
    const on = l => (l || []).filter(q => (q.from || 1) <= stage).map(W), one = q => (q && (q.from || 1) <= stage ? W(q) : null);
    const H = { id: S.id, x: cx, z: cz, ox, oz, tx, tz, homes: on(S.homes), court: W(S.court), well: one(S.well), pylon: W(S.pylon), gardens: on(S.gardens), wash: one(S.wash), wood: one(S.wood), bench: one(S.bench), canopy: one(S.canopy), lamps: on(S.lamps), trees: on(S.trees), road: S.road };
    H.ward = W({ u: 0, v: WARD.v }); H.ward.r = WARD.r; H.ward.h = WARD.h;
    H.shelf = W({ u: 0, v: SHELF.v });
    // the solid outlines: rectangles [x, z, yaw, half w, half d] with their stone footing
    H.rects = H.homes.map(h => ({ x: h.x, z: h.z, yaw: h.yaw, a: h.w / 2 + 0.32, b: h.d / 2 + 0.32, home: h }));
    for (const h of H.homes) if (h.annex) { const k = h.annex * (h.w / 2 + 0.62); H.rects.push({ x: h.x + Math.cos(h.yaw) * k, z: h.z - Math.sin(h.yaw) * k, yaw: h.yaw, a: 0.95, b: h.d / 2 - 0.1, home: h }); }
    for (const g of H.gardens) H.rects.push({ x: g.x, z: g.z, yaw: g.yaw, a: g.w / 2 + 0.12, b: g.d / 2 + 0.12, low: 1 });
    if (H.wood) H.rects.push({ x: H.wood.x, z: H.wood.z, yaw: H.wood.yaw, a: 0.62, b: 0.34, low: 1 });
    H.posts = [{ x: H.pylon.x, z: H.pylon.z, r: 0.62 }, ...H.lamps.map(l => ({ x: l.x, z: l.z, r: 0.16 }))];
    if (H.well) H.posts.push({ x: H.well.x, z: H.well.z, r: 0.58 });
    if (H.bench) H.posts.push({ x: H.bench.x, z: H.bench.z, r: 0.42 });
    if (H.canopy) H.posts.push({ x: H.canopy.x, z: H.canopy.z, r: 0.5, table: 1 });
    if (H.canopy) for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) H.posts.push({ ...spotOf(H.canopy, i * (H.canopy.w / 2 - 0.08), k * (H.canopy.d / 2 - 0.08)), r: 0.12 });
    if (H.wash) for (const i of [-1, 1]) H.posts.push({ ...spotOf(H.wash, i * H.wash.len / 2, 0), r: 0.14 });
    // rounds for everyone else (STATIC's camp, grazing animals, the ground shade): two or three along each rectangle
    for (const r of H.rects) { if (r.low && r.a < 0.7) continue; const long = Math.max(r.a, r.b), short = Math.min(r.a, r.b), n = long > short * 1.5 ? 3 : 2, along = r.a >= r.b; for (let i = 0; i < n; i++) { const k = (i / (n - 1) * 2 - 1) * (long - short * 0.85); out.rounds.push({ ...spotOf(r, along ? k : 0, along ? 0 : k), r: short * (r.low ? 0.8 : 1.12), town: 1 }); } }
    out.rounds.push({ x: H.pylon.x, z: H.pylon.z, r: 0.75, town: 1 }); if (H.well) out.rounds.push({ x: H.well.x, z: H.well.z, r: 0.7, town: 1 });
    out.fold.push({ x: H.ward.x, z: H.ward.z, r: WARD.r + 0.9 });   // the herds graze outside of it
    ways(H);
    out.hamlets.push(H);
  }
  // inside a hamlet's clearing (m metres wider); over a building, a garden or the court (m metres wider)
  out.inside = (x, z, m = 0) => out.hamlets.some(H => { const u = (x - H.x) * H.tx + (z - H.z) * H.tz, v = (x - H.x) * H.ox + (z - H.z) * H.oz; return (u / (9.0 + m)) ** 2 + ((v - 4.2) / (9.2 + m)) ** 2 < 1; });
  out.covers = (x, z, m = 0) => out.hamlets.some(H => H.rects.some(r => inRect(r, x, z, m)) || Math.hypot(x - H.court.x, z - H.court.z) < H.court.r + m * 0.5 || H.posts.some(p => Math.hypot(x - p.x, z - p.z) < p.r + m * 0.6));
  // a tree, bush or rock that would stand in a house, on the way people walk, or right in front of one (the home camera looks up the hill)
  out.takes = (o, kind) => {
    const tree = kind === 'trees', rad = tree ? 0.35 + o.w * 0.24 : kind === 'bushes' ? o.s * 0.75 : o.s * 1.05, high = tree ? o.h : kind === 'bushes' ? o.s * 0.9 : o.s * 0.9;
    for (const H of out.hamlets) {
      if (Math.hypot(o.x - H.x, o.z - H.z) > 26) continue;
      if (H.rects.some(r => inRect(r, o.x, o.z, rad + 0.35)) || H.posts.some(p => Math.hypot(o.x - p.x, o.z - p.z) < p.r + rad + 0.3) || Math.hypot(o.x - H.court.x, o.z - H.court.z) < H.court.r + rad + 0.4) return true;
      if (H.edges.some(e => segDist(o.x, o.z, H.nodes[e[0]], H.nodes[e[1]]) < rad * 0.8 + 0.3)) return true;
      const reach = Math.min(6.5, high * 1.5);
      for (const h of H.homes) { const dx = h.x - o.x, dz = h.z - o.z, s = dx * VIEW.x + dz * VIEW.z, l = Math.abs(dx * VIEW.z - dz * VIEW.x); if (s > 0 && s < reach + h.d * 0.5 && l < h.w * 0.5 + rad * 0.7) return true; }
    }
    return false;
  };
  return out;
}
function spotOf(o, lx, lz) { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0); return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c }; }
function inRect(r, x, z, m) { const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0), dx = x - r.x, dz = z - r.z; return Math.abs(dx * c - dz * s) < r.a + m && Math.abs(dx * s + dz * c) < r.b + m; }
function segDist(x, z, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1e-9, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); }
// where people may walk: the doors, a few places to stop at, and every straight way between them that is clear; then the shortest way from each to each
function doorsOf(h) { return h.kind === 'ter' ? [-h.w * 0.26, h.w * 0.27] : [h.door || 0]; }
const DOOR_OUT = 1.34;   // from the front wall to where the steps end
function ways(H) {
  const N = H.nodes = [];
  for (const h of H.homes) for (const dx of doorsOf(h)) { const o = spotOf(h, dx, h.d / 2 + DOOR_OUT), i = spotOf(h, dx, h.d / 2 - 0.12); N.push({ x: o.x, z: o.z, door: 1, ix: i.x, iz: i.z, home: h }); }
  H.doors = N.length;
  const C = H.court, stop = (x, z, look) => N.push({ x, z, look });
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4; stop(C.x + Math.cos(a) * C.r * 0.95, C.z + Math.sin(a) * C.r * 0.95, a + Math.PI); }
  if (H.well) for (const k of [0.3, 2.5, 4.4]) stop(H.well.x + Math.cos(k) * 1.0, H.well.z + Math.sin(k) * 1.0, k + Math.PI);
  for (const g of H.gardens) for (const k of [-1, 1]) { const p = spotOf(g, k * g.w * 0.25, k * (g.d / 2 + 0.55)); stop(p.x, p.z, Math.atan2(g.z - p.z, g.x - p.x)); }
  if (H.canopy) for (const k of [-1, 1]) { const p = spotOf(H.canopy, k * 0.95, 0.1); stop(p.x, p.z, Math.atan2(H.canopy.z - p.z, H.canopy.x - p.x)); }
  if (H.bench) { const p = spotOf(H.bench, 0, 0.75); stop(p.x, p.z, Math.atan2(H.bench.z - p.z, H.bench.x - p.x)); }
  if (H.wash) { const p = spotOf(H.wash, 0, 0.55); stop(p.x, p.z, Math.atan2(H.wash.z - p.z, H.wash.x - p.x)); }
  { const k = H.pylon; stop(k.x - H.ox * -1.15, k.z - H.oz * -1.15, Math.atan2(-H.oz, -H.ox)); }
  // corners of the houses, a step off, so a way can lead round them
  for (const r of H.rects) if (!r.low) for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = spotOf(r, i * (r.a + 0.45), k * (r.b + 0.45)); N.push({ x: p.x, z: p.z, via: 1 }); }
  const bad = n => H.rects.some(r => inRect(r, n.x, n.z, 0.22)) || H.posts.some(p => Math.hypot(n.x - p.x, n.z - p.z) < p.r + 0.2) || Math.hypot(n.x, n.z) < 39.2;
  for (let i = N.length - 1; i >= H.doors; i--) if (bad(N[i])) N.splice(i, 1);
  const clear = (a, b) => { const L = Math.hypot(b.x - a.x, b.z - a.z), k = Math.max(2, Math.ceil(L / 0.14)); for (let i = 0; i <= k; i++) { const x = lerp(a.x, b.x, i / k), z = lerp(a.z, b.z, i / k); if (Math.hypot(x, z) < 39.1 || H.rects.some(r => inRect(r, x, z, 0.2)) || H.posts.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 0.16)) return false; } return true; };
  const n = N.length, D = H.dist = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity))), X = H.next = Array.from({ length: n }, () => new Array(n).fill(-1));
  H.edges = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const L = Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z); if (L < 7 && clear(N[i], N[j])) { D[i][j] = D[j][i] = L; X[i][j] = j; X[j][i] = i; } }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (D[i][k] < Infinity) for (let j = 0; j < n; j++) { const d = D[i][k] + D[k][j]; if (d < D[i][j] - 1e-9) { D[i][j] = d; X[i][j] = X[i][k]; } }
  let hub = H.doors, most = 0; for (let i = H.doors; i < n; i++) { const c = D[i].filter(d => d < Infinity).length; if (c > most) { most = c; hub = i; } }
  H.stops = []; for (let i = H.doors; i < n; i++) if (!N[i].via && D[i][hub] < Infinity) H.stops.push(i);
  H.home0 = []; for (let i = 0; i < H.doors; i++) if (D[i][H.stops[0]] < Infinity) H.home0.push(i);
  // the ways in real use, so a tree is cleared from those and not from every corner
  const used = new Set(), walk = (i, j) => { for (let g = 0; i !== j && i >= 0 && g < 40; g++) { const k = X[i][j]; if (k < 0) return; used.add(i < k ? i + ',' + k : k + ',' + i); i = k; } };
  for (const i of H.home0) for (const j of H.stops) walk(i, j);
  for (const k of used) H.edges.push(k.split(',').map(Number));
}

// ---- the ground. A hamlet stands on a shelf worked into the hill: about half as steep as the slope, easing into it all round.
// raw(x, z) is the hill as it is; what comes back takes a place and the hill's height there and gives the worked height and how much of it is worked
function shelf(pl, raw) {
  const L = pl.hamlets.map(H => { const c = H.shelf; let s = 0, n = 0; for (let i = -2; i <= 2; i++) for (const k of [-3, 0, 3]) { s += raw(c.x + H.tx * i * 3 + H.ox * k, c.z + H.tz * i * 3 + H.oz * k); n++; } return { H, y: s / n - 0.1 }; });
  const r = { h: 0, k: 0 }, far = Math.max(SHELF.ru, SHELF.rv) * SHELF.edge;
  return (x, z, h) => {
    r.h = h; r.k = 0;
    for (const { H, y } of L) {
      const dx = x - H.shelf.x, dz = z - H.shelf.z; if (dx * dx + dz * dz > far * far) continue;
      const u = dx * H.tx + dz * H.tz, v = dx * H.ox + dz * H.oz, k = 1 - smooth((Math.hypot(u / SHELF.ru, v / SHELF.rv) - 1) / (SHELF.edge - 1));
      if (k > 0) { r.h = lerp(r.h, y + v * SHELF.tilt, k); r.k = Math.max(r.k, k); }
    }
    return r;
  };
}
// a worn footpath from the court down to the base, bent to miss what grows on the way; and the trodden ground at doors and court
function wear(pl, groves) {
  const roads = [], pads = [], all = groves ? [...groves.trees.map(o => [o.x, o.z, 0.9]), ...groves.rocks.map(o => [o.x, o.z, o.s + 0.5]), ...groves.bushes.map(o => [o.x, o.z, o.s])] : [];
  for (const H of pl.hamlets) {
    const a = { x: H.court.x - H.ox * 1.2, z: H.court.z - H.oz * 1.2 }, b = { x: H.road[0], z: H.road[1] }, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
    let best = null, low = Infinity;
    for (const k of [1.6, -1.6, 2.6, -2.6, 3.6, -3.6, 0.8, -0.8, 4.6, -4.6]) {
      const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24, off = k * Math.sin(u * Math.PI) + 0.55 * Math.sin(u * 9 + k) * Math.sin(u * Math.PI); pts.push([a.x + dx * u + nx * off, a.z + dz * u + nz * off]); }
      let cost = Math.abs(k) * 0.12; for (const [x, z, r] of all) for (const p of pts) if (Math.hypot(p[0] - x, p[1] - z) < r) { cost += 1; break; }
      if (pts.some(p => Math.hypot(p[0], p[1]) > 39 && pl.hamlets.some(h => h.rects.some(r => inRect(r, p[0], p[1], 0.3))))) cost += 9;
      if (cost < low) { low = cost; best = pts; }
    }
    H.path = best; roads.push({ w: 0.95, pts: best });
    pads.push({ x: H.court.x, z: H.court.z, r: H.court.r * 1.35, k: 0.8 });
    for (let i = 0; i < H.doors; i++) { const n = H.nodes[i]; pads.push({ x: n.x, z: n.z, r: 0.75, k: 0.62 }); const g = [[n.x, n.z]]; for (let c = i, q = 0; q < 30; q++) { const to = nearStop(H, i); c = H.next[c][to]; if (c < 0) break; g.push([H.nodes[c].x, H.nodes[c].z]); if (c === to) break; } if (g.length > 1) roads.push({ w: 0.55, pts: g }); }
  }
  return { roads, pads };
}
// a few trees of their own, by the houses and behind them: added to the woods, so they cost no draw call
function orchard(pl, groves, biome, height, rnd) {
  const bare = biome === 'belt' || biome === 'vex' || biome === 'abyssal', cold = biome === 'cryo' || biome === 'glass';
  for (const H of pl.hamlets) for (const t of H.trees) {
    const q = [rnd(), rnd(), rnd(), rnd()]; if (bare || groves.trees.some(o => Math.hypot(o.x - t.x, o.z - t.z) < 1.7)) continue;
    const h = t.h * (0.92 + q[0] * 0.16); groves.trees.push({ x: t.x, z: t.z, y: height(t.x, t.z), h, pine: !!t.pine || cold, w: h * (t.pine ? 0.95 : 1.05) * (0.94 + q[1] * 0.14), yaw: q[2] * 6.28, tone: t.pine ? q[3] : 0.62 + q[3] * 0.38, shade: 0.9 + q[1] * 0.2 });
  }
}
function nearStop(H, i) { let b = H.stops[0]; for (const s of H.stops) if (H.dist[i][s] < H.dist[i][b]) b = s; return b; }

// ---------------------------------------------------------------- drawing
// a pen that writes coloured, flat-lit faces in world places. Local z looks out of the front door.
function pen() {
  const pos = [], nor = [], col = [], cache = {}; let ox = 0, oy = 0, oz = 0, c = 1, s = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lin = hex => cache[hex] || (cache[hex] = [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }));
  const W = p => [ox + p[0] * c + p[2] * s, oy + p[1], oz - p[0] * s + p[2] * c];
  const face = (pts, hex, ks, hint) => {   // three or four points; ks: brightness per point; hint: a local way it must look
    const w = pts.map(W), a = w[0], b = w[1], d = w[2];
    let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    let flip = false; if (hint) { const hx = hint[0] * c + hint[2] * s, hz = -hint[0] * s + hint[2] * c; flip = nx * hx + ny * hint[1] + nz * hz < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; } }
    const C = lin(hex), ord = w.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]; if (flip) ord.reverse();
    for (const i of ord) { const k = typeof ks === 'number' ? ks : ks[i]; pos.push(w[i][0], w[i][1], w[i][2]); nor.push(nx, ny, nz); col.push(C[0] * k, C[1] * k, C[2] * k); }
  };
  const api = {
    pos, nor, col, rnd, face, lin,
    at(x, y, z, yaw = 0) { ox = x; oy = y; oz = z; c = Math.cos(yaw); s = Math.sin(yaw); }, world: W,
    seed(v) { seed = (v * 7919 + 13) % 2147483647; },
    // a box by its middle and size; lo and hi: brightness at its foot and its top; t: turned about its own upright, l: leaning to the side
    box(x, y, z, w, h, d, hex, lo = 0.84, hi = 1.02, t = 0, l = 0, open = 0) {
      const a = w / 2, b = h / 2, e = d / 2, ct = Math.cos(t), st = Math.sin(t), cl = Math.cos(l), sl = Math.sin(l), k = 0.96 + rnd() * 0.08;
      const q = (i, j, m) => { const X = i * a, Y = j * b, Z = m * e, X2 = X * cl - Y * sl, Y2 = X * sl + Y * cl; return [x + X2 * ct + Z * st, y + Y2, z - X2 * st + Z * ct]; }, n = (i, j, m) => { const X2 = i * cl - j * sl, Y2 = i * sl + j * cl; return [X2 * ct + m * st, Y2, -X2 * st + m * ct]; };
      const g = [lo * k, lo * k, hi * k, hi * k];
      face([q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1)], hex, g, n(0, 0, 1)); face([q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1)], hex, g, n(0, 0, -1));
      face([q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1)], hex, g, n(1, 0, 0)); face([q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1)], hex, g, n(-1, 0, 0));
      if (!(open & 1)) face([q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1)], hex, hi * k * 1.03, n(0, 1, 0));
      if (open & 2) face([q(-1, -1, 1), q(1, -1, 1), q(1, -1, -1), q(-1, -1, -1)], hex, lo * k * 0.7, n(0, -1, 0));
    },
    // a round or many-sided shaft
    tube(x, y0, y1, z, r0, r1, n, hex, lo = 0.84, hi = 1.02, cap = true, turn = 0) {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + turn, b = ((i + 1) / n) * Math.PI * 2 + turn, k = 0.95 + 0.1 * ((i * 7) % 3) / 2, h = [Math.cos((a + b) / 2), 0.01, Math.sin((a + b) / 2)];
        face([[x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0], [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1]], hex, [lo * k, lo * k, hi * k, hi * k], h);
        if (cap && r1 > 0.001) face([[x, y1, z], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1]], hex, hi * 1.03, [0, 1, 0]); }
    },
    geometry(THREE, normals) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); return g; },
  };
  return api;
}
const AMBER = 0xffb347, HONEY = 0xffd27d;
// rows of clay tiles, slates or reed down one side of a roof: from the ridge (y1, z 0) to the eave (y0, z1), x from x0 to x1
function slope(B, x0, x1, y1, y0, z0, z1, hex, rows = 5) {
  const up = [0, Math.abs(z1 - z0), Math.sign(z1 - z0) * (y1 - y0)], n = Math.max(2, Math.round((x1 - x0) / 0.62));
  for (let i = 0; i < rows; i++) {
    const a = i / rows, b = (i + 1) / rows, lift = 0.045, ya = lerp(y1, y0, a), yb = lerp(y1, y0, b) + lift, za = lerp(z0, z1, a), zb = lerp(z0, z1, b), slip = i % 2 ? 0.5 / n : 0;
    for (let j = 0; j < n + (slip ? 1 : 0); j++) { const u = clamp(j / n - slip, 0, 1), w = clamp((j + 1) / n - slip, 0, 1); if (w - u < 0.01) continue; const k = (0.90 + B.rnd() * 0.2) * lerp(1.06, 0.94, a), xa = lerp(x0, x1, u), xb = lerp(x0, x1, w);
      B.face([[xa, ya, za], [xb, ya, za], [xb, yb, zb], [xa, yb, zb]], hex, [k * 0.9, k * 0.9, k * 1.04, k * 1.04], up);
      B.face([[xa, yb, zb], [xb, yb, zb], [xb, yb - lift - 0.03, zb], [xa, yb - lift - 0.03, zb]], hex, k * 0.62, [0, 0, Math.sign(z1 - z0)]); }
  }
  B.face([[x0, y1 - 0.05, z0], [x1, y1 - 0.05, z0], [x1, y0 - 0.05, z1], [x0, y0 - 0.05, z1]], P.dark, 0.75, [0, -1, 0]);   // seen from below, under the eaves
}
function gable(B, w, d, y, rise, wall, hex, o = {}) {   // the ridge runs along x
  const ov = o.ov || 0.27, hz = d / 2, e = hz + ov, drop = rise / hz * ov, x = w / 2 + (o.side || 0.24), R = y + rise + 0.05;
  slope(B, -x, x, R, y - drop + 0.05, 0, e, hex, o.rows || 5); slope(B, -x, x, R, y - drop + 0.05, 0, -e, hex, o.rows || 5);
  B.box(0, R + 0.03, 0, x * 2 + 0.04, 0.11, 0.2, hex, 0.74, 0.86);   // the ridge
  for (const s of [-1, 1]) {
    B.face([[s * w / 2, y, hz], [s * w / 2, y, -hz], [s * w / 2, y + rise, 0]], wall, [0.98, 0.98, 1.04], [s, 0, 0]);
    for (const k of [-1, 1]) B.face([[s * x, R - 0.0, 0], [s * x, y - drop + 0.06, k * e], [s * x, y - drop - 0.10, k * e], [s * x, R - 0.19, 0]], P.timber, 0.92, [s, 0, 0]);   // the boards on the gable's edge
    B.box(s * (w / 2 + 0.03), y + rise * 0.06, 0, 0.07, 0.1, d * 0.94, P.timber); B.box(s * (w / 2 + 0.03), y + rise * 0.42, 0, 0.06, rise * 0.72, 0.08, P.timber);
  }
}
// a window: timber frame, sill, and warm glass in the second list (G). side: 0 front, 1 back, 2 right, 3 left. lit: how bright at night
function pane(B, G, L, hw, hd, side, along, y, w, h, lit, o = {}) {
  const q = side === 0 ? (x, yy, z) => [x, yy, hd + z] : side === 1 ? (x, yy, z) => [-x, yy, -hd - z] : side === 2 ? (x, yy, z) => [hw + z, yy, -x] : (x, yy, z) => [-hw - z, yy, x];
  const n = side === 0 ? [0, 0, 1] : side === 1 ? [0, 0, -1] : side === 2 ? [1, 0, 0] : [-1, 0, 0], sq = (x0, x1, y0, y1, z, hex, k, D) => D.face([q(x0, y0, z), q(x1, y0, z), q(x1, y1, z), q(x0, y1, z)], hex, k, n);
  const f = 0.055, a = along - w / 2, b = along + w / 2;
  const bar = (x0, x1, y0, y1, z, hex, k) => { sq(x0, x1, y0, y1, z, hex, k, B); B.face([q(x0, y1, z), q(x1, y1, z), q(x1, y1, 0), q(x0, y1, 0)], hex, k * 1.08, [0, 1, 0]); B.face([q(x0, y0, z), q(x1, y0, z), q(x1, y0, 0), q(x0, y0, 0)], hex, k * 0.6, [0, -1, 0]); };
  bar(a - f, b + f, y + h, y + h + f, 0.05, P.timber, 0.98); bar(a - f - 0.03, b + f + 0.03, y - f, y, 0.085, P.timber, 1.05); bar(a - f, a, y, y + h, 0.05, P.timber, 0.94); bar(b, b + f, y, y + h, 0.05, P.timber, 0.94);
  if (w > 0.34 && !o.plain) { sq(along - 0.018, along + 0.018, y, y + h, 0.034, P.timber, 0.9, B); sq(a, b, y + h * 0.56 - 0.016, y + h * 0.56 + 0.016, 0.034, P.timber, 0.9, B); }
  const k = lit; sq(a, b, y, y + h, 0.022, lit > 0.9 ? HONEY : AMBER, [k * 0.8, k * 0.8, k * 1.12, k * 1.12], G);
  if (o.shut) for (const s of [-1, 1]) sq(s < 0 ? a - f - w * 0.48 : b + f, s < 0 ? a - f : b + f + w * 0.48, y - 0.02, y + h + 0.02, 0.03, o.shut, 0.95, B);
  if (L && lit > 0.3) { const m = B.world(q(along, y + h / 2, 0.09)), rx = q(1, 0, 0), r0 = q(0, 0, 0); const o3 = B.world([0, 0, 0]), ax = B.world([rx[0] - r0[0], 0, rx[2] - r0[2]]); L.push({ m, t: [ax[0] - o3[0], ax[2] - o3[2]], w: w * 1.5, h: h * 1.35, k: lit * 0.34 }); }
}
function door(B, G, hd, x, y, hex) {
  B.box(x, y + 0.5, hd + 0.02, 0.56, 1.0, 0.07, hex, 0.8, 1.0); for (const s of [-1, 1]) B.box(x + s * 0.32, y + 0.52, hd + 0.035, 0.08, 1.08, 0.1, P.timber); B.box(x, y + 1.08, hd + 0.04, 0.78, 0.09, 0.12, P.timber);
  G.face([[x - 0.13, y + 0.68, hd + 0.062], [x + 0.13, y + 0.68, hd + 0.062], [x + 0.13, y + 0.86, hd + 0.062], [x - 0.13, y + 0.86, hd + 0.062]], AMBER, 0.8, [0, 0, 1]);
}
const jit = (B, k) => 1 - k / 2 + B.rnd() * k;
// courses of rough stone round a footing, from y1 down to y0
function stones(B, w, d, y1, y0, hex) {
  const rows = Math.max(1, Math.round((y1 - y0) / 0.27)), hw = w / 2, hd = d / 2;
  for (let i = 0; i < rows; i++) { const b = lerp(y1, y0, i / rows), a = lerp(y1, y0, (i + 1) / rows), g = lerp(1.02, 0.72, (i + 0.5) / rows);
    for (const [len, mk, n] of [[w, t => [t - hw, hd], [0, 0, 1]], [w, t => [hw - t, -hd], [0, 0, -1]], [d, t => [hw, hd - t], [1, 0, 0]], [d, t => [-hw, t - hd], [-1, 0, 0]]]) {
      let t = 0; while (t < len - 0.01) { let e = t + 0.34 + B.rnd() * 0.5; if (len - e < 0.3) e = len; const p = mk(t), q = mk(e); B.face([[p[0], a, p[1]], [q[0], a, q[1]], [q[0], b, q[1]], [p[0], b, p[1]]], hex, g * jit(B, 0.34), n); t = e; } } }
  B.face([[-hw, y1, hd], [hw, y1, hd], [hw, y1, -hd], [-hw, y1, -hd]], hex, 1.06, [0, 1, 0]);
}
// a building's floor height, its lowest ground, and the stepped footing and doorsteps under it
function footing(B, h, height, W = h.w, D = h.d) {
  let hi = -Infinity, lo = Infinity;
  for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const p = spotOf(h, i / 3 * (W / 2 + 0.14), k / 3 * (D / 2 + 0.14)), y = height(p.x, p.z); hi = Math.max(hi, y); }
  for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const p = spotOf(h, i / 3 * (W / 2 + 0.32), k / 3 * (D / 2 + 0.32)); lo = Math.min(lo, height(p.x, p.z)); }
  const f = h.floor = hi + 0.14; h.low = lo;
  B.at(h.x, 0, h.z, h.yaw); stones(B, W + 0.24, D + 0.24, f, f - 0.34, P.stone); if (lo < f - 0.3) stones(B, W + 0.62, D + 0.62, f - 0.3, lo - 0.3, P.stone);
  return f;
}
function steps(B, h, dx, height) {
  const f = h.floor; B.at(h.x, 0, h.z, h.yaw); let n = 1; for (; n < 7; n++) { const p = spotOf(h, dx, h.d / 2 + 0.3 + n * 0.17); if (f - n * 0.19 <= height(p.x, p.z) + 0.08) break; }
  for (let i = 0; i < n; i++) { const z = h.d / 2 + 0.3 + (i + 0.5) * 0.17 - 0.05, t = f - (i + 1) * 0.19 + 0.1, b = Math.min(t - 0.2, h.low - 0.2); B.box(dx, (t + b) / 2, z, 0.86 + (i % 2) * 0.06, t - b, 0.24, P.stone, 0.75, 1.05); }
}
const lit = B => (B.rnd() < 0.2 ? 0.10 : 0.62 + B.rnd() * 0.5);   // some are up late and some are not
function cottage(B, G, L, h, height, stacks) {
  const f = footing(B, h, height), w = h.w, d = h.d, hw = w / 2, hd = d / 2, H = 1.42 + B.rnd() * 0.16, rise = d * (0.44 + B.rnd() * 0.06), dx = h.door || 0;
  B.at(h.x, f, h.z, h.yaw);
  B.box(0, H / 2, 0, w, H, d, h.wall, 0.80, 1.02, 0, 0, 1);
  for (const i of [-1, 1]) for (const k of [-1, 1]) B.box(i * (hw - 0.02), H / 2, k * (hd - 0.02), 0.13, H, 0.13, P.timber);
  B.box(0, H - 0.05, hd + 0.01, w, 0.1, 0.08, P.timber); B.box(0, H - 0.05, -hd - 0.01, w, 0.1, 0.08, P.timber);
  gable(B, w, d, H, rise, h.wall, h.roof);
  steps(B, h, dx, height);
  B.at(h.x, f, h.z, h.yaw);
  door(B, G, hd, dx, 0, h.doorHex || P.door);
  B.box(dx, 1.30, hd + 0.24, 0.96, 0.06, 0.5, h.roof, 0.8, 0.98); for (const s of [-1, 1]) B.box(dx + s * 0.4, 1.16, hd + 0.36, 0.05, 0.3, 0.05, P.timber, 0.9, 1, 0, 0);
  const shut = B.rnd() < 0.6 ? (B.rnd() < 0.5 ? 0x8d7a4a : 0x7c5a3c) : 0, left = dx - 0.5 + hw, right = hw - dx - 0.5;
  if (left > 0.75) pane(B, G, L, hw, hd, 0, -hw + left / 2 + 0.02, 0.55, Math.min(0.56, left - 0.42), 0.5, lit(B), { shut });
  if (right > 0.75) pane(B, G, L, hw, hd, 0, hw - right / 2 - 0.02, 0.55, Math.min(0.56, right - 0.42), 0.5, lit(B), { shut });
  for (const side of [2, 3]) { if (h.annex && side === (h.annex > 0 ? 2 : 3)) continue; pane(B, G, L, hw, hd, side, (B.rnd() - 0.5) * 0.4, 0.58, 0.46, 0.48, lit(B)); if (h.attic) pane(B, G, L, hw, hd, side, 0.0, H + rise * 0.22, 0.28, 0.3, lit(B) * 0.9, { plain: 1 }); }
  pane(B, G, null, hw, hd, 1, -w * 0.2, 0.6, 0.44, 0.44, lit(B)); pane(B, G, null, hw, hd, 1, w * 0.24, 0.6, 0.44, 0.44, lit(B));
  if (h.stack) { const sx = h.stack * (hw - 0.5), sz = -hd * 0.42, top = H + rise + 0.42; B.box(sx, H + (top - H) / 2 - 0.1, sz, 0.36, top - H + 0.2, 0.36, P.stone, 0.8, 1.0); B.box(sx, top + 0.04, sz, 0.46, 0.09, 0.46, P.stone, 0.9, 1.05); B.box(sx, top + 0.15, sz, 0.16, 0.16, 0.16, P.clay); const p = B.world([sx, top + 0.3, sz]); stacks.push({ x: p[0], y: p[1], z: p[2] }); }
  if (h.annex) {   // a lean-to against one side, with its own low roof
    const s = h.annex, ax = s * (hw + 0.56), az = -0.1, dd = d - 0.7, lowY = 0.92, p = spotOf(h, ax, az), g = height(p.x, p.z);
    B.box(ax, lowY / 2 - 0.2, az, 1.12, lowY + 0.4, dd, h.wall, 0.78, 0.98, 0, 0, 1); B.box(ax, -0.28, az, 1.3, 0.62 + Math.max(0, f - g), dd + 0.2, P.stone, 0.72, 1.0);
    const x0 = s * hw, x1 = s * (hw + 1.34), y0 = 1.34, y1 = 0.90, z0 = az - dd / 2 - 0.16, z1 = az + dd / 2 + 0.16, n = 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i / n, b = (i + 1) / n, u = j / 3, v = (j + 1) / 3; B.face([[lerp(x0, x1, a), lerp(y0, y1, a), lerp(z0, z1, u)], [lerp(x0, x1, a), lerp(y0, y1, a), lerp(z0, z1, v)], [lerp(x0, x1, b), lerp(y0, y1, b) + 0.03, lerp(z0, z1, v)], [lerp(x0, x1, b), lerp(y0, y1, b) + 0.03, lerp(z0, z1, u)]], h.roof, 0.86 + B.rnd() * 0.2, [s * 0.3, 1, 0]); }
    for (const k of [0, 1]) { const z = k ? z1 - 0.16 : z0 + 0.16; B.face([[x0, 0.5, z], [s * (hw + 1.12), 0.5, z], [s * (hw + 1.12), y1 - 0.02, z], [x0, y0 - 0.02, z]], h.wall, 0.96, [0, 0, k ? 1 : -1]); }
    B.box((x0 + x1) / 2, (y0 + y1) / 2 - 0.09, z1, 1.36, 0.1, 0.05, P.timber, 0.9, 1, 0, s * -0.32);
    pane(B, G, L, hw + 1.12, hd, s > 0 ? 2 : 3, 0.1, 0.34, 0.4, 0.34, lit(B));
  }
}
function workshop(B, G, L, h, height) {   // plaster below, one long curved roof of dark solar glass in a pale frame
  const f = footing(B, h, height), w = h.w, d = h.d, hw = w / 2, hd = d / 2, H = 1.2, rise = 0.92, dx = h.door || 0, N = 8, ex = hw + 0.2, r = hd + 0.16;
  B.at(h.x, f, h.z, h.yaw);
  B.box(0, H / 2, 0, w, H, d, h.wall, 0.8, 1.02, 0, 0, 1);
  const A = i => { const a = Math.PI * i / N; return [Math.cos(a) * r, H - 0.02 + Math.sin(a) * rise]; };
  for (let i = 0; i < N; i++) { const [za, ya] = A(i), [zb, yb] = A(i + 1), m = [0, Math.sin(Math.PI * (i + 0.5) / N), Math.cos(Math.PI * (i + 0.5) / N) * 0.9];
    B.face([[-ex, ya, za], [ex, ya, za], [ex, yb, zb], [-ex, yb, zb]], 0xd8c8a6, 0.94, m); B.face([[-ex, ya - 0.06, za], [ex, ya - 0.06, za], [ex, yb - 0.06, zb], [-ex, yb - 0.06, zb]], P.dark, 0.7, [-m[0], -m[1], -m[2]]);
    for (let j = 0; j < 3; j++) { const x0 = lerp(-ex, ex, j / 3) + 0.05, x1 = lerp(-ex, ex, (j + 1) / 3) - 0.05, e = 0.022; if (i > 0 && i < N - 1) B.face([[x0, ya + m[1] * e + (yb - ya) * 0.08, za + m[2] * e + (zb - za) * 0.08], [x1, ya + m[1] * e + (yb - ya) * 0.08, za + m[2] * e + (zb - za) * 0.08], [x1, yb + m[1] * e - (yb - ya) * 0.08, zb + m[2] * e - (zb - za) * 0.08], [x0, yb + m[1] * e - (yb - ya) * 0.08, zb + m[2] * e - (zb - za) * 0.08]], P.sun, 1.1 + 0.5 * B.rnd() * 0.5, m); }
    for (const s of [-1, 1]) { B.face([[s * hw, H - 0.02, 0], [s * hw, lerp(H, ya, 0.97), za * 0.93], [s * hw, lerp(H, yb, 0.97), zb * 0.93]], h.wall, 1.0, [s, 0, 0]); B.face([[s * ex, ya + 0.02, za], [s * ex, yb + 0.02, zb], [s * ex, yb - 0.09, zb], [s * ex, ya - 0.09, za]], P.timber, 0.95, [s, 0, 0]); } }
  for (const i of [-1, 1]) for (const k of [-1, 1]) B.box(i * (hw - 0.02), H / 2, k * (hd - 0.02), 0.12, H, 0.12, P.timber);
  steps(B, h, dx, height); B.at(h.x, f, h.z, h.yaw); door(B, G, hd, dx, 0, 0x8a6a3a);
  pane(B, G, L, hw, hd, 0, dx > 0 ? -hw + 0.52 : hw - 0.52, 0.5, 0.46, 0.46, lit(B));
  for (const s of [2, 3]) { pane(B, G, L, hw, hd, s, 0, 0.5, 0.62, 0.5, lit(B)); pane(B, G, L, hw, hd, s, 0, H + 0.16, 0.5, 0.34, lit(B), { plain: 1 }); }
}
function stacked(B, G, L, h, height) {   // homes on homes: each floor steps back, and the roof below is the garden of the one above
  const f = footing(B, h, height), w = h.w, d = h.d, S = 1.34, back = -d / 2, set = 0.62, n = h.st || 2, D2 = doorsOf(h);
  let x0 = -w / 2, x1 = w / 2, top = null;
  for (let i = 0; i < n; i++) {
    B.at(h.x, f, h.z, h.yaw);
    const zf = d / 2 - i * set, dd = zf - back, mx = (x0 + x1) / 2, ww = x1 - x0, y = i * S, zc = (zf + back) / 2, wall = i % 2 ? P.sand === h.wall ? P.cream : P.sand : h.wall;
    B.box(mx, y + S / 2, zc, ww, S, dd, wall, 0.84, 1.02, 0, 0, 1);
    for (const s of [x0, x1]) for (const z of [zf, back]) B.box(s, y + S / 2, z, 0.12, S, 0.12, P.timber);
    B.box(mx, y + S - 0.04, zf + 0.02, ww + 0.1, 0.12, 0.12, P.timber);
    // the front: doors below, windows and a balcony door above
    const at = (a, yy, ww2, hh, o) => { B.at(...fwd(h, mx, zc, f)); pane(B, G, L, ww / 2, dd / 2, 0, a - mx, yy, ww2, hh, lit(B), o); B.at(h.x, f, h.z, h.yaw); };
    if (i === 0) { for (const dx of D2) door(B, G, zf, dx, 0, dx < 0 ? P.door : 0x86703c); const g = (D2[1] - D2[0]); at((D2[0] + D2[1]) / 2 - g * 0.17, 0.52, 0.42, 0.5, {}); at((D2[0] + D2[1]) / 2 + g * 0.17, 0.52, 0.42, 0.5, {}); if (w > 4.6) { at(x0 + 0.44, 0.52, 0.34, 0.5, { plain: 1 }); at(x1 - 0.44, 0.52, 0.34, 0.5, { plain: 1 }); } }
    else { const k = Math.max(2, Math.floor(ww / 1.15)); for (let j = 0; j < k; j++) { const a = x0 + (j + 0.5) / k * ww; at(a, j % 2 ? y + 0.5 : y + 0.1, 0.46, j % 2 ? 0.5 : 0.92, { plain: j % 2 === 0 }); } }
    for (const s of [2, 3]) { B.at(...fwd(h, mx, zc, f)); pane(B, G, L, ww / 2, dd / 2, s, 0.05, y + 0.52, 0.5, 0.5, lit(B)); } B.at(...fwd(h, mx, zc, f));
    for (let j = 0; j < 3; j++) pane(B, G, null, ww / 2, dd / 2, 1, (j - 1) * ww * 0.3, y + 0.56, 0.4, 0.44, lit(B)); B.at(h.x, f, h.z, h.yaw);
    if (i < n - 1) {   // the roof garden in front of the next floor (and beside it, where that one is narrower)
      const Y = y + S, trim = i % 2 ? 0.7 : 0; B.box(mx, Y + 0.02, zc + 0.05, ww + 0.14, 0.1, dd + 0.18, 0xb9a07a, 0.8, 1.0);
      const r = zf + 0.02, y2 = Y + 0.07; for (let j = 0; j <= 5; j++) B.box(lerp(x0 + 0.06, x1 - 0.06, j / 5), y2 + 0.2, r, 0.05, 0.4, 0.05, P.timber); B.box(mx, y2 + 0.41, r, ww, 0.05, 0.07, P.timber, 0.95, 1.1);
      for (const s of [x0 + 0.05, x1 - 0.05]) B.box(s, y2 + 0.41, r - set / 2, 0.05, 0.05, set, P.timber);
      for (let j = 0; j < 3; j++) { const a = lerp(x0 + 0.45, x1 - 0.45, (j + 0.25 + B.rnd() * 0.5) / 3); B.box(a, y2 + 0.09, r - 0.16, 0.5, 0.17, 0.2, 0xa4683f, 0.85, 1); for (let q = 0; q < 3; q++) bushlet(B, a - 0.15 + q * 0.15, y2 + 0.2, r - 0.16, 0.10 + B.rnd() * 0.05, q === 1 && B.rnd() < 0.7 ? 0xd98b5a : P.leaf); }
      if (trim) { x1 -= trim; } else if (n === 3) x0 += 0.55;
    } else top = { mx, ww, dd, zc, y: y + S, wall };
  }
  B.at(...fwd(h, top.mx, top.zc, f)); gable(B, top.ww, top.dd, top.y, top.dd * 0.34, top.wall, h.roof, { rows: 4, ov: 0.22 }); B.at(h.x, f, h.z, h.yaw);
  for (const dx of D2) steps(B, h, dx, height);
}
function fwd(h, lx, lz, y) { const p = spotOf(h, lx, lz); return [p.x, y, p.z, h.yaw]; }
function bushlet(B, x, y, z, r, hex) {   // a little round of leaves: eight faces
  const k = 0.85 + B.rnd() * 0.3; for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5, b = a + 1.571, p = [x + Math.cos(a) * r, y, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, y, z + Math.sin(b) * r], m = [Math.cos(a + 0.785), 0.9, Math.sin(a + 0.785)]; B.face([p, q, [x, y + r * 1.1, z]], hex, k * 1.1, m); B.face([p, q, [x, y - r * 0.9, z]], hex, k * 0.7, [m[0], -0.9, m[2]]); }
}
// the things between the houses
function well(B, o, height) {
  const y = height(o.x, o.z); B.at(o.x, y, o.z, 0.5); B.tube(0, -0.4, 0.42, 0, 0.46, 0.42, 9, P.stone, 0.7, 1.04); B.tube(0, 0.42, 0.44, 0, 0.30, 0.30, 9, 0x2c2a26, 0.9, 0.9);
  for (const s of [-1, 1]) B.box(s * 0.44, 0.62, 0, 0.08, 1.3, 0.08, P.timber); B.box(0, 1.12, 0, 0.9, 0.06, 0.06, P.timber); B.box(0.08, 0.84, 0, 0.12, 0.14, 0.12, 0x8a6a3a); B.box(0.08, 1.0, 0, 0.02, 0.24, 0.02, P.cloth);
  B.at(o.x, y + 1.28, o.z, 0.5); slope(B, -0.66, 0.66, 0.36, 0, 0, 0.5, P.terra, 3); slope(B, -0.66, 0.66, 0.36, 0, 0, -0.5, P.terra, 3);
}
function garden(B, g, height) {
  const n = 4; for (let i = 0; i < n; i++) { const z = lerp(-g.d / 2 + 0.16, g.d / 2 - 0.16, i / (n - 1));
    for (let j = 0; j < 6; j++) { const x = lerp(-g.w / 2 + 0.2, g.w / 2 - 0.2, j / 5), p = spotOf(g, x, z), y = height(p.x, p.z); B.at(p.x, y, p.z, g.yaw); B.box(0, -0.02, 0, g.w / 6 + 0.02, 0.18, 0.2, P.soil, 0.8, 1.05); bushlet(B, (B.rnd() - 0.5) * 0.08, 0.15, 0, 0.09 + B.rnd() * 0.06, i === 1 ? 0xc9a04a : i === 3 ? 0xb8603a : B.rnd() < 0.5 ? P.leaf : P.sage); } }
  for (let i = 0; i < 9; i++) { const t = i / 8 * (g.w + g.d) * 2 * 0.86, a = g.w / 2 + 0.1, b = g.d / 2 + 0.1, q = t < g.w ? [t - a + 0.1, b] : t < g.w + g.d ? [a, b - (t - g.w)] : t < 2 * g.w + g.d ? [a - (t - g.w - g.d), -b] : [-a, -b + (t - 2 * g.w - g.d)], p = spotOf(g, q[0], q[1]); B.at(p.x, height(p.x, p.z), p.z, g.yaw); B.box(0, 0.14, 0, 0.06, 0.5, 0.06, P.timber, 0.85, 1.05, 0.2 * i); }
}
function washline(B, o, height) {
  const e = [-1, 1].map(s => { const p = spotOf(o, s * o.len / 2, 0), y = height(p.x, p.z); B.at(p.x, y, p.z, o.yaw); B.box(0, 0.56, 0, 0.07, 1.4, 0.07, P.timber); return y + 1.18; });
  B.at(o.x, 0, o.z, o.yaw); const L = o.len / 2; for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, y = k => lerp(e[0], e[1], k) - Math.sin(k * Math.PI) * 0.09; for (const s of [1, -1]) B.face([[lerp(-L, L, a), y(a), 0], [lerp(-L, L, b), y(b), 0], [lerp(-L, L, b), y(b) - 0.025, 0], [lerp(-L, L, a), y(a) - 0.025, 0]], P.cloth, 0.9, [0, 0, s]); }
  const C = [0xd9c9a2, 0xb9653e, 0xe9dfc8, 0xc9963f]; C.forEach((hex, i) => { const k = 0.14 + i * 0.24, w = 0.30 + B.rnd() * 0.1, h = 0.36 + B.rnd() * 0.24, x = lerp(-L, L, k), y = lerp(e[0], e[1], k) - Math.sin(k * Math.PI) * 0.09 - 0.01, q = 0.05; for (const s of [1, -1]) B.face([[x - w / 2, y, 0], [x + w / 2, y, 0], [x + w / 2, y - h, q], [x - w / 2, y - h * 0.94, q * 1.6]], hex, [1, 1, 0.86, 0.86], [0, 0, s]); });
}
function woodpile(B, o, height) { const y = height(o.x, o.z); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const x = (i - (3 - r) / 2) * 0.24; B.at(o.x, y + 0.04 + r * 0.2, o.z, o.yaw); B.box(x, 0.09, 0, 0.2, 0.2, 0.56, i % 2 ? 0x8a6440 : 0x775233, 0.8, 1.05, 0, 0.3 * ((i + r) % 3 - 1)); } }
function bench(B, o, height) { B.at(o.x, height(o.x, o.z), o.z, o.yaw); B.box(0, 0.26, 0, 0.9, 0.06, 0.28, P.timber, 0.95, 1.12); for (const s of [-1, 1]) B.box(s * 0.34, 0.08, 0, 0.08, 0.34, 0.22, P.dark); B.box(0, 0.47, -0.14, 0.9, 0.2, 0.05, P.timber); }
function canopy(B, o, height) {   // a stretched cloth over the court's table, two colours in strips
  const hx = o.w / 2, hz = o.d / 2, ys = [];
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = spotOf(o, i * (hx - 0.08), k * (hz - 0.08)), y = height(p.x, p.z); ys.push(y); B.at(p.x, y, p.z, o.yaw); B.box(0, 0.75, 0, 0.09, 1.9, 0.09, P.timber); }
  const top = Math.max(...ys) + 1.58, m = height(o.x, o.z); B.at(o.x, 0, o.z, o.yaw); const Y = (a, b) => top + (b - 0.5) * -0.16 - 0.2 * Math.sin(a * Math.PI) * Math.sin(b * Math.PI), n = 6, q = 4;
  for (let i = 0; i < n; i++) for (let j = 0; j < q; j++) for (const s of [1, -1]) { const a = i / n, b = (i + 1) / n, c = j / q, d = (j + 1) / q, X = t => lerp(-hx - 0.1, hx + 0.1, t), Z = t => lerp(-hz - 0.14, hz + 0.14, t); B.face([[X(a), Y(a, c), Z(c)], [X(b), Y(b, c), Z(c)], [X(b), Y(b, d), Z(d)], [X(a), Y(a, d), Z(d)]], i % 2 ? o.hex2 : o.hex, s > 0 ? 1.02 : 0.66, [0, s, 0]); }
  B.at(o.x, m, o.z, o.yaw); B.box(0, 0.4, 0, 0.84, 0.06, 0.5, 0x94683f, 0.95, 1.12); for (const s of [-1, 1]) B.box(s * 0.3, 0.16, 0, 0.07, 0.5, 0.34, P.dark); B.box(-0.2, 0.49, 0.05, 0.16, 0.12, 0.16, 0xb8603a); B.box(0.14, 0.48, -0.06, 0.24, 0.1, 0.18, P.straw);
}
function lamppost(B, G, Lp, o, height) {
  const y = height(o.x, o.z); B.at(o.x, y, o.z, 0.6 + o.u); B.box(0, 0.06, 0, 0.24, 0.2, 0.24, P.stone); B.box(0, 0.82, 0, 0.08, 1.66, 0.08, P.timber); B.box(0.14, 1.6, 0, 0.36, 0.06, 0.06, P.timber);
  B.box(0.28, 1.5, 0, 0.24, 0.05, 0.24, P.dark); B.box(0.28, 1.21, 0, 0.20, 0.04, 0.20, P.dark); G.at(o.x, y, o.z, 0.6 + o.u); G.box(0.28, 1.36, 0, 0.16, 0.25, 0.16, HONEY, 1.0, 1.35, 0, 0, 2); const p = B.world([0.28, 0, 0]); Lp.push({ x: p[0], z: p[2], r: 2.5, k: 0.85 });
}
function pylon(B, G, Lp, o, height) {   // the Civic Shelter Pylon: cream stone, bronze bands, an amber lamp held by three arms
  const y = height(o.x, o.z); B.at(o.x, y, o.z, 0.3); G.at(o.x, y, o.z, 0.3);
  B.tube(0, -0.5, 0.2, 0, 0.56, 0.5, 8, P.stone, 0.75, 1.0); B.tube(0, 0.2, 0.42, 0, 0.36, 0.33, 8, 0xe9dcc0, 0.85, 1.0); B.tube(0, 0.42, 2.25, 0, 0.25, 0.155, 6, 0xf0e4ca, 0.82, 1.04);
  for (const q of [0.62, 1.42, 2.1]) B.tube(0, q, q + 0.09, 0, 0.27 - q * 0.04, 0.265 - q * 0.04, 6, 0xa8793c, 0.9, 1.05);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); B.box(c * 0.2, 2.42, s * 0.2, 0.34, 0.07, 0.07, 0xa8793c, 0.9, 1.08, -a, 0.7); B.box(c * 0.3, 2.74, s * 0.3, 0.06, 0.5, 0.07, 0xa8793c, 0.9, 1.08, -a, 0.12); G.face([[c * 0.262 - s * 0.03, 0.8, s * 0.262 + c * 0.03], [c * 0.262 + s * 0.03, 0.8, s * 0.262 - c * 0.03], [c * 0.222 + s * 0.03, 1.34, s * 0.222 - c * 0.03], [c * 0.222 - s * 0.03, 1.34, s * 0.222 + c * 0.03]], AMBER, 0.9, [c, 0, s]); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047, b = a + 1.047, r = 0.17, p = [Math.cos(a) * r, 2.78, Math.sin(a) * r], q = [Math.cos(b) * r, 2.78, Math.sin(b) * r], m = [Math.cos(a + 0.52), 0.3, Math.sin(a + 0.52)]; G.face([p, q, [0, 3.12, 0]], HONEY, 1.2, m); G.face([p, q, [0, 2.46, 0]], AMBER, 1.0, [m[0], -0.3, m[2]]); }
  Lp.push({ x: o.x, z: o.z, r: 2.9, k: 0.6 });
}
// the light that windows and lamps throw: soft squares on the ground and a bloom over each pane, all one sheet, seen at night only
function glows(THREE, panes, spots, height) {
  const pos = [], uv = [], col = [], c = [1, 0.62, 0.26], quad = (p, k) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(i === 0 || i === 3 ? 0 : 1, i < 2 ? 0 : 1); col.push(c[0] * k, c[1] * k, c[2] * k); } };
  for (const g of panes) { const a = g.w * 0.9, b = g.h * 0.9, [x, y, z] = g.m, [tx, tz] = g.t; quad([[x - tx * a, y - b, z - tz * a], [x + tx * a, y - b, z + tz * a], [x + tx * a, y + b, z + tz * a], [x - tx * a, y + b, z - tz * a]], g.k); }
  const N = 4; for (const s of spots) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const at = (a, b) => { const x = s.x + (a / N * 2 - 1) * s.r, z = s.z + (b / N * 2 - 1) * s.r; return [x, height(x, z) + 0.07, z]; }, uvs = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]], p = uvs.map(q => at(q[0], q[1])); for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); uv.push(uvs[k][0] / N, uvs[k][1] / N); col.push(c[0] * s.k, c[1] * s.k, c[2] * s.k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
}
function draw(THREE, pl, height) {
  const B = pen(), G = pen(), panes = [], spots = [], stacks = [];
  for (const [i, H] of pl.hamlets.entries()) {
    for (const [j, h] of H.homes.entries()) {
      B.seed(i * 31 + j * 7 + 3); G.seed(1); const g = { ...G, face: G.face };
      // panes are written from the house's own place, in both lists
      const at0 = B.at; B.at = (...q) => { at0(...q); G.at(...q); };
      if (h.kind === 'ter') stacked(B, g, panes, h, height); else if (h.kind === 'arc') workshop(B, g, panes, h, height); else cottage(B, g, panes, h, height, stacks);
      B.at = at0;
      for (const dx of doorsOf(h)) { const p = spotOf(h, dx, h.d / 2 + 0.9); spots.push({ x: p.x, z: p.z, r: 1.7, k: 0.42 }); }
    }
    if (H.well) well(B, H.well, height); for (const g of H.gardens) garden(B, g, height); if (H.wash) washline(B, H.wash, height); if (H.wood) woodpile(B, H.wood, height); if (H.bench) bench(B, H.bench, height); if (H.canopy) canopy(B, H.canopy, height);
    for (const l of H.lamps) lamppost(B, G, spots, l, height); pylon(B, G, spots, H.pylon, height);
  }
  return { solid: B.geometry(THREE, true), glass: G.geometry(THREE, false), light: glows(THREE, panes, spots, height), stacks };
}

// ---- the people. Every part of every one of them is the same soft bell in another size and colour: one draw call for all.
const COATS = [0xc98f45, 0xb5623c, 0xe3d3ae, 0x8f9f72, 0xd2a45e, 0xa9593a, 0xcdbb92, 0x7f9168], SKIN = [0xe0ac86, 0xc58c66, 0x8e5c40, 0xf0c6a4], HAIR = [0x4a3424, 0x2c221c, 0x8c6a42, 0xb9a88c, 0x6b3a26];
const PARTS = 8;   // two legs, coat, two arms, head, hair or hat, and what some of them carry
function bell(THREE) { const p = [[0.5, 0], [0.475, 0.3], [0.42, 0.62], [0.34, 0.82], [0.2, 0.95], [0, 1]].map(q => new THREE.Vector2(q[0], q[1])), g = new THREE.LatheGeometry(p, 9); g.computeVertexNormals(); return g; }
// env: height(x, z), the glow texture, the shell shader of the raids' wards, emit(smoke) and a seeded random
function make(THREE, pl, env) {
  const height = env.height, D = draw(THREE, pl, height), group = new THREE.Group(); group.name = 'town';
  const solidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.55, flatShading: true });
  const solid = new THREE.Mesh(D.solid, solidMat); solid.name = 'townSolid'; solid.castShadow = solid.receiveShadow = true; group.add(solid);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), glass = new THREE.Mesh(D.glass, glassMat); glass.name = 'townGlass'; group.add(glass);
  const lightMat = new THREE.MeshBasicMaterial({ map: env.glowTex, color: 0xffffff, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const light = new THREE.Mesh(D.light, lightMat); light.name = 'townLight'; light.renderOrder = 1; light.visible = false; group.add(light);
  // the walkers
  const n = WALKERS[pl.stage] || 8, r = env.rnd, folk = new THREE.InstancedMesh(bell(THREE), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0.55 }), n * PARTS);
  folk.name = 'townFolk'; folk.frustumCulled = false; folk.castShadow = true; folk.receiveShadow = true; folk.userData.highShadowOnly = true; folk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  folk.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * PARTS * 3), 3); folk.count = 0; folk.visible = false; group.add(folk);
  const c = new THREE.Color(), set = (i, hex, k = 1) => { c.setHex(hex).convertSRGBToLinear().multiplyScalar(k); folk.instanceColor.setXYZ(i, c.r, c.g, c.b); }, W = [];
  const share = pl.hamlets.map(H => H.homes.length), sum = share.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) {
    let k = 0, q = (i + 0.5) / n * sum; while (k < share.length - 1 && q > share[k]) { q -= share[k]; k++; }
    const H = pl.hamlets[k], home = H.home0[(i * 2 + k) % H.home0.length], coat = COATS[(i * 3 + k) % COATS.length], skin = SKIN[(r() * SKIN.length) | 0], small = i % 5 === 3 ? 0.72 : 0.94 + r() * 0.12;
    const o = i * PARTS, legs = [0x5b4a3a, 0x6a5138, 0x4f463c][i % 3]; set(o, legs); set(o + 1, legs); set(o + 2, coat); set(o + 3, coat, 0.9); set(o + 4, coat, 0.9); set(o + 5, skin); set(o + 6, i % 3 === 1 ? 0xd8b56a : HAIR[(r() * HAIR.length) | 0]); set(o + 7, i % 2 ? 0xb98a45 : 0xd8c8a6);
    // most are out when the base is first seen; some are at home
    const out = r() < 0.72, at = out ? H.stops[(r() * H.stops.length) | 0] : home;
    W.push({ H, home, size: small, hat: i % 3 === 1, load: i % 4 === 2, v: 0.62 + r() * 0.2, node: at, to: at, path: null, seg: 0, d: 0, x: H.nodes[at].x, z: H.nodes[at].z, y: 0, yaw: r() * 6.28, in: !out, wait: 1 + r() * 9, walk: 0, ph: r() * 6, k: out ? 1 : 0 });
  }
  folk.instanceColor.needsUpdate = true;
  // the ward: the raids' own shell shader in warm cream, one instance a hamlet
  const sg = new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), sa = new THREE.InstancedBufferAttribute(new Float32Array(pl.hamlets.length * 4), 4); sa.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('aShell', sa);
  const wardMat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(1.0, 0.70, 0.34) }, uTime: { value: 0 } }, vertexShader: env.shell[0], fragmentShader: env.shell[1], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const ward = new THREE.InstancedMesh(sg, wardMat, pl.hamlets.length); ward.name = 'townWard'; ward.frustumCulled = false; ward.renderOrder = 3; ward.visible = false; group.add(ward);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qy = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(0, 1, 0);
  pl.hamlets.forEach((H, i) => { ward.setMatrixAt(i, M.compose(V.set(H.ward.x, height(H.ward.x, H.ward.z) - 0.9, H.ward.z), Q.identity(), S.set(H.ward.r, H.ward.h, H.ward.r))); });
  const T = { group, plan: pl, folk, ward, light, glass, solid, W, k: 0, up: 0, alarm: 0, first: true, puff: 0, tris: (D.solid.attributes.position.count + D.glass.attributes.position.count + D.light.attributes.position.count) / 3 };
  const setPath = (w, to) => { const p = [w.node]; let i = w.node; for (let g = 0; i !== to && g < 40; g++) { i = w.H.next[i][to]; if (i < 0) break; p.push(i); } w.path = p; w.seg = 0; w.d = 0; w.to = to; };
  const homeOf = (w, from) => { let b = -1, bd = Infinity; for (const d of w.H.home0) if (w.H.dist[from][d] < bd) { bd = w.H.dist[from][d]; b = d; } return b; };
  // an attack: everyone turns where they stand and takes the shortest way through the nearest door
  const flee = w => {
    if (w.in) return;
    w.flee = 1; if (w.goIn) return;
    w.wait = 0; let from = w.node, lead = 0;
    if (w.path && w.seg < w.path.length - 1) { const a = w.path[w.seg], b = w.path[w.seg + 1], L = w.H.dist[a][b] || 0.01, da = homeOf(w, a), db = homeOf(w, b); if (w.H.dist[a][da] + w.d < w.H.dist[b][db] + L - w.d) { from = a; lead = L - w.d; w.path = [b, a]; w.seg = 0; w.d = lead; w.rest = da; w.node = a; } else { w.path = [a, b]; w.seg = 0; w.rest = db; w.node = b; } w.to = w.node; return; }
    w.node = from; setPath(w, homeOf(w, from));
  };
  // f: dt, t, alarm (0 peace, 1 a siege stands outside, 2 a fight), night 0..1, glow 0..1 (how lit the windows are), low, calm (reduced motion), still
  T.frame = f => {
    const on = f.alarm > 0, dt = Math.min(0.1, f.dt);
    // windows: dark amber glass by day, and lamps at night
    const g = clamp(f.glow, 0, 1); glassMat.color.setRGB(lerp(0.34, 1.5, g), lerp(0.31, 1.42, g), lerp(0.30, 1.3, g));
    light.visible = g > 0.02 && !f.low; lightMat.opacity = 0.85 * g * g;
    // the ward
    const want = on && !f.low ? 1 : 0; if (T.first) T.up = want; else T.up = clamp(T.up + (want ? dt / (f.calm ? 0.8 : 1.6) : -dt / (f.calm ? 0.8 : 1.3)), 0, 1);
    ward.visible = T.up > 0.001;
    if (ward.visible) { if (!f.still && !f.calm) wardMat.uniforms.uTime.value += dt * 0.55; const k = smooth(T.up), breathe = f.calm ? 0 : 0.06 * Math.sin(f.t * 1.3); pl.hamlets.forEach((H, i) => sa.setXYZW(i, (0.50 + 0.16 * g + breathe) * (f.calm ? k : 1), f.calm ? 0.2 : 0.2 + 0.7 * Math.max(0, Math.sin(k * Math.PI)), f.calm ? 0 : 1 - k, i * 3 + 1)); sa.needsUpdate = true; }
    // chimneys: a thread of smoke from two or three hearths, more of them in the evening
    if (env.emit && !f.low && !f.still && !f.calm && f.alarm < 2 && D.stacks.length) { T.puff -= dt; if (T.puff <= 0) { T.puff = lerp(1.1, 0.5, g); const q = D.stacks[(Math.floor(f.t / 9) * 3 + ((Math.random() * 2) | 0)) % D.stacks.length]; env.emit(q); } }
    // the people
    if (f.low || f.off) { folk.visible = false; folk.count = 0; for (const w of W) w.in = on ? true : w.in; T.first = false; T.alarm = f.alarm; return; }
    const rose = on && !T.alarm, fell = !on && T.alarm; T.alarm = f.alarm;
    let k = 0; const Y = height;
    for (const [i, w] of W.entries()) {
      const H = w.H, N = H.nodes;
      if (f.few && i % 2) { w.in = true; w.path = null; w.goIn = w.goOut = 0; w.node = w.home; continue; }
      if (on && (T.first || (f.still && rose))) { w.in = true; w.path = null; w.goIn = w.goOut = 0; w.node = w.home; w.k = 0; }
      else if (rose) flee(w);
      if (fell) { w.wait = 0.8 + Math.random() * 6; w.flee = 0; w.rest = null; }
      const speed = (w.flee ? 2.3 : w.v * (f.calm ? 0.6 : 1)) * (w.size < 0.8 ? 0.95 : 1);
      w.walk = 0;
      if (f.still) { if (!w.in && w.path) { w.node = w.to; w.path = null; } if (!on && w.in && i % 3) { w.in = false; w.node = H.stops[(i * 5) % H.stops.length]; w.k = 1; } if (!w.in) { const q = N[w.node]; w.x = q.x; w.z = q.z; if (q.look != null) w.yaw = Math.PI / 2 - q.look; } }
      else if (w.goIn || w.goOut) {   // over the doorstep
        const q = N[w.node], L = Math.hypot(q.ix - q.x, q.iz - q.z); w.d += speed * dt; const u = clamp(w.d / L, 0, 1), a = w.goIn ? u : 1 - u; w.x = lerp(q.x, q.ix, a); w.z = lerp(q.z, q.iz, a); w.step = a; w.walk = 1; w.yawTo = Math.atan2((q.ix - q.x) * (w.goIn ? 1 : -1), (q.iz - q.z) * (w.goIn ? 1 : -1));
        if (u >= 1) { if (w.goIn) { w.in = true; w.goIn = 0; w.flee = 0; w.home = w.node; w.wait = 5 + Math.random() * 16; } else { w.goOut = 0; w.step = 0; w.wait = 0; } }
      } else if (w.in) {
        if (!on) { w.wait -= dt; if (w.wait <= 0) { const out = W.filter(q => !q.in).length; if (out < W.length * (f.night > 0.55 ? 0.42 : 0.8)) { w.in = false; w.goOut = 1; w.d = 0; w.node = w.home; } else w.wait = 3 + Math.random() * 7; } }
      } else if (w.path) {
        const a = N[w.path[w.seg]], b = N[w.path[w.seg + 1]];
        if (!b) { w.path = null; w.node = w.to; }
        else { const L = Math.hypot(b.x - a.x, b.z - a.z) || 0.01; w.d += speed * dt; w.walk = 1; const u = clamp(w.d / L, 0, 1); w.x = lerp(a.x, b.x, u); w.z = lerp(a.z, b.z, u); w.yawTo = Math.atan2(b.x - a.x, b.z - a.z); if (u >= 1) { w.seg++; w.d = 0; w.node = w.path[w.seg]; if (w.seg >= w.path.length - 1) { w.path = null; w.node = w.to; } } }
        if (!w.path) { if (w.flee) { if (w.rest != null && w.rest !== w.node) { const r2 = w.rest; w.rest = null; setPath(w, r2); } else { w.rest = null; w.goIn = 1; w.d = 0; } } else if (N[w.node].door) { w.goIn = 1; w.d = 0; } else { w.wait = 3 + Math.random() * 9; const q = N[w.node]; if (q.look != null) w.yawTo = Math.PI / 2 - q.look; } }
      } else if (w.flee) { w.rest = null; setPath(w, homeOf(w, w.node)); if (w.path.length < 2) { w.path = null; w.goIn = 1; w.d = 0; } }
      else { w.wait -= dt; if (w.wait <= 0) { const go = Math.random() < (f.night > 0.55 ? 0.62 : 0.3) ? w.home : H.stops[(Math.random() * H.stops.length) | 0]; if (go !== w.node) { setPath(w, go); if (w.path.length < 2) w.path = null; } else w.wait = 2; } }
      w.k = w.in ? 0 : 1; if (!w.k) continue;
      if (w.yawTo != null) { let d = w.yawTo - w.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; w.yaw += d * (f.still ? 1 : Math.min(1, dt * (w.flee ? 12 : 7))); }
      const ground = Y(w.x, w.z); let y = ground; if (w.goIn || w.goOut) { const h = N[w.node].home; y = lerp(ground, h.floor, smooth(w.step * 1.35)); }
      w.ph += dt * speed * 7.4; const z = w.size, sw = w.walk ? Math.sin(w.ph) : 0, bob = w.walk && !f.calm ? Math.abs(Math.cos(w.ph)) * 0.022 : 0, lean = w.flee && w.walk ? 0.24 : 0, cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), o = k * PARTS;
      const put = (j, lx, ly, lz, sx, h2, sz, pitch = 0, roll = 0) => { ly *= z; lx *= z; lz *= z; const fz = lz + ly * lean * 0.5; E.set(pitch + lean * 0.5, w.yaw, roll, 'YXZ'); folk.setMatrixAt(o + j, M.compose(V.set(w.x + lx * cy + fz * sy, y + ly + bob, w.z - lx * sy + fz * cy), Q.setFromEuler(E), S.set(sx * z, h2 * z, sz * z))); };
      put(0, -0.075, 0, sw * 0.07, 0.11, 0.3, 0.12, -sw * 0.5); put(1, 0.075, 0, -sw * 0.07, 0.11, 0.3, 0.12, sw * 0.5);
      put(2, 0, 0.17, 0, 0.36, 0.56, 0.30); put(3, -0.165, 0.38, 0.02 - sw * 0.05, 0.10, 0.30, 0.11, sw * 0.45, 0.12); put(4, 0.165, 0.38, 0.02 + sw * 0.05, 0.10, 0.30, 0.11, -sw * 0.45, -0.12);
      put(5, 0, 0.67, 0.01, 0.21, 0.25, 0.21); if (w.hat) put(6, 0, 0.82, 0, 0.36, 0.13, 0.36); else put(6, 0, 0.78, -0.02, 0.235, 0.165, 0.235);
      if (w.load && !w.flee) put(7, 0, 0.36, 0.20, 0.22, 0.17, 0.18); else put(7, 0, 0.3, 0, 0.01, 0.01, 0.01);
      for (let j = 0; j < PARTS; j++) colourOf(i, o + j, j);
      k++;
    }
    folk.count = k * PARTS; folk.visible = k > 0; folk.instanceMatrix.needsUpdate = true; if (folk.instanceColor.needs) { folk.instanceColor.needs = false; folk.instanceColor.needsUpdate = true; }
    T.first = false;
  };
  // those who are out come first in the list, so each slot takes the colours of whoever stands in it
  const own = Float32Array.from(folk.instanceColor.array), slot = new Int16Array(n).fill(-1);
  function colourOf(i, at, j) { const s = (at / PARTS) | 0; if (j === 0) { if (slot[s] === i) return; slot[s] = i; for (let q = 0; q < PARTS * 3; q++) folk.instanceColor.array[s * PARTS * 3 + q] = own[i * PARTS * 3 + q]; folk.instanceColor.needs = true; } }
  return T;
}
const api = { SITES, NODES, stageOf, plan, shelf, wear, orchard, draw, make, inRect, segDist, WARD, SHELF, WALKERS };
if (typeof window !== 'undefined') window.SNSTown = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
