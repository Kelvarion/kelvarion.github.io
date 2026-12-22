// Signal and Static: Wave 2 + Wave 3 bespoke 3D alien silhouettes & articulated animations (Ruling 249-C / 250 / 251)
//
// Builds all 33 asymmetric alien archetypes across Mycelia Brood, Solari Synod, The Null, Vex Swarm, and Abyssal Choir
// (26 Wave 2 Brood/Synod/Null archetypes + 7 Wave 3 Vex/Abyssal archetypes), drives faction-specific articulated motion
// (including hinged Abyssal Shell open/close via unit.shellClosed) and crisp death collapses via
// AlienUnits.animateAlien(mesh, unit, dt, t), and renders faction shots, impacts, and falls. Preserves 100% backward
// compatibility with world3d.js (window.AlienUnits + alienKit + mergeUnitTree).
//
// Performance discipline (>= 55 FPS mid-range Android WebView):
//   - Shared faction materials & separate opaque/translucent cached low-poly geometries (zero dispose collisions).
//   - ~9-18 sculpted faceted sub-parts per unit; opaque parts fold into 1 draw call per named pivot in mergeUnitTree.
//   - Zero per-frame allocations in animateAlien() / tick() / fall().
(function () {
'use strict';
if (typeof THREE === 'undefined') return;

// ---------------------------------------------------------------- faction colours & aliases
const FX = {
  mycelia: { shot: 0xa3e635, light: 0xecfccb, core: 0x65a30d, thorn: 0x7c6a35, hit: 0xbef264, mend: 0xbef264, mark: 0x84cc16 },
  archon:  { shot: 0xfbbf24, light: 0xfffbeb, core: 0xfff7d6, thorn: 0xfde68a, hit: 0xfde68a, mend: 0xfde68a, mark: 0xf59e0b },
  null:    { shot: 0x8b5cf6, light: 0xe9e3ff, core: 0x14081f, thorn: 0xc4b5fd, hit: 0xc4b5fd, mend: 0xc4b5fd, mark: 0xa78bfa },
  vex:     { shot: 0xf97316, light: 0xffedd5, core: 0xea580c, thorn: 0xfb923c, hit: 0xfdba74, mend: 0xfb923c, mark: 0xf97316 },
  abyssal: { shot: 0x06b6d4, light: 0xcffafe, core: 0x0891b2, thorn: 0x67e8f9, hit: 0x67e8f9, mend: 0x22d3ee, mark: 0x06b6d4 },
};
const FAC_ALIAS = {
  mycelia: 'mycelia', brood: 'mycelia',
  archon: 'archon', synod: 'archon',
  null: 'null',
  vex: 'vex', swarm: 'vex',
  abyssal: 'abyssal', abyss: 'abyssal', choir: 'abyssal',
};
const PREFIX = { br: 'mycelia', sy: 'archon', nu: 'null', ve: 'vex', vx: 'vex', ab: 'abyssal' };

// Canonical key mapping so both legacy (br_sickle, sy_seal, nu_after) and Wave 2/3 short/full IDs resolve cleanly
const ALIAS = {
  // Mycelia Brood
  spitcap: 'br_spitcap',
  sicklekin: 'br_sickle', br_sicklekin: 'br_sickle',
  burlguard: 'br_burl', br_burlguard: 'br_burl',
  sporeling: 'br_sporeling',
  needlestem: 'br_needle', br_needlestem: 'br_needle',
  knitter: 'br_knitter',
  tanglekin: 'br_tangle', br_tanglekin: 'br_tangle',
  runner: 'br_runner', sporerunner: 'br_runner',
  // Solari Synod
  sealbearer: 'sy_seal', sy_sealbearer: 'sy_seal',
  gnomon: 'sy_gnomon',
  censor: 'sy_censor',
  curator: 'sy_curator',
  intoner: 'sy_intoner',
  exemplar: 'sy_exemplar',
  recitant: 'sy_recitant',
  // The Null
  afterimage: 'nu_after', nu_afterimage: 'nu_after',
  decoy: 'nu_decoy',
  repeater: 'nu_repeater',
  shutter: 'nu_shutter',
  longwave: 'nu_longwave',
  loopback: 'nu_loop', nu_loopback: 'nu_loop',
  squelch: 'nu_squelch',
  sideband: 'nu_sideband',
  // Vex Swarm (Wave 3)
  burrower: 'vex_burrower', vx_burrower: 'vex_burrower',
  spitter: 'vex_spitter', vx_spitter: 'vex_spitter',
  ram: 'vex_ram', vx_ram: 'vex_ram',
  queen: 'vex_queen', vx_queen: 'vex_queen',
  // Abyssal Choir (Wave 3)
  manta: 'abyss_manta', ab_manta: 'abyss_manta', abyssal_manta: 'abyss_manta',
  siren: 'abyss_siren', ab_siren: 'abyss_siren', abyssal_siren: 'abyss_siren',
  shell: 'abyss_shell', ab_shell: 'abyss_shell', abyssal_shell: 'abyss_shell',
};

const META = {
  // Brood
  br_spitcap:    { fac: 'mycelia', role: 'conscript', fx: 'spit',    swing: null,     name: 'Spitcap' },
  br_sickle:     { fac: 'mycelia', role: 'collector', fx: 'melee',   swing: 'sickle', name: 'Sicklekin' },
  br_burl:       { fac: 'mycelia', role: 'warden',    fx: 'thorn',   swing: null,     name: 'Burlguard' },
  br_sporeling:  { fac: 'mycelia', role: 'sporeling', fx: 'melee',   swing: 'sickle', name: 'Sporeling' },
  br_needle:     { fac: 'mycelia', role: 'assessor',  fx: 'needle',  swing: null,     name: 'Needlestem' },
  br_knitter:    { fac: 'mycelia', role: 'adjuster',  fx: 'spit',    swing: null,     name: 'Knitter' },
  br_tangle:     { fac: 'mycelia', role: 'bailiff',   fx: 'spit',    swing: null,     name: 'Tanglekin' },
  br_runner:     { fac: 'mycelia', role: 'team',      fx: 'spit',    swing: null,     name: 'Spore runner' },
  br_runner_h:   { fac: 'mycelia', role: 'teamHeavy', fx: 'spit',    swing: null,     name: 'Spore runner' },
  // Synod
  sy_seal:       { fac: 'archon',  role: 'warden',    fx: 'lance',   swing: null,     name: 'Sealbearer' },
  sy_gnomon:     { fac: 'archon',  role: 'assessor',  fx: 'sunbeam', swing: null,     name: 'Gnomon' },
  sy_censor:     { fac: 'archon',  role: 'collector', fx: 'melee',   swing: 'glaive', name: 'Censor' },
  sy_curator:    { fac: 'archon',  role: 'adjuster',  fx: 'lance',   swing: null,     name: 'Curator' },
  sy_intoner:    { fac: 'archon',  role: 'bailiff',   fx: 'lance',   swing: null,     name: 'Intoner' },
  sy_exemplar:   { fac: 'archon',  role: 'team',      fx: 'lance',   swing: null,     name: 'Exemplar' },
  sy_exemplar_h: { fac: 'archon',  role: 'teamHeavy', fx: 'lance',   swing: null,     name: 'Exemplar' },
  sy_recitant:   { fac: 'archon',  role: 'conscript', fx: 'lance',   swing: null,     name: 'Recitant' },
  // Null
  nu_after:      { fac: 'null',    role: 'collector', fx: 'melee',   swing: 'stab',   name: 'Afterimage' },
  nu_decoy:      { fac: 'null',    role: 'decoy',     fx: 'melee',   swing: 'stab',   name: 'Decoy' },
  nu_repeater:   { fac: 'null',    role: 'conscript', fx: 'void',    swing: null,     name: 'Repeater' },
  nu_shutter:    { fac: 'null',    role: 'warden',    fx: 'void',    swing: null,     name: 'Shutter' },
  nu_longwave:   { fac: 'null',    role: 'assessor',  fx: 'wave',    swing: null,     name: 'Longwave' },
  nu_loop:       { fac: 'null',    role: 'adjuster',  fx: 'void',    swing: null,     name: 'Loopback' },
  nu_squelch:    { fac: 'null',    role: 'bailiff',   fx: 'void',    swing: null,     name: 'Squelch' },
  nu_sideband:   { fac: 'null',    role: 'team',      fx: 'void',    swing: null,     name: 'Sideband' },
  nu_sideband_h: { fac: 'null',    role: 'teamHeavy', fx: 'void',    swing: null,     name: 'Sideband' },
  // Vex Swarm
  vex_burrower:  { fac: 'vex',     role: 'collector', fx: 'melee',   swing: 'sickle', name: 'Vex Burrower' },
  vex_spitter:   { fac: 'vex',     role: 'conscript', fx: 'magma',   swing: null,     name: 'Vex Spitter' },
  vex_ram:       { fac: 'vex',     role: 'warden',    fx: 'melee',   swing: 'stab',   name: 'Vex Ram' },
  vex_queen:     { fac: 'vex',     role: 'boss',      fx: 'magma',   swing: null,     name: 'Vex Queen' },
  // Abyssal Choir
  abyss_manta:   { fac: 'abyssal', role: 'conscript', fx: 'pulse',   swing: null,     name: 'Abyss Manta' },
  abyss_siren:   { fac: 'abyssal', role: 'bailiff',   fx: 'sonic',   swing: null,     name: 'Abyss Siren' },
  abyss_shell:   { fac: 'abyssal', role: 'warden',    fx: 'pulse',   swing: null,     name: 'Abyss Shell' },
};

function normType(type) {
  const s = String(type || '').toLowerCase();
  return ALIAS[s] || s;
}
function normFac(fac) {
  return FAC_ALIAS[String(fac || '').toLowerCase()] || null;
}
function facOf(type) {
  const k = normType(type);
  return (META[k] && META[k].fac) || PREFIX[k.slice(0, 2)] || null;
}

// ---------------------------------------------------------------- shared materials & cached geometries
function std(hex, r, m, e, ei, flat, ds) {
  // Linear colour matches mergeUnitTree's UNIT_FRAG_MAP (snsS2L) so opaque merged meshes render rich, never washed out.
  const c = new THREE.Color(hex);
  if (c.convertSRGBToLinear) c.convertSRGBToLinear();
  return new THREE.MeshStandardMaterial({
    color: c, roughness: r, metalness: m, emissive: e || 0,
    emissiveIntensity: ei || 0, flatShading: !!flat,
    side: ds ? THREE.DoubleSide : THREE.FrontSide,
  });
}
function lit(hex) { return new THREE.MeshBasicMaterial({ color: hex }); }
function glass(hex, r, m, e, ei, op, flat, ds) {
  // Translucent parts intentionally bypass mergeUnitTree and stay shared across clones (zero draw-call bloat).
  return new THREE.MeshStandardMaterial({
    color: hex, roughness: r, metalness: m, emissive: e || 0, emissiveIntensity: ei || 0,
    transparent: true, opacity: op, flatShading: !!flat,
    side: ds ? THREE.DoubleSide : THREE.FrontSide, depthWrite: false,
  });
}
function armorOrStd(K, hex, stripe, r, m, e, ei) {
  return (K && typeof K.matArmor === 'function') ? K.matArmor(hex, stripe) : std(hex, r || 0.5, m || 0.2, e || 0, ei || 0.25);
}

const MAT_CACHE = { mycelia: null, archon: null, null: null, vex: null, abyssal: null, _hasArmor: false };
function mats(fac, K) {
  const f = normFac(fac) || 'null';
  const hasArmor = !!(K && typeof K.matArmor === 'function');
  if (MAT_CACHE._hasArmor !== hasArmor) {
    MAT_CACHE.mycelia = MAT_CACHE.archon = MAT_CACHE.null = MAT_CACHE.vex = MAT_CACHE.abyssal = null;
    MAT_CACHE._hasArmor = hasArmor;
  }
  if (MAT_CACHE[f]) return MAT_CACHE[f];
  let out;
  if (f === 'mycelia') {
    out = {
      flesh:   std(0xd9d3b0, 0.78, 0.04, 0x2e2a12, 0.24),
      moss:    std(0x3a491d, 0.82, 0.05, 0x121905, 0.28),
      emerald: std(0x1b5e36, 0.44, 0.16, 0x0a2d18, 0.42, true),
      deep:    std(0x232915, 0.86, 0.04, 0x0b0e05, 0.28),
      cap:     std(0x5b3a22, 0.58, 0.06, 0x1f1208, 0.34, true),
      gill:    std(0xefe6c8, 0.70, 0.02, 0x3d3512, 0.24),
      bark:    std(0x4a3b24, 0.90, 0.02, 0x140f06, 0.22, true),
      chitin:  armorOrStd(K, 0x3a3524, 0x84cc16, 0.46, 0.15, 0x10220a, 0.28),
      glow:    lit(0xbef264),
      spot:    lit(0xd9f99d),
      spore:   lit(0xc4ff4d),
      acid:    std(0xa3e635, 0.34, 0.12, 0xa3e635, 1.35, true),
      blister: glass(0x84cc16, 0.16, 0.08, 0x76e026, 0.92, 0.72, false, false),
    };
  } else if (f === 'archon') {
    out = {
      ivory:   armorOrStd(K, 0xe8e2d2, 0xd8a23a, 0.34, 0.18, 0x453516, 0.28),
      bone:    std(0xf4efe2, 0.32, 0.16, 0x4a3a1a, 0.28, true),
      shade:   std(0x3f2a18, 0.58, 0.32, 0x120a04, 0.30),
      robe:    std(0xa3471f, 0.72, 0.04, 0x2a0f04, 0.30, false, true),
      sleeve:  std(0xa3471f, 0.72, 0.04, 0x2a0f04, 0.30),
      gold:    std(0xf2b53a, 0.26, 0.76, 0x6b4206, 0.52, true),
      amber:   std(0xb45309, 0.40, 0.52, 0x3d1d02, 0.45, true),
      pale:    lit(0xfde68a),
      light:   lit(0xfff7d6),
      crystal: std(0xeaa23c, 0.14, 0.30, 0xb45309, 0.48, true),
      prism:   glass(0xffe08a, 0.12, 0.24, 0xf59e0b, 0.78, 0.64, true, true),
    };
  } else if (f === 'vex') {
    out = {
      charcoal: std(0x1f1918, 0.70, 0.24, 0x1a0903, 0.28, true),
      basalt:   std(0x2d2420, 0.78, 0.18, 0x240c04, 0.26, true),
      chitin:   armorOrStd(K, 0x3d2418, 0xf97316, 0.44, 0.26, 0x2e0f04, 0.34),
      carapace: std(0x7c2d12, 0.48, 0.24, 0x431407, 0.44, true),
      orange:   std(0xea580c, 0.36, 0.22, 0x9a3412, 0.68, true),
      mandible: std(0xf97316, 0.28, 0.20, 0xf97316, 1.15, true),
      magma:    lit(0xf97316),
      ember:    lit(0xfdba74),
      hot:      lit(0xffedd5),
      sacGlass: glass(0xf97316, 0.14, 0.10, 0xea580c, 1.05, 0.74, false, false),
      wing:     glass(0xfb923c, 0.18, 0.14, 0xf97316, 0.88, 0.56, true, true),
    };
  } else if (f === 'abyssal') {
    out = {
      indigo:   std(0x1c2833, 0.38, 0.32, 0x0b1a26, 0.3, true),
      abyss:    std(0x111b24, 0.44, 0.38, 0x06121d, 0.3, true),
      pelagic:  armorOrStd(K, 0x26394a, 0x06b6d4, 0.32, 0.34, 0x08203a, 0.34),
      pearl:    std(0xc8e4ec, 0.24, 0.42, 0x164e63, 0.32, true),
      nacre:    std(0x7aaec4, 0.28, 0.46, 0x0e3a52, 0.36, true),
      teal:     std(0x0e7490, 0.30, 0.28, 0x0891b2, 0.62, true),
      cyan:     lit(0x06b6d4),
      glow:     lit(0x67e8f9),
      core:     lit(0xcffafe),
      bell:     glass(0x22d3ee, 0.12, 0.18, 0x06b6d4, 0.92, 0.58, false, true),
      fin:      glass(0x0891b2, 0.16, 0.24, 0x06b6d4, 0.84, 0.64, true, true),
    };
  } else {
    out = {
      black:     std(0x110a1f, 0.20, 0.68, 0x1c0b38, 0.44, true),
      obsidian:  std(0x0b0616, 0.16, 0.78, 0x1a0836, 0.38, true),
      body:      armorOrStd(K, 0x1f1236, 0x6d28d9, 0.30, 0.58, 0x1f0c42, 0.45),
      slate:     std(0x2c1d4c, 0.36, 0.52, 0x2e1065, 0.48, true),
      slateDS:   std(0x2c1d4c, 0.36, 0.52, 0x2e1065, 0.48, false, true),
      trim:      lit(0xa78bfa),
      glow:      lit(0xe9e3ff),
      uv:        lit(0x8b5cf6),
      crimson:   lit(0xff2a55),
      darkGlass: glass(0x190b34, 0.08, 0.78, 0x7c3aed, 0.58, 0.76, true, true),
      phase:     glass(0x2e145e, 0.16, 0.48, 0x8b5cf6, 0.95, 0.58, true, true),
      phaseCore: glass(0x120824, 0.22, 0.60, 0x6d28d9, 0.65, 0.52, true, false),
      phaseEdge: glass(0xd8b4fe, 0.10, 0.20, 0xa855f7, 1.35, 0.78, true, true),
    };
  }
  MAT_CACHE[f] = out;
  return out;
}

// Separate opaque/translucent geometry caches prevent mergeUnitTree's opaque dispose from ever touching live translucent meshes.
const GEO_O = Object.create(null), GEO_T = Object.create(null);
function cachedGeo(trans, key, make) {
  const pool = trans ? GEO_T : GEO_O;
  return pool[key] || (pool[key] = make());
}

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const sph  = (r, w, h) => ({ k: `s:${r}:${w || 9}:${h || 7}`, f: () => new THREE.SphereGeometry(r, w || 9, h || 7) });
const hemi = (r, w, h) => ({ k: `h:${r}:${w || 10}:${h || 5}`, f: () => new THREE.SphereGeometry(r, w || 10, h || 5, 0, TAU, 0, HALF) });
const cyl  = (rt, rb, h, s, t0, tl, open) => ({
  k: `c:${rt}:${rb}:${h}:${s || 7}:${t0 || 0}:${tl || TAU}:${open ? 1 : 0}`,
  f: () => new THREE.CylinderGeometry(rt, rb, h, s || 7, 1, !!open, t0 || 0, tl || TAU),
});
const cone = (r, h, s) => ({ k: `n:${r}:${h}:${s || 6}`, f: () => new THREE.ConeGeometry(r, h, s || 6) });
const box  = (w, h, d) => ({ k: `b:${w}:${h}:${d}`, f: () => new THREE.BoxGeometry(w, h, d) });
const cap  = (r, len, s) => ({ k: `p:${r}:${len}:${s || 7}`, f: () => new THREE.CapsuleGeometry(r, len, 2, s || 7) });
const tor  = (R, r, arc, rs, ts) => ({ k: `t:${R}:${r}:${arc || TAU}:${rs || 4}:${ts || 14}`, f: () => new THREE.TorusGeometry(R, r, rs || 4, ts || 14, arc || TAU) });
const ico  = r => ({ k: `i:${r}`, f: () => new THREE.IcosahedronGeometry(r, 0) });
const oct  = r => ({ k: `o:${r}`, f: () => new THREE.OctahedronGeometry(r) });
const dod  = r => ({ k: `d:${r}`, f: () => new THREE.DodecahedronGeometry(r) });
const lathe = (pts, s) => ({
  k: `l:${s || 10}:${pts.map(p => `${p[0]},${p[1]}`).join(';')}`,
  f: () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s || 10),
});

function resolveGeo(desc, mat) {
  if (!desc) return null;
  if (desc.isBufferGeometry || desc.attributes) return desc;
  return cachedGeo(!!(mat && mat.transparent), desc.k, desc.f);
}

// Part builder: geometry descriptor, material, position, rotation, scale (sy/sz default to sx)
function P(par, geoDesc, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
  const m = new THREE.Mesh(resolveGeo(geoDesc, mat), mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
  if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
  m.castShadow = !(mat && mat.transparent);
  par.add(m);
  return m;
}
function piv(name, par, x, y, z) {
  const g = new THREE.Group(); g.name = name; g.position.set(x || 0, y || 0, z || 0); par.add(g); return g;
}
function mz(par, x, y, z) {
  const o = new THREE.Object3D(); o.name = 'muzzle'; o.position.set(x, y, z); par.add(o); return o;
}

const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function seg(par, a, b, r, mat, bar) {
  _sa.set(a[0], a[1], a[2]); _sb.set(b[0], b[1], b[2]);
  const len = Math.max(0.02, _sa.distanceTo(_sb));
  const rq = Math.round(r * 1000) / 1000, lq = Math.round(len * 200) / 200;
  const geo = resolveGeo(bar ? box(rq * 2, lq + rq, rq * 2) : cap(rq, lq, 6), mat);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(_sa).add(_sb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_UP, _sb.sub(_sa).normalize());
  m.castShadow = !(mat && mat.transparent);
  par.add(m);
  return m;
}
function legs(g, x, hip, fn) {
  for (const [sx, nm] of [[-x, 'leftLeg'], [x, 'rightLeg']]) fn(piv(nm, g, sx, hip, 0), sx < 0 ? -1 : 1);
}

// ================================================================ 1. MYCELIA BROOD
const B = {};

// 1.1 Spitcap: bulbous translucent glowing acid-blister hood on hunched fungal legs with nozzle frond
B.br_spitcap = M => {
  const g = new THREE.Group();
  legs(g, 0.17, 0.52, leg => {
    seg(leg, [0, 0, 0], [0, -0.25, 0.10], 0.072, M.moss);
    seg(leg, [0, -0.25, 0.10], [0, -0.47, -0.02], 0.058, M.deep);
    P(leg, sph(0.11, 8, 5), M.bark, 0, -0.49, 0.06, 0, 0, 0, 1.0, 0.42, 1.35);
  });
  // Hunched ribbed fungal torso + chitin shoulder saddle
  P(g, sph(0.28, 10, 8), M.flesh, 0, 0.78, 0.02, 0.25, 0, 0, 1.05, 1.18, 0.95);
  P(g, sph(0.21, 9, 7), M.gill, 0, 0.74, 0.16, 0.2, 0, 0, 0.95, 1.05, 0.52);
  P(g, hemi(0.32, 9, 5), M.emerald, 0, 0.92, -0.05, -0.35, 0, 0, 1.06, 0.72, 1.05);
  // Asymmetric dorsal spore vents
  P(g, cone(0.065, 0.22, 6), M.bark, -0.21, 1.05, -0.16, -0.45, 0, 0.36);
  P(g, cone(0.05, 0.16, 6), M.bark, 0.20, 0.98, -0.18, -0.52, 0, -0.32);
  P(g, sph(0.032, 6, 5), M.spore, -0.25, 1.14, -0.22);
  // Forward curled nozzle frond (spit-siphon)
  seg(g, [0, 0.92, 0.20], [0, 0.96, 0.36], 0.062, M.emerald);
  P(g, cyl(0.042, 0.068, 0.20, 7), M.deep, 0, 0.96, 0.44, HALF + 0.12);
  P(g, sph(0.048, 7, 5), M.spore, 0, 0.95, 0.53);
  for (const sx of [-1, 1]) seg(g, [sx * 0.23, 0.88, 0.05], [sx * 0.33, 0.62, 0.18], 0.046, M.flesh);
  mz(g, 0, 0.95, 0.56);
  // Head crowned with bulbous translucent glowing acid-blister hood (animatable sac pivot)
  const head = piv('unitHead', g, 0, 1.18, 0.06);
  P(head, cyl(0.44, 0.16, 0.12, 10), M.gill, 0, -0.05, 0);
  P(head, tor(0.45, 0.04, null, 5, 14), M.cap, 0, 0.0, 0, HALF);
  for (const sx of [-0.09, 0.09]) P(head, sph(0.042, 6, 5), M.glow, sx, -0.11, 0.17);
  const sac = piv('sac', head, 0, 0.04, -0.02);
  P(sac, hemi(0.35, 10, 5), M.acid, 0, 0, 0, 0, 0, 0, 0.96, 0.72, 1.04);      // hot inner acid core
  P(sac, hemi(0.48, 12, 6), M.blister, 0, -0.01, 0, 0, 0, 0, 1.04, 0.78, 1.08); // bulbous translucent acid-blister hood
  P(sac, hemi(0.24, 8, 4), M.cap, -0.18, 0.14, -0.10, -0.18, 0.4, 0.42, 1.0, 0.42, 1.1); // asymmetric cap saddle
  for (let i = 0; i < 4; i++) {
    const a = i * 1.55 + 0.35;
    P(sac, sph(0.052, 6, 4), M.spot, Math.cos(a) * 0.26, 0.22, Math.sin(a) * 0.26, 0, 0, 0, 1, 0.65, 1);
  }
  return g;
};

// 1.2 Sicklekin: sleek low-slung predatory carapace with twin curved emerald scythe forelimbs
B.br_sickle = M => {
  const g = new THREE.Group();
  legs(g, 0.16, 0.62, leg => {
    seg(leg, [0, 0, 0], [0, -0.28, 0.14], 0.068, M.emerald);
    seg(leg, [0, -0.28, 0.14], [0, -0.54, -0.06], 0.052, M.deep);
    seg(leg, [0, -0.54, -0.06], [0, -0.59, 0.16], 0.042, M.moss);
    P(leg, cone(0.036, 0.14, 5), M.bark, 0, -0.59, 0.26, HALF);
  });
  // Sleek forward-canted predatory carapace + segmented emerald spine plates
  P(g, cap(0.18, 0.34, 8), M.emerald, 0, 0.88, 0.06, 0.92, 0, 0, 1.04, 1.0, 0.84);
  P(g, sph(0.15, 8, 6), M.flesh, 0, 0.72, 0.02, 0, 0, 0, 1.02, 0.74, 1.12);
  [[0.15, 1.05, -0.05], [0.12, 0.95, -0.22], [0.09, 0.84, -0.34]].forEach(([r, y, z]) => {
    P(g, cone(r, 0.20, 5), M.chitin, 0, y, z, -1.05, 0, 0, 0.9, 1.0, 0.55);
    P(g, sph(0.026, 5, 4), M.spore, 0, y + 0.02, z - 0.07);
  });
  const head = piv('unitHead', g, 0, 1.08, 0.44);
  P(head, cone(0.13, 0.30, 6), M.emerald, 0, 0.02, 0.04, HALF + 0.15, 0, 0, 1.05, 1.0, 0.72);
  for (const sx of [-0.06, 0.06]) {
    P(head, sph(0.032, 6, 5), M.spore, sx, 0.01, 0.16);
    P(head, cone(0.022, 0.12, 5), M.bark, sx * 0.85, -0.06, 0.18, 2.25);
  }
  // Twin curved emerald scythe forelimbs (aligned with world3d SW_BLADE_TIP ~ (0,-0.124,0.85))
  for (const [sx, nm] of [[-0.25, 'weaponArm'], [0.25, 'leftArm']]) {
    const arm = piv(nm, g, sx, 0.98, 0.16);
    seg(arm, [0, 0, 0], [sx * 0.12, -0.20, 0.12], 0.054, M.emerald);
    seg(arm, [sx * 0.12, -0.20, 0.12], [0, -0.28, 0.36], 0.046, M.deep);
    P(arm, cone(0.065, 0.20, 5), M.chitin, 0, -0.26, 0.34, -1.1, 0, 0, 0.7, 1.0, 1.1);
    P(arm, tor(0.28, 0.044, 2.65, 4, 12), M.emerald, 0, -0.22, 0.60, 0, -HALF, 0.48, 1.0, 1.0, 0.38);
    P(arm, tor(0.30, 0.022, 2.55, 4, 12), M.spore, 0, -0.22, 0.61, 0, -HALF, 0.48, 1.0, 1.0, 0.30);
  }
  return g;
};

// 1.3 Burlguard: hulking armored root-bark & chitin brute with glowing gestation spore-pods across its shoulders
B.br_burl = M => {
  const g = new THREE.Group();
  legs(g, 0.24, 0.56, leg => {
    P(leg, cyl(0.14, 0.18, 0.44, 7), M.bark, 0, -0.24, 0);
    P(leg, sph(0.19, 8, 5), M.deep, 0, -0.49, 0.05, 0, 0, 0, 1.05, 0.40, 1.25);
    for (const a of [-0.65, 0, 0.65]) P(leg, cone(0.042, 0.18, 5), M.bark, Math.sin(a) * 0.16, -0.52, 0.18, HALF - 0.25, a);
  });
  // Hulking knotted root-bark & emerald-chitin chassis
  P(g, dod(0.46), M.bark, 0, 1.02, 0, 0.18, 0.35, 0, 1.15, 0.98, 0.94);
  P(g, hemi(0.44, 9, 5), M.emerald, 0, 1.10, -0.02, -0.25, 0, 0, 1.12, 0.75, 0.96);
  P(g, dod(0.22), M.chitin, -0.38, 1.24, 0.04, 0.3, 0.5, 0.4);
  P(g, dod(0.24), M.bark, 0.36, 1.18, -0.06, -0.2, -0.4, -0.3);
  // Glowing gestation spore-pods across its shoulders (telegraphs Burlguard splitting into Sporelings!)
  const sac = piv('sac', g, 0, 1.38, -0.10);
  for (const [x, y, z, r] of [[-0.30, 0.06, -0.02, 0.18], [0.28, 0.09, -0.04, 0.20], [0.0, 0.17, -0.14, 0.19]]) {
    P(sac, sph(r * 0.62, 7, 5), M.spore, x, y, z);
    P(sac, sph(r, 8, 6), M.blister, x, y, z, 0, 0, 0, 1.0, 1.12, 1.0);
  }
  const head = piv('unitHead', g, 0, 1.38, 0.24);
  P(head, dod(0.15), M.bark, 0, 0, 0, 0.2, 0, 0, 1.15, 0.80, 0.95);
  for (const sx of [-0.07, 0.07]) P(head, sph(0.036, 6, 5), M.spore, sx, -0.01, 0.14);
  // Left arm bracket-fungus bark shield
  seg(g, [0.44, 1.12, 0.06], [0.48, 0.84, 0.28], 0.11, M.moss);
  P(g, cyl(0.50, 0.46, 0.10, 10, -HALF, Math.PI), M.cap, 0.48, 0.62, 0.36, -HALF);
  P(g, tor(0.36, 0.028, Math.PI, 4, 12), M.gill, 0.48, 0.62, 0.42);
  // Right arm thorn-club spitter
  seg(g, [-0.44, 1.12, 0.06], [-0.46, 0.96, 0.42], 0.10, M.emerald);
  for (const [dx, dy] of [[0, 0.07], [-0.06, -0.04], [0.06, -0.04]]) {
    P(g, cone(0.042, 0.24, 5), M.bark, -0.46 + dx, 0.96 + dy, 0.58, HALF);
    P(g, cone(0.022, 0.08, 4), M.acid, -0.46 + dx, 0.96 + dy, 0.70, HALF);
  }
  mz(g, -0.46, 0.96, 0.72);
  return g;
};

// 1.4 Sporeling: tiny twitchy 3-legged glowing spore-crawler (spawned by Burlguard)
B.br_sporeling = M => {
  const g = new THREE.Group();
  // 3-legged tripod split across leftLeg (front-left + rear) & rightLeg (front-right) for rapid skitter
  const lLeg = piv('leftLeg', g, 0, 0.34, 0);
  const rLeg = piv('rightLeg', g, 0, 0.34, 0);
  const legSpecs = [
    [lLeg, -0.24, 0.20, -0.38, 0.32],
    [rLeg,  0.24, 0.20,  0.38, 0.32],
    [lLeg,  0.00, -0.28, 0.00, -0.44],
  ];
  for (const [pv, kx, kz, fx, fz] of legSpecs) {
    seg(pv, [kx * 0.45, 0, kz * 0.45], [kx, 0.08, kz], 0.036, M.emerald);
    seg(pv, [kx, 0.08, kz], [fx, -0.32, fz], 0.028, M.deep);
  }
  // Low twitchy chitin body + glowing translucent spore-bulb sac
  P(g, sph(0.19, 8, 6), M.emerald, 0, 0.36, 0.04, 0, 0, 0, 1.05, 0.76, 1.15);
  const sac = piv('sac', g, 0, 0.46, -0.08);
  P(sac, sph(0.14, 7, 5), M.spore, 0, 0.04, 0);
  P(sac, sph(0.21, 9, 6), M.blister, 0, 0.04, 0, 0, 0, 0, 1.0, 0.92, 1.14);
  P(sac, hemi(0.14, 7, 4), M.cap, 0, 0.16, 0.02, -0.25, 0, 0, 1.0, 0.45, 1.0);
  const head = piv('unitHead', g, 0, 0.38, 0.24);
  P(head, cone(0.09, 0.18, 5), M.flesh, 0, 0, 0.04, HALF);
  for (const [ex, ey] of [[-0.045, 0.03], [0.045, 0.03], [0, 0.06]]) P(head, sph(0.024, 5, 4), M.spore, ex, ey, 0.08);
  mz(g, 0, 0.36, 0.38);
  return g;
};

// 1.5 Needlestem: tall spindly stalk-sniper crowned with a quill fan of barbed thorns
B.br_needle = M => {
  const g = new THREE.Group();
  legs(g, 0.12, 0.96, leg => {
    seg(leg, [0, 0, 0], [0, -0.44, 0.08], 0.046, M.moss);
    seg(leg, [0, -0.44, 0.08], [0, -0.92, -0.02], 0.036, M.deep);
    P(leg, sph(0.058, 7, 5), M.cap, 0, -0.44, 0.08);
    for (const a of [-1.0, 0, 1.0]) P(leg, cone(0.024, 0.13, 4), M.bark, Math.sin(a) * 0.05, -0.94, Math.cos(a) * 0.05, Math.PI - Math.cos(a) * 0.45, a);
  });
  P(g, sph(0.14, 8, 6), M.emerald, 0, 0.96, 0, 0, 0, 0, 1.15, 0.78, 0.96);
  P(g, cyl(0.095, 0.14, 0.74, 7), M.flesh, 0, 1.32, 0);
  P(g, tor(0.12, 0.026, null, 4, 12), M.spore, 0, 1.62, 0, HALF);
  // Head crowned with unmistakable 7-barb asymmetric quill fan
  const head = piv('unitHead', g, 0, 1.82, 0.02);
  P(head, cone(0.20, 0.34, 8), M.cap, 0, 0.06, 0);
  P(head, sph(0.052, 6, 5), M.spore, 0, -0.14, 0.10);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.34, len = 0.36 + (3 - Math.abs(i - 3)) * 0.08;
    P(head, cone(0.026, len, 4), i % 2 ? M.emerald : M.bark, Math.sin(a) * 0.16, 0.18 + Math.cos(a) * 0.10, -0.10, -0.45, 0, -a * 1.15);
    if (i % 2 === 1) P(head, sph(0.022, 5, 4), M.acid, Math.sin(a) * 0.28, 0.34 + Math.cos(a) * 0.14, -0.22);
  }
  // Long hollow thorn-sniper reed on recoil rail pivot
  const rail = piv('rail', g, -0.14, 1.34, 0.42);
  P(rail, cyl(0.032, 0.048, 1.36, 6), M.bark, 0, 0, 0, HALF);
  for (const z of [-0.30, 0.06, 0.42]) P(rail, tor(0.052, 0.015, null, 4, 10), M.emerald, 0, 0, z);
  P(rail, cone(0.032, 0.22, 5), M.acid, 0, 0, 0.74, HALF);
  mz(rail, 0, 0, 0.86);
  seg(g, [-0.13, 1.54, 0], [-0.14, 1.34, 0.22], 0.034, M.flesh);
  seg(g, [0.13, 1.54, 0], [-0.09, 1.35, 0.62], 0.034, M.flesh);
  return g;
};

// 1.6 Knitter: hovering tendril-matriarch with pulsing green healing filaments & budding sac
B.br_knitter = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.32, 0);
  // Sculpted asymmetric fungal-bell mantle + crown antler fronds
  P(hv, hemi(0.40, 10, 5), M.emerald, 0, 0.04, 0, 0, 0, 0, 1.05, 0.78, 1.0);
  P(hv, tor(0.39, 0.038, null, 5, 14), M.cap, 0, 0.04, 0, HALF);
  for (const sx of [-1, 1]) {
    P(hv, cone(0.042, 0.34, 5), M.bark, sx * 0.20, 0.34, -0.05, -0.25, 0, -sx * 0.48);
    P(hv, sph(0.035, 6, 4), M.spore, sx * 0.28, 0.48, -0.10);
  }
  // Pulsing translucent budding sac slung beneath mantle
  const sac = piv('sac', hv, 0, -0.08, 0.04);
  P(sac, sph(0.22, 8, 6), M.acid, 0, 0, 0, 0, 0, 0, 0.95, 1.05, 0.95);
  P(sac, sph(0.31, 10, 7), M.blister, 0, -0.02, 0, 0, 0, 0, 1.0, 0.92, 1.05);
  // 6 trailing bioluminescent healing tendrils + frontal knitting arcs
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.3, x0 = Math.cos(a) * 0.22, z0 = Math.sin(a) * 0.22;
    seg(hv, [x0, -0.14, z0], [x0 * 1.48, -0.74 - (i % 2) * 0.12, z0 * 1.48], 0.022, M.moss);
    P(hv, sph(0.044, 6, 5), M.spore, x0 * 1.48, -0.78 - (i % 2) * 0.12, z0 * 1.48);
  }
  P(hv, tor(0.18, 0.016, Math.PI, 4, 12), M.glow, 0, -0.04, 0.34, 0, 0, Math.PI);
  P(hv, sph(0.06, 6, 5), M.spore, 0, -0.08, 0.38);
  mz(hv, 0, -0.08, 0.42);
  return g;
};

