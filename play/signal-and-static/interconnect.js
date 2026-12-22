// Signal and Static: Ruling 259 Closed-Loop Interconnected Systems Web & Ruling 255 Frontier Balance Calibrator.
// Standalone, zero-dependency UMD/IIFE module exporting window.SNS_INTERCONNECT and module.exports.
// Strictly backward-compatible with older saves: never assumes new fields exist before normalizing.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SNS_INTERCONNECT = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  // ---------------------------------------------------------------- helpers
  function clamp(v, lo, hi) {
    if (!Number.isFinite(v)) return lo;
    return v < lo ? lo : v > hi ? hi : v;
  }
  function safeNum(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : (fallback || 0);
  }
  function safePos(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  // Softly tapers huge multipliers/exponents so Lv.300+ / Depth 50+ math stays strictly finite and crisp.
  function softPow(base, exp, knee, tailBase) {
    var e = safePos(exp);
    var k = knee || 60;
    if (e <= k) return Math.pow(base, e);
    var head = Math.pow(base, k);
    var extra = Math.min(e - k, 240);
    var tail = Math.pow(tailBase || (1 + (base - 1) * 0.35), extra);
    var val = head * tail;
    return Number.isFinite(val) ? val : 1e300;
  }
  function softLogScale(x, rate, knee) {
    var v = safePos(x);
    var k = knee || 100;
    if (v <= k) return v * rate;
    return (k + Math.log1p(v - k) * (k * 0.35)) * rate;
  }

  // ---------------------------------------------------------------- constants
  var FIRMWARE_IDS = ['baseline', 'siege', 'logistics', 'swarm', 'choir', 'sigint'];

  var FIRMWARE_MASTERY = {
    baseline: {
      id: 'baseline', name: 'Baseline', icon: 'firmware',
      per: { globalXp: 0.03, alloy: 0.02, power: 0.02 },
      summary: '+3% cross-system XP, +2% Alloy & Power per Mastery Lv',
    },
    siege: {
      id: 'siege', name: 'Siege', icon: 'strike',
      per: { dmg: 0.04, chamberSpeed: 0.03 },
      summary: '+4% Squad Damage, +3% Calibration Chamber fill speed per Mastery Lv',
    },
    logistics: {
      id: 'logistics', name: 'Logistics', icon: 'alloy',
      per: { alloy: 0.04, power: 0.04, workshopAccel: 0.03 },
      summary: '+4% Alloy & Power, +3% Workshop tier acceleration per Mastery Lv',
    },
    swarm: {
      id: 'swarm', name: 'Swarm', icon: 'foundry',
      per: { stripSpeed: 0.04, expedSpeed: 0.03, build: 0.03 },
      summary: '+4% Dropship Strip speed, +3% Expedition & Training speed per Mastery Lv',
    },
    choir: {
      id: 'choir', name: 'Choir', icon: 'mast',
      per: { signal: 0.04, chargeSpeed: 0.04 },
      summary: '+4% Lantern Signal regen, +4% Intercept Signal Charge speed per Mastery Lv',
    },
    sigint: {
      id: 'sigint', name: 'SIGINT', icon: 'data',
      per: { data: 0.05, researchSpeed: 0.04, armoryLuck: 0.04 },
      summary: '+5% Data, +4% Research speed & Armory rarity luck per Mastery Lv',
    },
  };

  var SUB_IDS = ['quartermaster', 'forgemaster', 'vanguard', 'lookout', 'archivist', 'cantor'];
  var SLOT_IDS = ['extraction', 'foundry', 'strike', 'recon', 'research', 'lantern'];

  // Three One-Tap Crew Loadout Presets
  var CREW_LOADOUT_PRESETS = {
    combat: {
      id: 'combat',
      name: 'Combat Push',
      icon: 'strike',
      desc: 'Maximizes Strike damage, Lantern Signal regen, and Dropship training throughput for pushing frontier walls.',
      chamberFocus: 'assault',
      defaultAssign: {
        vanguard: 'strike',
        cantor: 'lantern',
        forgemaster: 'foundry',
        lookout: 'recon',
        quartermaster: 'extraction',
        archivist: 'research',
      },
      slotOrder: ['strike', 'lantern', 'foundry', 'recon', 'extraction', 'research'],
      synergy: { dmg: 0.08, signal: 0.08, build: 0.05 },
    },
    economy: {
      id: 'economy',
      name: 'Economy Harvest',
      icon: 'alloy',
      desc: 'Routes crew focus into Extraction, Foundry, and Salvage yield to fund rapid Workshop and Pipeline surges.',
      chamberFocus: 'yield',
      defaultAssign: {
        quartermaster: 'extraction',
        forgemaster: 'foundry',
        archivist: 'research',
        lookout: 'recon',
        cantor: 'lantern',
        vanguard: 'strike',
      },
      slotOrder: ['extraction', 'foundry', 'research', 'recon', 'lantern', 'strike'],
      synergy: { alloy: 0.1, power: 0.1, salvage: 0.08 },
    },
    growth: {
      id: 'growth',
      name: 'Growth / Rollback',
      icon: 'dp',
      desc: 'Accelerates Data decryption, Recon & Expedition XP, and Doctrine Point accumulation ahead of Sector Handover.',
      chamberFocus: 'cipher',
      defaultAssign: {
        archivist: 'research',
        lookout: 'recon',
        cantor: 'lantern',
        quartermaster: 'extraction',
        forgemaster: 'foundry',
        vanguard: 'strike',
      },
      slotOrder: ['research', 'recon', 'lantern', 'extraction', 'foundry', 'strike'],
      synergy: { data: 0.1, subXp: 0.12, dpGain: 0.08 },
    },
  };
  var CREW_LOADOUT_ORDER = ['combat', 'economy', 'growth'];

  // Armory Grades & Deterministic Pity Thresholds
  var ARMORY_GRADES = [
    { grade: 0, id: 'scrap',     name: 'Scrap',        mul: 1.0,  affixes: 0, w: 60 },
    { grade: 1, id: 'issued',    name: 'Issued',       mul: 1.35, affixes: 1, w: 26 },
    { grade: 2, id: 'certified', name: 'Certified',    mul: 1.8,  affixes: 1, w: 10 },
    { grade: 3, id: 'audited',   name: 'Audited',      mul: 2.4,  affixes: 2, w: 3.2 },
    { grade: 4, id: 'sealed',    name: 'Sealed',       mul: 3.2,  affixes: 2, w: 0.35 },
    { grade: 5, id: 'prime',     name: 'Ledger Prime', mul: 4.4,  affixes: 3, w: 0.06 },
  ];
  var PITY_THRESHOLDS = {
    certified: { grade: 2, rolls: 10 },
    audited:   { grade: 3, rolls: 25 },
    sealed:    { grade: 4, rolls: 60 },
    prime:     { grade: 5, rolls: 150 },
  };
  var PITY_ORDER_DESC = ['prime', 'sealed', 'audited', 'certified'];

  var GEAR_SLOTS = {
    barrel: { name: 'Barrel', prim: 'dmg',    names: ['Compliance Barrel', 'Audit Choke', 'Quota Bore', 'Tariff Muzzle'] },
    plate:  { name: 'Plate',  prim: 'hp',     names: ['Census Plate', 'Roster Weave', 'Ledger Shell', 'Garrison Lining'] },
    optic:  { name: 'Optic',  prim: 'data',   names: ['Directive Lens', 'Ledger Eye', 'Manifest Scope', 'Audit Prism'] },
    servo:  { name: 'Servo',  prim: 'build',  names: ['Print Servo', 'Reprint Actuator', 'Workforce Gimbal', 'Quota Spindle'] },
    core:   { name: 'Core',   prim: 'signal', names: ['Mast Core', 'Pacifier Cell', 'Static Heart', 'Silence Coil'] },
  };
  var GEAR_SLOT_KEYS = Object.keys(GEAR_SLOTS);
  var GEAR_AFFIX_KEYS = ['alloy', 'power', 'data', 'salvage', 'dmg', 'hp', 'build', 'signal', 'loot', 'residue'];

  // Intercept Timed Signal Charges
  var INTERCEPT_CHARGE_INTERVAL = 90; // base seconds per Signal Charge
  var INTERCEPT_CHARGE_TARGETS = {
    lantern:  { id: 'lantern',  name: 'Lantern Overdrive',  icon: 'mast',   tempBonus: 0.40, tempDuration: 60, permPer: 0.025, stat: 'lanternSignal' },
    alien:    { id: 'alien',    name: 'Xeno Counter-Pulse', icon: 'strike', tempBonus: 0.35, tempDuration: 60, permPer: 0.025, stat: 'alienCounterDmg' },
    pipeline: { id: 'pipeline', name: 'Pipeline Surge',     icon: 'pipe',   tempBonus: 0.45, tempDuration: 60, permPer: 0.025, stat: 'pipelineOutput' },
  };

  // Service Record Cross-Milestones (require >= 2 distinct systems)
  var CROSS_MILESTONES = [
    {
      id: 'bio_signal_convergence',
      name: 'Bio-Signal Convergence',
      icon: 'leaf',
      systems: ['dome', 'intercepts'],
      desc: 'Reach 10 total Bio-Dome strain ranks and decode 3 Intercepts.',
      check: function (s) {
        return getDomeTotalRanks(s) >= 10 && getDecodedInterceptTotal(s) >= 3;
      },
      reward: { allOutput: 0.08, chargeSpeed: 0.12 },
    },
    {
      id: 'expedition_vanguard',
      name: 'Expedition Vanguard',
      icon: 'route',
      systems: ['exped', 'armory', 'fleet'],
      desc: 'Complete 10 Expeditions, reach Armory Mastery Lv.3, and operate 3+ Dropships.',
      check: function (s) {
        var expRuns = safePos(s && s.life && s.life.expeditions);
        var armLv = safePos(s && s.armoryMastery && s.armoryMastery.lvl);
        var ships = Array.isArray(s && s.dropships) ? s.dropships.length : 1;
        return expRuns >= 10 && armLv >= 3 && ships >= 3;
      },
      reward: { combat: 0.10, armoryLuck: 0.15 },
    },
    {
      id: 'chamber_architect',
      name: 'Chamber Architect',
      icon: 'chamber',
      systems: ['chambers', 'workshop', 'research'],
      desc: 'Reach 25 total Chamber levels, 50 Workshop refit levels, and 10 Research levels.',
      check: function (s) {
        return getChamberTotalLevel(s) >= 25 && getWorkshopTotalLevel(s) >= 50 && getResearchTotalLevel(s) >= 10;
      },
      reward: { researchSpeed: 0.15, workshopAccel: 0.10 },
    },
    {
      id: 'firmware_polymath',
      name: 'Firmware Polymath',
      icon: 'firmware',
      systems: ['firmware', 'rollback', 'subs'],
      desc: 'Master 3 different Firmwares to Lv.2+, complete 2 Rollbacks, and reach Total Crew Level 15.',
      check: function (s) {
        var bm = s && s.buildMastery || {};
        var mastered = 0;
        for (var i = 0; i < FIRMWARE_IDS.length; i++) {
          var entry = bm[FIRMWARE_IDS[i]];
          var lv = typeof entry === 'number' ? entry : safePos(entry && entry.lvl);
          if (lv >= 2) mastered++;
        }
        return mastered >= 3 && safePos(s && s.rollbacks) >= 2 && totalSubLevel(s) >= 15;
      },
      reward: { globalXp: 0.15, dpGain: 0.12 },
    },
    {
      id: 'frontier_sovereign',
      name: 'Frontier Sovereign',
      icon: 'galaxy',
      systems: ['galaxy', 'dome', 'exped'],
      desc: 'Hold 3+ off-world systems, perform 2+ Dome Composts, and reach 20+ Crew Level.',
      check: function (s) {
        return getOwnedOffworldCount(s) >= 3 && safePos(s && s.dome && s.dome.composts) >= 2 && totalSubLevel(s) >= 20;
      },
      reward: { allOutput: 0.12, combat: 0.12, diplomacy: 0.15 },
    },
    {
      id: 'closed_loop_symphony',
      name: 'Closed-Loop Symphony',
      icon: 'trophy',
      systems: ['dome', 'exped', 'chambers', 'armory', 'intercepts', 'firmware'],
      desc: 'Activate progression across all 6 core meta-systems simultaneously.',
      check: function (s) {
        return getDomeTotalRanks(s) >= 5 &&
          safePos(s && s.life && s.life.expeditions) >= 3 &&
          getChamberTotalLevel(s) >= 10 &&
          safePos(s && s.armoryMastery && s.armoryMastery.lvl) >= 1 &&
          getDecodedInterceptTotal(s) >= 2 &&
          getTotalFirmwareMasteryLevel(s) >= 2;
      },
      reward: { allOutput: 0.15, globalXp: 0.15, combat: 0.10, dpGain: 0.10 },
    },
  ];

  // ---------------------------------------------------------------- Ruling 259 Closed-Loop Dependency Graph
  // Every system MUST have >= 2 inputs (fedBy) and >= 2 outputs (feeds), with bidirectional edge parity
  // and Ruling 257-A compositional icon tokens.
  var SYSTEM_META = {
    firmware:   { id: 'firmware',   name: 'Firmware Mastery',     icon: 'firmware', category: 'meta' },
    subs:       { id: 'subs',       name: 'Subroutine Crew',      icon: 'sub',      category: 'crew' },
    dome:       { id: 'dome',       name: 'Bio-Dome',             icon: 'leaf',     category: 'bio' },
    exped:      { id: 'exped',      name: 'Expeditions',          icon: 'route',    category: 'ops' },
    chambers:   { id: 'chambers',   name: 'Calibration Chambers', icon: 'chamber',  category: 'tuning' },
    armory:     { id: 'armory',     name: 'Armory & Pity',        icon: 'gear',     category: 'gear' },
    intercepts: { id: 'intercepts', name: 'Intercept Charges',    icon: 'mast',     category: 'signal' },
    pipeline:   { id: 'pipeline',   name: 'Extraction Pipeline',  icon: 'pipe',     category: 'economy' },
    workshop:   { id: 'workshop',   name: 'Salvage Workshop',     icon: 'salvage',  category: 'economy' },
    research:   { id: 'research',   name: 'Research Spire',       icon: 'data',     category: 'tech' },
    fleet:      { id: 'fleet',      name: 'Dropship Fleet',       icon: 'foundry',  category: 'combat' },
    galaxy:     { id: 'galaxy',     name: 'Star Chart & Aliens',  icon: 'galaxy',   category: 'frontier' },
    rollback:   { id: 'rollback',   name: 'Rollback & Doctrine',  icon: 'dp',       category: 'prestige' },
    records:    { id: 'records',    name: 'Service Record',       icon: 'trophy',   category: 'meta' },
  };

  // Directed edges: from -> to with crisp compositional icon & stat description
  var CLOSED_LOOP_EDGES = [
    // Bio-Dome outputs (4)
    { from: 'dome', to: 'subs',       label: 'Subroutine XP Rate',        stat: 'subXpMul' },
    { from: 'dome', to: 'exped',      label: 'Expedition Speed',          stat: 'expedSpeedMul' },
    { from: 'dome', to: 'chambers',   label: 'Chamber Residue Yield',     stat: 'chamberResidueMul' },
    { from: 'dome', to: 'galaxy',     label: 'Mycelia & Abyssal Diplomacy', stat: 'diplomacyGainMul' },

    // Expeditions outputs (5)
    { from: 'exped', to: 'intercepts', label: 'Signal Charge Speed',      stat: 'interceptChargeSpeedMul' },
    { from: 'exped', to: 'fleet',      label: 'Dropship Veteran XP',      stat: 'dropshipVetXpMul' },
    { from: 'exped', to: 'galaxy',     label: 'Star Chart Survey Speed',  stat: 'surveySpeedMul' },
    { from: 'exped', to: 'armory',     label: 'Armory Pity & Rarity',     stat: 'armoryRarityMul' },
    { from: 'exped', to: 'rollback',   label: 'Rollback DP Gain',         stat: 'rollbackDpMul' },
    { from: 'exped', to: 'dome',       label: 'Wild Biomass & Seeds',     stat: 'domeBiomass' },

    // Calibration Chambers outputs (4)
    { from: 'chambers', to: 'workshop', label: 'Workshop Tier Acceleration', stat: 'workshopTierAccel' },
    { from: 'chambers', to: 'research', label: 'Research Decrypt Speed',     stat: 'researchSpeedMul' },
    { from: 'chambers', to: 'fleet',    label: 'Dropship Strip Speed',       stat: 'stripSpeedMul' },
    { from: 'chambers', to: 'armory',   label: 'Armory Enhancement Power',   stat: 'armoryEnhanceMul' },

    // Armory outputs (3)
    { from: 'armory', to: 'fleet',      label: 'Squad Combat Multipliers', stat: 'combatMul' },
    { from: 'armory', to: 'workshop',   label: 'Salvage Scrap Yield',      stat: 'salvageYieldMul' },
    { from: 'armory', to: 'records',    label: 'Hardware & Mastery Marks', stat: 'crossMilestones' },

    // Intercepts outputs (3)
    { from: 'intercepts', to: 'fleet',    label: 'Lantern Signal & Alien Counter-Dmg', stat: 'lanternSignal' },
    { from: 'intercepts', to: 'pipeline', label: 'Timed & Perm Pipeline Surge',        stat: 'pipelineOutput' },
    { from: 'intercepts', to: 'galaxy',   label: 'Alien Counter-Damage & Intel',       stat: 'alienCounterDmg' },

    // Firmware Mastery outputs (4)
    { from: 'firmware', to: 'chambers',   label: 'Siege Chamber Fill Speed',   stat: 'chamberSpeed' },
    { from: 'firmware', to: 'exped',      label: 'Swarm Expedition Speed',     stat: 'expedSpeed' },
    { from: 'firmware', to: 'intercepts', label: 'Choir Charge Speed',         stat: 'chargeSpeed' },
    { from: 'firmware', to: 'research',   label: 'SIGINT Decrypt Speed',       stat: 'researchSpeed' },

    // Subroutine Crew outputs (4)
    { from: 'subs', to: 'exped',    label: 'Expedition Crew Power',  stat: 'expedPowerMul' },
    { from: 'subs', to: 'pipeline', label: 'Total Crew Yield Bonus', stat: 'allYieldMul' },
    { from: 'subs', to: 'rollback', label: 'Crew DP Meta-Multiplier', stat: 'dpGainMul' },
    { from: 'subs', to: 'records',  label: 'Cross-Milestone Progress', stat: 'crossMilestones' },

    // Pipeline outputs (3)
    { from: 'pipeline', to: 'dome',     label: 'Power & Feed Sustainment', stat: 'domeGrowth' },
    { from: 'pipeline', to: 'workshop', label: 'Scrap Press Salvage Feed', stat: 'salvageIncome' },
    { from: 'pipeline', to: 'research', label: 'Decoder Data Stream',      stat: 'dataIncome' },

    // Workshop outputs (3)
    { from: 'workshop', to: 'pipeline', label: 'Auto-Feeder & Refit Output', stat: 'pipelineOutput' },
    { from: 'workshop', to: 'chambers', label: 'Calibration Still Pouring',  stat: 'chamberFill' },
    { from: 'workshop', to: 'fleet',    label: 'Launch Rails & Rifling',     stat: 'combatMul' },

    // Research outputs (3)
    { from: 'research', to: 'firmware', label: 'Firmware Mastery XP Rate',  stat: 'firmwareXp' },
    { from: 'research', to: 'subs',     label: 'Subroutine Slot & XP Tech', stat: 'subXpMul' },
    { from: 'research', to: 'galaxy',   label: 'Jump Reach & Signal Tech',  stat: 'surveySpeedMul' },

    // Fleet outputs (3)
    { from: 'fleet', to: 'armory',     label: 'Raid Hardware Drops',        stat: 'gearDrops' },
    { from: 'fleet', to: 'intercepts', label: 'Raid Intercept Transmissions', stat: 'interceptDrops' },
    { from: 'fleet', to: 'chambers',   label: 'Razed Wreckage Fill',        stat: 'chamberFill' },

    // Galaxy / Star Chart outputs (3)
    { from: 'galaxy', to: 'rollback', label: 'Off-World Nodes & DP Scaling', stat: 'rollbackDpMul' },
    { from: 'galaxy', to: 'dome',     label: 'Alien Flora & Bio-Resin Boost', stat: 'domeYield' },
    { from: 'galaxy', to: 'records',  label: 'Frontier Milestones',          stat: 'crossMilestones' },

    // Rollback outputs (3)
    { from: 'rollback', to: 'firmware', label: 'Firmware Specialization & Mastery', stat: 'firmwareMastery' },
    { from: 'rollback', to: 'subs',     label: 'Persistent Crew & Loadout Scaling', stat: 'totalSubMeta' },
    { from: 'rollback', to: 'records',  label: 'Handover Commendations',            stat: 'crossMilestones' },

    // Service Record outputs (3)
    { from: 'records', to: 'firmware', label: 'Cross-Milestone Global XP', stat: 'globalXp' },
    { from: 'records', to: 'pipeline', label: 'Permanent All-Output Boost', stat: 'allOutput' },
    { from: 'records', to: 'rollback', label: 'Cross-Milestone DP Bonus',   stat: 'dpGain' },
  ];

  var SYSTEM_IDS = Object.keys(SYSTEM_META);
  var SYSTEM_GRAPH = {};
  (function buildGraph() {
    for (var i = 0; i < SYSTEM_IDS.length; i++) {
      var id = SYSTEM_IDS[i];
      var meta = SYSTEM_META[id];
      SYSTEM_GRAPH[id] = {
        id: meta.id,
        name: meta.name,
        icon: meta.icon,
        category: meta.category,
        fedBy: [],
        feeds: [],
      };
    }
    for (var j = 0; j < CLOSED_LOOP_EDGES.length; j++) {
      var e = CLOSED_LOOP_EDGES[j];
      var src = SYSTEM_GRAPH[e.from];
      var dst = SYSTEM_GRAPH[e.to];
      if (!src || !dst) continue;
      src.feeds.push({
        id: dst.id,
        name: dst.name,
        icon: dst.icon,
        label: e.label,
        stat: e.stat,
      });
      dst.fedBy.push({
        id: src.id,
        name: src.name,
        icon: src.icon,
        label: e.label,
        stat: e.stat,
      });
    }
  })();

  function systemLinks(sysId) {
    var node = SYSTEM_GRAPH[sysId];
    if (!node) return null;
    return {
      id: node.id,
      name: node.name,
      icon: node.icon,
      category: node.category,
      fedBy: node.fedBy.map(function (x) { return Object.assign({}, x); }),
      feeds: node.feeds.map(function (x) { return Object.assign({}, x); }),
    };
  }

  function validateClosedLoopGraph() {
    var issues = [];
    for (var i = 0; i < SYSTEM_IDS.length; i++) {
      var id = SYSTEM_IDS[i];
      var n = SYSTEM_GRAPH[id];
      if (n.fedBy.length < 2) issues.push(id + ': fedBy < 2 (' + n.fedBy.length + ')');
      if (n.feeds.length < 2) issues.push(id + ': feeds < 2 (' + n.feeds.length + ')');
      for (var k = 0; k < n.feeds.length; k++) {
        var target = SYSTEM_GRAPH[n.feeds[k].id];
        if (!target || !target.fedBy.some(function (f) { return f.id === id; })) {
          issues.push(id + ' -> ' + n.feeds[k].id + ' missing reverse fedBy edge');
        }
      }
    }
    return { ok: issues.length === 0, systemCount: SYSTEM_IDS.length, edgeCount: CLOSED_LOOP_EDGES.length, issues: issues };
  }

  // ---------------------------------------------------------------- state normalization (backward-compatible)
  function ensureInterconnect(s) {
    if (!s || typeof s !== 'object') return {};

    // 1. Firmware Mastery (supports both numeric legacy stubs and full object entries)
    if (!s.buildMastery || typeof s.buildMastery !== 'object' || Array.isArray(s.buildMastery)) {
      s.buildMastery = {};
    }
    for (var i = 0; i < FIRMWARE_IDS.length; i++) {
      var fid = FIRMWARE_IDS[i];
      var raw = s.buildMastery[fid];
      if (typeof raw === 'number') {
        s.buildMastery[fid] = { lvl: Math.max(0, Math.floor(safePos(raw))), xp: 0, bestDepth: 0 };
      } else if (!raw || typeof raw !== 'object') {
        s.buildMastery[fid] = { lvl: 0, xp: 0, bestDepth: 0 };
      } else {
        raw.lvl = Math.max(0, Math.floor(safePos(raw.lvl)));
        raw.xp = safePos(raw.xp);
        raw.bestDepth = Math.max(0, Math.floor(safePos(raw.bestDepth)));
      }
    }

    // 2. Crew Loadout Presets (3 one-tap slots)
    if (!s.crewLoadouts || typeof s.crewLoadouts !== 'object' || Array.isArray(s.crewLoadouts)) {
      s.crewLoadouts = {};
    }
    for (var p = 0; p < CREW_LOADOUT_ORDER.length; p++) {
      var pid = CREW_LOADOUT_ORDER[p];
      var def = CREW_LOADOUT_PRESETS[pid];
      if (!s.crewLoadouts[pid] || typeof s.crewLoadouts[pid] !== 'object') {
        s.crewLoadouts[pid] = {
          id: pid,
          name: def.name,
          assign: Object.assign({}, def.defaultAssign),
          chamberFocus: def.chamberFocus,
          customized: false,
          savedAt: 0,
        };
      } else if (!s.crewLoadouts[pid].assign || typeof s.crewLoadouts[pid].assign !== 'object') {
        s.crewLoadouts[pid].assign = Object.assign({}, def.defaultAssign);
      }
    }
    if (!CREW_LOADOUT_PRESETS[s.activeCrewLoadout]) {
      s.activeCrewLoadout = 'combat';
    }

    // 3. Armory Enhancement Mastery + Deterministic Pity Counters
    if (!s.armoryMastery || typeof s.armoryMastery !== 'object' || Array.isArray(s.armoryMastery)) {
      s.armoryMastery = {};
    }
    var am = s.armoryMastery;
    am.lvl = Math.max(0, Math.floor(safePos(am.lvl)));
    am.xp = safePos(am.xp);
    am.totalScrapped = Math.max(0, Math.floor(safePos(am.totalScrapped)));
    am.totalRolls = Math.max(0, Math.floor(safePos(am.totalRolls)));
    if (!am.pity || typeof am.pity !== 'object') am.pity = {};
    for (var k = 0; k < PITY_ORDER_DESC.length; k++) {
      var pk = PITY_ORDER_DESC[k];
      am.pity[pk] = Math.max(0, Math.floor(safePos(am.pity[pk])));
    }

    // 4. Intercept Timed Signal Charges
    if (!s.interceptCharges || typeof s.interceptCharges !== 'object' || Array.isArray(s.interceptCharges)) {
      s.interceptCharges = {};
    }
    var ic = s.interceptCharges;
    ic.current = Math.max(0, Math.floor(safePos(ic.current)));
    ic.progress = safePos(ic.progress);
    ic.totalEarned = Math.max(0, Math.floor(safePos(ic.totalEarned)));
    ic.totalSpent = Math.max(0, Math.floor(safePos(ic.totalSpent)));
    if (!ic.activeBuffs || typeof ic.activeBuffs !== 'object') ic.activeBuffs = {};
    if (!ic.permStacks || typeof ic.permStacks !== 'object') ic.permStacks = {};
    var chargeKeys = ['lantern', 'alien', 'pipeline'];
    for (var c = 0; c < chargeKeys.length; c++) {
      var ck = chargeKeys[c];
      ic.activeBuffs[ck] = safePos(ic.activeBuffs[ck]);
      ic.permStacks[ck] = Math.max(0, Math.floor(safePos(ic.permStacks[ck])));
    }

    // 5. Cross-Milestones cache
    if (!s.crossMilestones || typeof s.crossMilestones !== 'object' || Array.isArray(s.crossMilestones)) {
      s.crossMilestones = { unlocked: {}, count: 0 };
    }
    if (!s.crossMilestones.unlocked || typeof s.crossMilestones.unlocked !== 'object') {
      s.crossMilestones.unlocked = {};
    }

    return s;
  }

  // ---------------------------------------------------------------- read helpers for existing sim.js fields
  function getDomeTotalRanks(s) {
    var ranks = s && s.dome && s.dome.ranks;
    if (!ranks || typeof ranks !== 'object') return 0;
    var sum = 0;
    for (var k in ranks) {
      if (Object.prototype.hasOwnProperty.call(ranks, k) && ranks[k]) {
        sum += safePos(ranks[k].rank);
      }
    }
    return sum;
  }

  function getDecodedInterceptTotal(s) {
    var dec = s && s.intercepts && s.intercepts.decoded;
    if (!dec || typeof dec !== 'object') return 0;
    var sum = 0;
    for (var k in dec) {
      if (Object.prototype.hasOwnProperty.call(dec, k)) sum += safePos(dec[k]);
    }
    return sum;
  }

  function getChamberTotalLevel(s) {
    var ch = s && s.chambers;
    if (!ch || typeof ch !== 'object') return 0;
    var sum = 0;
    for (var k in ch) {
      if (Object.prototype.hasOwnProperty.call(ch, k) && ch[k]) sum += safePos(ch[k].lvl);
    }
    return sum;
  }

  function getWorkshopTotalLevel(s) {
    var ws = s && s.workshop;
    if (!ws || typeof ws !== 'object') return 0;
    var sum = 0;
    for (var k in ws) {
      if (Object.prototype.hasOwnProperty.call(ws, k)) sum += safePos(ws[k]);
    }
    return sum;
  }

  function getResearchTotalLevel(s) {
    var r = s && s.research;
    if (!r || typeof r !== 'object') return 0;
    var sum = 0;
    for (var k in r) {
      if (Object.prototype.hasOwnProperty.call(r, k)) sum += safePos(r[k]);
    }
    return sum;
  }

  function getOwnedOffworldCount(s) {
    var worlds = s && s.galaxy && s.galaxy.worlds;
    if (!worlds || typeof worlds !== 'object') return 0;
    var count = 0;
    for (var id in worlds) {
      if (Object.prototype.hasOwnProperty.call(worlds, id) && id !== 'kerros' && worlds[id] && worlds[id].owned) {
        count++;
      }
    }
    return count;
  }

  function getTotalFirmwareMasteryLevel(s) {
    if (!s || !s.buildMastery) return 0;
    var sum = 0;
    for (var i = 0; i < FIRMWARE_IDS.length; i++) {
      var entry = s.buildMastery[FIRMWARE_IDS[i]];
      sum += typeof entry === 'number' ? safePos(entry) : safePos(entry && entry.lvl);
    }
    return sum;
  }

  // ---------------------------------------------------------------- 1. Firmware Mastery + Catch-Up Speed
  function firmwareMasteryNeed(lvl) {
    var l = Math.max(0, Math.floor(safePos(lvl)));
    // Softly tapered past Lv.60 so Lv.300+ remains strictly finite
    var raw = 100 * softPow(1.22, l, 60, 1.08) * (1 + 0.1 * Math.min(l, 500));
    return Math.max(100, Math.round(raw));
  }

  function getFirmwareCatchUpMul(s, id) {
    ensureInterconnect(s);
    if (!FIRMWARE_MASTERY[id]) return 1;
    var maxLvl = 0;
    for (var i = 0; i < FIRMWARE_IDS.length; i++) {
      var lv = safePos(s.buildMastery[FIRMWARE_IDS[i]] && s.buildMastery[FIRMWARE_IDS[i]].lvl);
      if (lv > maxLvl) maxLvl = lv;
    }
    var cur = safePos(s.buildMastery[id] && s.buildMastery[id].lvl);
    if (cur >= maxLvl || maxLvl <= 0) return 1;
    var gap = maxLvl - cur;
    // Smooth, impactful catch-up: e.g. gap 1 => ~1.57x, gap 5 => ~4.0x, gap 10 => ~7.2x, capped at 10x
    return clamp(1 + gap * 0.45 + Math.pow(gap, 1.15) * 0.12, 1, 10);
  }

  function grantFirmwareMasteryXp(s, id, baseXp) {
    ensureInterconnect(s);
    var fid = FIRMWARE_MASTERY[id] ? id : (FIRMWARE_MASTERY[s.build] ? s.build : 'baseline');
    var entry = s.buildMastery[fid];
    var catchUpMul = getFirmwareCatchUpMul(s, fid);
    var gained = safePos(baseXp) * catchUpMul;
    entry.xp = safePos(entry.xp) + gained;
    var levelsGained = 0;
    var need = firmwareMasteryNeed(entry.lvl);
    // Bound single-call loop to avoid pathological hangs on absurd input
    var guard = 0;
    while (entry.xp >= need && guard < 1000) {
      entry.xp -= need;
      entry.lvl++;
      levelsGained++;
      need = firmwareMasteryNeed(entry.lvl);
      guard++;
    }
    if (s.depth != null) entry.bestDepth = Math.max(entry.bestDepth || 0, Math.floor(safePos(s.depth)));
    return {
      id: fid,
      gained: gained,
      catchUpMul: catchUpMul,
      levelsGained: levelsGained,
      lvl: entry.lvl,
      xp: entry.xp,
      need: need,
    };
  }

  function getFirmwareMasteryBonuses(s) {
    ensureInterconnect(s);
    var totals = {
      globalXp: 0, alloy: 0, power: 0, dmg: 0, build: 0, data: 0, signal: 0,
      chamberSpeed: 0, workshopAccel: 0, stripSpeed: 0, expedSpeed: 0,
      chargeSpeed: 0, researchSpeed: 0, armoryLuck: 0,
    };
    var totalMasteryLvl = 0;
    var masteredCount = 0;
    for (var i = 0; i < FIRMWARE_IDS.length; i++) {
      var fid = FIRMWARE_IDS[i];
      var def = FIRMWARE_MASTERY[fid];
      var lv = safePos(s.buildMastery[fid] && s.buildMastery[fid].lvl);
      if (lv <= 0) continue;
      totalMasteryLvl += lv;
      masteredCount++;
      for (var stat in def.per) {
        if (Object.prototype.hasOwnProperty.call(def.per, stat)) {
          totals[stat] = (totals[stat] || 0) + softLogScale(lv, def.per[stat], 80);
        }
      }
    }
    var muls = {};
    for (var k in totals) {
      if (Object.prototype.hasOwnProperty.call(totals, k)) {
        muls[k] = 1 + totals[k];
      }
    }
    muls.totalMasteryLvl = totalMasteryLvl;
    muls.masteredCount = masteredCount;
    // Breadth synergy: mastering multiple distinct Firmwares grants +5% global cross-system mastery bonus each
    muls.breadthMul = 1 + masteredCount * 0.05;
    return muls;
  }

  // ---------------------------------------------------------------- 2. Total Crew Level & 3 One-Tap Loadout Presets
  function totalSubLevel(s) {
    var owned = s && s.subs && s.subs.owned;
    if (!owned || typeof owned !== 'object') return 0;
    var total = 0;
    for (var id in owned) {
      if (Object.prototype.hasOwnProperty.call(owned, id) && owned[id]) {
        total += Math.max(0, Math.floor(safePos(owned[id].lvl)));
      }
    }
    return total;
  }

  function totalSubMetaBonus(s) {
    var lv = totalSubLevel(s);
    var activePreset = CREW_LOADOUT_PRESETS[s && s.activeCrewLoadout] || CREW_LOADOUT_PRESETS.combat;
    var syn = activePreset.synergy || {};
    return {
      totalLevel: lv,
      activeLoadout: activePreset.id,
      allYieldMul: 1 + softLogScale(lv, 0.015, 120) + (syn.alloy || 0),
      combatMul: 1 + softLogScale(lv, 0.012, 120) + (syn.dmg || 0),
      expedPowerMul: 1 + softLogScale(lv, 0.02, 120),
      dpGainMul: 1 + softLogScale(lv, 0.01, 120) + (syn.dpGain || 0),
      subXpSynergy: 1 + softLogScale(lv, 0.01, 120) + (syn.subXp || 0),
    };
  }

  function isSubBusyOnExpedition(s, subId) {
    var runs = s && s.exped && Array.isArray(s.exped.runs) ? s.exped.runs : [];
    for (var i = 0; i < runs.length; i++) {
      if (runs[i] && Array.isArray(runs[i].crew) && runs[i].crew.indexOf(subId) >= 0) return true;
    }
    return false;
  }

  function saveCrewLoadout(s, presetKey) {
    ensureInterconnect(s);
    if (!CREW_LOADOUT_PRESETS[presetKey]) {
      return { ok: false, msg: 'Unknown crew loadout preset: ' + presetKey };
    }
    var curAssign = (s.subs && s.subs.assign && typeof s.subs.assign === 'object') ? s.subs.assign : {};
    var snap = {};
    for (var id in curAssign) {
      if (Object.prototype.hasOwnProperty.call(curAssign, id) && curAssign[id]) {
        snap[id] = curAssign[id];
      }
    }
    s.crewLoadouts[presetKey] = {
      id: presetKey,
      name: CREW_LOADOUT_PRESETS[presetKey].name,
      assign: snap,
      chamberFocus: s.chamberFocus || CREW_LOADOUT_PRESETS[presetKey].chamberFocus,
      customized: true,
      savedAt: Date.now(),
    };
    return { ok: true, preset: presetKey, saved: Object.assign({}, snap), chamberFocus: s.crewLoadouts[presetKey].chamberFocus };
  }

  function applyCrewLoadout(s, presetKey) {
    ensureInterconnect(s);
    var def = CREW_LOADOUT_PRESETS[presetKey];
    if (!def) return { ok: false, msg: 'Unknown crew loadout preset: ' + presetKey };
    if (!s.subs || typeof s.subs !== 'object') s.subs = { owned: {}, assign: {} };
    if (!s.subs.owned || typeof s.subs.owned !== 'object') s.subs.owned = {};
    if (!s.subs.assign || typeof s.subs.assign !== 'object') s.subs.assign = {};

    var stored = s.crewLoadouts[presetKey];
    var targetAssign = (stored && stored.assign) ? stored.assign : def.defaultAssign;
    var nextAssign = {};
    var usedSlots = {};
    var assigned = [];
    var skippedBusy = [];

    // Preserve busy expedition crews as unassigned
    for (var subId in targetAssign) {
      if (!Object.prototype.hasOwnProperty.call(targetAssign, subId)) continue;
      var slot = targetAssign[subId];
      if (!slot || SLOT_IDS.indexOf(slot) < 0) continue;
      if (!s.subs.owned[subId]) continue;
      if (isSubBusyOnExpedition(s, subId)) {
        skippedBusy.push(subId);
        continue;
      }
      if (usedSlots[slot]) continue;
      nextAssign[subId] = slot;
      usedSlots[slot] = true;
      assigned.push({ sub: subId, slot: slot });
    }

    s.subs.assign = nextAssign;
    if (stored && stored.chamberFocus) {
      s.chamberFocus = stored.chamberFocus;
    } else {
      s.chamberFocus = def.chamberFocus;
    }
    s.activeCrewLoadout = presetKey;
    return { ok: true, preset: presetKey, name: def.name, assigned: assigned, skippedBusy: skippedBusy, chamberFocus: s.chamberFocus };
  }

  // ---------------------------------------------------------------- 3. Closed-Loop System Outputs
  function computeDomeOutputs(s) {
    var D = (s && s.dome) || {};
    var ranks = getDomeTotalRanks(s);
    var beds = Array.isArray(D.beds) ? D.beds.length : 0;
    var genomeTotal = safePos(D.genomeTotal);
    var composts = safePos(D.composts);
    return {
      totalRanks: ranks,
      beds: beds,
      genomeTotal: genomeTotal,
      composts: composts,
      // 4 concrete downstream outputs:
      subXpMul: 1 + softLogScale(ranks, 0.015, 120) + softLogScale(genomeTotal, 0.02, 100),
      expedSpeedMul: 1 + beds * 0.05 + softLogScale(ranks, 0.008, 120) + softLogScale(composts, 0.06, 40),
      chamberResidueMul: 1 + softLogScale(ranks, 0.012, 120) + softLogScale(genomeTotal, 0.025, 100),
      diplomacyGainMul: 1 + beds * 0.06 + softLogScale(composts, 0.10, 40) + softLogScale(genomeTotal, 0.03, 100),
    };
  }

  function computeExpedOutputs(s) {
    var E = (s && s.exped) || {};
    var shop = E.shop || {};
    var runsDone = safePos(s && s.life && s.life.expeditions);
    var shopLevels = 0;
    for (var k in shop) {
      if (Object.prototype.hasOwnProperty.call(shop, k)) shopLevels += safePos(shop[k]);
    }
    var scannerLv = safePos(shop.scanner);
    var fieldLabLv = safePos(shop.fieldlab);
    return {
      runsCompleted: runsDone,
      shopLevels: shopLevels,
      // 5 concrete downstream outputs:
      interceptChargeSpeedMul: 1 + softLogScale(runsDone, 0.012, 150) + shopLevels * 0.02,
      dropshipVetXpMul: 1 + softLogScale(runsDone, 0.015, 150) + fieldLabLv * 0.06,
      surveySpeedMul: 1 + softLogScale(runsDone, 0.01, 150) + shopLevels * 0.025,
      armoryRarityMul: 1 + scannerLv * 0.10 + softLogScale(runsDone, 0.006, 150),
      pityBonusStep: scannerLv >= 5 ? 2 : 1,
      rollbackDpMul: 1 + softLogScale(runsDone, 0.008, 150) + shopLevels * 0.015,
    };
  }

  function computeChamberOutputs(s) {
    var ch = (s && s.chambers) || {};
    var assault = safePos(ch.assault && ch.assault.lvl);
    var yieldLv = safePos(ch.yield && ch.yield.lvl);
    var cipher = safePos(ch.cipher && ch.cipher.lvl);
    var chorus = safePos(ch.chorus && ch.chorus.lvl);
    var totalLv = assault + yieldLv + cipher + chorus;
    // Workshop tier threshold reduction (normal WS_TIER = 25; Chambers accelerate down toward 15, plus tier bonus mul)
    var tierStepReduction = Math.min(10, Math.floor(totalLv / 25));
    var effectiveWsTier = Math.max(15, 25 - tierStepReduction);
    return {
      totalLevel: totalLv,
      // 4 concrete downstream outputs:
      workshopTierAccel: 1 + softLogScale(yieldLv + totalLv * 0.25, 0.012, 120),
      effectiveWsTier: effectiveWsTier,
      researchSpeedMul: 1 + softLogScale(cipher + totalLv * 0.2, 0.018, 120),
      stripSpeedMul: 1 + softLogScale(chorus + assault * 0.5, 0.015, 120),
      armoryEnhanceMul: 1 + softLogScale(assault + totalLv * 0.2, 0.015, 120),
    };
  }

  // ---------------------------------------------------------------- 4. Armory Mastery & Deterministic Pity
  function armoryMasteryNeed(lvl) {
    var l = Math.max(0, Math.floor(safePos(lvl)));
    return Math.max(25, Math.round(25 * softPow(1.24, l, 60, 1.08) * (1 + 0.08 * Math.min(l, 500))));
  }

  function scrapToArmoryMastery(s, itemOrGrade, mk) {
    ensureInterconnect(s);
    var grade = 0;
    var itemMk = 1;
    var itemLvl = 0;
    if (itemOrGrade && typeof itemOrGrade === 'object') {
      grade = clamp(Math.floor(safePos(itemOrGrade.grade)), 0, ARMORY_GRADES.length - 1);
      itemMk = Math.max(1, Math.floor(safePos(itemOrGrade.mk) || 1));
      itemLvl = Math.max(0, Math.floor(safePos(itemOrGrade.lvl)));
    } else {
      grade = clamp(Math.floor(safePos(itemOrGrade)), 0, ARMORY_GRADES.length - 1);
      itemMk = Math.max(1, Math.floor(safePos(mk) || 1));
    }
    var chamberOut = computeChamberOutputs(s);
    var xpGain = Math.round((4 + grade * 7 + Math.pow(grade, 1.8) * 3) * (1 + 0.25 * (itemMk - 1)) * (1 + 0.1 * itemLvl) * chamberOut.armoryEnhanceMul);
    var am = s.armoryMastery;
    am.totalScrapped++;
    am.xp += xpGain;
    var levelsGained = 0;
    var need = armoryMasteryNeed(am.lvl);
    var guard = 0;
    while (am.xp >= need && guard < 1000) {
      am.xp -= need;
      am.lvl++;
      levelsGained++;
      need = armoryMasteryNeed(am.lvl);
      guard++;
    }
    return {
      xpGain: xpGain,
      levelsGained: levelsGained,
      lvl: am.lvl,
      xp: am.xp,
      need: need,
      totalScrapped: am.totalScrapped,
    };
  }

  function computeArmoryOutputs(s) {
    ensureInterconnect(s);
    var am = s.armoryMastery;
    var chamberOut = computeChamberOutputs(s);
    var effLv = am.lvl * chamberOut.armoryEnhanceMul;
    return {
      masteryLvl: am.lvl,
      masteryXp: am.xp,
      masteryNeed: armoryMasteryNeed(am.lvl),
      totalScrapped: am.totalScrapped,
      gearEffectivenessMul: 1 + softLogScale(effLv, 0.03, 120),
      salvageYieldMul: 1 + softLogScale(effLv, 0.04, 120),
      combatMul: 1 + softLogScale(effLv, 0.02, 120),
      pityState: Object.assign({}, am.pity),
    };
  }

  function rollWithPity(s, mk, luck, rng) {
    ensureInterconnect(s);
    var rnd = typeof rng === 'function' ? rng : Math.random;
    var am = s.armoryMastery;
    var expedOut = computeExpedOutputs(s);
    var fmOut = getFirmwareMasteryBonuses(s);
    var step = expedOut.pityBonusStep || 1;
    var effectiveMk = Math.max(1, Math.round(safePos(mk) || 1));
    var effectiveLuck = safePos(luck) + (expedOut.armoryRarityMul - 1) + (fmOut.armoryLuck - 1);

    am.totalRolls++;
    for (var i = 0; i < PITY_ORDER_DESC.length; i++) {
      var pk = PITY_ORDER_DESC[i];
      am.pity[pk] = (am.pity[pk] || 0) + step;
    }

    // Standard weighted grade roll
    var weights = [];
    var totalW = 0;
    for (var g = 0; g < ARMORY_GRADES.length; g++) {
      var w = ARMORY_GRADES[g].w * Math.pow(1 + 0.22 * Math.max(0, effectiveMk - 1), g) * Math.pow(1 + Math.min(effectiveLuck, 20), g);
      weights.push(w);
      totalW += w;
    }
    var rollVal = clamp(rnd(), 0, 0.9999999) * totalW;
    var rolledGrade = 0;
    for (var gi = 0; gi < weights.length; gi++) {
      rollVal -= weights[gi];
      if (rollVal <= 0) { rolledGrade = gi; break; }
      rolledGrade = gi;
    }

    // Deterministic Pity override: check highest grade first
    var pityTriggered = null;
    for (var pi = 0; pi < PITY_ORDER_DESC.length; pi++) {
      var pKey = PITY_ORDER_DESC[pi];
      var pDef = PITY_THRESHOLDS[pKey];
      if (am.pity[pKey] >= pDef.rolls && pDef.grade > rolledGrade) {
        rolledGrade = pDef.grade;
        pityTriggered = pKey;
        break;
      }
    }

    // Reset pity counters for the rolled grade and all lower pity tiers
    for (var ri = 0; ri < PITY_ORDER_DESC.length; ri++) {
      var rKey = PITY_ORDER_DESC[ri];
      if (rolledGrade >= PITY_THRESHOLDS[rKey].grade) {
        am.pity[rKey] = 0;
      }
    }

    // Construct item matching alpha/sim.js Armory shape
    if (!s.armory || typeof s.armory !== 'object') s.armory = { items: [], eq: {}, seq: 0, autoScrap: 0 };
    s.armory.seq = (s.armory.seq || 0) + 1;
    var slotKey = GEAR_SLOT_KEYS[Math.floor(clamp(rnd(), 0, 0.9999999) * GEAR_SLOT_KEYS.length)];
    var slotDef = GEAR_SLOTS[slotKey];
    var pool = GEAR_AFFIX_KEYS.filter(function (k) { return k !== slotDef.prim; });
    var affixes = [];
    var nAffix = ARMORY_GRADES[rolledGrade].affixes;
    for (var ai = 0; ai < nAffix && pool.length; ai++) {
      var idx = Math.floor(clamp(rnd(), 0, 0.9999999) * pool.length);
      affixes.push(pool.splice(idx, 1)[0]);
    }
    var item = {
      uid: 'g' + s.armory.seq,
      slot: slotKey,
      grade: rolledGrade,
      gradeId: ARMORY_GRADES[rolledGrade].id,
      gradeName: ARMORY_GRADES[rolledGrade].name,
      mk: effectiveMk,
      lvl: 0,
      name: slotDef.names[Math.floor(clamp(rnd(), 0, 0.9999999) * slotDef.names.length)],
      affix: affixes,
    };

    return {
      item: item,
      grade: rolledGrade,
      gradeId: item.gradeId,
      gradeName: item.gradeName,
      pityTriggered: pityTriggered,
      pityState: Object.assign({}, am.pity),
    };
  }

  // ---------------------------------------------------------------- 5. Intercept Timed Signal Charges
  function maxInterceptCharges(s) {
    var decoded = getDecodedInterceptTotal(s);
    return Math.min(10, 3 + Math.floor(decoded / 5));
  }

  function interceptChargeSpeed(s) {
    ensureInterconnect(s);
    var decoded = getDecodedInterceptTotal(s);
    var expedOut = computeExpedOutputs(s);
    var fmOut = getFirmwareMasteryBonuses(s);
    var cm = computeCrossMilestones(s);
    return (1 + decoded * 0.04) * expedOut.interceptChargeSpeedMul * fmOut.chargeSpeed * cm.bonuses.chargeSpeedMul;
  }

  function tickInterceptCharges(s, dt) {
    ensureInterconnect(s);
    var step = safePos(dt);
    var ic = s.interceptCharges;
    var cap = maxInterceptCharges(s);
    var speed = interceptChargeSpeed(s);
    var earned = 0;

    // Tick down temporary surge timers
    var keys = ['lantern', 'alien', 'pipeline'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (ic.activeBuffs[k] > 0) {
        ic.activeBuffs[k] = Math.max(0, ic.activeBuffs[k] - step);
      }
    }

    // Accrue new charges while below cap
    if (ic.current < cap && step > 0) {
      ic.progress += step * speed;
      while (ic.progress >= INTERCEPT_CHARGE_INTERVAL && ic.current < cap) {
        ic.progress -= INTERCEPT_CHARGE_INTERVAL;
        ic.current++;
        ic.totalEarned++;
        earned++;
      }
      if (ic.current >= cap) {
        ic.progress = 0;
      }
    }

    return {
      current: ic.current,
      max: cap,
      progress: ic.progress,
      interval: INTERCEPT_CHARGE_INTERVAL,
      speed: speed,
      earned: earned,
      activeBuffs: Object.assign({}, ic.activeBuffs),
      permStacks: Object.assign({}, ic.permStacks),
    };
  }

  function getInterceptChargeBonuses(s) {
    ensureInterconnect(s);
    var ic = s.interceptCharges;
    var out = {};
    var keys = ['lantern', 'alien', 'pipeline'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var def = INTERCEPT_CHARGE_TARGETS[k];
      var stacks = safePos(ic.permStacks[k]);
      var permMul = 1 + softLogScale(stacks, def.permPer, 80);
      var tempActive = safePos(ic.activeBuffs[k]) > 0;
      var tempMul = tempActive ? (1 + def.tempBonus) : 1;
      out[k] = {
        tempActive: tempActive,
        tempRemaining: safePos(ic.activeBuffs[k]),
        tempMul: tempMul,
        permStacks: stacks,
        permMul: permMul,
        totalMul: tempMul * permMul,
      };
    }
    return {
      lanternSignalMul: out.lantern.totalMul,
      alienCounterDmgMul: out.alien.totalMul,
      pipelineOutputMul: out.pipeline.totalMul,
      detail: out,
    };
  }

  function spendInterceptCharge(s, target) {
    ensureInterconnect(s);
    var def = INTERCEPT_CHARGE_TARGETS[target];
    if (!def) return { ok: false, msg: 'Unknown Signal Charge target: ' + target };
    var ic = s.interceptCharges;
    if (ic.current < 1) {
      return { ok: false, msg: 'No Signal Charges ready.', current: ic.current, max: maxInterceptCharges(s) };
    }
    ic.current--;
    ic.totalSpent++;
    ic.activeBuffs[target] = (ic.activeBuffs[target] || 0) + def.tempDuration;
    ic.permStacks[target] = (ic.permStacks[target] || 0) + 1;
    var bonuses = getInterceptChargeBonuses(s).detail[target];
    return {
      ok: true,
      target: target,
      name: def.name,
      remainingCharges: ic.current,
      maxCharges: maxInterceptCharges(s),
      tempDuration: ic.activeBuffs[target],
      tempMul: bonuses.tempMul,
      permStacks: bonuses.permStacks,
      permMul: bonuses.permMul,
      totalMul: bonuses.totalMul,
    };
  }

  // ---------------------------------------------------------------- 6. Service Record Cross-Milestones
  function computeCrossMilestones(s) {
    ensureInterconnect(s);
    var unlocked = s.crossMilestones.unlocked;
    var newlyUnlocked = [];
    var list = [];
    var agg = {
      allOutput: 0, combat: 0, globalXp: 0, dpGain: 0,
      chargeSpeed: 0, armoryLuck: 0, researchSpeed: 0, workshopAccel: 0, diplomacy: 0,
    };

    for (var i = 0; i < CROSS_MILESTONES.length; i++) {
      var m = CROSS_MILESTONES[i];
      var done = !!unlocked[m.id];
      if (!done && m.check(s)) {
        unlocked[m.id] = true;
        done = true;
        newlyUnlocked.push(m.id);
      }
      if (done) {
        for (var rk in m.reward) {
          if (Object.prototype.hasOwnProperty.call(m.reward, rk)) {
            agg[rk] = (agg[rk] || 0) + m.reward[rk];
          }
        }
      }
      list.push({
        id: m.id,
        name: m.name,
        icon: m.icon,
        systems: m.systems.slice(),
        desc: m.desc,
        unlocked: done,
        reward: Object.assign({}, m.reward),
      });
    }

    var count = list.filter(function (x) { return x.unlocked; }).length;
    s.crossMilestones.count = count;

    return {
      count: count,
      total: CROSS_MILESTONES.length,
      newlyUnlocked: newlyUnlocked,
      milestones: list,
      bonuses: {
        allOutputMul: 1 + agg.allOutput,
        combatMul: 1 + agg.combat,
        globalXpMul: 1 + agg.globalXp,
        dpGainMul: 1 + agg.dpGain,
        chargeSpeedMul: 1 + agg.chargeSpeed,
        armoryLuckMul: 1 + agg.armoryLuck,
        researchSpeedMul: 1 + agg.researchSpeed,
        workshopAccelMul: 1 + agg.workshopAccel,
        diplomacyMul: 1 + agg.diplomacy,
      },
    };
  }

  // ---------------------------------------------------------------- Unified Interconnect Snapshot
  function computeInterconnect(s) {
    ensureInterconnect(s);
    var firmware = getFirmwareMasteryBonuses(s);
    var crew = totalSubMetaBonus(s);
    var dome = computeDomeOutputs(s);
    var exped = computeExpedOutputs(s);
    var chambers = computeChamberOutputs(s);
    var armory = computeArmoryOutputs(s);
    var charges = getInterceptChargeBonuses(s);
    var milestones = computeCrossMilestones(s);
    var mb = milestones.bonuses;

    return {
      firmware: firmware,
      crew: crew,
      dome: dome,
      exped: exped,
      chambers: chambers,
      armory: armory,
      charges: charges,
      milestones: milestones,
      combined: {
        allYieldMul: crew.allYieldMul * mb.allOutputMul * firmware.breadthMul,
        combatMul: crew.combatMul * armory.combatMul * firmware.dmg * mb.combatMul,
        subXpMul: dome.subXpMul * crew.subXpSynergy * firmware.globalXp * mb.globalXpMul,
        expedSpeedMul: dome.expedSpeedMul * firmware.expedSpeed,
        chamberResidueMul: dome.chamberResidueMul * firmware.chamberSpeed,
        diplomacyGainMul: dome.diplomacyGainMul * mb.diplomacyMul,
        interceptChargeSpeedMul: exped.interceptChargeSpeedMul * firmware.chargeSpeed * mb.chargeSpeedMul,
        dropshipVetXpMul: exped.dropshipVetXpMul * firmware.globalXp,
        surveySpeedMul: exped.surveySpeedMul,
        armoryRarityMul: exped.armoryRarityMul * firmware.armoryLuck * mb.armoryLuckMul,
        rollbackDpMul: exped.rollbackDpMul * crew.dpGainMul * mb.dpGainMul,
        workshopTierAccel: chambers.workshopTierAccel * firmware.workshopAccel * mb.workshopAccelMul,
        effectiveWsTier: chambers.effectiveWsTier,
        researchSpeedMul: chambers.researchSpeedMul * firmware.researchSpeed * mb.researchSpeedMul,
        stripSpeedMul: chambers.stripSpeedMul * firmware.stripSpeed,
        armoryEnhanceMul: chambers.armoryEnhanceMul,
        lanternSignalMul: charges.lanternSignalMul * firmware.signal,
        alienCounterDmgMul: charges.alienCounterDmgMul,
        pipelineOutputMul: charges.pipelineOutputMul * mb.allOutputMul,
      },
    };
  }

  // ---------------------------------------------------------------- Ruling 255 Frontier Balance Calibrator
  // Harmonized compound scaling across Depth 1..50+ with stable ~4-12s on-tier TTK and strictly finite math at Lv.300+.
  var FRONTIER_BASE_PLAYER_DPS = 100;
  var FRONTIER_BASE_ENEMY_HP = 720;   // Depth 1 on-tier TTK = 7.2s (dead center of 4-12s golden band)
  var FRONTIER_BASE_ENEMY_DMG = 28;
  var FRONTIER_PLAYER_GROWTH = 1.24;
  var FRONTIER_HP_GROWTH = 1.245;     // Gentle +0.4% tension per depth => Depth 1: 7.2s, Depth 25: 7.9s, Depth 50: 8.8s
  var FRONTIER_DMG_GROWTH = 1.225;
  var FRONTIER_LOOT_GROWTH = 1.26;
  var FRONTIER_XP_GROWTH = 1.20;
  var TTK_MIN_SEC = 4;
  var TTK_MAX_SEC = 12;

  function frontierScale(depth) {
    var d = Math.max(1, safeNum(depth, 1));
    var idx = d - 1;
    var expectedPlayerPower = FRONTIER_BASE_PLAYER_DPS * softPow(FRONTIER_PLAYER_GROWTH, idx, 60, 1.08);
    var enemyHp = FRONTIER_BASE_ENEMY_HP * softPow(FRONTIER_HP_GROWTH, idx, 60, 1.0815);
    var enemyDmg = FRONTIER_BASE_ENEMY_DMG * softPow(FRONTIER_DMG_GROWTH, idx, 60, 1.075);
    var lootMul = softPow(FRONTIER_LOOT_GROWTH, idx, 60, 1.085);
    var xpMul = softPow(FRONTIER_XP_GROWTH, idx, 60, 1.07);
    var armorRating = Math.round(10 * (1 + 0.14 * Math.min(idx, 60) + 0.04 * Math.max(0, Math.min(idx - 60, 240))));

    return {
      depth: d,
      expectedPlayerPower: expectedPlayerPower,
      enemyHp: enemyHp,
      enemyDmg: enemyDmg,
      hpMul: enemyHp / FRONTIER_BASE_ENEMY_HP,
      dmgMul: enemyDmg / FRONTIER_BASE_ENEMY_DMG,
      lootMul: lootMul,
      xpMul: xpMul,
      armorRating: armorRating,
      onTierTtkSec: enemyHp / expectedPlayerPower,
      finite: Number.isFinite(expectedPlayerPower) && Number.isFinite(enemyHp) && Number.isFinite(enemyDmg) && Number.isFinite(lootMul),
    };
  }

  function onTierTtkCheck(playerPower, depth) {
    var scale = frontierScale(depth);
    var effPower = (playerPower == null || playerPower === '')
      ? scale.expectedPlayerPower
      : Math.max(1e-9, safeNum(playerPower, scale.expectedPlayerPower));
    var ttkSec = scale.enemyHp / effPower;
    var inBand = Number.isFinite(ttkSec) && ttkSec >= TTK_MIN_SEC && ttkSec <= TTK_MAX_SEC;
    var band = !Number.isFinite(ttkSec) ? 'invalid'
      : ttkSec < TTK_MIN_SEC ? 'fast'
      : ttkSec > TTK_MAX_SEC ? 'slow'
      : 'optimal';
    return {
      depth: scale.depth,
      playerPower: effPower,
      expectedPlayerPower: scale.expectedPlayerPower,
      powerRatio: effPower / scale.expectedPlayerPower,
      enemyHp: scale.enemyHp,
      ttkSec: ttkSec,
      inBand: inBand,
      band: band,
      targetMinTtk: TTK_MIN_SEC,
      targetMaxTtk: TTK_MAX_SEC,
      finite: scale.finite && Number.isFinite(ttkSec),
    };
  }

  return {
    // Constants
    FIRMWARE_IDS: FIRMWARE_IDS,
    FIRMWARE_MASTERY: FIRMWARE_MASTERY,
    SUB_IDS: SUB_IDS,
    SLOT_IDS: SLOT_IDS,
    CREW_LOADOUT_PRESETS: CREW_LOADOUT_PRESETS,
    CREW_LOADOUT_ORDER: CREW_LOADOUT_ORDER,
    ARMORY_GRADES: ARMORY_GRADES,
    PITY_THRESHOLDS: PITY_THRESHOLDS,
    INTERCEPT_CHARGE_INTERVAL: INTERCEPT_CHARGE_INTERVAL,
    INTERCEPT_CHARGE_TARGETS: INTERCEPT_CHARGE_TARGETS,
    CROSS_MILESTONES: CROSS_MILESTONES,
    SYSTEM_IDS: SYSTEM_IDS,
    SYSTEM_GRAPH: SYSTEM_GRAPH,
    CLOSED_LOOP_EDGES: CLOSED_LOOP_EDGES,

    // Normalization
    ensureInterconnect: ensureInterconnect,

    // Firmware Mastery
    firmwareMasteryNeed: firmwareMasteryNeed,
    getFirmwareCatchUpMul: getFirmwareCatchUpMul,
    grantFirmwareMasteryXp: grantFirmwareMasteryXp,
    getFirmwareMasteryBonuses: getFirmwareMasteryBonuses,

    // Crew Level & 3 One-Tap Loadouts
    totalSubLevel: totalSubLevel,
    totalSubMetaBonus: totalSubMetaBonus,
    saveCrewLoadout: saveCrewLoadout,
    applyCrewLoadout: applyCrewLoadout,

    // Closed-Loop Outputs
    computeDomeOutputs: computeDomeOutputs,
    computeExpedOutputs: computeExpedOutputs,
    computeChamberOutputs: computeChamberOutputs,
    computeArmoryOutputs: computeArmoryOutputs,
    computeInterconnect: computeInterconnect,

    // Armory Enhancement & Pity
    armoryMasteryNeed: armoryMasteryNeed,
    scrapToArmoryMastery: scrapToArmoryMastery,
    rollWithPity: rollWithPity,

    // Intercept Timed Signal Charges
    maxInterceptCharges: maxInterceptCharges,
    interceptChargeSpeed: interceptChargeSpeed,
    tickInterceptCharges: tickInterceptCharges,
    spendInterceptCharge: spendInterceptCharge,
    getInterceptChargeBonuses: getInterceptChargeBonuses,

    // Service Record Cross-Milestones & Dependency Graph
    computeCrossMilestones: computeCrossMilestones,
    systemLinks: systemLinks,
    validateClosedLoopGraph: validateClosedLoopGraph,

    // Ruling 255 Frontier Balance Calibrator
    frontierScale: frontierScale,
    onTierTtkCheck: onTierTtkCheck,
    softPow: softPow,
  };
});
