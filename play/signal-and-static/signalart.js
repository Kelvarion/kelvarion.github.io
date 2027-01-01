// Signal and Static: SIGNAL's own hardware drawn in code (1.1.2, ruling 514). Two models:
//   relay   the Outpost Relay, Forward Command's smaller sister: poured plinth, slate armour, corner buttresses, gun bastion,
//           comms housing with a gantry mast for the dish. Same footprint, chute walls, emitter seat and dish as before.
//   lantern the Lantern with its new head (a cut crystal inside two counter-turning cubes, focusing rings and coils) and its
//           four looks, Mk I to Mk IV.
// world3d.js hands over its material helpers (kit) and calls lanternTick every frame. Shapes are built once and shared.
(function (root) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;

  // ================================================================ shapes
  // A bag collects parts by material name; each name becomes one mesh. Every part is flat triangles with the plate picture
  // laid on at one scale, so seams and rivets keep their size on a long wall and on a small block alike.
  const saw = x => Math.abs((x % 2 + 2) % 2 - 1);
  function makeBag(T) {
    const bins = {}, v = new T.Vector3(), nm = new T.Vector3(), M = new T.Matrix4(), N3 = new T.Matrix3(), Q = new T.Quaternion(), E = new T.Euler(), P0 = new T.Vector3(), ONE = new T.Vector3(1, 1, 1);
    const bin = mat => bins[mat] || (bins[mat] = { p: [], n: [] });
    // geometry in its own frame, put down by a matrix
    function put(mat, geo, m) {
      const b = bin(mat), g = geo.index ? geo.toNonIndexed() : geo, pa = g.attributes.position, na = g.attributes.normal;
      N3.getNormalMatrix(m);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m); nm.fromBufferAttribute(na, i).applyMatrix3(N3).normalize();
        b.p.push(v.x, v.y, v.z); b.n.push(nm.x, nm.y, nm.z);
      }
      if (g !== geo) g.dispose(); geo.dispose();
    }
    const at = (x, y, z, rx, ry, rz) => M.compose(P0.set(x, y, z), Q.setFromEuler(E.set(rx || 0, ry || 0, rz || 0, 'YXZ')), ONE);
    const box = (mat, w, h, d, x, y, z, rx, ry, rz) => put(mat, new T.BoxGeometry(w, h, d), at(x, y, z, rx, ry, rz));
    const cyl = (mat, r1, r0, h, x, y, z, seg, rx, ry, rz) => put(mat, new T.CylinderGeometry(r1, r0, h, seg || 10), at(x, y, z, rx, ry, rz));
    const ring = (mat, r, tube, x, y, z, rx, ry, rz, seg, tseg) => put(mat, new T.TorusGeometry(r, tube, tseg || 5, seg || 24), at(x, y, z, rx, ry, rz));
    const ball = (mat, r, x, y, z) => put(mat, new T.SphereGeometry(r, 8, 6), at(x, y, z));
    // a convex solid: outlines of equal length stacked up; its faces are turned outward from its own middle
    function stack(mat, rows) {
      const b = bin(mat), n = rows[0].o.length, c = new T.Vector3(); let k = 0;
      for (const r of rows) for (const q of r.o) { c.x += q[0]; c.y += r.y; c.z += q[1]; k++; }
      c.multiplyScalar(1 / k);
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), F = new T.Vector3();
      const tri = (a, bb, d) => {
        A.set(...a); B.set(...bb); C.set(...d);
        F.copy(B).sub(A).cross(v.copy(C).sub(A)); if (F.lengthSq() < 1e-12) return;
        F.normalize();
        if (F.dot(v.copy(A).sub(c)) < 0) { F.negate(); v.copy(B); B.copy(C); C.copy(v); }
        for (const q of [A, B, C]) { b.p.push(q.x, q.y, q.z); b.n.push(F.x, F.y, F.z); }
      };
      const pt = (r, i) => [r.o[i % n][0], r.y, r.o[i % n][1]];
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = pt(rows[j], i), d = pt(rows[j], i + 1), e = pt(rows[j + 1], i + 1), f = pt(rows[j + 1], i); tri(a, d, e); tri(a, e, f); }
      for (const r of [rows[0], rows[rows.length - 1]]) for (let i = 1; i + 1 < n; i++) tri(pt(r, 0), pt(r, i), pt(r, i + 1));
    }
    // an outline drawn in by d (convex outlines only)
    function inset(o, d) {
      const n = o.length; let cx = 0, cz = 0; for (const q of o) { cx += q[0] / n; cz += q[1] / n; }
      const L = o.map((a, i) => { const q = o[(i + 1) % n]; let nx = q[1] - a[1], nz = a[0] - q[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; } return [nx, nz, nx * a[0] + nz * a[1] - d]; });
      return o.map((_, i) => { const a = L[(i + n - 1) % n], c = L[i], D = a[0] * c[1] - a[1] * c[0]; return Math.abs(D) < 1e-6 ? [o[i][0] - c[0] * d, o[i][1] - c[1] * d] : [(a[2] * c[1] - a[1] * c[2]) / D, (a[0] * c[2] - a[2] * c[0]) / D]; });
    }
    // a block between two outlines with a bevelled top edge
    const loft = (mat, o0, o1, y0, y1, bev) => stack(mat, bev ? [{ o: o0, y: y0 }, { o: o1, y: y1 - bev }, { o: inset(o1, bev), y: y1 }] : [{ o: o0, y: y0 }, { o: o1, y: y1 }]);
    const beam = (mat, a, c, w, d) => {
      const A = new T.Vector3(...a), D = new T.Vector3(...c).sub(A), l = D.length();
      M.compose(A.addScaledVector(D, 0.5), Q.setFromUnitVectors(v.set(0, 1, 0), D.normalize()), ONE);
      put(mat, new T.BoxGeometry(w, l, d || w), M);
    };
    const pipe = (mat, pts, r) => { for (let i = 0; i + 1 < pts.length; i++) { beam(mat, pts[i], pts[i + 1], r * 1.8); if (i) box(mat, r * 2.3, r * 2.3, r * 2.3, ...pts[i]); } };
    // a face in the ground plane: n its outward normal (x, z), c a point of it. Parts are placed by t along it, out of it, y up.
    function face(cx, cz, nx, nz) {
      const ry = Math.atan2(nx, nz), tx = Math.cos(ry), tz = -Math.sin(ry);
      const pos = (t, out, y) => [cx + tx * t + nx * out, y, cz + tz * t + nz * out];
      const f = (mat, t, out, y, w, d, h, tilt) => { const q = pos(t, out, y); box(mat, w, h, d, q[0], q[1], q[2], tilt || 0, ry, 0); };
      f.quad = (mat, pts, out) => {   // a flat shape on the face, [t, y] each
        const b = bin(mat);
        for (let i = 1; i + 1 < pts.length; i++) for (const k of [0, i, i + 1]) { const q = pos(pts[k][0], out, pts[k][1]); b.p.push(...q); b.n.push(nx, 0, nz); }
      };
      // slanted hazard stripes on a dark strip
      f.hazard = (t, y, w, h, n, out, mat) => {
        f('void', t, out - 0.008, y, w, 0.016, h);
        const s = w / n, lean = h * 0.55, cl = q => Math.max(t - w / 2, Math.min(t + w / 2, q));
        for (let i = 0; i < n; i += 2) { const a = t - w / 2 + i * s, e = a + s; f.quad(mat || 'amber', [[cl(a - lean / 2), y - h / 2], [cl(e - lean / 2), y - h / 2], [cl(e + lean / 2), y + h / 2], [cl(a + lean / 2), y + h / 2]], out + 0.006); }
      };
      // a recessed louvred vent in a heavy frame
      f.louvre = (t, y, w, h, n) => {
        f('void', t, 0.008, y, w, 0.016, h);
        for (let i = 0; i < n; i++) f('metal', t, 0.035, y - h / 2 + h * (i + 0.5) / n, w - 0.03, 0.016, h / n * 0.72, -0.6);
        for (const s of [-1, 1]) f('metal', t + s * (w / 2 + 0.03), 0.035, y, 0.06, 0.07, h + 0.1);
        for (const s of [-1, 1]) f('metal', t, 0.04, y + s * (h / 2 + 0.03), w + 0.12, 0.08, 0.06);
      };
      // a deep-set armoured slit window
      f.slit = (t, y, w, h) => {
        f('void', t, 0.008, y, w, 0.016, h);
        f('win', t, 0.02, y - h * 0.06, w * 0.95, 0.014, h * 0.52);
        f('metal', t, 0.06, y + h / 2 + 0.03, w + 0.14, 0.12, 0.06);
        f('metal', t, 0.045, y - h / 2 - 0.02, w + 0.12, 0.09, 0.045);
        const k = Math.max(2, Math.round(w / 0.3));
        for (let i = 0; i <= k; i++) f('metal', t - w / 2 + w * i / k, 0.04, y, i % k ? 0.03 : 0.06, 0.07, h + 0.02);
      };
      return f;
    }
    // one geometry per material; uv is the plate picture laid on from the side a face looks to, `span` units a picture
    function done(span) {
      const out = {};
      for (const k in bins) {
        const { p, n } = bins[k], g = new T.BufferGeometry(), uv = new Float32Array(p.length / 3 * 2), plain = k.endsWith('~');   // 'x~': material x from a bare patch of the plate picture, for thin bars
        for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
          const ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2]);
          if (ay > 0.72) { uv[j] = p[i] / span; uv[j + 1] = p[i + 2] / span; } else if (ax > az) { uv[j] = p[i + 2] / span; uv[j + 1] = p[i + 1] / span; } else { uv[j] = p[i] / span; uv[j + 1] = p[i + 1] / span; }
          if (plain) { uv[j] = 0.1 + 0.34 * saw(uv[j] / 5); uv[j + 1] = 0.55 + 0.15 * saw(uv[j + 1] / 5); }
        }
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        g.computeBoundingSphere(); g.computeBoundingBox();
        out[k] = g;
      }
      return out;
    }
    return { put, at, box, cyl, ring, ball, stack, loft, inset, beam, pipe, face, done };
  }
  // a rectangle with cut corners
  const crect = (hx, hz, c, cx = 0, cz = 0) => [[cx - hx + c, cz - hz], [cx + hx - c, cz - hz], [cx + hx, cz - hz + c], [cx + hx, cz + hz - c], [cx + hx - c, cz + hz], [cx - hx + c, cz + hz], [cx - hx, cz + hz - c], [cx - hx, cz - hz + c]];
  const ngon = (r, n, cx, cz, ph = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(ph + i * TAU / n) * r, cz + Math.sin(ph + i * TAU / n) * r]);

  // ================================================================ the Outpost Relay
  // Fixed points the game relies on: footprint 5.2 x 3.9; walls flat for the Hub's chute at z 1.52 (front), -1.44 (back) and
  // x +-1.8 (sides), from y 1.15 up; the Precision Laser's seat at (-1.42, -0.15), y 2.225, nothing above y 2.4 in its ring;
  // the dish's pivot at (0.84, 3.12, 0.12), its rim 1.19 wide, clear of the housing under it.
  const DISH = { x: 0.84, y: 3.12, z: 0.12, rx: 0.52, rz: -0.28 }, SEAT = { x: -1.42, y: 2.225, z: -0.15 };
  let relayGeo = null, relayMini = null;
  function relayBody(B) {
    const { box, cyl, ring, loft, beam, pipe, face } = B;
    const CZ = 0.04;
    // ---- plinth: two poured steps, a ramp up to the door between amber kerbs
    loft('stone', crect(2.6, 1.95, 0.66), crect(2.56, 1.91, 0.645), 0, 0.15, 0.035);
    loft('stone', crect(2.32, 1.74, 0.56), crect(2.29, 1.71, 0.55), 0.13, 0.27, 0.03);
    B.stack('deck', [{ o: [[-0.58, 1.66], [0.58, 1.66], [0.58, 2.1], [-0.58, 2.1]], y: 0 }, { o: [[-0.58, 1.66], [0.58, 1.66], [0.58, 1.68], [-0.58, 1.68]], y: 0.275 }]);
    for (let i = 0; i < 3; i++) box('metal', 1.06, 0.03, 0.035, 0, 0.235 - i * 0.075, 1.76 + i * 0.118, 0.57);
    for (const s of [-1, 1]) {
      beam('amber', [s * 0.63, 0.3, 1.66], [s * 0.63, 0.05, 2.08], 0.075);
      face(0, 1.93, 0, 1).hazard(s * 1.24, 0.085, 0.82, 0.1, 7, 0.012);
    }
    // ---- the bastion: dark footing, slate armour, two stripes in SIGNAL's paint, a steel parapet
    loft('void', crect(1.87, 1.55, 0.37, 0, CZ), crect(1.85, 1.53, 0.36, 0, CZ), 0.26, 0.4);
    loft('hull', crect(1.8, 1.48, 0.34, 0, CZ), crect(1.8, 1.48, 0.34, 0, CZ), 0.38, 1.92, 0.05);
    loft('trim', crect(1.828, 1.508, 0.35, 0, CZ), crect(1.828, 1.508, 0.35, 0, CZ), 1.0, 1.085);
    loft('metal', crect(1.93, 1.61, 0.4, 0, CZ), crect(1.93, 1.61, 0.4, 0, CZ), 1.88, 2.035, 0.035);
    loft('trim', crect(1.947, 1.627, 0.405, 0, CZ), crect(1.947, 1.627, 0.405, 0, CZ), 1.925, 1.965);
    loft('deck', crect(1.78, 1.46, 0.33, 0, CZ), crect(1.78, 1.46, 0.33, 0, CZ), 2.0, 2.05);
    // ---- sloped armour buttresses at the four corners, as on the big one
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * 1.63, cz = CZ + sz * 1.31, nx = sx * Math.SQRT1_2, nz = sz * Math.SQRT1_2, tx = -nz, tz = nx;
      const w = (t, o) => [cx + tx * t + nx * o, cz + tz * t + nz * o], F = face(cx, cz, nx, nz);
      loft('plate', [w(-0.37, -0.2), w(-0.31, 0.46), w(0.31, 0.46), w(0.37, -0.2)], [w(-0.3, -0.2), w(-0.24, 0.17), w(0.24, 0.17), w(0.3, -0.2)], 0.14, 1.97, 0.045);
      loft('metal', [w(-0.33, -0.2), w(-0.27, 0.22), w(0.27, 0.22), w(0.33, -0.2)], [w(-0.27, -0.2), w(-0.21, 0.16), w(0.21, 0.16), w(0.27, -0.2)], 1.97, 2.1, 0.03);
      beam('metal', [cx + nx * 0.47, 0.3, cz + nz * 0.47], [cx + nx * 0.2, 1.9, cz + nz * 0.2], 0.12);
      F('metal', 0, 0.44, 0.27, 0.66, 0.08, 0.17); F.hazard(0, 0.27, 0.6, 0.1, 6, 0.5);
      F('trim', 0, 0.297, 1.28, 0.44, 0.03, 0.07, -0.16);
      F('glow', 0, 0.1, 2.13, 0.1, 0.1, 0.06);
    }
    // ---- front: the blast door in its portal; the lintel is what the Hub's chute rests on
    const F = face(0, 1.52, 0, 1);
    F('void', 0, 0.012, 0.7, 0.98, 0.024, 0.8);
    for (const s of [-1, 1]) {
      F('metal', s * 0.235, 0.04, 0.69, 0.43, 0.05, 0.76);
      for (const y of [0.62, 0.79, 0.96]) F('hull', s * 0.235, 0.07, y, 0.35, 0.02, 0.055);
      F.hazard(s * 0.235, 0.42, 0.4, 0.11, 5, 0.074);
      F('metal', s * 0.6, 0.12, 0.72, 0.17, 0.24, 0.92);
      F('plate', s * 0.6, 0.25, 0.68, 0.09, 0.025, 0.7);
      F('glow', s * 0.6, 0.25, 1.09, 0.08, 0.03, 0.06);
      F.louvre(s * 1.1, 0.68, 0.56, 0.44, 5);
    }
    F('metal', 0, 0.14, 1.2, 1.42, 0.29, 0.13); F.hazard(0, 1.2, 1.3, 0.085, 11, 0.292);
    F('glow', 0, 0.1, 1.085, 0.5, 0.05, 0.035);
    // ---- sides: one long vent between two painted plates
    for (const s of [-1, 1]) {
      const S = face(s * 1.8, CZ, s, 0);
      S.louvre(0, 0.7, 0.92, 0.42, 5);
      for (const q of [-1, 1]) { S('plate', q * 0.79, 0.03, 0.7, 0.34, 0.06, 0.54); S('trim', q * 0.79, 0.066, 0.86, 0.24, 0.014, 0.06); S('metal', q * 0.79, 0.066, 0.56, 0.24, 0.014, 0.05); }
    }
    // ---- back: service door, two vents, coolant pipes
    const R = face(0, CZ - 1.48, 0, -1);
    for (const s of [-1, 1]) R.louvre(s * 1.0, 0.68, 0.62, 0.46, 5);
    R('metal', 0, 0.04, 0.68, 0.62, 0.08, 0.82); R('void', 0, 0.085, 0.67, 0.42, 0.02, 0.68); R('glow', 0, 0.1, 1.11, 0.28, 0.03, 0.045);
    pipe('amber', [[1.32, 1.74, -1.51], [0.44, 1.74, -1.51], [0.44, 0.3, -1.51]], 0.045);
    pipe('metal', [[1.32, 1.6, -1.51], [0.54, 1.6, -1.51], [0.54, 0.3, -1.51]], 0.035);
    // ---- the lower roof: railings along its free edges, a hatch and its coolant line
    const rail = (a, c, n) => {
      for (let i = 0; i <= n; i++) { const t = i / n; box('metal', 0.035, 0.23, 0.035, a[0] + (c[0] - a[0]) * t, 2.145, a[1] + (c[1] - a[1]) * t); }
      for (const y of [2.255, 2.16]) beam('metal', [a[0], y, a[1]], [c[0], y, c[1]], 0.03);
    };
    rail([-1.3, 1.6], [1.3, 1.6], 5); rail([1.88, -1.0], [1.88, 1.08], 4); rail([-1.3, -1.52], [1.3, -1.52], 5); rail([-1.88, 0.86], [-1.88, 1.08], 1);
    loft('metal', crect(0.32, 0.2, 0.06, -0.7, 1.16), crect(0.3, 0.18, 0.06, -0.7, 1.16), 2.04, 2.16, 0.025);
    for (let i = 0; i < 3; i++) box('void', 0.44, 0.012, 0.045, -0.7, 2.163, 1.06 + i * 0.1);
    pipe('amber', [[-0.38, 2.09, 1.16], [0.1, 2.09, 1.16], [0.1, 2.09, 1.0]], 0.035);
    // ---- the gun bastion: an eight-sided pit corbelled out of the wall, the Precision Laser stands on its floor
    const sx = SEAT.x, sz = SEAT.z;
    loft('hull', ngon(0.6, 8, sx, sz, PI / 8), ngon(0.9, 8, sx, sz, PI / 8), 1.84, 2.07);
    loft('metal', ngon(0.95, 8, sx, sz, PI / 8), ngon(0.95, 8, sx, sz, PI / 8), 2.07, 2.19, 0.02);
    loft('trim', ngon(0.965, 8, sx, sz, PI / 8), ngon(0.965, 8, sx, sz, PI / 8), 2.105, 2.145);
    loft('deck', ngon(0.84, 8, sx, sz, PI / 8), ngon(0.84, 8, sx, sz, PI / 8), 2.15, SEAT.y);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8, nx = Math.cos(a), nz = Math.sin(a), G = face(sx + nx * 0.8, sz + nz * 0.8, nx, nz);
      G(i % 2 ? 'metal' : 'plate', 0, 0.02, 2.285, 0.6, 0.13, 0.2); G('metal', 0, 0.02, 2.39, 0.64, 0.17, 0.035);
      if (i % 2 === 0) G.hazard(0, 2.28, 0.42, 0.085, 5, 0.094);
    }
    // ---- the comms housing and, on it, the gantry mast that carries the dish
    const hx = 0.74, hz = 0.02, H = (a, b2, c) => crect(a, b2, c, hx, hz);
    loft('metal', H(0.97, 1.05, 0.31), H(0.93, 1.01, 0.3), 2.04, 2.13, 0.02);
    loft('hull', H(0.9, 0.98, 0.28), H(0.9, 0.98, 0.28), 2.1, 2.41);
    loft('plate', H(0.98, 1.06, 0.31), H(0.96, 1.04, 0.3), 2.39, 2.495, 0.035);
    loft('trim', H(0.992, 1.072, 0.315), H(0.992, 1.072, 0.315), 2.415, 2.445);
    loft('deck', H(0.84, 0.92, 0.25), H(0.84, 0.92, 0.25), 2.48, 2.51);
    face(hx, hz + 0.98, 0, 1).slit(0, 2.26, 1.06, 0.15); face(hx, hz - 0.98, 0, -1).slit(0, 2.26, 0.96, 0.13);
    face(hx + 0.9, hz, 1, 0).slit(0, 2.26, 1.1, 0.14); face(hx - 0.9, hz, -1, 0).slit(-0.1, 2.26, 0.8, 0.13);
    for (const s of [-1, 1]) for (const q of [-1, 1]) { const C = face(hx + s * 0.76, hz + q * 0.84, s * Math.SQRT1_2, q * Math.SQRT1_2); C('plate', 0, 0.02, 2.26, 0.3, 0.06, 0.24); }
    loft('metal', ngon(0.44, 8, DISH.x, DISH.z, PI / 8), ngon(0.38, 8, DISH.x, DISH.z, PI / 8), 2.5, 2.6, 0.02);
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + i * PI / 2, b2 = a + PI / 2, q = (r, y, k) => [DISH.x + Math.cos(k) * r, y, DISH.z + Math.sin(k) * r];
      beam('metal', q(0.33, 2.58, a), q(0.17, 2.99, a), 0.055);
      beam('metal', q(0.26, 2.76, a), q(0.26, 2.76, b2), 0.035); beam('amber', q(0.31, 2.63, a), q(0.27, 2.75, b2), 0.022);
    }
    cyl('metal', 0.085, 0.1, 0.46, DISH.x, 2.8, DISH.z, 8);
    cyl('metal', 0.21, 0.19, 0.11, DISH.x, 3.02, DISH.z, 12); ring('trim', 0.2, 0.022, DISH.x, 3.07, DISH.z, PI / 2, 0, 0, 16, 4);
    // ---- a braced whip mast at the back, and the generator's stack
    const mx = 1.45, mz = -1.14, leg = (r0, r1, y0, y1) => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; beam('metal', [mx + Math.cos(a) * r0, y0, mz + Math.sin(a) * r0], [mx + Math.cos(a) * r1, y1, mz + Math.sin(a) * r1], 0.04); } };
    box('metal', 0.4, 0.09, 0.4, mx, 2.085, mz); leg(0.18, 0.06, 2.1, 3.3);
    for (let j = 0; j < 4; j++) { const y = 2.3 + j * 0.28, r = 0.18 - 0.12 * (y - 2.1) / 1.2, y2 = y + 0.28, r2 = Math.max(0.05, r - 0.028); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5, c = a + TAU / 3; beam('metal', [mx + Math.cos(a) * r, y, mz + Math.sin(a) * r], [mx + Math.cos(c) * r2, y2, mz + Math.sin(c) * r2], 0.022); } }
    cyl('metal', 0.016, 0.022, 0.6, mx, 3.58, mz, 6); box('metal', 0.34, 0.03, 0.03, mx, 3.34, mz); for (const s of [-1, 1]) box('plate', 0.05, 0.2, 0.05, mx + s * 0.17, 3.36, mz);
    box('glow', 0.07, 0.07, 0.07, mx, 3.9, mz, 0.6, 0.78);
    const kx = -0.5, kz = -1.1;
    cyl('metal', 0.12, 0.12, 0.9, kx, 2.49, kz, 12); for (const y of [2.16, 2.5, 2.74]) cyl('hull', 0.14, 0.14, 0.055, kx, y, kz, 12);
    cyl('metal', 0.165, 0.13, 0.1, kx, 2.93, kz, 12); cyl('void', 0.125, 0.125, 0.012, kx, 2.983, kz, 12); ring('amber', 0.085, 0.018, kx, 2.985, kz, PI / 2, 0, 0, 12, 4);
  }
  // the dish in its own frame: a pale bowl with a dark back, a painted rim and a receiver on three struts
  function relayDish(B, T, m0) {
    const m = new T.Matrix4(), base = m0 || new T.Matrix4();
    const put = (mat, g, x, y, z, rx) => B.put(mat, g, m.copy(base).multiply(new T.Matrix4().makeRotationX(rx || 0).setPosition(x, y, z)));
    const pts = a => a.map(p => new T.Vector2(...p));
    put('bowl', new T.LatheGeometry(pts([[1.17, 0.335], [1.06, 0.27], [0.65, 0.11], [0.3, 0.023], [0, 0]]), 28), 0, 0, 0);
    put('metal', new T.LatheGeometry(pts([[0, -0.08], [0.3, -0.055], [0.65, 0.025], [1.06, 0.18], [1.19, 0.26], [1.19, 0.34]]), 28), 0, 0, 0);
    put('trim', new T.TorusGeometry(1.175, 0.042, 6, 32), 0, 0.338, 0, PI / 2);
    put('metal', new T.CylinderGeometry(0.06, 0.13, 0.3, 10), 0, 0.15, 0);
    const Q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), mm = new T.Matrix4();
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + 0.5, A = new T.Vector3(Math.cos(a) * 0.95, 0.24, Math.sin(a) * 0.95), D = new T.Vector3(0, 0.66, 0).sub(A), l = D.length();
      mm.compose(A.addScaledVector(D, 0.5), Q.setFromUnitVectors(up, D.normalize()), new T.Vector3(1, 1, 1));
      B.put('metal', new T.BoxGeometry(0.04, l, 0.04), new T.Matrix4().copy(base).multiply(mm));
    }
    put('metal', new T.CylinderGeometry(0.1, 0.13, 0.14, 8), 0, 0.66, 0); put('glow', new T.CylinderGeometry(0.06, 0.09, 0.07, 8), 0, 0.57, 0);
  }
  // mini: the pin on the world map. Everything in one piece and in seven materials (there can be two dozen of them).
  function relay(K, o) {
    const T = K.THREE, mini = !!(o && o.mini), g = new T.Group();
    g.name = 'OutpostRelay';
    if (!relayGeo) {
      const B = makeBag(T), D = makeBag(T); relayBody(B); relayDish(D, T);
      relayGeo = { body: B.done(2.4), dish: D.done(2.4) };
      for (const k of ['body', 'dish']) for (const n in relayGeo[k]) K.markShared(relayGeo[k][n]);
    }
    if (mini && !relayMini) {
      const ren = { void: 'hull', amber: 'trim', win: 'glow', bowl: 'plate' }, B = makeBag(T);
      const m = new T.Matrix4(), dm = new T.Matrix4().compose(new T.Vector3(DISH.x, DISH.y, DISH.z), new T.Quaternion().setFromEuler(new T.Euler(DISH.rx, 0, DISH.rz)), new T.Vector3(1, 1, 1));
      for (const n in relayGeo.body) B.put(ren[n] || n, relayGeo.body[n].clone(), m);
      for (const n in relayGeo.dish) B.put(ren[n] || n, relayGeo.dish[n].clone(), dm);
      relayMini = B.done(2.4);
      for (const n in relayMini) K.markShared(relayMini[n]);
    }
    // tintK, tintLight, tintKeep, tintEm: how an occupier's colours go on each part (paintOutpost in world3d.js)
    const M = relayMats(K), add = (to, set) => { for (const n in set) { const q = new T.Mesh(set[n], M[n]); q.castShadow = n !== 'glow' && n !== 'win'; q.receiveShadow = true; to.add(q); } };
    if (mini) { add(g, relayMini); return g; }
    add(g, relayGeo.body);
    const dish = new T.Group(); dish.name = 'RelayDish';
    dish.position.set(DISH.x, DISH.y, DISH.z); dish.rotation.set(DISH.rx, 0, DISH.rz);
    add(dish, relayGeo.dish); g.add(dish);
    return g;
  }
  function relayMats(K) {
    const C = K.TEAM, tag = (m, u, k) => { Object.assign(m.userData, u); if (k) m.color.multiplyScalar(k); return m; };
    const lift = m => { m.emissive.setHex(0x7f93a3); m.emissiveIntensity = 0.1; return m; };   // the bowl looks away from the sun: a little light of its own
    const full = m => { m.color.convertSRGBToLinear(); m.emissive.convertSRGBToLinear(); return m; };   // the colour as picked, not the paler one daylight makes of it
    return {
      hull: tag(K.matArmor(0x38434f), { tintK: 0.95 }), deck: tag(K.matArmor(C.armor), { tintK: 0.6 }, 0.34), plate: tag(K.matArmor(0x93a2ae), { tintK: 1.45 }), bowl: tag(lift(K.matArmor(0xdfe6ea)), { tintK: 1.9 }),
      metal: tag(K.matArmor(C.steel), { tintK: 0.7 }), stone: tag(K.matArmor(0xb4b8b6), { tintKeep: true }), void: tag(K.matColor(0x0a0d12), { tintKeep: true }),
      trim: tag(full(K.matColor(C.glow, C.glow, 0.35)), { tintLight: 0.35 }), amber: tag(K.matColor(0xc07d12), { tintLight: 0.05 }),
      glow: tag(full(K.matColor(C.pale, C.glow, 0.85)), { tintLight: 0.85, todGlow: true }), win: tag(K.matColor(0x163048, 0x1a5f7a, 0.67), { tintLight: 0.7, todWin: true }),
    };
  }

  // ================================================================ the Lantern
  // SIGNAL's broadcast ship. Nose along +z. The head's middle is HEAD; the beams of every broadcast leave from there.
  const HEAD = { y: 0.1, z: 7.15 };
  // the cut crystal writes its colours straight to the screen (no tone curve): deep cyan in the facets that face the eye,
  // white in those that turn away from it, a pale line along every cut
  const CRY_VS = `
attribute vec3 aCut; attribute float aFace;
uniform vec3 uKey;
varying vec3 vCut; varying vec3 vN; varying vec3 vV; varying float vFace; varying float vH;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vCut = aCut; vFace = aFace; vH = position.y;
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
  const CRY_FS = `