// 1.7 Tanglekin: squat multi-root mortar-pod creature with open top calyx for launching root-spores
B.br_tangle = M => {
  const g = new THREE.Group();
  // Squat dual-branching multi-root legs (4 grounded root-struts!)
  legs(g, 0.22, 0.46, (leg, sx) => {
    seg(leg, [0, 0, 0], [sx * 0.14, -0.22, 0.16], 0.065, M.bark);
    seg(leg, [sx * 0.14, -0.22, 0.16], [sx * 0.24, -0.44, 0.22], 0.048, M.deep);
    seg(leg, [0, 0, -0.04], [sx * 0.16, -0.24, -0.18], 0.060, M.bark);
    seg(leg, [sx * 0.16, -0.24, -0.18], [sx * 0.24, -0.44, -0.26], 0.044, M.deep);
  });
  // Squat ribbed mortar-belly wrapped in root-bark bands
  P(g, lathe([[0, 0.32], [0.30, 0.38], [0.42, 0.62], [0.38, 0.88], [0.28, 1.02], [0.20, 1.06]], 10), M.moss);
  P(g, tor(0.41, 0.042, null, 5, 14), M.bark, 0, 0.64, 0, HALF + 0.12);
  P(g, tor(0.36, 0.036, null, 5, 14), M.bark, 0, 0.86, 0, HALF - 0.10);
  // Open top 5-petal mortar calyx + glowing launch spore-pod on sac pivot
  const sac = piv('sac', g, 0, 1.02, -0.02);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU;
    P(sac, cone(0.11, 0.34, 4), i % 2 ? M.emerald : M.cap, Math.cos(a) * 0.24, 0.12, Math.sin(a) * 0.24, Math.sin(a) * 0.62, -a, -Math.cos(a) * 0.62, 1.15, 1.0, 0.45);
  }
  P(sac, sph(0.17, 8, 6), M.acid, 0, 0.10, 0);
  P(sac, sph(0.22, 9, 6), M.blister, 0, 0.12, 0);
  mz(sac, 0, 0.34, 0.04);
  // Low forward sensor-head peering under the calyx rim
  const head = piv('unitHead', g, 0, 0.72, 0.40);
  P(head, sph(0.13, 8, 6), M.flesh, 0, 0, 0, 0, 0, 0, 1.1, 0.78, 0.95);
  P(head, hemi(0.16, 8, 4), M.cap, 0, 0.04, -0.02, 0.2, 0, 0, 1.05, 0.50, 1.0);
  for (const sx of [-0.055, 0.055]) P(head, sph(0.03, 5, 4), M.spore, sx, 0, 0.12);
  return g;
};

