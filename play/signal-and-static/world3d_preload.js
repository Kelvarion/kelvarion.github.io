// Signal and Static: 3D preload, pooling and readability kit (Rulings 254, 256, 258, 262, 263).
// Standalone, zero-dependency UMD module: window.SNS_W3D_PERF and module.exports. THREE (r147) is always
// passed in by the caller, so the file loads and tests without a browser. Nothing here touches the game by
// itself: world3d.js (or any integrator) calls it.
//
// Integration contracts:
//  - Ghosts and the plateau edge are cached and only hidden, never disposed, between clicks. If they are
//    parented under a group that world3d tears down (sectorGroup), pass `parent: () => sectorGroup` and
//    `markShared: markTreeShared` so disposeTree() leaves their GPU resources alone.
//  - The plateau edge samples terrain height: call invalidatePlateauEdge() after a sector or biome change.
//  - Warm ghosts only after world3d's GLB models are ready, or the procedural fallback building is what stays cached.
//  - Barricade meshes run their length along local X. basedef_v2 `angle` maps to rotation.y = -angle
//    (mesh.userData.placeAt(bar) does it).
//  - Turret rigs use the node names world3d already animates: 'turretHead', 'turretBarrels', 'turretTierAcc',
//    and an invisible pick proxy with userData.turretHit.

