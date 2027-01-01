// Signal and Static 1.2.0: where the Alloy Lodes, the steaming vents and the drones' ways of an enemy base lie (looks only).
// Worked out from the raid as it stands: its arena, its structures, its obstacles, its landing arcs. The base's key is the only
// seed, so a base always looks the same. Nothing here touches the rules: no save, no shared random numbers, R is only read.
// World3d draws it; tests/enemy_yard_test.cjs asks it about every base.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = (a, b) => Math.sqrt(a * a + b * b);
  const T = {
    n: [7, 9], nMin: 5,         // lodes in the patch: what is wished for, and the fewest
    rim: 2,                     // the outer edge of the painted landing ring, out from the arena's edge
    out: 4.3, outReef: 3.2,     // how far outside the arena the middle of the patch lies; on a reef the ground ends sooner
    air: 1.1,                   // free ground between a lode or vent and anything solid
    land: 1.6,                  // and between it and the ground that ships land on and squads walk in over
    wide: 0.35, loose: 2.6,     // spacing of the clumps, and how far apart a vent and a lode stand
    low: 1.15, easy: 1.9,       // free air a drone keeps to what it flies round: at least, and where there is room
  };
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---- distances, 0 or less: inside
  function segDist(x, z, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, k = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0;
    return hyp(x - ax - dx * k, z - az - dz * k);
  }
  function polyDist(P, x, z) {
    let d = Infinity, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1]));
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside ? -d : d;
  }
  // an obstacle of the arena as the rules keep it: a box (w by h, turned by rot if at all) or a circle
  function obstacleDist(o, x, z) {
    if (o.w > 0 && o.h > 0) {
      let dx = x - o.x, dz = z - o.y;
      if (o.rot) { const c = Math.cos(o.rot), s = Math.sin(o.rot), t = dx * c + dz * s; dz = dz * c - dx * s; dx = t; }
      const ex = Math.abs(dx) - o.w / 2, ez = Math.abs(dz) - o.h / 2;
      return ex > 0 && ez > 0 ? hyp(ex, ez) : Math.max(ex, ez);
    }
    return o.r > 0 ? hyp(x - o.x, z - o.y) - o.r : Infinity;
  }
  // ---- the ground that belongs to the landing: every arc, and the way from it to each core. null: the whole ring is open
  function landingGround(R) {
    const ar = R.arenaR || 14, Z = Array.isArray(R.dropZones) ? R.dropZones.filter(d => d && d.a0 != null && d.a1 != null) : [], out = [];
    if (!Z.length) return null;
    for (const d of Z) {
      let span = d.a1 - d.a0; while (span <= 0) span += TAU;
      if (span >= TAU - 1e-4) return null;
      const n = Math.max(2, Math.ceil(span / 0.12)), at = (i, r) => [Math.cos(d.a0 + span * i / n) * r, Math.sin(d.a0 + span * i / n) * r];
      const band = []; for (let i = 0; i <= n; i++) band.push(at(i, ar + 9)); for (let i = n; i >= 0; i--) band.push(at(i, ar - 2.1));
      out.push(band);
      for (const b of R.buildings || []) if (b.isCore) { const way = [[b.x, b.y]]; for (let i = 0; i <= n; i++) way.push(at(i, ar + 9)); out.push(way); }
    }
    return out;
  }
  // skip: the core a drone is on its way to, and then only what stands up counts (a chasm is no wall to something that flies)
  function solidDist(R, x, z, skip) {
    let d = Infinity;
    for (const b of R.buildings || []) if (b !== skip) d = Math.min(d, hyp(x - b.x, z - b.y) - (b.r || 1.6));
    for (const o of R.obstacles || []) if (o && !(skip && (o.kind === 'chasm' || o.kind === 'reef_gap'))) d = Math.min(d, obstacleDist(o, x, z));
    if (!skip) for (const p of R.phaseAnchors || []) if (p) d = Math.min(d, hyp(x - p.x, z - p.y) - 3.1);
    return d;
  }
  function landDist(R, ground, x, z) {
    if (!ground) return hyp(x, z) - ((R.arenaR || 14) + T.rim);
    let d = Infinity; for (const P of ground) d = Math.min(d, polyDist(P, x, z));
    return d;
  }
  // the seaward side of a coast (world3d.js coastDistance): under 0 is land
  const coast = (x, z, edge) => 0.8 * x + 0.6 * z - edge - 2 * Math.sin((-0.6 * x + 0.8 * z) * 0.21);
  // Round the arena (degrees, 0 to the right, 90 toward the camera), which bearings just outside it a player sees while scouting:
  // on a wide screen, on a phone held upright and on a phone held sideways. The panels hide the rest.
  function seen(deg, ar) {
    const a = ((deg + 90) % 360 + 360) % 360 - 90, big = ar >= 18;
    return [(a >= -42 && a <= 58) || (a >= 128 && a <= 215), (a >= -90 && a <= -30) || a >= 208 || (big && a >= 44 && a <= 128), (a >= -19 && a <= 50) || (a >= 142 && a <= 200)];
  }
  const underLantern = (deg, ar) => { const a = (deg % 360 + 360) % 360; return a > (ar >= 18 ? 168 : 158) && a < 218; };   // it holds station over this side

  // o.water: 'coast' (sea on the near right), 'offshore' (a deck on stilts) or nothing
  function places(R, o) {
    o = o || {};
    const ar = R.arenaR || 14, r = rng(hash((R.key || 'base') + '|' + ar)), K = clamp(Math.pow(ar / 14, 0.72), 1, 1.6);
    const reef = R.arenaType === 'reef_platforms', ground = landingGround(R);
    const core = (R.buildings || []).find(b => b.isCore && !b.wingCore) || (R.buildings || []).find(b => b.isCore) || { x: 0, y: 0, r: 2.2 };
    const far = ar + (reef ? 5.5 : o.water === 'offshore' ? 7.6 : 9);
    const dry = (x, z, w) => hyp(x, z) + w <= far && (o.water !== 'coast' || reef || coast(x, z, ar + 9) < -3.4 - w);
    const free = (x, z, w) => dry(x, z, w) && solidDist(R, x, z) >= w + T.air && landDist(R, ground, x, z) >= w + (ground ? T.land : 0);
    // ---- the patch: one unbroken arc round the arena, bowed or swelling like the fields at home
    const want = T.n[0] + Math.floor(r() * (T.n[1] - T.n[0] + 1)), swell = r() * TAU, bow = r() < 0.5 ? 1 : -1, lean = (r() - 0.5) * 12;
    const size = [], jit = [], turn = [];
    for (let i = 0; i < T.n[1]; i++) { size.push([1.28, 0.9, 1.1][(i + Math.floor(swell)) % 3] * (0.94 + r() * 0.12)); jit.push(r() - 0.5); turn.push(r() * TAU); }
    // rows: 2 where the gap is narrow, every other lode then stands behind
    const lay = (mid, n, out, k, rows) => {
      const L = [], rad = ar + out; let len = 0;
      for (let i = 0; i < n; i++) { const w = size[i] * k * 1.02; if (i) len += (w + L[i - 1].r + T.wide * k) * (rows > 1 ? 0.62 : 1); L.push({ s: size[i] * k, r: w, at: len, yaw: turn[i] }); }
      for (const [i, q] of L.entries()) {
        const u = n > 1 ? i / (n - 1) : 0.5, hump = Math.sin(Math.PI * u), R0 = rad + (bow > 0 ? hump : 1 - hump) * 0.8 * k * (reef ? 0.3 : 1) + jit[i] * 0.5 * k * (reef ? 0.4 : 1) + (rows > 1 && i % 2 ? 2.1 * k : 0);
        const a = mid * DEG + (q.at - len / 2) / rad; q.x = Math.cos(a) * R0; q.z = Math.sin(a) * R0; q.deg = a / DEG;
      }
      return L;
    };
    let best = null, score = -1e9;
    for (const [k, less] of [[K, 0], [K * 0.84, 2.5], [K * 0.7, 5]]) for (const rows of reef || !ground ? [1] : [1, 2]) {
      for (let n = want; n >= T.nMin; n--) for (const out of reef ? [T.outReef, T.outReef - 0.5] : [T.out, T.out + 1.1, T.out - 0.7]) for (let m = -80; m <= 158; m += 3) {
        const L = lay(m, n, out, k, rows), v = [0, 0, 0]; if (L[0].deg < 125 && L[n - 1].deg > 57) continue;   // at the back and on the flanks, never in front of the base
        for (const q of L) seen(q.deg, ar).forEach((y, i) => { if (y) v[i]++; });
        const sc = v[0] * 1.2 + v[1] + v[2] + 4 * (Math.min(v[0], 5) + Math.min(v[1], 5) + Math.min(v[2], 3)) + n * 1.5 - Math.abs(m + 28 + lean) * 0.03 - Math.abs(out - T.out) * 0.4 - less - (rows > 1 ? 4 : 0);
        if (sc <= score || !L.every(q => !underLantern(q.deg, ar) && free(q.x, q.z, q.r))) continue;
        score = sc; best = L;
      }
    }
    const lodes = (best || []).map(q => ({ x: q.x, z: q.z, s: q.s, r: q.r, yaw: q.yaw }));
    const mid = lodes.length ? lodes.reduce((a, q) => ({ x: a.x + q.x / lodes.length, z: a.z + q.z / lodes.length }), { x: 0, z: 0 }) : null;
    // ---- the vents: each on a side of its own, so that every shape of screen shows one
    const vents = [], count = r() < 0.6 ? 3 : 2, cover = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      let pick = null, top = -1e9;
      for (const wide of [7, 5.2]) {
        for (let d = -96; d < 264; d += 4) for (const e of [0, 1.3]) {
          const a = d + (r() - 0.5) * 3, out = (reef ? 3.2 : o.water === 'offshore' ? 5.3 : 4) + (reef ? e * 0.3 : e), w = (1.05 + 0.2 * ((i + 1) % 2)) * K, x = Math.cos(a * DEG) * (ar + out), z = Math.sin(a * DEG) * (ar + out);
          if (underLantern(a, ar) || !free(x, z, w)) continue;
          const gL = lodes.reduce((g, q) => Math.min(g, hyp(q.x - x, q.z - z) - q.r - w), 99), gV = vents.reduce((g, q) => Math.min(g, hyp(q.x - x, q.z - z)), 99);
          if (gL < T.loose * K || gV < wide * K) continue;
          const v = seen(a, ar); let sc = r() * 1.2 - (d > 62 && d < 118 ? 3 : 0) + Math.min(gV, 30) * 0.03 - Math.max(0, gL - 9 * K) * 0.02;
          v.forEach((y, j) => { if (y) sc += cover[j] ? 0.5 : 3; });
          if (sc > top) { top = sc; pick = { x, z, r: w, v }; }
        }
        if (pick) break;
      }
      if (!pick) break;
      pick.v.forEach((y, j) => { if (y) cover[j]++; }); vents.push({ x: pick.x, z: pick.z, r: pick.r });
    }
    const P = { key: R.key, ar, K, lodes, vents, mid, core: { id: core.id, x: core.x, z: core.y, r: core.r || 2.2 }, paths: [] };
    return P;
  }

  // ---- the drones' ways: from each lode they work to the edge of the core, round everything that stands. One search outward from the core
  // over a coarse grid, then each way is pulled tight and its corners are rounded. [x, z] points, the lode's end first.
  function ways(R, P) {
    const nL = P.lodes.length; if (!nL) return [];
    const n = clamp(Math.round(nL * 0.8), 4, 8), core = (R.buildings || []).find(b => b.id === P.core.id) || null, C = P.core, half = P.ar + 9, st = 1.2, N = Math.ceil(half * 2 / st) + 1;
    const X = i => -half + i * st, near = v => clamp(Math.round((v + half) / st), 0, N - 1);
    const dist = new Float32Array(N * N), cost = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) dist[j * N + i] = solidDist(R, X(i), X(j), core);
    const s0 = near(C.z) * N + near(C.x), heap = [[0, s0]]; cost[s0] = 0;
    const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) {
      const [d, k] = pop(); if (d > cost[k]) continue;
      const i = k % N, j = (k - i) / N;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const x = i + a, y = j + b; if ((!a && !b) || x < 0 || y < 0 || x >= N || y >= N) continue;
        const q = y * N + x, g = dist[q], w = hyp(a, b) * (g < T.low ? 30 : g < T.easy ? 2.5 : g < T.easy + 0.8 ? 1.2 : 1), c = d + w;   // through a wall only where there is no other way
        if (c < cost[q]) { cost[q] = c; from[q] = k; push([c, q]); }
      }
    }
    const open = (ax, az, bx, bz, g) => { const l = hyp(bx - ax, bz - az), m = Math.ceil(l / 0.5); for (let i = 1; i < m; i++) if (solidDist(R, ax + (bx - ax) * i / m, az + (bz - az) * i / m, core) < g) return false; return true; };
    const out = [];
    for (let d = 0; d < n; d++) {
      const li = Math.floor((d + 0.5) * nL / n) % nL, L = P.lodes[li], dx = C.x - L.x, dz = C.z - L.z, dl = hyp(dx, dz) || 1;
      const sx = L.x + dx / dl * (L.r + 0.5 * P.K), sz = L.z + dz / dl * (L.r + 0.5 * P.K);
      const raw = [[sx, sz]]; for (let k = from[near(sz) * N + near(sx)], g = 0; k >= 0 && g < 400; k = from[k], g++) raw.push([X(k % N), X((k - k % N) / N)]);
      raw[raw.length - 1] = [C.x, C.z];
      const pts = [raw[0]];   // pulled tight
      for (let i = 0; i < raw.length - 1;) { let j = raw.length - 1; while (j > i + 1 && !open(raw[i][0], raw[i][1], raw[j][0], raw[j][1], T.easy)) j--; if (j === i + 1) { j = raw.length - 1; while (j > i + 1 && !open(raw[i][0], raw[i][1], raw[j][0], raw[j][1], T.low)) j--; j = Math.min(j, i + 3); } pts.push(raw[j]); i = j; }
      let way = pts;
      for (let pass = 0; pass < 2; pass++) {   // corners rounded, never nearer than they were to a wall
        const w = [way[0]];
        for (let i = 1; i < way.length - 1; i++) { const a = way[i - 1], b = way[i], c = way[i + 1], p = [b[0] + (a[0] - b[0]) * 0.28, b[1] + (a[1] - b[1]) * 0.28], q = [b[0] + (c[0] - b[0]) * 0.28, b[1] + (c[1] - b[1]) * 0.28]; if (open(p[0], p[1], q[0], q[1], T.low * 0.8)) w.push(p, q); else w.push(b); }
        w.push(way[way.length - 1]); way = w;
      }
      const edge = C.r + 0.55;   // the last stretch ends at the core's foot
      while (way.length > 2 && hyp(way[way.length - 2][0] - C.x, way[way.length - 2][1] - C.z) < edge) way.splice(way.length - 2, 1);
      const a = way[way.length - 2], l = hyp(C.x - a[0], C.z - a[1]) || 1;
      way[way.length - 1] = [C.x - (C.x - a[0]) / l * edge, C.z - (C.z - a[1]) / l * edge];
      out.push(Object.assign({ lode: li, pts: way }, table(R, way, core)));
    }
    return out;
  }
  // the way in even steps, [x, z, rise, room]: where it has to cross something that stands, the drone rises over it in good time; room, 0 to 1,
  // is how far apart the lane in and the lane out may lie there
  const STEP = 0.5;
  function table(R, way, core) {
    const tab = []; let len = 0;
    for (let i = 1; i < way.length; i++) len += hyp(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
    const n = Math.max(2, Math.round(len / STEP)), up = [], free = []; let i = 1, at = 0, l = hyp(way[1][0] - way[0][0], way[1][1] - way[0][1]);
    for (let k = 0; k <= n; k++) {
      const d = len * k / n; while (i < way.length - 1 && d > at + l) { at += l; i++; l = hyp(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]); }
      const u = l ? Math.min(1, (d - at) / l) : 0, x = way[i - 1][0] + (way[i][0] - way[i - 1][0]) * u, z = way[i - 1][1] + (way[i][1] - way[i - 1][1]) * u;
      const g = solidDist(R, x, z, core); tab.push([x, z, 0, 1]); free.push(clamp((g - 1.1) / 0.9, 0, 1)); if (g < 0.8) up.push(k);
    }
    for (const k of up) for (let j = Math.max(0, k - 8); j <= Math.min(n, k + 8); j++) { const q = Math.max(0, Math.abs(j - k) - 1) / 7, v = 1 - q * q * (3 - 2 * q); if (v > tab[j][2]) tab[j][2] = v; }
    for (let k = 0; k <= n; k++) { let sum = 0; for (let j = -3; j <= 3; j++) { let m = 1; for (let h = -3; h <= 3; h++) m = Math.min(m, free[clamp(k + j + h, 0, n)]); sum += m; } tab[k][3] = sum / 7; }
    return { tab, len };
  }
  // is there something of the yard within w of this spot? (trees, rocks and lamps give way). path: the drones' ways count too
  function near(P, x, z, w, path) {
    if (!P) return false;
    if (P.lodes.some(q => hyp(q.x - x, q.z - z) < q.r + w) || P.vents.some(q => hyp(q.x - x, q.z - z) < q.r + w)) return true;
    return !!path && P.paths.some(p => { for (let i = 1; i < p.pts.length; i++) if (segDist(x, z, p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]) < w) return true; return false; });
  }
  function plan(R, o) { const P = places(R, o); P.paths = ways(R, P); return P; }   // the whole of it; world3d.js asks for the two halves in two steps of its loading
  const API = { plan, places, ways, near, landingGround, landDist, solidDist, obstacleDist, polyDist, coast, TUNE: T };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SNSEnemyYard = API;
})(typeof window !== 'undefined' ? window : globalThis);