// Legacy Spore runner (kept for backward compatibility with existing sim.js lockdown/purge teams)
function runner(M, heavy) {
  const g = new THREE.Group(), s = heavy ? 1.22 : 1;
  P(g, sph(0.32 * s, 10, 7), M.flesh, 0, 0.62 * s, 0, 0, 0, 0, 1, 0.62, 1.45);
  P(g, hemi(0.36 * s, 10, 5), heavy ? M.chitin : M.emerald, 0, 0.64 * s, -0.02, 0, 0, 0, 1.02, heavy ? 0.8 : 0.62, 1.42);
  if (heavy) {
    P(g, cone(0.09, 0.42, 6), M.bark, 0, 0.86, 0.58, 1.15);
    for (const sx of [-1, 1]) P(g, cone(0.05, 0.24, 5), M.bark, sx * 0.22, 1.02, -0.05, -0.3, 0, -sx * 0.4);
  } else {
    for (const [x, y, z, r] of [[0.12, 0.84, -0.1, 0.1], [-0.1, 0.83, 0.06, 0.08]]) {
      P(g, hemi(r, 7, 4), M.cap, x, y, z, 0, 0, 0, 1, 0.5, 1);
      P(g, sph(0.026, 5, 4), M.spot, x, y + r * 0.45, z);
    }
  }
  const head = piv('unitHead', g, 0, 0.66 * s, 0.5 * s);
  P(head, sph(0.16 * s, 8, 6), M.flesh, 0, 0, 0, 0, 0, 0, 1, 0.8, 1.15);
  for (const sx of [-0.06, 0.06]) P(head, sph(0.03 * s, 5, 4), M.spore, sx * s, 0.04 * s, 0.15 * s);
  mz(g, 0, 0.62 * s, 0.72 * s);
  const tri = [piv('leftLeg', g, 0, 0.6 * s, 0), piv('rightLeg', g, 0, 0.6 * s, 0)];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1, k = i % 3, z = [0.28, 0, -0.28][k] * s;
    const p = tri[(side < 0 ? k % 2 : 1 - k % 2)];
    const knee = [side * 0.5 * s, 0.12 * s, z * 1.35 + (k === 0 ? 0.08 : k === 2 ? -0.08 : 0)];
    seg(p, [side * 0.24 * s, 0, z], knee, (heavy ? 0.06 : 0.045), M.moss);
    seg(p, knee, [side * 0.62 * s, -0.58 * s, z * 1.7], (heavy ? 0.045 : 0.035), M.deep);
  }
  return g;
}
B.br_runner = M => runner(M, false);
B.br_runner_h = M => runner(M, true);

// ================================================================ 2. SOLARI SYNOD
function mask(head, M, halo) {
  P(head, sph(0.14, 10, 8), M.bone, 0, 0, 0, 0, 0, 0, 0.85, 1.18, 0.92);
  P(head, box(0.03, 0.20, 0.02), M.pale, 0, 0, 0.135);
  if (halo !== false) P(head, tor(0.22, 0.018, null, 4, 18), M.pale, 0, 0.06, -0.13);
}
function synLegs(g, x, hip, M, plated) {
  legs(g, x, hip, leg => {
    if (plated) {
      seg(leg, [0, 0, 0], [0, -0.30, 0.04], 0.064, M.ivory);
      seg(leg, [0, -0.30, 0.04], [0, -hip + 0.06, -0.02], 0.054, M.shade);
      P(leg, oct(0.065), M.gold, 0, -0.30, 0.08);
    } else P(leg, cap(0.058, hip - 0.28, 6), M.shade, 0, -hip * 0.42, 0);
    P(leg, box(0.11, 0.07, 0.22), M.gold, 0, -hip + 0.04, 0.04);
  });
}

// 2.1 Sealbearer: broad ivory-gold sentinel carrying prominent curved translucent frontal Aegis crystal pavise shield + wing-link fins
B.sy_seal = M => {
  const g = new THREE.Group();
  legs(g, 0.18, 0.60, leg => {
    P(leg, cyl(0.10, 0.12, 0.44, 7), M.ivory, 0, -0.22, 0);
    P(leg, box(0.16, 0.22, 0.06), M.gold, 0, -0.28, 0.10);
    P(leg, box(0.16, 0.08, 0.28), M.gold, 0, -0.56, 0.04);
  });
  // Broad sentinel cuirass + rust under-tabard + gilded shoulder wing-link fins
  P(g, cyl(0.24, 0.34, 0.30, 8), M.robe, 0, 0.64, 0);
  P(g, cyl(0.36, 0.24, 0.56, 8), M.ivory, 0, 1.06, 0);
  P(g, tor(0.22, 0.048, null, 5, 14), M.gold, 0, 1.36, 0, HALF);
  for (const sx of [-1, 1]) {
    P(g, box(0.20, 0.18, 0.24), M.gold, sx * 0.38, 1.24, 0, 0, 0, -sx * 0.42);
    // Wing-link fins flaring behind shoulders
    P(g, box(0.035, 0.62, 0.20), M.ivory, sx * 0.36, 1.50, -0.22, -0.28, sx * 0.22, -sx * 0.48);
    P(g, box(0.025, 0.66, 0.04), M.pale, sx * 0.42, 1.54, -0.15, -0.28, sx * 0.22, -sx * 0.48);
  }
  const head = piv('unitHead', g, 0, 1.58, 0.02);
  P(head, cyl(0.12, 0.15, 0.26, 6), M.bone, 0, 0, 0);
  P(head, cone(0.06, 0.30, 5), M.gold, 0, 0.26, -0.02);
  P(head, box(0.12, 0.028, 0.02), M.pale, 0, 0.02, 0.145);
  P(head, tor(0.26, 0.02, null, 4, 18), M.pale, 0, 0.06, -0.16);
  // Prominent curved translucent frontal Aegis crystal pavise shield (shield pivot for brace animation)
  const shd = piv('shield', g, 0.26, 0.98, 0.44);
  P(shd, cyl(0.56, 0.52, 1.18, 12, -0.88, 1.76, true), M.prism, 0, 0, -0.34);     // curved translucent Aegis crystal wall
  P(shd, tor(0.32, 0.028, null, 4, 16), M.gold, 0, 0.02, 0.21);                   // sculpted golden seal ring
  P(shd, box(0.055, 1.20, 0.045), M.gold, 0, 0, 0.20);                            // central gold spine rib
  P(shd, oct(0.11), M.light, 0, 0.04, 0.24, 0, 0, 0, 1.0, 1.4, 0.55);             // blazing solar crystal heart
  for (const ry of [-0.56, 0.56]) P(shd, cyl(0.57, 0.57, 0.06, 12, -0.88, 1.76, true), M.gold, 0, ry, -0.34);
  // Right-arm solar crystal lance
  seg(g, [-0.38, 1.20, 0.02], [-0.40, 1.00, 0.28], 0.075, M.ivory);
  P(g, cyl(0.032, 0.032, 0.80, 6), M.gold, -0.40, 1.00, 0.42, HALF);
  P(g, oct(0.082), M.light, -0.40, 1.00, 0.84, 0, 0, 0, 1, 1, 1.9);
  mz(g, -0.40, 1.00, 0.96);
  return g;
};

// 2.2 Gnomon: floating vertical obelisk-acolyte with rotating golden focusing rings around a central prismatic core
B.sy_gnomon = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.05, 0);
  // Floating split vertical faceted obelisk monolith + trailing rust ribbon
  P(hv, cone(0.18, 0.72, 4), M.ivory, 0, -0.46, 0, Math.PI, Math.PI / 4, 0);      // lower obelisk spire
  P(hv, box(0.16, 0.58, 0.025), M.robe, 0, -0.44, -0.14, 0.14);
  for (const sx of [-1, 1]) {
    P(hv, box(0.11, 0.64, 0.22), M.ivory, sx * 0.20, 0.14, 0, 0, 0, sx * 0.08);   // split outer obelisk pillars
    P(hv, box(0.035, 0.68, 0.05), M.gold, sx * 0.24, 0.14, 0.10, 0, 0, sx * 0.08);
  }
  // Central prismatic crystal core suspended inside the split obelisk
  P(hv, oct(0.16), M.prism, 0, 0.16, 0, 0, 0, 0, 0.92, 1.65, 0.92);
  P(hv, oct(0.085), M.light, 0, 0.16, 0, 0, 0, 0, 0.85, 1.55, 0.85);
  // Dual counter-rotating golden focusing rings
  const sp = piv('spin', hv, 0, 0.16, 0);
  P(sp, tor(0.42, 0.028, null, 4, 18), M.gold, 0, 0, 0, 0.42, 0, 0);
  P(sp, oct(0.048), M.pale, 0.42, 0, 0);
  P(sp, oct(0.048), M.pale, -0.42, 0, 0);
  const sp2 = piv('spin2', hv, 0, 0.16, 0);
  P(sp2, tor(0.32, 0.020, null, 4, 16), M.pale, 0, 0, 0, -0.65, 0.5, 0);
  // Pointed obelisk crown head
  const head = piv('unitHead', hv, 0, 0.66, 0);
  P(head, cone(0.14, 0.44, 4), M.bone, 0, 0.12, 0, 0, Math.PI / 4, 0);
  P(head, box(0.12, 0.028, 0.02), M.pale, 0, -0.02, 0.11);
  // Forward solar focusing collimator lance
  P(hv, cyl(0.026, 0.030, 1.15, 6), M.gold, 0, 0.14, 0.58, HALF);
  P(hv, tor(0.09, 0.02, null, 4, 12), M.pale, 0, 0.14, 1.06);
  P(hv, oct(0.055), M.light, 0, 0.14, 1.12, 0, 0, 0, 1, 1, 1.8);
  mz(hv, 0, 0.14, 1.24);
  return g;
};

// 2.3 Censor: sharp angular glaive-duelist with sweeping golden twin-blade polearm & phase-trail fins
B.sy_censor = M => {
  const g = new THREE.Group();
  synLegs(g, 0.13, 0.64, M, true);
  P(g, cyl(0.22, 0.13, 0.44, 6), M.ivory, 0, 1.02, 0);
  P(g, box(0.22, 0.38, 0.025), M.robe, 0, 0.62, 0.13, 0.10);
  P(g, box(0.22, 0.44, 0.025), M.robe, 0, 0.60, -0.14, -0.16);
  P(g, tor(0.16, 0.035, null, 5, 14), M.gold, 0, 1.24, 0, HALF);
  // Swept-back golden phase-trail fins behind shoulders
  for (const sx of [-1, 1]) {
    P(g, box(0.03, 0.52, 0.14), M.gold, sx * 0.24, 1.30, -0.18, -0.58, sx * 0.18, -sx * 0.52);
    P(g, box(0.02, 0.58, 0.04), M.prism, sx * 0.28, 1.34, -0.22, -0.58, sx * 0.18, -sx * 0.52);
  }
  const head = piv('unitHead', g, 0, 1.44, 0.02);
  P(head, sph(0.13, 10, 8), M.bone, 0, 0, 0, 0, 0, 0, 0.80, 1.12, 0.98);
  P(head, box(0.032, 0.26, 0.32), M.gold, 0, 0.14, -0.02);
  P(head, box(0.12, 0.025, 0.02), M.pale, 0, 0.01, 0.125);
  // Right arm (weaponArm): sweeping golden twin-blade polearm glaive (lead blade tip at SW_BLADE_TIP)
  const wa = piv('weaponArm', g, -0.25, 1.14, 0.05);
  seg(wa, [0, 0, 0], [0, -0.22, 0.08], 0.048, M.sleeve);
  seg(wa, [0, -0.22, 0.08], [0, -0.26, 0.34], 0.044, M.shade);
  P(wa, cyl(0.024, 0.024, 1.38, 6), M.gold, 0, -0.20, 0.32, HALF - 0.12);         // polearm shaft
  P(wa, tor(0.24, 0.036, 3.2, 4, 14), M.pale, 0, -0.14, 0.72, 0, -HALF, -1.65, 1.0, 1.0, 0.42); // forward glaive crescent
  P(wa, tor(0.18, 0.028, 2.8, 4, 12), M.gold, 0, -0.28, -0.24, 0, HALF, -1.45, 1.0, 1.0, 0.42); // counter-blade
  // Left arm (leftArm): parrying golden crescent vambrace
  const la = piv('leftArm', g, 0.25, 1.14, 0.05);
  seg(la, [0, 0, 0], [0, -0.22, 0.06], 0.048, M.sleeve);
  seg(la, [0, -0.22, 0.06], [0, -0.28, 0.30], 0.044, M.shade);
  P(la, tor(0.18, 0.028, 3.1, 4, 12), M.pale, 0, -0.22, 0.48, 0, -HALF, -1.55, 1.0, 1.0, 0.45);
  return g;
};

// 2.4 Curator: radiant triple-halo archivist holding a spinning golden octahedron shield-recharger
B.sy_curator = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 0.84, 0);
  P(hv, cone(0.28, 0.76, 10), M.sleeve, 0, -0.14, 0, Math.PI);
  P(hv, tor(0.32, 0.028, null, 4, 18), M.gold, 0, 0.14, 0, HALF);
  P(hv, cyl(0.18, 0.16, 0.40, 8), M.ivory, 0, 0.44, 0);
  P(hv, tor(0.16, 0.034, null, 5, 14), M.gold, 0, 0.64, 0, HALF);
  for (const sx of [-1, 1]) {
    seg(hv, [sx * 0.20, 0.56, 0.02], [sx * 0.18, 0.42, 0.32], 0.044, M.sleeve);
    P(hv, box(0.03, 0.28, 0.16), M.ivory, sx * 0.26, 0.54, -0.06, 0, sx * 0.3, -sx * 0.35);
  }
  // Radiant triple-halo assembly behind shoulders/head (mid-halo rotates on spin2)
  P(hv, tor(0.48, 0.022, null, 4, 22), M.gold, 0, 0.84, -0.18);                   // outer solar halo
  P(hv, tor(0.22, 0.018, null, 4, 16), M.light, 0, 0.84, -0.14);                  // inner bright halo
  const sp2 = piv('spin2', hv, 0, 0.84, -0.16);
  P(sp2, tor(0.35, 0.020, null, 4, 18), M.pale, 0, 0, 0, 0.35, 0.25, 0);          // precessing middle halo
  // Spinning golden octahedron shield-recharger cradled in front
  const sp = piv('spin', hv, 0, 0.44, 0.42);
  P(sp, oct(0.14), M.prism, 0, 0, 0);
  P(sp, oct(0.07), M.light, 0, 0, 0);
  P(sp, tor(0.19, 0.016, null, 4, 14), M.gold, 0, 0, 0, HALF);
  mz(hv, 0, 0.44, 0.56);
  mask(piv('unitHead', hv, 0, 0.82, 0), M, false);
  return g;
};

// 2.5 Intoner: bell-domed harmonic resonator hovering above tuning-fork prongs
B.sy_intoner = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.06, 0);
  // Sculpted tiered bell-dome harmonic resonator chassis
  P(hv, lathe([[0.42, -0.02], [0.36, 0.14], [0.28, 0.38], [0.22, 0.56], [0.10, 0.66], [0, 0.68]], 12), M.gold);
  P(hv, tor(0.42, 0.036, null, 5, 18), M.amber, 0, -0.02, 0, HALF);
  P(hv, cyl(0.30, 0.38, 0.22, 8), M.ivory, 0, 0.22, 0);
  P(hv, box(0.06, 0.26, 0.03), M.light, 0, 0.28, 0.31, -0.25);                    // resonant bell slit
  for (const sx of [-1, 1]) {
    P(hv, box(0.04, 0.36, 0.14), M.robe, sx * 0.38, 0.26, -0.06, 0, 0, -sx * 0.32); // acoustic chime wings
    P(hv, box(0.03, 0.30, 0.03), M.pale, sx * 0.42, 0.26, 0.02, 0, 0, -sx * 0.32);
  }
  // Twin sweeping golden tuning-fork prongs suspended below the bell dome
  P(hv, box(0.44, 0.055, 0.06), M.gold, 0, -0.18, 0);
  for (const sx of [-1, 1]) {
    P(hv, box(0.055, 0.58, 0.06), M.gold, sx * 0.21, -0.47, 0);
    P(hv, oct(0.055), M.light, sx * 0.21, -0.78, 0);
  }
  // Spinning harmonic resonance ring + central chime crystal between the prongs
  const sp = piv('spin', hv, 0, -0.50, 0);
  P(sp, tor(0.16, 0.018, null, 4, 14), M.pale, 0, 0, 0, HALF);
  P(sp, oct(0.08), M.prism, 0, 0, 0, 0, 0, 0, 0.9, 1.35, 0.9);
  const head = piv('unitHead', hv, 0, 0.78, 0);
  P(head, cone(0.11, 0.30, 6), M.bone, 0, 0.06, 0);
  P(head, box(0.12, 0.024, 0.02), M.pale, 0, -0.02, 0.10);
  mz(hv, 0, -0.46, 0.28);
  return g;
};

