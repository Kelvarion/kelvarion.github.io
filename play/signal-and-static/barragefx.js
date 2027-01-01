// Signal and Static: the Barrage as it is seen (1.1.1). world3d.js makes one set per scene (raid or Base Defense) and feeds it
// every frame: the bombardment reticle, the warheads on their way down, and each impact. Everything is pooled and instanced,
// so a whole salvo costs the same handful of draw calls as one missile, and nothing here costs anything while it is idle.
// The shaders write screen colours directly (no tone mapping), so the fire stays orange on pale ice too.
(function (root) {
  'use strict';
  let T = null, TEX = null;
  const HALF_PI = Math.PI / 2;

  function canvasTex(size, paint) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    paint(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.anisotropy = 2; return t;
  }
  function textures() {
    if (TEX) return TEX;
    let seed = 7; const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const blob = (g, x, y, rad, lum, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${lum},${lum},${lum},${a})`); gr.addColorStop(0.55, `rgba(${lum},${lum},${lum},${a * 0.6})`); gr.addColorStop(1, `rgba(${lum},${lum},${lum},0)`);
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    // a churning puff: many lumps of different brightness, round at the edge
    const puff = canvasTex(128, (g, s) => {
      for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.24; blob(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.12 + r() * 0.14), 190 + (r() * 65 | 0), 0.75); }
      for (let i = 0; i < 14; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.28; blob(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.04 + r() * 0.08), r() < 0.5 ? 90 : 255, 0.55); }
    });
    const glow = canvasTex(64, (g, s) => blob(g, s / 2, s / 2, s / 2, 255, 1));
    const scorch = canvasTex(128, (g, s) => {
      blob(g, s / 2, s / 2, s * 0.44, 12, 0.92);
      for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = s * (0.18 + r() * 0.22); blob(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.03 + r() * 0.07), 8, 0.6); }
      g.strokeStyle = 'rgba(10,6,4,0.55)';
      for (let i = 0; i < 14; i++) { const a = r() * 6.283; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s * 0.18, s / 2 + Math.sin(a) * s * 0.18); g.lineTo(s / 2 + Math.cos(a) * s * (0.34 + r() * 0.15), s / 2 + Math.sin(a) * s * (0.34 + r() * 0.15)); g.stroke(); }
    });
    TEX = { puff, glow, scorch };
    return TEX;
  }

  // ---------------------------------------------------------------- solid parts: one merged geometry with colours on the points
  function merged(parts) {
    const pos = [], nor = [], col = [], lit = [];
    const c = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
      q.setFromEuler(new T.Euler(0, p.ry || 0, 0));
      m.compose(new T.Vector3(p.x || 0, p.y || 0, p.z || 0), q, new T.Vector3(1, 1, 1)); nm.getNormalMatrix(m);
      const P = g.attributes.position, N = g.attributes.normal;
      let lo = 1e9, hi = -1e9; for (let i = 0; i < P.count; i++) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); const k = hi > lo ? (v.y - lo) / (hi - lo) : 0;
        v.applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
        c.setHex(p.c0); if (p.c1 != null) c.lerp(new T.Color(p.c1), k);
        col.push(c.r, c.g, c.b); lit.push(p.hot != null ? p.hot * (0.35 + 0.65 * k) : 0);
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('aCol', new T.Float32BufferAttribute(col, 3));
    out.setAttribute('aHot', new T.Float32BufferAttribute(lit, 1));
    return out;
  }
  const SOLID_VS = `attribute vec3 aCol; attribute float aHot; varying vec3 vC;
  void main() {
    vec3 n = normalize(mat3(instanceMatrix) * normal);
    float d = max(dot(n, normalize(vec3(0.45, 0.8, 0.35))), 0.0);
    vec3 lit = aCol * (0.5 + 0.75 * d) + vec3(0.10, 0.06, 0.02) * pow(1.0 - abs(n.y), 3.0);
    vC = mix(lit, aCol * 1.08, clamp(aHot, 0.0, 1.0));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
  const SOLID_FS = `varying vec3 vC; void main() { gl_FragColor = vec4(min(vC, vec3(1.0)), 1.0); }`;

  // The warhead, nose along +y, 1.42 long and 0.28 in radius: dark armour, collars, four heavy fins, a nose still hot from the air
  function warheadGeo() {
    const cyl = (a, b, h, seg, open) => new T.CylinderGeometry(a, b, h, seg || 12, 1, !!open);
    const parts = [
      { geo: cyl(0.28, 0.28, 0.84), y: -0.06, c0: 0x3b4454, c1: 0x4a5568 },
      { geo: cyl(0.315, 0.315, 0.12), y: 0.28, c0: 0x9aa4b5 },
      { geo: cyl(0.305, 0.305, 0.07), y: -0.05, c0: 0x171b22 },
      { geo: cyl(0.295, 0.295, 0.09), y: 0.12, c0: 0xd9a21b },
      { geo: cyl(0.14, 0.285, 0.30), y: 0.51, c0: 0x6b2a1c, c1: 0xe8561a, hot: 0.85 },
      { geo: cyl(0.015, 0.14, 0.18), y: 0.75, c0: 0xff8a24, c1: 0xffe2a0, hot: 1 },
      { geo: cyl(0.22, 0.27, 0.16), y: -0.55, c0: 0x14171d, c1: 0x252a33 },
    ];
    for (let i = 0; i < 4; i++) {
      const a = i * HALF_PI + HALF_PI / 2;
      // a swept fin: a box whose outer edge is pulled back
      const g = new T.BoxGeometry(0.30, 0.46, 0.075); const P = g.attributes.position;
      for (let k = 0; k < P.count; k++) if (P.getX(k) > 0 && P.getY(k) > 0) P.setY(k, -0.05);
      g.computeVertexNormals();
      parts.push({ geo: g, x: Math.cos(a) * 0.40, z: -Math.sin(a) * 0.40, y: -0.34, ry: a, c0: 0x7b2430, c1: 0x9b2c36 });
    }
    return merged(parts);
  }
  // The exhaust: a short white core inside a long orange cone, both hanging below the nozzle
  function jetGeo() {
    const pos = [], col = [];
    const cone = (r, len, c0, c1, a0) => {
      const N = 10;
      for (let i = 0; i < N; i++) {
        const a = i / N * 6.283, b = (i + 1) / N * 6.283;
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(b) * r, 0, Math.sin(b) * r, 0, -len, 0);
        col.push(c0[0], c0[1], c0[2], a0, c0[0], c0[1], c0[2], a0, c1[0], c1[1], c1[2], 0);
      }
    };
    cone(0.27, 1.9, [1.0, 0.55, 0.08], [0.9, 0.2, 0.02], 0.85);
    cone(0.15, 0.95, [1.0, 0.95, 0.75], [1.0, 0.6, 0.15], 0.95);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCol', new T.Float32BufferAttribute(col, 4));
    return g;
  }
  const JET_VS = `attribute vec4 aCol; varying vec4 vC; void main() { vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
  const VC_FS = `varying vec4 vC; void main() { gl_FragColor = vC; }`;

  // ---------------------------------------------------------------- soft particles (smoke and fire over the ground, glow added to it)
  const PART_VS = `attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSR; varying vec4 vC; varying vec2 vUv;
  void main() {
    float s = sin(iSR.y), c = cos(iSR.y);
    vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
    mv.xy += mat2(c, s, -s, c) * position.xy * iSR.x;
    mv.xyz *= 1.0 - min(0.08, iSR.x * 0.5 / max(1.0, length(mv.xyz)));   // drawn a little toward the camera, so the ground does not slice it
    vC = iCol; vUv = uv;
    gl_Position = projectionMatrix * mv;
  }`;
  const PART_FS = `uniform sampler2D map; varying vec4 vC; varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = t.a * vC.a; if (a < 0.012) discard;
    gl_FragColor = vec4(vC.rgb * (0.45 + 0.65 * t.r), a);
  }`;
  function partLayer(group, cap, map, additive, order, fs) {
    const quad = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    const attr = n => new T.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(T.DynamicDrawUsage);
    const aP = attr(3), aC = attr(4), aS = attr(2);
    g.setAttribute('iPos', aP); g.setAttribute('iCol', aC); g.setAttribute('iSR', aS); g.instanceCount = 0;
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { map: { value: map } }, vertexShader: PART_VS, fragmentShader: fs || PART_FS, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order; group.add(mesh);
    const list = []; for (let i = 0; i < cap; i++) list.push({ on: false });
    return { mesh, g, aP, aC, aS, list, cap, next: 0, extra: [], top: 0 };
  }
  // o: x y z vx vy vz, g (fall), drag, life, delay, s0 s1 (size), a (alpha), in (fade-in share), spin, ramp (colours over life), lim (slots in use)
  function emit(L, o) {
    const lim = L.lim || L.cap, p = L.list[L.next % lim]; L.next = (L.next + 1) % lim;   // full: the oldest makes room
    p.on = true; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.g = o.g || 0; p.drag = o.drag == null ? 1 : o.drag; p.life = o.life || 0.6; p.age = -(o.delay || 0);
    p.s0 = o.s0 || 0.5; p.s1 = o.s1 == null ? p.s0 : o.s1; p.a = o.a == null ? 1 : o.a; p.fin = o.in == null ? 0.06 : o.in;
    p.rot = Math.random() * 6.283; p.spin = o.spin || 0; p.ramp = o.ramp;
    return p;
  }
  const _rgb = [0, 0, 0];
  function rampAt(ramp, k) {   // [[r,g,b], ...] evenly spread over the life
    const n = ramp.length - 1, x = Math.min(n - 1e-4, k * n), i = x | 0, f = x - i, A = ramp[i], B = ramp[i + 1] || A;
    _rgb[0] = A[0] + (B[0] - A[0]) * f; _rgb[1] = A[1] + (B[1] - A[1]) * f; _rgb[2] = A[2] + (B[2] - A[2]) * f;
    return _rgb;
  }
  function tickParts(L, dt) {
    const pos = L.aP.array, col = L.aC.array, sr = L.aS.array;
    let n = 0;
    const put = (x, y, z, s, rot, c, a) => {
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; sr[n * 2] = s; sr[n * 2 + 1] = rot;
      col[n * 4] = c[0]; col[n * 4 + 1] = c[1]; col[n * 4 + 2] = c[2]; col[n * 4 + 3] = a; n++;
    };
    const m = L.list.length;
    for (let i = 0; i < m; i++) {
      const p = L.list[(L.next + i) % m];   // oldest first
      if (!p.on) continue;
      p.age += dt;
      if (p.age < 0) continue;
      const k = p.age / p.life;
      if (k >= 1) { p.on = false; continue; }
      const d = p.drag === 1 ? 1 : Math.pow(p.drag, dt * 10);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const e = 1 - (1 - k) * (1 - k);
      put(p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * e, p.rot, rampAt(p.ramp, k), p.a * Math.min(1, k / p.fin) * (k > 0.55 ? (1 - k) / 0.45 : 1));
    }
    for (const q of L.extra) if (n < L.cap) put(q[0], q[1], q[2], q[3], q[4], q[5], q[6]);   // this frame only: nozzle glows
    L.extra.length = 0;
    L.g.instanceCount = n; L.mesh.visible = n > 0;
    if (n) { L.aP.updateRange.count = n * 3; L.aC.updateRange.count = n * 4; L.aS.updateRange.count = n * 2; L.aP.needsUpdate = L.aC.needsUpdate = L.aS.needsUpdate = true; }
  }
  // Colours, as they reach the screen
  const C = {
    fire: [[1.0, 0.93, 0.66], [1.0, 0.66, 0.14], [0.95, 0.38, 0.04], [0.55, 0.13, 0.03], [0.16, 0.09, 0.07]],
    fireDim: [[1.0, 0.72, 0.24], [0.96, 0.48, 0.07], [0.78, 0.26, 0.03], [0.42, 0.10, 0.03], [0.15, 0.09, 0.07]],
    plume: [[0.24, 0.16, 0.12], [0.13, 0.12, 0.13], [0.22, 0.22, 0.24]],
    trail: [[0.95, 0.56, 0.22], [0.40, 0.34, 0.31], [0.30, 0.30, 0.32], [0.46, 0.46, 0.48]],
    dust: [[0.76, 0.62, 0.44], [0.56, 0.48, 0.38], [0.52, 0.47, 0.41]],
    ember: [[1.0, 0.85, 0.45], [1.0, 0.48, 0.08], [0.7, 0.16, 0.02]],
    hot: [[1.0, 0.72, 0.30], [1.0, 0.42, 0.05], [0.5, 0.1, 0.0]],
    flash: [[1.0, 1.0, 1.0], [1.0, 0.88, 0.55]],
  };

  // ---------------------------------------------------------------- ground: shockwave rings, scorch, the reticle
  const RING_VS = `attribute vec4 iRing; attribute vec4 iCol; attribute float iW; varying vec4 vC; varying vec2 vP; varying vec2 vR;
  void main() {
    float reach = iRing.w + iW;
    vec2 p = position.xy * 2.0 * reach;
    vC = iCol; vP = p; vR = vec2(iRing.w, iW);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(iRing.x + p.x, iRing.y, iRing.z - p.y, 1.0);
  }`;
  const RING_FS = `varying vec4 vC; varying vec2 vP; varying vec2 vR;
  void main() {
    float d = length(vP) - vR.x;
    float a = d > 0.0 ? 1.0 - smoothstep(vR.y * 0.06, vR.y * 0.16, d) : 1.0 - smoothstep(vR.y * 0.3, vR.y, -d);   // a hard leading edge, a solid body
    a *= vC.a; if (a < 0.012) discard;
    gl_FragColor = vec4(vC.rgb + vec3(0.25, 0.22, 0.12) * (1.0 - smoothstep(0.0, vR.y * 0.4, abs(d))), a);
  }`;
  const DECAL_VS = `attribute vec4 iSpot; attribute vec2 iAR; varying vec2 vUv; varying float vA;
  void main() {
    float s = sin(iAR.y), c = cos(iAR.y);
    vec2 p = mat2(c, s, -s, c) * position.xy * iSpot.w;
    vUv = uv; vA = iAR.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(iSpot.x + p.x, iSpot.y, iSpot.z - p.y, 1.0);
  }`;
  const DECAL_FS = `uniform sampler2D map; varying vec2 vUv; varying float vA;
  void main() { vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.012) discard; gl_FragColor = vec4(t.rgb, a); }`;
  function groundLayer(group, cap, attrs, vs, fs, uniforms, order) {
    const quad = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    const A = {};
    for (const k in attrs) { A[k] = new T.InstancedBufferAttribute(new Float32Array(cap * attrs[k]), attrs[k]).setUsage(T.DynamicDrawUsage); g.setAttribute(k, A[k]); }
    g.instanceCount = 0;
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: uniforms || {}, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order; group.add(mesh);
    return { mesh, g, A, cap };
  }
  function push(L, n) { L.g.instanceCount = n; L.mesh.visible = n > 0; if (n) for (const k in L.A) { L.A[k].updateRange.count = n * L.A[k].itemSize; L.A[k].needsUpdate = true; } }

  // The bombardment reticle: a crimson ring of armoured segments, an amber tick ring turning against it, inward chevrons, a sight
  // in the middle, and a thin wave that closes in. It covers exactly the circle the missiles are aimed into.
  const RET_VS = `varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const RET_FS = `uniform float uA; uniform float uT; uniform float uStill; uniform float uK; varying vec2 vP;
  float aa;
  float band(float x, float lo, float hi) { return smoothstep(lo - aa, lo + aa, x) * (1.0 - smoothstep(hi - aa, hi + aa, x)); }
  float seg(float ang, float n, float fill) { float f = fract(ang / 6.2831853 * n); float w = aa * n / 3.0; return smoothstep(0.0, w, f) * (1.0 - smoothstep(fill - w, fill + w, f)); }
  void main() {
    vec2 p = vP * 1.08; float r = length(p); aa = fwidth(r) * 0.9 + 0.0005;
    if (r > 1.075) discard;
    float a = atan(p.y, p.x), t = uStill > 0.5 ? 0.0 : uT;
    vec3 red = vec3(0.93, 0.10, 0.14), amber = vec3(1.0, 0.70, 0.10), dark = vec3(0.10, 0.02, 0.02);
    vec3 col = red; float al = r < 1.0 ? 0.07 + 0.13 * r * r * r : 0.0;
    float rim = band(r, 0.915, 0.995), outline = band(r, 0.895, 1.015) * seg(a + t * 0.55 + 0.02, 12.0, 0.80);
    col = mix(col, dark, outline * 0.85); al = max(al, outline * 0.75);
    float s1 = rim * seg(a + t * 0.55, 12.0, 0.76); col = mix(col, red, s1); al = max(al, s1);
    float edge = band(r, 1.030, 1.055); col = mix(col, amber, edge); al = max(al, edge * 0.85);
    float ticks = band(r, 0.815, 0.875) * seg(a - t * 0.9, 48.0, 0.38); col = mix(col, amber, ticks); al = max(al, ticks * 0.95);
    float inner = band(r, 0.44, 0.49) * seg(a + t * 1.3, 4.0, 0.62); col = mix(col, amber, inner); al = max(al, inner * 0.95);
    float q = mod(a - t * 0.25 + 0.7853982, 1.5707963) - 0.7853982;
    float side = abs(q) * r, ch = r - side * 0.9;
    float chev = band(ch, 0.62, 0.70) * (1.0 - smoothstep(0.13 - aa, 0.13 + aa, side)); col = mix(col, amber, chev); al = max(al, chev);
    float bar = (1.0 - smoothstep(0.016 - aa, 0.016 + aa, min(abs(p.x), abs(p.y)))) * band(r, 0.07, 0.30); col = mix(col, amber, bar); al = max(al, bar);
    float dot = 1.0 - smoothstep(0.045 - aa, 0.045 + aa, r); col = mix(col, red, dot); al = max(al, dot);
    float wr = uStill > 0.5 ? 0.66 : 1.0 - fract(uT * 0.8);
    float wave = band(r, wr - 0.018, wr + 0.018) * step(r, 0.9); col = mix(col, amber, wave * 0.8); al = max(al, wave * 0.5);
    al *= uA * uK; if (al < 0.012) discard;
    gl_FragColor = vec4(col, al);
  }`;
  function makeReticle(group) {
    const geo = new T.PlaneGeometry(2, 2, 22, 22); geo.rotateX(-HALF_PI);
    const u = { uA: { value: 0 }, uT: { value: 0 }, uStill: { value: 0 } };
    const look = (k, over) => new T.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uK: { value: k } }, u), vertexShader: RET_VS, fragmentShader: RET_FS, transparent: true, depthWrite: false, side: T.DoubleSide, extensions: { derivatives: true } }, over));
    const mat = look(1, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; group.add(mesh);
    // a faint second drawing through walls and roofs, so the whole zone can be read inside a crowded base
    const ghost = new T.Mesh(geo, look(0.32, { depthTest: false })); ghost.frustumCulled = false; ghost.renderOrder = 2; mesh.add(ghost);
    return { mesh, geo, key: null, a: 0, seen: false };
  }

  function create(three, opts) {
    T = three; const tex = textures();
    const group = new T.Group(); group.name = 'barrage'; opts.parent.add(group);
    let low = !!opts.low, still = false;
    const ground = opts.ground || (() => 0);
    const HEADS = 32, CHUNKS = 160, RINGS = 40, SCORCH = 28;
    const solidMat = new T.ShaderMaterial({ vertexShader: SOLID_VS, fragmentShader: SOLID_FS });
    const inst = (geo, mat, cap, order) => { const m = new T.InstancedMesh(geo, mat, cap); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = order || 0; group.add(m); return m; };
    const heads = inst(warheadGeo(), solidMat, HEADS);
    const jets = inst(jetGeo(), new T.ShaderMaterial({ vertexShader: JET_VS, fragmentShader: VC_FS, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }), HEADS, 5);
    const chunkGeo = merged([{ geo: new T.TetrahedronGeometry(1, 0), c0: 0x2a211c, c1: 0x6a5546 }]);
    const chunks = inst(chunkGeo, solidMat, CHUNKS);
    const smoke = partLayer(group, 1100, tex.puff, false, 4), glow = partLayer(group, 500, tex.glow, true, 6);
    const rings = groundLayer(group, RINGS, { iRing: 4, iCol: 4, iW: 1 }, RING_VS, RING_FS, null, 3);
    const scorch = groundLayer(group, SCORCH, { iSpot: 4, iAR: 2 }, DECAL_VS, DECAL_FS, { map: { value: tex.scorch } }, 1);
    const reticles = [makeReticle(group), makeReticle(group), makeReticle(group)];
    const heads_ = [], debris = [], ringList = [], marks = [], trails = new Map();
    for (let i = 0; i < CHUNKS; i++) debris.push({ on: false });
    let debrisAt = 0, frameNo = 0, clock = 0;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), vp = new T.Vector3(), vs = new T.Vector3(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3();
    const rnd = (a, b) => a + Math.random() * (b - a);

    function zone(key, x, z, r, a) {
      let R = reticles.find(o => o.key === key);
      if (!R) {
        R = reticles.find(o => o.key == null) || reticles.reduce((m, o) => (o.a < m.a ? o : m));
        R.key = key; R.a = 0;
        const P = R.geo.attributes.position;   // lie on the ground under it, hill or flat
        R.mesh.position.set(x, 0, z); R.mesh.scale.set(r * 1.08, 1, r * 1.08);
        if (!R.flat) R.flat = Float32Array.from(P.array);
        for (let i = 0; i < P.count; i++) P.setY(i, ground(x + R.flat[i * 3] * r * 1.08, z + R.flat[i * 3 + 2] * r * 1.08) + 0.17);
        P.needsUpdate = true;
      }
      R.want = a == null ? 1 : a; R.seen = true;
    }
    // A missile `k` of the way (0..1) from (sx,sy,sz) to (tx,ty,tz): out of the rack, over the top, then straight down
    const path = (s, k, out) => {
      const u = 1 - k, cx = s[3] + (s[0] - s[3]) * 0.2, cz = s[5] + (s[2] - s[5]) * 0.2, cy = Math.max(s[1], s[4] + 13) + 3.5;
      return out.set(u * u * s[0] + 2 * u * k * cx + k * k * s[3], u * u * s[1] + 2 * u * k * cy + k * k * s[4], u * u * s[2] + 2 * u * k * cz + k * k * s[5]);
    };
    const _a = new T.Vector3(), _b = new T.Vector3(), _c = new T.Vector3();
    function missile(key, sx, sy, sz, tx, ty, tz, k) {
      const s = [sx, sy, sz, tx, ty + 0.35, tz];
      let tr = trails.get(key);
      if (!tr) { tr = { k: 0, left: 0 }; trails.set(key, tr); }
      tr.seen = frameNo;
      const fall = x => x * x * (0.35 + 0.65 * x);   // gathers speed all the way down
      const now = Math.max(0, Math.min(1, k)), kk = fall(now);
      path(s, kk, _a); path(s, Math.min(1, kk + 0.02), _b); path(s, Math.max(0, kk - 0.02), _c);
      dir.subVectors(_b, _c).normalize();
      if (heads_.length < HEADS) heads_.push([_a.x, _a.y, _a.z, dir.x, dir.y, dir.z]);
      glow.extra.push([_a.x - dir.x * 1.15, _a.y - dir.y * 1.15, _a.z - dir.z * 1.15, 1.05, 0, [1.0, 0.55, 0.12], 0.6]);   // behind the fins, so the shell stays a shape
      // the trail: puffs at even distances from where it was last frame, so it is whole at any frame rate
      const from = path(s, fall(tr.k), _b), dist = from.distanceTo(_a), step = low ? 0.95 : 0.55;
      let at = tr.left;
      for (let n = 0; at < dist && n < 40; n++, at += step) {
        const f = fall(tr.k) + (kk - fall(tr.k)) * (at / dist);
        path(s, f, _c);
        const x = _c.x - dir.x * 0.9, y = _c.y - dir.y * 0.9, z = _c.z - dir.z * 0.9;
        emit(smoke, { x: x + rnd(-0.08, 0.08), y, z: z + rnd(-0.08, 0.08), vx: rnd(-0.2, 0.2), vy: rnd(0.15, 0.45), vz: rnd(-0.2, 0.2), life: rnd(0.75, 1.1), s0: low ? 0.75 : 0.55, s1: low ? 2.0 : 1.6, a: 0.7, spin: rnd(-1.2, 1.2), ramp: C.trail });
        if (Math.random() < (low ? 0.35 : 0.75)) emit(glow, { x, y, z, vx: rnd(-1.4, 1.4), vy: rnd(-1.6, 0.6), vz: rnd(-1.4, 1.4), g: 5, life: rnd(0.25, 0.6), s0: rnd(0.16, 0.3), s1: 0.04, ramp: C.ember });
      }
      tr.left = at - dist; tr.k = now;
    }
    // The rack lets one go
    function launch(x, y, z) {
      for (let i = 0; i < (low ? 2 : 4); i++) emit(smoke, { x, y, z, vx: rnd(-1.6, 1.6), vy: rnd(-0.4, 0.9), vz: rnd(-1.6, 1.6), drag: 0.82, life: rnd(0.5, 0.8), s0: 0.6, s1: 2.0, a: 0.6, spin: rnd(-2, 2), ramp: C.trail });
      emit(glow, { x, y, z, life: 0.18, s0: 2.4, s1: 1.0, a: 0.75, ramp: C.hot });
    }
    // One warhead goes off at (x, y, z). lit: this one may flash white (world3d.js holds that to three a second)
    function impact(x, y, z, lit) {
      const gy = y;
      if (lit) emit(glow, { x, y: gy + 1.0, z, life: 0.12, s0: 3.6, s1: 2.2, a: 0.9, ramp: C.flash });
      // the fireball: lumps of fire that boil outward and up and burn down to smoke
      const nf = low ? 6 : 12;
      for (let i = 0; i < nf; i++) {
        const a = i / nf * 6.283 + rnd(0, 0.9), r = i < 2 ? rnd(0, 0.15) : rnd(0.25, 0.75), sp = rnd(1.4, 3.4);
        emit(smoke, { x: x + Math.cos(a) * r, y: gy + 0.55 + rnd(0, 0.7), z: z + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: i < 3 ? rnd(2.4, 4.0) : rnd(0.7, 2.6), vz: Math.sin(a) * sp, drag: 0.72,
          life: rnd(0.55, 0.85), delay: i < 4 ? 0 : rnd(0, 0.09), s0: low ? 1.35 : 1.05, s1: rnd(2.3, 3.2) * (low ? 1.1 : 1), a: 1, in: 0.03, spin: rnd(-3, 3), ramp: lit ? C.fire : C.fireDim });
      }
      // the heat at its heart (added light, warm, never white)
      emit(glow, { x, y: gy + 0.8, z, life: 0.3, s0: 2.4, s1: 3.6, a: lit ? 0.75 : 0.4, ramp: C.hot });
      // the dark plumes that hang
      const np = low ? 3 : 6;
      for (let i = 0; i < np; i++) {
        const a = rnd(0, 6.283), r = rnd(0, 0.8);
        emit(smoke, { x: x + Math.cos(a) * r, y: gy + 0.8 + rnd(0, 0.5), z: z + Math.sin(a) * r, vx: Math.cos(a) * rnd(0.2, 0.9) + 0.25, vy: rnd(0.9, 2.0), vz: Math.sin(a) * rnd(0.2, 0.9), drag: 0.9,
          life: rnd(1.5, 2.0), delay: rnd(0.1, 0.3), s0: 1.0, s1: rnd(2.4, 3.4), a: 0.66, in: 0.18, spin: rnd(-0.7, 0.7), ramp: C.plume });
      }
      // the shockwave: a thick ring of fire-bright ground, a wider one of dust behind it, and the dust itself
      ringList.push({ x, y: gy + 0.2, z, age: 0, life: 0.5, r0: 0.6, r1: 3.4, w0: 1.15, w1: 0.5, a: 1, col: [1.0, 0.62, 0.16] });
      ringList.push({ x, y: gy + 0.15, z, age: -0.06, life: 0.7, r0: 0.8, r1: 4.1, w0: 1.5, w1: 0.6, a: 0.5, col: [0.62, 0.50, 0.36] });
      while (ringList.length > RINGS) ringList.shift();
      const nd = low ? 5 : 10;
      for (let i = 0; i < nd; i++) {
        const a = i / nd * 6.283 + rnd(0, 0.5), sp = rnd(5, 8);
        emit(smoke, { x: x + Math.cos(a) * 0.5, y: gy + 0.3, z: z + Math.sin(a) * 0.5, vx: Math.cos(a) * sp, vy: rnd(0.2, 0.7), vz: Math.sin(a) * sp, drag: 0.68, life: rnd(0.6, 0.95), s0: 0.7, s1: 1.8, a: 0.55, spin: rnd(-1.5, 1.5), ramp: C.dust });
      }
      // rubble thrown up and falling back, and sparks
      for (let i = 0; i < (low ? 5 : 10); i++) {
        const d = debris[debrisAt++ % CHUNKS], a = rnd(0, 6.283), sp = rnd(2.2, 6.2);
        d.on = true; d.x = x + Math.cos(a) * 0.4; d.y = gy + 0.4; d.z = z + Math.sin(a) * 0.4; d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = rnd(5.5, 11);
        d.rx = rnd(0, 6); d.ry = rnd(0, 6); d.sx = rnd(-9, 9); d.sy = rnd(-9, 9); d.s = rnd(0.1, 0.24); d.age = 0; d.life = rnd(1.3, 1.9); d.floor = gy + d.s * 0.4;
      }
      for (let i = 0; i < (low ? 5 : 12); i++) {
        const a = rnd(0, 6.283), sp = rnd(3, 9);
        emit(glow, { x, y: gy + 0.6, z, vx: Math.cos(a) * sp, vy: rnd(3, 9), vz: Math.sin(a) * sp, g: 16, life: rnd(0.35, 0.8), s0: rnd(0.24, 0.42), s1: 0.06, ramp: C.ember });
      }
      marks.push({ x, y: gy + 0.07 + (marks.length % 8) * 0.004, z, r: rnd(2.5, 3.2), rot: rnd(0, 6.283), age: 0 });
      while (marks.length > SCORCH) marks.shift();
    }

    function frame(dt, stillNow) {
      dt = Math.min(0.1, Math.max(0, dt)); frameNo++; clock += dt; still = !!stillNow;
      smoke.lim = low ? 520 : smoke.cap; glow.lim = low ? 240 : glow.cap;
      // warheads and their exhaust
      let n = 0;
      for (const h of heads_) {
        dir.set(h[3], h[4], h[5]); q.setFromUnitVectors(up, dir);
        m4.compose(vp.set(h[0], h[1], h[2]), q, vs.setScalar(1)); heads.setMatrixAt(n, m4);
        const flick = 0.88 + 0.24 * Math.random();
        m4.compose(vp.set(h[0] - h[3] * 0.62, h[1] - h[4] * 0.62, h[2] - h[5] * 0.62), q, vs.set(1, flick, 1)); jets.setMatrixAt(n, m4);
        n++;
      }
      heads_.length = 0;
      heads.count = jets.count = n; heads.visible = jets.visible = n > 0;
      if (n) heads.instanceMatrix.needsUpdate = jets.instanceMatrix.needsUpdate = true;
      for (const [k, tr] of trails) if (tr.seen < frameNo - 3) trails.delete(k);
      tickParts(smoke, dt); tickParts(glow, dt);
      n = 0;
      for (const d of debris) {
        if (!d.on) continue;
        d.age += dt; if (d.age >= d.life) { d.on = false; continue; }
        d.vy -= 20 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < d.floor) { d.y = d.floor; d.vy = -d.vy * 0.3; d.vx *= 0.5; d.vz *= 0.5; d.sx *= 0.5; d.sy *= 0.5; }
        d.rx += d.sx * dt; d.ry += d.sy * dt;
        q.setFromEuler(e.set(d.rx, d.ry, 0));
        m4.compose(vp.set(d.x, d.y, d.z), q, vs.setScalar(d.s * Math.min(1, (d.life - d.age) / 0.4))); chunks.setMatrixAt(n++, m4);
      }
      chunks.count = n; chunks.visible = n > 0; if (n) chunks.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = ringList.length - 1; i >= 0; i--) { const r = ringList[i]; r.age += dt; if (r.age >= r.life) ringList.splice(i, 1); }
      for (const r of ringList) {
        if (r.age < 0 || n >= RINGS) continue;
        const k = r.age / r.life, o = 1 - Math.pow(1 - k, 3), A = rings.A;
        A.iRing.array.set([r.x, r.y, r.z, r.r0 + (r.r1 - r.r0) * o], n * 4);
        A.iCol.array.set([r.col[0], r.col[1], r.col[2], r.a * (1 - k)], n * 4);
        A.iW.array[n] = r.w0 + (r.w1 - r.w0) * k; n++;
      }
      push(rings, n);
      n = 0;
      for (let i = marks.length - 1; i >= 0; i--) { marks[i].age += dt; if (marks[i].age > 7) marks.splice(i, 1); }
      for (const s of marks) {
        scorch.A.iSpot.array.set([s.x, s.y, s.z, s.r], n * 4);
        scorch.A.iAR.array.set([0.8 * Math.min(1, s.age / 0.08) * Math.min(1, (7 - s.age) / 2.5), s.rot], n * 2); n++;
      }
      push(scorch, n);
      for (const R of reticles) {
        if (R.key == null) continue;
        const want = R.seen ? R.want : 0;
        R.a = want >= R.a ? Math.min(want, R.a + dt * 7) : Math.max(want, R.a - dt * 4);
        R.seen = false;
        if (R.a <= 0.01) { R.key = null; R.mesh.visible = false; continue; }
        R.mesh.visible = true;
        const U = R.mesh.material.uniforms; U.uA.value = R.a; U.uT.value = clock; U.uStill.value = still ? 1 : 0;
      }
    }
    // a new fight: nothing of the last one stays behind
    function clear() {
      for (const L of [smoke, glow]) { for (const p of L.list) p.on = false; L.extra.length = 0; }
      for (const d of debris) d.on = false;
      for (const R of reticles) { R.key = null; R.a = 0; R.mesh.visible = false; }
      ringList.length = 0; marks.length = 0; heads_.length = 0; trails.clear();
      frame(0, still);
    }
    return {
      group, zone, missile, launch, impact, frame, clear,
      setLow(v) { low = !!v; },
      counts: () => ({ heads: heads.count, smoke: smoke.g.instanceCount, glow: glow.g.instanceCount, chunks: chunks.count, rings: rings.g.instanceCount, marks: marks.length, reticles: reticles.filter(r => r.mesh.visible).length }),
    };
  }
  // the parts medkitfx.js is made of too, so both share their shader programs
  root.SNSBarrageFX = { create, kit: three => { T = three; return { merged, partLayer, emit, tickParts, SOLID_VS, SOLID_FS }; } };
})(typeof window !== 'undefined' ? window : globalThis);
