// Signal and Static — Active Home-Base Siege Defense v2 (Rulings 262 & 263)
// Standalone, zero-dependency UMD/IIFE module exporting window.SNS_BASEDEF and module.exports.
// Implements:
//  - <1 ms 32x32 plateau navigation grid with BFS/Dijkstra flow-field, open-funnel pathing,
//    100%-sealed breach-target fallback, wall-ignoring tunnel/phase units, and real-time preview.
//  - 4-6 freely movable modular Blast Barricades without mutating permanent buildings.
//  - 4 freely swappable Base Turret roles (autocannon, rail, arc, repair).
//  - Zero-anxiety player-paced siege radar (30-45m cadence or Loud Broadcast bait, indefinite wait,
//    5s crisp prep beat on Live Launch, or quiet Auto-Defend).
//  - Symmetric active defense combat: Scramble Garrisoned Dropships (Move/Flare, Focus, Hold, Retreat, ALL),
//    Lantern Broadcast mirror (spike, blackout, surge, beacon, hijack), HQ Precision Laser,
//    Perimeter Overcharge, Decoy Beacon, Anti-Fodder Enemy Signal Surge (+15% for 8s) with 100%
//    post-siege auto-restore, generous Defense Bounty, zero building/resource loss on defeat,
//    and 1-line Layout Coach diagnosis.