// 2.6 Exemplar: crowned high-champion in layered gold/ivory lamellar plates with reflective diamond chest prism
function exemplar(M, heavy) {
  const g = new THREE.Group(), s = heavy ? 1.08 : 1;
  legs(g, 0.14 * s, 0.66, leg => {
    P(leg, cyl(0.08 * s, 0.06, 0.56, 6), M.ivory, 0, -0.28, 0);
    P(leg, box(0.13 * s, 0.16, 0.05), M.gold, 0, -0.26, 0.075);
    P(leg, oct(0.088), M.gold, 0, -0.62, 0.04, 0, 0, 0, 1, 0.48, 1.65);
  });
  // Layered gold/ivory lamellar torso plates + ceremonial rust backing
  P(g, box(0.28 * s, 0.50 * s, 0.04), M.robe, 0, 0.80, -0.18 * s, -0.12);
  for (let i = 0; i < 3; i++) {
    const w = (0.34 + i * 0.07) * s, y = 0.82 + i * 0.18;
    P(g, cyl(w * 0.62, w * 0.54, 0.15, 6), i % 2 ? M.gold : M.ivory, 0, y, 0, 0, Math.PI / 6, 0, 1.08, 1.0, 0.74);
  }
  for (const sx of [-1, 1]) P(g, oct(0.16 * s), M.gold, sx * 0.34 * s, 1.30, 0, 0.2, 0, sx * 0.42, 1.0, 1.25, 0.9);
  // Reflective diamond chest prism
  P(g, oct(0.13 * s), M.prism, 0, 1.12, 0.23 * s, 0, 0, 0, 0.95, 1.45, 0.62);
  P(g, oct(0.065 * s), M.light, 0, 1.12, 0.24 * s, 0, 0, 0, 0.9, 1.35, 0.6);
  // Crowned high-champion helm with 5-spire sunburst diadem + rotating crown halo
  const head = piv('unitHead', g, 0, 1.56, 0);
  P(head, ico(0.14), M.bone, 0, 0, 0, 0, 0, 0, 0.90, 1.12, 0.95);
  P(head, box(0.12, 0.026, 0.02), M.pale, 0, 0.01, 0.135);
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.42;
    P(head, cone(0.028, i === 2 ? 0.28 : 0.20, 4), M.gold, Math.sin(a) * 0.11, 0.16 + (i === 2 ? 0.04 : 0), -0.02, -0.18, 0, -a);
  }
  const sp = piv('spin', head, 0, 0.08, -0.14);
  P(sp, tor(0.26, 0.018, null, 4, 18), M.pale, 0, 0, 0);
  // Champion crystal spear
  seg(g, [-0.32 * s, 1.26, 0], [-0.28, 1.00, 0.26], 0.05, M.ivory);
  P(g, cyl(0.026, 0.026, 1.24, 6), M.gold, -0.28, 1.00, 0.38, HALF);
  P(g, oct(0.085), M.light, -0.28, 1.00, 1.02, 0, 0, 0, 1, 1, 2.3);
  mz(g, -0.28, 1.00, 1.18);
  if (heavy) {
    seg(g, [0.32 * s, 1.26, 0], [0.44, 1.00, 0.24], 0.06, M.ivory);
    P(g, cyl(0.42, 0.42, 1.22, 6), M.prism, 0.46, 0.96, 0.34, 0, 0, 0, 1, 1, 0.16);
    P(g, box(0.04, 1.12, 0.025), M.gold, 0.46, 0.96, 0.41);
  }
  return g;
}
B.sy_exemplar = M => exemplar(M, false);
B.sy_exemplar_h = M => exemplar(M, true);

// Legacy Recitant (kept for backward compatibility with existing sim.js line troops)
B.sy_recitant = M => {
  const g = new THREE.Group();
  synLegs(g, 0.11, 0.62, M);
  P(g, lathe([[0.3, 0.22], [0.27, 0.4], [0.22, 0.66], [0.17, 0.92], [0.15, 0.98]], 12), M.robe);
  P(g, tor(0.3, 0.025, null, 4, 16), M.gold, 0, 0.23, 0, HALF);
  P(g, cyl(0.21, 0.15, 0.4, 8), M.ivory, 0, 1.1, 0);
  P(g, tor(0.17, 0.04, null, 5, 14), M.gold, 0, 1.31, 0, HALF);
  for (const sx of [-1, 1]) {
    P(g, box(0.14, 0.16, 0.22), M.ivory, sx * 0.27, 1.21, -0.02, 0, 0, -sx * 0.35);
    seg(g, [sx * 0.24, 1.2, 0.02], [sx * 0.08 - 0.08, 1.0, 0.3], 0.055, M.sleeve);
  }
  P(g, cyl(0.025, 0.025, 0.95, 6), M.gold, -0.1, 1.0, 0.42, HALF);
  P(g, oct(0.07), M.light, -0.1, 1.0, 0.92, 0, 0, 0, 1, 1, 2);
  mz(g, -0.1, 1.0, 1.04);
  mask(piv('unitHead', g, 0, 1.5, 0), M);
  return g;
};

// ================================================================ 3. THE NULL

// 3.1 Afterimage (+ Decoy): hooded razor-shard phantom with twin separated glitch-blades & hollow violet visor
function buildAfterimage(M, decoy) {
  const g = new THREE.Group();
  const bodyM = decoy ? M.phaseCore : M.obsidian;
  const trimM = decoy ? M.phaseEdge : M.uv;
  const bladeM = decoy ? M.phaseEdge : M.phase;
  legs(g, 0.11, 0.68, leg => {
    if (decoy) {
      seg(leg, [0, 0, 0], [0, -0.64, 0.02], 0.036, bodyM, true);
    } else {
      seg(leg, [0, 0, 0], [0, -0.32, 0.07], 0.038, bodyM, true);
      seg(leg, [0, -0.36, 0.07], [0, -0.64, -0.02], 0.032, bodyM, true); // subtle floating knee gap
      P(leg, oct(0.036), trimM, 0, -0.34, 0.09);
      P(leg, box(0.07, 0.035, 0.22), M.slate, 0, -0.66, 0.04);
    }
  });
  // Sleek floating asymmetric obsidian torso shards + translucent phase cloak shroud
  P(g, oct(0.24), bodyM, 0, 1.04, 0, 0, 0, 0, 0.88, 1.58, 0.52);
  if (!decoy) P(g, box(0.025, 0.28, 0.025), trimM, 0, 1.08, 0.13, -0.25);
  P(g, cone(0.28, 0.78, 5), M.phase, 0, 1.04, -0.10, 0.18, 0, 0, 1.12, 1.0, 0.65); // shimmering phase-cloak mantle
  // Hooded razor-shard cowl + hollow violet visor cavity
  const head = piv('unitHead', g, 0, 1.50, 0.03);
  P(head, cone(0.19, 0.34, 4), bodyM, 0, 0.06, -0.02, -0.24, Math.PI / 4, 0, 0.95, 1.0, 1.25); // angular pointed hood
  if (!decoy) P(head, box(0.11, 0.12, 0.06), M.obsidian, 0, -0.02, 0.05);                       // deep hollow cavity
  P(head, tor(0.072, 0.014, null, 4, 12), decoy ? M.phaseEdge : M.glow, 0, -0.01, 0.088);      // hollow violet visor rim
  // Twin separated glitch-blades (aligned to SW_BLADE_TIP ~ (0,-0.124,0.85))
  for (const [sx, nm] of [[-0.24, 'weaponArm'], [0.24, 'leftArm']]) {
    const arm = piv(nm, g, sx, 1.22, 0.04);
    if (decoy) {
      seg(arm, [0, 0, 0], [0, -0.26, 0.28], 0.032, bodyM, true);
      P(arm, cone(0.052, 0.66, 4), bladeM, 0, -0.17, 0.62, HALF - 0.18, Math.PI / 4, 0, 0.42, 1.0, 0.85);
    } else {
      seg(arm, [0, 0, 0], [0, -0.22, 0.06], 0.034, bodyM, true);
      seg(arm, [0, -0.25, 0.08], [0, -0.28, 0.28], 0.028, bodyM, true);
      // Separated floating main razor blade + offset ghost glitch-sliver
      P(arm, cone(0.052, 0.66, 4), bladeM, 0, -0.17, 0.62, HALF - 0.18, Math.PI / 4, 0, 0.42, 1.0, 0.85);
      P(arm, box(0.016, 0.028, 0.56), M.phaseEdge, sx * 0.045, -0.13, 0.66, -0.18);
    }
  }
  return g;
}
B.nu_after = M => buildAfterimage(M, false);
B.nu_decoy = M => buildAfterimage(M, true);

// 3.2 Repeater: asymmetrical twin-barrel void carbine automaton with floating segmented torso blocks
B.nu_repeater = M => {
  const g = new THREE.Group();
  legs(g, 0.12, 0.64, leg => {
    P(leg, box(0.10, 0.56, 0.12), M.obsidian, 0, -0.28, 0);
    P(leg, box(0.022, 0.46, 0.02), M.trim, 0, -0.27, 0.065);
    P(leg, box(0.12, 0.05, 0.24), M.slate, 0, -0.60, 0.04);
  });
  // Floating segmented torso blocks with glowing violet gaps (zero solid brick torso!)
  P(g, box(0.28, 0.12, 0.18), M.slate, 0, 0.70, 0);                               // pelvis block
  P(g, box(0.26, 0.16, 0.18), M.body, -0.02, 0.90, 0.01, 0, 0.10, 0);             // floating mid-torso block
  P(g, box(0.38, 0.20, 0.22), M.obsidian, 0.03, 1.15, 0, 0, -0.08, 0);            // offset upper chest block
  P(g, box(0.06, 0.48, 0.04), M.uv, 0, 0.95, 0.09);                               // central violet spine conduit
  // Asymmetric heavy left shoulder slab + slender right signal-fin
  P(g, box(0.16, 0.26, 0.24), M.slate, -0.27, 1.24, -0.02, 0.12, 0, 0.22);
  P(g, box(0.03, 0.36, 0.10), M.obsidian, 0.25, 1.36, -0.06, -0.22, 0, -0.24);
  P(g, sph(0.028, 6, 4), M.glow, 0.28, 1.54, -0.10);
  const head = piv('unitHead', g, 0, 1.46, 0);
  P(head, cyl(0.16, 0.16, 0.06, 12), M.obsidian, 0, 0, 0, HALF);
  P(head, tor(0.16, 0.02, null, 4, 16), M.trim, 0, 0, 0);
  P(head, tor(0.065, 0.014, null, 4, 12), M.uv, 0.04, 0.01, 0.038);
  // Asymmetrical twin-barrel void carbine on recoil rail pivot
  const rail = piv('rail', g, -0.24, 1.02, 0.34);
  P(rail, box(0.11, 0.14, 0.42), M.obsidian, 0, 0, 0);
  P(rail, cyl(0.024, 0.028, 0.56, 6), M.slate, -0.025, 0.045, 0.32, HALF);        // upper long barrel
  P(rail, cyl(0.022, 0.026, 0.42, 6), M.slate,  0.030, -0.035, 0.24, HALF);       // staggered lower barrel
  P(rail, tor(0.065, 0.016, null, 4, 12), M.uv, -0.025, 0.045, 0.54);
  mz(rail, -0.025, 0.045, 0.62);
  seg(g, [0.24, 1.18, 0], [0.26, 0.88, 0.12], 0.04, M.obsidian, true);
  return g;
};

// 3.3 Shutter: tripod obsidian prism-projector crowned with rotating dark-glass aperture blades (projects Null-Void Dome)
B.nu_shutter = M => {
  const g = new THREE.Group();
  // Sturdy 3-legged angular obsidian tripod stance (split across leftLeg + rightLeg)
  const lLeg = piv('leftLeg', g, 0, 0.64, 0);
  const rLeg = piv('rightLeg', g, 0, 0.64, 0);
  const triLegs = [
    [lLeg, -0.34,  0.26, -0.46,  0.34],
    [rLeg,  0.34,  0.26,  0.46,  0.34],
    [lLeg,  0.00, -0.38,  0.00, -0.50],
  ];
  for (const [pv, kx, kz, fx, fz] of triLegs) {
    seg(pv, [kx * 0.4, 0, kz * 0.4], [kx, -0.14, kz], 0.072, M.obsidian, true);
    seg(pv, [kx, -0.14, kz], [fx, -0.62, fz], 0.056, M.slate, true);
    P(pv, oct(0.06), M.uv, kx, -0.14, kz);
  }
  // Faceted inverted-pyramid obsidian prism-projector core
  P(g, cone(0.42, 0.72, 6), M.body, 0, 0.96, 0, Math.PI);
  P(g, tor(0.38, 0.036, null, 4, 16), M.slate, 0, 1.24, 0, HALF);
  P(g, box(0.05, 0.42, 0.04), M.uv, 0, 1.00, 0.28, -0.25);
  // Crowned rotating 4-blade dark-glass camera-iris aperture (spin) + counter-ring (spin2) + blazing dome lens
  const sp = piv('spin', g, 0, 1.48, 0);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + 0.35;
    P(sp, box(0.30, 0.036, 0.18), M.darkGlass, Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28, 0.35, -a + 0.45, 0.22);
    P(sp, box(0.30, 0.016, 0.022), M.trim, Math.cos(a) * 0.30, 0.06, Math.sin(a) * 0.30, 0.35, -a + 0.45, 0.22);
  }
  P(sp, oct(0.16), M.glow, 0, 0.04, 0);                                           // Null-Void Dome projector lens
  const sp2 = piv('spin2', g, 0, 1.48, 0);
  P(sp2, tor(0.46, 0.024, null, 4, 18), M.uv, 0, 0, 0, HALF);
  const head = piv('unitHead', g, 0, 1.18, 0.30);
  P(head, box(0.20, 0.10, 0.14), M.obsidian, 0, 0, 0);
  P(head, box(0.16, 0.024, 0.02), M.glow, 0, 0, 0.075);
  mz(g, 0, 1.52, 0.22);
  return g;
};

// 3.4 Longwave: elongated skeletal rail-silhouette with floating magnetic accelerator rails & bright crimson target-lens eye
B.nu_longwave = M => {
  const g = new THREE.Group();
  legs(g, 0.10, 0.80, leg => {
    seg(leg, [0, 0, 0], [0, -0.38, -0.05], 0.034, M.obsidian, true);
    seg(leg, [0, -0.38, -0.05], [0, -0.78, 0.02], 0.028, M.obsidian, true);
    P(leg, box(0.016, 0.56, 0.016), M.trim, 0, -0.38, 0.035);
    P(leg, box(0.075, 0.035, 0.20), M.slate, 0, -0.78, 0.04);
  });
  // Elongated skeletal obsidian rib-frame torso
  P(g, box(0.10, 0.74, 0.10), M.obsidian, 0, 1.18, -0.02);
  for (const y of [0.96, 1.18, 1.40]) P(g, box(0.32, 0.045, 0.14), M.slate, 0, y, 0);
  for (const sx of [-1, 1]) seg(g, [sx * 0.14, 1.42, -0.06], [sx * 0.26, 1.94, -0.22], 0.014, M.slate, true);
  // Narrow vertical sensor head dominated by unmistakable bright crimson target-lens eye
  const head = piv('unitHead', g, 0, 1.66, 0.02);
  P(head, box(0.12, 0.28, 0.14), M.obsidian, 0, 0, 0);
  P(head, tor(0.068, 0.016, null, 4, 14), M.slate, 0, 0.02, 0.075);
  P(head, sph(0.055, 8, 6), M.crimson, 0, 0.02, 0.088);                           // bright crimson target-lens eye!
  // Floating magnetic accelerator rails on charge/recoil rail pivot
  const rail = piv('rail', g, -0.14, 1.24, 0.56);
  P(rail, box(0.028, 0.036, 1.56), M.obsidian, 0,  0.075, 0);                     // floating upper accelerator rail
  P(rail, box(0.028, 0.036, 1.56), M.obsidian, 0, -0.075, 0);                     // floating lower accelerator rail
  P(rail, cyl(0.014, 0.014, 1.46, 5), M.uv, 0, 0, 0.02, HALF);                    // suspended plasma rail core
  for (const z of [-0.36, 0.08, 0.52]) P(rail, tor(0.085, 0.016, null, 4, 12), M.trim, 0, 0, z);
  mz(rail, 0, 0, 0.84);
  seg(g, [-0.16, 1.42, 0], [-0.14, 1.24, 0.24], 0.028, M.obsidian, true);
  seg(g, [0.16, 1.42, 0], [-0.08, 1.24, 0.58], 0.028, M.obsidian, true);
  return g;
};

// 3.5 Loopback: inverted twin-hourglass chronometer construct with counter-rotating violet phase rings
B.nu_loop = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.18, 0);
  // Inverted twin-hourglass chronometer cones meeting at a suspended chronos singularity
  P(hv, cone(0.26, 0.44, 6), M.darkGlass, 0,  0.26, 0, Math.PI);                  // upper inverted hourglass cone
  P(hv, cone(0.26, 0.44, 6), M.darkGlass, 0, -0.26, 0);                           // lower upright hourglass cone
  P(hv, tor(0.26, 0.024, null, 4, 14), M.obsidian, 0,  0.48, 0, HALF);            // top chronometer rim
  P(hv, tor(0.26, 0.024, null, 4, 14), M.obsidian, 0, -0.48, 0, HALF);            // bottom chronometer rim
  P(hv, cone(0.055, 0.34, 4), M.obsidian, 0, -0.72, 0, Math.PI);                  // floating nadir pendulum
  P(hv, ico(0.11), M.glow, 0, 0, 0);                                              // central violet singularity
  // Counter-rotating violet phase rings (spin & spin2)
  const sp = piv('spin', hv, 0, 0, 0);
  P(sp, tor(0.44, 0.032, null, 4, 18), M.obsidian, 0, 0, 0, 0.45, 0, 0);
  P(sp, tor(0.44, 0.016, null, 4, 18), M.uv, 0, 0, 0.03, 0.45, 0, 0);
  const sp2 = piv('spin2', hv, 0, 0, 0);
  P(sp2, tor(0.34, 0.020, null, 4, 16), M.trim, 0, 0, 0, -0.55, HALF, 0);
  mz(hv, 0, 0, 0.34);
  return g;
};

// 3.6 Squelch: spiked dead-air jammer monolith-walker with jagged signal-breaking antennae
B.nu_squelch = M => {
  const g = new THREE.Group();
  legs(g, 0.16, 0.56, leg => {
    P(leg, box(0.14, 0.52, 0.16), M.obsidian, 0, -0.26, 0);
    P(leg, box(0.022, 0.42, 0.02), M.uv, 0, -0.25, 0.085);
    P(leg, box(0.18, 0.055, 0.28), M.slate, 0, -0.53, 0.04);
  });
  // Spiked dead-air jammer monolith torso
  P(g, box(0.54, 0.72, 0.34), M.body, 0, 0.96, 0);
  for (let i = 0; i < 3; i++) P(g, box(0.42, 0.032, 0.02), M.uv, 0, 0.80 + i * 0.15, 0.175); // static-bar grille
  // Asymmetric monolith spikes jutting from flanks
  for (const sx of [-1, 1]) {
    P(g, cone(0.075, 0.34, 4), M.obsidian, sx * 0.34, 1.12, -0.02, 0, 0, -sx * 1.15);
    P(g, cone(0.055, 0.26, 4), M.slate, sx * 0.32, 0.86, -0.04, 0, 0, -sx * 1.25);
  }
  // Jagged asymmetric signal-breaking antennae crowning the monolith
  const ants = [[-0.22, 0.62, -0.35, -0.28], [-0.08, 0.82, -0.22, -0.10], [0.06, 0.94, -0.18, 0.08], [0.22, 0.68, -0.32, 0.32]];
  for (const [ax, h, rx, rz] of ants) {
    P(g, cone(0.032, h, 4), M.obsidian, ax, 1.32 + h * 0.44, -0.14, rx, 0, rz);
    P(g, sph(0.032, 5, 4), M.trim, ax - Math.sin(rz) * h * 0.45, 1.32 + h * 0.88, -0.14 + Math.sin(rx) * h * 0.4);
  }
  const head = piv('unitHead', g, 0, 1.38, 0.08);
  P(head, box(0.24, 0.12, 0.18), M.obsidian, 0, 0, 0);
  P(head, box(0.18, 0.024, 0.02), M.glow, 0, 0, 0.095);
  // Dead-air jammer orb emitter on left arm (spin pivot)
  seg(g, [-0.30, 1.14, 0], [-0.38, 1.44, 0.10], 0.038, M.obsidian, true);
  const sp = piv('spin', g, -0.38, 1.56, 0.14);
  P(sp, oct(0.11), M.obsidian, 0, 0, 0);
  P(sp, tor(0.16, 0.018, null, 4, 14), M.uv, 0, 0, 0, HALF);
  P(sp, tor(0.16, 0.018, null, 4, 14), M.trim, 0, 0, 0);
  mz(g, -0.38, 1.56, 0.16);
  seg(g, [0.30, 1.14, 0], [0.34, 0.80, 0.08], 0.038, M.obsidian, true);
  return g;
};

