// Signal and Static: Infinite Endgame Architecture (Ruling 261) + Numeric Safety (Ruling 255)
// Standalone, zero-dependency UMD/IIFE module exporting window.SNS_ENDGAME and module.exports.
// Systems:
//   1) The Patchbay         — 2-Rail Modular Signal Routing Rack (Economy Bus + Combat Bus, 5..7 sockets, 16 chips, directional routing, 3 presets)
//   2) Deep-Band Sweeps     — Band 1 -> Infinity deterministic 3-encounter tactical chains (convoy, last_stand, escort) + Interference + Harmonic Tuning
//   3) Sector Handover      — Macro space reset transferring stabilized Cluster relays to automated SIGNAL beacons (Relay Dividends + DP multiplier)
//   4) Carrier Lock         — Forever-layer Carrier Amplitude (dB) + permanent Broadcast Laws scaling monotonically without NaN/Infinity
//   5) Relay Frequency Code — $0 lossless, CRC32-checksummed 1-line async base blueprint share (SNS-BASE-1:...) for Proving Grounds
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SNS_ENDGAME = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // ---------------------------------------------------------------- Ruling 255 numeric safety & PRNG
  const MAX_SAFE_COST = 1e15;      // strictly below Number.MAX_SAFE_INTEGER (9.007e15)
  const MAX_SAFE_MUL  = 1e12;      // finite multiplier ceiling for any single stat contribution
  const MAX_SAFE_VAL  = 1e18;      // finite general scalar ceiling
  const BASE_ECON_SOCKETS = 3;
  const BASE_COMBAT_SOCKETS = 2;
  const MAX_COMBAT_SOCKETS = 4;    // total sockets: 3 econ + 2..4 combat = 5..7
  const MAX_TOTAL_SOCKETS = BASE_ECON_SOCKETS + MAX_COMBAT_SOCKETS;

  function safeNum(v, fb) {
    return typeof v === 'number' && Number.isFinite(v) ? v : (fb === undefined ? 0 : fb);
  }
  function safePos(v, fb) {
    const n = safeNum(v, fb === undefined ? 0 : fb);
    return n > 0 ? n : 0;
  }
  function clamp(v, lo, hi) {
    const n = safeNum(v, lo);
    return n < lo ? lo : (n > hi ? hi : n);
  }
  function safeInt(v, fb, lo, hi) {
    const minV = lo === undefined ? 0 : lo;
    const maxV = hi === undefined ? Number.MAX_SAFE_INTEGER : hi;
    return Math.floor(clamp(safeNum(v, fb === undefined ? minV : fb), minV, maxV));
  }
  function safePow(base, exp, cap) {
    const b = safeNum(base, 1), e = safeNum(exp, 0), lim = cap || MAX_SAFE_VAL;
    if (b <= 0) return e === 0 ? 1 : 0;
    const p = Math.pow(b, e);
    if (!Number.isFinite(p) || p > lim) return lim;
    return p < 0 ? 0 : p;
  }
  function round3(v) {
    const n = safeNum(v, 0);
    return Math.round(n * 1000) / 1000;
  }

  // Deterministic Mulberry32 PRNG (identical to alpha/sim.js)
  function rngFrom(seed) {
    let a = (safeNum(seed, 1) >>> 0);
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mix(a, b) {
    const ua = (safeNum(a, 0) >>> 0);
    const ub = (safeNum(b, 0) >>> 0);
    return (Math.imul((ua ^ Math.imul((ub + 1) >>> 0, 2654435761)) >>> 0, 2246822519) ^ 0x9E3779B9) >>> 0;
  }

  // Piecewise bounded growth curve: crisp early exponential, smooth mid/deep damping -> strictly finite & monotonic at Lv.300..1000+
  function boundedCurve(base, lvl, r1, knee1, r2, knee2, r3, cap) {
    const L = safeInt(lvl, 0, 0, 1e6);
    const b = safePos(base, 1);
    const lim = cap || MAX_SAFE_COST;
    const seg1 = Math.min(L, knee1);
    const seg2 = Math.max(0, Math.min(L, knee2) - knee1);
    const seg3 = Math.max(0, L - knee2);
    const v = b * safePow(r1, seg1, lim) * safePow(r2, seg2, lim) * safePow(r3, seg3, lim);
    if (!Number.isFinite(v) || v > lim) return lim;
    return v;
  }

  // ---------------------------------------------------------------- 1. THE PATCHBAY (2-Rail Modular Signal Routing Rack)
  // 16 distinct Transponder Chips spanning Amplifier, Splitter, Heat Sink, Phase Inverter,
  // Economy (Alloy, Power, Data, Salvage, Beryl-Pace), Signal, Combat (TTK, Hull, Overdrive), and Meta (Rollback DP).
  const OFF_BUS_EFF = 0.65;
  const AMPLIFIER_BASE = 0.20;   // +20% + 4%/lvl to immediate downstream chip
  const AMPLIFIER_PER_LVL = 0.04;
  const SPLITTER_BASE_RATIO = 0.70; // 70% of upstream output copied via jumper to opposite bus
  const SPLITTER_PER_LVL = 0.01;
  const SPLITTER_MAX_RATIO = 0.95;

  const PATCHBAY_CHIPS = {
    // --- Amplifiers (directional left-to-right boost to immediate downstream chip)
    amp_cascade: {
      id: 'amp_cascade',
      name: 'Cascade Pre-Amp',
      cat: 'amplifier',
      bus: 'any',
      desc: 'Boosts the chip immediately downstream on the same bus by +20% + 4%/lvl.',
      baseCost: { alloy: 140, power: 55, salvage: 24, data: 4 },
      ampBase: AMPLIFIER_BASE,
      ampPerLvl: AMPLIFIER_PER_LVL,
      effect: () => ({ mul: {}, add: {} }),
    },
    harmonic_booster: {
      id: 'harmonic_booster',
      name: 'Harmonic Overdrive Amp',
      cat: 'amplifier',
      bus: 'any',
      desc: 'Boosts immediate downstream chip by +20% + 4%/lvl and adds Lantern charging.',
      baseCost: { alloy: 180, power: 75, salvage: 32, data: 6 },
      ampBase: AMPLIFIER_BASE,
      ampPerLvl: AMPLIFIER_PER_LVL,
      effect: lvl => ({ mul: { signal: 0.04 + 0.01 * lvl }, add: {} }),
    },

    // --- Splitters (cross-bus jumper: copies 70% of upstream output to the opposite bus)
    bus_splitter: {
      id: 'bus_splitter',
      name: 'Cross-Bus Splitter',
      cat: 'splitter',
      bus: 'any',
      desc: 'Jumper-copies 70% (+1%/lvl above Lv.1, max 95%) of the immediately upstream chip output to the opposite bus.',
      baseCost: { alloy: 160, power: 70, salvage: 30, data: 5 },
      splitBase: SPLITTER_BASE_RATIO,
      splitPerLvl: SPLITTER_PER_LVL,
      effect: () => ({ mul: {}, add: {} }),
    },
    phase_coupler: {
      id: 'phase_coupler',
      name: 'Phase Coupler Splitter',
      cat: 'splitter',
      bus: 'any',
      desc: 'Jumper-copies 70% (+1%/lvl above Lv.1, max 95%) of upstream output to the opposite bus and speeds squad training.',
      baseCost: { alloy: 200, power: 85, salvage: 36, data: 6 },
      splitBase: SPLITTER_BASE_RATIO,
      splitPerLvl: SPLITTER_PER_LVL,
      effect: lvl => ({ mul: { build: 0.05 + 0.015 * lvl }, add: {} }),
    },

    // --- Heat Sink (24 Dec 2026, ruling 348-B: squad hull, half of the Aegis Hull Buffer at 0 attention, all of it at 100)
    thermal_sink: {
      id: 'thermal_sink',
      name: 'STATIC Heat Sink',
      cat: 'heatsink',
      bus: 'combat',
      desc: 'Raises squad hull. More STATIC attention, more hull.',
      baseCost: { alloy: 130, power: 60, salvage: 28, data: 4 },
      effect: (lvl, s) => {
        return { mul: { hp: PATCHBAY_CHIPS.aegis_buffer.effect(lvl).mul.hp * (0.5 + readStaticHeat(s) / 200) }, add: {} };
      },
    },

    // --- Phase Inverter (amplifies alien counter-damage)
    phase_inverter: {
      id: 'phase_inverter',
      name: 'Phase Inverter',
      cat: 'inverter',
      bus: 'combat',
      desc: 'Raises squad damage.',
      baseCost: { alloy: 150, power: 65, salvage: 30, data: 5 },
      effect: lvl => ({
        mul: {
          alienDmg: 0.18 + 0.04 * lvl,
          counterDmg: 0.18 + 0.04 * lvl,
          dmg: 0.06 + 0.015 * lvl,
        },
        add: {},
      }),
    },

    // --- Economy Chips: Alloy / Power / Data / Salvage / Beryl-Pace
    alloy_condenser: {
      id: 'alloy_condenser',
      name: 'Alloy Condenser',
      cat: 'alloy',
      bus: 'econ',
      desc: 'Boosts Alloy smelting and extraction throughput.',
      baseCost: { alloy: 100, power: 40, salvage: 18, data: 3 },
      effect: lvl => ({ mul: { alloy: 0.18 + 0.045 * lvl }, add: {} }),
    },
    grid_capacitor: {
      id: 'grid_capacitor',
      name: 'Ion Grid Capacitor',
      cat: 'power',
      bus: 'econ',
      desc: 'Boosts Power grid output across all collectors.',
      baseCost: { alloy: 100, power: 45, salvage: 18, data: 3 },
      effect: lvl => ({ mul: { power: 0.18 + 0.045 * lvl }, add: {} }),
    },
    cipher_demod: {
      id: 'cipher_demod',
      name: 'Cipher Demodulator',
      cat: 'data',
      bus: 'econ',
      desc: 'Amplifies Data decode yield and adds flat passive Data trickle.',
      baseCost: { alloy: 120, power: 55, salvage: 22, data: 4 },
      effect: lvl => ({
        mul: { data: 0.16 + 0.04 * lvl },
        add: { dataFlat: round3(0.05 * lvl) },
      }),
    },
    scrap_rectifier: {
      id: 'scrap_rectifier',
      name: 'Salvage Rectifier',
      cat: 'salvage',
      bus: 'econ',
      desc: 'Raises Salvage from raids and wreckage.',
      baseCost: { alloy: 115, power: 45, salvage: 24, data: 3 },
      effect: lvl => ({ mul: { salvage: 0.20 + 0.05 * lvl }, add: {} }),
    },
    beryl_resonator: {
      id: 'beryl_resonator',
      name: 'Beryl Pace Resonator',
      cat: 'beryl',
      bus: 'econ',
      desc: 'Raises raid loot. It brings no extra Beryl.',
      baseCost: { alloy: 175, power: 80, salvage: 35, data: 6 },
      effect: lvl => ({
        mul: {
          // Bounded sub-linear Beryl pace curve so deep levels stay rewarding without breaking Beryl economy
          berylPace: clamp(0.10 + 0.02 * Math.min(lvl, 25) + 0.005 * Math.max(0, lvl - 25), 0, 5.0),
          loot: 0.08 + 0.02 * lvl,
        },
        add: {},
      }),
    },

    // --- Signal Chip
    lantern_oscillator: {
      id: 'lantern_oscillator',
      name: 'Lantern Oscillator',
      cat: 'signal',
      bus: 'any',
      desc: 'Raises Lantern charging and expands its charge limit.',
      baseCost: { alloy: 135, power: 65, salvage: 25, data: 4 },
      effect: lvl => ({
        mul: { signal: 0.15 + 0.035 * lvl },
        add: { signalCap: Math.floor((lvl + 4) / 5) },
      }),
    },

    // --- Combat TTK / Hull / Overdrive Chips
    ttk_accelerator: {
      id: 'ttk_accelerator',
      name: 'TTK Pulse Clock',
      cat: 'ttk',
      bus: 'combat',
      desc: 'Raises squad damage. The fire rate stays the same.',
      baseCost: { alloy: 145, power: 60, salvage: 28, data: 5 },
      effect: lvl => ({
        mul: {
          dmg: 0.14 + 0.035 * lvl,
          ttk: 0.10 + 0.025 * lvl,
        },
        add: {},
      }),
    },
    aegis_buffer: {
      id: 'aegis_buffer',
      name: 'Aegis Hull Buffer',
      cat: 'combat',
      bus: 'combat',
      desc: 'Raises squad hull.',
      baseCost: { alloy: 130, power: 50, salvage: 26, data: 4 },
      effect: lvl => ({
        mul: {
          hp: 0.16 + 0.04 * lvl,
          garrison: 0.08 + 0.02 * lvl,
        },
        add: {},
      }),
    },
    rollback_capacitor: {
      id: 'rollback_capacitor',
      name: 'Rollback DP Condenser',
      cat: 'meta',
      bus: 'econ',
      desc: 'Raises Research speed. It brings no extra Doctrine Points.',
      baseCost: { alloy: 165, power: 75, salvage: 32, data: 6 },
      effect: lvl => ({
        mul: {
          dpMul: 0.12 + 0.03 * lvl,
          labSpeed: 0.10 + 0.025 * lvl,
        },
        add: {},
      }),
    },
    overdrive_coil: {
      id: 'overdrive_coil',
      name: 'Overdrive Carrier Coil',
      cat: 'combat',
      bus: 'combat',
      desc: 'Drives squad damage and training speed; scales uncapped with Carrier dB once Uncapped Overdrive is active.',
      baseCost: { alloy: 170, power: 75, salvage: 34, data: 6 },
      effect: (lvl, s) => {
        const db = s ? carrierAmplitudeDb(s, { skipWrite: true }) : 0;
        const uncapped = s && hasBroadcastLaw(s, 'uncapped_overdrive');
        const lawScale = uncapped ? (1 + 0.01 * Math.max(0, db - 80)) : 1;
        return {
          mul: {
            dmg: clamp((0.12 + 0.03 * lvl) * lawScale, 0, MAX_SAFE_MUL),
            build: clamp((0.12 + 0.03 * lvl) * lawScale, 0, MAX_SAFE_MUL),
          },
          add: {},
        };
      },
    },
  };

  const PATCHBAY_CHIP_IDS = Object.keys(PATCHBAY_CHIPS);
  const STARTER_CHIPS = ['alloy_condenser', 'ttk_accelerator', 'amp_cascade'];

  const PATCHBAY_PRESET_IDS = ['combat_push', 'economy_harvest', 'rollback_prep'];
  const DEFAULT_PRESETS = {
    combat_push: {
      id: 'combat_push',
      name: 'Combat Push',
      econBus: ['lantern_oscillator', 'scrap_rectifier', 'bus_splitter'],
      combatBus: ['amp_cascade', 'ttk_accelerator', 'phase_inverter', 'thermal_sink'],
    },
    economy_harvest: {
      id: 'economy_harvest',
      name: 'Economy Harvest',
      econBus: ['amp_cascade', 'alloy_condenser', 'bus_splitter'],
      combatBus: ['grid_capacitor', 'beryl_resonator', 'scrap_rectifier', 'cipher_demod'],
    },
    rollback_prep: {
      id: 'rollback_prep',
      name: 'Rollback Prep',
      econBus: ['amp_cascade', 'rollback_capacitor', 'cipher_demod'],
      combatBus: ['lantern_oscillator', 'phase_inverter', 'overdrive_coil', 'aegis_buffer'],
    },
  };

  function readStaticHeat(s) {
    if (!s || typeof s !== 'object') return 0;
    const raw = (s.skirmish && s.skirmish.heat != null) ? s.skirmish.heat
      : (s.sk && s.sk.heat != null) ? s.sk.heat
      : (s.heat != null ? s.heat : 0);
    return clamp(raw, 0, 100);
  }

  function resizeBus(arr, targetLen) {
    const out = Array.isArray(arr) ? arr.slice(0, targetLen) : [];
    while (out.length < targetLen) out.push(null);
    return out;
  }

  function patchbaySocketCaps(s) {
    const eg = s && s.endgame;
    const dbExtra = eg && eg.deepBand ? safeInt(eg.deepBand.unlockedSockets, 0, 0, 2) : 0;
    const hoExtra = eg ? safeInt(eg.handoverSockets, 0, 0, 2) : 0;
    const extra = Math.min(MAX_COMBAT_SOCKETS - BASE_COMBAT_SOCKETS, dbExtra + hoExtra);
    const econ = BASE_ECON_SOCKETS;
    const combat = BASE_COMBAT_SOCKETS + extra;
    return { econ, combat, total: econ + combat, maxTotal: MAX_TOTAL_SOCKETS };
  }

  // Idempotent, backward-compatible state initializer for fresh or legacy saves
  function ensureEndgame(s) {
    if (!s || typeof s !== 'object') throw new TypeError('ensureEndgame requires a state object');
    if (!s.endgame || typeof s.endgame !== 'object') s.endgame = {};
    const eg = s.endgame;
    eg.v = 1;

    if (!eg.deepBand || typeof eg.deepBand !== 'object') eg.deepBand = {};
    eg.deepBand.highestCleared = safeInt(eg.deepBand.highestCleared, 0, 0, 1e9);
    eg.deepBand.harmonicTuning = safeInt(eg.deepBand.harmonicTuning, 0, 0, MAX_SAFE_COST);
    eg.deepBand.bandsClearedTotal = safeInt(eg.deepBand.bandsClearedTotal, 0, 0, 1e9);
    const expectedDbSockets = (eg.deepBand.highestCleared >= 25 ? 2 : (eg.deepBand.highestCleared >= 10 ? 1 : 0));
    eg.deepBand.unlockedSockets = Math.max(safeInt(eg.deepBand.unlockedSockets, 0, 0, 2), expectedDbSockets);
    if (eg.deepBand.active === undefined) eg.deepBand.active = null;

    eg.handovers = safeInt(eg.handovers, 0, 0, 1e6);
    if (eg.bandsHandedOver == null && eg.handovers > 0) eg.bandsHandedOver = eg.deepBand.highestCleared;   // an older save: spent up to here
    eg.relayBeacons = safeInt(eg.relayBeacons, 0, 0, 1e9);
    eg.handoverSockets = Math.max(safeInt(eg.handoverSockets, 0, 0, 2), Math.min(2, eg.handovers));
    eg.relayDividendMul = Math.max(1, safeNum(eg.relayDividendMul, computeRelayDividendMul(eg.relayBeacons)));
    eg.dpRollbackMul = Math.max(1, safeNum(eg.dpRollbackMul, computeDpRollbackMul(eg.handovers, eg.relayBeacons)));

    if (!eg.carrier || typeof eg.carrier !== 'object') eg.carrier = {};
    if (!eg.carrier.records || typeof eg.carrier.records !== 'object') eg.carrier.records = {};
    const rec = eg.carrier.records;
    rec.deepestBand = Math.max(safeInt(rec.deepestBand, 0, 0, 1e9), eg.deepBand.highestCleared);
    rec.totalFirmwareMastery = safeInt(rec.totalFirmwareMastery, 0, 0, 1e9);
    rec.totalSubLvl = safeInt(rec.totalSubLvl, 0, 0, 1e9);
    rec.alienCapitals = safeInt(rec.alienCapitals, 0, 0, 1e9);
    rec.chipsTuned = safeInt(rec.chipsTuned, 0, 0, 1e9);
    rec.handovers = Math.max(safeInt(rec.handovers, 0, 0, 1e6), eg.handovers);
    eg.carrier.bestDb = safePos(eg.carrier.bestDb, 0);
    if (!eg.carrier.unlockedLaws || typeof eg.carrier.unlockedLaws !== 'object') eg.carrier.unlockedLaws = {};
    if (eg.carrier.secondaryFirmware === undefined) eg.carrier.secondaryFirmware = null;

    const caps = patchbaySocketCaps(s);
    if (!eg.patchbay || typeof eg.patchbay !== 'object') eg.patchbay = {};
    const pb = eg.patchbay;
    pb.sockets = { econ: caps.econ, combat: caps.combat };
    pb.econBus = resizeBus(pb.econBus, caps.econ);
    pb.combatBus = resizeBus(pb.combatBus, caps.combat);
    if (!pb.chips || typeof pb.chips !== 'object') {
      pb.chips = {};
      for (const cid of STARTER_CHIPS) pb.chips[cid] = { lvl: 1, tuned: 0, copies: 0 };
    } else {
      for (const cid in pb.chips) {
        if (!PATCHBAY_CHIPS[cid]) { delete pb.chips[cid]; continue; }
        const c = pb.chips[cid];
        if (!c || typeof c !== 'object') pb.chips[cid] = { lvl: 1, tuned: 0, copies: 0 };
        else {
          c.lvl = safeInt(c.lvl, 1, 1, 1e6);
          c.tuned = safeInt(c.tuned, Math.max(0, c.lvl - 1), 0, 1e6);
          c.copies = safeInt(c.copies, 0, 0, 1e9);
        }
      }
    }
    if (!pb.presets || typeof pb.presets !== 'object') pb.presets = {};
    for (const pid of PATCHBAY_PRESET_IDS) {
      const def = DEFAULT_PRESETS[pid];
      if (!pb.presets[pid] || typeof pb.presets[pid] !== 'object') {
        pb.presets[pid] = {
          id: pid,
          name: def.name,
          econBus: def.econBus.slice(0, caps.econ),
          combatBus: def.combatBus.slice(0, caps.combat),
        };
      } else {
        pb.presets[pid].id = pid;
        if (!pb.presets[pid].name) pb.presets[pid].name = def.name;
        pb.presets[pid].econBus = resizeBus(pb.presets[pid].econBus, caps.econ);
        pb.presets[pid].combatBus = resizeBus(pb.presets[pid].combatBus, caps.combat);
      }
    }
    if (pb.activePreset === undefined) pb.activePreset = null;

    if (!eg.blueprints || typeof eg.blueprints !== 'object') eg.blueprints = { saved: [] };
    if (!Array.isArray(eg.blueprints.saved)) eg.blueprints.saved = [];

    return eg;
  }

  function grantChip(s, chipId, lvl) {
    const eg = ensureEndgame(s);
    if (!PATCHBAY_CHIPS[chipId]) return { ok: false, msg: 'Unknown Transponder Chip.' };
    const lv = safeInt(lvl, 1, 1, 1e6);
    const cur = eg.patchbay.chips[chipId];
    if (!cur) {
      eg.patchbay.chips[chipId] = { lvl: lv, tuned: Math.max(0, lv - 1), copies: 0 };
    } else {
      cur.lvl = Math.max(cur.lvl, lv);
      cur.copies = safeInt(cur.copies, 0) + 1;
    }
    return { ok: true, chipId, state: eg.patchbay.chips[chipId] };
  }

  function installChip(s, bus, slot, chipId) {
    const eg = ensureEndgame(s);
    const pb = eg.patchbay;
    const busKey = bus === 'econ' ? 'econBus' : (bus === 'combat' ? 'combatBus' : null);
    if (!busKey) return { ok: false, msg: 'Invalid bus (use "econ" or "combat").' };
    const arr = pb[busKey];
    const idx = safeInt(slot, -1, -1, 99);
    if (idx < 0 || idx >= arr.length) return { ok: false, msg: `Slot ${slot} out of range for ${bus} bus (0..${arr.length - 1}).` };
    if (chipId == null) {
      arr[idx] = null;
      pb.activePreset = null;
      return { ok: true, bus, slot: idx, chipId: null };
    }
    if (!PATCHBAY_CHIPS[chipId]) return { ok: false, msg: 'Unknown Transponder Chip.' };
    if (!pb.chips[chipId]) return { ok: false, msg: `Chip "${chipId}" is not owned.` };
    // Enforce unique chip instance across both buses (move if already slotted elsewhere)
    for (const k of ['econBus', 'combatBus']) {
      for (let i = 0; i < pb[k].length; i++) {
        if (pb[k][i] === chipId) pb[k][i] = null;
      }
    }
    arr[idx] = chipId;
    pb.activePreset = null;
    return { ok: true, bus, slot: idx, chipId };
  }

  function removeChip(s, bus, slot) {
    return installChip(s, bus, slot, null);
  }

  // Strictly finite tuning cost curve even at Lv.300+ (Ruling 255)
  function chipTuneCost(chipId, currentLvl) {
    const def = PATCHBAY_CHIPS[chipId];
    if (!def) return null;
    const L = safeInt(currentLvl, 1, 1, 1e6);
    const step = Math.max(0, L - 1);
    const out = {};
    for (const k in def.baseCost) {
      const val = boundedCurve(def.baseCost[k], step, 1.22, 30, 1.045, 200, 1.015, MAX_SAFE_COST);
      out[k] = Math.max(1, Math.min(MAX_SAFE_COST, Math.ceil(val)));
    }
    return out;
  }

  function tuneChip(s, chipId, opts) {
    const eg = ensureEndgame(s);
    const def = PATCHBAY_CHIPS[chipId];
    if (!def) return { ok: false, msg: 'Unknown Transponder Chip.' };
    const pb = eg.patchbay;
    if (!pb.chips[chipId]) {
      if (opts && opts.free) pb.chips[chipId] = { lvl: 1, tuned: 0, copies: 0 };
      else return { ok: false, msg: `Chip "${chipId}" is not owned.` };
    }
    const chip = pb.chips[chipId];
    const cost = chipTuneCost(chipId, chip.lvl);
    const free = !!(opts && opts.free);
    if (!free) {
      if (!s.res || typeof s.res !== 'object') return { ok: false, msg: 'Missing resources ledger.', cost };
      for (const k in cost) {
        if (safePos(s.res[k], 0) < cost[k]) {
          return { ok: false, msg: `Insufficient ${k} (need ${cost[k]}).`, cost, missing: k };
        }
      }
      for (const k in cost) s.res[k] = safePos(s.res[k], 0) - cost[k];
    }
    chip.lvl = safeInt(chip.lvl + 1, 2, 1, 1e6);
    chip.tuned = safeInt(chip.tuned + 1, 1, 0, 1e6);
    eg.carrier.records.chipsTuned = safeInt(eg.carrier.records.chipsTuned + 1, 1, 0, 1e9);
    syncCarrierLock(s);
    return { ok: true, chipId, lvl: chip.lvl, cost: free ? {} : cost };
  }

  function resolvePresetId(presetId) {
    if (typeof presetId === 'number' && PATCHBAY_PRESET_IDS[presetId]) return PATCHBAY_PRESET_IDS[presetId];
    if (typeof presetId === 'string' && PATCHBAY_PRESET_IDS.includes(presetId)) return presetId;
    return null;
  }

  function savePatchPreset(s, presetId, customName) {
    const eg = ensureEndgame(s);
    const pid = resolvePresetId(presetId);
    if (!pid) return { ok: false, msg: `Unknown preset "${presetId}". Use combat_push, economy_harvest, or rollback_prep.` };
    const pb = eg.patchbay;
    const prev = pb.presets[pid];
    pb.presets[pid] = {
      id: pid,
      name: (typeof customName === 'string' && customName.trim()) ? customName.trim().slice(0, 32) : prev.name,
      econBus: pb.econBus.slice(),
      combatBus: pb.combatBus.slice(),
    };
    pb.activePreset = pid;
    return { ok: true, presetId: pid, preset: pb.presets[pid] };
  }

  function loadPatchPreset(s, presetId) {
    const eg = ensureEndgame(s);
    const pid = resolvePresetId(presetId);
    if (!pid) return { ok: false, msg: `Unknown preset "${presetId}".` };
    const pb = eg.patchbay;
    const preset = pb.presets[pid];
    const caps = patchbaySocketCaps(s);
    const seen = new Set();
    const skipped = [];

    const fillBus = (src, maxLen) => {
      const out = [];
      for (let i = 0; i < maxLen; i++) {
        const cid = (src && src[i]) || null;
        if (cid && pb.chips[cid] && PATCHBAY_CHIPS[cid] && !seen.has(cid)) {
          out.push(cid);
          seen.add(cid);
        } else {
          if (cid && (!pb.chips[cid] || !PATCHBAY_CHIPS[cid])) skipped.push(cid);
          out.push(null);
        }
      }
      return out;
    };

    pb.econBus = fillBus(preset.econBus, caps.econ);
    pb.combatBus = fillBus(preset.combatBus, caps.combat);
    pb.activePreset = pid;
    return { ok: true, presetId: pid, name: preset.name, econBus: pb.econBus.slice(), combatBus: pb.combatBus.slice(), skipped };
  }

  // Evaluates 2-rail Patchbay strictly left-to-right with directional Amplifier & Cross-Bus Splitter jumpers.
  // Returns { mul, add, links, busSummary } matching alpha/sim.js computeMods(s) { mul, add } tuple shape!
  function computePatchbayMods(s) {
    const mul = {};
    const add = {};
    const links = [];
    const busSummary = { econ: [], combat: [] };
    if (!s || typeof s !== 'object') return { mul, add, links, busSummary };

    const eg = ensureEndgame(s);
    const pb = eg.patchbay;
    const extraJumperLaw = hasBroadcastLaw(s, 'extra_jumper');

    const pushMul = (k, label, factor) => {
      if (!Number.isFinite(factor) || factor === 1 || factor <= 0) return;
      const clamped = clamp(factor, 0.01, MAX_SAFE_MUL);
      (mul[k] = mul[k] || []).push([label, clamped]);
    };
    const pushAdd = (k, label, val) => {
      if (!Number.isFinite(val) || val === 0) return;
      const clamped = clamp(val, -MAX_SAFE_VAL, MAX_SAFE_VAL);
      (add[k] = add[k] || []).push([label, clamped]);
    };

    const buses = [
      { id: 'econ', opposite: 'combat', slots: pb.econBus },
      { id: 'combat', opposite: 'econ', slots: pb.combatBus },
    ];

    // Pass 1: Evaluate each bus left-to-right (0 -> N-1)
    const slotOutputs = { econ: [], combat: [] };
    for (const bus of buses) {
      let pendingAmp = null; // { fromSlot, chipId, bonus }
      for (let i = 0; i < bus.slots.length; i++) {
        const cid = bus.slots[i];
        if (!cid || !PATCHBAY_CHIPS[cid] || !pb.chips[cid]) {
          // Empty socket breaks immediate downstream amplifier adjacency
          pendingAmp = null;
          slotOutputs[bus.id][i] = null;
          busSummary[bus.id].push(null);
          continue;
        }
        const def = PATCHBAY_CHIPS[cid];
        const chip = pb.chips[cid];
        const lvl = safeInt(chip.lvl, 1, 1, 1e6);
        const busMatch = (def.bus === 'any' || def.bus === bus.id) ? 1.0 : OFF_BUS_EFF;

        let ampMul = 1.0;
        if (pendingAmp) {
          ampMul = clamp(1 + pendingAmp.bonus, 1, MAX_SAFE_MUL);
          links.push({
            kind: 'amp',
            bus: bus.id,
            fromSlot: pendingAmp.fromSlot,
            toSlot: i,
            fromChip: pendingAmp.chipId,
            toChip: cid,
            ampBonus: pendingAmp.bonus,
            ampMul,
          });
          pendingAmp = null;
        }

        const raw = def.effect(lvl, s) || { mul: {}, add: {} };
        const effMul = {};
        const effAdd = {};
        const label = `Patchbay: ${def.name} Lv.${lvl}${ampMul > 1 ? ' [AMP]' : ''}`;

        for (const k in (raw.mul || {})) {
          const delta = clamp(safeNum(raw.mul[k], 0) * busMatch * ampMul, -0.95, MAX_SAFE_MUL - 1);
          if (delta !== 0) {
            effMul[k] = delta;
            pushMul(k, label, 1 + delta);
          }
        }
        for (const k in (raw.add || {})) {
          const delta = clamp(safeNum(raw.add[k], 0) * busMatch * ampMul, -MAX_SAFE_VAL, MAX_SAFE_VAL);
          if (delta !== 0) {
            effAdd[k] = delta;
            pushAdd(k, label, delta);
          }
        }

        // Amplifier primes immediate downstream chip (slot i + 1)
        if (def.cat === 'amplifier') {
          const base = safePos(def.ampBase, AMPLIFIER_BASE);
          const per = safePos(def.ampPerLvl, AMPLIFIER_PER_LVL);
          const bonus = clamp((base + per * lvl) * busMatch, 0, MAX_SAFE_MUL);
          pendingAmp = { fromSlot: i, chipId: cid, bonus };
        }

        // Splitter copies 70% (+1%/lvl above Lv.1, +10% with extra_jumper law, max 95%) of immediately upstream chip output to opposite bus
        if (def.cat === 'splitter' && i > 0) {
          const upstream = slotOutputs[bus.id][i - 1];
          if (upstream && (Object.keys(upstream.mul).length || Object.keys(upstream.add).length)) {
            const rawRatio = safePos(def.splitBase, SPLITTER_BASE_RATIO)
              + safePos(def.splitPerLvl, SPLITTER_PER_LVL) * Math.max(0, lvl - 1)
              + (extraJumperLaw ? 0.10 : 0);
            const ratio = clamp(rawRatio * busMatch * (ampMul > 1 ? Math.min(1.35, ampMul) : 1), 0, SPLITTER_MAX_RATIO);
            const jLabel = `Patchbay Jumper: ${def.name} (${bus.id}→${bus.opposite})`;
            const copiedMul = {};
            const copiedAdd = {};
            for (const k in upstream.mul) {
              const d = clamp(upstream.mul[k] * ratio, -0.95, MAX_SAFE_MUL - 1);
              if (d !== 0) {
                copiedMul[k] = d;
                pushMul(k, jLabel, 1 + d);
              }
            }
            for (const k in upstream.add) {
              const d = clamp(upstream.add[k] * ratio, -MAX_SAFE_VAL, MAX_SAFE_VAL);
              if (d !== 0) {
                copiedAdd[k] = d;
                pushAdd(k, jLabel, d);
              }
            }
            const oppLen = bus.opposite === 'econ' ? pb.econBus.length : pb.combatBus.length;
            links.push({
              kind: 'jumper',
              fromBus: bus.id,
              fromSlot: i,
              upstreamSlot: i - 1,
              upstreamChip: upstream.chipId,
              splitterChip: cid,
              toBus: bus.opposite,
              toSlot: Math.min(i, Math.max(0, oppLen - 1)),
              ratio,
              copiedMul,
              copiedAdd,
              boostedByLaw: extraJumperLaw,
            });
          }
        }

        const record = { chipId: cid, lvl, busMatch, ampMul, mul: effMul, add: effAdd };
        slotOutputs[bus.id][i] = record;
        busSummary[bus.id].push(record);
      }
    }

    // Auxiliary Cross-Bus Jumper Broadcast Law: mirrors 25% of the last active Econ chip onto Combat bus
    if (extraJumperLaw) {
      let lastEconIdx = -1;
      for (let i = slotOutputs.econ.length - 1; i >= 0; i--) {
        const o = slotOutputs.econ[i];
        if (o && (Object.keys(o.mul).length || Object.keys(o.add).length)) { lastEconIdx = i; break; }
      }
      if (lastEconIdx >= 0) {
        const src = slotOutputs.econ[lastEconIdx];
        const ratio = 0.25;
        const lLabel = 'Broadcast Law: Auxiliary Cross-Bus Jumper';
        const copiedMul = {};
        for (const k in src.mul) {
          const d = clamp(src.mul[k] * ratio, -0.95, MAX_SAFE_MUL - 1);
          if (d !== 0) { copiedMul[k] = d; pushMul(k, lLabel, 1 + d); }
        }
        links.push({
          kind: 'law_jumper',
          fromBus: 'econ',
          fromSlot: lastEconIdx,
          upstreamChip: src.chipId,
          toBus: 'combat',
          toSlot: 0,
          ratio,
          copiedMul,
        });
      }
    }

    return { mul, add, links, busSummary };
  }

  // ---------------------------------------------------------------- 2. DEEP-BAND SWEEPS (Band 1 -> Infinity)
  const INTERFERENCE_CONDITIONS = {
    solar_flare: {
      id: 'solar_flare',
      name: 'Solar Flare',
      desc: 'Enemies hit 20% harder. Loot and Harmonic Tuning pay 15% more.',
      enemyDmgMul: 1.20,
      hazardDmgMul: 1.15,
      accuracyMul: 1.0,
      speedMul: 1.0,
      telegraphBonus: 0,
      escortMul: 1.0,
      rewardMul: 1.15,
      harmonicBonus: 1.15,
    },
    static_whiteout: {
      id: 'static_whiteout',
      name: 'Static Whiteout',
      desc: 'Your squad deals 15% less damage. Loot pays 15% more.',
      enemyDmgMul: 1.0,
      hazardDmgMul: 1.0,
      accuracyMul: 0.85,
      speedMul: 1.0,
      telegraphBonus: 0.1,
      escortMul: 1.0,
      rewardMul: 1.15,
      harmonicBonus: 1.10,
    },
    cross_band_ambush: {
      id: 'cross_band_ambush',
      name: 'Cross-Band Ambush',
      desc: 'Enemies hit 10% harder and bring more escorts. Loot pays 20% more.',
      enemyDmgMul: 1.10,
      hazardDmgMul: 1.0,
      accuracyMul: 1.0,
      speedMul: 1.08,
      telegraphBonus: 0,
      escortMul: 1.15,
      rewardMul: 1.20,
      harmonicBonus: 1.15,
    },
    ion_drift: {
      id: 'ion_drift',
      name: 'Ion Drift',
      desc: 'Everyone but your squad moves 12% slower. Harmonic Tuning pays 25% more.',
      enemyDmgMul: 1.0,
      hazardDmgMul: 0.95,
      accuracyMul: 0.95,
      speedMul: 0.88,
      telegraphBonus: 0.2,
      escortMul: 1.0,
      rewardMul: 1.10,
      harmonicBonus: 1.25,
    },
  };
  const INTERFERENCE_IDS = Object.keys(INTERFERENCE_CONDITIONS);
  const DEEP_BAND_MODES = ['convoy', 'last_stand', 'escort'];

  // Ruling 253: Fair Environmental Hazards (no-one-shot cap <= 35% maxHp per sweep cycle, telegraph >= 1.5s)
  const ESCORT_HAZARD_MAX_DMG_FRAC = 0.35;
  const ESCORT_MIN_TELEGRAPH_S = 1.5;

  // Bounded scaling for Band 1 -> Infinity (finite at Band 50, Band 200, Band 1000)
  function deepBandScale(bandNum) {
    const b = safeInt(bandNum, 1, 1, 1e9);
    return boundedCurve(1, b - 1, 1.14, 40, 1.03, 180, 1.008, MAX_SAFE_MUL);
  }

  function makeConvoyEncounter(r, bandNum, cond, scale) {
    const engineCount = bandNum >= 15 ? 2 : 1;
    const cargoCount = 2 + Math.min(3, Math.floor(bandNum / 8));
    const escortCount = Math.max(2, Math.round((2 + Math.min(5, Math.floor(bandNum / 5))) * cond.escortMul));
    const canyonLen = 120;
    const baseSpeed = 4.2 * cond.speedMul; // ~28.5s full crossing if unhindered
    const warpTimer = round3((canyonLen / baseSpeed) + 6);
    const cars = [];
    for (let i = 0; i < engineCount; i++) {
      const hp = Math.round((240 + r() * 40) * scale);
      cars.push({ id: 'eng_' + (i + 1), role: 'engine', hp, maxHp: hp, dps: round3(4 * scale * cond.enemyDmgMul), alive: true });
    }
    for (let i = 0; i < cargoCount; i++) {
      const hp = Math.round((180 + r() * 30) * scale);
      cars.push({ id: 'cargo_' + (i + 1), role: 'cargo', hp, maxHp: hp, dps: 0, alive: true });
    }
    const escorts = [];
    for (let i = 0; i < escortCount; i++) {
      const hp = Math.round((95 + r() * 25) * scale);
      escorts.push({ id: 'esc_' + (i + 1), role: 'escort', hp, maxHp: hp, dps: round3((7.5 + r() * 2) * scale * cond.enemyDmgMul), alive: true });
    }
    return {
      mode: 'convoy',
      name: 'Orbital Convoy Interception',
      band: bandNum,
      interference: cond.id,
      status: 'active', // 'active' | 'won' | 'lost'
      reason: null,
      t: 0,
      canyonLen,
      progress: 0,
      baseSpeed: round3(baseSpeed),
      speed: round3(baseSpeed),
      warpTimer,
      maxWarpTimer: warpTimer,
      cars,
      escorts,
      squadHp: Math.round(420 * scale),
      squadMaxHp: Math.round(420 * scale),
      squadDps: round3(62 * scale),
      enginesDestroyed: 0,
      escortsDestroyed: 0,
    };
  }

  function makeLastStandEncounter(r, bandNum, cond, scale) {
    const dishMaxHp = Math.round(650 * scale);
    const dishHp = Math.round(dishMaxHp * 0.82); // damaged Relay Dish under repair
    const bearings = ['N', 'E', 'S', 'W'];
    const waves = [1, 2, 3].map(wIdx => {
      const dirCount = Math.min(4, wIdx + 1); // Wave 1: 2 dirs, Wave 2: 3 dirs, Wave 3: 4 dirs
      const count = Math.max(2, Math.round((2 + wIdx * 2) * cond.escortMul));
      const units = [];
      for (let i = 0; i < count; i++) {
        const elite = wIdx === 3 && i === 0;
        const hp = Math.round((elite ? 190 : 75 + wIdx * 18) * (0.9 + r() * 0.2) * scale);
        const dps = round3((elite ? 16 : 6.5 + wIdx * 2.2) * scale * cond.enemyDmgMul);
        const bearing = bearings[(i + wIdx) % dirCount];
        units.push({
          id: `w${wIdx}_u${i + 1}`,
          wave: wIdx,
          bearing,
          elite,
          dist: 34 + (i % 3) * 4,
          speed: round3((3.4 + (elite ? -0.4 : 0.3 * (i % 2))) * cond.speedMul),
          hp,
          maxHp: hp,
          dps,
          alive: true,
        });
      }
      return {
        wave: wIdx,
        spawnAt: wIdx === 1 ? 0 : (wIdx === 2 ? 12 : 26),
        spawned: false,
        directions: bearings.slice(0, dirCount),
        units,
      };
    });
    return {
      mode: 'last_stand',
      name: 'Relay Last-Stand Defense',
      band: bandNum,
      interference: cond.id,
      status: 'active',
      reason: null,
      t: 0,
      dishHp,
      dishMaxHp,
      waves,
      activeEnemies: [],
      wavesSpawned: 0,
      totalWaves: 3,
      enemiesKilled: 0,
      squadHp: Math.round(460 * scale),
      squadMaxHp: Math.round(460 * scale),
      squadDps: round3(68 * scale),
    };
  }

  function makeEscortEncounter(r, bandNum, cond, scale) {
    const routeLen = 100;
    const droneMaxHp = Math.round(320 * scale);
    const sweepCount = 3 + Math.min(2, Math.floor(bandNum / 10));
    const hazards = [];
    for (let i = 0; i < sweepCount; i++) {
      const center = Math.round(((i + 1) / (sweepCount + 1)) * routeLen);
      const halfWidth = 6.5;
      const telegraphDur = clamp(1.7 + cond.telegraphBonus, ESCORT_MIN_TELEGRAPH_S, 2.2);
      const activeDur = 2.6;
      const cooldownDur = 3.2;
      hazards.push({
        id: 'sweep_' + (i + 1),
        kind: i % 2 === 0 ? 'radiation_sweep' : 'laser_sweep',
        xMin: center - halfWidth,
        xMax: center + halfWidth,
        phase: i === 0 ? 'telegraph' : 'cooldown',
        phaseT: i === 0 ? telegraphDur : round3(1.2 + i * 0.9),
        telegraphDur,
        activeDur,
        cooldownDur,
        cycle: 1,
        // Ruling 253: strictly capped <= 0.35 maxHp per cycle
        maxDmgFrac: Math.min(ESCORT_HAZARD_MAX_DMG_FRAC, round3(0.28 * cond.hazardDmgMul)),
        cycleDmg: {}, // unitKey -> damage dealt in current cycle
      });
    }
    const relics = [
      { id: 'relic_1', x: 28, collected: false, salvage: Math.round(40 * scale), data: Math.max(1, Math.round(2 * Math.sqrt(scale))) },
      { id: 'relic_2', x: 58, collected: false, salvage: Math.round(55 * scale), data: Math.max(1, Math.round(3 * Math.sqrt(scale))) },
      { id: 'relic_3', x: 84, collected: false, salvage: Math.round(70 * scale), data: Math.max(2, Math.round(4 * Math.sqrt(scale))) },
    ];
    const patrolCount = 2 + Math.min(4, Math.floor(bandNum / 6));
    const patrols = [];
    for (let i = 0; i < patrolCount; i++) {
      const hp = Math.round((80 + r() * 25) * scale);
      patrols.push({
        id: 'pat_' + (i + 1),
        x: Math.round(18 + (i + 0.5) * (72 / patrolCount)),
        hp,
        maxHp: hp,
        dps: round3(6.5 * scale * cond.enemyDmgMul),
        alive: true,
      });
    }
    return {
      mode: 'escort',
      name: 'Dead-Signal Escort Gauntlet',
      band: bandNum,
      interference: cond.id,
      status: 'active',
      reason: null,
      t: 0,
      timer: 75,
      maxTimer: 75,
      routeLen,
      drone: {
        id: 'relay_drone',
        x: 0,
        hp: droneMaxHp,
        maxHp: droneMaxHp,
        speed: round3(4.8 * cond.speedMul),
        evading: false,
      },
      hazards,
      relics,
      relicsCollected: 0,
      patrols,
      squadHp: Math.round(400 * scale),
      squadMaxHp: Math.round(400 * scale),
      squadDps: round3(64 * scale),
      avoidEvents: 0,
    };
  }

  function genDeepBand(seed, bandNum) {
    const b = safeInt(bandNum, 1, 1, 1e9);
    const s = (safeNum(seed, 1) >>> 0);
    const r = rngFrom(mix(s, b * 7919 + 17));
    const condId = INTERFERENCE_IDS[(b - 1 + Math.floor(r() * INTERFERENCE_IDS.length)) % INTERFERENCE_IDS.length];
    const cond = INTERFERENCE_CONDITIONS[condId];
    const scale = deepBandScale(b);

    // Deterministic shuffle of all 3 non-base tactical modes
    const modes = DEEP_BAND_MODES.slice();
    for (let i = modes.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = modes[i]; modes[i] = modes[j]; modes[j] = tmp;
    }

    const encounters = modes.map((mode, idx) => {
      const er = rngFrom(mix(s, b * 31337 + idx * 101));
      if (mode === 'convoy') return makeConvoyEncounter(er, b, cond, scale);
      if (mode === 'last_stand') return makeLastStandEncounter(er, b, cond, scale);
      return makeEscortEncounter(er, b, cond, scale);
    });

    const harmonicReward = Math.max(1, Math.min(MAX_SAFE_COST, Math.round((3 + b * 1.5) * cond.harmonicBonus)));
    const rewards = {
      harmonic: harmonicReward,
      alloy: Math.min(MAX_SAFE_COST, Math.round(280 * scale * cond.rewardMul)),
      power: Math.min(MAX_SAFE_COST, Math.round(140 * scale * cond.rewardMul)),
      salvage: Math.min(MAX_SAFE_COST, Math.round(85 * scale * cond.rewardMul)),
      data: Math.min(MAX_SAFE_COST, Math.max(2, Math.round(5 * Math.pow(scale, 0.55) * cond.rewardMul))),
      socketUnlock: b === 10 ? 1 : (b === 25 ? 2 : 0),
    };

    return {
      seed: s,
      band: b,
      interference: cond.id,
      interferenceInfo: cond,
      scale: round3(scale),
      encounters,
      currentIdx: 0,
      status: 'active',
      rewards,
    };
  }

  // --- Mode 1: tickConvoy
  function tickConvoy(enc, dt, opts) {
    if (!enc || enc.mode !== 'convoy' || enc.status !== 'active') return enc;
    const step = clamp(dt, 0, 5);
    if (step <= 0) return enc;
    opts = opts || {};
    const cond = INTERFERENCE_CONDITIONS[enc.interference] || INTERFERENCE_CONDITIONS.solar_flare;
    const squadDps = safePos(opts.squadDps != null ? opts.squadDps : enc.squadDps, enc.squadDps) * cond.accuracyMul;
    const focus = opts.focus || 'auto'; // 'engines' | 'escorts' | 'cargo' | 'auto'

    enc.t = round3(enc.t + step);

    // 1. Squad attacks convoy targets
    let remDmg = squadDps * step;
    const aliveEngines = enc.cars.filter(c => c.role === 'engine' && c.alive);
    const aliveCargo = enc.cars.filter(c => c.role === 'cargo' && c.alive);
    const aliveEscorts = enc.escorts.filter(e => e.alive);

    const orderedTargets = focus === 'escorts'
      ? aliveEscorts.concat(aliveEngines, aliveCargo)
      : (focus === 'cargo'
        ? aliveCargo.concat(aliveEngines, aliveEscorts)
        : aliveEngines.concat(aliveCargo, aliveEscorts));

    for (const tgt of orderedTargets) {
      if (remDmg <= 1e-6) break;
      const deal = Math.min(tgt.hp, remDmg);
      tgt.hp = Math.max(0, tgt.hp - deal);
      remDmg -= deal;
      if (tgt.hp <= 1e-6) {
        tgt.hp = 0;
        tgt.alive = false;
        if (tgt.role === 'engine') enc.enginesDestroyed++;
        else if (tgt.role === 'escort') enc.escortsDestroyed++;
      }
    }

    // 2. Check win: all train cars destroyed (engines + cargo)
    const carsLeft = enc.cars.filter(c => c.alive);
    if (carsLeft.length === 0) {
      enc.speed = 0;
      enc.status = 'won';
      enc.reason = 'convoy_destroyed';
      return enc;
    }

    // 3. Convoy movement proportional to surviving Engine Cars
    const totalEngines = enc.cars.filter(c => c.role === 'engine').length || 1;
    const liveEnginesNow = enc.cars.filter(c => c.role === 'engine' && c.alive).length;
    enc.speed = round3(enc.baseSpeed * (liveEnginesNow / totalEngines));
    enc.progress = Math.min(enc.canyonLen, round3(enc.progress + enc.speed * step));

    // Warp timer ticks down while engines still drive the freighter (halted if all engines destroyed!)
    if (liveEnginesNow > 0) {
      enc.warpTimer = Math.max(0, round3(enc.warpTimer - step));
    }

    // 4. Escorts & armed engines return fire on player squad
    const armorMul = clamp(1 / (1 + safePos(opts.armor, 0)), 0.15, 1.0);
    let inDps = 0;
    for (const e of enc.escorts) if (e.alive) inDps += safePos(e.dps, 0);
    for (const c of enc.cars) if (c.alive) inDps += safePos(c.dps, 0);
    enc.squadHp = Math.max(0, round3(enc.squadHp - inDps * armorMul * step));

    // 5. Loss conditions: warp-out or squad wiped
    if (enc.progress >= enc.canyonLen || enc.warpTimer <= 0) {
      enc.status = 'lost';
      enc.reason = 'convoy_warped_out';
    } else if (enc.squadHp <= 0) {
      enc.status = 'lost';
      enc.reason = 'squad_wiped';
    }
    return enc;
  }

  // --- Mode 2: tickLastStand
  function tickLastStand(enc, dt, opts) {
    if (!enc || enc.mode !== 'last_stand' || enc.status !== 'active') return enc;
    const step = clamp(dt, 0, 5);
    if (step <= 0) return enc;
    opts = opts || {};
    const cond = INTERFERENCE_CONDITIONS[enc.interference] || INTERFERENCE_CONDITIONS.solar_flare;
    const squadDps = safePos(opts.squadDps != null ? opts.squadDps : enc.squadDps, enc.squadDps) * cond.accuracyMul;
    const repairRate = safePos(opts.repairRate, 0);

    enc.t = round3(enc.t + step);

    // 1. Spawn escalating multi-directional waves on timer OR immediately if arena is clear
    const activeAliveBefore = enc.activeEnemies.some(u => u.alive);
    for (const w of enc.waves) {
      if (!w.spawned && (enc.t >= w.spawnAt || (!activeAliveBefore && w.wave === enc.wavesSpawned + 1))) {
        w.spawned = true;
        enc.wavesSpawned++;
        for (const u of w.units) enc.activeEnemies.push(u);
      }
    }

    // 2. Squad fires on closest threats to the Relay Dish
    const live = enc.activeEnemies.filter(u => u.alive).sort((a, b) => a.dist - b.dist);
    let remDmg = squadDps * step;
    for (const u of live) {
      if (remDmg <= 1e-6) break;
      const deal = Math.min(u.hp, remDmg);
      u.hp = Math.max(0, u.hp - deal);
      remDmg -= deal;
      if (u.hp <= 1e-6) {
        u.hp = 0;
        u.alive = false;
        enc.enemiesKilled++;
      }
    }

    // 3. Surviving enemies advance toward Relay Dish and attack it (and splash defending squad)
    const armorMul = clamp(1 / (1 + safePos(opts.armor, 0)), 0.15, 1.0);
    let dishDmg = 0;
    let squadDmg = 0;
    for (const u of enc.activeEnemies) {
      if (!u.alive) continue;
      if (u.dist > 0) {
        u.dist = Math.max(0, round3(u.dist - u.speed * step));
      }
      if (u.dist <= 6) {
        dishDmg += safePos(u.dps, 0) * step;
        squadDmg += safePos(u.dps, 0) * 0.45 * armorMul * step;
      } else if (u.dist <= 16) {
        squadDmg += safePos(u.dps, 0) * 0.35 * armorMul * step;
      }
    }

    if (repairRate > 0 && enc.dishHp > 0) {
      enc.dishHp = Math.min(enc.dishMaxHp, round3(enc.dishHp + repairRate * step));
    }
    enc.dishHp = Math.max(0, round3(enc.dishHp - dishDmg));
    enc.squadHp = Math.max(0, round3(enc.squadHp - squadDmg));

    // 4. Resolve loss / win
    if (enc.dishHp <= 0) {
      enc.status = 'lost';
      enc.reason = 'dish_destroyed';
      return enc;
    }
    if (enc.squadHp <= 0) {
      enc.status = 'lost';
      enc.reason = 'squad_wiped';
      return enc;
    }
    const allSpawned = enc.waves.every(w => w.spawned);
    const anyAlive = enc.activeEnemies.some(u => u.alive);
    if (allSpawned && !anyAlive) {
      enc.status = 'won';
      enc.reason = 'relay_held';
    }
    return enc;
  }

  // --- Mode 3: tickEscort (Ruling 253 fair auto-avoidance & no-one-shot cap <= 35% maxHp per sweep cycle)
  function tickEscort(enc, dt, opts) {
    if (!enc || enc.mode !== 'escort' || enc.status !== 'active') return enc;
    const step = clamp(dt, 0, 5);
    if (step <= 0) return enc;
    opts = opts || {};
    const cond = INTERFERENCE_CONDITIONS[enc.interference] || INTERFERENCE_CONDITIONS.solar_flare;
    const autoAvoid = opts.autoAvoid !== false; // Ruling 253: fair auto-avoidance ON by default
    const forceAdvance = !!opts.forceAdvance;
    const squadDps = safePos(opts.squadDps != null ? opts.squadDps : enc.squadDps, enc.squadDps) * cond.accuracyMul;
    const armorMul = clamp(1 / (1 + safePos(opts.armor, 0)), 0.15, 1.0);

    enc.t = round3(enc.t + step);
    enc.timer = Math.max(0, round3(enc.timer - step));

    // 1. Advance hazard sweep state machines (cooldown -> telegraph -> active -> cooldown)
    for (const h of enc.hazards) {
      h.phaseT = round3(h.phaseT - step);
      while (h.phaseT <= 0) {
        if (h.phase === 'cooldown') {
          h.phase = 'telegraph';
          h.phaseT = round3(h.phaseT + h.telegraphDur);
        } else if (h.phase === 'telegraph') {
          h.phase = 'active';
          h.phaseT = round3(h.phaseT + h.activeDur);
          h.cycleDmg = {};
        } else {
          h.phase = 'cooldown';
          h.cycle++;
          h.phaseT = round3(h.phaseT + h.cooldownDur);
          h.cycleDmg = {};
        }
      }
    }

    // 2. Fair auto-avoidance: if a hazard directly ahead or overlapping is telegraphing/active, drone holds safe just outside the lane!
    const d = enc.drone;
    const nextX = Math.min(enc.routeLen, d.x + d.speed * step);
    let blockedByHazard = false;
    d.evading = false;
    if (autoAvoid && !forceAdvance) {
      for (const h of enc.hazards) {
        if (h.phase !== 'telegraph' && h.phase !== 'active') continue;
        // If drone is approaching the lane edge, halt outside xMin until sweep clears
        if (d.x < h.xMin && nextX >= h.xMin - 0.5) {
          blockedByHazard = true;
          d.evading = true;
          enc.avoidEvents++;
          break;
        }
        // If already inside during telegraph window, retreat/step clear of lane
        if (h.phase === 'telegraph' && d.x >= h.xMin && d.x <= h.xMax) {
          const distLeft = d.x - h.xMin;
          const distRight = h.xMax - d.x;
          const stepOut = d.speed * 1.35 * step;
          d.x = distRight <= distLeft
            ? Math.min(enc.routeLen, round3(d.x + stepOut))
            : Math.max(0, round3(d.x - stepOut));
          blockedByHazard = true;
          d.evading = true;
          enc.avoidEvents++;
          break;
        }
      }
    }

    // 3. Squad engages nearby patrol interceptors
    let remDmg = squadDps * step;
    const nearbyPatrols = enc.patrols.filter(p => p.alive && Math.abs(p.x - d.x) <= 18).sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x));
    for (const p of nearbyPatrols) {
      if (remDmg <= 1e-6) break;
      const deal = Math.min(p.hp, remDmg);
      p.hp = Math.max(0, p.hp - deal);
      remDmg -= deal;
      if (p.hp <= 1e-6) { p.hp = 0; p.alive = false; }
    }
    for (const p of nearbyPatrols) {
      if (!p.alive) continue;
      enc.squadHp = Math.max(0, round3(enc.squadHp - p.dps * armorMul * step));
      d.hp = Math.max(0, round3(d.hp - p.dps * 0.25 * step));
    }

    // 4. Advance Relay Drone if not holding for a telegraphed/active hazard
    if (!blockedByHazard) {
      d.x = round3(nextX);
    }

    // 5. Collect Vault Relics along route
    for (const rel of enc.relics) {
      if (!rel.collected && Math.abs(d.x - rel.x) <= 4.5) {
        rel.collected = true;
        enc.relicsCollected++;
      }
    }

    // 6. Apply active hazard sweep damage — strictly enforcing Ruling 253 no-one-shot cap <= 35% maxHp per cycle!
    for (const h of enc.hazards) {
      if (h.phase !== 'active') continue;
      if (d.x >= h.xMin && d.x <= h.xMax) {
        const capFrac = Math.min(ESCORT_HAZARD_MAX_DMG_FRAC, safePos(h.maxDmgFrac, 0.28));
        const droneCap = d.maxHp * capFrac;
        const alreadyDrone = safePos(h.cycleDmg.drone, 0);
        const remDroneCap = Math.max(0, droneCap - alreadyDrone);
        if (remDroneCap > 1e-6) {
          const want = droneCap * (step / Math.max(0.5, h.activeDur));
          const dmg = Math.min(remDroneCap, want);
          d.hp = Math.max(0, round3(d.hp - dmg));
          h.cycleDmg.drone = round3(alreadyDrone + dmg);
        }

        const squadCap = enc.squadMaxHp * capFrac;
        const alreadySquad = safePos(h.cycleDmg.squad, 0);
        const remSquadCap = Math.max(0, squadCap - alreadySquad);
        if (remSquadCap > 1e-6) {
          const wantS = squadCap * (step / Math.max(0.5, h.activeDur)) * armorMul;
          const dmgS = Math.min(remSquadCap, wantS);
          enc.squadHp = Math.max(0, round3(enc.squadHp - dmgS));
          h.cycleDmg.squad = round3(alreadySquad + dmgS);
        }
      }
    }

    // 7. Resolve win / loss
    if (d.hp <= 0) {
      enc.status = 'lost';
      enc.reason = 'drone_destroyed';
    } else if (enc.squadHp <= 0) {
      enc.status = 'lost';
      enc.reason = 'squad_wiped';
    } else if (d.x >= enc.routeLen) {
      enc.status = 'won';
      enc.reason = 'drone_extracted';
    } else if (enc.timer <= 0) {
      enc.status = 'lost';
      enc.reason = 'escort_timeout';
    }
    return enc;
  }

  function tickDeepBandEncounter(enc, dt, opts) {
    if (!enc) return null;
    if (enc.mode === 'convoy') return tickConvoy(enc, dt, opts);
    if (enc.mode === 'last_stand') return tickLastStand(enc, dt, opts);
    if (enc.mode === 'escort') return tickEscort(enc, dt, opts);
    return enc;
  }

  function startDeepBand(s, bandNum) {
    const eg = ensureEndgame(s);
    const b = safeInt(bandNum, eg.deepBand.highestCleared + 1, 1, 1e9);
    const run = genDeepBand(s.seed || 1, b);
    eg.deepBand.active = run;
    return run;
  }

  function completeDeepBand(s, bandNumOrRun) {
    const eg = ensureEndgame(s);
    const run = (bandNumOrRun && typeof bandNumOrRun === 'object') ? bandNumOrRun : (eg.deepBand.active || genDeepBand(s.seed || 1, bandNumOrRun || 1));
    const b = safeInt(run.band, 1, 1, 1e9);
    const rew = run.rewards || genDeepBand(s.seed || 1, b).rewards;

    eg.deepBand.harmonicTuning = Math.min(MAX_SAFE_COST, eg.deepBand.harmonicTuning + safeInt(rew.harmonic, 1, 0, MAX_SAFE_COST));
    eg.deepBand.bandsClearedTotal = safeInt(eg.deepBand.bandsClearedTotal + 1, 1, 0, 1e9);
    const prevHigh = eg.deepBand.highestCleared;
    if (b > eg.deepBand.highestCleared) eg.deepBand.highestCleared = b;

    const prevSockets = eg.deepBand.unlockedSockets;
    if (eg.deepBand.highestCleared >= 25) eg.deepBand.unlockedSockets = Math.max(eg.deepBand.unlockedSockets, 2);
    else if (eg.deepBand.highestCleared >= 10) eg.deepBand.unlockedSockets = Math.max(eg.deepBand.unlockedSockets, 1);

    // Sync Patchbay socket arrays if new socket unlocked
    const caps = patchbaySocketCaps(s);
    eg.patchbay.sockets = { econ: caps.econ, combat: caps.combat };
    eg.patchbay.econBus = resizeBus(eg.patchbay.econBus, caps.econ);
    eg.patchbay.combatBus = resizeBus(eg.patchbay.combatBus, caps.combat);

    // Award resources safely if s.res exists
    if (s.res && typeof s.res === 'object') {
      for (const k of ['alloy', 'power', 'salvage', 'data']) {
        if (rew[k]) s.res[k] = Math.min(MAX_SAFE_VAL, safePos(s.res[k], 0) + safePos(rew[k], 0));
      }
    }

    eg.carrier.records.deepestBand = Math.max(eg.carrier.records.deepestBand, eg.deepBand.highestCleared);
    if (eg.deepBand.active && eg.deepBand.active.band === b) {
      eg.deepBand.active.status = 'won';
      eg.deepBand.active = null;
    }
    const lock = syncCarrierLock(s);
    return {
      ok: true,
      band: b,
      isNewRecord: b > prevHigh,
      harmonicGained: rew.harmonic,
      harmonicTuning: eg.deepBand.harmonicTuning,
      socketUnlocked: eg.deepBand.unlockedSockets > prevSockets,
      totalSockets: caps.total,
      rewards: rew,
      carrierDb: lock.db,
    };
  }

  function autoSweepBand(s, bandNum) {
    const eg = ensureEndgame(s);
    if (!hasBroadcastLaw(s, 'auto_low_bands')) {
      return { ok: false, msg: 'Requires Broadcast Law: Auto-Sweep Low Bands.' };
    }
    const maxAuto = Math.floor(eg.deepBand.highestCleared * 0.5);
    const b = safeInt(bandNum, maxAuto, 1, 1e9);
    if (b > maxAuto || maxAuto < 1) {
      return { ok: false, msg: `Auto-Sweep supports bands up to ${maxAuto} (50% of deepest cleared Band ${eg.deepBand.highestCleared}).` };
    }
    return completeDeepBand(s, genDeepBand(s.seed || 1, b));
  }

  // ---------------------------------------------------------------- 3. SECTOR HANDOVER (Macro Space Reset)
  const HANDOVER_MIN_RELAYS = 6;

  function countStabilizedRelays(s) {
    if (!s || typeof s !== 'object') return 0;
    let lib = 0;
    if (s.liberated && typeof s.liberated === 'object') {
      for (const k in s.liberated) lib += safePos(s.liberated[k], 0);
    }
    let offworld = 0;
    const W = s.galaxy && s.galaxy.worlds;
    if (W && typeof W === 'object') {
      for (const id in W) {
        const w = W[id];
        if (w && w.owned && !w.fed && id !== 'kerros') offworld++;
      }
    }
    // 28 Dec 2026: only what a Handover gives away counts for one. Federated worlds stay, and a Deep-Band is spent once: with six relays
    // of those two kinds the Handover could be pressed again and again. An older save with a Handover behind it has spent its bands.
    const eg = s.endgame, db = eg && eg.deepBand, top = db ? safeInt(db.highestCleared, 0) : 0;
    const spent = !eg ? 0 : eg.bandsHandedOver != null ? safeInt(eg.bandsHandedOver, 0) : eg.handovers > 0 ? top : 0;
    const bandCredit = Math.max(0, Math.floor(top / 5) - Math.floor(spent / 5));
    return Math.max(Math.floor(lib + offworld), safeInt(s.record, 0, 0, 1e6)) + bandCredit;
  }

  function computeRelayDividendMul(totalBeacons) {
    const n = safePos(totalBeacons, 0);
    if (n <= 0) return 1;
    return clamp(round3(1 + 0.18 * safePow(n, 0.85, MAX_SAFE_MUL)), 1, MAX_SAFE_MUL);
  }

  function computeDpRollbackMul(handovers, totalBeacons) {
    const h = safePos(handovers, 0);
    const b = safePos(totalBeacons, 0);
    if (h <= 0 && b <= 0) return 1;
    return clamp(round3(1 + 0.35 * h + 0.04 * safePow(b, 0.75, MAX_SAFE_MUL)), 1, MAX_SAFE_MUL);
  }

  function sectorHandoverPreview(s) {
    const eg = ensureEndgame(s);
    const stabilizedRelays = countStabilizedRelays(s);
    const eligible = stabilizedRelays >= HANDOVER_MIN_RELAYS;
    const nextHandover = eg.handovers + 1;
    const beaconsGained = eligible ? Math.max(1, stabilizedRelays) : 0;
    const totalBeaconsAfter = eg.relayBeacons + beaconsGained;
    const dividendMulBefore = eg.relayDividendMul;
    const dividendMulAfter = eligible ? computeRelayDividendMul(totalBeaconsAfter) : dividendMulBefore;
    const dpMulBefore = eg.dpRollbackMul;
    const dpMulAfter = eligible ? computeDpRollbackMul(nextHandover, totalBeaconsAfter) : dpMulBefore;

    const capsBefore = patchbaySocketCaps(s);
    const hoExtraAfter = Math.min(2, Math.max(eg.handoverSockets, nextHandover));
    const extraAfter = Math.min(MAX_COMBAT_SOCKETS - BASE_COMBAT_SOCKETS, eg.deepBand.unlockedSockets + hoExtraAfter);
    const socketsAfter = BASE_ECON_SOCKETS + BASE_COMBAT_SOCKETS + extraAfter;

    const dbBefore = carrierAmplitudeDb(s, { skipWrite: true });
    // Estimate post-handover dB without mutating s
    const rec = collectCarrierRecords(s);
    const dbAfter = eligible ? computeCarrierDbFromRecords(Object.assign({}, rec, { handovers: nextHandover })) : dbBefore;

    return {
      eligible,
      reason: eligible ? null : `Stabilize at least ${HANDOVER_MIN_RELAYS} Cluster relays first (currently ${stabilizedRelays}).`,
      stabilizedRelays,
      minRelays: HANDOVER_MIN_RELAYS,
      handoversBefore: eg.handovers,
      nextHandover,
      beaconsGained,
      totalBeaconsAfter,
      dividendMulBefore,
      dividendMulAfter,
      dpMulBefore,
      dpMulAfter,
      socketsBefore: capsBefore.total,
      socketsAfter: eligible ? socketsAfter : capsBefore.total,
      carrierDbBefore: dbBefore,
      carrierDbAfter: dbAfter,
    };
  }

  function performSectorHandover(s) {
    const eg = ensureEndgame(s);
    const pre = sectorHandoverPreview(s);
    if (!pre.eligible) return { ok: false, reason: pre.reason, preview: pre };

    eg.handovers = pre.nextHandover;
    eg.bandsHandedOver = safeInt(eg.deepBand.highestCleared, 0);
    eg.relayBeacons = pre.totalBeaconsAfter;
    eg.relayDividendMul = pre.dividendMulAfter;
    eg.dpRollbackMul = pre.dpMulAfter;
    eg.handoverSockets = Math.min(2, Math.max(eg.handoverSockets, eg.handovers));

    // Expand Patchbay combat bus cleanly without dropping installed chips
    const caps = patchbaySocketCaps(s);
    eg.patchbay.sockets = { econ: caps.econ, combat: caps.combat };
    eg.patchbay.econBus = resizeBus(eg.patchbay.econBus, caps.econ);
    eg.patchbay.combatBus = resizeBus(eg.patchbay.combatBus, caps.combat);

    // Latch high-water records BEFORE resetting run-level Cluster holdings
    collectCarrierRecords(s, true);

    // Reset Cluster relays transferred to automated SIGNAL beacons (preserving permanent layers)
    s.bestRecord = Math.max(safeInt(s.bestRecord, 0), safeInt(s.record, 0), pre.stabilizedRelays);
    s.record = 0;
    if (s.liberated && typeof s.liberated === 'object') s.liberated = {};
    if (s.galaxy && s.galaxy.worlds && typeof s.galaxy.worlds === 'object') {
      for (const id in s.galaxy.worlds) {
        const w = s.galaxy.worlds[id];
        if (w && id !== 'kerros' && !w.fed) w.owned = false;
      }
    }

    eg.carrier.records.handovers = Math.max(eg.carrier.records.handovers, eg.handovers);
    const lock = syncCarrierLock(s);
    return {
      ok: true,
      handovers: eg.handovers,
      beaconsGained: pre.beaconsGained,
      relayBeacons: eg.relayBeacons,
      relayDividendMul: eg.relayDividendMul,
      dpRollbackMul: eg.dpRollbackMul,
      sockets: caps.total,
      carrierDb: lock.db,
      newlyUnlockedLaws: lock.newlyUnlocked,
    };
  }

  // ---------------------------------------------------------------- 4. CARRIER LOCK (Forever-Layer & Broadcast Laws)
  const BROADCAST_LAWS = {
    dual_firmware: {
      id: 'dual_firmware',
      name: 'Dual-Core Firmware',
      minDb: 20,
      desc: 'A second firmware runs beside your Rollback firmware, at 60% of its strength.',
    },
    auto_low_bands: {
      id: 'auto_low_bands',
      name: 'Auto-Sweep Low Bands',
      minDb: 35,
      desc: 'Automatically resolve Deep-Band Sweeps up to 50% of your deepest cleared Band.',
    },
    extra_jumper: {
      id: 'extra_jumper',
      name: 'Auxiliary Cross-Bus Jumper',
      minDb: 55,
      desc: 'Your last Economy chip counts 25% more. Splitters copy 10% more (max 95%).',
    },
    uncapped_overdrive: {
      id: 'uncapped_overdrive',
      name: 'Uncapped Overdrive',
      minDb: 80,
      desc: 'Carrier Amplitude raises output faster. The Overdrive Coil gains 1% per dB above 80.',
    },
  };
  const BROADCAST_LAW_IDS = Object.keys(BROADCAST_LAWS);
  const ALIEN_CAPITAL_IDS = ['verdant9', 'aurelia', 'null_term'];

  function readFirmwareMastery(s) {
    if (!s || typeof s !== 'object') return 0;
    let total = 0;
    if (typeof s.firmwareMastery === 'number') total += safePos(s.firmwareMastery, 0);
    else if (s.firmwareMastery && typeof s.firmwareMastery === 'object') {
      for (const k in s.firmwareMastery) total += safePos(s.firmwareMastery[k], 0);
    }
    total += safeInt(s.rollbacks, 0, 0, 1e7);
    if (s.trialsDone && typeof s.trialsDone === 'object') {
      for (const k in s.trialsDone) if (s.trialsDone[k]) total += 1;
    }
    return Math.floor(total);
  }

  function readTotalSubLvl(s) {
    if (!s || !s.subs || !s.subs.owned || typeof s.subs.owned !== 'object') return 0;
    let sum = 0;
    for (const id in s.subs.owned) {
      const sub = s.subs.owned[id];
      if (sub && typeof sub === 'object') sum += safeInt(sub.lvl, 0, 0, 1e7);
    }
    return sum;
  }

  function readAlienCapitals(s) {
    if (!s || typeof s !== 'object') return 0;
    let count = safeInt(s.stats && s.stats.alienCapitals, 0, 0, 1e6);
    const W = s.galaxy && s.galaxy.worlds;
    let gw = 0;
    if (W && typeof W === 'object') {
      for (const cid of ALIEN_CAPITAL_IDS) {
        if (W[cid] && (W[cid].owned || W[cid].taken)) gw++;
      }
    }
    const E = s.galaxy && s.galaxy.empires;
    let broken = 0;
    if (E && typeof E === 'object') {
      for (const fid of ['mycelia', 'archon', 'null']) {
        if (E[fid] && (E[fid].broken || (E[fid].treaty || 0) >= 3)) broken++;
      }
    }
    return Math.max(count, gw, broken);
  }

  function readChipsTuned(s) {
    const eg = s && s.endgame;
    if (!eg || !eg.patchbay || !eg.patchbay.chips) return 0;
    let sum = 0;
    for (const cid in eg.patchbay.chips) {
      const c = eg.patchbay.chips[cid];
      if (c) sum += Math.max(safeInt(c.tuned, 0, 0, 1e7), Math.max(0, safeInt(c.lvl, 1, 1, 1e7) - 1));
    }
    return sum;
  }

  function collectCarrierRecords(s, latch) {
    const eg = ensureEndgame(s);
    const rec = eg.carrier.records;
    const cur = {
      deepestBand: Math.max(rec.deepestBand, eg.deepBand.highestCleared),
      totalFirmwareMastery: Math.max(rec.totalFirmwareMastery, readFirmwareMastery(s)),
      totalSubLvl: Math.max(rec.totalSubLvl, readTotalSubLvl(s)),
      alienCapitals: Math.max(rec.alienCapitals, readAlienCapitals(s)),
      chipsTuned: Math.max(rec.chipsTuned, readChipsTuned(s)),
      handovers: Math.max(rec.handovers, eg.handovers),
    };
    if (latch) Object.assign(rec, cur);
    return cur;
  }

  // Smooth, strictly monotonic, forever-finite dB curve across all 6 lifetime records (Ruling 255)
  function computeCarrierDbFromRecords(rec) {
    const term = (val, logW, rootW) => {
      const v = safePos(val, 0);
      if (v <= 0) return 0;
      const capped = Math.min(v, 1e12);
      return logW * Math.log1p(v) + rootW * Math.pow(capped, 0.45);
    };
    const db =
      term(rec.deepestBand, 3.8, 1.35) +
      term(rec.totalFirmwareMastery, 2.6, 0.90) +
      term(rec.totalSubLvl, 2.2, 0.65) +
      term(rec.alienCapitals, 5.5, 2.40) +
      term(rec.chipsTuned, 2.0, 0.55) +
      term(rec.handovers, 6.5, 3.00);
    return Number.isFinite(db) ? clamp(round3(db), 0, 1e6) : 0;
  }

  function carrierAmplitudeDb(s, opts) {
    if (!s || typeof s !== 'object') return 0;
    const skipWrite = !!(opts && opts.skipWrite);
    const rec = collectCarrierRecords(s, !skipWrite);
    const db = Math.max(s.endgame.carrier.bestDb || 0, computeCarrierDbFromRecords(rec));
    if (!skipWrite) {
      s.endgame.carrier.bestDb = db;
      for (const id of BROADCAST_LAW_IDS) {
        if (db >= BROADCAST_LAWS[id].minDb) s.endgame.carrier.unlockedLaws[id] = true;
      }
    }
    return db;
  }

  function syncCarrierLock(s) {
    const eg = ensureEndgame(s);
    const before = Object.assign({}, eg.carrier.unlockedLaws);
    const db = carrierAmplitudeDb(s, { skipWrite: false });
    const newlyUnlocked = [];
    for (const id of BROADCAST_LAW_IDS) {
      if (eg.carrier.unlockedLaws[id] && !before[id]) newlyUnlocked.push(id);
    }
    return { db, unlockedLaws: Object.assign({}, eg.carrier.unlockedLaws), newlyUnlocked, records: Object.assign({}, eg.carrier.records) };
  }

  function hasBroadcastLaw(s, lawId) {
    if (!s || !BROADCAST_LAWS[lawId]) return false;
    const eg = ensureEndgame(s);
    if (eg.carrier.unlockedLaws[lawId]) return true;
    const db = carrierAmplitudeDb(s, { skipWrite: true });
    return db >= BROADCAST_LAWS[lawId].minDb;
  }

  function firmwareTable() {
    if (typeof globalThis !== 'undefined' && globalThis.SNS_INTERCONNECT) return globalThis.SNS_INTERCONNECT;
    try { return typeof module === 'object' && module.exports && typeof require === 'function' ? require('./interconnect.js') : null; } catch (e) { return null; }
  }
  function setSecondaryFirmware(s, fwId) {
    const eg = ensureEndgame(s);
    if (!hasBroadcastLaw(s, 'dual_firmware')) {
      return { ok: false, msg: 'Requires Broadcast Law: Dual-Core Firmware (20 dB Carrier Amplitude).' };
    }
    if (fwId == null) {
      eg.carrier.secondaryFirmware = null;
      return { ok: true, secondaryFirmware: null };
    }
    const IC = firmwareTable();   // the one list of firmwares (interconnect.js)
    if (!IC || !IC.FIRMWARE_IDS.includes(fwId)) return { ok: false, msg: `Unknown firmware "${fwId}".` };
    if (IC.FIRMWARE[fwId].redline) return { ok: false, msg: `${IC.FIRMWARE[fwId].name} is a Redline. A Redline runs only as your first firmware.` };
    if (!IC.firmwareOpen(s, fwId)) return { ok: false, msg: `${IC.FIRMWARE[fwId].name} is not open yet: ${IC.FIRMWARE[fwId].gate.text} first.` };
    if (fwId === (s.build || 'baseline')) return { ok: false, msg: 'Secondary firmware must differ from primary firmware.' };
    eg.carrier.secondaryFirmware = fwId;
    return { ok: true, secondaryFirmware: fwId };
  }

  // Unified endgame modifiers (Patchbay + Harmonic Tuning + Sector Handover Dividends + Carrier Lock dB)
  // Ready for 1-line merge into alpha/sim.js computeMods(s)
  function computeEndgameMods(s) {
    const pb = computePatchbayMods(s);
    const mul = pb.mul;
    const add = pb.add;
    const pushMul = (k, label, f) => {
      if (!Number.isFinite(f) || f === 1 || f <= 0) return;
      (mul[k] = mul[k] || []).push([label, clamp(f, 0.01, MAX_SAFE_MUL)]);
    };

    const eg = ensureEndgame(s);
    const db = carrierAmplitudeDb(s, { skipWrite: true });

    // Permanent Harmonic Tuning from Deep-Band Sweeps
    if (eg.deepBand.harmonicTuning > 0) {
      const hMul = clamp(1 + 0.02 * eg.deepBand.harmonicTuning, 1, MAX_SAFE_MUL);
      const lbl = `Harmonic Tuning (${eg.deepBand.harmonicTuning})`;
      pushMul('dmg', lbl, hMul);
      pushMul('hp', lbl, hMul);
      pushMul('signal', lbl, clamp(1 + 0.01 * eg.deepBand.harmonicTuning, 1, MAX_SAFE_MUL));
    }

    // Permanent Sector Handover Relay Dividends & Rollback DP Multiplier
    if (eg.relayDividendMul > 1) {
      const lbl = `Relay Dividends (${eg.relayBeacons} beacons)`;
      for (const k of ['alloy', 'power', 'data', 'salvage']) pushMul(k, lbl, eg.relayDividendMul);
    }
    if (eg.dpRollbackMul > 1) {
      pushMul('dpMul', `Sector Handover x${eg.handovers}`, eg.dpRollbackMul);
    }

    // Permanent Carrier Amplitude (dB) global signal multiplier
    if (db > 0) {
      const uncapped = hasBroadcastLaw(s, 'uncapped_overdrive');
      const dbMul = clamp(1 + 0.015 * db + (uncapped ? 0.0005 * db * db : 0.00015 * Math.min(db, 120) * Math.min(db, 120)), 1, MAX_SAFE_MUL);
      const lbl = `Carrier Lock (${db.toFixed(1)} dB)`;
      for (const k of ['alloy', 'power', 'data', 'dmg', 'hp']) pushMul(k, lbl, dbMul);
    }

    return { mul, add, links: pb.links, busSummary: pb.busSummary, carrierDb: db };
  }

  // ---------------------------------------------------------------- 5. RELAY FREQUENCY CODES ($0 Async Base Blueprint Share)
  const BLUEPRINT_PREFIX = 'SNS-BASE-1:';
  const BLUEPRINT_MAX_CHARS = 65536;
  const BLUEPRINT_MAX_RADIUS = 40;
  const TURRET_ROLES = ['standard', 'kinetic', 'emp', 'rail', 'flak', 'interceptor'];
  const KNOWN_BUILDINGS = ['hq', 'refinery', 'barracks', 'hangar', 'lab', 'dome'];

  // Standard IEEE CRC32 table (zero dependencies)
  const CRC32_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32Hex(str) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      // Handle full BMP/UTF-16 deterministically across browser & Node
      crc = CRC32_TABLE[(crc ^ (code & 0xFF)) & 0xFF] ^ (crc >>> 8);
      if (code > 0xFF) crc = CRC32_TABLE[(crc ^ ((code >>> 8) & 0xFF)) & 0xFF] ^ (crc >>> 8);
    }
    return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  }

  function toB64Url(str) {
    let b64;
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
      b64 = Buffer.from(str, 'utf8').toString('base64');
    } else if (typeof TextEncoder !== 'undefined' && typeof btoa !== 'undefined') {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      b64 = btoa(bin);
    } else {
      b64 = Buffer.from(str, 'utf8').toString('base64');
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function fromB64Url(b64url) {
    const padLen = (4 - (b64url.length % 4)) % 4;
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    if (typeof atob !== 'undefined' && typeof TextDecoder !== 'undefined') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    return Buffer.from(b64, 'base64').toString('utf8');
  }

  function normalizeBlueprintInput(layout, meta) {
    const buildings = [];
    const turrets = [];
    const barricades = [];

    if (!layout || typeof layout !== 'object') {
      throw new TypeError('encodeBaseBlueprint requires a layout object.');
    }

    const pushBldg = (id, b) => {
      if (!b || typeof b !== 'object') return;
      const x = round3(safeNum(b.x, 0)), z = round3(safeNum(b.z, 0));
      if (Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) throw new RangeError(`Building "${id}" out of plateau bounds.`);
      buildings.push({
        id: String(id).slice(0, 24),
        x,
        z,
        lvl: safeInt(b.lvl, 1, 1, 999),
        status: b.status === 'building' ? 'building' : 'built',
      });
    };
    const pushTurret = (id, t) => {
      if (!t || typeof t !== 'object') return;
      const x = round3(safeNum(t.x, 0)), z = round3(safeNum(t.z, 0));
      if (Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) throw new RangeError(`Turret "${id}" out of plateau bounds.`);
      const role = TURRET_ROLES.includes(t.role) ? t.role : 'standard';
      turrets.push({
        id: String(id).slice(0, 24),
        x,
        z,
        role,
        lvl: safeInt(t.lvl, 1, 1, 999),
      });
    };
    const pushBarricade = (id, bar) => {
      if (!bar || typeof bar !== 'object') return;
      const x = round3(safeNum(bar.x, 0)), z = round3(safeNum(bar.z, 0));
      if (Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) throw new RangeError(`Wall "${id}" out of plateau bounds.`);
      barricades.push({
        id: String(id).slice(0, 24),
        x,
        z,
        rot: round3(safeNum(bar.rot != null ? bar.rot : bar.angle, 0)),
        len: round3(clamp(safeNum(bar.len, 3.0), 1.0, 12.0)),
        tier: safeInt(bar.tier != null ? bar.tier : bar.lvl, 1, 1, 99),
      });
    };

    if (Array.isArray(layout.buildings) || Array.isArray(layout.turrets) || Array.isArray(layout.barricades)) {
      if (Array.isArray(layout.buildings)) layout.buildings.forEach((b, i) => pushBldg(b && b.id ? b.id : 'b_' + i, b));
      if (Array.isArray(layout.turrets)) layout.turrets.forEach((t, i) => pushTurret(t && t.id ? t.id : 'turret_' + (i + 1), t));
      if (Array.isArray(layout.barricades)) layout.barricades.forEach((bar, i) => pushBarricade(bar && bar.id ? bar.id : 'barricade_' + (i + 1), bar));
    } else {
      // alpha/sim.js s.baseLayout dictionary shape (+ optional s.barricades)
      for (const id of Object.keys(layout).sort()) {
        const entry = layout[id];
        if (!entry || typeof entry !== 'object') continue;
        if (entry.kind === 'turret' || /^turret_/.test(id)) pushTurret(id, entry);
        else if (entry.kind === 'barricade' || /^barricade_/.test(id)) pushBarricade(id, entry);
        else pushBldg(id, entry);
      }
    }

    // Ensure deterministic order
    buildings.sort((a, b) => a.id.localeCompare(b.id));
    turrets.sort((a, b) => a.id.localeCompare(b.id));
    barricades.sort((a, b) => a.id.localeCompare(b.id));

    const cleanMeta = {};
    if (meta && typeof meta === 'object') {
      if (meta.name != null) cleanMeta.name = String(meta.name).trim().slice(0, 40);
      if (meta.author != null) cleanMeta.author = String(meta.author).trim().slice(0, 32);
      if (meta.tag != null) cleanMeta.tag = String(meta.tag).trim().slice(0, 20);
      if (meta.band != null) cleanMeta.band = safeInt(meta.band, 0, 0, 1e9);
      if (meta.carrierDb != null) cleanMeta.carrierDb = round3(safePos(meta.carrierDb, 0));
      if (meta.wave != null) cleanMeta.wave = safeInt(meta.wave, 1, 1, 1e6);
      if (meta.seed != null) cleanMeta.seed = (safeNum(meta.seed, 0) >>> 0);
    }

    return { buildings, turrets, barricades, meta: cleanMeta };
  }

  function encodeBaseBlueprint(layout, meta) {
    const norm = normalizeBlueprintInput(layout, meta);
    // Compact lossless array tuples for short single-line Relay Frequency Codes
    const compact = {
      v: 1,
      b: norm.buildings.map(o => [o.id, o.x, o.z, o.lvl, o.status === 'building' ? 0 : 1]),
      t: norm.turrets.map(o => [o.id, o.x, o.z, TURRET_ROLES.indexOf(o.role), o.lvl]),
      w: norm.barricades.map(o => [o.id, o.x, o.z, o.rot, o.len, o.tier]),
      m: norm.meta,
    };
    const b64 = toB64Url(JSON.stringify(compact));
    const chk = crc32Hex('SNS-BASE-1|' + b64);
    return `${BLUEPRINT_PREFIX}${chk}.${b64}`;
  }

  function decodeBaseBlueprint(code) {
    if (typeof code !== 'string') return { ok: false, why: 'type', msg: 'Relay Frequency Code must be a string.' };
    const trimmed = code.trim();
    if (!trimmed) return { ok: false, why: 'empty', msg: 'Paste a Relay Frequency Code first.' };
    if (trimmed.length > BLUEPRINT_MAX_CHARS) return { ok: false, why: 'size', msg: 'Relay Frequency Code exceeds max size.' };
    if (/\s/.test(trimmed)) return { ok: false, why: 'whitespace', msg: 'Relay Frequency Code must be a single continuous line.' };

    const pre = /^SNS-BASE-(\d+):/.exec(trimmed);
    if (!pre) return { ok: false, why: 'prefix', msg: 'Invalid code prefix (expected SNS-BASE-1:).' };
    if (pre[1] !== '1') return { ok: false, why: 'version', msg: `Unsupported blueprint version SNS-BASE-${pre[1]}.` };

    const body = trimmed.slice(pre[0].length);
    const dot = body.indexOf('.');
    if (dot !== 8 || body.indexOf('.', dot + 1) !== -1) {
      return { ok: false, why: 'format', msg: 'Malformed Relay Frequency Code structure.' };
    }
    const chk = body.slice(0, 8).toLowerCase();
    const b64 = body.slice(9);
    if (!/^[0-9a-f]{8}$/.test(chk) || !b64 || !/^[A-Za-z0-9_-]+$/.test(b64) || (b64.length % 4 === 1)) {
      return { ok: false, why: 'chars', msg: 'Relay Frequency Code contains invalid characters.' };
    }

    const expectedChk = crc32Hex('SNS-BASE-1|' + b64);
    if (chk !== expectedChk) {
      return { ok: false, why: 'checksum', msg: 'Blueprint checksum mismatch (code altered or corrupted).' };
    }

    let raw;
    try {
      raw = JSON.parse(fromB64Url(b64));
    } catch (_) {
      return { ok: false, why: 'decode', msg: 'Corrupted blueprint payload.' };
    }

    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.b) || !Array.isArray(raw.t) || !Array.isArray(raw.w)) {
      return { ok: false, why: 'schema', msg: 'Invalid blueprint schema.' };
    }
    if (raw.b.length > 64 || raw.t.length > 32 || raw.w.length > 64) {
      return { ok: false, why: 'limits', msg: 'Blueprint exceeds entity limits.' };
    }

    const buildings = [];
    const turrets = [];
    const barricades = [];
    const baseLayout = {};

    for (const row of raw.b) {
      if (!Array.isArray(row) || row.length < 5) return { ok: false, why: 'schema', msg: 'Invalid building tuple.' };
      const [id, x, z, lvl, st] = row;
      if (typeof id !== 'string' || !id || !Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) {
        return { ok: false, why: 'bounds', msg: 'Invalid building coordinates.' };
      }
      const item = { id, x: round3(x), z: round3(z), lvl: safeInt(lvl, 1, 1, 999), status: st === 0 ? 'building' : 'built' };
      buildings.push(item);
      baseLayout[id] = { x: item.x, z: item.z, lvl: item.lvl, status: item.status, progress: item.status === 'built' ? 1 : 0 };
    }

    for (const row of raw.t) {
      if (!Array.isArray(row) || row.length < 5) return { ok: false, why: 'schema', msg: 'Invalid turret tuple.' };
      const [id, x, z, roleIdx, lvl] = row;
      if (typeof id !== 'string' || !id || !Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) {
        return { ok: false, why: 'bounds', msg: 'Invalid turret coordinates.' };
      }
      const role = TURRET_ROLES[roleIdx];
      if (!role) return { ok: false, why: 'role', msg: 'Invalid turret role.' };
      const item = { id, x: round3(x), z: round3(z), role, lvl: safeInt(lvl, 1, 1, 999) };
      turrets.push(item);
      baseLayout[id] = { kind: 'turret', x: item.x, z: item.z, role: item.role, lvl: item.lvl, status: 'built', progress: 1 };
    }

    for (const row of raw.w) {
      if (!Array.isArray(row) || row.length < 6) return { ok: false, why: 'schema', msg: 'This code has a wall that cannot be read.' };
      const [id, x, z, rot, len, tier] = row;
      if (typeof id !== 'string' || !id || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(rot) || !Number.isFinite(len) || Math.hypot(x, z) > BLUEPRINT_MAX_RADIUS) {
        return { ok: false, why: 'bounds', msg: 'This code has a wall outside the base.' };
      }
      const item = { id, x: round3(x), z: round3(z), rot: round3(rot), len: round3(clamp(len, 1.0, 12.0)), tier: safeInt(tier, 1, 1, 99) };
      barricades.push(item);
      baseLayout[id] = { kind: 'barricade', x: item.x, z: item.z, rot: item.rot, len: item.len, tier: item.tier, status: 'built', progress: 1 };
    }

    const meta = (raw.m && typeof raw.m === 'object' && !Array.isArray(raw.m)) ? Object.assign({}, raw.m) : {};
    return {
      ok: true,
      version: 1,
      checksum: chk,
      layout: { buildings, turrets, barricades },
      baseLayout,
      meta,
      stats: { buildings: buildings.length, turrets: turrets.length, barricades: barricades.length },
    };
  }

  // ---------------------------------------------------------------- public API
  return {
    // Safety constants & helpers
    MAX_SAFE_COST,
    MAX_SAFE_MUL,
    MAX_SAFE_VAL,
    BASE_ECON_SOCKETS,
    BASE_COMBAT_SOCKETS,
    MAX_COMBAT_SOCKETS,
    MAX_TOTAL_SOCKETS,
    safeNum,
    safePos,
    safeInt,
    clamp,
    rngFrom,
    mix,

    // State & Patchbay
    PATCHBAY_CHIPS,
    PATCHBAY_CHIP_IDS,
    STARTER_CHIPS,
    PATCHBAY_PRESET_IDS,
    DEFAULT_PRESETS,
    AMPLIFIER_BASE,
    AMPLIFIER_PER_LVL,
    SPLITTER_BASE_RATIO,
    OFF_BUS_EFF,
    ensureEndgame,
    patchbaySocketCaps,
    grantChip,
    installChip,
    removeChip,
    chipTuneCost,
    tuneChip,
    savePatchPreset,
    loadPatchPreset,
    computePatchbayMods,
    computeEndgameMods,

    // Deep-Band Sweeps
    INTERFERENCE_CONDITIONS,
    INTERFERENCE_IDS,
    DEEP_BAND_MODES,
    ESCORT_HAZARD_MAX_DMG_FRAC,
    ESCORT_MIN_TELEGRAPH_S,
    deepBandScale,
    genDeepBand,
    startDeepBand,
    tickConvoy,
    tickLastStand,
    tickEscort,
    tickDeepBandEncounter,
    completeDeepBand,
    autoSweepBand,

    // Sector Handover & Carrier Lock
    HANDOVER_MIN_RELAYS,
    BROADCAST_LAWS,
    BROADCAST_LAW_IDS,
    countStabilizedRelays,
    sectorHandoverPreview,
    performSectorHandover,
    carrierAmplitudeDb,
    syncCarrierLock,
    hasBroadcastLaw,
    setSecondaryFirmware,

    // Relay Frequency Codes
    BLUEPRINT_PREFIX,
    TURRET_ROLES,
    KNOWN_BUILDINGS,
    encodeBaseBlueprint,
    decodeBaseBlueprint,
  };
});