(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.SNS_W3D_PERF = api;
  if (typeof window !== 'undefined' && window && window !== root) window.SNS_W3D_PERF = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const VERSION = '1.0.0';

  const nowMs = (typeof performance !== 'undefined' && performance && typeof performance.now === 'function')
    ? () => performance.now()
    : () => Date.now();

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const hexNum = c => (typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16));

  function deepFreeze(o) {
    for (const k in o) if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]);
    return Object.freeze(o);
  }

  // ---------------------------------------------------------------- Ruling 256: faction palettes
  // Grounded neutral armour with a small share of faction trim. `shares` is the art-direction budget by
  // visible area. Bolt colours keep the game's existing species shot colours, except where one would read as
  // SIGNAL's orange rifle fire (Ruling 249-D): Archon moves to white-gold and Vex to magma magenta.
  const SHARES = { neutral: 0.78, trim: 0.18, glow: 0.04 };
  const palette = (id, label, armor, graphite, trim, bolt, boltCore, roughness, metalness) =>
    ({ id, label, armor, graphite, trim, bolt, boltCore, roughness, metalness, shares: { ...SHARES } });

  const FACTION_PALETTES = deepFreeze({
    signal:  palette('signal',  'SIGNAL',        '#526071', '#2b3440', '#2dd4bf', '#ff8c24', '#ffe08a', 0.46, 0.64),
    static:  palette('static',  'STATIC',        '#474f59', '#252a30', '#ef4444', '#ff4d4f', '#ffd1d1', 0.50, 0.62),
    mycelia: palette('mycelia', 'Mycelia Brood', '#565c45', '#2e3226', '#a3e635', '#a3e635', '#ecfccb', 0.74, 0.16),
    archon:  palette('archon',  'Archon Synod',  '#8a8371', '#3d382e', '#f5b301', '#fff1a8', '#ffffff', 0.42, 0.62),
    null:    palette('null',    'Null Choir',    '#4a4658', '#221f2e', '#a78bfa', '#8b5cf6', '#e9e3ff', 0.50, 0.50),
    vex:     palette('vex',     'Vex Swarm',     '#5a463e', '#2b201c', '#ea580c', '#ff2f92', '#ffd6ea', 0.66, 0.28),
    abyssal: palette('abyssal', 'Abyssal Choir', '#3f5160', '#1e2a36', '#06b6d4', '#06b6d4', '#cffafe', 0.40, 0.48),
  });

  const FACTION_ALIASES = Object.freeze({
    solari: 'archon', synod: 'archon', brood: 'mycelia', swarm: 'vex', abyss: 'abyssal', choir: 'abyssal',
  });

  // An unknown faction reads as STATIC: an enemy must never be painted as the player by accident.
  function resolveFaction(key) {
    if (typeof key !== 'string') return 'static';
    const k = key.toLowerCase();
    if (has(FACTION_PALETTES, k)) return k;
    if (has(FACTION_ALIASES, k)) return FACTION_ALIASES[k];
    return 'static';
  }

  // ---------------------------------------------------------------- Grok Ruling 254 C1/C2: terrain clarity
  const TERRAIN_CLARITY_TUNING = deepFreeze({
    groundSatMul: 0.72,
    groundValClamp: [0.22, 0.56],
    canvasFilter: 'saturate(0.92) contrast(1.06)',
    unitValueLift: 1.12,
  });

  // Desaturate (HSV saturation) and clamp the brightness (HSV value) of a ground colour. Accepts 0xrrggbb or
  // '#rrggbb' and returns the same type, because world3d's PALETTE holds both. Apply once, after world3d's
  // saturateNature() pass; anything unreadable is returned unchanged.
  function tuneTerrainColorHex(hex, tuning) {
    const t = tuning || TERRAIN_CLARITY_TUNING;
    let n = null;
    if (typeof hex === 'number' && Number.isFinite(hex)) n = hex & 0xffffff;
    else if (typeof hex === 'string') {
      let s = hex.trim().replace(/^#/, '');
      if (/^[0-9a-f]{3}$/i.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
      if (/^[0-9a-f]{6}$/i.test(s)) n = parseInt(s, 16);
    }
    if (n === null) return hex;
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d > 0) {
      if (max === r) h = ((g - b) / d + 6) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
    }
    const s = (max > 0 ? d / max : 0) * t.groundSatMul;
    const v = clamp(max, t.groundValClamp[0], t.groundValClamp[1]);
    const channel = off => {
      const k = (off + h) % 6;
      return Math.round((v - v * s * clamp(Math.min(k, 4 - k), 0, 1)) * 255);
    };
    const out = (channel(5) << 16) | (channel(3) << 8) | channel(1);
    return typeof hex === 'number' ? out : '#' + out.toString(16).padStart(6, '0');
  }

  // ---------------------------------------------------------------- shared GPU resources (per THREE instance)
  // Barricades and turret rigs are rebuilt while the player drags and swaps roles, so every geometry and
  // material they use is made once and reused.
  const RES = new WeakMap();
  function resources(THREE) {
    let r = RES.get(THREE);
    if (!r) RES.set(THREE, r = { geo: new Map(), mat: new Map() });
    return r;
  }
  function geo(THREE, type, ...args) {
    const m = resources(THREE).geo, key = type + ':' + args.join(',');
    let g = m.get(key);
    if (!g) m.set(key, g = new THREE[type](...args));
    return g;
  }
  function sharedMat(THREE, key, make) {
    const m = resources(THREE).mat;
    let v = m.get(key);
    if (!v) m.set(key, v = make());
    return v;
  }
  function stdMat(THREE, color, roughness, metalness, emissive, emissiveIntensity) {
    const key = ['std', color, roughness, metalness, emissive || 0, emissiveIntensity || 0].join('|');
    return sharedMat(THREE, key, () => {
      const p = { color: hexNum(color), roughness, metalness };
      if (emissive) { p.emissive = hexNum(emissive); p.emissiveIntensity = emissiveIntensity; }
      return new THREE.MeshStandardMaterial(p);
    });
  }
  // For a host that frees subtrees (world3d's markShared / SHARED_RES).
  function getSharedResources(THREE) {
    const r = resources(THREE);
    return { geometries: Array.from(r.geo.values()), materials: Array.from(r.mat.values()) };
  }

  const MATERIAL_ROLES = Object.freeze(['armor', 'accent', 'weapon', 'bolt']);

  function applyFactionAccentMaterial(THREE, factionKey, role) {
    const p = FACTION_PALETTES[resolveFaction(factionKey)];
    if (MATERIAL_ROLES.indexOf(role) < 0) throw new Error('Unknown material role: ' + role);
    return sharedMat(THREE, 'faction|' + p.id + '|' + role, () => {
      let m;
      if (role === 'bolt') {
        // unlit and left out of tone mapping, so ACES does not wash a tracer out
        m = new THREE.MeshBasicMaterial({ color: hexNum(p.bolt), transparent: true, opacity: 0.95, depthWrite: false });
        m.toneMapped = false;
      } else if (role === 'armor') {
        m = new THREE.MeshStandardMaterial({ color: hexNum(p.armor), roughness: p.roughness, metalness: p.metalness });
      } else if (role === 'weapon') {
        m = new THREE.MeshStandardMaterial({ color: hexNum(p.graphite), roughness: Math.max(0.2, p.roughness - 0.08), metalness: Math.min(0.85, p.metalness + 0.08) });
      } else {
        m = new THREE.MeshStandardMaterial({ color: hexNum(p.trim), roughness: 0.38, metalness: 0.38, emissive: hexNum(p.trim), emissiveIntensity: 0.35 });
      }
      m.userData = Object.assign(m.userData || {}, { faction: p.id, role });
      return m;
    });
  }

  // ---------------------------------------------------------------- small mesh helpers
  function part(THREE, parent, geometry, material, x, y, z, name) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (name) m.name = name;
    parent.add(m);
    return m;
  }
  function group(THREE, parent, x, y, z, name) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (name) g.name = name;
    if (parent) parent.add(g);
    return g;
  }
  const box = (THREE, w, h, d) => geo(THREE, 'BoxGeometry', w, h, d);
  const cyl = (THREE, rt, rb, h, n) => geo(THREE, 'CylinderGeometry', rt, rb, h, n);
  const torus = (THREE, r, t) => geo(THREE, 'TorusGeometry', r, t, 8, 18);
  const ball = (THREE, r) => geo(THREE, 'SphereGeometry', r, 10, 8);

  // ---------------------------------------------------------------- Ruling 262: Blast Barricade
  // Footprint matches basedef_v2 BARRICADE_TUNE (length 4.2, thickness 1.3, five levels).
  const BARRICADE_DIMENSIONS = Object.freeze({ length: 4.2, thickness: 1.3, maxTier: 5 });
  const BARRICADE_DAMAGE = Object.freeze({ damaged: 0.66, critical: 0.33 });
  const SLOPE = 0.38;

  function createBarricadeMesh(THREE, options) {
    const o = options || {};
    const tier = clamp(Math.round(Number(o.tier != null ? o.tier : o.level) || 1), 1, BARRICADE_DIMENSIONS.maxTier);
    const p = FACTION_PALETTES[resolveFaction(o.faction || 'signal')];
    const armor = applyFactionAccentMaterial(THREE, p.id, 'armor');
    const dark = applyFactionAccentMaterial(THREE, p.id, 'weapon');
    const trim = applyFactionAccentMaterial(THREE, p.id, 'accent');
    const hazard = stdMat(THREE, '#e0a526', 0.6, 0.3);
    const scorch = stdMat(THREE, '#14110f', 0.95, 0.05);
    const ember = stdMat(THREE, '#3a1406', 0.8, 0.1, '#ff6a1a', 1.4);

    const g = new THREE.Group();
    g.name = 'blastBarricade';
    const L = BARRICADE_DIMENSIONS.length, T = BARRICADE_DIMENSIONS.thickness;
    const H = 0.8 + (tier - 1) * 0.09;
    const sin = Math.sin(SLOPE), cos = Math.cos(SLOPE);
    const baseTop = 0.26;
    const top = baseTop + H;

    part(THREE, g, box(THREE, L, 0.26, T), dark, 0, 0.13, 0, 'plinth');
    part(THREE, g, box(THREE, L - 0.3, H, 0.55), armor, 0, baseTop + H / 2, 0, 'core');

    // Two sloped glacis faces, each with four bolted armour plates, kept inside the footprint
    const zc = T / 2 - 0.11 * cos - (H / 2) * sin;
    const yc = baseTop + (H / 2) * cos;
    const plates = [], scorchLight = [], scorchHeavy = [];
    for (const side of [1, -1]) {
      const face = part(THREE, g, box(THREE, L - 0.34, H, 0.1), armor, 0, yc, side * zc, 'glacis');
      face.rotation.x = -side * SLOPE;
      const ny = sin, nz = side * cos;
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.93;
        const plate = part(THREE, g, box(THREE, 0.84, H * 0.7, 0.06), i % 2 ? dark : armor, x, yc + 0.08 * ny, side * zc + 0.08 * nz, 'armorPlate');
        plate.rotation.x = -side * SLOPE;
        plates.push(plate);
      }
      const mark = (list, x, w, h, mat, name) => {
        const s = part(THREE, g, box(THREE, w, h, 0.01), mat, x, yc + 0.116 * ny, side * zc + 0.116 * nz, name);
        s.rotation.x = -side * SLOPE;
        s.castShadow = false;
        list.push(s);
      };
      mark(scorchLight, side * 0.9, 0.7, H * 0.42, scorch, 'scorch');
      mark(scorchLight, -side * 1.35, 0.42, H * 0.3, scorch, 'scorch');
      mark(scorchHeavy, -side * 0.35, 1.0, H * 0.55, scorch, 'scorch');
      mark(scorchHeavy, -side * 0.35, 0.5, 0.06, ember, 'emberCrack');
    }

    // Buttresses, capping rail with hazard stripes, faction trim lines
    for (const x of [-(L / 2 - 0.12), L / 2 - 0.12]) part(THREE, g, box(THREE, 0.22, H + 0.14, 1.0), dark, x, baseTop + (H + 0.14) / 2, 0, 'buttress');
    part(THREE, g, box(THREE, L - 0.36, 0.1, 0.46), dark, 0, top + 0.05, 0, 'cap');
    for (let i = 0; i < 10; i++) {
      const s = part(THREE, g, box(THREE, 0.19, 0.02, 0.36), i % 2 ? dark : hazard, (i - 4.5) * 0.36, top + 0.11, 0, 'hazardStripe');
      s.rotation.y = 0.45;
      s.castShadow = false;
    }
    for (const z of [-0.25, 0.25]) part(THREE, g, box(THREE, L - 0.36, 0.06, 0.05), trim, 0, top + 0.06, z, 'factionTrim');

    // Upgrade tiers read by silhouette
    if (tier >= 2) for (const x of [-0.93, 0, 0.93]) part(THREE, g, box(THREE, 0.08, H + 0.08, 0.72), dark, x, baseTop + (H + 0.08) / 2, 0, 'tierRib');
    if (tier >= 3) for (const x of [-1.4, 0, 1.4]) part(THREE, g, cyl(THREE, 0.09, 0.12, 0.16, 8), armor, x, top + 0.18, 0, 'tierStud');
    if (tier >= 4) part(THREE, g, box(THREE, L - 0.02, 0.05, T - 0.02), trim, 0, 0.285, 0, 'tierBaseTrim').castShadow = false;
    if (tier >= 5) for (const x of [-(L / 2 - 0.12), L / 2 - 0.12]) part(THREE, g, ball(THREE, 0.11), trim, x, top + 0.24, 0, 'tierEmitter');

    const forced = !!o.damaged;
    function setHpFrac(frac) {
      const f = Number.isFinite(frac) ? clamp(frac, 0, 1) : 1;
      const state = f <= 0 ? 'destroyed'
        : f < BARRICADE_DAMAGE.critical ? 'critical'
          : (f < BARRICADE_DAMAGE.damaged || forced) ? 'damaged' : 'intact';
      const heavy = state === 'critical' || state === 'destroyed';
      const light = heavy || state === 'damaged';
      for (let i = 0; i < scorchLight.length; i++) scorchLight[i].visible = light;
      for (let i = 0; i < scorchHeavy.length; i++) scorchHeavy[i].visible = heavy;
      plates[1].visible = !heavy;   // two plates are blown off a critical wall
      plates[6].visible = !heavy;
      g.scale.y = state === 'destroyed' ? 0.4 : 1;
      g.userData.hpFrac = f;
      g.userData.state = state;
      g.userData.damaged = light;
      return state;
    }

    g.userData = {
      kind: 'blast_barricade',
      tier,
      faction: p.id,
      setHpFrac,
      // `bar` is a basedef_v2 barricade record: {x, z, angle, length, thickness, hp, maxHp}
      placeAt(bar) {
        g.position.set(bar.x, g.position.y, bar.z);
        g.rotation.y = -(bar.angle || 0);
        g.scale.x = (bar.length || L) / L;
        g.scale.z = (bar.thickness || T) / T;
        if (Number.isFinite(bar.hp) && bar.maxHp > 0) setHpFrac(bar.hp / bar.maxHp);
        return g;
      },
    };
    setHpFrac(o.hpFrac);
    return g;
  }

  // ---------------------------------------------------------------- Ruling 263: turret role rigs
  const TURRET_ROLE_KEYS = Object.freeze(['autocannon', 'rail', 'arc', 'repair']);

  function createTurretRoleRig(THREE, roleKey, options) {
    const role = TURRET_ROLE_KEYS.indexOf(roleKey) >= 0 ? roleKey : 'autocannon';
    const p = FACTION_PALETTES[resolveFaction((options && options.faction) || 'signal')];
    const armor = applyFactionAccentMaterial(THREE, p.id, 'armor');
    const dark = applyFactionAccentMaterial(THREE, p.id, 'weapon');
    const trim = applyFactionAccentMaterial(THREE, p.id, 'accent');

    const g = new THREE.Group();
    g.name = 'turretRig_' + role;
    part(THREE, g, cyl(THREE, 1.32, 1.48, 0.24, 12), dark, 0, 0.12, 0, 'footing');
    part(THREE, g, cyl(THREE, 0.96, 1.24, 0.78, 12), armor, 0, 0.56, 0, 'pedestal');
    part(THREE, g, cyl(THREE, 0.86, 0.98, 0.14, 12), trim, 0, 1.02, 0, 'collar');
    const head = group(THREE, g, 0, 1.38, 0, 'turretHead');
    // world3d slides 'turretBarrels' along z for recoil, so it sits at the head's origin
    const barrels = group(THREE, head, 0, 0, 0, 'turretBarrels');
    const muzzles = [], rotors = [], coils = [], rings = [], arms = [], emitters = [];
    const muzzle = (parent, x, y, z) => muzzles.push(group(THREE, parent, x, y, z, 'muzzle'));

    if (role === 'autocannon') {
      // twin six-barrel rotary guns with side ammunition drums
      part(THREE, head, box(THREE, 1.18, 0.66, 1.1), armor, 0, 0, -0.1);
      part(THREE, head, box(THREE, 0.7, 0.2, 0.6), dark, 0, 0.42, -0.2);
      for (const side of [-1, 1]) {
        part(THREE, head, cyl(THREE, 0.3, 0.3, 0.34, 12), dark, side * 0.76, -0.02, -0.2, 'ammoDrum').rotation.z = Math.PI / 2;
        part(THREE, head, box(THREE, 0.06, 0.1, 0.7), trim, side * 0.6, 0.31, -0.05);
        const rotor = group(THREE, barrels, side * 0.34, 0.02, 1.15, 'turretRotor');
        rotor.userData.dir = -side;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          part(THREE, rotor, cyl(THREE, 0.042, 0.042, 1.36, 6), dark, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0).rotation.x = Math.PI / 2;
        }
        part(THREE, rotor, torus(THREE, 0.13, 0.035), armor, 0, 0, 0.5);
        part(THREE, rotor, cyl(THREE, 0.17, 0.17, 0.12, 10), trim, 0, 0, 0.7, 'turretTierAcc').rotation.x = Math.PI / 2;
        rotors.push(rotor);
        muzzle(barrels, side * 0.34, 0.02, 1.95);
      }
    } else if (role === 'rail') {
      // one long split-rail accelerator ringed by capacitor coils
      const glow = stdMat(THREE, '#7dd3fc', 0.3, 0.2, '#38bdf8', 2.4);
      part(THREE, head, box(THREE, 0.8, 0.6, 1.0), armor, 0, -0.02, -0.35);
      part(THREE, head, box(THREE, 0.5, 0.34, 0.5), dark, 0, 0.1, -1.0, 'breech');
      for (const side of [-1, 1]) {
        part(THREE, barrels, box(THREE, 0.1, 0.2, 2.9), dark, side * 0.17, 0.08, 1.45, 'splitRail');
        part(THREE, barrels, box(THREE, 0.03, 0.04, 2.6), glow, side * 0.1, 0.08, 1.45, 'railGlow');
        part(THREE, head, box(THREE, 0.06, 0.12, 0.9), trim, side * 0.42, 0.18, -0.35);
      }
      for (const z of [0.45, 1.05, 1.65, 2.25]) {
        coils.push(part(THREE, barrels, torus(THREE, 0.34, 0.065), glow, 0, 0.08, z, 'turretCoil'));
      }
      part(THREE, barrels, cyl(THREE, 0.09, 0.09, 0.1, 8), trim, 0, 0.08, 2.92, 'turretTierAcc').rotation.x = Math.PI / 2;
      muzzle(barrels, 0, 0.08, 3.0);
    } else if (role === 'arc') {
      // copper-and-steel Tesla pylon: stacked rings, insulators, discharge sphere
      const copper = stdMat(THREE, '#b87333', 0.34, 0.85);
      const steel = stdMat(THREE, '#8a96a3', 0.4, 0.8);
      const arc = stdMat(THREE, '#dbeafe', 0.2, 0.1, '#60a5fa', 2.6);
      part(THREE, head, cyl(THREE, 0.46, 0.62, 0.3, 10), armor, 0, -0.16, 0);
      part(THREE, head, cyl(THREE, 0.14, 0.26, 1.7, 8), steel, 0, 0.8, 0, 'pylon');
      const radii = [0.72, 0.56, 0.42], heights = [0.3, 0.78, 1.24];
      for (let i = 0; i < 3; i++) {
        const ring = part(THREE, head, torus(THREE, radii[i], 0.085), copper, 0, heights[i], 0, 'pylonRing');
        ring.rotation.x = Math.PI / 2;
        rings.push(ring);
        part(THREE, head, cyl(THREE, 0.24, 0.24, 0.07, 10), dark, 0, heights[i] - 0.17, 0, 'insulator');
      }
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3;
        part(THREE, head, box(THREE, 0.08, 0.5, 0.08), copper, Math.cos(a) * 0.32, 1.66, Math.sin(a) * 0.32, 'prong');
      }
      emitters.push(part(THREE, head, ball(THREE, 0.24), arc, 0, 1.82, 0, 'arcOrb'));
      part(THREE, head, torus(THREE, 0.5, 0.035), trim, 0, 0.02, 0).rotation.x = Math.PI / 2;
      muzzle(barrels, 0, 1.82, 0);
    } else {
      // repair relay: two servo welding arms around a green field emitter
      const green = stdMat(THREE, '#a7f3d0', 0.3, 0.1, '#22c55e', 2.4);
      const hazard = stdMat(THREE, '#e0a526', 0.6, 0.3);
      part(THREE, head, cyl(THREE, 0.52, 0.66, 0.46, 8), armor, 0, -0.06, 0);
      part(THREE, head, cyl(THREE, 0.12, 0.16, 0.62, 8), dark, 0, 0.46, -0.12, 'mast');
      const emitter = part(THREE, head, torus(THREE, 0.34, 0.06), green, 0, 0.84, -0.12, 'repairEmitter');
      emitter.rotation.x = Math.PI / 2;
      emitters.push(emitter, part(THREE, head, ball(THREE, 0.15), green, 0, 0.84, -0.12, 'repairCore'));
      for (const side of [-1, 1]) {
        const arm = group(THREE, head, side * 0.6, 0.12, 0.05, 'turretArm');
        arm.userData.side = side;
        part(THREE, arm, ball(THREE, 0.17), dark, 0, 0, 0, 'shoulder');
        part(THREE, arm, box(THREE, 0.17, 0.17, 0.82), armor, side * 0.06, 0.28, 0.32, 'upperArm').rotation.x = -0.72;
        part(THREE, arm, ball(THREE, 0.13), hazard, side * 0.06, 0.56, 0.66, 'elbow');
        part(THREE, arm, box(THREE, 0.12, 0.12, 0.78), dark, side * 0.04, 0.34, 1.0, 'forearm').rotation.x = 0.6;
        part(THREE, arm, cyl(THREE, 0.05, 0.1, 0.24, 8), trim, 0, 0.1, 1.34, 'welder').rotation.x = 2.2;
        part(THREE, arm, ball(THREE, 0.09), green, 0, 0.02, 1.42, 'weldTip');
        arms.push(arm);
        muzzle(arm, 0, 0.02, 1.48);
      }
    }

    // invisible pick proxy, sized like world3d's makeBaseTurretMesh
    const hit = new THREE.Mesh(cyl(THREE, 0.9, 0.9, 2.2, 10), sharedMat(THREE, 'hit', () => new THREE.MeshBasicMaterial({ visible: false })));
    hit.position.set(0, 1.1, 0);
    hit.userData.turretHit = true;
    g.add(hit);

    let spin = 0;
    g.userData = {
      kind: 'turret_rig',
      role,
      faction: p.id,
      muzzles,
      // per frame; allocates nothing
      animate(dt, t, firing) {
        spin = firing ? 22 : spin * Math.max(0, 1 - dt * 3);
        for (let i = 0; i < rotors.length; i++) rotors[i].rotation.z += spin * dt * rotors[i].userData.dir;
        for (let i = 0; i < coils.length; i++) {
          const s = 1 + (firing ? 0.2 : 0.06) * Math.max(0, Math.sin(t * (firing ? 14 : 3) - i * 0.9));
          coils[i].scale.set(s, s, 1);
        }
        for (let i = 0; i < rings.length; i++) rings[i].rotation.z += dt * (firing ? 5 : 0.8) * (i % 2 ? -1 : 1);
        for (let i = 0; i < arms.length; i++) arms[i].rotation.y = arms[i].userData.side * Math.sin(t * (firing ? 4 : 1.2)) * 0.28;
        for (let i = 0; i < emitters.length; i++) emitters[i].scale.setScalar(1 + (firing ? 0.18 : 0.07) * Math.sin(t * 5 + i));
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- Ruling 262: approach path ribbon
  const RIBBON_TUNING = Object.freeze({ spacing: 1.4, y: 0.2, endClear: 2.4, capacity: 320, markers: 4, open: 0x22d3ee, breach: 0xffb020 });

  function makeRibbon(THREE) {
    const g = new THREE.Group();
    g.name = 'snsApproachRibbon';
    // a flat chevron pointing +Z
    const tip = [0, 0, 0.34], lo = [-0.34, 0, -0.06], lb = [-0.34, 0, -0.3], notch = [0, 0, 0.08], rb = [0.34, 0, -0.3], ro = [0.34, 0, -0.06];
    const verts = [].concat(tip, lo, lb, tip, lb, notch, tip, notch, rb, tip, rb, ro);
    const chevron = new THREE.BufferGeometry();
    chevron.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const glowMat = color => {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
      m.toneMapped = false;
      return m;
    };
    const openMat = glowMat(RIBBON_TUNING.open), breachMat = glowMat(RIBBON_TUNING.breach);
    const line = mat => {
      const m = new THREE.InstancedMesh(chevron, mat, RIBBON_TUNING.capacity);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;   // r147 culls instances by the single geometry's bounds
      g.add(m);
      return m;
    };
    const open = line(openMat), breach = line(breachMat);
    const ringGeo = new THREE.RingGeometry(0.85, 1.12, 4), barGeo = new THREE.BoxGeometry(1.5, 0.08, 0.22);
    const markers = [];
    for (let i = 0; i < RIBBON_TUNING.markers; i++) {
      const mk = new THREE.Group();
      mk.name = 'breachTargetMarker';
      const ring = new THREE.Mesh(ringGeo, breachMat);
      ring.rotation.x = -Math.PI / 2;
      mk.add(ring);
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(barGeo, breachMat);
        bar.rotation.y = a;
        bar.position.set(0, 0.04, 0);
        mk.add(bar);
      }
      mk.visible = false;
      g.add(mk);
      markers.push(mk);
    }
    return {
      THREE, group: g, open, breach, markers,
      dummy: new THREE.Object3D(),
      owned: [chevron, ringGeo, barGeo, openMat, breachMat],
      stats: { open: 0, breach: 0, markers: 0, sealed: false, spacing: RIBBON_TUNING.spacing },
    };
  }

  function pathLength(points) {
    let len = 0;
    for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    return len;
  }

  // Lay chevrons along one polyline from the drop point, stopping short of the HQ. Returns the new count.
  function layPath(state, mesh, count, points, spacing, y, groundAt) {
    const limit = pathLength(points) - RIBBON_TUNING.endClear;
    const d = state.dummy;
    let next = spacing * 0.5, walked = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dz = b.z - a.z, seg = Math.hypot(dx, dz);
      if (!(seg > 0)) continue;
      const heading = Math.atan2(dx, dz);
      while (next <= walked + seg && next <= limit && count < RIBBON_TUNING.capacity) {
        const k = (next - walked) / seg, x = a.x + dx * k, z = a.z + dz * k;
        d.position.set(x, groundAt ? groundAt(x, z) + y : y, z);
        d.rotation.set(0, heading, 0);
        d.updateMatrix();
        mesh.setMatrixAt(count++, d.matrix);
        next += spacing;
      }
      walked += seg;
    }
    return count;
  }

  // `previewResult` is SNS_BASEDEF.previewApproachPaths(): { sealed, breachTarget, paths: [{ sealed, points,
  // breachTarget }] }. Open flanks draw cyan, sealed flanks amber with a marker on what gets broken. The pool
  // lives on the container, so calling this on every drag step creates no new GPU resources.
  function updateApproachPathRibbon(THREE, container, previewResult, options) {
    const store = container.userData || (container.userData = {});
    let state = store.snsRibbon;
    if (!state) state = store.snsRibbon = makeRibbon(THREE);
    if (state.group.parent !== container) container.add(state.group);

    const paths = !previewResult ? []
      : previewResult.paths || Object.keys(previewResult.flanks || {}).map(k => previewResult.flanks[k]);
    const groundAt = options && options.groundAt;
    const y = options && options.y != null ? options.y : RIBBON_TUNING.y;
    const allSealed = !!(previewResult && previewResult.sealed === true);

    let total = 0;
    for (const path of paths) total += pathLength(path.points || []);
    // widen the dots before the pool would run out, so no flank is ever cut short
    const spacing = Math.max((options && options.spacing) || RIBBON_TUNING.spacing, total / (RIBBON_TUNING.capacity - paths.length - 1));

    let nOpen = 0, nBreach = 0, nMarks = 0;
    const primary = previewResult && previewResult.breachTarget;
    for (const path of paths) {
      const points = path.points || [];
      if (!(allSealed || path.sealed === true)) {
        nOpen = layPath(state, state.open, nOpen, points, spacing, y, groundAt);
        continue;
      }
      nBreach = layPath(state, state.breach, nBreach, points, spacing, y, groundAt);
      const target = path.breachTarget || primary;
      if (!target || nMarks >= state.markers.length) continue;
      let seen = false;
      for (let i = 0; i < nMarks; i++) if (state.markers[i].userData.targetId === target.id) seen = true;
      if (seen) continue;
      const mk = state.markers[nMarks++];
      mk.userData.targetId = target.id;
      mk.position.set(target.x, (groundAt ? groundAt(target.x, target.z) : 0) + y + 0.04, target.z);
      mk.scale.setScalar(primary && primary.id === target.id ? 1.3 : 1);
      mk.visible = true;
    }
    for (let i = nMarks; i < state.markers.length; i++) state.markers[i].visible = false;
    for (const [mesh, n] of [[state.open, nOpen], [state.breach, nBreach]]) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    const s = state.stats;
    s.open = nOpen; s.breach = nBreach; s.markers = nMarks; s.sealed = allSealed; s.spacing = spacing;
    return s;
  }

  function disposeApproachPathRibbon(container) {
    const state = container && container.userData && container.userData.snsRibbon;
    if (!state) return false;
    if (state.group.parent) state.group.parent.remove(state.group);
    if (state.open.dispose) state.open.dispose();
    if (state.breach.dispose) state.breach.dispose();
    for (const r of state.owned) r.dispose();
    delete container.userData.snsRibbon;
    return true;
  }

  // ---------------------------------------------------------------- Ruling 258: VFX pool
  // For muzzle flashes, bolts, sparks and explosion rings. Size the pool for the busiest moment and combat
  // creates nothing per shot; it grows (and counts it) rather than dropping an effect, unless maxSize is set.
  function createVfxPool(factory, initialSize, options) {
    if (typeof factory !== 'function') throw new Error('createVfxPool needs a factory function');
    const maxSize = (options && options.maxSize) || Infinity;
    const all = [], free = [], active = new WeakMap();
    const n = { acquired: 0, released: 0, reused: 0, grown: 0, dropped: 0, inUse: 0, peak: 0 };

    function make() {
      const obj = factory(all.length);
      if (!obj) throw new Error('VFX pool factory returned nothing');
      obj.visible = false;
      active.set(obj, false);
      all.push(obj);
      return obj;
    }
    const initial = Math.min(maxSize, Math.max(0, initialSize | 0));
    for (let i = 0; i < initial; i++) free.push(make());

    const pool = {
      acquire() {
        let obj = free.pop();
        if (obj) n.reused++;
        else if (all.length < maxSize) { obj = make(); n.grown++; }
        else { n.dropped++; return null; }
        active.set(obj, true);
        obj.visible = true;
        n.acquired++;
        if (++n.inUse > n.peak) n.peak = n.inUse;
        return obj;
      },
      // false for a double release or an object that is not from this pool
      release(obj) {
        if (!obj || active.get(obj) !== true) return false;
        active.set(obj, false);
        obj.visible = false;
        free.push(obj);
        n.released++;
        n.inUse--;
        return true;
      },
      releaseAll() {
        for (let i = 0; i < all.length; i++) pool.release(all[i]);
      },
      stats() {
        return { size: all.length, free: free.length, active: n.inUse, peak: n.peak, acquired: n.acquired, released: n.released, reused: n.reused, grown: n.grown, dropped: n.dropped };
      },
    };
    return pool;
  }

  // ---------------------------------------------------------------- Ruling 258: preload cache
  const GHOST_TINT = Object.freeze({ valid: 0x22d3ee, invalid: 0xff4d4f });
  const PBR_TEXTURE_KEYS = Object.freeze(['steel', 'concrete', 'ground', 'trim']);

  function createPreloadCache(config) {
    const cfg = config || {};
    const THREE = cfg.THREE;
    if (!THREE) throw new Error('createPreloadCache needs THREE');
    const tint = Object.assign({}, GHOST_TINT, cfg.tint);
    const snapping = cfg.snap !== false;

    const records = new Map();
    const buildGhostCache = Object.create(null);
    const textures = new Map();
    const edges = [null, null];   // [outpost, home]: world3d leaves gaps for the Dropship Strip only at home
    const owned = [];
    let active = null, tintValid = null, compiled = false;
    const counts = { ghostHits: 0, ghostMisses: 0, ghostBuilds: 0, acquires: 0, releases: 0, edgeBuilds: 0 };
    const tex = { hits: 0, misses: 0, warmMs: 0 };

    const own = x => { owned.push(x); return x; };
    const basic = (color, opacity, doubleSide) => own(new THREE.MeshBasicMaterial(
      Object.assign({ color, transparent: true, opacity, depthWrite: false }, doubleSide ? { side: THREE.DoubleSide } : null)));
    const ghostMat = basic(tint.valid, 0.44, false);
    const ringMat = basic(tint.valid, 0.9, true);
    const fillMat = basic(tint.valid, 0.14, true);
    const rangeMat = basic(0x38bdf8, 0.28, true);
    const geos = new Map();
    const ownGeo = (key, make) => {
      let g = geos.get(key);
      if (!g) geos.set(key, g = own(make()));
      return g;
    };

    const parentNow = () => (typeof cfg.parent === 'function' ? cfg.parent() : cfg.parent) || cfg.scene || null;
    function attach(obj) {
      const p = parentNow();
      if (p && obj.parent !== p) p.add(obj);
    }

    // Turn a freshly built mesh tree into a hologram. Lights are removed outright: a light appearing with the
    // ghost would change the scene's light count and recompile every lit shader on that click.
    function hologram(body) {
      const lights = [];
      body.traverse(ch => {
        if (ch.isLight) lights.push(ch);
        else if (ch.isMesh) {
          if (ch.material && ch.material.visible === false) ch.visible = false;
          else ch.material = ghostMat;
          ch.castShadow = false;
          ch.receiveShadow = false;
        } else if (ch.isSprite || ch.isPoints || ch.isLine) ch.visible = false;
      });
      for (const l of lights) if (l.parent) l.parent.remove(l);
    }

    function ghostBody(id) {
      if (id === 'barricade') return createBarricadeMesh(THREE);
      if (id.indexOf('turret:') === 0) {
        const role = id.slice(7);
        return TURRET_ROLE_KEYS.indexOf(role) >= 0 ? createTurretRoleRig(THREE, role) : null;
      }
      if (id === 'turret') return cfg.makeBaseTurretMesh ? cfg.makeBaseTurretMesh() : createTurretRoleRig(THREE, 'autocannon');
      if (!cfg.makeBaseBuildingMesh) return null;
      const made = cfg.makeBaseBuildingMesh(id);
      if (!made) return null;
      return typeof made.traverse === 'function' ? made : made.g || null;
    }

    // footprint markers, matching world3d setBuildPreview
    function decorate(g, id) {
      const mesh = (geometry, material, x, y, z) => {
        const m = new THREE.Mesh(geometry, material);
        m.position.set(x, y, z);
        g.add(m);
        return m;
      };
      if (id === 'barricade') {
        mesh(ownGeo('barFill', () => new THREE.BoxGeometry(BARRICADE_DIMENSIONS.length + 0.3, 0.03, BARRICADE_DIMENSIONS.thickness + 0.3)), fillMat, 0, 0.05, 0);
        return;
      }
      const turret = id === 'turret' || id.indexOf('turret:') === 0;
      const footR = turret ? 1.45 : 2.4;
      mesh(ownGeo('ring' + footR, () => new THREE.RingGeometry(footR - 0.2, footR + 0.2, 28)), ringMat, 0, 0.16, 0).rotation.x = -Math.PI / 2;
      mesh(ownGeo('fill' + footR, () => new THREE.CircleGeometry(footR - 0.2, 28)), fillMat, 0, 0.12, 0).rotation.x = -Math.PI / 2;
      if (turret) {
        mesh(ownGeo('range', () => new THREE.RingGeometry(15.6, 16.0, 48)), rangeMat, 0, 0.14, 0).rotation.x = -Math.PI / 2;
      } else {
        const stake = ownGeo('stake', () => new THREE.BoxGeometry(0.18, 0.9, 0.18));
        for (let i = 0; i < 4; i++) {
          const a = (i + 0.5) * Math.PI / 2;
          mesh(stake, ringMat, Math.cos(a) * 2.45, 0.45, Math.sin(a) * 2.45);
        }
      }
    }

    function buildGhost(id) {
      const body = ghostBody(id);
      if (!body) return null;
      hologram(body);
      const g = new THREE.Group();
      g.name = 'buildGhost_' + id;
      g.add(body);
      decorate(g, id);
      g.visible = false;
      attach(g);
      if (cfg.markShared) cfg.markShared(g);
      const turret = id === 'turret' || id.indexOf('turret:') === 0;
      const rec = {
        g,
        // barricades snap like placeBarricade (quarter metre), everything else like world3d (half metre)
        grid: id === 'barricade' ? 4 : 2,
        stakes: !turret,
        handle: { id, g, x: 0, z: 0, valid: true, edge: null },
      };
      records.set(id, rec);
      buildGhostCache[id] = g;
      counts.ghostBuilds++;
      return rec;
    }

    function plateauEdge(home) {
      const slot = home ? 1 : 0;
      let edge = edges[slot];
      if (!edge) {
        if (cfg.makePlateauEdge) edge = cfg.makePlateauEdge(home);
        else {
          const R = cfg.plateauR || 23;   // sim.js BASE_PLATEAU_R
          const band = new THREE.Mesh(new THREE.RingGeometry(R - 0.22, R + 0.22, 96), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
          band.rotation.x = -Math.PI / 2;
          band.position.set(0, 0.09, 0);
          edge = new THREE.Group();
          edge.add(band);
        }
        edge.visible = false;
        edges[slot] = edge;
        counts.edgeBuilds++;
        attach(edge);
        if (cfg.markShared) cfg.markShared(edge);
      }
      return edge;
    }

    function setTint(valid) {
      if (valid === tintValid) return;
      tintValid = valid;
      const c = valid ? tint.valid : tint.invalid;
      ghostMat.color.setHex(c);
      ringMat.color.setHex(c);
      fillMat.color.setHex(c);
    }

    function warmBuildGhosts(buildingIds, options) {
      const t0 = nowMs();
      let built = 0, cached = 0;
      const failed = [];
      for (const id of buildingIds || []) {
        if (records.has(id)) { cached++; continue; }
        try {
          if (buildGhost(id)) built++; else failed.push(id);
        } catch (err) {
          failed.push(id);
        }
      }
      plateauEdge(!(options && options.home === false));
      return { built, cached, failed, ms: nowMs() - t0 };
    }

    // Show (or move) the ghost. A warmed id costs a few property writes. options: { home, angle }.
    // The returned handle is reused between calls.
    function acquireBuildPreview(id, x, z, valid, options) {
      let rec = records.get(id);
      if (rec) counts.ghostHits++;
      else {
        counts.ghostMisses++;
        rec = buildGhost(id);
        if (!rec) return null;
      }
      counts.acquires++;
      if (active && active !== rec) active.g.visible = false;
      active = rec;
      const sx = snapping ? Math.round(x * rec.grid) / rec.grid : x;
      const sz = snapping ? Math.round(z * rec.grid) / rec.grid : z;
      const ok = valid !== false;
      attach(rec.g);
      rec.g.position.set(sx, 0.08, sz);
      rec.g.rotation.y = options && options.angle ? -options.angle : 0;
      rec.g.visible = true;
      setTint(ok);
      const home = !(options && options.home === false);
      const edge = plateauEdge(home);
      attach(edge);
      edge.visible = true;
      const other = edges[home ? 0 : 1];
      if (other) other.visible = false;
      const h = rec.handle;
      h.x = sx; h.z = sz; h.valid = ok; h.edge = edge;
      return h;
    }

    function releaseBuildPreview() {
      if (!active) return false;
      active.g.visible = false;
      active = null;
      if (edges[0]) edges[0].visible = false;
      if (edges[1]) edges[1].visible = false;
      counts.releases++;
      return true;
    }

    // factories: { name: (THREE, name) => texture | { map, normalMap, ... } }. Each runs once.
    function warmPbrTextures(textureFactories) {
      const out = {}, errors = [];
      const upload = t => {
        if (t && t.isTexture && cfg.renderer && typeof cfg.renderer.initTexture === 'function') cfg.renderer.initTexture(t);
      };
      for (const name of Object.keys(textureFactories || {})) {
        if (textures.has(name)) {
          tex.hits++;
          out[name] = textures.get(name);
          continue;
        }
        const t0 = nowMs();
        try {
          const made = textureFactories[name](THREE, name);
          if (!made) throw new Error('factory returned nothing');
          textures.set(name, made);
          out[name] = made;
          tex.misses++;
          if (made.isTexture) upload(made);
          else for (const k in made) upload(made[k]);
        } catch (err) {
          errors.push({ name, message: String((err && err.message) || err) });
        }
        tex.warmMs += nowMs() - t0;
      }
      return { textures: out, hits: tex.hits, misses: tex.misses, warmMs: tex.warmMs, errors };
    }

    // Warm ghosts first: compile() also covers hidden objects that are already in the scene.
    function precompileShaders(options) {
      if (compiled && !(options && options.force)) return { compiled: true, ran: false };
      const { renderer, scene, camera } = cfg;
      if (!renderer || typeof renderer.compile !== 'function' || !scene || !camera) {
        return { compiled: false, ran: false, reason: 'renderer.compile, scene or camera unavailable' };
      }
      // as world3d warmCompile: an object with a material and no geometry would make compile() throw
      const held = [];
      if (scene.traverse) scene.traverse(o => { if (o.material && !o.geometry) { held.push([o, o.material]); o.material = null; } });
      const t0 = nowMs();
      try {
        renderer.compile(scene, camera);
        compiled = true;
      } catch (err) {
        return { compiled: false, ran: true, reason: String((err && err.message) || err) };
      } finally {
        for (const [o, m] of held) o.material = m;
      }
      return { compiled: true, ran: true, ms: nowMs() - t0 };
    }

    // JS-side cost of one show plus hide of a warmed ghost (the first draw's GPU upload is not included).
    function benchmarkClickLatency(buildingIds, iterations) {
      const ids = buildingIds && buildingIds.length ? buildingIds : Array.from(records.keys());
      const runs = Math.max(1, iterations | 0 || 100);
      warmBuildGhosts(ids);
      const usable = ids.filter(id => records.has(id));
      const before = active ? Object.assign({ home: !(edges[0] && edges[0].visible) }, active.handle, { angle: -active.g.rotation.y }) : null;
      releaseBuildPreview();
      let total = 0, max = 0, samples = 0;
      for (let i = 0; i < runs; i++) {
        for (const id of usable) {
          const t0 = nowMs();
          acquireBuildPreview(id, (i % 9) - 4, (i % 7) - 3, i % 2 === 0);
          releaseBuildPreview();
          const ms = nowMs() - t0;
          total += ms;
          if (ms > max) max = ms;
          samples++;
        }
      }
      if (before) acquireBuildPreview(before.id, before.x, before.z, before.valid, before);
      return { avgMs: samples ? total / samples : 0, maxMs: max, samples, iterations: runs, ids: usable };
    }

    function freeEdges() {
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (!e) continue;
        if (e.parent) e.parent.remove(e);
        e.traverse(o => {
          if (o.isInstancedMesh && o.dispose) o.dispose();
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
        edges[i] = null;
      }
    }

    function invalidatePlateauEdge() {
      const wasHome = !!(edges[1] && edges[1].visible), wasShown = !!active;
      freeEdges();
      if (wasShown) {
        const e = plateauEdge(wasHome);
        e.visible = true;
        active.handle.edge = e;
      }
    }

    // Removes everything from the scene and frees what this cache made. Geometry that came from the
    // building factories may be shared by the game, so it is left to the host.
    function dispose() {
      releaseBuildPreview();
      freeEdges();
      for (const rec of records.values()) if (rec.g.parent) rec.g.parent.remove(rec.g);
      for (const r of owned) r.dispose();
      owned.length = 0;
      geos.clear();
      records.clear();
      textures.clear();
      for (const id in buildGhostCache) delete buildGhostCache[id];
      compiled = false;
      tintValid = null;
    }

    return {
      buildGhostCache,
      ghostMaterials: { ghost: ghostMat, ring: ringMat, fill: fillMat },   // the shared hologram materials (world3d pulses the ring)
      warmBuildGhosts,
      acquireBuildPreview,
      releaseBuildPreview,
      getActivePreview: () => (active ? active.handle : null),
      warmPbrTextures,
      getTexture: name => textures.get(name) || null,
      precompileShaders,
      createVfxPool,
      benchmarkClickLatency,
      invalidatePlateauEdge,
      dispose,
      get compiled() { return compiled; },
      stats: () => Object.assign({ ghosts: records.size, compiled, textures: { hits: tex.hits, misses: tex.misses, warmMs: tex.warmMs, cached: textures.size } }, counts),
    };
  }

  return {
    VERSION,
    FACTION_PALETTES,
    FACTION_ALIASES,
    MATERIAL_ROLES,
    TERRAIN_CLARITY_TUNING,
    GHOST_TINT,
    PBR_TEXTURE_KEYS,
    BARRICADE_DIMENSIONS,
    BARRICADE_DAMAGE,
    TURRET_ROLE_KEYS,
    RIBBON_TUNING,
    resolveFaction,
    tuneTerrainColorHex,
    applyFactionAccentMaterial,
    getSharedResources,
    createPreloadCache,
    createVfxPool,
    createBarricadeMesh,
    createTurretRoleRig,
    updateApproachPathRibbon,
    disposeApproachPathRibbon,
  };
});