// Legacy Sideband (kept for backward compatibility with existing sim.js lockdown/purge teams)
function sideband(M, heavy) {
  const g = new THREE.Group(), s = heavy ? 1.15 : 1;
  legs(g, 0.12 * s, 0.7, leg => {
    seg(leg, [0, 0, 0], [0, -0.32, -0.14], 0.045 * s, M.obsidian, true);
    seg(leg, [0, -0.32, -0.14], [0, -0.64, 0.02], 0.038 * s, M.obsidian, true);
    P(leg, box(0.06 * s, 0.035, 0.24), M.slate, 0, -0.68, 0.08);
  });
  P(g, oct(0.32), M.obsidian, 0, 1.0, 0.05, 0.35, 0, 0, 0.7 * s, 0.8 * s, 1.35 * s);
  P(g, box(0.02, 0.02, 0.34 * s), M.glow, 0, 1.2 * s, 0.08, 0.35);
  for (const sx of [-1, 1]) {
    P(g, box(0.035, 0.6 * s, 0.26 * s), M.slate, sx * 0.22 * s, 1.3 * s, -0.15, -0.55, 0, -sx * 0.75);
    P(g, box(0.042, 0.6 * s, 0.025), M.trim, sx * 0.22 * s, 1.3 * s, -0.02, -0.55, 0, -sx * 0.75);
  }
  if (heavy) {
    for (const sx of [-1, 1]) P(g, box(0.16, 0.36, 0.42), M.body, sx * 0.32, 1.12, 0.0, 0.35, 0, sx * 0.25);
  }
  const head = piv('unitHead', g, 0, 1.16 * s, 0.42 * s);
  P(head, cone(0.12 * s, 0.3 * s, 4), M.obsidian, 0, 0, 0.06, HALF, Math.PI / 4, 0);
  P(head, box(0.16 * s, 0.02, 0.02), M.glow, 0, 0.03, 0.1);
  mz(g, 0, 1.12 * s, 0.72 * s);
  return g;
}
B.nu_sideband = M => sideband(M, false);
B.nu_sideband_h = M => sideband(M, true);

// ================================================================ 4. VEX SWARM (Wave 3 — Ruling 251)

// 4.1 Vex Burrower: low serrated subterranean mandible-driller with armored digging claws & segmented chitin plates
B.vex_burrower = M => {
  const g = new THREE.Group();
  // Low 6-legged alternating insectoid skitter rig
  const tri = [piv('leftLeg', g, 0, 0.36, 0), piv('rightLeg', g, 0, 0.36, 0)];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1, k = i % 3, z = [0.22, -0.04, -0.30][k];
    const p = tri[side < 0 ? k % 2 : 1 - k % 2];
    const knee = [side * 0.44, 0.14, z * 1.2 + (k === 0 ? 0.08 : -0.04)];
    seg(p, [side * 0.20, 0, z], knee, 0.042, M.charcoal);
    seg(p, knee, [side * 0.56, -0.34, z * 1.38], 0.032, M.basalt);
    P(p, cone(0.026, 0.10, 4), M.mandible, side * 0.56, -0.35, z * 1.38, Math.PI);
  }
  // Low segmented subterranean carapace + glowing molten seam vents + serrated dorsal spine ridge
  const segs = [[0.24, 0.30, 0.44, M.charcoal], [0.28, -0.04, 0.46, M.chitin], [0.23, -0.34, 0.40, M.carapace]];
  for (const [r, z, y, mat] of segs) {
    P(g, hemi(r, 9, 5), mat, 0, y, z, -0.14, 0, 0, 1.18, 0.74, 1.24);
    P(g, tor(r * 0.86, 0.026, Math.PI, 4, 12), M.magma, 0, y + 0.02, z + 0.12, 0.22);
    P(g, cone(0.052, 0.22, 5), M.carapace, 0, y + 0.22, z - 0.04, -0.58, 0, 0, 0.72, 1.0, 1.15);
  }
  P(g, sph(0.24, 8, 6), M.basalt, 0, 0.36, -0.06, 0, 0, 0, 1.12, 0.62, 1.85);      // armored ventral underbelly
  P(g, cone(0.075, 0.28, 5), M.charcoal, 0, 0.44, -0.62, -HALF + 0.22);            // serrated tail-spike
  // Armored subterranean digging claws (weaponArm & leftArm for melee compatibility)
  for (const [sx, nm] of [[-0.28, 'weaponArm'], [0.28, 'leftArm']]) {
    const arm = piv(nm, g, sx, 0.44, 0.26);
    seg(arm, [0, 0, 0], [sx * 0.16, -0.12, 0.18], 0.062, M.charcoal);
    P(arm, box(0.16, 0.10, 0.24), M.chitin, sx * 0.14, -0.16, 0.32, 0.22, -sx * 0.18, 0);
    for (let t = -1; t <= 1; t++) {
      P(arm, cone(0.032, 0.28, 4), M.mandible, sx * 0.14 + t * 0.055, -0.18, 0.50, HALF + 0.14);
    }
  }
  // Low armored driller head + twin articulated serrated mandibles (jawL, jawR)
  const head = piv('unitHead', g, 0, 0.46, 0.48);
  P(head, cone(0.18, 0.30, 6), M.charcoal, 0, 0.02, 0.02, HALF + 0.12, 0, 0, 1.25, 1.0, 0.72);
  for (const [ex, ey] of [[-0.08, 0.05], [0.08, 0.05], [-0.04, 0.08], [0.04, 0.08]]) {
    P(head, sph(0.024, 6, 4), M.ember, ex, ey, 0.12);
  }
  for (const [sx, nm] of [[-1, 'jawL'], [1, 'jawR']]) {
    const jaw = piv(nm, head, sx * 0.12, -0.03, 0.10);
    P(jaw, tor(0.18, 0.034, 2.05, 4, 10), M.charcoal, -sx * 0.04, 0, 0.16, HALF, 0, sx < 0 ? -0.35 : Math.PI + 0.35, 1.0, 1.0, 0.65);
    P(jaw, tor(0.16, 0.022, 1.95, 4, 10), M.mandible, -sx * 0.03, 0, 0.18, HALF, 0, sx < 0 ? -0.35 : Math.PI + 0.35, 1.0, 1.0, 0.55);
    P(jaw, cone(0.028, 0.18, 4), M.hot, -sx * 0.08, 0, 0.32, HALF, -sx * 0.38, 0);
  }
  mz(g, 0, 0.44, 0.78);
  return g;
};

// 4.2 Vex Spitter: hunched blister-abdomen mortar beetle with glowing molten acid sac & angled dorsal vent
B.vex_spitter = M => {
  const g = new THREE.Group();
  // 4 heavy braced mortar-beetle legs
  legs(g, 0.24, 0.46, (leg, sx) => {
    seg(leg, [0, 0, 0.12], [sx * 0.18, -0.14, 0.28], 0.058, M.charcoal);
    seg(leg, [sx * 0.18, -0.14, 0.28], [sx * 0.28, -0.44, 0.34], 0.044, M.basalt);
    seg(leg, [0, 0, -0.16], [sx * 0.22, -0.12, -0.32], 0.062, M.charcoal);
    seg(leg, [sx * 0.22, -0.12, -0.32], [sx * 0.32, -0.44, -0.40], 0.048, M.basalt);
  });
  // Hunched armored front pronotum thorax
  P(g, hemi(0.32, 9, 5), M.charcoal, 0, 0.56, 0.24, 0.36, 0, 0, 1.08, 0.85, 1.12);
  P(g, sph(0.24, 8, 6), M.basalt, 0, 0.48, 0.08, 0, 0, 0, 1.05, 0.76, 1.35);
  for (const sx of [-1, 1]) P(g, cone(0.055, 0.24, 5), M.carapace, sx * 0.26, 0.70, 0.26, 0.38, 0, -sx * 0.52);
  // Low armored beetle head with snapping mandibles
  const head = piv('unitHead', g, 0, 0.54, 0.50);
  P(head, sph(0.14, 8, 6), M.charcoal, 0, 0, 0, 0.2, 0, 0, 1.18, 0.78, 0.98);
  for (const sx of [-0.065, 0.065]) P(head, sph(0.028, 6, 4), M.ember, sx, 0.02, 0.12);
  for (const [sx, nm] of [[-1, 'jawL'], [1, 'jawR']]) {
    const jaw = piv(nm, head, sx * 0.09, -0.04, 0.08);
    P(jaw, cone(0.028, 0.18, 4), M.mandible, 0, 0, 0.10, HALF + 0.15, -sx * 0.32, 0);
  }
  // Bloated glowing molten acid blister-abdomen + angled dorsal mortar vent (sac pivot)
  const sac = piv('sac', g, 0, 0.76, -0.18);
  P(sac, sph(0.30, 9, 7), M.magma, 0, 0.02, -0.04, 0, 0, 0, 1.02, 0.96, 1.18);       // inner molten acid core
  P(sac, sph(0.41, 11, 8), M.sacGlass, 0, 0.02, -0.04, 0, 0, 0, 1.06, 0.98, 1.24);    // translucent glowing blister sac
  for (const z of [-0.22, -0.02, 0.16]) {
    P(sac, tor(0.40, 0.036, Math.PI, 4, 14), M.charcoal, 0, 0.04, z, -0.15, 0, 0);     // volcanic chitin cradle ribs
  }
  for (const [x, y, z] of [[-0.24, 0.14, -0.12], [0.26, 0.10, -0.16], [0, -0.06, -0.44]]) {
    P(sac, sph(0.065, 6, 5), M.hot, x, y, z);                                         // glowing acid vesicles
  }
  // Angled dorsal mortar chimney vent projecting forward/upward from blister crown
  P(sac, cyl(0.11, 0.17, 0.36, 7), M.charcoal, 0, 0.34, 0.08, 0.56);
  P(sac, tor(0.12, 0.030, null, 4, 12), M.orange, 0, 0.48, 0.19, HALF + 0.56);
  P(sac, sph(0.085, 7, 5), M.hot, 0, 0.47, 0.18);
  mz(sac, 0, 0.54, 0.25);
  return g;
};

// 4.3 Vex Ram: heavy armored curled-carapace juggernaut beetle with spiked prow horn & glowing magma seams
B.vex_ram = M => {
  const g = new THREE.Group();
  // Short, thick armored piston legs tucked beneath heavy carapace
  legs(g, 0.34, 0.44, (leg, sx) => {
    P(leg, cyl(0.12, 0.15, 0.36, 6), M.charcoal, 0, -0.18, 0.12);
    P(leg, cyl(0.11, 0.14, 0.34, 6), M.basalt, 0, -0.18, -0.22);
    P(leg, box(0.18, 0.09, 0.22), M.carapace, sx * 0.03, -0.38, 0.14);
    P(leg, box(0.16, 0.09, 0.20), M.carapace, sx * 0.03, -0.38, -0.22);
  });
  // Heavy curled-carapace juggernaut shell (carapace pivot for rolling pitch / charge ram)
  const capG = piv('carapace', g, 0, 0.74, -0.02);
  P(capG, sph(0.50, 10, 8), M.basalt, 0, 0, 0, 0, 0, 0, 1.06, 0.96, 1.18);            // dense inner furnace chassis
  // 4 overlapping arched volcanic armor bands with recessed blazing magma seams
  const bands = [
    [-0.56, 0.56, M.charcoal],
    [-0.18, 0.60, M.chitin],
    [ 0.22, 0.59, M.charcoal],
    [ 0.58, 0.54, M.carapace],
  ];
  for (const [a, rad, mat] of bands) {
    P(capG, cyl(rad, rad, 0.86, 10, -0.45, 0.90), mat, 0, 0, 0, a, 0, HALF);
    P(capG, tor(rad * 0.95, 0.034, Math.PI, 4, 14), M.magma, 0, Math.cos(a) * 0.04, Math.sin(a) * 0.04, a - HALF, 0, HALF);
  }
  // Twin lateral armored wheel-boss guards
  for (const sx of [-1, 1]) {
    P(capG, cyl(0.36, 0.36, 0.14, 8), M.charcoal, sx * 0.54, -0.06, 0, 0, 0, HALF);
    P(capG, tor(0.24, 0.032, null, 4, 12), M.magma, sx * 0.61, -0.06, 0, 0, HALF, 0);
    P(capG, cone(0.08, 0.22, 5), M.orange, sx * 0.68, -0.06, 0, 0, 0, -sx * HALF);
    // Serrated dorsal shoulder spikes
    P(capG, cone(0.075, 0.30, 5), M.charcoal, sx * 0.26, 0.48, -0.14, -0.45, 0, -sx * 0.38);
  }
  // Spiked prow battering-horn & glowing cheek tusks
  P(capG, cone(0.18, 0.64, 6), M.charcoal, 0, -0.04, 0.68, HALF - 0.18, 0, 0, 1.15, 1.0, 0.82); // massive central prow horn
  P(capG, cone(0.10, 0.44, 5), M.mandible, 0, 0.18, 0.64, HALF - 0.52);                        // glowing upper horn crest
  P(capG, box(0.045, 0.045, 0.50), M.ember, 0, 0.04, 0.64, -0.18);                             // magma ridge seam on prow
  for (const sx of [-1, 1]) {
    P(capG, cone(0.065, 0.36, 5), M.mandible, sx * 0.28, -0.12, 0.56, HALF - 0.10, sx * 0.22, 0);
  }
  // Recessed armored head tucked under prow horn
  const head = piv('unitHead', capG, 0, -0.18, 0.42);
  P(head, box(0.32, 0.16, 0.18), M.charcoal, 0, 0, 0);
  for (const sx of [-0.09, 0.09]) P(head, box(0.07, 0.032, 0.03), M.hot, sx, 0.01, 0.10);
  mz(capG, 0, -0.04, 0.96);
  return g;
};

// 4.4 Vex Queen: towering insectoid brood-matriarch with fanned crest mandibles, translucent ember wings & pulsing dorsal egg-sacs
B.vex_queen = M => {
  const g = new THREE.Group();
  // Towering 6-legged regal mantis-matriarch stalking stance
  const tri = [piv('leftLeg', g, 0, 0.84, 0), piv('rightLeg', g, 0, 0.84, 0)];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1, k = i % 3, z = [0.26, -0.06, -0.38][k];
    const p = tri[side < 0 ? k % 2 : 1 - k % 2];
    const knee = [side * 0.58, 0.24, z * 1.32];
    seg(p, [side * 0.22, 0, z * 0.85], knee, 0.056, M.charcoal);
    P(p, oct(0.068), M.magma, knee[0], knee[1], knee[2]);
    seg(p, knee, [side * 0.74, -0.82, z * 1.56], 0.044, M.basalt);
    P(p, cone(0.038, 0.18, 4), M.orange, side * 0.74, -0.83, z * 1.56, Math.PI);
  }
  // Towering upright armored volcanic-chitin thorax & royal shoulder pauldrons
  P(g, cyl(0.34, 0.22, 0.82, 8), M.charcoal, 0, 1.24, 0.04);
  P(g, box(0.08, 0.64, 0.06), M.magma, 0, 1.26, 0.28);                               // blazing magma sternum fissure
  for (let i = 0; i < 3; i++) {
    P(g, tor(0.28 + i * 0.035, 0.034, Math.PI, 4, 14), i % 2 ? M.carapace : M.chitin, 0, 1.00 + i * 0.22, 0.06, HALF);
  }
  for (const sx of [-1, 1]) {
    P(g, cone(0.16, 0.42, 5), M.carapace, sx * 0.40, 1.60, 0.02, -0.18, 0, -sx * 0.65);
    P(g, cone(0.07, 0.28, 4), M.orange, sx * 0.48, 1.72, -0.02, -0.25, 0, -sx * 0.72);
    // Grasping brood-queen forelimbs cradling glowing magma catalyst orb
    seg(g, [sx * 0.34, 1.52, 0.08], [sx * 0.38, 1.28, 0.32], 0.052, M.charcoal);
    seg(g, [sx * 0.38, 1.28, 0.32], [sx * 0.18, 1.38, 0.48], 0.042, M.mandible);
  }
  P(g, oct(0.12), M.hot, 0, 1.40, 0.50);
  P(g, sph(0.18, 8, 6), M.sacGlass, 0, 1.40, 0.50);
  mz(g, 0, 1.40, 0.66);
  // Sweeping rear brood-tail abdomen carrying pulsing dorsal egg-sacs (sac pivot)
  P(g, cap(0.24, 0.52, 8), M.basalt, 0, 0.88, -0.44, 1.18, 0, 0, 1.12, 1.0, 0.88);
  const sac = piv('sac', g, 0, 1.08, -0.46);
  const eggs = [
    [ 0.00, 0.16,  0.04, 0.20],
    [-0.22, 0.08, -0.06, 0.17],
    [ 0.22, 0.08, -0.06, 0.17],
    [-0.14, 0.04, -0.28, 0.16],
    [ 0.14, 0.04, -0.28, 0.16],
  ];
  for (const [x, y, z, r] of eggs) {
    P(sac, sph(r * 0.58, 7, 5), M.hot, x, y, z);
    P(sac, sph(r, 9, 6), M.sacGlass, x, y, z, 0, 0, 0, 1.0, 1.14, 1.0);
  }
  for (const z of [-0.24, 0.02]) P(sac, tor(0.32, 0.032, Math.PI, 4, 14), M.charcoal, 0, 0.06, z, -0.25);
  // Translucent serrated ember wings (wingL & wingR pivots for high-frequency wing buzz!)
  for (const [sx, nm] of [[-1, 'wingL'], [1, 'wingR']]) {
    const wg = piv(nm, g, sx * 0.22, 1.56, -0.14);
    // Upper primary translucent ember wing
    P(wg, box(0.92, 0.022, 0.34), M.wing, sx * 0.48, 0.18, -0.18, -0.24, -sx * 0.32, sx * 0.34);
    seg(wg, [0, 0, 0], [sx * 0.90, 0.34, -0.30], 0.024, M.charcoal);
    seg(wg, [sx * 0.12, 0.02, -0.06], [sx * 0.78, 0.20, -0.34], 0.015, M.ember);
    // Lower secondary swept ember winglet
    P(wg, box(0.64, 0.020, 0.24), M.wing, sx * 0.34, -0.08, -0.24, -0.34, -sx * 0.42, -sx * 0.18);
    seg(wg, [0, -0.04, -0.02], [sx * 0.62, -0.14, -0.36], 0.018, M.charcoal);
  }
  // Crowned matriarch head + fanned royal crest spines + articulated fanned mandibles (jawL, jawR)
  const head = piv('unitHead', g, 0, 1.92, 0.20);
  P(head, cone(0.18, 0.36, 6), M.charcoal, 0, 0.04, 0.04, HALF - 0.18, 0, 0, 1.1, 1.0, 0.9);
  for (const [ex, ey] of [[-0.08, 0.04], [0.08, 0.04], [-0.04, 0.09], [0.04, 0.09]]) {
    P(head, sph(0.028, 6, 4), M.hot, ex, ey, 0.16);
  }
  // 5-point fanned crest crown
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.44, len = i === 2 ? 0.46 : 0.36;
    P(head, cone(0.036, len, 4), i % 2 ? M.mandible : M.carapace, Math.sin(a) * 0.18, 0.24 + Math.cos(a) * 0.10, -0.06, -0.34, 0, -a * 1.1);
  }
  for (const [sx, nm] of [[-1, 'jawL'], [1, 'jawR']]) {
    const jaw = piv(nm, head, sx * 0.14, -0.05, 0.12);
    P(jaw, tor(0.24, 0.036, 2.2, 4, 12), M.mandible, -sx * 0.05, 0, 0.18, HALF, 0, sx < 0 ? -0.35 : Math.PI + 0.35, 1.0, 1.0, 0.58);
    P(jaw, cone(0.030, 0.22, 4), M.ember, sx * 0.10, -0.02, 0.22, HALF, -sx * 0.45, 0);
  }
  return g;
};