(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SNS_BASEDEF = api;
  }
  if (typeof window !== 'undefined' && window && window !== root) {
    window.SNS_BASEDEF = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants & Tuning Tables
  // ---------------------------------------------------------------------------
  var GRID_SIZE = 32;
  var GRID_CELLS = GRID_SIZE * GRID_SIZE;
  var DEFAULT_PLATEAU_R = 23.0;
  var GRID_MARGIN = 2.5;
  var INF = 1e9;

  var CELL_OPEN = 0;
  var CELL_HQ = 1;
  var CELL_BUILDING = 2;
  var CELL_BARRICADE = 3;

  var FLANK_ORDER = ['north', 'east', 'south', 'west'];
  var FLANK_LABELS = { north: 'North', east: 'East', south: 'South', west: 'West' };

  var NON_DEFENSE_BUILDINGS = {
    refinery: 'Extraction Hub',
    lab: 'Research Spire',
    barracks: 'Barracks',
    hangar: 'Dropship Strip',
    dome: 'Reclamation Dome',
  };

  var BUILDING_NAMES = {
    hq: 'Forward Command',
    refinery: 'Extraction Hub',
    lab: 'Research Spire',
    barracks: 'Barracks',
    hangar: 'Dropship Strip',
    dome: 'Reclamation Dome',
    turret: 'Defense Turret',
  };

  var RADAR_TUNE = {
    minIntervalSecs: 30 * 60, // 30 min active play
    maxIntervalSecs: 45 * 60, // 45 min active play
    prepSecs: 5.0,            // crisp 5s tactical prep beat on Live Launch
    baitBountyMul: 1.25,      // +25% bounty for Loud Broadcast / Bait Strike
    autoBountyMul: 0.75,      // quiet Auto-Defend payout share
    stakesText: 'No buildings or stockpile at risk · Win for Defense Bounty',
  };

  var SIGNAL_SURGE_TUNE = {
    duration: 8.0,            // 8s Enemy Signal Surge when a non-defense building is disabled
    speedBonus: 0.15,         // +15% move speed
    fireRateBonus: 0.15,      // +15% fire rate
  };

  var INTERFERENCE_TUNE = {
    duration: 300,            // 5 min gentle output dip on defeat
    penaltyPct: 15,           // -15% output
    mult: 0.85,
  };

  var FORTIFIED_TUNE = {
    duration: 1800,           // 30 min Fortified victory buff
    outputBonusPct: 15,
    outputMult: 1.15,
    turretBonusPct: 20,
    turretMult: 1.20,
  };

  var BARRICADE_TUNE = {
    minSlots: 4,
    maxCount: 6,
    length: 4.2,
    thickness: 1.3,
    hqClear: 2.8,
    bldgClear: 1.6,
    minSpacing: 1.35,
    maxLevel: 5,
    levels: [
      null,
      { level: 1, name: 'Blast Barricade Mk I',   hp: 260, armor: 0.10, cost: { alloy: 0 } },
      { level: 2, name: 'Blast Barricade Mk II',  hp: 380, armor: 0.16, cost: { alloy: 60, power: 15 } },
      { level: 3, name: 'Blast Barricade Mk III', hp: 520, armor: 0.22, cost: { alloy: 110, power: 35, salvage: 15 } },
      { level: 4, name: 'Blast Barricade Mk IV',  hp: 690, armor: 0.28, cost: { alloy: 180, power: 60, salvage: 35 } },
      { level: 5, name: 'Blast Barricade Mk V',   hp: 900, armor: 0.34, cost: { alloy: 280, power: 95, salvage: 65 } },
    ],
  };

  var TURRET_ROLES = {
    autocannon: {
      id: 'autocannon',
      name: 'Autocannon Turret',
      short: 'Autocannon',
      summary: 'Kinetic anti-infantry · fast fire',
      dmgType: 'kinetic',
      hp: 240,
      dmg: 6.5,
      fireRate: 4.0,
      range: 12.0,
      armorPen: 0.05,
      bonusTags: { light: 1.4, infantry: 1.35, swarm: 1.45 },
      slowPct: 0,
      slowDur: 0,
      stunDur: 0,
      stunEvery: 0,
      chainCount: 0,
      healPerSec: 0,
      hqShieldPerSec: 0,
      hqShieldMax: 0,
    },
    rail: {
      id: 'rail',
      name: 'Rail Tower',
      short: 'Rail',
      summary: 'Long-range anti-heavy sniper',
      dmgType: 'kinetic_pierce',
      hp: 215,
      dmg: 54,
      fireRate: 0.55,
      range: 20.5,
      armorPen: 0.60,
      bonusTags: { armored: 1.45, heavy: 1.65, siege: 1.75, mortar: 1.75 },
      slowPct: 0,
      slowDur: 0,
      stunDur: 0,
      stunEvery: 0,
      chainCount: 0,
      healPerSec: 0,
      hqShieldPerSec: 0,
      hqShieldMax: 0,
    },
    arc: {
      id: 'arc',
      name: 'Arc Pylon',
      short: 'Arc',
      summary: 'EMP stun & 35% slow at chokes',
      dmgType: 'emp',
      hp: 235,
      dmg: 15,
      fireRate: 1.0,
      range: 10.5,
      armorPen: 0.25,
      bonusTags: { shielded: 2.0, flanker: 1.3 },
      slowPct: 0.35,
      slowDur: 2.6,
      stunDur: 0.9,
      stunEvery: 3,
      chainCount: 2,
      chainRange: 4.5,
      chainMul: 0.6,
      healPerSec: 0,
      hqShieldPerSec: 0,
      hqShieldMax: 0,
    },
    repair: {
      id: 'repair',
      name: 'Repair Relay',
      short: 'Repair',
      summary: 'Heals adjacent turrets/barricades & shields HQ',
      dmgType: 'support',
      hp: 265,
      dmg: 0,
      fireRate: 1.0,
      range: 10.5,
      armorPen: 0,
      bonusTags: {},
      slowPct: 0,
      slowDur: 0,
      stunDur: 0,
      stunEvery: 0,
      chainCount: 0,
      healPerSec: 30,
      hqShieldPerSec: 20,
      hqShieldMax: 260,
    },
  };

  var TURRET_ROLE_ORDER = ['autocannon', 'rail', 'arc', 'repair'];

  // Wall-ignoring unit types (tunneling / phase-blink)
  var WALL_BYPASS_IDS = {
    vex_burrower: true,
    nu_after: true,
    afterimage: true,
  };

  var ENEMY_UNITS = {
    // STATIC (Era 1+)
    st_breacher: {
      id: 'st_breacher', faction: 'static', name: 'STATIC Breacher', plural: 'STATIC Breachers',
      hp: 150, shield: 0, dmg: 18, fireRate: 0.9, range: 2.4, speed: 3.1,
      armor: 0.20, wallDmgMul: 2.4, bldgDmgMul: 1.35, tags: ['armored', 'heavy'], ignoresWalls: false,
    },
    st_warden: {
      id: 'st_warden', faction: 'static', name: 'STATIC Warden', plural: 'STATIC Wardens',
      hp: 210, shield: 40, dmg: 14, fireRate: 0.85, range: 6.5, speed: 2.5,
      armor: 0.28, wallDmgMul: 1.1, bldgDmgMul: 1.0, tags: ['armored', 'heavy', 'shielded'], ignoresWalls: false,
    },
    st_mortar: {
      id: 'st_mortar', faction: 'static', name: 'Mortar Walker', plural: 'Mortar Walkers',
      hp: 175, shield: 0, dmg: 34, fireRate: 0.38, range: 13.5, speed: 2.0,
      armor: 0.22, wallDmgMul: 2.0, bldgDmgMul: 1.6, splashR: 2.6, tags: ['armored', 'heavy', 'siege', 'mortar'], ignoresWalls: false,
    },
    st_raider: {
      id: 'st_raider', faction: 'static', name: 'STATIC Raider', plural: 'STATIC Raiders',
      hp: 75, shield: 0, dmg: 11, fireRate: 1.35, range: 5.5, speed: 4.1,
      armor: 0.05, wallDmgMul: 0.9, bldgDmgMul: 1.2, tags: ['light', 'infantry'], ignoresWalls: false,
    },

    // Mycelia Brood (Era 2+)
    br_burl: {
      id: 'br_burl', faction: 'mycelia', name: 'Burlguard', plural: 'Burlguards',
      hp: 245, shield: 0, dmg: 20, fireRate: 0.8, range: 2.2, speed: 2.7,
      armor: 0.24, wallDmgMul: 2.0, bldgDmgMul: 1.3, tags: ['armored', 'heavy'], ignoresWalls: false,
    },
    br_spitcap: {
      id: 'br_spitcap', faction: 'mycelia', name: 'Spitcap', plural: 'Spitcaps',
      hp: 95, shield: 0, dmg: 15, fireRate: 0.9, range: 8.5, speed: 3.3,
      armor: 0.06, wallDmgMul: 1.2, bldgDmgMul: 1.3, tags: ['light', 'infantry'], ignoresWalls: false,
    },
    br_sickle: {
      id: 'br_sickle', faction: 'mycelia', name: 'Sicklekin', plural: 'Sicklekin',
      hp: 85, shield: 0, dmg: 17, fireRate: 1.4, range: 2.0, speed: 4.8,
      armor: 0.05, wallDmgMul: 1.0, bldgDmgMul: 1.15, tags: ['light', 'infantry', 'flanker', 'swarm'], ignoresWalls: false,
    },

    // Solari Synod (Era 3+)
    sy_seal: {
      id: 'sy_seal', faction: 'archon', name: 'Sealbearer', plural: 'Sealbearers',
      hp: 190, shield: 140, dmg: 16, fireRate: 0.9, range: 6.5, speed: 2.6,
      armor: 0.22, wallDmgMul: 1.3, bldgDmgMul: 1.1, tags: ['armored', 'heavy', 'shielded'], ignoresWalls: false,
    },
    sy_gnomon: {
      id: 'sy_gnomon', faction: 'archon', name: 'Gnomon', plural: 'Gnomons',
      hp: 130, shield: 75, dmg: 28, fireRate: 0.6, range: 13.0, speed: 2.8,
      armor: 0.12, wallDmgMul: 1.6, bldgDmgMul: 1.4, tags: ['siege', 'shielded', 'heavy'], ignoresWalls: false,
    },
    sy_censor: {
      id: 'sy_censor', faction: 'archon', name: 'Censor', plural: 'Censors',
      hp: 115, shield: 60, dmg: 20, fireRate: 1.25, range: 2.6, speed: 4.4,
      armor: 0.10, wallDmgMul: 1.1, bldgDmgMul: 1.2, tags: ['light', 'flanker', 'shielded'], ignoresWalls: false,
    },

    // Vex Swarm (Era 4+)
    vex_burrower: {
      id: 'vex_burrower', faction: 'vex', name: 'Vex Burrower', plural: 'Vex Burrowers',
      hp: 165, shield: 0, dmg: 22, fireRate: 1.1, range: 2.3, speed: 4.0,
      armor: 0.16, wallDmgMul: 1.0, bldgDmgMul: 1.35, tags: ['flanker', 'swarm', 'burrower'],
      ignoresWalls: true, tunnel: true,
    },
    vex_carapace: {
      id: 'vex_carapace', faction: 'vex', name: 'Vex Carapace', plural: 'Vex Carapaces',
      hp: 260, shield: 0, dmg: 24, fireRate: 0.8, range: 2.5, speed: 2.6,
      armor: 0.30, wallDmgMul: 2.5, bldgDmgMul: 1.4, tags: ['armored', 'heavy'], ignoresWalls: false,
    },
    vex_spitter: {
      id: 'vex_spitter', faction: 'vex', name: 'Vex Siege-Spitter', plural: 'Vex Siege-Spitters',
      hp: 155, shield: 0, dmg: 32, fireRate: 0.45, range: 12.8, speed: 2.4,
      armor: 0.14, wallDmgMul: 1.9, bldgDmgMul: 1.5, tags: ['heavy', 'siege', 'mortar'], ignoresWalls: false,
    },

    // The Null (Era 5+)
    nu_after: {
      id: 'nu_after', faction: 'null', name: 'Null Afterimage', plural: 'Null Afterimages',
      hp: 145, shield: 70, dmg: 25, fireRate: 1.25, range: 3.0, speed: 4.5,
      armor: 0.10, wallDmgMul: 1.0, bldgDmgMul: 1.25, tags: ['light', 'flanker', 'shielded', 'phase'],
      ignoresWalls: true, phaseWalk: true,
    },
    nu_shutter: {
      id: 'nu_shutter', faction: 'null', name: 'Null Shutter', plural: 'Null Shutters',
      hp: 240, shield: 150, dmg: 19, fireRate: 0.9, range: 7.0, speed: 2.6,
      armor: 0.25, wallDmgMul: 1.6, bldgDmgMul: 1.25, tags: ['armored', 'heavy', 'shielded'], ignoresWalls: false,
    },
    nu_longwave: {
      id: 'nu_longwave', faction: 'null', name: 'Null Longwave', plural: 'Null Longwaves',
      hp: 150, shield: 90, dmg: 38, fireRate: 0.45, range: 14.5, speed: 2.5,
      armor: 0.14, wallDmgMul: 1.8, bldgDmgMul: 1.5, tags: ['siege', 'heavy', 'shielded'], ignoresWalls: false,
    },
  };

  var FACTION_META = {
    static:  { id: 'static',  name: 'STATIC',        minEra: 1, roster: ['st_breacher', 'st_warden', 'st_mortar', 'st_raider'] },
    mycelia: { id: 'mycelia', name: 'Mycelia Brood', minEra: 2, roster: ['br_burl', 'br_spitcap', 'br_sickle'] },
    archon:  { id: 'archon',  name: 'Solari Synod',  minEra: 3, roster: ['sy_seal', 'sy_gnomon', 'sy_censor'] },
    vex:     { id: 'vex',     name: 'Vex Swarm',     minEra: 4, roster: ['vex_burrower', 'vex_carapace', 'vex_spitter'] },
    null:    { id: 'null',    name: 'The Null',      minEra: 5, roster: ['nu_after', 'nu_shutter', 'nu_longwave'] },
  };

  // Friendly garrison unit archetypes matching sim.js UNITS
  var SQUAD_ARCHETYPES = {
    scrapper: { name: 'Breaker',         hp: 95,  dmg: 14, fireRate: 1.15, range: 2.4,  speed: 4.0 },
    lancer:   { name: 'Lancer',          hp: 78,  dmg: 16, fireRate: 1.25, range: 7.5,  speed: 4.2 },
    medic:    { name: 'Patch Medic',     hp: 70,  dmg: 5,  fireRate: 1.0,  range: 7.0,  speed: 4.0, healPerSec: 14 },
    sniper:   { name: 'Spotter',         hp: 64,  dmg: 32, fireRate: 0.65, range: 13.5, speed: 3.8 },
    rocket:   { name: 'Rocketeer',       hp: 86,  dmg: 28, fireRate: 0.6,  range: 10.5, speed: 3.6, splashR: 2.2 },
    bulwark:  { name: 'Bulwark',         hp: 215, dmg: 18, fireRate: 0.9,  range: 3.2,  speed: 3.2 },
    wisp:     { name: 'Wisp Drone',      hp: 80,  dmg: 19, fireRate: 1.3,  range: 8.5,  speed: 4.8 },
    howitzer: { name: 'Howitzer Walker', hp: 240, dmg: 48, fireRate: 0.45, range: 13.0, speed: 2.6, splashR: 2.8 },
  };

  // Lantern Broadcast Mirror (symmetric with offensive raids)
  var DEFENSE_BROADCASTS = {
    spike:    { id: 'spike',    name: 'Signal Spike', cost: 5, cd: 4,  radius: 2.6, dmg: 130, arcDmg: 65, arcR: 4.8 },
    blackout: { id: 'blackout', name: 'Blackout',     cost: 8, cd: 18, radius: 5.0, stunDur: 5.0, shieldStrip: 1.0 },
    surge:    { id: 'surge',    name: 'Surge',        cost: 4, cd: 14, radius: 5.5, dur: 7.0, fireMul: 1.45, speedMul: 1.25 },
    beacon:   { id: 'beacon',   name: 'Relay Beacon', cost: 4, cd: 6,  radius: 4.6, dur: 25.0, maxActive: 3, squadHeal: 12, structHeal: 9, signalRegen: 0.35 },
    hijack:   { id: 'hijack',   name: 'Hijack',       cost: 7, cd: 22, radius: 2.8, dur: 9.0, dmgMul: 1.50 },
  };

  // Dedicated Home-Base Defense Abilities
  var DEFENSE_ABILITIES = {
    hq_laser:   { id: 'hq_laser',   name: 'HQ Precision Laser',  cd: 10, dmg: 170, radius: 2.2 },
    overcharge: { id: 'overcharge', name: 'Perimeter Overcharge', cd: 25, dur: 8.0, fireMul: 1.40, barricadeDrBonus: 0.25 },
    decoy:      { id: 'decoy',      name: 'Decoy Beacon',         cd: 20, dur: 12.0, hp: 280, tauntR: 11.5 },
  };

  var VALID_SQUAD_ORDERS = {
    move: true,
    flare: true,
    focus: true,
    hold: true,
    retreat: true,
    engage: true,
  };

  var GEAR_SLOTS = ['optics', 'core', 'plating', 'emitter', 'servo', 'relay'];
  var GEAR_AFFIXES = [
    { key: 'alloy',   label: '+Alloy Output',   base: 0.06 },
    { key: 'power',   label: '+Power Output',   base: 0.06 },
    { key: 'salvage', label: '+Salvage Yield',  base: 0.08 },
    { key: 'dmg',     label: '+Squad Damage',   base: 0.05 },
    { key: 'hp',      label: '+Squad Armor',    base: 0.05 },
    { key: 'turret',  label: '+Turret Fire',    base: 0.07 },
  ];

  // Ephemeral non-serialized nav-grid cache keyed per state object
  var _navCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  // ---------------------------------------------------------------------------
  // Utility Helpers
  // ---------------------------------------------------------------------------
  function nowMs() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dist2(ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    return dx * dx + dz * dz;
  }

  function hypot(dx, dz) {
    return Math.sqrt(dx * dx + dz * dz);
  }

  function nextRand(bd) {
    // Deterministic 32-bit Mulberry32 step stored in plain JSON integer `bd.rng`
    var a = ((bd.rng | 0) + 0x6D2B79F5) | 0;
    bd.rng = a;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function randRange(bd, lo, hi) {
    return lo + (hi - lo) * nextRand(bd);
  }

  function unitIgnoresWalls(unitOrType) {
    if (!unitOrType) return false;
    if (typeof unitOrType === 'string') {
      if (WALL_BYPASS_IDS[unitOrType]) return true;
      var def = ENEMY_UNITS[unitOrType];
      return !!(def && (def.ignoresWalls || def.tunnel || def.phaseWalk));
    }
    if (unitOrType.ignoresWalls || unitOrType.tunnel || unitOrType.phaseWalk) return true;
    if (unitOrType.type && WALL_BYPASS_IDS[unitOrType.type]) return true;
    if (unitOrType.mesh && WALL_BYPASS_IDS[unitOrType.mesh]) return true;
    if (unitOrType.id && WALL_BYPASS_IDS[unitOrType.id]) return true;
    var udef = unitOrType.type ? ENEMY_UNITS[unitOrType.type] : null;
    return !!(udef && (udef.ignoresWalls || udef.tunnel || udef.phaseWalk));
  }

  function flankDropPoint(flank, plateauR) {
    var r = (plateauR > 0 ? plateauR : DEFAULT_PLATEAU_R) + 0.5;
    if (flank === 'north') return { x: 0, z: -r };
    if (flank === 'east')  return { x: r, z: 0 };
    if (flank === 'south') return { x: 0, z: r };
    return { x: -r, z: 0 };
  }

  function nearestFlank(x, z) {
    if (Math.abs(x) > Math.abs(z)) return x >= 0 ? 'east' : 'west';
    return z >= 0 ? 'south' : 'north';
  }

  function getLayout(s) {
    if (!s) return { hq: { x: 0, z: 0, status: 'built' } };
    if (!s.baseLayout) s.baseLayout = { hq: { x: 0, z: 0, status: 'built', progress: 1 } };
    if (!s.baseLayout.hq) s.baseLayout.hq = { x: 0, z: 0, status: 'built', progress: 1 };
    return s.baseLayout;
  }

  function getTurretIds(s) {
    var L = getLayout(s);
    var out = [];
    for (var id in L) {
      if (!Object.prototype.hasOwnProperty.call(L, id)) continue;
      var e = L[id];
      if (!e) continue;
      if (e.kind === 'turret' || id.indexOf('turret_') === 0) {
        if (!e.status || e.status === 'built') out.push(id);
      }
    }
    return out;
  }

  function canAfford(s, cost) {
    if (!cost) return true;
    var res = s && s.res;
    if (!res) return false;
    for (var k in cost) {
      if (!Object.prototype.hasOwnProperty.call(cost, k)) continue;
      if (cost[k] > 0 && (res[k] || 0) < cost[k]) return false;
    }
    return true;
  }

  function payCost(s, cost) {
    if (!cost || !s || !s.res) return;
    for (var k in cost) {
      if (!Object.prototype.hasOwnProperty.call(cost, k)) continue;
      if (cost[k] > 0) s.res[k] = Math.max(0, (s.res[k] || 0) - cost[k]);
    }
  }

  // ---------------------------------------------------------------------------
  // Fast Fixed-Capacity Binary Min-Heap (zero allocations during Dijkstra)
  // ---------------------------------------------------------------------------
  var _heapIdx = new Int16Array(GRID_CELLS * 2);
  var _heapPri = new Int32Array(GRID_CELLS * 2);
  var _heapLen = 0;

  function heapReset() {
    _heapLen = 0;
  }

  function heapPush(idx, pri) {
    var i = _heapLen++;
    _heapIdx[i] = idx;
    _heapPri[i] = pri;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (_heapPri[p] <= pri) break;
      _heapIdx[i] = _heapIdx[p];
      _heapPri[i] = _heapPri[p];
      i = p;
    }
    _heapIdx[i] = idx;
    _heapPri[i] = pri;
  }

  function heapPop() {
    var top = _heapIdx[0];
    var lastLen = --_heapLen;
    if (lastLen > 0) {
      var idx = _heapIdx[lastLen];
      var pri = _heapPri[lastLen];
      var i = 0;
      var half = lastLen >> 1;
      while (i < half) {
        var c = (i << 1) + 1;
        var r = c + 1;
        if (r < lastLen && _heapPri[r] < _heapPri[c]) c = r;
        if (pri <= _heapPri[c]) break;
        _heapIdx[i] = _heapIdx[c];
        _heapPri[i] = _heapPri[c];
        i = c;
      }
      _heapIdx[i] = idx;
      _heapPri[i] = pri;
    }
    return top;
  }

  // 8-direction neighbor offsets & integer costs (10 cardinal, 14 diagonal)
  var DX8 = [0, 1, 0, -1, 1, 1, -1, -1];
  var DZ8 = [-1, 0, 1, 0, -1, 1, 1, -1];
  var DC8 = [10, 10, 10, 10, 14, 14, 14, 14];

  // ---------------------------------------------------------------------------
  // 1. 32x32 Plateau Navigation Grid (< 1 ms rebuild)
  // ---------------------------------------------------------------------------
  function buildNavGrid(layout, barricades, plateauR) {
    var t0 = nowMs();
    var pR = (typeof plateauR === 'number' && plateauR > 0) ? plateauR : DEFAULT_PLATEAU_R;
    var extent = pR + GRID_MARGIN;
    var cellSize = (extent * 2) / GRID_SIZE;
    var invCell = 1 / cellSize;

    var cells = new Uint8Array(GRID_CELLS);
    var blockerIdx = new Int16Array(GRID_CELLS);
    blockerIdx.fill(-1);

    var blockers = [];

    var hqEntry = layout && layout.hq ? layout.hq : { x: 0, z: 0 };
    var hqX = Number.isFinite(hqEntry.x) ? hqEntry.x : 0;
    var hqZ = Number.isFinite(hqEntry.z) ? hqEntry.z : 0;

    function worldToCellX(x) {
      var g = Math.floor((x + extent) * invCell);
      return g < 0 ? 0 : g >= GRID_SIZE ? GRID_SIZE - 1 : g;
    }
    function worldToCellZ(z) {
      var g = Math.floor((z + extent) * invCell);
      return g < 0 ? 0 : g >= GRID_SIZE ? GRID_SIZE - 1 : g;
    }
    function cellCenterX(gx) { return -extent + (gx + 0.5) * cellSize; }
    function cellCenterZ(gz) { return -extent + (gz + 0.5) * cellSize; }

    // 1) Rasterize permanent buildings (excluding HQ)
    if (layout && typeof layout === 'object') {
      for (var id in layout) {
        if (!Object.prototype.hasOwnProperty.call(layout, id) || id === 'hq') continue;
        var b = layout[id];
        if (!b || b.disabled) continue;
        if (b.status && b.status !== 'built') continue;
        if (!Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
        var isTurret = b.kind === 'turret' || id.indexOf('turret_') === 0;
        var rad = isTurret ? 1.25 : 2.15;
        var bHp = Number.isFinite(b.hp) ? b.hp : (isTurret ? 240 : 320);
        var bRefIdx = blockers.length;
        blockers.push({
          id: id,
          kind: isTurret ? 'turret' : 'building',
          x: b.x,
          z: b.z,
          hp: bHp,
          maxHp: Number.isFinite(b.maxHp) ? b.maxHp : bHp,
        });
        var minGx = worldToCellX(b.x - rad - cellSize * 0.5);
        var maxGx = worldToCellX(b.x + rad + cellSize * 0.5);
        var minGz = worldToCellZ(b.z - rad - cellSize * 0.5);
        var maxGz = worldToCellZ(b.z + rad + cellSize * 0.5);
        var rad2 = (rad + cellSize * 0.35) * (rad + cellSize * 0.35);
        for (var gz = minGz; gz <= maxGz; gz++) {
          var wz = cellCenterZ(gz);
          var dz = wz - b.z;
          var dz2 = dz * dz;
          var rowOff = gz * GRID_SIZE;
          for (var gx = minGx; gx <= maxGx; gx++) {
            var dx = cellCenterX(gx) - b.x;
            if (dx * dx + dz2 <= rad2) {
              var ci = rowOff + gx;
              cells[ci] = CELL_BUILDING;
              blockerIdx[ci] = bRefIdx;
            }
          }
        }
      }
    }

    // 2) Rasterize modular Blast Barricades as oriented bounding boxes
    if (Array.isArray(barricades)) {
      for (var bi = 0; bi < barricades.length; bi++) {
        var bar = barricades[bi];
        if (!bar || bar.disabled) continue;
        if (Number.isFinite(bar.hp) && bar.hp <= 0) continue;
        if (!Number.isFinite(bar.x) || !Number.isFinite(bar.z)) continue;
        var ang = Number.isFinite(bar.angle) ? bar.angle : 0;
        var len = Number.isFinite(bar.length) ? bar.length : BARRICADE_TUNE.length;
        var thk = Number.isFinite(bar.thickness) ? bar.thickness : BARRICADE_TUNE.thickness;
        // Pad half-extents slightly so rotated barricades never leave diagonal leaks
        var hl = len * 0.5 + cellSize * 0.30;
        var ht = thk * 0.5 + cellSize * 0.32;
        var cosA = Math.cos(ang), sinA = Math.sin(ang);
        var bound = Math.sqrt(hl * hl + ht * ht) + cellSize * 0.5;
        var lvl = clamp(bar.level || 1, 1, BARRICADE_TUNE.maxLevel);
        var lvlDef = BARRICADE_TUNE.levels[lvl] || BARRICADE_TUNE.levels[1];
        var barHp = Number.isFinite(bar.hp) ? bar.hp : lvlDef.hp;
        var refIdx = blockers.length;
        blockers.push({
          id: bar.id || ('bar_' + bi),
          kind: 'barricade',
          x: bar.x,
          z: bar.z,
          hp: barHp,
          maxHp: Number.isFinite(bar.maxHp) ? bar.maxHp : lvlDef.hp,
          level: lvl,
        });

        var bMinGx = worldToCellX(bar.x - bound);
        var bMaxGx = worldToCellX(bar.x + bound);
        var bMinGz = worldToCellZ(bar.z - bound);
        var bMaxGz = worldToCellZ(bar.z + bound);
        for (var bgz = bMinGz; bgz <= bMaxGz; bgz++) {
          var bwz = cellCenterZ(bgz) - bar.z;
          var bRow = bgz * GRID_SIZE;
          for (var bgx = bMinGx; bgx <= bMaxGx; bgx++) {
            var bwx = cellCenterX(bgx) - bar.x;
            // Rotate into barricade local frame
            var lx = bwx * cosA + bwz * sinA;
            var lz = -bwx * sinA + bwz * cosA;
            if (Math.abs(lx) <= hl && Math.abs(lz) <= ht) {
              var bci = bRow + bgx;
              // Prefer tagging as barricade (or weaker blocker if overlapping)
              if (cells[bci] !== CELL_BARRICADE || (blockerIdx[bci] >= 0 && barHp < blockers[blockerIdx[bci]].hp)) {
                cells[bci] = CELL_BARRICADE;
                blockerIdx[bci] = refIdx;
              }
            }
          }
        }
      }
    }

    // 3) Stamp HQ goal cells (always passable seed for BFS/Dijkstra)
    var hqGx = worldToCellX(hqX);
    var hqGz = worldToCellZ(hqZ);
    var hqSeedRadius = 1.65;
    var hqSeeds = [];
    for (var hgz = Math.max(0, hqGz - 2); hgz <= Math.min(GRID_SIZE - 1, hqGz + 2); hgz++) {
      for (var hgx = Math.max(0, hqGx - 2); hgx <= Math.min(GRID_SIZE - 1, hqGx + 2); hgx++) {
        var hdx = cellCenterX(hgx) - hqX;
        var hdz = cellCenterZ(hgz) - hqZ;
        if (hdx * hdx + hdz * hdz <= hqSeedRadius * hqSeedRadius) {
          var hci = hgz * GRID_SIZE + hgx;
          cells[hci] = CELL_HQ;
          blockerIdx[hci] = -1;
          hqSeeds.push(hci);
        }
      }
    }
    if (!hqSeeds.length) {
      var centerCi = hqGz * GRID_SIZE + hqGx;
      cells[centerCi] = CELL_HQ;
      blockerIdx[centerCi] = -1;
      hqSeeds.push(centerCi);
    }

    // 4) Open-ground flow-field (8-dir no-corner-cutting Dijkstra from HQ outward)
    var dist = new Int32Array(GRID_CELLS);
    var parent = new Int16Array(GRID_CELLS);
    dist.fill(INF);
    parent.fill(-1);
    heapReset();

    for (var si = 0; si < hqSeeds.length; si++) {
      var sc = hqSeeds[si];
      dist[sc] = 0;
      parent[sc] = sc;
      heapPush(sc, 0);
    }

    while (_heapLen > 0) {
      var cur = heapPop();
      var curD = dist[cur];
      var cx = cur & 31;
      var cz = cur >> 5;
      for (var d = 0; d < 8; d++) {
        var nx = cx + DX8[d];
        var nz = cz + DZ8[d];
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        var ni = (nz << 5) | nx;
        var nc = cells[ni];
        if (nc !== CELL_OPEN && nc !== CELL_HQ) continue;
        // No corner-cutting on diagonals: both orthogonal neighbors must be passable
        if (d >= 4) {
          var c1 = cells[(cz << 5) | nx];
          var c2 = cells[(nz << 5) | cx];
          if ((c1 !== CELL_OPEN && c1 !== CELL_HQ) || (c2 !== CELL_OPEN && c2 !== CELL_HQ)) continue;
        }
        var nd = curD + DC8[d];
        if (nd < dist[ni]) {
          dist[ni] = nd;
          parent[ni] = cur;
          heapPush(ni, nd);
        }
      }
    }

    // Build normalized flow vectors for fast unit steering
    var flowX = new Float32Array(GRID_CELLS);
    var flowZ = new Float32Array(GRID_CELLS);
    for (var fi = 0; fi < GRID_CELLS; fi++) {
      var pi = parent[fi];
      if (pi >= 0 && pi !== fi) {
        var fdx = (pi & 31) - (fi & 31);
        var fdz = (pi >> 5) - (fi >> 5);
        var flen = Math.sqrt(fdx * fdx + fdz * fdz) || 1;
        flowX[fi] = fdx / flen;
        flowZ[fi] = fdz / flen;
      }
    }

    // 5) Check flank drop zones and detect sealed flanks / 100% sealed box
    var flankCells = {};
    var anyFlankSealed = false;
    var openFlankCount = 0;
    for (var k = 0; k < FLANK_ORDER.length; k++) {
      var fk = FLANK_ORDER[k];
      var dp = flankDropPoint(fk, pR);
      var fgx = worldToCellX(dp.x);
      var fgz = worldToCellZ(dp.z);
      var fci = (fgz << 5) | fgx;
      // If exact drop cell happened to be obstructed by a rim obstacle, nudge along perimeter
      if (cells[fci] !== CELL_OPEN && cells[fci] !== CELL_HQ) {
        var bestAlt = fci, bestAltD = dist[fci];
        for (var off = -3; off <= 3; off++) {
          var ax = (fk === 'north' || fk === 'south') ? clamp(fgx + off, 0, GRID_SIZE - 1) : fgx;
          var az = (fk === 'east' || fk === 'west') ? clamp(fgz + off, 0, GRID_SIZE - 1) : fgz;
          var aci = (az << 5) | ax;
          if (dist[aci] < bestAltD) { bestAlt = aci; bestAltD = dist[aci]; }
        }
        fci = bestAlt;
      }
      flankCells[fk] = fci;
      if (dist[fci] < INF) openFlankCount++;
      else anyFlankSealed = true;
    }

    var sealed = openFlankCount === 0;

    // 6) Breach fallback pass when any flank (or entire HQ) is sealed
    var breachDist = null;
    var breachParent = null;
    if (anyFlankSealed) {
      breachDist = new Int32Array(GRID_CELLS);
      breachParent = new Int16Array(GRID_CELLS);
      breachDist.fill(INF);
      breachParent.fill(-1);
      heapReset();

      for (var bsi = 0; bsi < hqSeeds.length; bsi++) {
        var bsc = hqSeeds[bsi];
        breachDist[bsc] = 0;
        breachParent[bsc] = bsc;
        heapPush(bsc, 0);
      }

      while (_heapLen > 0) {
        var bcur = heapPop();
        var bcurD = breachDist[bcur];
        var bcx = bcur & 31;
        var bcz = bcur >> 5;
        var curBlk = blockerIdx[bcur];
        for (var bd = 0; bd < 8; bd++) {
          var bnx = bcx + DX8[bd];
          var bnz = bcz + DZ8[bd];
          if (bnx < 0 || bnx >= GRID_SIZE || bnz < 0 || bnz >= GRID_SIZE) continue;
          var bni = (bnz << 5) | bnx;
          var bnc = cells[bni];
          var stepCost = DC8[bd];
          // Diagonal step across two blocked corners isn't cheaper than breaching
          if (bd >= 4 && bnc === CELL_OPEN) {
            var bc1 = cells[(bcz << 5) | bnx];
            var bc2 = cells[(bnz << 5) | bcx];
            if ((bc1 !== CELL_OPEN && bc1 !== CELL_HQ) || (bc2 !== CELL_OPEN && bc2 !== CELL_HQ)) continue;
          }
          if (bnc === CELL_BARRICADE || bnc === CELL_BUILDING) {
            var nBlk = blockerIdx[bni];
            // Charge breach HP penalty once when entering a distinct blocker
            if (nBlk !== curBlk && nBlk >= 0) {
              var blk = blockers[nBlk];
              var basePen = bnc === CELL_BARRICADE ? 1000 : 8000;
              stepCost += basePen + Math.round(Math.max(1, blk.hp) * 4);
            }
          }
          var bnd = bcurD + stepCost;
          if (bnd < breachDist[bni]) {
            breachDist[bni] = bnd;
            breachParent[bni] = bcur;
            heapPush(bni, bnd);
          }
        }
      }
    }

    // Helper: Grid line-of-sight check (supercover DDA) for clean waypoint string-pulling
    function hasOpenLOS(ax, az, bx, bz) {
      var steps = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
      if (steps <= 1) return true;
      var x0 = ax + 0.5, z0 = az + 0.5;
      var dx = (bx - ax) / steps, dz = (bz - az) / steps;
      var prevGx = ax, prevGz = az;
      for (var step = 1; step <= steps; step++) {
        var gx = Math.floor(x0 + dx * step);
        var gz = Math.floor(z0 + dz * step);
        var c = cells[(gz << 5) | gx];
        if (c !== CELL_OPEN && c !== CELL_HQ) return false;
        // Also prevent clipping corners diagonally
        if (gx !== prevGx && gz !== prevGz) {
          var s1 = cells[(prevGz << 5) | gx];
          var s2 = cells[(gz << 5) | prevGx];
          if ((s1 !== CELL_OPEN && s1 !== CELL_HQ) || (s2 !== CELL_OPEN && s2 !== CELL_HQ)) return false;
        }
        prevGx = gx;
        prevGz = gz;
      }
      return true;
    }

    function traceCellChain(startCi, parentArr) {
      var chain = [];
      var cur = startCi;
      var guard = 0;
      while (cur >= 0 && guard++ < GRID_CELLS) {
        chain.push(cur);
        var nxt = parentArr[cur];
        if (nxt === cur || nxt < 0) break;
        cur = nxt;
      }
      return chain;
    }

    function smoothChainToPoints(chain, startPt, endPt, useLOS) {
      if (!chain.length) return [startPt, endPt];
      var kept = [chain[0]];
      if (useLOS && chain.length > 2) {
        var anchor = 0;
        while (anchor < chain.length - 1) {
          var far = chain.length - 1;
          var ax = chain[anchor] & 31, az = chain[anchor] >> 5;
          while (far > anchor + 1) {
            var fx = chain[far] & 31, fz = chain[far] >> 5;
            if (hasOpenLOS(ax, az, fx, fz)) break;
            far--;
          }
          kept.push(chain[far]);
          anchor = far;
        }
      } else {
        // Light decimation for breach paths (preserve obstacle-entry inflection points)
        for (var i = 1; i < chain.length - 1; i++) {
          var prev = chain[i - 1], curr = chain[i], next = chain[i + 1];
          var dx1 = (curr & 31) - (prev & 31), dz1 = (curr >> 5) - (prev >> 5);
          var dx2 = (next & 31) - (curr & 31), dz2 = (next >> 5) - (curr >> 5);
          if (dx1 !== dx2 || dz1 !== dz2 || cells[curr] !== cells[prev]) kept.push(curr);
        }
        if (chain.length > 1) kept.push(chain[chain.length - 1]);
      }

      var pts = [{ x: Math.round(startPt.x * 100) / 100, z: Math.round(startPt.z * 100) / 100 }];
      for (var j = 1; j < kept.length - 1; j++) {
        var ci = kept[j];
        pts.push({
          x: Math.round(cellCenterX(ci & 31) * 100) / 100,
          z: Math.round(cellCenterZ(ci >> 5) * 100) / 100,
        });
      }
      pts.push({ x: Math.round(endPt.x * 100) / 100, z: Math.round(endPt.z * 100) / 100 });
      return pts;
    }

    function firstBlockerOnChain(chain) {
      for (var i = 0; i < chain.length; i++) {
        var bi = blockerIdx[chain[i]];
        if (bi >= 0) {
          var blk = blockers[bi];
          return { id: blk.id, kind: blk.kind, x: blk.x, z: blk.z, hp: blk.hp, maxHp: blk.maxHp };
        }
      }
      return null;
    }

    // 7) Compute per-flank routes and global weakest breach target if sealed
    var flanks = {};
    var globalBreachTarget = null;
    var bestGlobalBreachHp = INF;

    for (var fkIdx = 0; fkIdx < FLANK_ORDER.length; fkIdx++) {
      var flank = FLANK_ORDER[fkIdx];
      var dropPt = flankDropPoint(flank, pR);
      var fStart = flankCells[flank];
      var isOpen = dist[fStart] < INF;
      var chain = isOpen ? traceCellChain(fStart, parent) : traceCellChain(fStart, breachParent);
      var pts = smoothChainToPoints(chain, dropPt, { x: hqX, z: hqZ }, isOpen);
      var fBreach = isOpen ? null : firstBlockerOnChain(chain);
      if (fBreach && fBreach.hp < bestGlobalBreachHp) {
        bestGlobalBreachHp = fBreach.hp;
        globalBreachTarget = fBreach;
      }
      flanks[flank] = {
        flank: flank,
        open: isOpen,
        sealed: !isOpen,
        cost: isOpen ? dist[fStart] : (breachDist ? breachDist[fStart] : INF),
        waypoints: pts,
        breachTarget: fBreach,
      };
    }

    var buildMs = nowMs() - t0;

    return {
      size: GRID_SIZE,
      plateauR: pR,
      extent: extent,
      cellSize: cellSize,
      hq: { x: hqX, z: hqZ },
      cells: cells,
      blockerIdx: blockerIdx,
      blockers: blockers,
      dist: dist,
      parent: parent,
      breachDist: breachDist,
      breachParent: breachParent,
      flowX: flowX,
      flowZ: flowZ,
      sealed: sealed,
      anyFlankSealed: anyFlankSealed,
      breachTarget: globalBreachTarget,
      flanks: flanks,
      buildMs: buildMs,
      worldToCell: function (x, z) {
        return { gx: worldToCellX(x), gz: worldToCellZ(z), idx: (worldToCellZ(z) << 5) | worldToCellX(x) };
      },
      cellToWorld: function (gx, gz) {
        return { x: cellCenterX(gx), z: cellCenterZ(gz) };
      },
    };
  }

  function computeUnitPath(grid, unitOrType, fromX, fromZ, toX, toZ) {
    var gx = Number.isFinite(toX) ? toX : (grid && grid.hq ? grid.hq.x : 0);
    var gz = Number.isFinite(toZ) ? toZ : (grid && grid.hq ? grid.hq.z : 0);
    // Tunneling / phase units cleanly bypass barricades & walls
    if (unitIgnoresWalls(unitOrType)) {
      return {
        ignoresWalls: true,
        sealed: false,
        breachTarget: null,
        waypoints: [
          { x: Math.round(fromX * 100) / 100, z: Math.round(fromZ * 100) / 100 },
          { x: Math.round(gx * 100) / 100, z: Math.round(gz * 100) / 100 },
        ],
      };
    }
    if (!grid) {
      return {
        ignoresWalls: false,
        sealed: false,
        breachTarget: null,
        waypoints: [{ x: fromX, z: fromZ }, { x: gx, z: gz }],
      };
    }

    var startCell = grid.worldToCell(fromX, fromZ).idx;
    var isOpen = grid.dist[startCell] < INF;
    var parentArr = isOpen ? grid.parent : grid.breachParent;
    if (!parentArr) {
      return {
        ignoresWalls: false,
        sealed: true,
        breachTarget: grid.breachTarget,
        waypoints: [{ x: fromX, z: fromZ }, { x: gx, z: gz }],
      };
    }

    var chain = [];
    var cur = startCell;
    var guard = 0;
    while (cur >= 0 && guard++ < GRID_CELLS) {
      chain.push(cur);
      var nxt = parentArr[cur];
      if (nxt === cur || nxt < 0) break;
      cur = nxt;
    }

    var breachTarget = null;
    if (!isOpen) {
      for (var i = 0; i < chain.length; i++) {
        var bi = grid.blockerIdx[chain[i]];
        if (bi >= 0) {
          var blk = grid.blockers[bi];
          breachTarget = { id: blk.id, kind: blk.kind, x: blk.x, z: blk.z, hp: blk.hp, maxHp: blk.maxHp };
          break;
        }
      }
    }

    var pts = [{ x: Math.round(fromX * 100) / 100, z: Math.round(fromZ * 100) / 100 }];
    for (var j = 1; j < chain.length - 1; j++) {
      var prev = chain[j - 1], c = chain[j], next = chain[j + 1];
      var dx1 = (c & 31) - (prev & 31), dz1 = (c >> 5) - (prev >> 5);
      var dx2 = (next & 31) - (c & 31), dz2 = (next >> 5) - (c >> 5);
      if (dx1 !== dx2 || dz1 !== dz2) {
        var wp = grid.cellToWorld(c & 31, c >> 5);
        pts.push({ x: Math.round(wp.x * 100) / 100, z: Math.round(wp.z * 100) / 100 });
      }
    }
    pts.push({ x: Math.round(gx * 100) / 100, z: Math.round(gz * 100) / 100 });

    return {
      ignoresWalls: false,
      sealed: !isOpen,
      breachTarget: breachTarget,
      waypoints: pts,
    };
  }

  function previewApproachPaths(layout, barricades, plateauR) {
    var grid = (layout && layout.cells && layout.flanks) ? layout : buildNavGrid(layout, barricades, plateauR);
    var flanksOut = {};
    var paths = [];
    for (var i = 0; i < FLANK_ORDER.length; i++) {
      var fk = FLANK_ORDER[i];
      var f = grid.flanks[fk];
      var entry = {
        flank: fk,
        label: FLANK_LABELS[fk],
        open: f.open,
        sealed: f.sealed,
        points: f.waypoints,
        breachTarget: f.breachTarget,
      };
      flanksOut[fk] = entry;
      paths.push(entry);
    }
    return {
      sealed: grid.sealed,
      anyFlankSealed: grid.anyFlankSealed,
      breachTarget: grid.breachTarget,
      buildMs: grid.buildMs,
      flanks: flanksOut,
      paths: paths,
    };
  }

  // ---------------------------------------------------------------------------
  // State Initialization, Nav-Grid Caching & Save Round-Trip
  // ---------------------------------------------------------------------------
  function ensureDefenseState(s) {
    if (!s || typeof s !== 'object') {
      throw new Error('ensureDefenseState requires a state object');
    }
    if (!s.res) s.res = { alloy: 0, power: 0, data: 0, salvage: 0, keys: 0 };
    if (!s.stats) s.stats = {};
    getLayout(s);

    if (!s.basedef || typeof s.basedef !== 'object') {
      var seed = (Number.isFinite(s.seed) ? (s.seed >>> 0) : 262263) || 262263;
      s.basedef = {
        v: 2,
        rng: seed,
        navRev: 1,
        barricadeSeq: 0,
        barricades: [],
        turretRoles: {},
        phase: 'idle', // 'idle' | 'alert' | 'prep' | 'live'
        nextAlertIn: RADAR_TUNE.minIntervalSecs + Math.round(((seed % 901) / 900) * (RADAR_TUNE.maxIntervalSecs - RADAR_TUNE.minIntervalSecs)),
        siegeSeq: 0,
        alert: null,
        prepT: 0,
        live: null,
        lastOutcome: null,
        fortified: null,     // { remainingSecs, outputMult, turretMult, label }
        interference: null,  // { remainingSecs, mult, penaltyPct, label }
        patchbayChips: { progress: 0, unlocked: 0 },
        bountyGear: [],
        stats: { wins: 0, losses: 0, liveWins: 0, autoWins: 0, baitedWins: 0, signalSurgesTriggered: 0 },
      };
    }

    var bd = s.basedef;
    if (!Number.isFinite(bd.v)) bd.v = 2;
    if (!Number.isFinite(bd.rng)) bd.rng = 262263;
    if (!Number.isFinite(bd.navRev)) bd.navRev = 1;
    if (!Array.isArray(bd.barricades)) bd.barricades = [];
    if (!bd.turretRoles || typeof bd.turretRoles !== 'object') bd.turretRoles = {};
    if (!bd.phase) bd.phase = 'idle';
    if (!Number.isFinite(bd.nextAlertIn)) bd.nextAlertIn = RADAR_TUNE.minIntervalSecs;
    if (!bd.patchbayChips) bd.patchbayChips = { progress: 0, unlocked: 0 };
    if (!Array.isArray(bd.bountyGear)) bd.bountyGear = [];
    if (!bd.stats) bd.stats = { wins: 0, losses: 0, liveWins: 0, autoWins: 0, baitedWins: 0, signalSurgesTriggered: 0 };
    return bd;
  }

  function invalidateNavGrid(s) {
    var bd = ensureDefenseState(s);
    bd.navRev = (bd.navRev || 0) + 1;
    if (_navCache) _navCache.delete(s);
    return bd.navRev;
  }

  function getNavGrid(s, plateauR) {
    var bd = ensureDefenseState(s);
    var pR = (typeof plateauR === 'number' && plateauR > 0) ? plateauR : DEFAULT_PLATEAU_R;
    if (_navCache) {
      var cached = _navCache.get(s);
      if (cached && cached.navRev === bd.navRev && cached.plateauR === pR) {
        return cached.grid;
      }
    }
    var liveLayout = getLayout(s);
    var liveBarricades = bd.barricades;
    // During an active siege, reflect disabled structures/barricades without mutating s.baseLayout
    if (bd.phase === 'live' && bd.live) {
      var effLayout = { hq: liveLayout.hq || { x: 0, z: 0, status: 'built' } };
      for (var id in bd.live.structures) {
        if (!Object.prototype.hasOwnProperty.call(bd.live.structures, id) || id === 'hq') continue;
        var st = bd.live.structures[id];
        if (!st.disabled && st.hp > 0) {
          effLayout[id] = { x: st.x, z: st.z, kind: st.kind, status: 'built', hp: st.hp, maxHp: st.maxHp };
        }
      }
      liveLayout = effLayout;
      liveBarricades = bd.live.barricades;
    }
    var grid = buildNavGrid(liveLayout, liveBarricades, pR);
    if (_navCache) {
      _navCache.set(s, { navRev: bd.navRev, plateauR: pR, grid: grid });
    }
    return grid;
  }

  function exportDefenseSave(s) {
    var bd = ensureDefenseState(s);
    return JSON.parse(JSON.stringify(bd));
  }

  function importDefenseSave(s, blob) {
    if (!s || typeof s !== 'object') throw new Error('importDefenseSave requires a state object');
    s.basedef = blob ? JSON.parse(JSON.stringify(blob)) : null;
    if (_navCache) _navCache.delete(s);
    return ensureDefenseState(s);
  }

  // ---------------------------------------------------------------------------
  // 2. Modular Blast Barricades (4-6 freely movable segments)
  // ---------------------------------------------------------------------------
  function validateBarricadeSpot(s, x, z, ignoreId, plateauR) {
    var pR = (typeof plateauR === 'number' && plateauR > 0) ? plateauR : DEFAULT_PLATEAU_R;
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return { ok: false, reason: 'Invalid barricade coordinates.' };
    }
    if (hypot(x, z) > pR - 0.5) {
      return { ok: false, reason: 'Outside the base plateau.' };
    }
    var L = getLayout(s);
    var hq = L.hq || { x: 0, z: 0 };
    if (hypot(x - hq.x, z - hq.z) < BARRICADE_TUNE.hqClear) {
      return { ok: false, reason: 'Too close to Forward Command.' };
    }
    for (var id in L) {
      if (!Object.prototype.hasOwnProperty.call(L, id) || id === 'hq') continue;
      var b = L[id];
      if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      var clear = (b.kind === 'turret' || id.indexOf('turret_') === 0) ? 1.5 : BARRICADE_TUNE.bldgClear;
      if (hypot(x - b.x, z - b.z) < clear) {
        return { ok: false, reason: 'Overlaps a permanent building.' };
      }
    }
    var bd = ensureDefenseState(s);
    for (var i = 0; i < bd.barricades.length; i++) {
      var o = bd.barricades[i];
      if (!o || o.id === ignoreId) continue;
      if (hypot(x - o.x, z - o.z) < BARRICADE_TUNE.minSpacing) {
        return { ok: false, reason: 'Too close to another Blast Barricade.' };
      }
    }
    return { ok: true };
  }

  function placeBarricade(s, x, z, opts) {
    var bd = ensureDefenseState(s);
    opts = opts || {};
    if (bd.barricades.length >= BARRICADE_TUNE.maxCount) {
      return { ok: false, reason: 'Maximum ' + BARRICADE_TUNE.maxCount + ' Blast Barricades placed.' };
    }
    var sx = Math.round(x * 4) / 4;
    var sz = Math.round(z * 4) / 4;
    var chk = validateBarricadeSpot(s, sx, sz, null, opts.plateauR);
    if (!chk.ok) return chk;

    var lvl = clamp(opts.level || 1, 1, BARRICADE_TUNE.maxLevel);
    var lvlDef = BARRICADE_TUNE.levels[lvl] || BARRICADE_TUNE.levels[1];
    bd.barricadeSeq = (bd.barricadeSeq || 0) + 1;
    var id = opts.id || ('bar_' + bd.barricadeSeq);
    var bar = {
      id: id,
      x: sx,
      z: sz,
      angle: Number.isFinite(opts.angle) ? opts.angle : 0,
      length: Number.isFinite(opts.length) ? opts.length : BARRICADE_TUNE.length,
      thickness: Number.isFinite(opts.thickness) ? opts.thickness : BARRICADE_TUNE.thickness,
      level: lvl,
      hp: Number.isFinite(opts.hp) ? opts.hp : lvlDef.hp,
      maxHp: lvlDef.hp,
      armor: lvlDef.armor,
    };
    bd.barricades.push(bar);
    invalidateNavGrid(s);
    return { ok: true, id: id, barricade: bar, count: bd.barricades.length };
  }

  function moveBarricade(s, id, x, z, angle, opts) {
    var bd = ensureDefenseState(s);
    opts = opts || {};
    var bar = null;
    for (var i = 0; i < bd.barricades.length; i++) {
      if (bd.barricades[i].id === id) { bar = bd.barricades[i]; break; }
    }
    if (!bar) return { ok: false, reason: 'Barricade not found.' };
    var sx = Math.round(x * 4) / 4;
    var sz = Math.round(z * 4) / 4;
    var chk = validateBarricadeSpot(s, sx, sz, id, opts.plateauR);
    if (!chk.ok) return chk;
    bar.x = sx;
    bar.z = sz;
    if (Number.isFinite(angle)) bar.angle = angle;
    invalidateNavGrid(s);
    return { ok: true, id: id, barricade: bar };
  }

  function removeBarricade(s, id) {
    var bd = ensureDefenseState(s);
    var idx = -1;
    for (var i = 0; i < bd.barricades.length; i++) {
      if (bd.barricades[i].id === id) { idx = i; break; }
    }
    if (idx < 0) return { ok: false, reason: 'Barricade not found.' };
    var removed = bd.barricades.splice(idx, 1)[0];
    invalidateNavGrid(s);
    return { ok: true, id: id, removed: removed, count: bd.barricades.length };
  }

  function upgradeBarricade(s, id, opts) {
    var bd = ensureDefenseState(s);
    opts = opts || {};
    var bar = null;
    for (var i = 0; i < bd.barricades.length; i++) {
      if (bd.barricades[i].id === id) { bar = bd.barricades[i]; break; }
    }
    if (!bar) return { ok: false, reason: 'Barricade not found.' };
    if (bar.level >= BARRICADE_TUNE.maxLevel) {
      return { ok: false, reason: 'Barricade is already at max level.' };
    }
    var nextLvl = bar.level + 1;
    var def = BARRICADE_TUNE.levels[nextLvl];
    if (!opts.free) {
      if (!canAfford(s, def.cost)) {
        return { ok: false, reason: 'Not enough resources to upgrade barricade.', cost: def.cost };
      }
      payCost(s, def.cost);
    }
    bar.level = nextLvl;
    bar.maxHp = def.hp;
    bar.hp = def.hp;
    bar.armor = def.armor;
    invalidateNavGrid(s);
    return { ok: true, id: id, level: nextLvl, barricade: bar };
  }

  // ---------------------------------------------------------------------------
  // 3. Specialized Base Turret Roles
  // ---------------------------------------------------------------------------
  function getTurretRole(s, turretId) {
    var bd = ensureDefenseState(s);
    var r = bd.turretRoles[turretId];
    return (r && TURRET_ROLES[r]) ? r : 'autocannon';
  }

  function setTurretRole(s, turretId, role) {
    var bd = ensureDefenseState(s);
    if (!TURRET_ROLES[role]) {
      return { ok: false, reason: 'Unknown turret role: ' + role };
    }
    var L = getLayout(s);
    var entry = L[turretId];
    if (!entry || (entry.kind !== 'turret' && String(turretId).indexOf('turret_') !== 0)) {
      return { ok: false, reason: 'Turret not found in base layout: ' + turretId };
    }
    bd.turretRoles[turretId] = role;
    // Update live siege turret immediately if swapping during prep or live fight
    if (bd.live && bd.live.structures && bd.live.structures[turretId]) {
      var st = bd.live.structures[turretId];
      var roleDef = TURRET_ROLES[role];
      var hpFrac = st.maxHp > 0 ? clamp(st.hp / st.maxHp, 0, 1) : 1;
      st.role = role;
      st.maxHp = roleDef.hp;
      st.hp = st.disabled ? 0 : Math.max(1, Math.round(roleDef.hp * hpFrac));
    }
    return { ok: true, turretId: turretId, role: role, spec: TURRET_ROLES[role] };
  }

  // ---------------------------------------------------------------------------
  // 4. Era Detection, Combined-Arms Rosters & Power Rating
  // ---------------------------------------------------------------------------
  function detectEra(s) {
    if (!s) return 1;
    var depth = Number.isFinite(s.depth) ? s.depth : 1;
    var wave = Number.isFinite(s.worldWave) ? s.worldWave : 1;
    var rb = Number.isFinite(s.rollbacks) ? s.rollbacks : 0;
    var emp = s.galaxy && s.galaxy.empires;
    if (depth >= 10 || wave >= 5 || (emp && emp['null'] && emp['null'].met)) return 5;
    if (depth >= 7 || wave >= 4 || rb >= 1) return 4;
    if (depth >= 5 || wave >= 3 || (emp && emp.archon && emp.archon.met)) return 3;
    if (depth >= 3 || wave >= 2 || (emp && emp.mycelia && emp.mycelia.met)) return 2;
    return 1;
  }

  function pickFactionForEra(bd, era, forcedFaction) {
    if (forcedFaction && FACTION_META[forcedFaction]) return forcedFaction;
    var pool = ['static'];
    if (era >= 2) pool.push('mycelia');
    if (era >= 3) pool.push('archon');
    if (era >= 4) pool.push('vex');
    if (era >= 5) pool.push('null');
    // Bias toward newer era factions while keeping variety
    if (era >= 2 && nextRand(bd) < 0.65) {
      return pool[pool.length - 1];
    }
    var idx = Math.floor(nextRand(bd) * pool.length);
    return pool[idx];
  }

  function buildCombinedArmsRoster(bd, faction, era) {
    var scale = 1 + (era - 1) * 0.22;
    var composition;
    if (faction === 'mycelia') {
      composition = [
        { type: 'br_burl', count: 2 + Math.floor(era / 3) },
        { type: 'br_spitcap', count: 2 + Math.floor(era / 2) },
        { type: 'br_sickle', count: 2 + Math.floor(era / 2) },
      ];
    } else if (faction === 'archon') {
      composition = [
        { type: 'sy_seal', count: 2 + Math.floor(era / 3) },
        { type: 'sy_gnomon', count: 2 },
        { type: 'sy_censor', count: 2 + Math.floor(era / 3) },
      ];
    } else if (faction === 'vex') {
      composition = [
        { type: 'vex_carapace', count: 2 },
        { type: 'vex_burrower', count: 2 + Math.floor(era / 3) },
        { type: 'vex_spitter', count: 2 },
      ];
    } else if (faction === 'null') {
      composition = [
        { type: 'nu_shutter', count: 2 },
        { type: 'nu_after', count: 2 + Math.floor(era / 3) },
        { type: 'nu_longwave', count: 2 },
      ];
    } else {
      composition = [
        { type: 'st_breacher', count: 2 + Math.floor(era / 3) },
        { type: 'st_warden', count: 1 + Math.floor(era / 2) },
        { type: 'st_mortar', count: 1 + Math.floor((era + 1) / 3) },
        { type: 'st_raider', count: 2 },
      ];
    }

    var totalUnits = 0;
    var power = 0;
    var summary = [];
    for (var i = 0; i < composition.length; i++) {
      var item = composition[i];
      var u = ENEMY_UNITS[item.type];
      totalUnits += item.count;
      var unitPow = ((u.hp + (u.shield || 0) * 1.1) * 0.14 + u.dmg * u.fireRate * 1.6) * scale;
      power += unitPow * item.count;
      summary.push({
        type: item.type,
        name: u.name,
        plural: u.plural,
        count: item.count,
        ignoresWalls: !!u.ignoresWalls,
      });
    }
    return {
      faction: faction,
      factionName: FACTION_META[faction].name,
      era: era,
      scale: Math.round(scale * 100) / 100,
      totalUnits: totalUnits,
      power: Math.round(power),
      entries: summary,
    };
  }

  function estimateDefensePower(s) {
    var bd = ensureDefenseState(s);
    var turrets = getTurretIds(s);
    var power = 65; // HQ baseline + Precision Laser / abilities
    var roleCounts = { autocannon: 0, rail: 0, arc: 0, repair: 0 };
    for (var i = 0; i < turrets.length; i++) {
      var r = getTurretRole(s, turrets[i]);
      roleCounts[r] = (roleCounts[r] || 0) + 1;
      power += r === 'repair' ? 75 : 95;
    }
    // Synergy bonus for combined-arms turret roles
    var distinctRoles = 0;
    for (var rk in roleCounts) if (roleCounts[rk] > 0) distinctRoles++;
    if (distinctRoles >= 2) power += distinctRoles * 28;

    // Barricade funnel strength
    for (var bi = 0; bi < bd.barricades.length; bi++) {
      power += 24 + (bd.barricades[bi].level || 1) * 14;
    }

    // Garrisoned dropships contribute modest auto-defend support
    if (Array.isArray(s.dropships)) {
      for (var di = 0; di < s.dropships.length; di++) {
        var ship = s.dropships[di];
        if (!ship || !ship.units) continue;
        for (var uk in ship.units) {
          power += (ship.units[uk] || 0) * 10;
        }
      }
    }

    if (bd.fortified && bd.fortified.remainingSecs > 0) {
      power *= FORTIFIED_TUNE.turretMult;
    }
    return Math.round(power);
  }

  function computeBountyPreview(era, baited, isLive) {
    var mult = (baited ? RADAR_TUNE.baitBountyMul : 1.0) * (isLive ? 1.0 : RADAR_TUNE.autoBountyMul);
    return {
      salvage: Math.round((95 + era * 45) * mult),
      alloy: Math.round((160 + era * 85) * mult),
      power: Math.round((100 + era * 55) * mult),
      patchbayProgress: Math.round((25 + era * 5) * mult),
      beryl: isLive ? (era >= 4 || baited ? 2 : 1) : (era >= 3 ? 1 : 0),
      gearRoll: true,
      fortifiedMins: Math.round(FORTIFIED_TUNE.duration / 60),
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Zero-Anxiety Player-Paced Siege Radar State Machine
  // ---------------------------------------------------------------------------
  function queueRadarAlert(s, opts) {
    var bd = ensureDefenseState(s);
    opts = opts || {};
    var era = Number.isFinite(opts.era) ? clamp(Math.floor(opts.era), 1, 5) : detectEra(s);
    var faction = pickFactionForEra(bd, era, opts.faction);
    var flank = (opts.flank && FLANK_LABELS[opts.flank])
      ? opts.flank
      : FLANK_ORDER[Math.floor(nextRand(bd) * FLANK_ORDER.length)];
    var baited = !!opts.baited;
    var roster = buildCombinedArmsRoster(bd, faction, era);
    var defPower = estimateDefensePower(s);
    var autoOdds = autoDefenseOdds(defPower, roster.power);

    bd.siegeSeq = (bd.siegeSeq || 0) + 1;
    bd.phase = 'alert';
    bd.nextAlertIn = 0;
    bd.alert = {
      id: 'siege_' + bd.siegeSeq,
      seq: bd.siegeSeq,
      era: era,
      faction: faction,
      factionName: roster.factionName,
      flank: flank,
      flankLabel: FLANK_LABELS[flank],
      baited: baited,
      roster: roster,
      attackerPower: roster.power,
      defensePower: defPower,
      autoOdds: Math.round(autoOdds * 100) / 100,
      waitingSecs: 0,
      countdownSecs: null, // Explicitly NO countdown — zero anxiety!
      stakesText: RADAR_TUNE.stakesText,
      bountyLive: computeBountyPreview(era, baited, true),
      bountyAuto: computeBountyPreview(era, baited, false),
      choices: ['startLiveDefense', 'autoResolveDefense'],
    };
    return bd.alert;
  }

  function tickSiegeRadar(s, dt) {
    var bd = ensureDefenseState(s);
    if (!Number.isFinite(dt) || dt <= 0) return { phase: bd.phase, alert: bd.alert };

    // Tick active buffs/interference smoothly
    if (bd.fortified) {
      bd.fortified.remainingSecs = Math.max(0, bd.fortified.remainingSecs - dt);
      if (bd.fortified.remainingSecs <= 0) bd.fortified = null;
    }
    if (bd.interference) {
      bd.interference.remainingSecs = Math.max(0, bd.interference.remainingSecs - dt);
      if (bd.interference.remainingSecs <= 0) bd.interference = null;
    }

    if (bd.phase === 'idle') {
      bd.nextAlertIn = Math.max(0, bd.nextAlertIn - dt);
      if (bd.nextAlertIn <= 0) {
        queueRadarAlert(s, { baited: false });
      }
      return { phase: bd.phase, alert: bd.alert, nextAlertIn: bd.nextAlertIn };
    }

    if (bd.phase === 'alert') {
      // Zero-Anxiety Guarantee: wait INDEFINITELY without auto-starting or auto-failing!
      if (bd.alert) bd.alert.waitingSecs = (bd.alert.waitingSecs || 0) + dt;
      return { phase: 'alert', alert: bd.alert };
    }

    if (bd.phase === 'prep' || bd.phase === 'live') {
      return tickHomeDefense(s, dt);
    }

    return { phase: bd.phase, alert: bd.alert };
  }

  function baitStrike(s, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase === 'prep' || bd.phase === 'live') {
      return { ok: false, reason: 'A home defense siege is already underway.' };
    }
    opts = opts || {};
    var alert = queueRadarAlert(s, {
      baited: true,
      flank: opts.flank,
      faction: opts.faction,
      era: opts.era,
    });
    return { ok: true, alert: alert, phase: bd.phase };
  }

  // ---------------------------------------------------------------------------
  // 6. Bounty, Gear Roll, Restoration & 1-Line Layout Coach
  // ---------------------------------------------------------------------------
  function rollDefenseGear(bd, era, isLive) {
    var slot = GEAR_SLOTS[Math.floor(nextRand(bd) * GEAR_SLOTS.length)];
    var affix = GEAR_AFFIXES[Math.floor(nextRand(bd) * GEAR_AFFIXES.length)];
    var r = nextRand(bd);
    var rarity = (isLive && (r > 0.72 || era >= 4)) ? 'rare' : (r > 0.35 ? 'uncommon' : 'common');
    var mult = rarity === 'rare' ? 1.8 : rarity === 'uncommon' ? 1.35 : 1.0;
    var val = Math.round(affix.base * (1 + (era - 1) * 0.2) * mult * 1000) / 1000;
    var gear = {
      id: 'defgear_' + bd.siegeSeq + '_' + (bd.bountyGear.length + 1),
      slot: slot,
      rarity: rarity,
      affix: affix.key,
      label: affix.label,
      value: val,
      name: rarity.charAt(0).toUpperCase() + rarity.slice(1) + ' ' + slot.charAt(0).toUpperCase() + slot.slice(1) + ' (' + affix.label + ')',
    };
    bd.bountyGear.push(gear);
    return gear;
  }

  function grantDefenseBounty(s, alert, isLive) {
    var bd = ensureDefenseState(s);
    var preview = computeBountyPreview(alert.era, alert.baited, isLive);
    s.res.salvage = (s.res.salvage || 0) + preview.salvage;
    s.res.alloy = (s.res.alloy || 0) + preview.alloy;
    s.res.power = (s.res.power || 0) + preview.power;
    if (preview.beryl > 0) {
      s.res.keys = (s.res.keys || 0) + preview.beryl;
    }
    // Patchbay chip progress
    bd.patchbayChips.progress = (bd.patchbayChips.progress || 0) + preview.patchbayProgress;
    var chipsEarned = 0;
    while (bd.patchbayChips.progress >= 100) {
      bd.patchbayChips.progress -= 100;
      bd.patchbayChips.unlocked = (bd.patchbayChips.unlocked || 0) + 1;
      chipsEarned++;
    }
    var gear = rollDefenseGear(bd, alert.era, isLive);
    bd.fortified = {
      remainingSecs: FORTIFIED_TUNE.duration,
      outputMult: FORTIFIED_TUNE.outputMult,
      turretMult: FORTIFIED_TUNE.turretMult,
      label: 'Fortified (+15% output & +20% turret fire for 30m)',
    };
    bd.interference = null;
    bd.stats.wins = (bd.stats.wins || 0) + 1;
    if (isLive) bd.stats.liveWins = (bd.stats.liveWins || 0) + 1;
    else bd.stats.autoWins = (bd.stats.autoWins || 0) + 1;
    if (alert.baited) bd.stats.baitedWins = (bd.stats.baitedWins || 0) + 1;
    s.stats.defended = (s.stats.defended || 0) + 1;

    return {
      salvage: preview.salvage,
      alloy: preview.alloy,
      power: preview.power,
      beryl: preview.beryl,
      gear: gear,
      patchbayProgress: preview.patchbayProgress,
      patchbayChipsEarned: chipsEarned,
      fortified: bd.fortified,
    };
  }

  function restoreAllBaseStructures(s) {
    var bd = ensureDefenseState(s);
    var restored = 0;
    for (var i = 0; i < bd.barricades.length; i++) {
      var bar = bd.barricades[i];
      var def = BARRICADE_TUNE.levels[clamp(bar.level || 1, 1, BARRICADE_TUNE.maxLevel)] || BARRICADE_TUNE.levels[1];
      bar.maxHp = def.hp;
      bar.hp = def.hp;
      bar.disabled = false;
      restored++;
    }
    var L = getLayout(s);
    for (var id in L) {
      if (!Object.prototype.hasOwnProperty.call(L, id)) continue;
      if (L[id] && L[id].disabled) {
        delete L[id].disabled;
        restored++;
      }
    }
    invalidateNavGrid(s);
    return restored;
  }

  function buildCoachLine(s, alert, outcomeKind, live) {
    var bd = ensureDefenseState(s);
    var flankLabel = alert ? alert.flankLabel : 'Perimeter';
    var topEnemyPlural = 'attackers';
    var topEnemyType = null;

    if (live && live.damageByUnitType) {
      var bestDmg = -1;
      for (var t in live.damageByUnitType) {
        if (live.damageByUnitType[t] > bestDmg) {
          bestDmg = live.damageByUnitType[t];
          topEnemyType = t;
        }
      }
    }
    if (!topEnemyType && alert && alert.roster && alert.roster.entries.length) {
      // Pick signature threat unit
      for (var i = 0; i < alert.roster.entries.length; i++) {
        var e = alert.roster.entries[i];
        if (e.type === 'st_mortar' || e.type === 'vex_burrower' || e.type === 'nu_after' || e.type === 'sy_gnomon') {
          topEnemyType = e.type;
          break;
        }
      }
      if (!topEnemyType) topEnemyType = alert.roster.entries[0].type;
    }
    if (topEnemyType && ENEMY_UNITS[topEnemyType]) {
      topEnemyPlural = ENEMY_UNITS[topEnemyType].plural;
    }

    var firstShipName = 'Alpha';
    if (Array.isArray(s.dropships) && s.dropships.length && s.dropships[0].name) {
      firstShipName = String(s.dropships[0].name).replace(/^Dropship\s+/i, '');
    }

    if (outcomeKind === 'win') {
      if (live && live.signalSurgeCount > 0) {
        return flankLabel + ' flank held despite Signal Surge — tuck non-defense buildings deeper inside your turret arc to deny attackers +15% bursts.';
      }
      return flankLabel + ' flank held cleanly against ' + topEnemyPlural + ' — Defense Bounty secured and Fortified buff active.';
    }

    // Specific defeat diagnosis
    if (topEnemyType && unitIgnoresWalls(topEnemyType)) {
      return flankLabel + ' flank breached by ' + topEnemyPlural + ' — phase/burrow units bypass barricades; set an Arc Pylon near Forward Command or scramble ' + firstShipName + '.';
    }
    if (live && live.signalSurgeCount > 0) {
      var firstLost = live.disabledBuildings && live.disabledBuildings[0];
      var bName = (firstLost && NON_DEFENSE_BUILDINGS[firstLost]) || 'a non-defense building';
      return flankLabel + ' flank overrun after ' + bName + ' triggered Signal Surge — shield economy structures behind Blast Barricades or scramble ' + firstShipName + '.';
    }
    var turrets = getTurretIds(s);
    var hasRail = false, hasArc = false;
    for (var ti = 0; ti < turrets.length; ti++) {
      var r = getTurretRole(s, turrets[ti]);
      if (r === 'rail') hasRail = true;
      if (r === 'arc') hasArc = true;
    }
    if (topEnemyType === 'st_mortar' || topEnemyType === 'sy_gnomon' || topEnemyType === 'vex_spitter' || topEnemyType === 'nu_longwave') {
      return flankLabel + ' flank breached by ' + topEnemyPlural + ' — shift a Rail Tower ' + flankLabel.toLowerCase() + ' or scramble ' + firstShipName + '.';
    }
    if (!hasArc) {
      return flankLabel + ' flank breached by ' + topEnemyPlural + ' — swap a choke turret to Arc Pylon for 35% slow + EMP stun, or scramble ' + firstShipName + '.';
    }
    if (!hasRail) {
      return flankLabel + ' flank breached by ' + topEnemyPlural + ' — swap a turret to Rail Tower to snipe heavies or scramble ' + firstShipName + '.';
    }
    return flankLabel + ' flank breached by ' + topEnemyPlural + ' — funnel the approach with Blast Barricades and scramble ' + firstShipName + '.';
  }

  function scheduleNextAlert(bd) {
    bd.nextAlertIn = Math.round(randRange(bd, RADAR_TUNE.minIntervalSecs, RADAR_TUNE.maxIntervalSecs));
  }

  function finalizeSiege(s, won, isLive, liveRef) {
    var bd = ensureDefenseState(s);
    var alert = bd.alert || (liveRef && liveRef.alert);
    // 100% post-siege auto-restore of all disabled structures & barricades!
    restoreAllBaseStructures(s);

    var outcome;
    if (won) {
      var bounty = grantDefenseBounty(s, alert, isLive);
      outcome = {
        id: alert ? alert.id : ('siege_' + bd.siegeSeq),
        result: 'win',
        mode: isLive ? 'live' : 'auto',
        flank: alert ? alert.flank : 'north',
        faction: alert ? alert.faction : 'static',
        bounty: bounty,
        buildingsLost: 0,
        resourcesLost: 0,
        outpostsLost: 0,
        signalSurges: liveRef ? liveRef.signalSurgeCount : 0,
        allRestored: true,
        coachLine: buildCoachLine(s, alert, 'win', liveRef),
      };
    } else {
      // ZERO buildings destroyed, ZERO stockpiles stolen, ZERO outposts lost!
      bd.interference = {
        remainingSecs: INTERFERENCE_TUNE.duration,
        mult: INTERFERENCE_TUNE.mult,
        penaltyPct: INTERFERENCE_TUNE.penaltyPct,
        label: 'Signal Interference (-15% output for 5m)',
      };
      bd.stats.losses = (bd.stats.losses || 0) + 1;
      outcome = {
        id: alert ? alert.id : ('siege_' + bd.siegeSeq),
        result: 'loss',
        mode: isLive ? 'live' : 'auto',
        flank: alert ? alert.flank : 'north',
        faction: alert ? alert.faction : 'static',
        bounty: null,
        interference: bd.interference,
        buildingsLost: 0,
        resourcesLost: 0,
        outpostsLost: 0,
        signalSurges: liveRef ? liveRef.signalSurgeCount : 0,
        allRestored: true,
        coachLine: buildCoachLine(s, alert, 'loss', liveRef),
      };
    }

    bd.lastOutcome = outcome;
    bd.phase = 'idle';
    bd.alert = null;
    bd.prepT = 0;
    bd.live = null;
    scheduleNextAlert(bd);
    return outcome;
  }

  // The chance Auto-Defend holds: the one figure both the Base Defense card shows and the resolver rolls against.
  // Defense at 95% of the attackers or better always holds; below that it is a roll.
  function autoDefenseOdds(defPower, attackerPower) {
    if (defPower >= attackerPower * 0.95) return 1;
    return clamp(defPower / Math.max(1, defPower + attackerPower * 0.85), 0.1, 0.96);
  }

  function autoResolveDefense(s, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'alert' && bd.phase !== 'prep') {
      return { ok: false, reason: 'No queued Radar Alert to auto-resolve.' };
    }
    opts = opts || {};
    var alert = bd.alert;
    var defPower = estimateDefensePower(s);
    var odds = autoDefenseOdds(defPower, alert.attackerPower);
    var won;
    if (typeof opts.forceWin === 'boolean') {
      won = opts.forceWin;
    } else {
      won = odds >= 1 ? true : (nextRand(bd) < odds);
    }
    var outcome = finalizeSiege(s, won, false, null);
    return { ok: true, outcome: outcome, odds: Math.round(odds * 100) / 100 };
  }

  // ---------------------------------------------------------------------------
  // 7. Live Home Defense Initialization & Symmetric Active Combat Engine
  // ---------------------------------------------------------------------------
  function buildLiveRuntime(s, alert) {
    var bd = ensureDefenseState(s);
    var L = getLayout(s);
    var structures = {};
    var hq = L.hq || { x: 0, z: 0 };
    var hqMaxHp = 1200 + (alert.era - 1) * 180;
    structures.hq = {
      id: 'hq',
      kind: 'hq',
      name: 'Forward Command',
      x: hq.x || 0,
      z: hq.z || 0,
      hp: hqMaxHp,
      maxHp: hqMaxHp,
      shield: 0,
      maxShield: TURRET_ROLES.repair.hqShieldMax,
      nonDefense: false,
      disabled: false,
    };

    for (var id in L) {
      if (!Object.prototype.hasOwnProperty.call(L, id) || id === 'hq') continue;
      var b = L[id];
      if (!b || (b.status && b.status !== 'built')) continue;
      var isTurret = b.kind === 'turret' || id.indexOf('turret_') === 0;
      if (isTurret) {
        var role = getTurretRole(s, id);
        var spec = TURRET_ROLES[role];
        structures[id] = {
          id: id,
          kind: 'turret',
          name: spec.name,
          role: role,
          x: b.x,
          z: b.z,
          hp: spec.hp,
          maxHp: spec.hp,
          cd: 0,
          shotCount: 0,
          nonDefense: false,
          disabled: false,
        };
      } else {
        var isNonDef = !!NON_DEFENSE_BUILDINGS[id];
        structures[id] = {
          id: id,
          kind: 'building',
          name: BUILDING_NAMES[id] || id,
          x: b.x,
          z: b.z,
          hp: 320,
          maxHp: 320,
          nonDefense: isNonDef,
          disabled: false,
        };
      }
    }

    var liveBarricades = [];
    for (var bi = 0; bi < bd.barricades.length; bi++) {
      var bar = bd.barricades[bi];
      var lvl = clamp(bar.level || 1, 1, BARRICADE_TUNE.maxLevel);
      var def = BARRICADE_TUNE.levels[lvl] || BARRICADE_TUNE.levels[1];
      liveBarricades.push({
        id: bar.id,
        kind: 'barricade',
        x: bar.x,
        z: bar.z,
        angle: bar.angle || 0,
        length: bar.length || BARRICADE_TUNE.length,
        thickness: bar.thickness || BARRICADE_TUNE.thickness,
        level: lvl,
        hp: def.hp,
        maxHp: def.hp,
        armor: def.armor,
        disabled: false,
      });
    }

    return {
      alert: alert,
      elapsed: 0,
      spawned: false,
      unitSeq: 0,
      signal: 12,
      maxSignal: 20,
      signalRegen: 0.9,
      broadcastCds: { spike: 0, blackout: 0, surge: 0, beacon: 0, hijack: 0 },
      abilityCds: { hq_laser: 0, overcharge: 0, decoy: 0 },
      overchargeT: 0,
      signalSurgeT: 0,
      signalSurgeCount: 0,
      disabledBuildings: [],
      structures: structures,
      barricades: liveBarricades,
      enemies: [],
      squads: [],
      scrambledShips: {},
      zones: [],       // surge fields
      beacons: [],     // relay beacons
      decoys: [],      // decoy beacons
      events: [],
      damageByUnitType: {},
      turretStats: { autocannon: 0, rail: 0, arc: 0, repairHealed: 0, hqShielded: 0 },
    };
  }

  function spawnSiegeWave(s) {
    var bd = ensureDefenseState(s);
    var live = bd.live;
    if (!live || live.spawned) return;
    live.spawned = true;

    var alert = live.alert;
    var grid = getNavGrid(s);
    var drop = flankDropPoint(alert.flank, grid.plateauR);
    var perpX = (alert.flank === 'north' || alert.flank === 'south') ? 1 : 0;
    var perpZ = (alert.flank === 'east' || alert.flank === 'west') ? 1 : 0;
    var entries = alert.roster.entries;
    var scale = alert.roster.scale;
    var slot = 0;

    for (var i = 0; i < entries.length; i++) {
      var item = entries[i];
      var def = ENEMY_UNITS[item.type];
      for (var c = 0; c < item.count; c++) {
        live.unitSeq++;
        var spread = ((slot % 5) - 2) * 1.4;
        var depthOff = Math.floor(slot / 5) * 1.6;
        var dirInX = drop.x === 0 ? 0 : (drop.x > 0 ? 1 : -1);
        var dirInZ = drop.z === 0 ? 0 : (drop.z > 0 ? 1 : -1);
        var sx = clamp(drop.x + perpX * spread + dirInX * depthOff * 0.4, -grid.extent + 0.5, grid.extent - 0.5);
        var sz = clamp(drop.z + perpZ * spread + dirInZ * depthOff * 0.4, -grid.extent + 0.5, grid.extent - 0.5);
        var maxHp = Math.round(def.hp * scale);
        var maxShield = Math.round((def.shield || 0) * scale);
        var route = computeUnitPath(grid, def, sx, sz, grid.hq.x, grid.hq.z);

        live.enemies.push({
          id: 'en_' + live.unitSeq,
          type: def.id,
          name: def.name,
          faction: def.faction,
          x: sx,
          z: sz,
          hp: maxHp,
          maxHp: maxHp,
          shield: maxShield,
          maxShield: maxShield,
          dmg: Math.round(def.dmg * scale * 10) / 10,
          fireRate: def.fireRate,
          range: def.range,
          speed: def.speed,
          armor: def.armor || 0,
          wallDmgMul: def.wallDmgMul || 1.0,
          bldgDmgMul: def.bldgDmgMul || 1.0,
          splashR: def.splashR || 0,
          tags: def.tags.slice(),
          ignoresWalls: !!def.ignoresWalls,
          cd: 0.3 + (slot % 3) * 0.15,
          slowT: 0,
          slowPct: 0,
          stunT: 0,
          hijackT: 0,
          waypoints: route.waypoints,
          wpIdx: 1,
          breachTargetId: route.breachTarget ? route.breachTarget.id : null,
          navRevSeen: bd.navRev,
          dead: false,
        });
        slot++;
      }
    }
    live.events.push({ t: live.elapsed, kind: 'wave_spawn', flank: alert.flank, count: live.enemies.length });
  }

  function startLiveDefense(s) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'alert') {
      return { ok: false, reason: 'No queued Radar Alert to launch.' };
    }
    bd.phase = 'prep';
    bd.prepT = RADAR_TUNE.prepSecs; // Crisp 5s prep beat
    bd.live = buildLiveRuntime(s, bd.alert);
    invalidateNavGrid(s);
    return { ok: true, phase: 'prep', prepT: bd.prepT, alert: bd.alert };
  }

  // ---------------------------------------------------------------------------
  // 8. Scramble Garrisoned Dropships & Symmetric Raid Orders
  // ---------------------------------------------------------------------------
  function scrambleDropship(s, shipId) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'prep' && bd.phase !== 'live' || !bd.live) {
      return { ok: false, reason: 'Dropships can only be scrambled during an active defense or prep.' };
    }
    var ships = Array.isArray(s.dropships) ? s.dropships : [];
    var ship = null;
    if (shipId) {
      for (var i = 0; i < ships.length; i++) {
        if (ships[i] && ships[i].id === shipId) { ship = ships[i]; break; }
      }
    } else {
      for (var j = 0; j < ships.length; j++) {
        if (ships[j] && !bd.live.scrambledShips[ships[j].id]) { ship = ships[j]; break; }
      }
    }
    if (!ship) return { ok: false, reason: 'Garrisoned dropship not found or already scrambled.' };
    if (bd.live.scrambledShips[ship.id]) {
      return { ok: false, reason: (ship.name || ship.id) + ' is already scrambled.' };
    }

    var L = getLayout(s);
    var stripPos = L.hangar ? { x: L.hangar.x, z: L.hangar.z } : { x: 6.5, z: 4.0 };
    var unitsObj = ship.units || { scrapper: 2, lancer: 1 };
    var spawned = [];
    var idx = 0;
    for (var uType in unitsObj) {
      if (!Object.prototype.hasOwnProperty.call(unitsObj, uType)) continue;
      var cnt = Math.max(0, Math.floor(unitsObj[uType] || 0));
      var arch = SQUAD_ARCHETYPES[uType] || SQUAD_ARCHETYPES.lancer;
      for (var n = 0; n < cnt; n++) {
        bd.live.unitSeq++;
        var angle = (idx / Math.max(1, cnt + 2)) * Math.PI * 2;
        var sq = {
          id: 'sq_' + bd.live.unitSeq,
          shipId: ship.id,
          shipName: ship.name || ship.id,
          type: uType,
          name: arch.name,
          x: stripPos.x + Math.cos(angle) * 1.4,
          z: stripPos.z + Math.sin(angle) * 1.4,
          homeX: stripPos.x,
          homeZ: stripPos.z,
          hp: arch.hp,
          maxHp: arch.hp,
          dmg: arch.dmg,
          fireRate: arch.fireRate,
          range: arch.range,
          speed: arch.speed,
          healPerSec: arch.healPerSec || 0,
          splashR: arch.splashR || 0,
          cd: 0.2,
          order: 'engage', // 'engage' | 'move' | 'focus' | 'hold' | 'retreat'
          orderX: null,
          orderZ: null,
          focusId: null,
          retreated: false,
          dead: false,
        };
        bd.live.squads.push(sq);
        spawned.push(sq);
        idx++;
      }
    }
    if (!spawned.length) {
      return { ok: false, reason: (ship.name || ship.id) + ' has no troops aboard.' };
    }
    bd.live.scrambledShips[ship.id] = true;
    bd.live.events.push({ t: bd.live.elapsed, kind: 'scramble', shipId: ship.id, count: spawned.length });
    return { ok: true, shipId: ship.id, spawned: spawned.length, squads: spawned };
  }

  function issueDefenseOrder(s, shipIdOrAll, order, target) {
    var bd = ensureDefenseState(s);
    if ((bd.phase !== 'prep' && bd.phase !== 'live') || !bd.live) {
      return { ok: false, reason: 'No active home defense.' };
    }
    var normOrder = String(order || '').toLowerCase();
    if (!VALID_SQUAD_ORDERS[normOrder]) {
      return { ok: false, reason: 'Invalid squad order: ' + order };
    }
    if (normOrder === 'flare') normOrder = 'move';
    var isAll = !shipIdOrAll || String(shipIdOrAll).toUpperCase() === 'ALL';
    target = target || {};

    var affected = 0;
    for (var i = 0; i < bd.live.squads.length; i++) {
      var sq = bd.live.squads[i];
      if (sq.dead || sq.retreated) continue;
      if (!isAll && sq.shipId !== shipIdOrAll && sq.id !== shipIdOrAll) continue;
      sq.order = normOrder;
      if (normOrder === 'move' || normOrder === 'hold') {
        sq.orderX = Number.isFinite(target.x) ? target.x : sq.x;
        sq.orderZ = Number.isFinite(target.z) ? target.z : sq.z;
        sq.focusId = null;
      } else if (normOrder === 'focus') {
        var fid = typeof target === 'string' ? target : target.targetId;
        if (!fid && Number.isFinite(target.x) && Number.isFinite(target.z)) {
          // Pick enemy nearest to aim point
          var bestD = INF;
          for (var ei = 0; ei < bd.live.enemies.length; ei++) {
            var en = bd.live.enemies[ei];
            if (en.dead) continue;
            var d2 = dist2(target.x, target.z, en.x, en.z);
            if (d2 < bestD) { bestD = d2; fid = en.id; }
          }
        }
        sq.focusId = fid || null;
      } else if (normOrder === 'retreat') {
        sq.orderX = sq.homeX;
        sq.orderZ = sq.homeZ;
        sq.focusId = null;
      } else {
        sq.orderX = null;
        sq.orderZ = null;
        sq.focusId = null;
      }
      affected++;
    }
    if (affected === 0) {
      return { ok: false, reason: 'No matching scrambled squads found.' };
    }
    bd.live.events.push({ t: bd.live.elapsed, kind: 'order', scope: isAll ? 'ALL' : shipIdOrAll, order: normOrder, affected: affected });
    return { ok: true, order: normOrder, scope: isAll ? 'ALL' : shipIdOrAll, affected: affected };
  }

  // ---------------------------------------------------------------------------
  // 9. Lantern Broadcast Mirror & Home-Base Defense Abilities
  // ---------------------------------------------------------------------------
  function applyEnemyDamage(live, enemy, rawDmg, opts) {
    if (!enemy || enemy.dead) return 0;
    opts = opts || {};
    var dmg = rawDmg;
    var shieldMul = opts.shieldMul || 1.0;
    var armorPen = clamp(opts.armorPen || 0, 0, 1);
    var totalDealt = 0;

    if (enemy.shield > 0) {
      var sDmg = dmg * shieldMul;
      var absorbed = Math.min(enemy.shield, sDmg);
      enemy.shield -= absorbed;
      totalDealt += absorbed;
      var remFrac = sDmg > 0 ? Math.max(0, 1 - absorbed / sDmg) : 0;
      dmg *= remFrac;
    }
    if (dmg > 0) {
      var effArmor = Math.max(0, (enemy.armor || 0) * (1 - armorPen));
      var hpDmg = dmg * (1 - effArmor);
      enemy.hp = Math.max(0, enemy.hp - hpDmg);
      totalDealt += hpDmg;
    }
    if (enemy.hp <= 0) {
      enemy.dead = true;
      live.events.push({ t: live.elapsed, kind: 'enemy_kill', id: enemy.id, type: enemy.type, by: opts.source || 'defense' });
    }
    return totalDealt;
  }

  function castDefenseBroadcast(s, kind, x, z, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'live' || !bd.live) {
      return { ok: false, reason: 'Lantern Broadcasts can only be cast during live defense.' };
    }
    var live = bd.live;
    var norm = kind === 'overclock' ? 'surge' : String(kind || '').toLowerCase();
    var spec = DEFENSE_BROADCASTS[norm];
    if (!spec) return { ok: false, reason: 'Unknown defense broadcast: ' + kind };

    opts = opts || {};
    var cdLeft = live.broadcastCds[norm] || 0;
    if (cdLeft > 0 && !opts.ignoreCd) {
      return { ok: false, reason: spec.name + ' is on cooldown (' + Math.ceil(cdLeft) + 's).' };
    }
    if (live.signal < spec.cost && !opts.free) {
      return { ok: false, reason: 'Insufficient Lantern Signal (' + Math.floor(live.signal) + '/' + spec.cost + ').' };
    }

    var tx = Number.isFinite(x) ? x : 0;
    var tz = Number.isFinite(z) ? z : 0;
    if (!opts.free) live.signal = Math.max(0, live.signal - spec.cost);
    live.broadcastCds[norm] = spec.cd;

    var hits = 0;
    var detail = {};

    if (norm === 'spike') {
      var primary = null, bestD = spec.radius * spec.radius;
      for (var i = 0; i < live.enemies.length; i++) {
        var e = live.enemies[i];
        if (e.dead) continue;
        var d2 = dist2(tx, tz, e.x, e.z);
        if (d2 <= bestD) { bestD = d2; primary = e; }
      }
      if (primary) {
        applyEnemyDamage(live, primary, spec.dmg, { armorPen: 0.35, source: 'spike' });
        hits++;
        // Arc to nearest secondary enemy
        var sec = null, secD = spec.arcR * spec.arcR;
        for (var j = 0; j < live.enemies.length; j++) {
          var e2 = live.enemies[j];
          if (e2.dead || e2.id === primary.id) continue;
          var ad2 = dist2(primary.x, primary.z, e2.x, e2.z);
          if (ad2 <= secD) { secD = ad2; sec = e2; }
        }
        if (sec) {
          applyEnemyDamage(live, sec, spec.arcDmg, { armorPen: 0.25, source: 'spike_arc' });
          hits++;
        }
        detail.primaryId = primary.id;
      }
    } else if (norm === 'blackout') {
      var r2 = spec.radius * spec.radius;
      for (var bi = 0; bi < live.enemies.length; bi++) {
        var be = live.enemies[bi];
        if (be.dead) continue;
        if (dist2(tx, tz, be.x, be.z) <= r2) {
          be.stunT = Math.max(be.stunT, spec.stunDur);
          be.shield = 0;
          hits++;
        }
      }
    } else if (norm === 'surge') {
      live.zones.push({
        kind: 'surge',
        x: tx,
        z: tz,
        radius: spec.radius,
        remainingSecs: spec.dur,
        fireMul: spec.fireMul,
        speedMul: spec.speedMul,
      });
      hits = 1;
    } else if (norm === 'beacon') {
      if (live.beacons.length >= spec.maxActive) live.beacons.shift();
      var beacon = {
        id: 'bcn_' + (++live.unitSeq),
        x: tx,
        z: tz,
        radius: spec.radius,
        remainingSecs: spec.dur,
        squadHeal: spec.squadHeal,
        structHeal: spec.structHeal,
        signalRegen: spec.signalRegen,
      };
      live.beacons.push(beacon);
      detail.beaconId = beacon.id;
      hits = 1;
    } else if (norm === 'hijack') {
      var target = null, bestScore = -1;
      var hr2 = spec.radius * spec.radius;
      for (var hi = 0; hi < live.enemies.length; hi++) {
        var he = live.enemies[hi];
        if (he.dead) continue;
        if (dist2(tx, tz, he.x, he.z) <= hr2) {
          var score = he.hp + he.dmg * 4;
          if (score > bestScore) { bestScore = score; target = he; }
        }
      }
      if (target) {
        target.hijackT = spec.dur;
        detail.hijackedId = target.id;
        hits = 1;
      }
    }

    live.events.push({ t: live.elapsed, kind: 'broadcast', broadcast: norm, x: tx, z: tz, hits: hits });
    return { ok: true, broadcast: norm, signalLeft: live.signal, hits: hits, detail: detail };
  }

  function castDefenseAbility(s, kind, x, z, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'live' || !bd.live) {
      return { ok: false, reason: 'Base defense abilities require an active live siege.' };
    }
    var live = bd.live;
    var norm = String(kind || '').toLowerCase();
    var spec = DEFENSE_ABILITIES[norm];
    if (!spec) return { ok: false, reason: 'Unknown defense ability: ' + kind };

    opts = opts || {};
    var cdLeft = live.abilityCds[norm] || 0;
    if (cdLeft > 0 && !opts.ignoreCd) {
      return { ok: false, reason: spec.name + ' is on cooldown (' + Math.ceil(cdLeft) + 's).' };
    }
    live.abilityCds[norm] = spec.cd;
    var tx = Number.isFinite(x) ? x : 0;
    var tz = Number.isFinite(z) ? z : 0;
    var hits = 0;

    if (norm === 'hq_laser') {
      var best = null, bestD = spec.radius * spec.radius;
      for (var i = 0; i < live.enemies.length; i++) {
        var e = live.enemies[i];
        if (e.dead) continue;
        var d2 = dist2(tx, tz, e.x, e.z);
        if (d2 <= bestD) { bestD = d2; best = e; }
      }
      if (best) {
        applyEnemyDamage(live, best, spec.dmg, { armorPen: 0.75, source: 'hq_laser' });
        hits = 1;
      }
    } else if (norm === 'overcharge') {
      live.overchargeT = spec.dur;
      hits = 1;
    } else if (norm === 'decoy') {
      var decoy = {
        id: 'decoy_' + (++live.unitSeq),
        x: tx,
        z: tz,
        hp: spec.hp,
        maxHp: spec.hp,
        tauntR: spec.tauntR,
        remainingSecs: spec.dur,
      };
      live.decoys.push(decoy);
      hits = 1;
    }

    live.events.push({ t: live.elapsed, kind: 'ability', ability: norm, x: tx, z: tz, hits: hits });
    return { ok: true, ability: norm, hits: hits };
  }

  function fireHqLaser(s, x, z, opts) { return castDefenseAbility(s, 'hq_laser', x, z, opts); }
  function triggerPerimeterOvercharge(s, opts) { return castDefenseAbility(s, 'overcharge', 0, 0, opts); }
  function deployDecoyBeacon(s, x, z, opts) { return castDefenseAbility(s, 'decoy', x, z, opts); }

  // ---------------------------------------------------------------------------
  // 10. Combat Simulation Tick (tickHomeDefense)
  // ---------------------------------------------------------------------------
  function pointInSurgeZone(live, x, z) {
    for (var i = 0; i < live.zones.length; i++) {
      var zc = live.zones[i];
      if (zc.kind === 'surge' && dist2(x, z, zc.x, zc.z) <= zc.radius * zc.radius) {
        return zc;
      }
    }
    return null;
  }

  function triggerSignalSurge(s, live, building) {
    var bd = ensureDefenseState(s);
    live.signalSurgeT = SIGNAL_SURGE_TUNE.duration;
    live.signalSurgeCount++;
    live.disabledBuildings.push(building.id);
    bd.stats.signalSurgesTriggered = (bd.stats.signalSurgesTriggered || 0) + 1;
    live.events.push({
      t: live.elapsed,
      kind: 'signal_surge',
      buildingId: building.id,
      buildingName: building.name,
      duration: SIGNAL_SURGE_TUNE.duration,
      bonusPct: Math.round(SIGNAL_SURGE_TUNE.speedBonus * 100),
    });
  }

  function damageStructureOrBarricade(s, live, target, rawDmg, attacker) {
    if (!target || target.disabled || target.hp <= 0) return;
    var dmg = rawDmg;
    var isBarricade = target.kind === 'barricade';
    var isDecoy = target.kind === 'decoy';
    if (isBarricade) {
      var dr = (target.armor || 0) + (live.overchargeT > 0 ? DEFENSE_ABILITIES.overcharge.barricadeDrBonus : 0);
      dmg *= Math.max(0.25, 1 - dr) * (attacker ? (attacker.wallDmgMul || 1.0) : 1.0);
    } else if (target.kind === 'building' || target.kind === 'turret' || target.kind === 'hq') {
      dmg *= (attacker ? (attacker.bldgDmgMul || 1.0) : 1.0);
    }

    if (attacker && attacker.type) {
      live.damageByUnitType[attacker.type] = (live.damageByUnitType[attacker.type] || 0) + dmg;
    }

    if (target.shield > 0) {
      var abs = Math.min(target.shield, dmg);
      target.shield -= abs;
      dmg -= abs;
    }
    if (dmg > 0) {
      target.hp = Math.max(0, target.hp - dmg);
    }

    if (target.hp <= 0 && !isDecoy) {
      target.disabled = true;
      if (isBarricade) {
        // Opening a breach immediately rebuilds the <1 ms nav-grid!
        invalidateNavGrid(s);
        live.events.push({ t: live.elapsed, kind: 'barricade_breached', id: target.id });
      } else if (target.nonDefense) {
        // Native Anti-Fodder Rule: disabling an unprotected non-defense building triggers 8s Signal Surge!
        invalidateNavGrid(s);
        triggerSignalSurge(s, live, target);
      } else if (target.kind === 'turret') {
        invalidateNavGrid(s);
        live.events.push({ t: live.elapsed, kind: 'turret_disabled', id: target.id });
      }
    }
  }

  function pickTurretTarget(live, turret, spec) {
    var r2 = spec.range * spec.range;
    var best = null, bestScore = -1;
    for (var i = 0; i < live.enemies.length; i++) {
      var e = live.enemies[i];
      if (e.dead || e.hijackT > 0) continue;
      var d2 = dist2(turret.x, turret.z, e.x, e.z);
      if (d2 > r2) continue;
      var score = 100 - Math.sqrt(d2);
      if (spec.id === 'rail') {
        // Rail Tower prioritizes heavy / siege / mortar threats
        for (var ti = 0; ti < e.tags.length; ti++) {
          if (e.tags[ti] === 'mortar' || e.tags[ti] === 'siege') score += 80;
          else if (e.tags[ti] === 'heavy' || e.tags[ti] === 'armored') score += 45;
        }
      } else if (spec.id === 'arc') {
        // Arc Pylon prioritizes un-slowed / shielded / fast enemies at chokes
        if (e.shield > 0) score += 60;
        if (e.slowT <= 0.2) score += 35;
      } else if (spec.id === 'autocannon') {
        // Autocannon prioritizes light / swarm / infantry
        for (var ai = 0; ai < e.tags.length; ai++) {
          if (e.tags[ai] === 'light' || e.tags[ai] === 'swarm' || e.tags[ai] === 'infantry') score += 40;
        }
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function findEnemyCombatTarget(live, e) {
    // Hijacked enemies attack nearest non-hijacked enemy!
    if (e.hijackT > 0) {
      var allyTgt = null, bestAD = INF;
      for (var ai = 0; ai < live.enemies.length; ai++) {
        var o = live.enemies[ai];
        if (o.dead || o.id === e.id || o.hijackT > 0) continue;
        var ad2 = dist2(e.x, e.z, o.x, o.z);
        if (ad2 < bestAD) { bestAD = ad2; allyTgt = o; }
      }
      return allyTgt ? { kind: 'enemy', obj: allyTgt, x: allyTgt.x, z: allyTgt.z } : null;
    }

    // 1) Active Decoy Beacon within taunt radius pulls aggro!
    for (var di = 0; di < live.decoys.length; di++) {
      var dec = live.decoys[di];
      if (dec.hp > 0 && dist2(e.x, e.z, dec.x, dec.z) <= dec.tauntR * dec.tauntR) {
        return { kind: 'decoy', obj: dec, x: dec.x, z: dec.z };
      }
    }

    // 2) If assigned a sealed-box breach barricade and still intact, prioritize smashing it
    if (e.breachTargetId && !e.ignoresWalls) {
      for (var bi = 0; bi < live.barricades.length; bi++) {
        var bar = live.barricades[bi];
        if (bar.id === e.breachTargetId && !bar.disabled && bar.hp > 0) {
          return { kind: 'barricade', obj: bar, x: bar.x, z: bar.z };
        }
      }
      e.breachTargetId = null;
    }

    var r2 = e.range * e.range;
    var best = null, bestD = INF;

    // 3) Check engaged scrambled squads within firing range (+ small aggro margin)
    var sqR2 = (e.range + 2.0) * (e.range + 2.0);
    for (var si = 0; si < live.squads.length; si++) {
      var sq = live.squads[si];
      if (sq.dead || sq.retreated) continue;
      var sd2 = dist2(e.x, e.z, sq.x, sq.z);
      if (sd2 <= sqR2 && sd2 < bestD) { bestD = sd2; best = { kind: 'squad', obj: sq, x: sq.x, z: sq.z }; }
    }
    if (best) return best;

    // 4) Check nearby non-defense buildings / turrets within attack range
    for (var sid in live.structures) {
      if (!Object.prototype.hasOwnProperty.call(live.structures, sid)) continue;
      var st = live.structures[sid];
      if (st.disabled || st.hp <= 0) continue;
      var bd2 = dist2(e.x, e.z, st.x, st.z);
      if (bd2 <= r2 && bd2 < bestD) {
        bestD = bd2;
        best = { kind: st.kind, obj: st, x: st.x, z: st.z };
      }
    }
    if (best) return best;

    // 5) Check nearby intact barricades if close and blocking
    if (!e.ignoresWalls) {
      for (var b2 = 0; b2 < live.barricades.length; b2++) {
        var bar2 = live.barricades[b2];
        if (bar2.disabled || bar2.hp <= 0) continue;
        var wd2 = dist2(e.x, e.z, bar2.x, bar2.z);
        if (wd2 <= Math.min(r2, 4.5 * 4.5)) {
          return { kind: 'barricade', obj: bar2, x: bar2.x, z: bar2.z };
        }
      }
    }

    // 6) Default goal: Forward Command (HQ)
    var hq = live.structures.hq;
    return { kind: 'hq', obj: hq, x: hq.x, z: hq.z };
  }

  function tickHomeDefense(s, dt) {
    var bd = ensureDefenseState(s);
    if (!Number.isFinite(dt) || dt <= 0) return { phase: bd.phase };

    // Crisp 5s prep beat before enemies spawn
    if (bd.phase === 'prep') {
      bd.prepT = Math.max(0, bd.prepT - dt);
      if (bd.prepT <= 0) {
        bd.phase = 'live';
        spawnSiegeWave(s);
      }
      return { phase: bd.phase, prepT: bd.prepT };
    }

    if (bd.phase !== 'live' || !bd.live) {
      return { phase: bd.phase };
    }

    var live = bd.live;
    // Sub-step large dt values cleanly (max 0.25s step) so combat stays accurate
    var remaining = dt;
    while (remaining > 0 && bd.phase === 'live') {
      var step = remaining > 0.25 ? 0.25 : remaining;
      remaining -= step;
      stepLiveCombat(s, bd, live, step);
    }

    return {
      phase: bd.phase,
      outcome: bd.phase === 'idle' ? bd.lastOutcome : null,
      live: bd.live,
    };
  }

  function stepLiveCombat(s, bd, live, dt) {
    live.elapsed += dt;

    // Cooldowns & timers
    for (var bk in live.broadcastCds) {
      if (live.broadcastCds[bk] > 0) live.broadcastCds[bk] = Math.max(0, live.broadcastCds[bk] - dt);
    }
    for (var ak in live.abilityCds) {
      if (live.abilityCds[ak] > 0) live.abilityCds[ak] = Math.max(0, live.abilityCds[ak] - dt);
    }
    if (live.overchargeT > 0) live.overchargeT = Math.max(0, live.overchargeT - dt);
    if (live.signalSurgeT > 0) live.signalSurgeT = Math.max(0, live.signalSurgeT - dt);

    // Tick Surge zones
    for (var zi = live.zones.length - 1; zi >= 0; zi--) {
      live.zones[zi].remainingSecs -= dt;
      if (live.zones[zi].remainingSecs <= 0) live.zones.splice(zi, 1);
    }

    // Tick Decoy Beacons
    for (var di = live.decoys.length - 1; di >= 0; di--) {
      live.decoys[di].remainingSecs -= dt;
      if (live.decoys[di].remainingSecs <= 0 || live.decoys[di].hp <= 0) live.decoys.splice(di, 1);
    }

    // Tick Relay Beacons (signal regen + heal squads & nearby structures)
    var extraRegen = 0;
    for (var bi = live.beacons.length - 1; bi >= 0; bi--) {
      var bcn = live.beacons[bi];
      bcn.remainingSecs -= dt;
      if (bcn.remainingSecs <= 0) { live.beacons.splice(bi, 1); continue; }
      extraRegen += bcn.signalRegen;
      var br2 = bcn.radius * bcn.radius;
      for (var sqi = 0; sqi < live.squads.length; sqi++) {
        var sq = live.squads[sqi];
        if (!sq.dead && !sq.retreated && dist2(bcn.x, bcn.z, sq.x, sq.z) <= br2) {
          sq.hp = Math.min(sq.maxHp, sq.hp + bcn.squadHeal * dt);
        }
      }
      for (var bsid in live.structures) {
        var bst = live.structures[bsid];
        if (!bst.disabled && bst.hp < bst.maxHp && dist2(bcn.x, bcn.z, bst.x, bst.z) <= br2) {
          bst.hp = Math.min(bst.maxHp, bst.hp + bcn.structHeal * dt);
        }
      }
    }
    live.signal = Math.min(live.maxSignal, live.signal + (live.signalRegen + extraRegen) * dt);

    // 1) Base Turrets (4 specialized roles!)
    var fortMul = (bd.fortified && bd.fortified.remainingSecs > 0) ? FORTIFIED_TUNE.turretMult : 1.0;
    var overMul = live.overchargeT > 0 ? DEFENSE_ABILITIES.overcharge.fireMul : 1.0;
    var hq = live.structures.hq;

    for (var sid in live.structures) {
      if (!Object.prototype.hasOwnProperty.call(live.structures, sid)) continue;
      var tur = live.structures[sid];
      if (tur.kind !== 'turret' || tur.disabled || tur.hp <= 0) continue;
      var spec = TURRET_ROLES[tur.role] || TURRET_ROLES.autocannon;
      var surgeZ = pointInSurgeZone(live, tur.x, tur.z);
      var rateMul = fortMul * overMul * (surgeZ ? surgeZ.fireMul : 1.0);

      if (spec.id === 'repair') {
        // Repair Relay: continuously heals adjacent turrets/barricades and shields HQ
        var rr2 = spec.range * spec.range;
        var healAmt = spec.healPerSec * rateMul * dt;
        for (var tid in live.structures) {
          var adj = live.structures[tid];
          if (adj.id === tur.id || adj.disabled || adj.hp >= adj.maxHp) continue;
          if (adj.kind !== 'turret' && adj.kind !== 'hq') continue;
          if (dist2(tur.x, tur.z, adj.x, adj.z) <= rr2) {
            var beforeH = adj.hp;
            adj.hp = Math.min(adj.maxHp, adj.hp + healAmt);
            live.turretStats.repairHealed += (adj.hp - beforeH);
          }
        }
        for (var rbi = 0; rbi < live.barricades.length; rbi++) {
          var rbar = live.barricades[rbi];
          if (rbar.disabled || rbar.hp >= rbar.maxHp) continue;
          if (dist2(tur.x, tur.z, rbar.x, rbar.z) <= rr2) {
            var beforeB = rbar.hp;
            rbar.hp = Math.min(rbar.maxHp, rbar.hp + healAmt);
            live.turretStats.repairHealed += (rbar.hp - beforeB);
          }
        }
        // Shield Forward Command
        if (hq && !hq.disabled && hq.shield < spec.hqShieldMax) {
          var shAdd = spec.hqShieldPerSec * rateMul * dt;
          var beforeS = hq.shield;
          hq.shield = Math.min(spec.hqShieldMax, hq.shield + shAdd);
          live.turretStats.hqShielded += (hq.shield - beforeS);
        }
        continue;
      }

      tur.cd = Math.max(0, tur.cd - dt * rateMul);
      if (tur.cd > 0) continue;
      var target = pickTurretTarget(live, tur, spec);
      if (!target) continue;

      tur.cd = 1 / spec.fireRate;
      tur.shotCount = (tur.shotCount || 0) + 1;

      var tagMul = 1.0;
      for (var tgi = 0; tgi < target.tags.length; tgi++) {
        var bMul = spec.bonusTags[target.tags[tgi]];
        if (bMul && bMul > tagMul) tagMul = bMul;
      }
      var dmg = spec.dmg * tagMul;
      var dealt = applyEnemyDamage(live, target, dmg, {
        armorPen: spec.armorPen,
        shieldMul: spec.id === 'arc' ? 2.0 : 1.0,
        source: 'turret_' + spec.id,
      });
      live.turretStats[spec.id] = (live.turretStats[spec.id] || 0) + dealt;

      // Arc Pylon: 35% slow + periodic EMP stun + chain lightning
      if (spec.id === 'arc') {
        target.slowPct = Math.max(target.slowPct || 0, spec.slowPct);
        target.slowT = Math.max(target.slowT || 0, spec.slowDur);
        if (spec.stunEvery > 0 && (tur.shotCount % spec.stunEvery === 0)) {
          target.stunT = Math.max(target.stunT || 0, spec.stunDur);
        }
        var chained = 0;
        var cr2 = spec.chainRange * spec.chainRange;
        for (var ci = 0; ci < live.enemies.length && chained < spec.chainCount; ci++) {
          var ce = live.enemies[ci];
          if (ce.dead || ce.id === target.id || ce.hijackT > 0) continue;
          if (dist2(target.x, target.z, ce.x, ce.z) <= cr2) {
            var cDealt = applyEnemyDamage(live, ce, spec.dmg * spec.chainMul, { armorPen: spec.armorPen, shieldMul: 2.0, source: 'turret_arc_chain' });
            live.turretStats.arc += cDealt;
            ce.slowPct = Math.max(ce.slowPct || 0, spec.slowPct);
            ce.slowT = Math.max(ce.slowT || 0, spec.slowDur);
            chained++;
          }
        }
      }
    }

    // 2) Scrambled Dropship Squads (with symmetric Move/Flare, Focus, Hold, Retreat orders!)
    for (var qi = 0; qi < live.squads.length; qi++) {
      var sq = live.squads[qi];
      if (sq.dead || sq.retreated) continue;
      var sqSurge = pointInSurgeZone(live, sq.x, sq.z);
      var sqRateMul = sqSurge ? sqSurge.fireMul : 1.0;
      var sqSpdMul = sqSurge ? sqSurge.speedMul : 1.0;

      if (sq.order === 'retreat') {
        var rdx = sq.homeX - sq.x, rdz = sq.homeZ - sq.z;
        var rd = hypot(rdx, rdz);
        if (rd <= 0.8) {
          sq.retreated = true;
          live.events.push({ t: live.elapsed, kind: 'squad_retreated', id: sq.id, shipId: sq.shipId });
        } else {
          var rStep = Math.min(rd, sq.speed * 1.25 * dt);
          sq.x += (rdx / rd) * rStep;
          sq.z += (rdz / rd) * rStep;
        }
        continue;
      }

      // Move order (Flare): march toward flare waypoint
      if (sq.order === 'move' && Number.isFinite(sq.orderX) && Number.isFinite(sq.orderZ)) {
        var mdx = sq.orderX - sq.x, mdz = sq.orderZ - sq.z;
        var md = hypot(mdx, mdz);
        if (md > 0.5) {
          var mStep = Math.min(md, sq.speed * sqSpdMul * dt);
          sq.x += (mdx / md) * mStep;
          sq.z += (mdz / md) * mStep;
        }
      }

      // Medic healing
      if (sq.healPerSec > 0) {
        for (var hi = 0; hi < live.squads.length; hi++) {
          var ally = live.squads[hi];
          if (!ally.dead && !ally.retreated && ally.hp < ally.maxHp && dist2(sq.x, sq.z, ally.x, ally.z) <= 64) {
            ally.hp = Math.min(ally.maxHp, ally.hp + sq.healPerSec * dt);
          }
        }
      }

      // Target acquisition
      var sTarget = null;
      if (sq.order === 'focus' && sq.focusId) {
        for (var fi = 0; fi < live.enemies.length; fi++) {
          if (live.enemies[fi].id === sq.focusId && !live.enemies[fi].dead) {
            sTarget = live.enemies[fi];
            break;
          }
        }
      }
      if (!sTarget) {
        var bestSD = INF;
        for (var ei = 0; ei < live.enemies.length; ei++) {
          var en = live.enemies[ei];
          if (en.dead || en.hijackT > 0) continue;
          var d2 = dist2(sq.x, sq.z, en.x, en.z);
          if (d2 < bestSD) { bestSD = d2; sTarget = en; }
        }
      }

      sq.cd = Math.max(0, sq.cd - dt * sqRateMul);
      if (sTarget) {
        var distToT = hypot(sTarget.x - sq.x, sTarget.z - sq.z);
        if (distToT <= sq.range) {
          if (sq.cd <= 0) {
            sq.cd = 1 / sq.fireRate;
            applyEnemyDamage(live, sTarget, sq.dmg, { armorPen: 0.15, source: 'squad_' + sq.shipId });
          }
        } else if (sq.order !== 'hold' && sq.order !== 'move') {
          var stepS = Math.min(distToT - sq.range * 0.85, sq.speed * sqSpdMul * dt);
          if (stepS > 0) {
            sq.x += ((sTarget.x - sq.x) / distToT) * stepS;
            sq.z += ((sTarget.z - sq.z) / distToT) * stepS;
          }
        }
      }
    }

    // 3) Attackers (follow 32x32 nav-grid waypoints, breach sealed barricades, or tunnel/phase bypass)
    var grid = getNavGrid(s);
    var surgeSpdMul = live.signalSurgeT > 0 ? (1 + SIGNAL_SURGE_TUNE.speedBonus) : 1.0;
    var surgeRateMul = live.signalSurgeT > 0 ? (1 + SIGNAL_SURGE_TUNE.fireRateBonus) : 1.0;
    var aliveEnemies = 0;

    for (var ei2 = 0; ei2 < live.enemies.length; ei2++) {
      var e = live.enemies[ei2];
      if (e.dead) continue;
      aliveEnemies++;

      if (e.slowT > 0) {
        e.slowT = Math.max(0, e.slowT - dt);
        if (e.slowT <= 0) e.slowPct = 0;
      }
      if (e.hijackT > 0) e.hijackT = Math.max(0, e.hijackT - dt);
      if (e.stunT > 0) {
        e.stunT = Math.max(0, e.stunT - dt);
        continue;
      }

      // Refresh path ONLY if navRev changed (building/barricade breached or moved)
      if (!e.ignoresWalls && e.navRevSeen !== bd.navRev) {
        var newRoute = computeUnitPath(grid, e, e.x, e.z, grid.hq.x, grid.hq.z);
        e.waypoints = newRoute.waypoints;
        e.wpIdx = 1;
        e.breachTargetId = newRoute.breachTarget ? newRoute.breachTarget.id : null;
        e.navRevSeen = bd.navRev;
      }

      var tgt = findEnemyCombatTarget(live, e);
      var effSpd = e.speed * (1 - (e.slowPct || 0)) * (e.hijackT > 0 ? 1.0 : surgeSpdMul);
      var effRate = e.fireRate * (e.hijackT > 0 ? 1.0 : surgeRateMul);
      e.cd = Math.max(0, e.cd - dt * effRate);

      var attacked = false;
      if (tgt) {
        var td = hypot(tgt.x - e.x, tgt.z - e.z);
        if (td <= e.range) {
          attacked = true;
          if (e.cd <= 0) {
            e.cd = 1.0;
            var atkDmg = e.hijackT > 0 ? e.dmg * DEFENSE_BROADCASTS.hijack.dmgMul : e.dmg;
            if (tgt.kind === 'enemy') {
              applyEnemyDamage(live, tgt.obj, atkDmg, { source: 'hijacked_' + e.id });
            } else if (tgt.kind === 'squad') {
              tgt.obj.hp = Math.max(0, tgt.obj.hp - atkDmg);
              if (tgt.obj.hp <= 0) tgt.obj.dead = true;
            } else if (tgt.kind === 'decoy') {
              tgt.obj.hp = Math.max(0, tgt.obj.hp - atkDmg);
            } else {
              damageStructureOrBarricade(s, live, tgt.obj, atkDmg, e);
            }
          }
        }
      }

      if (!attacked) {
        // Move along nav-grid waypoints (or directly toward breach/decoy/hijack target)
        var moveX = tgt ? tgt.x : grid.hq.x;
        var moveZ = tgt ? tgt.z : grid.hq.z;
        if (!e.ignoresWalls && e.hijackT <= 0 && (!tgt || tgt.kind === 'hq') && e.waypoints && e.wpIdx < e.waypoints.length) {
          var wp = e.waypoints[e.wpIdx];
          moveX = wp.x;
          moveZ = wp.z;
          if (hypot(moveX - e.x, moveZ - e.z) < 0.7 && e.wpIdx < e.waypoints.length - 1) {
            e.wpIdx++;
            moveX = e.waypoints[e.wpIdx].x;
            moveZ = e.waypoints[e.wpIdx].z;
          }
        }
        var vx = moveX - e.x, vz = moveZ - e.z;
        var vd = hypot(vx, vz);
        if (vd > 0.05) {
          var mv = Math.min(vd, effSpd * dt);
          e.x += (vx / vd) * mv;
          e.z += (vz / vd) * mv;
        }
      }
    }

    // 4) Win / Loss checks
    if (hq && hq.hp <= 0) {
      finalizeSiege(s, false, true, live);
      return;
    }
    if (aliveEnemies === 0) {
      finalizeSiege(s, true, true, live);
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Public API Export
  // ---------------------------------------------------------------------------
  return {
    // Constants & tuning
    GRID_SIZE: GRID_SIZE,
    DEFAULT_PLATEAU_R: DEFAULT_PLATEAU_R,
    FLANK_ORDER: FLANK_ORDER,
    RADAR_TUNE: RADAR_TUNE,
    SIGNAL_SURGE_TUNE: SIGNAL_SURGE_TUNE,
    INTERFERENCE_TUNE: INTERFERENCE_TUNE,
    FORTIFIED_TUNE: FORTIFIED_TUNE,
    BARRICADE_TUNE: BARRICADE_TUNE,
    TURRET_ROLES: TURRET_ROLES,
    TURRET_ROLE_ORDER: TURRET_ROLE_ORDER,
    ENEMY_UNITS: ENEMY_UNITS,
    FACTION_META: FACTION_META,
    DEFENSE_BROADCASTS: DEFENSE_BROADCASTS,
    DEFENSE_ABILITIES: DEFENSE_ABILITIES,
    NON_DEFENSE_BUILDINGS: NON_DEFENSE_BUILDINGS,

    // Navigation Grid
    buildNavGrid: buildNavGrid,
    computeUnitPath: computeUnitPath,
    previewApproachPaths: previewApproachPaths,
    getNavGrid: getNavGrid,
    invalidateNavGrid: invalidateNavGrid,
    unitIgnoresWalls: unitIgnoresWalls,

    // Modular Blast Barricades
    placeBarricade: placeBarricade,
    moveBarricade: moveBarricade,
    removeBarricade: removeBarricade,
    upgradeBarricade: upgradeBarricade,

    // Turret Roles
    setTurretRole: setTurretRole,
    getTurretRole: getTurretRole,

    // Siege Radar & Zero-Anxiety State Machine
    ensureDefenseState: ensureDefenseState,
    detectEra: detectEra,
    estimateDefensePower: estimateDefensePower,
    tickSiegeRadar: tickSiegeRadar,
    baitStrike: baitStrike,
    startLiveDefense: startLiveDefense,
    autoResolveDefense: autoResolveDefense,
    autoDefenseOdds: autoDefenseOdds,

    // Symmetric Active Combat Engine
    tickHomeDefense: tickHomeDefense,
    scrambleDropship: scrambleDropship,
    issueDefenseOrder: issueDefenseOrder,
    castDefenseBroadcast: castDefenseBroadcast,
    castDefenseAbility: castDefenseAbility,
    fireHqLaser: fireHqLaser,
    triggerPerimeterOvercharge: triggerPerimeterOvercharge,
    deployDecoyBeacon: deployDecoyBeacon,

    // Coach & Save Round-Trip
    buildCoachLine: buildCoachLine,
    restoreAllBaseStructures: restoreAllBaseStructures,
    exportDefenseSave: exportDefenseSave,
    importDefenseSave: importDefenseSave,
  };
});