uniform vec3 uKey; uniform float uPulse;
varying vec3 vCut; varying vec3 vN; varying vec3 vV; varying float vFace; varying float vH;
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float rim = pow(1.0 - abs(dot(n, v)), 2.1), key = max(dot(n, uKey), 0.0);
  float glint = pow(max(dot(reflect(-uKey, n), v), 0.0), 14.0);
  float cut = min(vCut.x, min(vCut.y, vCut.z));
  float tone = 0.02 + 0.44 * vFace + 0.32 * key + 0.14 * (1.0 - smoothstep(0.0, 0.30, cut)) + 0.30 * uPulse;
  float fw = max(fwidth(cut), 1e-4), far = smoothstep(0.025, 0.085, fw);   // far: a facet is only some pixels wide
  tone = mix(tone, (tone - 0.42) * 1.35 + 0.36, far); rim *= 1.0 - 0.45 * far;
  vec3 c = mix(vec3(0.01, 0.13, 0.32), vec3(0.02, 0.59, 0.81), smoothstep(0.06, 0.60, tone));
  c = mix(c, vec3(0.42, 0.89, 0.98), smoothstep(0.58, 1.05, tone));
  c = mix(c, vec3(0.90, 0.99, 1.0), clamp(rim * 0.85 + glint * 0.8 + uPulse * 0.35 * smoothstep(0.55, 0.0, abs(vH)), 0.0, 0.9));
  float e = (1.0 - smoothstep(0.5, 1.6, cut / fw)) * (1.0 - 0.85 * far);
  gl_FragColor = vec4(mix(c, vec3(0.80, 0.97, 1.0), e * 0.72), 1.0);
}`;
  let crystalGeo = null, auraTex = null;
  function crystal(T) {
    if (crystalGeo) return crystalGeo;
    const row = (r, y, ph, n = 6) => Array.from({ length: n }, (_, i) => new T.Vector3(Math.cos(ph + i * TAU / n) * r, y, Math.sin(ph + i * TAU / n) * r));
    const a = row(0.33, 0.52, PI / 6), b = row(0.55, 0.1, 0), c = row(0.42, -0.36, PI / 6), top = new T.Vector3(0, 0.86, 0), bot = new T.Vector3(0, -0.86, 0), tris = [];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tris.push([top, a[j], a[i]], [a[i], a[j], b[j]], [b[j], b[i], a[i]], [b[i], b[j], c[i]], [c[i], b[j], c[j]], [c[i], c[j], bot]); }
    const p = [], n = [], q = [], f = [], A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3();
    tris.forEach((t, i) => {
      N.copy(A.copy(t[1]).sub(t[0])).cross(B.copy(t[2]).sub(t[0])).normalize();
      if (N.dot(t[0]) < 0) { N.negate(); t = [t[0], t[2], t[1]]; }
      const h = ((i * 7 + (i >> 2) * 5) % 11) / 10;   // each facet its own depth
      t.forEach((w, k) => { p.push(w.x, w.y, w.z); n.push(N.x, N.y, N.z); q.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0); f.push(h); });
    });
    const g = crystalGeo = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    g.setAttribute('aCut', new T.Float32BufferAttribute(q, 3)); g.setAttribute('aFace', new T.Float32BufferAttribute(f, 1));
    g.computeBoundingSphere();
    return g;
  }
  // the glow is a ring of light with a clear middle, always facing the eye, so it never fogs the crystal
  function auraMap(T) {
    if (auraTex) return auraTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [s, a] of [[0, 0], [0.5, 0], [0.68, 0.16], [0.8, 0.62], [0.84, 0.7], [0.9, 0.3], [1, 0]]) gr.addColorStop(s, `rgba(255,255,255,${a})`);
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    return (auraTex = new T.CanvasTexture(c));
  }

  const N_CUBE = 20, N_LINK = 8, N_ARC = 9, N_MOTE = 10, N_FRAME = N_CUBE * 2 + N_LINK, N_ALL = N_FRAME + N_ARC + N_MOTE;
  const OUT = 0.68, INN = 0.48;
  const rigs = new WeakMap();
  // the lit bars: both cubes, the links between their corners, the tether arcs and the motes, all one draw
  function makeBars(T) {
    const im = new T.InstancedMesh(barGeo || (barGeo = bevelBar(T)), new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), N_ALL);
    im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; im.name = 'lbars';
    const c = new T.Color(), paint = (i, k) => im.setColorAt(i, c.setRGB(k[0], k[1], k[2]));
    for (let i = 0; i < N_ALL; i++) paint(i, i < 12 ? [0.3, 0.74, 0.94] : i < 20 ? [1.2, 1.3, 1.2] : i < 32 ? [0.5, 0.9, 1.05] : i < 40 ? [1.8, 1.5, 1.3] : i < N_FRAME ? [0.2, 0.5, 0.7] : [2.6, 1.6, 1.35]);
    return im;
  }
  // a square bar along z with its four long edges cut: cyan faces, edges that burn white
  let barGeo = null;
  function bevelBar(T) {
    const h = 0.5, c = 0.34, o = [[h, -c], [h, c], [c, h], [-c, h], [-h, c], [-h, -c], [-c, -h], [c, -h]], p = [], n = [], k = [];
    const tri = (a, b, d, N, lit) => { for (const q of [a, b, d]) { p.push(...q); n.push(...N); k.push(...(lit ? [1, 1, 1] : [0.05, 0.5, 0.7])); } };
    for (let i = 0; i < 8; i++) { const a = o[i], b = o[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), N = [(b[1] - a[1]) / l, (a[0] - b[0]) / l, 0], A = [...a, -h], B = [...b, -h], C = [...b, h], D = [...a, h]; tri(A, B, C, N, i % 2); tri(A, C, D, N, i % 2); }
    for (let i = 1; i < 7; i++) { tri([...o[0], h], [...o[i], h], [...o[i + 1], h], [0, 0, 1]); tri([...o[0], -h], [...o[i + 1], -h], [...o[i], -h], [0, 0, -1]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(k, 3));
    return g;
  }
  function buildShip(K, mk) {
    const T = K.THREE, B = makeBag(T), rings = [], { box, cyl, ring, loft, beam, face } = B;
    // the keel and everything fixed to it is laid out by world3d.js (body); here: the head, its jaws and the later marks
    const Z = HEAD.z, Y = HEAD.y;
    // ---- the muzzle plate: a dark dish in the hull's front with a lit iris
    cyl('navy', 0.62, 0.78, 0.16, 0, 0.02, 5.78, 12, PI / 2); ring('metal', 0.5, 0.05, 0, 0.02, 5.87, 0, 0, 0, 20, 5); cyl('cyan', 0.34, 0.34, 0.03, 0, 0.02, 5.87, 12, PI / 2); ring('navy', 0.2, 0.035, 0, 0.02, 5.885, 0, 0, 0, 14, 4);
    // ---- two armoured jaws hold the core from above and below: its flanks stay open
    for (const s of [-1, 1]) {
      const y = q => Y + s * q;
      const jaw = (mat, z0, q0, z1, q1, w, h) => { const l = Math.hypot(z1 - z0, q1 - q0); box(mat, w, h, l, 0, y((q0 + q1) / 2), (z0 + z1) / 2, -s * Math.atan2(q1 - q0, z1 - z0)); };
      jaw('navy', 4.5, 0.62, 5.75, 1.34, 0.5, 0.3); jaw('white', 4.65, 0.84, 5.7, 1.45, 0.34, 0.12);
      jaw('navy', 5.68, 1.38, 6.75, 1.56, 0.42, 0.24); jaw('white', 5.8, 1.51, 6.6, 1.66, 0.28, 0.1);
      jaw('cyan', 5.75, 1.25, 6.5, 1.4, 0.09, 0.05);
      ring('navy', 0.62, 0.1, 0, y(1.56), Z, PI / 2, 0, 0, 20, 6); ring('metal', 0.62, 0.055, 0, y(1.56) + s * 0.1, Z, PI / 2, 0, 0, 20, 5);
      // focusing coils, leaning in from the band toward the crystal: steel core, brass windings, a cyan tip
      const n = mk >= 3 ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n + (s > 0 ? PI / 6 : PI / 6 + (mk >= 3 ? 0 : PI / 3)), dx = Math.cos(a) * 0.62, dz = Math.sin(a) * 0.62, L = Math.hypot(0.62, 1.5);
        const u = k => [dx * k / L, Y + s * 1.5 * k / L, Z + dz * k / L], put = (mat, r1, r0, k0, k1, seg) => { const p = u((k0 + k1) / 2), d = new T.Vector3(-dx, -s * 1.5, -dz).normalize(); B.put(mat, new T.CylinderGeometry(r1, r0, k0 - k1, seg || 8), new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d), new T.Vector3(1, 1, 1))); };
        put('metal', 0.085, 0.13, 1.66, 1.16); for (const k of [1.52, 1.41, 1.3]) put('brass', 0.145, 0.145, k + 0.035, k - 0.035, 10); put('cyan', 0.03, 0.075, 1.16, 1.03);
      }
    }
    // ---- Mk II: a fixed outer lattice round the core (the third cube) and armoured cowls on the jaws and cheeks
    if (mk >= 2) {
      const h = [1.46, 1.46, 1.42], cut = 0.8, c0 = [0, Y, Z];
      const pt = (x, y2, z) => [c0[0] + x, c0[1] + y2, c0[2] + z];
      for (let k = 0; k < 3; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const i = (k + 1) % 3, j = (k + 2) % 3, p = [0, 0, 0], q = [0, 0, 0]; p[i] = q[i] = a * h[i]; p[j] = q[j] = b * h[j]; p[k] = -(h[k] - cut); q[k] = h[k] - cut;
        beam('metal', pt(...p), pt(...q), 0.085); { const a2 = p.slice(), b2 = q.slice(); a2[k] *= 0.84; b2[k] *= 0.84; beam('white~', pt(...a2), pt(...b2), 0.125); } const p2 = p.slice(), q2 = q.slice(); p2[i] -= a * 0.055; q2[i] -= a * 0.055; p2[j] -= b * 0.055; q2[j] -= b * 0.055; p2[k] *= 0.76; q2[k] *= 0.76; beam('cyan', pt(...p2), pt(...q2), 0.06);
      }
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {   // the cut corners: open three-sided windows (the game's camera looks in through one of them)
        const P = [[a * (h[0] - cut), b * h[1], c * h[2]], [a * h[0], b * (h[1] - cut), c * h[2]], [a * h[0], b * h[1], c * (h[2] - cut)]];
        for (let k = 0; k < 3; k++) { beam('metal~', pt(...P[k]), pt(...P[(k + 1) % 3]), 0.065); box('brass~', 0.17, 0.17, 0.17, ...pt(...P[k]), 0, PI / 4); }
      }
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) { box('white', 0.1, 0.34, 1.5, q * 0.3, Y + s * 1.12, 5.35, -s * 0.52, 0, 0); box('white', 0.09, 0.26, 0.9, q * 0.26, Y + s * 1.52, 6.25, -s * 0.16, 0, 0); }
        const side = [[4.3, 1.14], [5.3, 1.3], [6.05, 1.62]];   // petals along the cheeks, flaring out ahead of the hull
        for (let i = 0; i < 2; i++) { const [z0, x0] = side[i], [z1, x1] = side[i + 1], l = Math.hypot(z1 - z0, x1 - x0); box('white', 0.13, 0.66 - i * 0.14, l + 0.05, s * (x0 + x1) / 2, Y + 0.02, (z0 + z1) / 2, 0, s * Math.atan2(x1 - x0, z1 - z0), 0); box('navy', 0.1, 0.84 - i * 0.14, l * 0.7, s * ((x0 + x1) / 2 - 0.07), Y + 0.02, (z0 + z1) / 2, 0, s * Math.atan2(x1 - x0, z1 - z0), 0); }
        box('cyan', 0.05, 0.36, 0.07, s * 1.66, Y + 0.02, 6.04);
      }
    }
    // ---- Mk IV: resonance crests down the spine: swept blades with a lit edge between the halos
    if (mk >= 4) for (const [z, hgt, len] of [[3.4, 1.35, 1.5], [-0.55, 1.95, 1.9], [-3.75, 1.6, 1.5]]) for (const s of [0, -1, 1]) {
      const lean = s * 0.5, k = s ? 0.72 : 1, H = hgt * k, L = len * k, x0 = s * 0.5, y0 = 0.86 - Math.abs(s) * 0.12;
      const m = new T.Matrix4().compose(new T.Vector3(x0, y0, z), new T.Quaternion().setFromEuler(new T.Euler(0, 0, -lean)), new T.Vector3(1, 1, 1));
      const blade = (mat, t, pts) => { const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); g.rotateY(-PI / 2); B.put(mat, g, m); };
      blade('white~', 0.11, [[L * 0.5, 0], [L * 0.1, H * 0.66], [-L * 0.42, H], [-L * 0.3, H * 0.5], [-L * 0.5, 0]]);
      blade('gold', 0.15, [[L * 0.56, 0], [L * 0.5, 0.2], [-L * 0.5, 0.2], [-L * 0.54, 0]]);
      blade('cyan', 0.05, [[L * 0.56, 0.1], [L * 0.14, H * 0.69], [-L * 0.47, H * 1.05], [-L * 0.42, H * 0.98], [L * 0.09, H * 0.63], [L * 0.46, 0.1]]);
    }
    return B.done(2.0);
  }
  // one halo: an armoured ring with its light set into the inner edge, and a clamp at every quarter
  const haloGeo = {};
  function halo(K, M, r, n, brass) {
    const T = K.THREE, key = r + '_' + n + (brass ? 'b' : '');
    if (!haloGeo[key]) {
      const B = makeBag(T);
      B.ring('navy', r + 0.035, 0.1, 0, 0, 0, 0, 0, 0, 40, 6); B.ring('cyan', r - 0.05, 0.065, 0, 0, 0, 0, 0, 0, 40, 5);
      for (let i = 0; i < n; i++) { const a = i * TAU / n; B.box('white', 0.3, 0.42, 0.34, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a); B.box(brass ? 'gold' : 'brass', 0.36, 0.16, 0.4, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a); }
      haloGeo[key] = B.done(2.0); for (const k in haloGeo[key]) K.markShared(haloGeo[key][k]);
    }
    const g = new T.Group(); for (const k in haloGeo[key]) g.add(new T.Mesh(haloGeo[key][k], M[k]));
    return g;
  }
  const shipGeo = {}; let gyroGeo = null;
  // adds the head, the halos and what a higher Mk brings to the ship's body g. M: white, navy, metal, brass, gold, cyan.
  function lantern(K, g, M, mk) {
    const T = K.THREE;
    if (!shipGeo[mk]) { shipGeo[mk] = buildShip(K, mk); for (const k in shipGeo[mk]) K.markShared(shipGeo[mk][k]); }
    const fixed = new T.Group();   // no name: world3d.js merges it into the hull, a draw per material
    for (const k in shipGeo[mk]) fixed.add(new T.Mesh(shipGeo[mk][k], M[k.replace('~', '')]));
    g.add(fixed);
    for (const [z, nm, r, n] of [[1.2, 'halo', 2.3, 4], [-2.4, 'halo2', 2.0, 4]].concat(mk >= 3 ? [[-4.95, 'halo3', 2.4, 6]] : [])) { const h = halo(K, M, r, n, nm === 'halo3'); h.position.z = z; h.name = nm; g.add(h); }
    // the core itself: all that moves in the head hangs on this pivot ('lens' is where beams start)
    const core = new T.Group(); core.name = 'lens'; core.position.set(0, HEAD.y, HEAD.z);
    const cm = new T.ShaderMaterial({ uniforms: { uKey: { value: new T.Vector3(-0.6, 0.7, -0.25).normalize() }, uPulse: { value: 0 } }, vertexShader: CRY_VS, fragmentShader: CRY_FS, extensions: { derivatives: true } });
    const cr = new T.Mesh(K.markShared(crystal(T)), cm); cr.name = 'lcrystal'; core.add(cr);
    const bars = makeBars(T); core.add(bars);
    if (!gyroGeo) {
      gyroGeo = [];
      for (const [r, metal, n] of [[1.2, 'brass', 8], [1.32, 'metal', 6]]) {
        const B = makeBag(T); B.ring(metal, r, 0.038, 0, 0, 0, PI / 2, 0, 0, 48, 6);
        for (let i = 0; i < n; i++) { const a = i * TAU / n, x = Math.cos(a) * r, z = Math.sin(a) * r; B.box(metal, 0.12, 0.13, 0.16, x, 0, z, 0, -a); B.box('cyan', 0.05, 0.07, 0.09, x - Math.cos(a) * 0.065, 0, z - Math.sin(a) * 0.065, 0, -a); }
        const s = B.done(2.0); for (const k in s) K.markShared(s[k]); gyroGeo.push(s);
      }
    }
    const gyro = gyroGeo.map((s, i) => { const q = new T.Group(); q.name = 'lgyro' + i; for (const k in s) q.add(new T.Mesh(s[k], M[k])); core.add(q); return q; });
    const au = new T.Sprite(new T.SpriteMaterial({ map: auraMap(T), color: new T.Color(0x3cc8f5).convertSRGBToLinear(), transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
    au.name = 'laura'; au.userData.bloom = true; au.scale.set(3.3, 3.3, 1); core.add(au);
    g.add(core);
    const rig = { cr, cm, bars, gyro, au, halo: g.children.find(c => c.name === 'halo'), halo2: g.children.find(c => c.name === 'halo2'), halo3: g.children.find(c => c.name === 'halo3'),
      t: 0, a: 0.34, b: 0.12, spin: 0, hold: 0, chan: 0, last: 0, arcN: -1, arc: [], ry: [0.4, 2.1], rs: [0, 0], tilt: 1, posed: false };
    rigs.set(g, rig);
    tick(K, g, 0, { still: true });   // a whole picture from the first frame, moved or not
    return rig;
  }

  // ---------------------------------------------------------------- the core, every frame
  let V = null;
  function scratch(T) { return V || (V = { m: new T.Matrix4(), q: new T.Quaternion(), qt: new T.Quaternion().setFromEuler(new T.Euler(0.3, 0, 0.2)), qa: new T.Quaternion(), qb: new T.Quaternion(), qe: new T.Quaternion(), ax: [[0, PI / 2], [PI / 2, 0], [0, 0]].map(r => new T.Quaternion().setFromEuler(new T.Euler(r[0], r[1], 0))), qn: new T.Quaternion().setFromEuler(new T.Euler(0.615, PI / 4, 0)), p: new T.Vector3(), s: new T.Vector3(), d: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3(), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }); }
  const EDGES = []; for (let k = 0; k < 3; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = [0, 0, 0]; p[(k + 1) % 3] = a; p[(k + 2) % 3] = b; EDGES.push([k, p]); }
  function cube(v, im, at, q, h, w, node) {
    for (let i = 0; i < 12; i++) {
      const [k, p] = EDGES[i], l = 2 * h - node * 1.5;
      v.p.set(p[0] * h, p[1] * h, p[2] * h).applyQuaternion(q); if (!(i % 4)) v.qe.copy(q).multiply(v.ax[k]);
      im.setMatrixAt(at + i, v.m.compose(v.p, v.qe, v.s.set(w, w, l)));
    }
    v.q.copy(q).multiply(v.qn);
    for (let i = 0; i < 8; i++) { v.p.set(i & 1 ? h : -h, i & 2 ? h : -h, i & 4 ? h : -h).applyQuaternion(q); im.setMatrixAt(at + 12 + i, v.m.compose(v.p, v.q, v.s.set(node, node, node))); }
  }
  function bar(v, im, i, a, b, w) { v.d.copy(b).sub(a); const l = v.d.length() || 1e-4; im.setMatrixAt(i, v.m.compose(v.p.copy(a).addScaledVector(v.d, 0.5), v.q.setFromUnitVectors(v.z, v.d.multiplyScalar(1 / l)), v.s.set(w, w, l))); }
  // o: { still, less, low, pulse, ready }. pulse jumps to 1 on a broadcast; the core winds up, holds and lets go over about 2 s.
  function tick(K, ship, dt, o) {
    const R = rigs.get(ship); if (!R) return;
    const v = scratch(K.THREE), im = R.bars, count = o.low ? N_CUBE : o.still ? N_FRAME : N_ALL, fat = o.low ? 1.3 : 1;
    const pulse = o.pulse || 0, slow = o.less ? 0.4 : 1;
    if (pulse > R.last + 0.05) R.hold = 1.15;
    R.last = pulse; R.hold = Math.max(0, R.hold - dt); R.t += dt;
    const want = R.hold > 0 ? 1 : 0, t = R.t;
    R.chan += (want - R.chan) * Math.min(1, dt * (want ? 9 : 2.2));
    if (o.still) {   // nothing moves, yet a broadcast still shows: the crystal and its rim brighten
      R.cm.uniforms.uPulse.value = 0.1 + R.chan * 0.7; if (!o.auraHeld) R.au.material.opacity = 0.31 + R.chan * 0.35;
      if (R.posed && im.count === count) return;
      R.a = 0.34; R.b = 0.12; R.tilt = 1; R.ry[0] = 0.4; R.ry[1] = 2.1;
    }
    const ch = o.still ? 0 : R.chan, rate = (0.42 + (o.ready || 0) * 0.5 + ch * 5.2) * slow, br = 0.5 + 0.5 * Math.sin(t * 1.5);
    R.spin += (rate - R.spin) * Math.min(1, dt * 5);
    R.a += dt * R.spin; R.b += dt * R.spin * 1.35;
    // the crystal: a slow turn, a calm breath; on a broadcast it swells and whitens from its middle
    R.cr.rotation.set(0.1, -R.a * 0.8, 0.06); R.cr.scale.setScalar(1 + (o.still ? 0 : 0.035 * (br * 2 - 1) * slow) + ch * 0.16);
    if (!o.still) R.cm.uniforms.uPulse.value = 0.05 + 0.13 * br + ch * 0.8;
    // both cubes turn about one leaning axis, against each other; on a broadcast the inner one draws in, the outer one opens
    v.qa.copy(v.qt).multiply(v.q.setFromAxisAngle(v.y, R.a)); v.qb.copy(v.qt).multiply(v.q.setFromAxisAngle(v.y, -R.b));
    const ho = OUT * (1 + ch * 0.07), hi = INN * (1 - ch * 0.12);
    cube(v, im, 0, v.qa, ho, 0.07 * fat, 0.13 * fat); if (!o.low) cube(v, im, N_CUBE, v.qb, hi, 0.05, 0.085);
    // links run from corner to nearest corner, let go at the half turn and catch the next one
    const turn = R.a + R.b, k = Math.round(turn / (PI / 2)), off = Math.abs(turn - k * PI / 2), grip = Math.max(0, Math.min(1, (0.72 - off) / 0.3));
    if (!o.low) for (let i = 0; i < 4; i++) for (let s = 0; s < 2; s++) {
      const e = PI / 4 + i * PI / 2, e2 = e + k * PI / 2, y = s ? 1 : -1;
      v.a.set(Math.sin(e) * ho * Math.SQRT2, y * ho, Math.cos(e) * ho * Math.SQRT2).applyQuaternion(v.qa); v.b.set(Math.sin(e2) * hi * Math.SQRT2, y * hi, Math.cos(e2) * hi * Math.SQRT2).applyQuaternion(v.qb);
      bar(v, im, N_CUBE * 2 + i * 2 + s, v.a, v.b, 0.036 * grip + 1e-4);
    }
    if (count === N_ALL) {
      // tether arcs: three crooked threads from a coil's tip to the crystal; one at rest, now and then, all of them on a broadcast
      const n = Math.floor(t * (ch > 0.2 ? 16 : 7));
      if (n !== R.arcN || !R.arc.length) { R.arcN = n; for (let i = 0; i < 3; i++) { const h = Math.random(), up = Math.random() < 0.5 ? -1 : 1; R.arc[i] = { a: (i + 0.5) * TAU / 3 * (up > 0 ? 1 : -1) + PI / 6, up, j: [h - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5] }; } }
      for (let i = 0; i < 3; i++) {
        const A = R.arc[i], on = o.less || o.noArc ? 0 : ch > 0.2 ? 1 : i === Math.floor(t * 0.7) % 3 && (t * 0.7) % 1 < 0.45 ? 0.6 : 0, w = 0.024 * on + 1e-4;
        v.a.set(Math.cos(A.a) * 0.39, A.up * 0.95, Math.sin(A.a) * 0.39); v.b.set(0, A.up * 0.5, 0);
        const p = [v.a.clone(), v.a.clone().lerp(v.b, 0.35), v.a.clone().lerp(v.b, 0.7), v.b.clone()]; p[1].x += A.j[0] * 0.2; p[1].z += A.j[1] * 0.2; p[2].x += A.j[2] * 0.16; p[2].z += A.j[3] * 0.16;
        for (let q = 0; q < 3; q++) bar(v, im, N_FRAME + i * 3 + q, p[q], p[q + 1], w);
      }
      // motes drift round and outward from the crystal and fade by shrinking
      for (let i = 0; i < N_MOTE; i++) {
        const u = (t * (0.11 + (i % 3) * 0.03) * slow * (1 + ch) + i / N_MOTE) % 1, a = i * 2.4 + t * 0.5 * slow, r = 0.55 + u * 0.75, z = 0.05 * Math.sin(u * PI);
        v.p.set(Math.cos(a) * r, (((i * 5) % 7) / 6 - 0.5) * 1.1 + u * 0.3, Math.sin(a) * r); im.setMatrixAt(N_FRAME + N_ARC + i, v.m.compose(v.p, v.qn, v.s.set(z, z, z)));
      }
    }
    im.count = count; im.instanceMatrix.needsUpdate = true;
    // the focusing rings lean opposite ways and wander slowly; a broadcast levels them and spins them up
    R.tilt += ((1 - ch * 0.9) - R.tilt) * Math.min(1, dt * 7);
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, q = R.gyro[i]; R.ry[i] += dt * 0.22 * s * slow; R.rs[i] += dt * s * (0.5 + R.spin); v.q.setFromAxisAngle(v.y, R.ry[i]); q.quaternion.copy(v.q).multiply(v.qa.setFromAxisAngle(v.z, (i ? 0.36 : 0.5) * R.tilt)).multiply(v.qb.setFromAxisAngle(v.y, R.rs[i])); }
    if (!o.still) { const s = slow * dt; R.halo.rotation.z += s * (1.1 + ch * 6); R.halo2.rotation.z -= s * (0.7 + ch * 5); if (R.halo3) R.halo3.rotation.z += s * (0.85 + ch * 5.5); }
    R.au.scale.setScalar(3.3 + (o.still ? 0 : 0.1 * br) + ch * 0.5);
    if (!o.auraHeld && !o.still) R.au.material.opacity = 0.26 + 0.08 * br + ch * 0.35;
    R.posed = true;
  }
  root.SNSSignalArt = { relay, lantern, lanternTick: tick, lanternChan: ship => { const R = rigs.get(ship); return R ? R.chan : 0; }, HEAD };
})(typeof window !== 'undefined' ? window : globalThis);