// ================================================================ 5. ABYSSAL CHOIR (Wave 3 — Ruling 251)

// 5.1 Abyss Manta: wide graceful hovering pelagic manta-glider with undulating bioluminescent wingtips & trailing energy filaments
B.abyss_manta = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.24, 0);
  // Streamlined flattened pelagic diamond body + pearl dorsal keel
  P(hv, sph(0.36, 10, 7), M.indigo, 0, 0, 0.04, 0, 0, 0, 1.05, 0.34, 1.55);
  P(hv, cone(0.22, 0.72, 4), M.pearl, 0, 0.10, 0.06, -HALF, Math.PI / 4, 0, 1.15, 1.0, 0.38); // pearl dorsal diamond ridge
  P(hv, box(0.045, 0.045, 0.78), M.cyan, 0, 0.13, 0.02);                                       // bioluminescent spine stripe
  // Classic twin curved manta cephalic intake lobes + frontal resonance mouth
  for (const sx of [-1, 1]) {
    P(hv, cone(0.085, 0.42, 5), M.pelagic, sx * 0.20, -0.01, 0.56, HALF, -sx * 0.22, 0, 0.65, 1.0, 0.42);
    P(hv, box(0.024, 0.024, 0.34), M.glow, sx * 0.17, 0.01, 0.54, 0, -sx * 0.22, 0);
  }
  P(hv, sph(0.08, 7, 5), M.core, 0, -0.02, 0.48);
  const head = piv('unitHead', hv, 0, 0.08, 0.38);
  for (const sx of [-0.14, 0.14]) P(head, sph(0.032, 6, 4), M.glow, sx, 0.01, 0.06);
  // Wide undulating pelagic wings (wingL & wingR pivots for sinusoidal wing-wave!)
  for (const [sx, nm] of [[-1, 'wingL'], [1, 'wingR']]) {
    const wg = piv(nm, hv, sx * 0.24, 0.0, 0.06);
    // Inner sculpted pelagic wing shoulder + pearl leading spar
    P(wg, cone(0.36, 0.62, 4), M.pelagic, sx * 0.28, 0.0, -0.04, 0, Math.PI / 4, -sx * HALF, 0.32, 1.0, 1.35);
    seg(wg, [0, 0.02, 0.18], [sx * 0.88, 0.02, -0.18], 0.030, M.pearl);
    // Outer translucent bioluminescent cyan wingtips
    P(wg, cone(0.32, 0.72, 4), M.fin, sx * 0.72, 0.0, -0.14, 0, Math.PI / 4, -sx * HALF, 0.16, 1.0, 1.22);
    seg(wg, [sx * 0.30, 0.02, 0.08], [sx * 1.04, 0.02, -0.26], 0.018, M.glow);
    P(wg, sph(0.042, 6, 4), M.core, sx * 1.04, 0.02, -0.26);
    P(wg, sph(0.036, 6, 4), M.cyan, sx * 0.56, 0.04, -0.04);
  }
  // Trailing energy filaments & whip tail (tail pivot)
  const tl = piv('tail', hv, 0, -0.01, -0.48);
  P(tl, cone(0.055, 0.88, 5), M.indigo, 0, 0, -0.44, -HALF);
  for (const [fx, fy, len] of [[0, 0.02, 0.96], [-0.14, -0.02, 0.78], [0.14, -0.02, 0.78]]) {
    seg(tl, [fx * 0.6, fy, 0], [fx * 1.35, fy - 0.06, -len], 0.016, M.fin);
    P(tl, sph(0.032, 6, 4), M.glow, fx * 1.35, fy - 0.06, -len);
  }
  mz(hv, 0, -0.02, 0.64);
  return g;
};

// 5.2 Abyss Siren: floating deep-sea jellyfish/tuning-bell organism with pulsing cyan acoustic core & dangling resonant tendrils
B.abyss_siren = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 1.42, 0);
  // Pulsing translucent jellyfish / tuning-bell dome (sac pivot)
  const sac = piv('sac', hv, 0, 0.06, 0);
  P(sac, hemi(0.48, 12, 7), M.bell, 0, 0.02, 0, 0, 0, 0, 1.06, 0.92, 1.06);           // translucent jellyfish canopy
  P(sac, lathe([[0.52, -0.08], [0.49, 0.02], [0.42, 0.14]], 12), M.bell);             // scalloped lower bell skirt
  P(sac, hemi(0.30, 10, 5), M.indigo, 0, 0.22, 0, 0, 0, 0, 1.02, 0.76, 1.02);         // deep abyssal crown cap
  P(sac, tor(0.49, 0.026, null, 4, 18), M.cyan, 0, 0.0, 0, HALF);                     // glowing bell lip ring
  P(sac, tor(0.30, 0.024, null, 4, 16), M.pearl, 0, 0.24, 0, HALF);                   // nacreous tuning-bell collar
  P(sac, cone(0.08, 0.34, 6), M.pearl, 0, 0.56, 0);                                   // dorsal acoustic spire
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU;
    seg(sac, [Math.cos(a) * 0.24, 0.28, Math.sin(a) * 0.24], [Math.cos(a) * 0.47, 0.01, Math.sin(a) * 0.47], 0.018, M.glow);
  }
  for (const sx of [-1, 1]) {
    P(sac, box(0.04, 0.34, 0.14), M.pearl, sx * 0.34, 0.32, -0.04, -0.18, 0, -sx * 0.48); // acoustic tuning-ear fins
  }
  // Pulsing cyan acoustic core + rotating harmonic tuning rings (spin pivot)
  const sp = piv('spin', hv, 0, -0.06, 0);
  P(sp, oct(0.15), M.core, 0, 0, 0, 0, 0, 0, 0.92, 1.45, 0.92);
  P(sp, tor(0.28, 0.020, null, 4, 16), M.cyan, 0, 0, 0, 0.52, 0, 0);
  P(sp, tor(0.22, 0.016, null, 4, 14), M.pearl, 0, 0, 0, -0.52, HALF, 0);
  // Dangling resonant tendrils (tentacles pivot)
  const tent = piv('tentacles', hv, 0, -0.12, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.25, r0 = i % 2 === 0 ? 0.14 : 0.30;
    const len = i % 2 === 0 ? 0.92 : 0.70;
    const x0 = Math.cos(a) * r0, z0 = Math.sin(a) * r0;
    const xm = x0 * 1.18, ym = -len * 0.52, zm = z0 * 1.18;
    const xe = x0 * 0.92, ye = -len, ze = z0 * 0.92;
    seg(tent, [x0, 0, z0], [xm, ym, zm], 0.022, i % 2 === 0 ? M.teal : M.indigo);
    seg(tent, [xm, ym, zm], [xe, ye, ze], 0.016, M.fin);
    P(tent, sph(0.038, 6, 4), M.glow, xe, ye - 0.02, ze);
  }
  const head = piv('unitHead', hv, 0, 0.14, 0.42);
  P(head, tor(0.085, 0.018, null, 4, 12), M.glow, 0, 0, 0);
  P(head, sph(0.045, 6, 4), M.core, 0, 0, 0.02);
  mz(hv, 0, -0.06, 0.44);
  return g;
};

// 5.3 Abyss Shell: armored nautilus/bivalve bastion with twin hinged pearl-indigo shell halves
//     that visibly CLOSE (invulnerable) and OPEN (exposing glowing cyan firing vents) via unit.shellClosed!
B.abyss_shell = M => {
  const g = new THREE.Group();
  const hv = piv('hover', g, 0, 0.88, 0);
  // Heavy abyssal ventral anchor pedestal & rear nautilus spiral keel
  P(hv, cone(0.36, 0.52, 8), M.abyss, 0, -0.44, -0.02, Math.PI);
  P(hv, tor(0.34, 0.036, null, 4, 16), M.indigo, 0, -0.22, -0.02, HALF);
  P(hv, sph(0.34, 10, 7), M.indigo, 0, 0.08, -0.34, 0, 0, 0, 0.92, 1.06, 0.95);        // rear nautilus coil housing
  P(hv, tor(0.28, 0.055, null, 5, 14), M.nacre, 0, 0.14, -0.38, 0, HALF, 0);           // spiral dorsal nautilus crest
  for (let i = 0; i < 4; i++) {
    const a = -0.7 + i * 0.48;
    P(hv, cone(0.048, 0.22, 4), M.pearl, 0, 0.16 + Math.cos(a) * 0.34, -0.38 + Math.sin(a) * 0.34, a - 0.35);
  }
  // Inner exposed glowing cyan firing-vent chamber (revealed dramatically when shellL/shellR swing open!)
  const sac = piv('sac', hv, 0, 0.04, 0.14);
  P(sac, oct(0.20), M.core, 0, 0.0, 0.02, 0, 0, 0, 0.96, 1.25, 0.96);                  // central cyan core hearth
  P(sac, sph(0.28, 9, 6), M.bell, 0, 0.0, 0.04);                                       // radiant translucent cyan aura
  // 3 forward-pointing glowing cyan firing vent emitters
  for (const [vx, vy, vz, vr] of [[0, 0.02, 0.24, 0.095], [-0.15, -0.04, 0.18, 0.068], [0.15, -0.04, 0.18, 0.068]]) {
    P(sac, cyl(vr * 0.85, vr * 1.15, 0.22, 7), M.teal, vx, vy, vz, HALF);
    P(sac, tor(vr, 0.020, null, 4, 12), M.glow, vx, vy, vz + 0.11);
    P(sac, sph(vr * 0.65, 6, 4), M.core, vx, vy, vz + 0.10);
  }
  const head = piv('unitHead', hv, 0, 0.26, 0.16);
  for (const sx of [-0.08, 0.08]) P(head, sph(0.032, 6, 4), M.glow, sx, 0, 0.06);
  // Twin hinged pearl-indigo bivalve shell halves (hinged at rear seam z = -0.26; swing wide open laterally!)
  for (const [sx, nm] of [[-1, 'shellL'], [1, 'shellR']]) {
    const sh = piv(nm, hv, sx * 0.14, 0.04, -0.26);
    // Outer curved armored pearl-indigo shell valve (flat cavity inward, convex dome outward)
    P(sh, hemi(0.50, 10, 6), M.pearl, -sx * 0.11, 0, 0.36, 0, 0, -sx * HALF, 1.02, 0.78, 1.14);
    // Deep indigo fluted armor over-plate & ridge bands
    P(sh, hemi(0.45, 9, 5), M.indigo, -sx * 0.08, 0.04, 0.34, 0, 0, -sx * HALF, 0.92, 0.82, 1.04);
    for (const dy of [-0.18, 0.0, 0.18]) {
      P(sh, tor(0.44, 0.034, Math.PI, 4, 12), M.nacre, -sx * 0.10, dy, 0.36, HALF + dy * 0.45, 0, sx < 0 ? HALF : -HALF);
    }
    // Scalloped nacreous front clasp lip + armored shoulder boss + subtle teal rim vein
    P(sh, box(0.055, 0.68, 0.09), M.nacre, -sx * 0.11, 0, 0.84, 0, 0, 0);
    P(sh, box(0.028, 0.56, 0.03), M.teal, -sx * 0.08, 0, 0.87, 0, 0, 0);
    P(sh, cone(0.085, 0.24, 5), M.pelagic, sx * 0.32, 0.04, 0.36, 0, 0, -sx * HALF);
  }
  mz(hv, 0, 0.04, 0.58);
  return g;
};

// ================================================================ API metadata & factory
let IDX = null;
function index() {
  if (IDX) return IDX;
  const FR = typeof SNS !== 'undefined' && SNS.FACTION_ROSTER;
  if (!FR) return {};
  IDX = {};
  for (const fac in FR) for (const role in FR[fac]) {
    const e = FR[fac][role];
    if (e && e.mesh) IDX[e.mesh] = { fac, role, fx: e.fx || 'void', swing: e.swing || null, name: e.name };
  }
  return IDX;
}
function has(type) { return !!B[normType(type)]; }
function info(type) {
  const k = normType(type), ix = index();
  const base = ix[type] || ix[k] || META[k];
  if (base) return { ...base, type: k };
  return B[k] ? { fac: facOf(k), role: '', fx: 'void', swing: null, name: k, type: k } : null;
}
function swing(type) { const i = info(type); return (i && i.swing) || 'blade'; }
function build(type, K) {
  const k = normType(type);
  const fn = B[k];
  if (!fn) throw new Error('AlienUnits: unknown alien type "' + type + '"');
  const fac = facOf(k);
  const g = fn(mats(fac, K), K);
  g.userData.alien = fac;
  g.userData.alienType = k;
  g.userData.al = info(k);
  return g;
}
function col(fac) { return FX[normFac(fac)] || null; }

// ================================================================ Articulated animation & collapse
function getAnimState(mesh) {
  const ud = mesh.userData || (mesh.userData = {});
  if (ud._alAnim) return ud._alAnim;
  let ch0 = null;
  if (mesh.children) {
    for (let i = 0; i < mesh.children.length; i++) {
      const c = mesh.children[i];
      if (c && !c.isMesh && c.userData && c.userData.alien) { ch0 = c; break; }
    }
  }
  const wrapped = !!ch0;
  const inner = ch0 || mesh;
  const hv = mesh.getObjectByName ? mesh.getObjectByName('hover') : null;
  const sp = mesh.getObjectByName ? mesh.getObjectByName('spin') : null;
  const sp2 = mesh.getObjectByName ? mesh.getObjectByName('spin2') : null;
  const sac = mesh.getObjectByName ? mesh.getObjectByName('sac') : null;
  const shd = mesh.getObjectByName ? mesh.getObjectByName('shield') : null;
  const rail = mesh.getObjectByName ? mesh.getObjectByName('rail') : null;
  const head = mesh.getObjectByName ? mesh.getObjectByName('unitHead') : null;
  const ll = mesh.getObjectByName ? mesh.getObjectByName('leftLeg') : null;
  const rl = mesh.getObjectByName ? mesh.getObjectByName('rightLeg') : null;
  const wa = mesh.getObjectByName ? mesh.getObjectByName('weaponArm') : null;
  const la = mesh.getObjectByName ? mesh.getObjectByName('leftArm') : null;
  const jawL = mesh.getObjectByName ? mesh.getObjectByName('jawL') : null;
  const jawR = mesh.getObjectByName ? mesh.getObjectByName('jawR') : null;
  const wingL = mesh.getObjectByName ? mesh.getObjectByName('wingL') : null;
  const wingR = mesh.getObjectByName ? mesh.getObjectByName('wingR') : null;
  const carapace = mesh.getObjectByName ? mesh.getObjectByName('carapace') : null;
  const shellL = mesh.getObjectByName ? mesh.getObjectByName('shellL') : null;
  const shellR = mesh.getObjectByName ? mesh.getObjectByName('shellR') : null;
  const tail = mesh.getObjectByName ? mesh.getObjectByName('tail') : null;
  const tentacles = mesh.getObjectByName ? mesh.getObjectByName('tentacles') : null;
  const transMeshes = [];
  if (mesh.traverse) {
    mesh.traverse(o => {
      if (o.isMesh && !(o.userData && o.userData.unitPart) && o.material && o.material.transparent) transMeshes.push(o);
    });
  }
  const st = {
    wrapped, inner,
    iSx: inner.scale.x || 1, iSy: inner.scale.y || 1, iSz: inner.scale.z || 1,
    ox: 0, oy: 0, oz: 0, orx: 0, ory: 0, orz: 0,
    hv, hvY0: hv ? hv.position.y : 0,
    sp, sp2,
    sac,
    shd, shdZ0: shd ? shd.position.z : 0, shdRy0: shd ? shd.rotation.y : 0,
    rail, railZ0: rail ? rail.position.z : 0,
    head, headY0: head ? head.position.y : 0,
    ll, rl, wa, la,
    jawL, jawR, wingL, wingR, carapace, shellL, shellR, tail, tentacles,
    shellOpen: null,
    transMeshes, phaseCloned: false,
    ph: Math.random() * TAU,
    toppleDir: Math.random() < 0.5 ? -1 : 1,
    wasDying: false,
  };
  ud._alAnim = st;
  return st;
}

// Applies local offset cleanly: direct set when wrapped inside makeUnitMesh(), delta-safe when raw build() group
function setInnerPose(st, x, y, z, rx, ry, rz, sx, sy, sz) {
  const inner = st.inner;
  if (st.wrapped) {
    inner.position.set(x, y, z);
    inner.rotation.set(rx, ry, rz);
  } else {
    inner.position.x += x - st.ox;
    inner.position.y += y - st.oy;
    inner.position.z += z - st.oz;
    inner.rotation.x += rx - st.orx;
    inner.rotation.y += ry - st.ory;
    inner.rotation.z += rz - st.orz;
  }
  st.ox = x; st.oy = y; st.oz = z;
  st.orx = rx; st.ory = ry; st.orz = rz;
  inner.scale.set(st.iSx * sx, st.iSy * sy, st.iSz * sz);
}

function resolveMeta(mesh, unit) {
  const ud = mesh.userData || {};
  const ch0 = mesh.children && mesh.children[0];
  const rawType = (unit && (unit.type || unit.mesh)) || ud.mt || ud.alienType || (ch0 && ch0.userData && ch0.userData.alienType) || '';
  const canon = normType(rawType);
  const al = ud.al || (ch0 && ch0.userData && ch0.userData.al) || (canon ? info(canon) : null);
  const fac = (al && normFac(al.fac)) || normFac(unit && unit.faction) || facOf(canon) || normFac(ud.alien) || 'null';
  return { fac, type: canon || (al && al.type) || '', role: (al && al.role) || (unit && unit.kind) || '' };
}

