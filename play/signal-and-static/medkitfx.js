// Signal and Static: the Medkit as it is seen (1.2.0). world3d.js makes one set per scene (raid or Base Defense) and feeds it every
// frame: the circle on the ground, the canister that falls from the Lantern and stands in it, and a mark for each trooper it heals.
// Medical white, never green (green is Surge), and it says "healing" by shape alone: crosses and slow calm waves. Every white line
// has a dark edge, so it holds on pale ice too. Pooled and instanced: five draw calls while one is out, none while there is none.
// The solid parts and the particles are those of barragefx.js, so only the circle and the plus signs bring a shader of their own.
(function (root) {
  'use strict';
  const FALL = 0.3, HALF_PI = Math.PI / 2;
  let T = null, TEX = null;

  // A plus sign with a dark edge, and a soft round light
  function textures() {
    if (TEX) return TEX;
    const make = (size, paint) => { const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.anisotropy = 2; return t; };
    const plus = make(64, (g, s) => {
      const arm = (half, wide, col) => { g.fillStyle = col; g.fillRect(s / 2 - wide, s / 2 - half, wide * 2, half * 2); g.fillRect(s / 2 - half, s / 2 - wide, half * 2, wide * 2); };
      arm(s * 0.46, s * 0.21, 'rgba(15,23,42,0.9)'); arm(s * 0.38, s * 0.13, '#ffffff');
    });
    const glow = make(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    return (TEX = { plus, glow });
  }
  const PLUS_FS = `uniform sampler2D map; varying vec4 vC; varying vec2 vUv;
  void main() { vec4 t = texture2D(map, vUv); float a = t.a * vC.a; if (a < 0.02) discard; gl_FragColor = vec4(vC.rgb * t.rgb, a); }`;

  // The canister: a white drum with dark collars, a bold dark cross on its lid and one on each of four sides
  function canisterGeo(K) {
    const cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 14), box = (x, y, z) => new T.BoxGeometry(x, y, z);
    const white = 0xf8fafc, pearl = 0xd5dee9, navy = 0x12203a, steel = 0x64748b;
    const parts = [
      { geo: cyl(0.52, 0.52, 0.66), y: 0.43, c0: pearl, c1: white },
      { geo: cyl(0.58, 0.60, 0.13), y: 0.065, c0: navy, c1: steel },
      { geo: cyl(0.56, 0.58, 0.10), y: 0.80, c0: steel, c1: 0x94a3b8 },
      { geo: cyl(0.50, 0.55, 0.07), y: 0.875, c0: white },
      { geo: box(0.78, 0.05, 0.26), y: 0.925, c0: navy }, { geo: box(0.26, 0.05, 0.78), y: 0.925, c0: navy },
    ];
    for (let i = 0; i < 4; i++) {
      const a = i * HALF_PI + HALF_PI / 2, x = Math.sin(a) * 0.52, z = Math.cos(a) * 0.52;
      parts.push({ geo: box(0.40, 0.14, 0.05), x, z, y: 0.44, ry: a, c0: navy }, { geo: box(0.14, 0.40, 0.05), x, z, y: 0.44, ry: a, c0: navy });
    }
    return K.merged(parts);
  }

  // The circle: a pearl veil, a white rim between two dark lines, what is left of the time as an arc outside it, slow waves that run
  // outward, a large cross in the middle and four small ones. uStill: the waves and the cross stand still.
  const RING_VS = `varying vec2 vP; void main() { vP = vec2(uv.x * 2.0 - 1.0, uv.y * 2.0 - 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const RING_FS = `uniform float uA; uniform float uT; uniform float uStill; uniform float uLeft; uniform float uAge; uniform float uK; varying vec2 vP;
  float aa;
  float band(float x, float lo, float hi) { return smoothstep(lo - aa, lo + aa, x) * (1.0 - smoothstep(hi - aa, hi + aa, x)); }
  float cross2(vec2 p, float arm, float wide) { p = abs(p); float d = min(max(p.x - arm, p.y - wide), max(p.y - arm, p.x - wide)); return 1.0 - smoothstep(-aa, aa, d); }
  void main() {
    vec2 p = vP * 1.10; float r = length(p); aa = fwidth(r) * 0.8 + 0.0005;
    if (r > 1.095) discard;
    vec3 pearl = vec3(0.90, 0.985, 0.965), white = vec3(0.985, 0.995, 1.0), dark = vec3(0.075, 0.125, 0.21);
    vec3 col = pearl; float al = r < 1.0 ? 0.13 + 0.13 * r * r * r : 0.0;
    for (int i = 0; i < 3; i++) {
      float w = uStill > 0.5 ? 0.46 + 0.17 * float(i) : fract(uT * 0.22 + float(i) / 3.0);
      float fade = uStill > 0.5 ? 0.5 : smoothstep(0.0, 0.25, w) * (1.0 - smoothstep(0.72, 0.95, w));
      float back = band(r, w - 0.045, w - 0.012) * fade, line = band(r, w - 0.016, w + 0.016) * fade;
      col = mix(col, dark, back * 0.5); al = max(al, back * 0.3);
      col = mix(col, white, line); al = max(al, line * 0.72);
    }
    float hit = uStill > 0.5 ? 2.0 : (uAge - ${FALL.toFixed(2)}) / 0.45;
    if (hit > 0.0 && hit < 1.0) { float h = 1.0 - (1.0 - hit) * (1.0 - hit), l = band(r, h * 0.92 - 0.07, h * 0.92) * (1.0 - hit); col = mix(col, white, l); al = max(al, l * 0.9); }
    float under = band(r, 0.895, 1.008), rim = band(r, 0.922, 0.984);
    col = mix(col, dark, under); al = max(al, under * 0.72); col = mix(col, white, rim); al = max(al, rim * 0.97);
    float a = atan(p.x, p.y) / 6.2831853; if (a < 0.0) a += 1.0;
    float track = band(r, 1.022, 1.086), arc = band(r, 1.036, 1.072) * step(a, uLeft);
    col = mix(col, dark, track); al = max(al, track * 0.5); col = mix(col, white, arc); al = max(al, arc * 0.95);
    float beat = uStill > 0.5 ? 1.0 : 1.0 + 0.045 * sin(uT * 2.2);
    vec2 q = vec2(abs(p.x), abs(p.y)) - vec2(0.525);
    float big = cross2(p / beat, 0.405, 0.125), bigE = cross2(p / beat, 0.445, 0.165), small = cross2(q, 0.095, 0.032), smallE = cross2(q, 0.120, 0.057);
    float e = max(bigE, smallE), c = max(big, small);
    col = mix(col, dark, e); al = max(al, e * 0.72); col = mix(col, white, c); al = max(al, c * 0.95);
    al *= uA * uK; if (al < 0.012) discard;
    gl_FragColor = vec4(col, al);
  }`;
  function makeRing(group) {
    const geo = new T.PlaneGeometry(2, 2, 20, 20); geo.rotateX(-HALF_PI);
    const u = { uA: { value: 0 }, uT: { value: 0 }, uStill: { value: 0 }, uLeft: { value: 1 }, uAge: { value: 0 } };
    const look = (k, over) => new T.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uK: { value: k } }, u), vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: T.DoubleSide, extensions: { derivatives: true } }, over));
    const mesh = new T.Mesh(geo, look(1, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; group.add(mesh);
    const ghost = new T.Mesh(geo, look(0.26, { depthTest: false })); ghost.frustumCulled = false; ghost.renderOrder = 1; mesh.add(ghost);   // faint through walls and roofs, as the Barrage's is
    return { mesh, ghost, geo, u, key: null, a: 0, seen: false };
  }

  function create(three, opts) {
    const K = root.SNSBarrageFX && root.SNSBarrageFX.kit && root.SNSBarrageFX.kit(three);
    if (!K) return null;
    T = three; const tex = textures();
    const group = new T.Group(); group.name = 'medkit'; opts.parent.add(group);
    const ground = opts.ground || (() => 0), RINGS = 4;
    let low = !!opts.low, still = false, clock = 0;
    const cans = new T.InstancedMesh(canisterGeo(K), new T.ShaderMaterial({ vertexShader: K.SOLID_VS, fragmentShader: K.SOLID_FS }), RINGS);
    cans.instanceMatrix.setUsage(T.DynamicDrawUsage); cans.count = 0; cans.visible = false; cans.frustumCulled = false; group.add(cans);
    const plus = K.partLayer(group, 200, tex.plus, false, 7, PLUS_FS), glow = K.partLayer(group, 120, tex.glow, true, 6);
    const rings = []; for (let i = 0; i < RINGS; i++) rings.push(makeRing(group));
    const paced = new Map();   // trooper -> when the next mark rises from them
    const m4 = new T.Matrix4(), q = new T.Quaternion(), vp = new T.Vector3(), vs = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    const rnd = (a, b) => a + Math.random() * (b - a), WHITE = [[1, 1, 1], [1, 1, 1]], PEARL = [[0.86, 1.0, 0.96], [1, 1, 1], [0.8, 0.94, 0.98]];
    const sign = o => { const p = K.emit(plus, Object.assign({ ramp: WHITE }, o)); p.rot = 0; return p; };   // a plus stays upright

    // One circle, every frame it is out. left of max seconds; from: where the canister starts (the Lantern's lens); size: as large as the troops are drawn
    function zone(key, x, z, r, left, max, from, size) {
      let R = rings.find(o => o.key === key);
      if (!R) {
        R = rings.find(o => o.key == null) || rings.reduce((m, o) => (o.a < m.a ? o : m));
        R.key = key; R.a = 0; R.hit = max - left > FALL;
        R.from = from ? [from.x, from.y, from.z] : [x, 14, z];
        const P = R.geo.attributes.position, s = r * 1.10;   // lie on the ground under it, hill or flat
        R.mesh.position.set(x, 0, z); R.mesh.scale.set(s, 1, s);
        if (!R.flat) R.flat = Float32Array.from(P.array);
        for (let i = 0; i < P.count; i++) P.setY(i, ground(x + R.flat[i * 3] * s, z + R.flat[i * 3 + 2] * s) + 0.15);
        P.needsUpdate = true;
      }
      R.x = x; R.z = z; R.left = left; R.age = max - left; R.u.uLeft.value = Math.max(0, Math.min(1, left / max)); R.size = size || 1; R.seen = true;
    }
    // A hurt trooper inside a circle, every frame: the marks pace themselves. h: how high the trooper stands
    function heal(key, x, y, z, h) {
      const due = paced.get(key);
      if (due != null && clock < due) return;
      if (due == null) { paced.set(key, clock + rnd(0.05, 0.5)); return; }   // not all at once
      paced.set(key, clock + (still ? 1.5 : low ? 1.1 : 0.72) * rnd(0.9, 1.1));
      h = h || 1.5; const s = h * 0.42;
      if (still) { sign({ x, y: y + h * 1.25, z, life: 1.2, s0: s, in: 0.25 }); return; }
      for (let i = 0; i < (low ? 1 : 2); i++) sign({ x: x + rnd(-0.42, 0.42) * h * 0.6, y: y + h * (0.55 + 0.25 * i), z: z + rnd(-0.3, 0.3), vy: rnd(1.15, 1.6), delay: i * 0.22, life: rnd(0.85, 1.1), s0: s * 0.7, s1: s * rnd(0.95, 1.15), in: 0.12 });
      // the shimmer: a soft white light that passes over the trooper from the feet up
      K.emit(glow, { x, y: y + h * 0.2, z, vy: h * 1.5, life: 0.5, s0: h * 0.75, s1: h * 1.05, a: 0.42, in: 0.3, ramp: PEARL });
    }
    function land(R, y) {
      R.hit = true;
      if (still) return;
      for (let i = 0; i < (low ? 4 : 9); i++) { const a = i / (low ? 4 : 9) * 6.283 + rnd(0, 0.5), sp = rnd(2.4, 4.2); K.emit(glow, { x: R.x, y: y + 0.35, z: R.z, vx: Math.cos(a) * sp, vy: rnd(0.6, 2.0), vz: Math.sin(a) * sp, drag: 0.75, life: rnd(0.35, 0.6), s0: 0.9, s1: 0.3, a: 0.6, ramp: PEARL }); }
      sign({ x: R.x, y: y + 1.5 * R.size, z: R.z, vy: 1.3, life: 1.0, s0: 1.1 * R.size, s1: 1.7 * R.size, in: 0.08 });
    }
    function frame(dt, stillNow) {
      dt = Math.min(0.1, Math.max(0, dt)); clock += dt; still = !!stillNow;
      plus.lim = low ? 70 : plus.cap; glow.lim = low ? 50 : glow.cap;
      let n = 0;
      for (const R of rings) {
        if (R.key == null) continue;
        const want = R.seen ? Math.min(1, Math.max(0, R.left) / 0.6) : 0;
        R.a = want >= R.a ? Math.min(want, R.a + dt * 7) : Math.max(want, R.a - dt * 5); R.seen = false;
        if (R.a <= 0.01 && R.age > 0.05) { R.key = null; R.mesh.visible = false; continue; }
        R.mesh.visible = true; R.ghost.visible = !low;
        R.u.uA.value = R.a; R.u.uT.value = clock; R.u.uStill.value = still ? 1 : 0; R.u.uAge.value = R.age;
        const gy = ground(R.x, R.z) + 0.1, k = still ? 1 : Math.min(1, R.age / FALL), f = k * k, s = R.size * Math.min(1, R.a * 1.5 + (k < 1 ? 1 : 0));
        if (k >= 1 && !R.hit) land(R, gy);
        if (k < 1 && dt > 0) K.emit(glow, { x: R.from[0] + (R.x - R.from[0]) * f, y: R.from[1] + (gy + 0.6 - R.from[1]) * f, z: R.from[2] + (R.z - R.from[2]) * f, life: 0.3, s0: 1.5 * R.size, s1: 0.4, a: 0.7, ramp: PEARL });
        const squash = !still && R.age > FALL && R.age < FALL + 0.22 ? 1 - 0.22 * Math.sin((R.age - FALL) / 0.22 * Math.PI) : 1;   // it lands with weight
        q.setFromAxisAngle(up, 0.5 + (k < 1 ? (1 - k) * 5 : 0));
        m4.compose(vp.set(R.from[0] + (R.x - R.from[0]) * f, R.from[1] + (gy - R.from[1]) * f, R.from[2] + (R.z - R.from[2]) * f), q, vs.set(s, s * squash, s)); cans.setMatrixAt(n++, m4);
      }
      cans.count = n; cans.visible = n > 0; if (n) cans.instanceMatrix.needsUpdate = true;
      if (!n && paced.size) paced.clear();
      K.tickParts(plus, dt); K.tickParts(glow, dt);
    }
    // a new fight: nothing of the last one stays behind
    function clear() {
      for (const L of [plus, glow]) for (const p of L.list) p.on = false;
      for (const R of rings) { R.key = null; R.a = 0; R.mesh.visible = false; }
      paced.clear(); frame(0, still);
    }
    return { group, zone, heal, frame, clear, setLow(v) { low = !!v; },
      counts: () => ({ rings: rings.filter(r => r.mesh.visible).length, cans: cans.count, plus: plus.g.instanceCount, glow: glow.g.instanceCount }) };
  }
  root.SNSMedkitFX = { create };
})(typeof window !== 'undefined' ? window : globalThis);
