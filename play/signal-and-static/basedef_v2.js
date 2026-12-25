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
    stakesText: 'Nothing is destroyed or taken. A loss cuts output 15% for 5 minutes.',
  };

  // Forward Command in a radar defense (beta.44): twice the health and a gun on the roof, so a fight can be answered and
  // is never lost to one unit that nothing reaches. The gun grows with the era as the attackers do. After marchAfter
  // seconds every attacker makes for Forward Command, so no fight goes on for ever.
  var HQ_TUNE = { hpMul: 2, gunDps: 15, gunRange: 16, gunEvery: 0.5, gunArmorPen: 0.3, marchAfter: 75 };

  // A live fight comes in waves (item 169): three, two in the first era. share is the size of each wave against the team on
  // the card; the last one is always the largest. A cleared field gives a breather before the next wave, and a wave that
  // drags on is joined by the next after gapSecs, so waiting never helps.
  var WAVE_TUNE = {
    share: { 1: [0.75, 1.1], 2: [0.8, 1.05, 1.5], 3: [0.85, 1.15, 1.65], 4: [0.85, 1.15, 1.65], 5: [0.9, 1.15, 1.65] },
    breather: 12, gapSecs: 32,
  };

  // Heavy shots (item 174): Mortar Walker, Gnomon, Siege-Spitter and Longwave (tag 'siege') stand still and aim for warn
  // seconds. A red ring lies where the shot will land. A stun, or the shooter's end, cancels it. At most maxRings at once.
  var HEAVY_TUNE = { tag: 'siege', warn: 1.2, maxRings: 3, squadShare: 0.6, r: { hq: 4.4, building: 3, turret: 2.2, barricade: 2.2, decoy: 2, squad: 2.4 } };

  // Item 170: every fifth attack brings a boss in its last wave, with fewer others beside it. It has hp times the health of
  // its kind and one attack: a wide ring for warn seconds, then a blow that hits everything in it. A stun stops the blow,
  // then the boss shakes off stuns for guard seconds, so Arc turrets cannot hold it for ever. While it stands, the others hit
  // drive times as hard, unless the player has it marked: so the obvious move, a tap on the boss, is a good one (71 to 81 of 100).
  var BOSS_TUNE = {
    every: 5, hp: 4, shield: 2, dmg: 2.4, blowEvery: 6.5, warn: 1.6, r: 4.6, range: 6, beside: 0.5, lastShare: 0.95, speed: 0.9, stun: 1, guard: 7, drive: 1.5,
    who: {
      'static': { type: 'st_warden', name: 'Warden Krell' }, mycelia: { type: 'br_burl', name: 'Old Burl' }, archon: { type: 'sy_seal', name: 'Sealmaster Auren' },
      vex: { type: 'vex_carapace', name: 'The Hive Queen' }, 'null': { type: 'nu_shutter', name: 'The Blank' },
    },
  };
  // No attacker stands under fire for ever: after secs seconds of being hit (a boss after bossSecs) its plating breaks.
  // Shield and armor are gone and every hit does mul times the damage until it falls.
  var BREAK_TUNE = { secs: 8, bossSecs: 25, mul: 3, gap: 2, bossGap: 3 };   // gap: so long after its last hit an attacker still counts as under fire
  function wearPlating(live, e, dt) {
    if (e.broken || e.hitAt == null || live.elapsed - e.hitAt >= (e.boss ? BREAK_TUNE.bossGap : BREAK_TUNE.gap)) return;
    e.fireT = (e.fireT || 0) + dt;
    if (e.fireT < (e.boss ? BREAK_TUNE.bossSecs : BREAK_TUNE.secs)) return;
    e.broken = true; e.shield = 0; e.armor = 0;
    live.events.push({ t: live.elapsed, kind: 'plating_broken', id: e.id, x: e.x, z: e.z, boss: !!e.boss });
  }
  function bossOf(alert) { return alert && alert.seq > 0 && alert.seq % BOSS_TUNE.every === 0 && BOSS_TUNE.who[alert.faction] || null; }

  // Item 177: a turret earns a star for every VET_TUNE.per attacks held while it stood, max at most; a star is worth step of
  // its damage, healing and health. Held attacks in a row are counted (bd.row): bannerAt puts the banner up, a loss halves it.
  // bd.vets { turret id: attacks held } and bd.row are optional save fields.
  var VET_TUNE = { per: 3, max: 3, step: 0.04, bannerAt: 5 };
  function turretStars(bd, id) { var n = bd && bd.vets && bd.vets[id]; return n > 0 ? Math.min(VET_TUNE.max, Math.floor(n / VET_TUNE.per)) : 0; }
  function vetMul(bd, id) { return 1 + VET_TUNE.step * turretStars(bd, id); }
  function countHeld(s, bd, won, outcome) {
    var L = getLayout(s), stars = 0;
    if (won) {
      if (!bd.vets || typeof bd.vets !== 'object') bd.vets = {};
      for (var id in L) {
        var b = L[id]; if (!b || !(b.kind === 'turret' || id.indexOf('turret_') === 0) || (b.status && b.status !== 'built')) continue;
        var had = turretStars(bd, id); bd.vets[id] = (bd.vets[id] > 0 ? bd.vets[id] : 0) + 1; if (turretStars(bd, id) > had) stars++;
      }
      bd.row = (bd.row > 0 ? bd.row : 0) + 1;
    } else bd.row = Math.floor((bd.row > 0 ? bd.row : 0) / 2);
    outcome.row = bd.row; outcome.newStars = stars; outcome.banner = won && bd.row === VET_TUNE.bannerAt;
  }

  // Turrets and walls grow with the era exactly as the attackers do (item 171). A live fight carries the factor
  // (live.eraMul); a fight saved before it has none and goes on as it began.
  function eraScale(era) { return 1 + (era - 1) * 0.22; }

  // Auto-Defend and the verdict (beta.44): quick runs of the live fight itself, each with small random differences (the
  // real live fight gets them too). The turrets hold an attack when they win holdAt of them with nobody pressing anything.
  var TEST_TUNE = { fights: 8, holdAt: 4, dt: 0.1, posJitter: 1.5, hpJitter: 0.06, delayJitter: 0.4, maxSecs: 400 };

  // A win pays the fixed bounty or this many seconds of the player's own Alloy and Power income, whichever is more
  var REWARD_TUNE = { liveSecs: 180, autoSecs: 135 };

  // What only the game knows (sim.js sets it): income(s) -> Alloy and Power a second; squadStats(s) -> the troopers of each
  // Dropship as the player has upgraded them. Without it the module uses its own fixed figures.
  var HOST = { income: null, squadStats: null };
  function setHost(h) { for (var k in h) HOST[k] = h[k]; }

  // The first attacks of a run are no larger than this share of the defense shown when they are raised.
  var OPENING_TUNE = { attacks: 3, maxShare: 1.1 };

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
    credit: [20, 8],          // what a wall adds to the Defense rating: 20, and 8 for each level (measured in test fights, item 173)
    coverR: 2.1,              // cover (item 173): a shot that passes this close to the middle of a standing wall ...
    coverMul: 0.5,            // ... does half, if it comes from further away than coverFrom metres
    coverFrom: 4,
    liveHpMul: 2,             // a wall in a fight has twice the health of its level, times the era
    levels: [
      null,
      { level: 1, name: 'Wall Mk 1',   hp: 260, armor: 0.10, cost: { alloy: 0 } },
      { level: 2, name: 'Wall Mk 2',  hp: 380, armor: 0.16, cost: { alloy: 60, power: 15 } },
      { level: 3, name: 'Wall Mk 3', hp: 520, armor: 0.22, cost: { alloy: 110, power: 35, salvage: 15 } },
      { level: 4, name: 'Wall Mk 4',  hp: 690, armor: 0.28, cost: { alloy: 180, power: 60, salvage: 35 } },
      { level: 5, name: 'Wall Mk 5',   hp: 900, armor: 0.34, cost: { alloy: 280, power: 95, salvage: 65 } },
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
      dmg: 9,
      fireRate: 4.0,
      range: 14,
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
      dmg: 42,
      fireRate: 0.55,
      range: 18,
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
      dmg: 20,
      fireRate: 1.0,
      range: 12.5,
      armorPen: 0.25,
      bonusTags: { shielded: 2.0, flanker: 1.3 },
      slowPct: 0.35,
      slowDur: 2.6,
      stunDur: 0.9,
      stunEvery: 2,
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
      summary: 'Heals nearby turrets and walls, and shields Forward Command',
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
      healPerSec: 65,
      hqShieldPerSec: 45,
      hqShieldMax: 600,
    },
  };

  var TURRET_ROLE_ORDER = ['autocannon', 'rail', 'arc', 'repair'];

  // Item 11: which role answers a waiting attack. Each firing role is scored with the bonus the fight itself applies
  // (the highest bonusTags multiplier among a unit's tags, see the turret fire step): the sum over the team of
  // count x (multiplier - 1). The highest score wins; a tie goes to the earlier role in TURRET_ROLE_ORDER. A role with
  // no bonus against anyone in the team scores 0, and with every score at 0 there is no answer (''). Repair never wins.
  function roleScoresAgainst(alert) {
    var entries = (alert && alert.roster && alert.roster.entries) || [], out = {};
    for (var i = 0; i < TURRET_ROLE_ORDER.length; i++) {
      var spec = TURRET_ROLES[TURRET_ROLE_ORDER[i]], score = 0;
      for (var j = 0; j < entries.length; j++) {
        var def = ENEMY_UNITS[entries[j].type], n = Number(entries[j].count) || 0, mul = 1;
        if (!def || n <= 0 || !(spec.dmg > 0)) continue;
        for (var k = 0; k < def.tags.length; k++) { var m = spec.bonusTags[def.tags[k]]; if (m && m > mul) mul = m; }
        score += n * (mul - 1);
      }
      out[spec.id] = Math.round(score * 1000) / 1000;
    }
    return out;
  }
  function bestRoleAgainst(alert) {
    var sc = roleScoresAgainst(alert), best = '', top = 0;
    for (var i = 0; i < TURRET_ROLE_ORDER.length; i++) if (sc[TURRET_ROLE_ORDER[i]] > top) { top = sc[TURRET_ROLE_ORDER[i]]; best = TURRET_ROLE_ORDER[i]; }
    return best;
  }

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
      hp: 175, shield: 0, dmg: 34, fireRate: 0.38, range: 11.5, speed: 2.0,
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
      hp: 130, shield: 75, dmg: 28, fireRate: 0.6, range: 11.0, speed: 2.8,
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
      hp: 155, shield: 0, dmg: 32, fireRate: 0.45, range: 11.0, speed: 2.4,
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
      hp: 150, shield: 90, dmg: 38, fireRate: 0.45, range: 11.5, speed: 2.5,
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
    hq_laser:   { id: 'hq_laser',   name: 'Command Laser',  cd: 10, dmg: 170, radius: 2.2 },
    overcharge: { id: 'overcharge', name: 'Overcharge', cd: 25, dur: 8.0, fireMul: 1.40, barricadeDrBonus: 0.25 },
    decoy:      { id: 'decoy',      name: 'Decoy',                cd: 20, dur: 12.0, hp: 280, tauntR: 11.5 },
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
  // Test fight results per state object (never saved), and how many fights have been run
  var _verdicts = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var _testFights = 0;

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
    // a win's boost still running in an older save also counts in the next defense
    if (bd.turretBonus === undefined && bd.fortified && bd.fortified.remainingSecs > 0) bd.turretBonus = true;
    // An attack still waiting in a save from before beta.44 is graded once by today's rules (it may be one nobody can beat).
    // `rules` is set first: regradeAlert reads the defense rating, which comes back through here.
    if (bd.alert && bd.phase === 'alert' && !bd.alert.rules) {
      bd.alert.rules = 1;
      regradeAlert(s, bd, bd.alert);
    }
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
      return { ok: false, reason: 'That is not a place for a wall.' };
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
        return { ok: false, reason: 'Too close to another wall.' };
      }
    }
    return { ok: true };
  }

  function placeBarricade(s, x, z, opts) {
    var bd = ensureDefenseState(s);
    opts = opts || {};
    if (bd.barricades.length >= BARRICADE_TUNE.maxCount) {
      return { ok: false, reason: 'All ' + BARRICADE_TUNE.maxCount + ' walls are placed.' };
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
    if (!bar) return { ok: false, reason: 'Wall not found.' };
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
    if (idx < 0) return { ok: false, reason: 'Wall not found.' };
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
    if (!bar) return { ok: false, reason: 'Wall not found.' };
    if (bar.level >= BARRICADE_TUNE.maxLevel) {
      return { ok: false, reason: 'This wall is at its top level.' };
    }
    var nextLvl = bar.level + 1;
    var def = BARRICADE_TUNE.levels[nextLvl];
    if (!opts.free) {
      if (!canAfford(s, def.cost)) {
        return { ok: false, reason: 'Not enough resources to upgrade this wall.', cost: def.cost };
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
      st.maxHp = Math.round(roleDef.hp * (bd.live.eraMul || 1) * (st.vet || 1));
      st.hp = st.disabled ? 0 : Math.max(1, Math.round(st.maxHp * hpFrac));
    }
    return { ok: true, turretId: turretId, role: role, spec: TURRET_ROLES[role] };
  }

  // ---------------------------------------------------------------------------
  // 4. Era Detection, Combined-Arms Rosters & Power Rating
  // ---------------------------------------------------------------------------
  // The era comes from this run alone: how deep it is and which world wave. After a Rollback it is at least 2.
  function detectEra(s) {
    if (!s) return 1;
    var depth = Number.isFinite(s.depth) ? s.depth : 1;
    var wave = Number.isFinite(s.worldWave) ? s.worldWave : 1;
    var rb = Number.isFinite(s.rollbacks) ? s.rollbacks : 0;
    if (depth >= 10 || wave >= 5) return 5;
    if (depth >= 7 || wave >= 4) return 4;
    if (depth >= 5 || wave >= 3) return 3;
    if (depth >= 3 || wave >= 2 || rb >= 1) return 2;
    return 1;
  }

  // A faction with a standing treaty (Trade Pact, Accord, Federation) never attacks the base (Founder, 24 Dec 2026: "I have a
  // trade pact with the Mycelia brood, but for some reason they're still sieging me"). A raid on their worlds ends the treaty,
  // a Rollback puts it to sleep: from then on they may come again. STATIC signs nothing, so somebody can always attack.
  function atPeace(s, fid) {
    var E = s && s.galaxy && s.galaxy.empires && s.galaxy.empires[fid];
    return !!(E && !E.broken && (E.treaty || 0) >= 1);
  }

  function pickFactionForEra(bd, era, forcedFaction, s) {
    if (forcedFaction && FACTION_META[forcedFaction] && !atPeace(s, forcedFaction)) return forcedFaction;
    var pool = ['static'];
    if (era >= 2) pool.push('mycelia');
    if (era >= 3) pool.push('archon');
    if (era >= 4) pool.push('vex');
    if (era >= 5) pool.push('null');
    pool = pool.filter(function (f) { return !atPeace(s, f); });
    // Bias toward newer era factions while keeping variety
    if (era >= 2 && nextRand(bd) < 0.65) {
      return pool[pool.length - 1];
    }
    var idx = Math.floor(nextRand(bd) * pool.length);
    return pool[idx];
  }

  function unitPower(type, scale) {
    var u = ENEMY_UNITS[type];
    return ((u.hp + (u.shield || 0) * 1.1) * 0.14 + u.dmg * u.fireRate * 1.6) * scale;
  }

  // Takes attackers out one at a time, from the largest group, until the team is at most maxPower (never below one unit)
  function trimRoster(roster, maxPower) {
    var scale = 1 + (roster.era - 1) * 0.22, list = roster.entries, i;
    function total() { var p = 0; for (var k = 0; k < list.length; k++) p += unitPower(list[k].type, scale) * list[k].count; return p; }
    while (roster.totalUnits > 1 && Math.round(total()) > maxPower) {
      var best = -1;
      for (i = 0; i < list.length; i++) {
        if (list[i].count <= 0) continue;
        if (best < 0 || list[i].count > list[best].count
          || (list[i].count === list[best].count && unitPower(list[i].type, 1) > unitPower(list[best].type, 1))) best = i;
      }
      list[best].count--;
      roster.totalUnits--;
    }
    roster.power = Math.round(total());
    roster.entries = list.filter(function (e) { return e.count > 0; });
    return roster;
  }

  // The waves of a team: [{ n, last, units, entries: [{ type, count }] }]. Light units lead, the last wave brings the heavy
  // ones, and every wave has at least one unit. It is worked out from the team alone, so the briefing and the fight agree.
  function wavePlan(alert) {
    var roster = alert && alert.roster;
    if (!roster || !roster.entries || !roster.entries.length) return [];
    var share = WAVE_TUNE.share[clamp(alert.era | 0, 1, 5)], out = [], before = 0;
    var kinds = roster.entries.filter(function (e) { return e.count > 0; });
    var all = kinds.reduce(function (a, e) { return a + e.count; }, 0), boss = bossOf(alert);
    for (var w = 0; w < share.length; w++) {
      var last = w === share.length - 1;
      var units = Math.max(1, Math.round(all * share[w] * (last && boss ? BOSS_TUNE.lastShare : 1)));
      if (last && !boss) units = Math.max(units, before + 1);
      before = Math.max(before, units);
      var rows = kinds.map(function (e, i) {
        var want = units * e.count / all, p = unitPower(e.type, 1);
        return { type: e.type, i: i, count: Math.floor(want + 1e-9), rest: want - Math.floor(want + 1e-9), p: p };
      });
      var left = units - rows.reduce(function (a, r) { return a + r.count; }, 0);
      rows.slice().sort(function (a, b) { return (b.rest - a.rest > 1e-6 ? 1 : a.rest - b.rest > 1e-6 ? -1 : 0) || (last ? b.p - a.p : a.p - b.p) || a.i - b.i; })
        .slice(0, left).forEach(function (r) { r.count++; });
      out.push({ n: w + 1, last: last, units: units + (last && boss ? 1 : 0), entries: (last && boss ? [{ type: boss.type, count: 1, boss: boss.name }] : []).concat(rows.filter(function (r) { return r.count > 0; }).map(function (r) { return { type: r.type, count: r.count }; })) });
    }
    return out;
  }
  // Everybody who comes in one attack, all waves together: what the briefing lists and the result card counts
  function fullTeam(alert) {
    var plan = wavePlan(alert), n = {}, boss = bossOf(alert);
    plan.forEach(function (w) { w.entries.forEach(function (e) { if (!e.boss) n[e.type] = (n[e.type] || 0) + e.count; }); });
    return (boss && plan.length ? [{ type: boss.type, name: boss.name, count: 1, boss: true }] : [])
      .concat((alert && alert.roster && alert.roster.entries || []).map(function (e) { return { type: e.type, name: e.name, count: n[e.type] || 0 }; }).filter(function (e) { return e.count > 0; }));
  }
  // A fight saved before there were waves has no plan of its own: its one team is all of it.
  function wavesOf(live) { return live && live.waves > 0 ? live.waves : 1; }
  function waveNow(live) { return live && live.wave > 0 ? live.wave : (live && live.spawned ? 1 : 0); }

  function regradeAlert(s, bd, a) {
    if (a.baited || !a.roster || !FACTION_META[a.faction]) return;
    var era = Math.min(a.era, detectEra(s));
    var opening = (bd.siegeSeq || 0) <= OPENING_TUNE.attacks;
    var cap = Math.floor(estimateDefensePower(s) * OPENING_TUNE.maxShare);
    if (era >= a.era && !(opening && a.attackerPower > cap)) return;
    var faction = FACTION_META[a.faction].minEra <= era ? a.faction : pickFactionForEra(bd, era, null, s);
    var roster = buildCombinedArmsRoster(bd, faction, era);
    if (opening) trimRoster(roster, cap);
    a.era = era;
    a.faction = faction;
    a.factionName = roster.factionName;
    a.roster = roster;
    a.attackerPower = roster.power;
    a.bountyLive = computeBountyPreview(era, a.baited, true);
    a.bountyAuto = computeBountyPreview(era, a.baited, false);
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
      power += unitPower(item.type, scale) * item.count;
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

  // What the Defense rating is made of (item 6): Forward Command, the turrets, mixed roles, the walls and the turret
  // bonus of a win. estimateDefensePower is the total of this list, so the two cannot differ.
  function defensePowerParts(s) {
    var bd = ensureDefenseState(s);
    var turrets = getTurretIds(s);
    var base = 65; // HQ baseline + Precision Laser / abilities
    var roleCounts = { autocannon: 0, rail: 0, arc: 0, repair: 0 }, turretSum = 0, stars = 0;
    for (var i = 0; i < turrets.length; i++) {
      var r = getTurretRole(s, turrets[i]);
      roleCounts[r] = (roleCounts[r] || 0) + 1;
      turretSum += (r === 'repair' ? 75 : 95) * vetMul(bd, turrets[i]);
      stars += turretStars(bd, turrets[i]);
    }
    // Synergy bonus for combined-arms turret roles
    var distinctRoles = 0;
    for (var rk in roleCounts) if (roleCounts[rk] > 0) distinctRoles++;
    var synergy = distinctRoles >= 2 ? distinctRoles * 28 : 0;

    // Barricade funnel strength
    var wallSum = 0;
    for (var bi = 0; bi < bd.barricades.length; bi++) {
      wallSum += BARRICADE_TUNE.credit[0] + (bd.barricades[bi].level || 1) * BARRICADE_TUNE.credit[1];
    }

    // Troopers are not counted: they do nothing until they are sent ("if you fight" shows what they are worth)
    var mult = turretBonusOn(bd) ? FORTIFIED_TUNE.turretMult : 1;
    var power = base + turretSum + synergy + wallSum;
    if (mult !== 1) power *= mult;
    return { base: base, turrets: turrets.length, stars: stars, turretSum: Math.round(turretSum), roles: distinctRoles, synergy: synergy,
      walls: bd.barricades.length, wallSum: wallSum, mult: mult, total: Math.round(power) };
  }

  function estimateDefensePower(s) { return defensePowerParts(s).total; }

  // The +20% turret fire of a win waits for the next defense, however long that takes (bd.turretBonus, optional save field)
  function turretBonusOn(bd) { return !!(bd.turretBonus || (bd.fortified && bd.fortified.remainingSecs > 0)); }

  function incomeOf(s) {
    if (s.testCopy || !HOST.income) return { alloy: 0, power: 0 };
    try {
      var v = HOST.income(s) || {};
      return { alloy: v.alloy > 0 && Number.isFinite(v.alloy) ? v.alloy : 0, power: v.power > 0 && Number.isFinite(v.power) ? v.power : 0 };
    } catch (e) { return { alloy: 0, power: 0 }; }
  }

  // The bounty of a win as it would be paid now
  function bountyFor(s, alert, isLive) {
    var b = computeBountyPreview(alert.era, alert.baited, isLive), inc = incomeOf(s);
    var secs = isLive ? REWARD_TUNE.liveSecs : REWARD_TUNE.autoSecs;
    b.alloy = Math.max(b.alloy, Math.round(inc.alloy * secs));
    b.power = Math.max(b.power, Math.round(inc.power * secs));
    return b;
  }

  // What the briefing shows, or what a button promises when it is pressed, is kept with the attack: the win pays that or the
  // bounty of the moment it is won, whichever is more. (The income moves while the briefing is read and the fight runs.)
  // fresh: the briefing is drawn anew and its new figures are the promise; without it an older, higher promise stays.
  function promiseBounty(s, fresh) {
    var bd = ensureDefenseState(s), a = bd.alert; if (!a) return null;
    var L = bountyFor(s, a, true), A = bountyFor(s, a, false), p = !fresh && a.promise || {};
    var hi = function (x, y) { return Math.max(x, Number.isFinite(y) ? y : 0); };
    a.promise = { liveAlloy: hi(L.alloy, p.liveAlloy), livePower: hi(L.power, p.livePower), autoAlloy: hi(A.alloy, p.autoAlloy), autoPower: hi(A.power, p.autoPower) };
    return a.promise;
  }
  function keepPromise(alert, b, isLive) {
    var p = alert && alert.promise; if (!p) return b;
    var al = isLive ? p.liveAlloy : p.autoAlloy, pw = isLive ? p.livePower : p.autoPower;
    if (Number.isFinite(al)) b.alloy = Math.max(b.alloy, al);
    if (Number.isFinite(pw)) b.power = Math.max(b.power, pw);
    return b;
  }

  // What the Victory boost's extra output adds up to over its whole time
  function boostWorth(s) {
    var bd = ensureDefenseState(s), inc = incomeOf(s), t = FORTIFIED_TUNE;
    var on = bd.fortified && bd.fortified.remainingSecs > 0 ? t.outputMult : 1;   // the income already carries a running boost
    var k = (t.outputMult - 1) * t.duration / on;
    return { alloy: Math.round(inc.alloy * k), power: Math.round(inc.power * k), mins: Math.round(t.duration / 60), outputPct: t.outputBonusPct, turretPct: t.turretBonusPct };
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
    var faction = pickFactionForEra(bd, era, opts.faction, s);
    var flank = (opts.flank && FLANK_LABELS[opts.flank])
      ? opts.flank
      : FLANK_ORDER[Math.floor(nextRand(bd) * FLANK_ORDER.length)];
    var baited = !!opts.baited;
    var roster = buildCombinedArmsRoster(bd, faction, era);
    var defPower = estimateDefensePower(s);

    bd.siegeSeq = (bd.siegeSeq || 0) + 1;
    // the attack counter starts again with each run (a Rollback rebuilds this state)
    if (!baited && bd.siegeSeq <= OPENING_TUNE.attacks) trimRoster(roster, Math.floor(defPower * OPENING_TUNE.maxShare));
    bd.phase = 'alert';
    bd.nextAlertIn = 0;
    bd.alert = {
      id: 'siege_' + bd.siegeSeq,
      seq: bd.siegeSeq,
      rules: 1,
      era: era,
      faction: faction,
      factionName: roster.factionName,
      flank: flank,
      flankLabel: FLANK_LABELS[flank],
      baited: baited,
      roster: roster,
      attackerPower: roster.power,
      defensePower: defPower,
      waitingSecs: 0,
      countdownSecs: null, // Explicitly NO countdown — zero anxiety!
      stakesText: RADAR_TUNE.stakesText,
      bountyLive: computeBountyPreview(era, baited, true),
      bountyAuto: computeBountyPreview(era, baited, false),
      choices: ['startLiveDefense', 'autoResolveDefense'],
    };
    return bd.alert;
  }

  // An attack that waits while its faction signs a treaty (or that an older save brings along) is called off. The one the
  // player called himself still comes, from somebody else.
  function callOff(s, bd) {
    var a = bd.alert, by = a.faction;
    if (a.baited) { queueRadarAlert(s, { baited: true, flank: a.flank, era: a.era }); }
    else { bd.alert = null; bd.phase = 'idle'; scheduleNextAlert(bd); }
    return { phase: bd.phase, alert: bd.alert, nextAlertIn: bd.nextAlertIn, calledOff: { faction: by, name: a.factionName, baited: !!a.baited } };
  }

  // opts.holdFight: the player cannot see the field, so a fight stands still (the timers below still run)
  // opts.holdFirst: the first attack of a game is not called while the player cannot see the field (a card, another
  // screen): it comes the moment they can (item 35). Later attacks are announced in the top bar on every screen.
  function tickSiegeRadar(s, dt, opts) {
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
        if (opts && opts.holdFirst && !(bd.siegeSeq > 0)) return { phase: 'idle', alert: null, nextAlertIn: 0, held: true };
        queueRadarAlert(s, { baited: false });
      }
      return { phase: bd.phase, alert: bd.alert, nextAlertIn: bd.nextAlertIn };
    }

    if (bd.phase === 'alert') {
      if (bd.alert && atPeace(s, bd.alert.faction)) return callOff(s, bd);
      // Zero-Anxiety Guarantee: wait INDEFINITELY without auto-starting or auto-failing!
      if (bd.alert) bd.alert.waitingSecs = (bd.alert.waitingSecs || 0) + dt;
      return { phase: 'alert', alert: bd.alert };
    }

    if (bd.phase === 'prep' || bd.phase === 'live') {
      if (opts && opts.holdFight) return { phase: bd.phase, alert: bd.alert, held: true };
      return tickHomeDefense(s, dt);
    }

    return { phase: bd.phase, alert: bd.alert };
  }

  function baitStrike(s, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase === 'prep' || bd.phase === 'live') {
      return { ok: false, reason: 'A defense is already under way.' };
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
    var preview = keepPromise(alert, bountyFor(s, alert, isLive), isLive), worth = boostWorth(s);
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
      label: 'Victory boost: +15% output for 30 min, +20% turret fire in your next defense',
    };
    bd.turretBonus = true;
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
      boost: worth,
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

    if (outcomeKind === 'fallback') {
      return 'Your line broke, but your turrets alone would have held. You get the Auto-Defend reward.';
    }

    if (outcomeKind === 'win') {
      if (live && live.signalSurgeCount > 0) {
        return 'The ' + flankLabel + ' side held through an Enemy rush. Keep other buildings behind your turrets.';
      }
      return 'The ' + flankLabel + ' side held against ' + topEnemyPlural + '. Bounty paid, Victory boost on.';
    }

    // Specific defeat diagnosis. A boss that still stood is the reason: the others hit harder beside it.
    if (live && live.enemies && live.enemies.some(function (e) { return e.boss && !e.dead; })) {
      return 'The ' + flankLabel + ' side broke with the boss still standing. Tap the boss: while it is marked, the others hit less hard.';
    }
    if (topEnemyType && unitIgnoresWalls(topEnemyType) && (ensureDefenseState(s).barricades || []).length) {
      return 'The ' + flankLabel + ' side broke: ' + topEnemyPlural + ' get past walls. Set a turret to Arc, or send ' + firstShipName + '.';
    }
    if (live && live.signalSurgeCount > 0) {
      var firstLost = live.disabledBuildings && live.disabledBuildings[0];
      var bName = (firstLost && NON_DEFENSE_BUILDINGS[firstLost]) || 'a non-defense building';
      return 'The ' + flankLabel + ' side broke after ' + bName + ' set off an Enemy rush. Wall it off, or send ' + firstShipName + '.';
    }
    var turrets = getTurretIds(s);
    var hasRail = false, hasArc = false;
    for (var ti = 0; ti < turrets.length; ti++) {
      var r = getTurretRole(s, turrets[ti]);
      if (r === 'rail') hasRail = true;
      if (r === 'arc') hasArc = true;
    }
    if (topEnemyType === 'st_mortar' || topEnemyType === 'sy_gnomon' || topEnemyType === 'vex_spitter' || topEnemyType === 'nu_longwave') {
      return 'The ' + flankLabel + ' side broke to ' + topEnemyPlural + '. Move a Rail Tower ' + flankLabel.toLowerCase() + ', or send ' + firstShipName + '.';
    }
    if (!hasArc) {
      return 'The ' + flankLabel + ' side broke to ' + topEnemyPlural + '. Set a turret to Arc to slow and stun, or send ' + firstShipName + '.';
    }
    if (!hasRail) {
      return 'The ' + flankLabel + ' side broke to ' + topEnemyPlural + '. Set a turret to Rail for heavy units, or send ' + firstShipName + '.';
    }
    return 'The ' + flankLabel + ' side broke to ' + topEnemyPlural + '. Add walls on their path, or send ' + firstShipName + '.';
  }

  // What the result card says about a fight (item 15): its length, the attackers stopped and Forward Command's health
  function fightStats(live, alert) {
    if (!live) return null;
    var list = live.enemies || [], dead = 0;
    for (var i = 0; i < list.length; i++) if (list[i].dead) dead++;
    var total = Math.max(list.length, live.waveTotal || (alert && alert.roster && alert.roster.totalUnits) || 0);
    var hq = live.structures && live.structures.hq;
    var pct = hq && hq.maxHp > 0 ? (hq.hp <= 0 ? 0 : Math.max(1, Math.round(100 * hq.hp / hq.maxHp))) : null;
    return { secs: Math.round(live.elapsed || 0), stopped: dead, total: total, hqPct: pct, wave: waveNow(live), waves: wavesOf(live) };
  }

  function scheduleNextAlert(bd) {
    bd.nextAlertIn = Math.round(randRange(bd, RADAR_TUNE.minIntervalSecs, RADAR_TUNE.maxIntervalSecs));
  }

  // opts.fellBack: the player ended the live fight with "Fall back" (item 14). That is an ordinary loss: the turret
  // fallback below does not apply, so falling back never pays a win.
  function finalizeSiege(s, won, isLive, liveRef, opts) {
    var fell = !!(opts && opts.fellBack);
    if (fell) won = false;
    var bd = ensureDefenseState(s);
    var alert = bd.alert || (liveRef && liveRef.alert);
    // 100% post-siege auto-restore of all disabled structures & barricades!
    restoreAllBaseStructures(s);

    // A lost live fight counts as held by the turrets when the test fights said they would hold (Defend live is never
    // a worse choice than Auto-Defend); it pays as Auto-Defend does.
    var mode = isLive ? 'live' : 'auto';
    if (!won && isLive && !fell && liveRef && liveRef.fallbackHolds === true) {
      won = true;
      isLive = false;
      mode = 'fallback';
    }

    var outcome;
    bd.turretBonus = false;
    if (won) {
      var bounty = grantDefenseBounty(s, alert, isLive);
      outcome = {
        id: alert ? alert.id : ('siege_' + bd.siegeSeq),
        result: 'win',
        mode: mode,
        flank: alert ? alert.flank : 'north',
        faction: alert ? alert.faction : 'static',
        bounty: bounty,
        buildingsLost: 0,
        resourcesLost: 0,
        outpostsLost: 0,
        signalSurges: liveRef ? liveRef.signalSurgeCount : 0,
        allRestored: true,
        coachLine: buildCoachLine(s, alert, mode === 'fallback' ? 'fallback' : 'win', liveRef),
      };
    } else {
      // ZERO buildings destroyed, ZERO stockpiles stolen, ZERO outposts lost!
      bd.interference = {
        remainingSecs: INTERFERENCE_TUNE.duration,
        mult: INTERFERENCE_TUNE.mult,
        penaltyPct: INTERFERENCE_TUNE.penaltyPct,
        label: 'Output -15%, 5 min',
      };
      bd.stats.losses = (bd.stats.losses || 0) + 1;
      outcome = {
        id: alert ? alert.id : ('siege_' + bd.siegeSeq),
        result: 'loss',
        mode: mode,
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
      if (fell) outcome.fellBack = true;
    }

    // optional fields for the result card: who came, how the fight went, what the test fights said
    if (alert) {
      outcome.factionName = alert.factionName;
      outcome.flankLabel = alert.flankLabel;
      outcome.units = liveRef && !liveRef.waves ? (alert.roster && alert.roster.entries || []).map(function (e) { return { type: e.type, name: e.name, count: e.count }; }) : fullTeam(alert);
    }
    var stats = liveRef ? fightStats(liveRef, alert) : (opts && opts.stats) || null;
    if (stats) outcome.fight = stats;
    if (opts && opts.tests) outcome.tests = opts.tests;

    if (!s.testCopy) countHeld(s, bd, won, outcome);

    bd.lastOutcome = outcome;
    bd.phase = 'idle';
    bd.alert = null;
    bd.prepT = 0;
    bd.live = null;
    scheduleNextAlert(bd);
    return outcome;
  }

  // ---------------------------------------------------------------------------
  // Test fights: Auto-Defend and the verdict come from the live fight itself
  // ---------------------------------------------------------------------------
  // The one-tap aims of the three buttons, for the player's press and for the "if you fight" test fights
  function castAimed(s, kind) {
    var bd = ensureDefenseState(s), live = bd.live;
    if (!live) return { ok: false, reason: 'No live defense.' };
    var hq = live.structures.hq || { x: 0, z: 0 }, best = null, bestD = INF;
    for (var i = 0; i < live.enemies.length; i++) {
      var e = live.enemies[i];
      if (e.dead) continue;
      var d = hypot(e.x - hq.x, e.z - hq.z);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (kind === 'laser') best = focusTarget(live) || best;   // the laser follows the attacker the player marked
    if (kind === 'laser') { if (!best) return { ok: false, reason: 'No attacker to target.' }; return fireHqLaser(s, best.x, best.z); }
    if (kind === 'overcharge') return triggerPerimeterOvercharge(s);
    if (kind === 'decoy') {
      var tx = hq.x + 6, tz = hq.z;
      if (best) {
        var dx = best.x - hq.x, dz = best.z - hq.z, dl = hypot(dx, dz) || 1, r = Math.min(9, Math.max(5, dl * 0.45));
        tx = hq.x + dx / dl * r;
        tz = hq.z + dz / dl * r;
      }
      return deployDecoyBeacon(s, tx, tz);
    }
    return { ok: false, reason: 'Unknown ability.' };
  }

  function jsonCopy(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  // One run of the live fight on a copy of the base. The save is not touched and no dice of its own are used.
  // wantStats: the fight is run again only for its figures (the result card of an Auto-Defend); it is not counted
  function runTestFight(s, withButtons, k, wantStats) {
    var bd = s.basedef;
    var t = {
      testCopy: true, squadStats: withButtons ? squadStatsOf(s) : null,
      seed: s.seed, res: {}, stats: {}, baseLayout: jsonCopy(getLayout(s)), dropships: jsonCopy(s.dropships || []),
      basedef: {
        v: 2, rng: 1, navRev: 1, barricadeSeq: 0, barricades: jsonCopy(bd.barricades), turretRoles: jsonCopy(bd.turretRoles), vets: jsonCopy(bd.vets || null),
        phase: 'live', nextAlertIn: 0, siegeSeq: bd.siegeSeq, alert: jsonCopy(bd.alert), prepT: 0, live: null, lastOutcome: null,
        fortified: jsonCopy(bd.fortified), turretBonus: bd.turretBonus, interference: null, patchbayChips: { progress: 0, unlocked: 0 }, bountyGear: [],
        stats: { wins: 0, losses: 0, liveWins: 0, autoWins: 0, baitedWins: 0, signalSurgesTriggered: 0 },
      },
    };
    var live = t.basedef.live = buildLiveRuntime(t, t.basedef.alert);
    live.jitter = (Math.imul((bd.alert.seq | 0) + 1, 0x9E3779B1) + Math.imul(k + 1, 0x85EBCA6B)) | 0;
    spawnSiegeWave(t);
    if (withButtons) {
      for (var d = 0; d < t.dropships.length; d++) if (t.dropships[d]) scrambleDropship(t, t.dropships[d].id);
    }
    while (t.basedef.phase === 'live' && live.elapsed < TEST_TUNE.maxSecs) {
      if (withButtons) {
        if (!(live.abilityCds.hq_laser > 0)) castAimed(t, 'laser');
        if (!(live.abilityCds.overcharge > 0)) castAimed(t, 'overcharge');
        if (!(live.abilityCds.decoy > 0)) castAimed(t, 'decoy');
      }
      tickHomeDefense(t, TEST_TUNE.dt);
    }
    var held = !!(t.basedef.lastOutcome && t.basedef.lastOutcome.result === 'win');
    if (wantStats) { var fs = fightStats(live, bd.alert); fs.won = held; return fs; }
    _testFights++;
    return held;
  }

  // What a result depends on. The turrets' own result is kept until the alert, a building, a turret role, a wall or the
  // win bonus changes; the "if you fight" result also changes with the troops aboard.
  function verdictKeys(s) {
    var bd = s.basedef, a = bd.alert, L = getLayout(s), built = [];
    for (var id in L) {
      var b = L[id];
      if (!b || (b.status && b.status !== 'built')) continue;
      built.push([id, b.kind || '', b.x, b.z, bd.turretRoles[id] || '']);
    }
    var alone = JSON.stringify([
      a.id, a.flank, a.roster.scale, a.roster.entries.map(function (e) { return [e.type, e.count]; }), built,
      bd.barricades.map(function (w) { return [w.x, w.z, w.angle, w.level]; }), turretBonusOn(bd),
    ]);
    var troops = [(s.dropships || []).map(function (d) { return d && d.units; }), squadStatsOf(s)];
    return { alone: alone, fight: alone + JSON.stringify(troops) };
  }

  // The verdict on the waiting attack: how many of the test fights the turrets hold alone, and how many are held by
  // somebody who presses every button. budgetMs spreads the work: left out, all of it is run now; 0 only reads what is
  // there; otherwise at least one fight, then more until the time is used. only = 'alone' skips "if you fight".
  function testVerdict(s, budgetMs, only) {
    var bd = ensureDefenseState(s);
    if (!bd.alert || !_verdicts) return null;
    var C = _verdicts.get(s);
    if (!C) { C = { alone: { key: '', r: [] }, fight: { key: '', r: [] } }; _verdicts.set(s, C); }
    var keys = verdictKeys(s);
    if (C.alone.key !== keys.alone) C.alone = { key: keys.alone, r: [] };
    if (C.fight.key !== keys.fight) C.fight = { key: keys.fight, r: [] };
    var jobs = only === 'alone' ? [C.alone] : [C.alone, C.fight], t0 = nowMs(), ran = 0;
    for (var j = 0; j < jobs.length; j++) {
      while (jobs[j].r.length < TEST_TUNE.fights) {
        if (budgetMs != null && (budgetMs <= 0 || (ran && nowMs() - t0 >= budgetMs))) { j = jobs.length; break; }
        jobs[j].r.push(runTestFight(s, jobs[j] === C.fight, jobs[j].r.length));
        ran++;
      }
    }
    function held(job) { return job.r.length < TEST_TUNE.fights ? null : job.r.filter(Boolean).length; }
    var alone = held(C.alone), fight = held(C.fight), done = alone != null && fight != null;
    return {
      of: TEST_TUNE.fights, alone: alone, fight: fight, done: done,
      holds: alone == null ? null : alone >= TEST_TUNE.holdAt,
      better: done ? (fight > alone ? 'live' : 'auto') : null,
    };
  }

  // Item 10, "Place for me": every free wall (BARRICADE_TUNE.maxCount less the walls that stand) goes where the test
  // fights say it helps most against the waiting attack. A small set of layouts on the attack's own path is tried on a
  // copy of the base; each is judged by the same eight test fights as the verdict (turrets alone). Most fights held
  // wins; a tie goes to the longer way in, then to the earlier layout. Same base and attack, same answer. Walls that
  // stand are not moved (a wall carries no mark of who placed it), nothing is paid, and the save is touched only when
  // the chosen walls are placed. A tap never lowers the verdict: if the best layout holds fewer test fights than the
  // base as it stands, no wall is placed and the reason says so.
  var AUTOWALL_PLANS = [
    { id: 'spread', from: 0.35, to: 0.80 },            // one after the other along the whole way in
    { id: 'outer',  from: 0.30, to: 0.52 },            // close together, far from Forward Command
    { id: 'inner',  from: 0.62, to: 0.84 },            // close together, near Forward Command
    { id: 'bar_mid',  at: 0.50 },                      // side by side: one long wall across the way in
    { id: 'bar_near', at: 0.70 },
  ];
  function routeFor(s, bd) {
    var pv = previewApproachPaths(getLayout(s), bd.barricades, DEFAULT_PLATEAU_R), flank = bd.alert && bd.alert.flank;
    for (var i = 0; i < pv.paths.length; i++) if (pv.paths[i].flank === flank) return pv.paths[i].points || [];
    return [];
  }
  function routeLength(pts) {
    var tot = 0;
    for (var i = 1; i < pts.length; i++) tot += hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return Math.round(tot * 100) / 100;
  }
  function routeAt(pts, frac) {
    var tot = routeLength(pts), want = tot * frac, k = 1;
    for (; k < pts.length; k++) {
      var sl = hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
      if (want <= sl || k === pts.length - 1) {
        var f = sl > 0 ? Math.min(1, want / sl) : 0, dir = Math.atan2(pts[k].z - pts[k - 1].z, pts[k].x - pts[k - 1].x);
        return { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * f, z: pts[k - 1].z + (pts[k].z - pts[k - 1].z) * f, dir: dir };
      }
      want -= sl;
    }
    return null;
  }
  function wallPlanCopy(s) {
    return { testCopy: true, seed: s.seed, t: s.t, res: {}, stats: {}, baseLayout: jsonCopy(getLayout(s)), dropships: [], basedef: jsonCopy(s.basedef) };
  }
  // the walls of one layout, placed on a copy; a spot that is taken is tried a little to either side
  function layWallPlan(c, plan, pts, n) {
    var placed = [], side = [0, 1.5, -1.5, 3, -3];
    for (var i = 0; i < n; i++) {
      var frac = plan.at != null ? plan.at : (n === 1 ? (plan.from + plan.to) / 2 : plan.from + (plan.to - plan.from) * i / (n - 1));
      var p = routeAt(pts, frac);
      if (!p) break;
      var px = -Math.sin(p.dir), pz = Math.cos(p.dir), off = plan.at != null ? (i - (n - 1) / 2) * BARRICADE_TUNE.length : 0;
      for (var j = 0; j < side.length; j++) {
        var r = placeBarricade(c, p.x + px * (off + side[j]), p.z + pz * (off + side[j]), { angle: p.dir - Math.PI / 2 });
        if (r.ok) { placed.push({ x: r.barricade.x, z: r.barricade.z, angle: r.barricade.angle }); break; }
      }
    }
    return placed;
  }
  function freeWalls(s) {
    var bd = ensureDefenseState(s);
    return Math.max(0, BARRICADE_TUNE.maxCount - bd.barricades.length);
  }
  function placeWallsForMe(s) {
    var bd = ensureDefenseState(s), free = freeWalls(s);
    if (!bd.alert || bd.phase !== 'alert') return { ok: false, reason: 'No attack is waiting.' };
    if (!free) return { ok: false, reason: 'All ' + BARRICADE_TUNE.maxCount + ' walls are placed.' };
    var pts = routeFor(s, bd), tried = [], best = null, most = 0, i, k;
    if (pts.length >= 2) {
      for (i = 0; i < AUTOWALL_PLANS.length; i++) {
        var c = wallPlanCopy(s), walls = layWallPlan(c, AUTOWALL_PLANS[i], pts, free);
        if (walls.length > most) most = walls.length;
        tried.push({ id: AUTOWALL_PLANS[i].id, c: c, walls: walls });
      }
    }
    if (!most) return { ok: false, reason: 'No free spot on their path: remove or move a wall first.' };
    for (i = 0; i < tried.length; i++) {
      var t = tried[i];
      if (t.walls.length < most) continue;                       // a layout that leaves a wall unplaced is not chosen
      t.held = 0;
      for (k = 0; k < TEST_TUNE.fights; k++) if (runTestFight(t.c, false, k)) t.held++;
      t.path = routeLength(routeFor(t.c, t.c.basedef));
      if (!best || t.held > best.held || (t.held === best.held && t.path > best.path)) best = t;
    }
    var triedOut = tried.filter(function (q) { return q.held != null; }).map(function (q) { return { id: q.id, held: q.held, path: q.path }; });
    // never a worse verdict for a tap: when even the best layout holds fewer test fights than the base as it stands, no wall is placed
    var now = testVerdict(s, undefined, 'alone');
    if (now && now.alone != null && best.held < now.alone) {
      return { ok: false, noHelp: true, held: best.held, now: now.alone, of: TEST_TUNE.fights, tried: triedOut,
        reason: 'More walls would not help here: your turrets alone hold ' + now.alone + ' of ' + TEST_TUNE.fights + ' test fights as it stands.' };
    }
    var ids = [];
    for (i = 0; i < best.walls.length; i++) {
      var r = placeBarricade(s, best.walls[i].x, best.walls[i].z, { angle: best.walls[i].angle });
      if (r.ok) ids.push(r.id);
    }
    return { ok: ids.length > 0, ids: ids, placed: ids.length, free: free, plan: best.id, held: best.held, was: now ? now.alone : null, of: TEST_TUNE.fights, path: best.path, tried: triedOut };
  }

  function verdictText(v) {
    var wait = 'running test fights...';
    return {
      alone: 'Your turrets alone: ' + (v && v.alone != null ? 'hold ' + v.alone + ' of ' + v.of + ' test fights.' : wait),
      fight: 'If you fight: ' + (v && v.fight != null ? 'hold ' + v.fight + ' of ' + v.of + '.' : wait),
    };
  }

  // "Fall back": the way out of a live fight. It ends now as an ordinary loss, whatever the turrets alone would have done.
  function fallBackDefense(s) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'live' || !bd.live) return { ok: false, reason: 'No fight to fall back from.' };
    return { ok: true, outcome: finalizeSiege(s, false, true, bd.live, { fellBack: true }) };
  }

  function autoResolveDefense(s, opts) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'alert' && bd.phase !== 'prep') {
      return { ok: false, reason: 'No attack is waiting.' };
    }
    promiseBounty(s);
    opts = opts || {};
    var won, odds = null, extra = null;
    if (typeof opts.forceWin === 'boolean') {
      won = opts.forceWin;
    } else {
      var v = testVerdict(s, undefined, 'alone');
      won = v.holds;
      odds = v.alone / v.of;
      // the figures on the result card are those of one of the test fights that ended as the verdict did
      var C = _verdicts && _verdicts.get(s), k = C ? C.alone.r.indexOf(won) : -1;
      var fs = k >= 0 ? runTestFight(s, false, k, true) : null;
      if (fs && fs.won !== won) fs = null;
      if (fs) delete fs.won;
      extra = { tests: { held: v.alone, of: v.of }, stats: fs };
    }
    var outcome = finalizeSiege(s, won, false, null, extra);
    return { ok: true, outcome: outcome, odds: odds };
  }

  // ---------------------------------------------------------------------------
  // 7. Live Home Defense Initialization & Symmetric Active Combat Engine
  // ---------------------------------------------------------------------------
  function buildLiveRuntime(s, alert) {
    var bd = ensureDefenseState(s);
    var L = getLayout(s);
    var structures = {};
    var hq = L.hq || { x: 0, z: 0 };
    var hqMaxHp = Math.round((1200 + (alert.era - 1) * 180) * HQ_TUNE.hpMul), grow = eraScale(alert.era);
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
          hp: Math.round(spec.hp * grow * vetMul(bd, id)),
          maxHp: Math.round(spec.hp * grow * vetMul(bd, id)),
          vet: vetMul(bd, id),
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
        hp: Math.round(def.hp * BARRICADE_TUNE.liveHpMul * grow),
        maxHp: Math.round(def.hp * BARRICADE_TUNE.liveHpMul * grow),
        armor: def.armor,
        disabled: false,
      });
    }

    var plan = wavePlan(alert);
    return {
      alert: alert,
      eraMul: grow,
      waves: plan.length,      // how many waves come, how many are in, and when the next one lands (live.elapsed)
      wave: 0,
      waveTotal: plan.reduce(function (a, w) { return a + w.units; }, 0),
      nextWaveT: 0,
      rest: false,             // true in the breather: the field is clear and another wave is on its way
      // the win bonus is read once, when the fight starts, so it cannot run out half-way through
      fortMul: turretBonusOn(bd) ? FORTIFIED_TUNE.turretMult : 1.0,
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
    if (!live || waveNow(live) >= wavesOf(live)) return;
    live.spawned = true;

    var alert = live.alert;
    var team = alert.roster.entries;
    if (live.waves > 0) {
      live.wave = (live.wave || 0) + 1;
      live.nextWaveT = live.elapsed + WAVE_TUNE.gapSecs;
      live.rest = false;
      var plan = wavePlan(alert);
      if (plan[live.wave - 1]) team = plan[live.wave - 1].entries;
    }
    var grid = getNavGrid(s);
    var drop = flankDropPoint(alert.flank, grid.plateauR);
    var perpX = (alert.flank === 'north' || alert.flank === 'south') ? 1 : 0;
    var perpZ = (alert.flank === 'east' || alert.flank === 'west') ? 1 : 0;
    var entries = team;
    var scale = alert.roster.scale;
    var slot = 0;
    var J = live.jitter != null ? { rng: live.jitter | 0 } : null;
    var wobble = function (most) { return (nextRand(J) * 2 - 1) * most; };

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
        var firstCd = 0.3 + (slot % 3) * 0.15;
        if (J) {
          sx = clamp(sx + wobble(TEST_TUNE.posJitter), -grid.extent + 0.5, grid.extent - 0.5);
          sz = clamp(sz + wobble(TEST_TUNE.posJitter), -grid.extent + 0.5, grid.extent - 0.5);
          maxHp = Math.round(maxHp * (1 + wobble(TEST_TUNE.hpJitter)));
          firstCd += nextRand(J) * TEST_TUNE.delayJitter;
        }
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
          cd: firstCd,
          slowT: 0,
          slowPct: 0,
          stunT: 0,
          hijackT: 0,
          waypoints: route.waypoints,
          wpIdx: 1,
          breachTargetId: route.breachTarget ? route.breachTarget.id : null,
          navRevSeen: bd.navRev,
          bornT: live.elapsed,
          dead: false,
        });
        if (item.boss) {
          var B = live.enemies[live.enemies.length - 1];
          B.boss = item.boss; B.hp = B.maxHp = Math.round(maxHp * BOSS_TUNE.hp); B.shield = B.maxShield = Math.round(maxShield * BOSS_TUNE.shield);
          B.dmg = Math.round(def.dmg * scale * BOSS_TUNE.dmg * 10) / 10; B.fireRate = 1 / BOSS_TUNE.blowEvery; B.range = BOSS_TUNE.range; B.speed = def.speed * BOSS_TUNE.speed;
          live.events.push({ t: live.elapsed, kind: 'boss_spawn', id: B.id, name: B.boss });
        }
        slot++;
      }
    }
    live.events.push({ t: live.elapsed, kind: 'wave_spawn', flank: alert.flank, count: slot, wave: waveNow(live), waves: wavesOf(live) });
  }

  function startLiveDefense(s) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'alert') {
      return { ok: false, reason: 'No attack is waiting.' };
    }
    promiseBounty(s);
    bd.phase = 'prep';
    bd.prepT = RADAR_TUNE.prepSecs; // Crisp 5s prep beat
    bd.live = buildLiveRuntime(s, bd.alert);
    bd.live.jitter = (nextRand(bd) * 4294967296) | 0;
    bd.live.fallbackHolds = null;   // worked out during the brace (tickHomeDefense)
    invalidateNavGrid(s);
    return { ok: true, phase: 'prep', prepT: bd.prepT, alert: bd.alert };
  }

  // { shipId: { unitType: { hp, dmg, fireRate, rangeMul, speedMul, healMul, armorDR, vsArmored, vsShield } } }, or null
  function squadStatsOf(s) {
    if (s.squadStats !== undefined) return s.squadStats;   // a test fight carries the real base's figures
    if (!HOST.squadStats) return null;
    try { return HOST.squadStats(s) || null; } catch (e) { return null; }
  }

  // ---------------------------------------------------------------------------
  // 8. Scramble Garrisoned Dropships & Symmetric Raid Orders
  // ---------------------------------------------------------------------------
  function scrambleDropship(s, shipId) {
    var bd = ensureDefenseState(s);
    if (bd.phase !== 'prep' && bd.phase !== 'live' || !bd.live) {
      return { ok: false, reason: 'Squads can only be sent during a live defense.' };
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
    if (!ship) return { ok: false, reason: 'That squad has already been sent, or is not on the Strip.' };
    if (bd.live.scrambledShips[ship.id]) {
      return { ok: false, reason: (ship.name || ship.id) + ' has already been sent.' };
    }

    var L = getLayout(s);
    var stripPos = L.hangar ? { x: L.hangar.x, z: L.hangar.z } : { x: 6.5, z: 4.0 };
    var unitsObj = ship.units || { scrapper: 2, lancer: 1 };
    var spawned = [];
    var idx = 0;
    var mine = (squadStatsOf(s) || {})[ship.id] || {};
    for (var uType in unitsObj) {
      if (!Object.prototype.hasOwnProperty.call(unitsObj, uType)) continue;
      var cnt = Math.max(0, Math.floor(unitsObj[uType] || 0));
      var arch = SQUAD_ARCHETYPES[uType] || SQUAD_ARCHETYPES.lancer;
      var real = mine[uType] || {};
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
          hp: real.hp || arch.hp,
          maxHp: real.hp || arch.hp,
          dmg: real.dmg || arch.dmg,
          fireRate: real.fireRate || arch.fireRate,
          range: arch.range * (real.rangeMul || 1),
          speed: arch.speed * (real.speedMul || 1),
          healPerSec: (arch.healPerSec || 0) * (real.healMul || 1),
          splashR: arch.splashR || 0,
          armorDR: real.armorDR || 0,
          vsArmored: real.vsArmored || 1,
          vsShield: real.vsShield || 1,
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
      return { ok: false, reason: 'No sent squad matches.' };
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
    var dmg = rawDmg * (enemy.broken ? BREAK_TUNE.mul : 1);
    if (enemy.boss || opts.source !== 'turret_arc_chain') enemy.hitAt = live.elapsed;   // a spark that jumps over is no aimed fire: Arc turrets would wear down a whole team at once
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
      return { ok: false, reason: 'Not enough Lantern charge (' + Math.floor(live.signal) + '/' + spec.cost + ').' };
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
      return { ok: false, reason: 'These work only during a live defense.' };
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

  // The standing wall between a shooter and what it shoots at, or null. Fighters at arm's length shoot past a wall.
  function coverWall(live, ax, az, tx, tz, range) {
    if (!(range > BARRICADE_TUNE.coverFrom)) return null;
    var dx = tx - ax, dz = tz - az, l2 = dx * dx + dz * dz, r2 = BARRICADE_TUNE.coverR * BARRICADE_TUNE.coverR;
    if (!(l2 > 0)) return null;
    for (var i = 0; i < live.barricades.length; i++) {
      var w = live.barricades[i];
      if (w.disabled || w.hp <= 0) continue;
      var f = ((w.x - ax) * dx + (w.z - az) * dz) / l2;
      if (f > 0.1 && f < 0.98 && dist2(ax + dx * f, az + dz * f, w.x, w.z) <= r2) return w;
    }
    return null;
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

    // a shot over a wall does half to what stands behind it
    if (!isBarricade && !isDecoy && attacker) {
      var cw = coverWall(live, attacker.x, attacker.z, target.x, target.z, attacker.range);
      if (cw) {
        dmg *= BARRICADE_TUNE.coverMul;
        live.coverSaved = (live.coverSaved || 0) + dmg;
        cw.coverT = live.elapsed;
      }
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

  // Item 175: the attacker the player tapped. Every turret that reaches it aims at it, FOCUS_TUNE.mul times as hard.
  var FOCUS_TUNE = { secs: 6, mul: 1.5 };   // at 1.25 a tap on the biggest one lost more fights than it won
  function focusTarget(live) {
    var f = live.focus;
    if (!f || !(f.t > 0)) return null;
    for (var i = 0; i < live.enemies.length; i++) if (live.enemies[i].id === f.id) return live.enemies[i].dead || live.enemies[i].hijackT > 0 ? null : live.enemies[i];
    return null;
  }
  function focusFire(s, enemyId) {
    var live = ensureDefenseState(s).live, i, e = null;
    if (!live || !live.spawned) return { ok: false, reason: 'No live defense.' };
    for (i = 0; i < live.enemies.length; i++) if (live.enemies[i].id === enemyId) e = live.enemies[i];
    if (!e || e.dead || e.hijackT > 0) return { ok: false, reason: 'No attacker to target.' };
    live.focus = { id: e.id, t: FOCUS_TUNE.secs };
    live.focusCount = (live.focusCount || 0) + 1;
    live.events.push({ t: live.elapsed, kind: 'focus', id: e.id, x: e.x, z: e.z });
    return { ok: true, id: e.id, type: e.type };
  }

  function pickTurretTarget(live, turret, spec) {
    var r2 = spec.range * spec.range;
    var marked = focusTarget(live);
    if (marked && dist2(turret.x, turret.z, marked.x, marked.z) <= r2) return marked;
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

  function isHeavyShooter(e) { return !!e.boss || !!(e.tags && e.tags.indexOf(HEAVY_TUNE.tag) >= 0); }
  // a boss drives the others on while it stands, but not while the player has it marked
  function bossDrives(live) {
    return live.enemies.some(function (o) { return o.boss && !o.dead && !(live.focus && live.focus.id === o.id); });
  }
  function ringsOut(live) { var n = 0; for (var i = 0; i < live.enemies.length; i++) if (!live.enemies[i].dead && live.enemies[i].aim) n++; return n; }
  function startAim(live, e, tgt) {
    var warn = e.boss ? BOSS_TUNE.warn : HEAVY_TUNE.warn;
    e.aim = { x: tgt.x, z: tgt.z, r: e.boss ? BOSS_TUNE.r : HEAVY_TUNE.r[tgt.kind] || 2.2, t: warn, of: warn, kind: tgt.kind, id: tgt.obj.id };
    live.events.push({ t: live.elapsed, kind: 'heavy_aim', id: e.id, x: tgt.x, z: tgt.z });
  }
  function cancelAim(live, e, why) {
    if (!e.aim) return;
    live.events.push({ t: live.elapsed, kind: 'heavy_stopped', id: e.id, x: e.aim.x, z: e.aim.z, by: why });
    live.shotsStopped = (live.shotsStopped || 0) + 1;
    e.aim = null;
    e.cd = 1;   // it has to load again
  }
  // The shot lands where the ring lies: on what it was aimed at if that still stands, and on every trooper in the ring
  function heavyLands(s, live, e) {
    var a = e.aim, obj = null, i;
    e.aim = null;
    if (a.kind === 'barricade') { for (i = 0; i < live.barricades.length; i++) if (live.barricades[i].id === a.id) obj = live.barricades[i]; }
    else if (a.kind === 'decoy') { for (i = 0; i < live.decoys.length; i++) if (live.decoys[i].id === a.id) obj = live.decoys[i]; }
    else if (a.kind !== 'squad') obj = live.structures[a.id] || null;
    var dmg = e.dmg * (!e.boss && bossDrives(live) ? BOSS_TUNE.drive : 1);
    if (obj && a.kind === 'decoy') obj.hp = Math.max(0, obj.hp - dmg);
    else if (obj) damageStructureOrBarricade(s, live, obj, dmg, e);
    if (e.boss) {   // its blow hits everything in the ring
      var near = function (o) { return o !== obj && !o.disabled && o.hp > 0 && dist2(o.x, o.z, a.x, a.z) <= a.r * a.r; }, hit = [];
      for (var sid in live.structures) if (near(live.structures[sid])) hit.push(live.structures[sid]);
      for (i = 0; i < live.barricades.length; i++) if (near(live.barricades[i])) hit.push(live.barricades[i]);
      for (i = 0; i < hit.length; i++) damageStructureOrBarricade(s, live, hit[i], e.dmg * BOSS_TUNE.beside, e);
    }
    for (i = 0; i < live.squads.length; i++) {
      var q = live.squads[i];
      if (q.dead || q.retreated || dist2(q.x, q.z, a.x, a.z) > a.r * a.r) continue;
      var part = q.id === a.id ? 1 : HEAVY_TUNE.squadShare, wall = coverWall(live, e.x, e.z, q.x, q.z, e.range);
      if (wall) { part *= BARRICADE_TUNE.coverMul; wall.coverT = live.elapsed; }
      q.hp = Math.max(0, q.hp - dmg * part * (1 - (q.armorDR || 0)));
      if (q.hp <= 0) q.dead = true;
    }
    live.events.push({ t: live.elapsed, kind: 'heavy_hit', id: e.id, x: a.x, z: a.z, r: a.r, boss: !!e.boss });
  }

  function tickHomeDefense(s, dt) {
    var bd = ensureDefenseState(s);
    if (!Number.isFinite(dt) || dt <= 0) return { phase: bd.phase };

    // Crisp 5s prep beat before enemies spawn
    if (bd.phase === 'prep') {
      bd.prepT = Math.max(0, bd.prepT - dt);
      // whether the turrets alone would hold is settled before the wave lands, a test fight at a time
      if (bd.live && bd.live.fallbackHolds == null && bd.alert) {
        var pv = testVerdict(s, bd.prepT <= 0 ? undefined : 4, 'alone');
        if (pv && pv.holds != null) bd.live.fallbackHolds = pv.holds;
      }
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
    // Sub-step large dt values cleanly (max 0.1 s step) so combat stays accurate
    var remaining = dt;
    while (remaining > 1e-9 && bd.phase === 'live') {
      var step = remaining > 0.1 ? 0.1 : remaining;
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

    if (live.focus) { live.focus.t -= dt; if (!focusTarget(live)) live.focus = null; }

    // 1) Base Turrets (4 specialized roles!)
    // (a fight saved before beta.44 has no fortMul of its own)
    var fortMul = live.fortMul != null ? live.fortMul : (bd.fortified && bd.fortified.remainingSecs > 0) ? FORTIFIED_TUNE.turretMult : 1.0;
    var overMul = live.overchargeT > 0 ? DEFENSE_ABILITIES.overcharge.fireMul : 1.0;
    var hq = live.structures.hq, eraMul = live.eraMul || 1;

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
        var healAmt = spec.healPerSec * eraMul * rateMul * dt * (tur.vet || 1);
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
          var shAdd = spec.hqShieldPerSec * eraMul * rateMul * dt * (tur.vet || 1);
          var beforeS = hq.shield;
          hq.shield = Math.min(spec.hqShieldMax, hq.shield + shAdd);
          live.turretStats.hqShielded += (hq.shield - beforeS);
        }
        continue;
      }

      // time left over after a shot comes due counts toward the next one, so 10 and 60 frames a second hit equally hard
      tur.cd = tur.cd > 0 ? tur.cd - dt * rateMul : 0;
      if (tur.cd > 1e-9) continue;
      var target = pickTurretTarget(live, tur, spec);
      if (!target) { tur.cd = 0; continue; }

      tur.cd += 1 / spec.fireRate;
      tur.shotCount = (tur.shotCount || 0) + 1;

      var tagMul = 1.0;
      for (var tgi = 0; tgi < target.tags.length; tgi++) {
        var bMul = spec.bonusTags[target.tags[tgi]];
        if (bMul && bMul > tagMul) tagMul = bMul;
      }
      var dmg = spec.dmg * tagMul * eraMul * (tur.vet || 1) * (live.focus && live.focus.id === target.id ? FOCUS_TUNE.mul : 1);
      tur.aimX = target.x; tur.aimZ = target.z;   // where this shot went, for the tracer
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
            var cDealt = applyEnemyDamage(live, ce, spec.dmg * eraMul * (tur.vet || 1) * spec.chainMul, { armorPen: spec.armorPen, shieldMul: 2.0, source: 'turret_arc_chain' });
            live.turretStats.arc += cDealt;
            ce.slowPct = Math.max(ce.slowPct || 0, spec.slowPct);
            ce.slowT = Math.max(ce.slowT || 0, spec.slowDur);
            chained++;
          }
        }
      }
    }

    // Forward Command's own gun: the attacker nearest to it, inside its reach
    if (hq && hq.hp > 0) {
      var gunOver = live.hqCd > 0 ? Math.max(0, dt - live.hqCd) : 0;
      live.hqCd = Math.max(0, (live.hqCd || 0) - dt);
      if (live.hqCd <= 1e-9) {
        var prey = null, preyD = HQ_TUNE.gunRange * HQ_TUNE.gunRange;
        for (var gi = 0; gi < live.enemies.length; gi++) {
          var ge = live.enemies[gi];
          if (ge.dead || ge.hijackT > 0) continue;
          var gd = dist2(hq.x, hq.z, ge.x, ge.z);
          if (gd <= preyD) { preyD = gd; prey = ge; }
        }
        if (prey) {
          live.hqCd = HQ_TUNE.gunEvery - Math.min(gunOver, HQ_TUNE.gunEvery);
          live.hqShots = (live.hqShots || 0) + 1;
          live.hqAim = { x: prey.x, z: prey.z };
          applyEnemyDamage(live, prey, HQ_TUNE.gunDps * HQ_TUNE.gunEvery * live.alert.roster.scale, { armorPen: HQ_TUNE.gunArmorPen, source: 'hq_gun' });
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

      var sqOver = sq.cd > 0 ? Math.max(0, dt * sqRateMul - sq.cd) : 0;
      sq.cd = Math.max(0, sq.cd - dt * sqRateMul);
      if (sTarget) {
        var distToT = hypot(sTarget.x - sq.x, sTarget.z - sq.z);
        if (distToT <= sq.range) {
          if (sq.cd <= 1e-9) {
            sq.cd = 1 / sq.fireRate - sqOver;
            var vsA = sq.vsArmored > 1 && sTarget.tags.indexOf('armored') >= 0 ? sq.vsArmored : 1;
            applyEnemyDamage(live, sTarget, sq.dmg * vsA, { armorPen: 0.15, shieldMul: sq.vsShield, source: 'squad_' + sq.shipId });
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
    var aliveEnemies = 0, bossUp = bossDrives(live);

    for (var ei2 = 0; ei2 < live.enemies.length; ei2++) {
      var e = live.enemies[ei2];
      if (e.dead) continue;
      aliveEnemies++;
      wearPlating(live, e, dt);

      if (e.slowT > 0) {
        e.slowT = Math.max(0, e.slowT - dt);
        if (e.slowT <= 0) e.slowPct = 0;
      }
      if (e.hijackT > 0) { e.hijackT = Math.max(0, e.hijackT - dt); if (e.aim) cancelAim(live, e, 'hijack'); }
      if (e.boss) {
        e.hijackT = 0;
        e.guard = Math.max(0, (e.guard || 0) - dt);
        e.heldT = Math.max(0, (e.heldT || 0) - dt);   // what is left of the one stun it takes
        if (e.stunT > 0 && e.guard <= 0) { e.heldT = BOSS_TUNE.stun; e.guard = BOSS_TUNE.guard; }
        e.stunT = Math.min(e.stunT, e.heldT);
      }
      if (e.stunT > 0) {
        if (e.aim) cancelAim(live, e, 'stun');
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
      // no fight without an end: late on, turrets and walls no longer distract them from Forward Command
      if (live.elapsed - (e.bornT || 0) > HQ_TUNE.marchAfter && tgt && (tgt.kind === 'turret' || tgt.kind === 'building' || tgt.kind === 'barricade')) {
        var mhq = live.structures.hq;
        tgt = { kind: 'hq', obj: mhq, x: mhq.x, z: mhq.z };
      }
      var effSpd = e.speed * (1 - (e.slowPct || 0)) * (e.hijackT > 0 ? 1.0 : surgeSpdMul);
      var effRate = e.fireRate * (e.hijackT > 0 ? 1.0 : surgeRateMul);
      var eOver = e.cd > 0 ? Math.max(0, dt * effRate - e.cd) : 0;
      e.cd = Math.max(0, e.cd - dt * effRate);

      var attacked = false, heavy = e.hijackT <= 0 && isHeavyShooter(e);
      if (e.aim) {
        // it stands still until the shot is away; only a Decoy draws a shot that is already aimed
        attacked = true;
        if (tgt && tgt.kind === 'decoy' && e.aim.kind !== 'decoy' && hypot(tgt.x - e.x, tgt.z - e.z) <= e.range) startAim(live, e, tgt);
        else {
          e.aim.t -= dt;
          if (e.aim.t <= 1e-9) { heavyLands(s, live, e); e.cd = 1; }
        }
      } else if (tgt) {
        var td = hypot(tgt.x - e.x, tgt.z - e.z);
        if (td <= e.range) {
          attacked = true;
          if (heavy) {
            // the ring lies while the gun loads, so a warned shot comes no slower than an unwarned one
            if (e.cd <= (e.boss ? BOSS_TUNE.warn : HEAVY_TUNE.warn) * effRate + 1e-9 && (e.boss || ringsOut(live) < HEAVY_TUNE.maxRings)) startAim(live, e, tgt);
          } else if (e.cd <= 1e-9) {
            e.cd = 1.0 - Math.min(eOver, 0.9);
            var atkDmg = (bossUp && !e.boss ? BOSS_TUNE.drive : 1) * (e.hijackT > 0 ? e.dmg * DEFENSE_BROADCASTS.hijack.dmgMul : e.dmg);
            if (tgt.kind === 'enemy') {
              applyEnemyDamage(live, tgt.obj, atkDmg, { source: 'hijacked_' + e.id });
            } else if (tgt.kind === 'squad') {
              var sqCover = coverWall(live, e.x, e.z, tgt.obj.x, tgt.obj.z, e.range);
              if (sqCover) { atkDmg *= BARRICADE_TUNE.coverMul; live.coverSaved = (live.coverSaved || 0) + atkDmg; sqCover.coverT = live.elapsed; }
              tgt.obj.hp = Math.max(0, tgt.obj.hp - atkDmg * (1 - (tgt.obj.armorDR || 0)));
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
    if (waveNow(live) < wavesOf(live)) {
      // the field is clear: a breather, then the next wave
      if (aliveEnemies === 0 && !live.rest) {
        live.rest = true;
        live.nextWaveT = Math.min(live.nextWaveT, live.elapsed + WAVE_TUNE.breather);
        live.events.push({ t: live.elapsed, kind: 'wave_clear', wave: waveNow(live), waves: wavesOf(live) });
      }
      if (live.elapsed >= live.nextWaveT) spawnSiegeWave(s);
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
    roleScoresAgainst: roleScoresAgainst,
    bestRoleAgainst: bestRoleAgainst,
    ENEMY_UNITS: ENEMY_UNITS,
    FACTION_META: FACTION_META,
    DEFENSE_BROADCASTS: DEFENSE_BROADCASTS,
    DEFENSE_ABILITIES: DEFENSE_ABILITIES,
    HQ_TUNE: HQ_TUNE,
    WAVE_TUNE: WAVE_TUNE,
    wavePlan: wavePlan,
    HEAVY_TUNE: HEAVY_TUNE,
    FOCUS_TUNE: FOCUS_TUNE,
    BOSS_TUNE: BOSS_TUNE,
    BREAK_TUNE: BREAK_TUNE,
    VET_TUNE: VET_TUNE,
    turretStars: turretStars,
    bossOf: bossOf,
    focusFire: focusFire,
    fullTeam: fullTeam,
    TEST_TUNE: TEST_TUNE,
    AUTOWALL_PLANS: AUTOWALL_PLANS,
    freeWalls: freeWalls,
    placeWallsForMe: placeWallsForMe,
    OPENING_TUNE: OPENING_TUNE,
    REWARD_TUNE: REWARD_TUNE,
    setHost: setHost,
    bountyFor: bountyFor,
    promiseBounty: promiseBounty,
    boostWorth: boostWorth,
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
    defensePowerParts: defensePowerParts,
    tickSiegeRadar: tickSiegeRadar,
    baitStrike: baitStrike,
    startLiveDefense: startLiveDefense,
    autoResolveDefense: autoResolveDefense,
    fallBackDefense: fallBackDefense,
    testVerdict: testVerdict,
    verdictText: verdictText,
    testFightCount: function () { return _testFights; },

    // Symmetric Active Combat Engine
    tickHomeDefense: tickHomeDefense,
    scrambleDropship: scrambleDropship,
    issueDefenseOrder: issueDefenseOrder,
    castDefenseBroadcast: castDefenseBroadcast,
    castDefenseAbility: castDefenseAbility,
    castAimed: castAimed,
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