function setPhaseOpacity(st, opacity) {
  if (!st.transMeshes.length) return;
  if (!st.phaseCloned) {
    for (let i = 0; i < st.transMeshes.length; i++) {
      const m = st.transMeshes[i];
      if (m.material && typeof m.material.clone === 'function') {
        m.material = m.material.clone();
        m.userData._alBaseOp = m.material.opacity;
      }
    }
    st.phaseCloned = true;
  }
  for (let i = 0; i < st.transMeshes.length; i++) {
    const m = st.transMeshes[i];
    if (m.material) m.material.opacity = Math.max(0.08, Math.min(0.95, opacity));
  }
}

function applyCollapse(st, fac, dieT, dt) {
  st.wasDying = true;
  if (fac === 'mycelia') {
    // Organic topple + fungal wilt + spore-sac deflation
    const k = Math.min(1, dieT / 0.54), e = k * k * (3 - 2 * k);
    setInnerPose(
      st,
      0, -0.16 * e - (dieT > 0.95 ? (dieT - 0.95) * 0.65 : 0), 0,
      e * 1.12, 0, st.toppleDir * e * 0.44,
      1 + 0.24 * e, Math.max(0.16, 1 - 0.74 * e), 1 + 0.24 * e
    );
    if (st.sac) st.sac.scale.setScalar(Math.max(0.15, 1 - 0.85 * e));
    return dieT > 1.85;
  }
  if (fac === 'archon') {
    // Crystalline shatter-sink: brief resonant surge, then faceted fracture collapse downward
    if (st.sp) st.sp.rotation.y += dt * 9.5;
    if (st.sp2) st.sp2.rotation.z -= dt * 8.0;
    if (dieT < 0.15) {
      const k = dieT / 0.15;
      setInnerPose(st, 0, 0.14 * k, 0, 0, k * 0.5, Math.sin(dieT * 90) * 0.08, 1 - 0.06 * k, 1 + 0.20 * k, 1 - 0.06 * k);
    } else {
      const k = Math.min(1, (dieT - 0.15) / 0.40), e = k * k;
      setInnerPose(
        st,
        0, 0.14 * (1 - k) - 0.42 * e, 0,
        0.18 * e, 0.5 + k * 2.6, st.toppleDir * 0.34 * e,
        Math.max(0.05, 0.94 - 0.88 * e), Math.max(0.04, 1.20 - 1.14 * k), Math.max(0.05, 0.94 - 0.88 * e)
      );
    }
    return dieT > 0.56;
  }
  if (fac === 'vex') {
    // Molten shatter-curl collapse: violent chitin shudder, then curl-inward shatter into glowing slag
    if (dieT < 0.18) {
      const k = dieT / 0.18, sh = Math.sin(dieT * 145 + st.ph * 9);
      setInnerPose(st, sh * 0.06, 0.05 * k, 0, -0.18 * k, sh * 0.10, sh * 0.14, 1 + 0.10 * k, 1 - 0.12 * k, 1 + 0.08 * k);
      if (st.jawL) st.jawL.rotation.y = 0.22 * k;
      if (st.jawR) st.jawR.rotation.y = -0.22 * k;
      if (st.wingL) st.wingL.rotation.z = -0.35 + sh * 0.25;
      if (st.wingR) st.wingR.rotation.z = 0.35 - sh * 0.25;
    } else {
      const k = Math.min(1, (dieT - 0.18) / 0.48), e = k * k;
      setInnerPose(
        st,
        0, -0.34 * e, 0,
        1.28 * e, st.toppleDir * 0.42 * e, st.toppleDir * 0.58 * e,
        Math.max(0.18, 1.10 - 0.72 * e), Math.max(0.12, 0.88 - 0.74 * e), Math.max(0.18, 1.08 - 0.74 * e)
      );
      if (st.sac) st.sac.scale.setScalar(Math.max(0.14, 1.15 - 1.0 * e));
      if (st.carapace) st.carapace.rotation.x = 0.68 * e;
      if (st.wingL) st.wingL.rotation.z = -0.85 * e;
      if (st.wingR) st.wingR.rotation.z = 0.85 * e;
    }
    return dieT > 0.68;
  }
  if (fac === 'abyssal') {
    // Bioluminescent fade-sink collapse: graceful pelagic drift downward as glow fades into abyssal mist
    const k = Math.min(1, dieT / 0.74), e = k * k * (3 - 2 * k);
    setInnerPose(
      st,
      Math.sin(dieT * 5.2 + st.ph) * 0.07 * (1 - e), -0.58 * e, 0,
      0.34 * e, st.toppleDir * 0.38 * e, st.toppleDir * 0.44 * e,
      Math.max(0.24, 1 - 0.62 * e), Math.max(0.20, 1 - 0.68 * e), Math.max(0.24, 1 - 0.62 * e)
    );
    if (st.wingL) st.wingL.rotation.z = -0.55 * e;
    if (st.wingR) st.wingR.rotation.z = 0.55 * e;
    if (st.shellL) st.shellL.rotation.y = -0.52 * e;
    if (st.shellR) st.shellR.rotation.y = 0.52 * e;
    if (st.sac) st.sac.scale.setScalar(Math.max(0.22, 1 - 0.75 * e));
    if (st.transMeshes.length) setPhaseOpacity(st, Math.max(0.08, 0.68 * (1 - e)));
    return dieT > 0.78;
  }
  // Null: eerie glitch collapse (phase snap jitter -> razor-thin scanline fold)
  if (dieT < 0.22) {
    const j = Math.sin(dieT * 185 + st.ph * 17);
    const j2 = Math.cos(dieT * 230 + st.ph * 11);
    setInnerPose(st, j * 0.18, 0, j2 * 0.18, 0, j * 0.28, j2 * 0.20, 1 + Math.abs(j) * 0.24, 1 - Math.abs(j2) * 0.18, 1);
  } else {
    const k = Math.min(1, (dieT - 0.22) / 0.18);
    setInnerPose(st, 0, 0.06 * (1 - k), 0, 0, 0, 0, 1 + 0.92 * k, Math.max(0.02, 1 - 0.98 * k), Math.max(0.06, 1 - 0.88 * k));
  }
  return dieT > 0.42;
}

function resetInner(st) {
  setInnerPose(st, 0, 0, 0, 0, 0, 0, 1, 1, 1);
  if (st.sac) st.sac.scale.set(1, 1, 1);
  if (st.carapace) st.carapace.rotation.set(0, 0, 0);
  if (st.jawL) st.jawL.rotation.set(0, 0, 0);
  if (st.jawR) st.jawR.rotation.set(0, 0, 0);
  if (st.wingL) st.wingL.rotation.set(0, 0, 0);
  if (st.wingR) st.wingR.rotation.set(0, 0, 0);
  if (st.shellL) st.shellL.rotation.set(0, 0, 0);
  if (st.shellR) st.shellR.rotation.set(0, 0, 0);
  if (st.tail) st.tail.rotation.set(0, 0, 0);
  if (st.tentacles) st.tentacles.rotation.set(0, 0, 0);
  if (st.phaseCloned) {
    for (let i = 0; i < st.transMeshes.length; i++) {
      const m = st.transMeshes[i];
      if (m.material && m.userData && m.userData._alBaseOp != null) m.material.opacity = m.userData._alBaseOp;
    }
  }
  st.shellOpen = null;
  st.wasDying = false;
}

// Public articulated animation & death collapse driver: safe for both world3d.js wrapped meshes and raw build() groups.
function animateAlien(mesh, unit, dt, t) {
  if (!mesh) return;
  const u = unit || {};
  const ddt = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0.016;
  const tt = Number.isFinite(t) ? t : 0;
  const st = getAnimState(mesh);
  const meta = resolveMeta(mesh, u);
  const fac = meta.fac, type = meta.type;

  const dieT = u.dieT != null ? u.dieT : (mesh.userData && mesh.userData.dieT != null ? mesh.userData.dieT : null);
  if (dieT != null) {
    applyCollapse(st, fac, dieT, ddt);
    return;
  }
  if (st.wasDying) resetInner(st);

  const ph = st.ph;
  const moving = !!u.moving;
  const stunned = (u.stunT || 0) > 0;
  const recoil = Math.max((mesh.userData && mesh.userData.recoil) || 0, u.recoil || 0, u.atkAnim || 0);
  const swingT = u.swingT || 0;
  const hpFrac = (u.maxHp > 0 && u.hp != null) ? Math.max(0, Math.min(1, u.hp / u.maxHp)) : 1;
  const mending = !!u.mendId;
  const hitFlash = (u.hitFlash || 0) > 0;
  let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1;

  if (fac === 'mycelia') {
    // Organic breathing sac pulse (faster on damaged Burlguard gestation pods & active Knitter)
    if (st.sac) {
      const rate = type === 'br_burl' ? (3.2 + (1 - hpFrac) * 5.2) : type === 'br_sporeling' ? 7.5 : (mending ? 5.6 : 3.0);
      const amp = type === 'br_burl' ? (0.08 + (1 - hpFrac) * 0.08) : (type === 'br_tangle' ? 0.10 + recoil * 0.16 : 0.075);
      const breath = Math.sin(tt * rate + ph);
      st.sac.scale.set(1 + breath * amp, 1 - breath * amp * 0.6 + recoil * 0.10, 1 + breath * amp);
    }
    if (st.hv) {
      st.hv.position.y = st.hvY0 + Math.sin(tt * 2.6 + ph) * 0.085;
      st.hv.rotation.z = Math.sin(tt * 1.9 + ph) * 0.06;
      st.hv.rotation.x = moving ? 0.14 : (mending ? 0.10 : 0);
    }
    if (type === 'br_sickle') {
      // Predatory sickle lunge pitch
      const hasRig = !!(mesh.userData && mesh.userData.rig);
      rx = (moving ? (hasRig ? 0.12 : 0.22) : 0.06) + Math.min(hasRig ? 0.16 : 0.30, recoil * 0.24 + (swingT > 0 ? 0.18 : 0));
      py = moving ? Math.abs(Math.sin(tt * 9.5 + ph)) * 0.07 : 0;
    } else if (type === 'br_tangle') {
      // Mortar recoil squat
      const sq = Math.min(0.28, recoil * 0.26);
      sx = 1 + sq * 0.55; sy = 1 - sq; sz = 1 + sq * 0.55;
    } else if (type === 'br_sporeling') {
      // Twitchy rapid tripod skitter
      const skRate = moving ? 19.0 : 9.0;
      const sk = Math.sin(tt * skRate + ph);
      if (st.ll && st.rl && !stunned) {
        st.ll.rotation.x = sk * (moving ? 0.68 : 0.14);
        st.rl.rotation.x = -sk * (moving ? 0.68 : 0.14);
      }
      rz = sk * (moving ? 0.14 : 0.04);
      py = moving ? Math.abs(sk) * 0.055 : 0;
      if (st.head) st.head.rotation.y = Math.sin(tt * 13.0 + ph * 2) * 0.24;
    } else if (type === 'br_spitcap') {
      rx = 0.06 + recoil * 0.18 + Math.sin(tt * 2.8 + ph) * 0.03;
    } else if (type === 'br_needle') {
      rz = Math.sin(tt * 1.7 + ph) * 0.035;
      if (st.rail) st.rail.position.z = st.railZ0 - recoil * 0.18;
    }
    setInnerPose(st, px, py, pz, rx, ry, rz, sx, sy, sz);
    return;
  }

  if (fac === 'archon') {
    // Smooth levitation bob
    if (st.hv) {
      st.hv.position.y = st.hvY0 + Math.sin(tt * 2.4 + ph) * 0.085 + Math.sin(tt * 4.8 + ph) * 0.015;
      st.hv.rotation.x = moving ? 0.10 : 0;
    }
    // Rotating focusing rings / halos / octahedron
    const spinBoost = (mending ? 2.4 : 1.0) + recoil * 3.0;
    if (st.sp) {
      st.sp.rotation.y += ddt * 1.9 * spinBoost;
      if (type === 'sy_gnomon') st.sp.rotation.x += ddt * 0.65 * spinBoost;
    }
    if (st.sp2) {
      st.sp2.rotation.y -= ddt * 1.45 * spinBoost;
      st.sp2.rotation.z += ddt * 0.9 * spinBoost;
    }
    // Aegis crystal pavise shield brace
    if (st.shd) {
      const b = Math.min(1, (hitFlash ? 1.0 : 0) + recoil * 0.7 + (moving ? 0.35 : 0));
      st.shd.position.z = st.shdZ0 + b * 0.10;
      st.shd.rotation.y = st.shdRy0 - b * 0.26;
    }
    // Glaive slash follow-through (when standalone / not already rigged by world3d meleeRig)
    if (type === 'sy_censor') {
      const slash = Math.min(1, recoil + (swingT > 0 ? Math.sin(Math.min(1, swingT) * Math.PI) : 0));
      rx = (moving ? 0.12 : 0.04) + slash * 0.10;
      if (!(mesh.userData && mesh.userData.rig)) {
        ry = Math.sin(slash * Math.PI) * 0.42;
        if (st.wa) st.wa.rotation.x = -0.35 + slash * 1.15;
        if (st.la) st.la.rotation.x = -0.25 - slash * 0.55;
      }
    }
    if (type === 'sy_intoner' && recoil > 0.02) {
      rz = Math.sin(tt * 55) * 0.04 * recoil;
    }
    setInnerPose(st, px, py, pz, rx, ry, rz, sx, sy, sz);
    return;
  }

  if (fac === 'vex') {
    // Frantic insectoid mandible snap (burrower, spitter, queen)
    if (st.jawL && st.jawR) {
      const snapRate = (moving || recoil > 0.05 || swingT > 0) ? 18.0 : 9.5;
      const snap = Math.pow(0.5 + 0.5 * Math.sin(tt * snapRate + ph), 3) + Math.min(0.45, recoil * 0.40);
      st.jawL.rotation.y = -0.05 - snap * 0.44;
      st.jawR.rotation.y =  0.05 + snap * 0.44;
    }
    // Chitin skitter stride across insectoid leg pivots
    if (st.ll && st.rl && !stunned) {
      const skRate = type === 'vex_burrower' ? 20.0 : type === 'vex_queen' ? 10.5 : 14.5;
      const skAmp = moving ? (type === 'vex_burrower' ? 0.62 : 0.44) : 0.05;
      const sk = Math.sin(tt * skRate + ph);
      st.ll.rotation.x = sk * skAmp;
      st.rl.rotation.x = -sk * skAmp;
      if (moving) {
        rz = sk * (type === 'vex_burrower' ? 0.11 : 0.05);
        py = Math.abs(sk) * (type === 'vex_burrower' ? 0.05 : 0.035);
      }
    }
    if (type === 'vex_burrower') {
      const hasRig = !!(mesh.userData && mesh.userData.rig);
      rx = (moving ? 0.10 : 0.04) + Math.min(0.28, recoil * 0.24 + (swingT > 0 ? 0.18 : 0));
      if (!hasRig && st.wa && st.la) {
        const dig = Math.sin(tt * (moving ? 18.0 : 8.0) + ph) * (moving ? 0.36 : 0.10) + recoil * 0.55;
        st.wa.rotation.x = -0.18 + dig;
        st.la.rotation.x = -0.18 - dig * 0.7;
      }
      if (st.head) st.head.rotation.y = Math.sin(tt * 14.0 + ph * 2) * (moving ? 0.16 : 0.08);
    } else if (type === 'vex_spitter') {
      // Bloated molten acid mortar sac throb + heavy firing recoil squat
      if (st.sac) {
        const throb = Math.sin(tt * (4.6 + recoil * 6.0) + ph);
        const amp = 0.095 + recoil * 0.15;
        st.sac.scale.set(1 + throb * amp, 1 - throb * amp * 0.55 + recoil * 0.18, 1 + throb * amp);
      }
      const sq = Math.min(0.26, recoil * 0.24);
      sx = 1 + sq * 0.50; sy = 1 - sq; sz = 1 + sq * 0.50;
      rx = 0.04 - recoil * 0.16;
    } else if (type === 'vex_ram') {
      // Rolling curled-carapace pitch & battering charge lunge
      const lunge = Math.min(0.45, recoil * 0.42 + (swingT > 0 ? 0.30 : 0));
      if (st.carapace) {
        st.carapace.rotation.x = (moving ? 0.28 + Math.sin(tt * 11.0 + ph) * 0.16 : 0.06 + Math.sin(tt * 3.2 + ph) * 0.04) + lunge;
      }
      pz = (moving ? 0.08 : 0) + lunge * 0.28;
      rx = (moving ? 0.12 : 0.03) + lunge * 0.18;
    } else if (type === 'vex_queen') {
      // High-frequency ember wing buzz + pulsing dorsal egg-sacs + matriarch heave
      if (st.wingL && st.wingR) {
        const buzz = Math.sin(tt * 46.0 + ph) * 0.26 + Math.sin(tt * 17.0 + ph) * 0.08;
        st.wingL.rotation.z = 0.16 + buzz;
        st.wingR.rotation.z = -0.16 - buzz;
        st.wingL.rotation.y = -0.12 + buzz * 0.35;
        st.wingR.rotation.y =  0.12 - buzz * 0.35;
      }
      if (st.sac) {
        const rate = 3.6 + (1 - hpFrac) * 4.8 + recoil * 3.0;
        const pulse = Math.sin(tt * rate + ph) * (0.085 + (1 - hpFrac) * 0.065);
        st.sac.scale.set(1 + pulse, 1 - pulse * 0.45 + recoil * 0.12, 1 + pulse);
      }
      py += Math.sin(tt * 2.8 + ph) * 0.045;
      rx = (moving ? 0.08 : 0.02) + recoil * 0.12;
    }
    setInnerPose(st, px, py, pz, rx, ry, rz, sx, sy, sz);
    return;
  }

  if (fac === 'abyssal') {
    if (type === 'abyss_manta') {
      // Graceful hovering pelagic glide + undulating bioluminescent wing-wave + trailing filaments
      if (st.hv) {
        st.hv.position.y = st.hvY0 + Math.sin(tt * 2.3 + ph) * 0.12;
        st.hv.rotation.z = Math.sin(tt * 1.6 + ph) * 0.09;
        st.hv.rotation.x = (moving ? 0.12 : 0.02) - recoil * 0.14;
      }
      const flapRate = moving ? 5.2 : 3.6;
      const wave = Math.sin(tt * flapRate + ph);
      const lag = Math.sin(tt * flapRate + ph - 0.72);
      if (st.wingL && st.wingR) {
        st.wingL.rotation.z =  0.06 + wave * 0.34;
        st.wingR.rotation.z = -0.06 - wave * 0.34;
        st.wingL.rotation.x = lag * 0.14;
        st.wingR.rotation.x = lag * 0.14;
      }
      if (st.tail) {
        st.tail.rotation.x = -0.06 + lag * 0.22;
        st.tail.rotation.y = Math.sin(tt * 3.1 + ph) * 0.18;
      }
    } else if (type === 'abyss_siren') {
      // Deep-sea jellyfish propulsion hover + pulsing acoustic bell + dangling resonant tendrils
      const pulse = Math.sin(tt * 3.8 + ph);
      if (st.hv) {
        st.hv.position.y = st.hvY0 + Math.sin(tt * 2.5 + ph - 0.5) * 0.11;
        st.hv.rotation.x = moving ? 0.14 : 0;
        st.hv.rotation.z = Math.sin(tt * 1.8 + ph) * 0.06;
      }
      if (st.sac) {
        const amp = 0.11 + recoil * 0.18;
        st.sac.scale.set(1 + pulse * amp, 1 - pulse * amp * 0.82 - recoil * 0.10, 1 + pulse * amp);
      }
      if (st.sp) {
        st.sp.rotation.y += ddt * (2.2 + recoil * 5.2);
        st.sp.rotation.z = Math.sin(tt * 2.4 + ph) * 0.24;
      }
      if (st.tentacles) {
        st.tentacles.rotation.x = (moving ? -0.26 : 0) + Math.sin(tt * 2.8 + ph - 0.9) * 0.14;
        st.tentacles.rotation.z = Math.cos(tt * 2.1 + ph) * 0.12;
      }
    } else if (type === 'abyss_shell') {
      // Armored bivalve bastion: twin hinged pearl-indigo shells visibly CLOSE (invulnerable) & OPEN (firing vents) via unit.shellClosed!
      const closed = !!u.shellClosed;
      const targetOpen = closed ? 0 : 1;
      if (st.shellOpen == null) st.shellOpen = targetOpen;
      else st.shellOpen += (targetOpen - st.shellOpen) * Math.min(1, ddt * 11.0);
      const open = st.shellOpen;
      if (st.shellL) {
        st.shellL.rotation.y = 0.05 - open * 0.93;
        st.shellL.rotation.z = open * 0.14;
      }
      if (st.shellR) {
        st.shellR.rotation.y = -0.05 + open * 0.93;
        st.shellR.rotation.z = -open * 0.14;
      }
      if (st.sac) {
        const ventScale = 0.56 + open * (0.46 + Math.sin(tt * 5.2 + ph) * 0.08 + recoil * 0.22);
        st.sac.scale.setScalar(ventScale);
      }
      if (st.hv) {
        st.hv.position.y = st.hvY0 - 0.08 * (1 - open) + Math.sin(tt * (closed ? 1.5 : 2.6) + ph) * (closed ? 0.025 : 0.065);
        st.hv.rotation.x = moving ? 0.06 : (-recoil * 0.10 * open);
      }
    } else if (st.hv) {
      st.hv.position.y = st.hvY0 + Math.sin(tt * 2.4 + ph) * 0.09;
    }
    setInnerPose(st, px, py, pz, rx, ry, rz, sx, sy, sz);
    return;
  }

  // The Null
  if (st.hv) st.hv.position.y = st.hvY0 + Math.sin(tt * 2.7 + ph) * 0.08;
  // Counter-rotating hourglass rings (Loopback) & rotating dark-glass aperture blades (Shutter)
  if (st.sp) st.sp.rotation.y += ddt * (type === 'nu_shutter' ? (1.4 + recoil * 3.8) : 2.1);
  if (st.sp2) {
    if (type === 'nu_loop') { st.sp2.rotation.y -= ddt * 2.5; st.sp2.rotation.x += ddt * 0.85; }
    else st.sp2.rotation.y -= ddt * 1.3;
  }
  // Rail-charge pullback (Longwave & Repeater)
  if (st.rail) {
    const charge = u.charge != null ? Math.max(0, Math.min(1, u.charge)) : 0;
    st.rail.position.z = st.railZ0 - Math.max(recoil * 0.22, charge * 0.18);
  }
  // Eerie micro-jitter phase glitch (quantized brief spikes)
  const glitchGate = Math.sin(tt * 3.1 + ph * 5.7) * Math.sin(tt * 7.3 + ph * 2.3);
  if (glitchGate > 0.82) {
    px = Math.sin(tt * 173 + ph * 31) * 0.045;
    pz = Math.cos(tt * 197 + ph * 19) * 0.045;
    if (st.head) st.head.rotation.y = px * 4.2;
  } else if (st.head && !moving) {
    st.head.rotation.y *= 0.85;
  }
  // Cloak / decoy shimmer opacity (modulates only non-merged translucent phase materials, never shared unitMaterials)
  const cloaked = !!(u.cloak || u.cloaked || u.stealthed);
  const isDecoy = !!(u.decoy || u.isDecoy || type === 'nu_decoy');
  if (st.transMeshes.length && (cloaked || isDecoy || type === 'nu_after')) {
    const shimmer = 0.5 + 0.5 * Math.sin(tt * (isDecoy ? 11.5 : 8.5) + ph);
    const op = cloaked ? (0.18 + 0.16 * shimmer) : isDecoy ? (0.34 + 0.22 * shimmer) : (0.52 + 0.18 * shimmer);
    setPhaseOpacity(st, op);
  }
  // Null moves as one: synchronized lockstep stride on the global clock
  if (moving && !stunned && st.ll && st.rl) {
    const sw = Math.sin(tt * 2.4 * (u.speed || 3.6)) * 0.55;
    st.ll.rotation.x = sw;
    st.rl.rotation.x = -sw;
  }
  setInnerPose(st, px, py, pz, rx, ry, rz, sx, sy, sz);
}

// Per-frame hook called by world3d.js for every live alien defender
function tick(dm, d, dt, t, R, K) {
  const ud = dm.userData, al = ud && ud.al;
  if (!al) return;
  animateAlien(dm, d, dt, t);
  if (d && d.moving && !(d.stunT > 0) && K && K.vfxEmit) {
    if (al.fac === 'null' && al.role === 'collector') {
      ud.alTr = (ud.alTr || 0) + dt;
      if (ud.alTr > 0.09) {
        ud.alTr = 0;
        K.vfxEmit({ x: dm.position.x, y: 1.0, z: dm.position.z, life: 0.4, s0: 0.75, s1: 0.3, c0: 0x8b5cf6, c1: 0x1e1036, a: 0.35 });
      }
    } else if (al.fac === 'vex' && al.type === 'vex_ram') {
      ud.alTr = (ud.alTr || 0) + dt;
      if (ud.alTr > 0.12) {
        ud.alTr = 0;
        K.vfxEmit({ x: dm.position.x, y: 0.45, z: dm.position.z, life: 0.35, s0: 0.38, s1: 0.14, c0: 0xfdba74, c1: 0x9a3412, a: 0.55 });
      }
    } else if (al.fac === 'abyssal' && al.type === 'abyss_manta') {
      ud.alTr = (ud.alTr || 0) + dt;
      if (ud.alTr > 0.14) {
        ud.alTr = 0;
        K.vfxEmit({ x: dm.position.x, y: 1.15, z: dm.position.z, life: 0.45, s0: 0.45, s1: 0.16, c0: 0x67e8f9, c1: 0x0e7490, a: 0.38 });
      }
    }
  }
}

// ================================================================ Shots, impacts, and falls (world3d.js kit)
const _q = new THREE.Quaternion(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3();
const _Z = new THREE.Vector3(0, 0, 1);
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };

function shot(sh, al, p1, p2, K) {
  const grp = K.shotGroup(), F = FX[normFac(al && al.fac)];
  if (!grp || !F) return false;
  const prog = 1 - sh.t / sh.maxT, a = 1 - prog;
  _d.subVectors(p2, p1);
  const len = _d.length();
  if (len < 0.05) return true;
  _d.multiplyScalar(1 / len);
  switch (al.fx) {
    case 'spit': {
      const k = Math.min(1, prog / 0.62);
      if (k >= 1) return true;
      _p.copy(p1).lerp(p2, k); _p.y += Math.sin(k * Math.PI) * Math.min(0.8, len * 0.08);
      K.effectMesh(grp, 'Sphere', [0.11, 8, 6], { color: F.core }).position.copy(_p);
      K.effectMesh(grp, 'Sphere', [0.22, 8, 6], { ...ADD, color: F.shot, opacity: 0.5 }).position.copy(_p);
      return true;
    }
    case 'magma': {
      // Vex mortar/queen arcing molten-acid glob with incandescent core & ember droplets
      const k = Math.min(1, prog / 0.66);
      if (k >= 1) return true;
      const arc = Math.min(1.45, len * 0.14);
      _p.copy(p1).lerp(p2, k); _p.y += Math.sin(k * Math.PI) * arc;
      K.effectMesh(grp, 'Sphere', [0.12, 8, 6], { color: F.light }).position.copy(_p);
      K.effectMesh(grp, 'Sphere', [0.24, 8, 6], { ...ADD, color: F.shot, opacity: 0.62 }).position.copy(_p);
      for (let i = 1; i <= 2; i++) {
        const kk = Math.max(0, k - i * 0.08);
        _p2.copy(p1).lerp(p2, kk); _p2.y += Math.sin(kk * Math.PI) * arc;
        K.effectMesh(grp, 'Sphere', [0.09 - i * 0.025, 6, 5], { ...ADD, color: F.thorn, opacity: 0.55 - i * 0.15 }).position.copy(_p2);
      }
      return true;
    }
    case 'pulse': {
      // Abyssal pelagic cyan bioluminescent energy pulse + luminous wake
      const k = Math.min(1, prog / 0.52);
      if (k < 1) {
        _p.copy(p1).lerp(p2, k);
        K.effectMesh(grp, 'Sphere', [0.095, 8, 6], { color: F.light }).position.copy(_p);
        K.effectMesh(grp, 'Sphere', [0.22, 8, 6], { ...ADD, color: F.shot, opacity: 0.65 }).position.copy(_p);
        _p2.copy(p1).lerp(p2, Math.max(0, k - 0.30));
        K.addBolt(grp, _p2, _p, 0.032, F.shot, 0.8);
      }
      K.addBeamMesh(grp, p1, p2, 0.015, F.shot, 0.32 * a);
      return true;
    }
    case 'sonic': {
      // Abyssal Siren expanding concentric cyan acoustic resonance rings
      _q.setFromUnitVectors(_Z, _d);
      const k = Math.min(1, prog / 0.58);
      for (let i = 0; i < 4; i++) {
        const kk = k - i * 0.11;
        if (kk <= 0 || kk >= 1) continue;
        _p.copy(p1).lerp(p2, kk);
        const r = K.effectMesh(grp, 'Torus', [0.18, 0.024, 4, 16], { ...ADD, color: i ? F.shot : F.light, opacity: 0.92 - i * 0.18 });
        r.position.copy(_p); r.quaternion.copy(_q); r.scale.setScalar(1 + kk * 0.95 + i * 0.22);
      }
      K.addBeamMesh(grp, p1, p2, 0.016, F.thorn, 0.38 * a);
      return true;
    }
    case 'thorn': {
      const k = Math.min(1, prog / 0.5);
      if (k < 1) {
        _q.setFromUnitVectors(_UP, _d);
        for (let i = 0; i < 3; i++) {
          const kk = Math.max(0, k - i * 0.1);
          _p.copy(p1).lerp(p2, kk); _p.x += (i - 1) * 0.09 * _d.z; _p.z -= (i - 1) * 0.09 * _d.x;
          const c = K.effectMesh(grp, 'Cone', [0.05, 0.34, 5], { color: F.thorn });
          c.position.copy(_p); c.quaternion.copy(_q);
        }
      }
      K.addBeamMesh(grp, p1, p2, 0.012, F.shot, 0.3 * a);
      return true;
    }
    case 'needle': {
      const k = Math.min(1, prog / 0.4);
      if (k < 1) {
        _q.setFromUnitVectors(_UP, _d);
        _p.copy(p1).lerp(p2, k);
        const n = K.effectMesh(grp, 'Cylinder', [0.018, 0.04, 0.8, 5], { color: F.light });
        n.position.copy(_p).addScaledVector(_d, -0.4); n.quaternion.copy(_q);
      }
      K.addBeamMesh(grp, p1, k < 1 ? _p : p2, 0.03, F.shot, 0.5 * a);
      return true;
    }
    case 'lance': {
      K.addBeamMesh(grp, p1, p2, 0.016 + 0.03 * a, F.shot, 0.9 * a);
      if (prog < 0.4) K.addBolt(grp, p1, p2, 0.03, F.light, 1);
      return true;
    }
    case 'sunbeam': {
      K.addBeamMesh(grp, p1, p2, 0.05 + 0.08 * a, F.shot, 0.85 * a);
      K.addBolt(grp, p1, p2, 0.012 + 0.05 * a, F.light, a);
      const r = K.effectMesh(grp, 'Ring', [0.2 + prog * 0.6, 0.34 + prog * 0.7, 24], { ...ADD, side: THREE.DoubleSide, color: F.shot, opacity: 0.8 * a });
      r.rotation.x = -HALF; r.position.set(p2.x, 0.09, p2.z);
      return true;
    }
    case 'wave': {
      _q.setFromUnitVectors(_Z, _d);
      const k = Math.min(1, prog / 0.5);
      for (let i = 0; i < 4; i++) {
        const kk = k - i * 0.1;
        if (kk <= 0 || kk >= 1) continue;
        _p.copy(p1).lerp(p2, kk);
        const r = K.effectMesh(grp, 'Torus', [0.16, 0.026, 4, 14], { ...ADD, color: i ? F.shot : F.light, opacity: 0.9 - i * 0.18 });
        r.position.copy(_p); r.quaternion.copy(_q); r.scale.setScalar(1 + i * 0.28);
      }
      K.addBeamMesh(grp, p1, p2, 0.018, F.shot, 0.4 * a);
      return true;
    }
    default: {
      const k = Math.min(1, prog / 0.55);
      if (k < 1) {
        _p.copy(p1).lerp(p2, k);
        K.effectMesh(grp, 'Sphere', [0.085, 8, 6], { color: F.core }).position.copy(_p);
        K.effectMesh(grp, 'Sphere', [0.2, 8, 6], { ...ADD, color: F.shot, opacity: 0.6 }).position.copy(_p);
        _p2.copy(p1).lerp(p2, Math.max(0, k - 0.35));
        K.addBolt(grp, _p2, _p, 0.028, F.shot, 0.7);
      }
      K.addBeamMesh(grp, p1, p2, 0.012, F.shot, 0.25 * a);
      return true;
    }
  }
}

function hit(fx, R, K) {
  if (!R || typeof SNS === 'undefined' || !SNS.rosterOf || !SNS.rosterOf(R)) return false;
  const f = normFac(R.faction), F = FX[f];
  if (!F) return false;
  K.vfxHit(fx, F.hit);
  if (f === 'mycelia') {
    for (let i = 0; i < 3; i++) K.vfxEmit({
      x: fx.x, y: 1.0, z: fx.y, vx: (Math.random() - 0.5) * 2.4, vy: 1.1 + Math.random(), vz: (Math.random() - 0.5) * 2.4,
      g: 9, drag: 0.98, life: 0.5, s0: 0.17, s1: 0.06, c0: 0xd9f99d, c1: 0x65a30d, floor: true,
    });
  } else if (f === 'archon') K.vfxRing(fx.x, fx.y, 0.1, 0.75, 0xfde68a, 0.25, 0.8, 1.0);
  else if (f === 'vex') {
    for (let i = 0; i < 3; i++) K.vfxEmit({
      x: fx.x, y: 1.0, z: fx.y, vx: (Math.random() - 0.5) * 2.8, vy: 1.3 + Math.random() * 1.1, vz: (Math.random() - 0.5) * 2.8,
      g: 10, drag: 0.97, life: 0.45, s0: 0.18, s1: 0.06, c0: 0xffedd5, c1: 0xea580c, floor: true,
    });
  } else if (f === 'abyssal') {
    K.vfxRing(fx.x, fx.y, 0.12, 0.85, 0x67e8f9, 0.28, 0.85, 1.0);
    K.vfxEmit({ x: fx.x, y: 1.0, z: fx.y, life: 0.22, s0: 0.85, s1: 0.22, c0: 0xcffafe, c1: 0x06b6d4, a: 0.65 });
  } else K.vfxEmit({ x: fx.x, y: 1.0, z: fx.y, life: 0.18, s0: 0.95, s1: 0.2, c0: 0x2e1065, c1: 0x8b5cf6, a: 0.7 });
  return true;
}

// Fallen alien troop collapse (used by world3d.js tickFallen; shares collapse kinematics with animateAlien)
function fall(o, ud, dt, K) {
  const al = ud && ud.al;
  if (!al) return false;
  const fac = normFac(al.fac) || 'null';
  const x = o.position.x, z = o.position.z;
  if (ud.dieT == null) {
    ud.dieT = 0; ud.alS0 = o.scale.x || 1; ud.alX0 = x; ud.alZ0 = z;
    if (ud.hpbar) ud.hpbar.visible = false;
    if (K && K.unflash) K.unflash(o);
    if (K) {
      if (fac === 'mycelia') {
        for (let i = 0; i < 6; i++) K.vfxEmit({
          smoke: true, x: x + (Math.random() - 0.5) * 0.6, y: 0.6 + Math.random() * 0.6, z: z + (Math.random() - 0.5) * 0.6,
          vx: (Math.random() - 0.5) * 0.6, vy: 0.5, vz: (Math.random() - 0.5) * 0.6, drag: 0.94, life: 1.4,
          s0: 0.4, s1: 1.1, c0: 0xa3c94a, c1: 0x3f5212, a: 0.45,
        });
        K.vfxRise(x, z, 0xd9f99d, 10, 0.6, 1.6);
      } else if (fac === 'archon') {
        K.vfxLight(x, 1.3, z, 0xfde68a, 3, 0.35);
        K.vfxSparks(x, 1.0, z, 0xfde68a, 10, 3.2);
        K.vfxRise(x, z, 0xfff3c4, 14, 0.45, 2.8);
        K.vfxRing(x, z, 0.2, 1.3, 0xfde68a, 0.45, 0.8, 0.1);
      } else if (fac === 'vex') {
        K.vfxLight(x, 1.1, z, 0xf97316, 3.2, 0.38);
        K.vfxSparks(x, 0.9, z, 0xfdba74, 12, 3.6);
        for (let i = 0; i < 5; i++) K.vfxEmit({
          smoke: true, x: x + (Math.random() - 0.5) * 0.55, y: 0.5 + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.55,
          vx: (Math.random() - 0.5) * 0.7, vy: 0.65, vz: (Math.random() - 0.5) * 0.7, drag: 0.93, life: 1.1,
          s0: 0.38, s1: 0.95, c0: 0xf97316, c1: 0x292524, a: 0.5,
        });
        K.vfxRing(x, z, 0.16, 1.25, 0xf97316, 0.36, 0.85, 0.12);
      } else if (fac === 'abyssal') {
        K.vfxLight(x, 1.2, z, 0x22d3ee, 2.8, 0.42);
        K.vfxRing(x, z, 0.18, 1.45, 0x67e8f9, 0.48, 0.85, 0.8);
        K.vfxRise(x, z, 0x67e8f9, 12, 0.5, 2.2);
        K.vfxEmit({ x, y: 1.0, z, life: 0.32, s0: 1.4, s1: 0.35, c0: 0xcffafe, c1: 0x06b6d4, a: 0.7 });
      } else {
        K.vfxRing(x, z, 0.1, 1.2, 0xa78bfa, 0.3, 0.9, 1.0);
        K.vfxEmit({ x, y: 1.0, z, life: 0.2, s0: 1.6, s1: 0.4, c0: 0xe9e3ff, c1: 0x7c3aed, a: 0.8 });
      }
    }
  }
  ud.dieT += dt;
  const st = getAnimState(o);
  const done = applyCollapse(st, fac, ud.dieT, dt);
  if (done) {
    o.visible = false;
    ud.dieT = null;
    resetInner(st);
    o.scale.setScalar(ud.alS0 || 1);
    o.position.set(ud.alX0 || 0, 0, ud.alZ0 || 0);
  }
  return true;
}

const TYPES = Object.freeze(Object.keys(B));
const API = { has, info, swing, build, col, animateAlien, tick, shot, hit, fall, FX, TYPES };
if (typeof window !== 'undefined') window.AlienUnits = API;
if (typeof globalThis !== 'undefined') globalThis.AlienUnits = API;
})();
