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
  // ---------------------------------------------------------------- Firmware 2.0 (1.1.2): the ONE table for every firmware
  // The save ids never change (logistics is shown as Refinery, sigint as Survey). The sim's BUILDS, the Dual-Core list, the picker and
  // every sentence with a number in it are made from this table, so none of them can say something else than the game does.
  //   mul, add  what the firmware of the run does, at full strength (a Dual-Core second firmware gets 60% of it)
  //   rule      a part that only the run's own firmware has, never a second one
  //   slope     what one level of Mastery adds while this firmware runs
  //   prizes    what the account gets for good when its Mastery first reaches a level, whatever runs later: mul, add or rule
  //   icon      the picture ui.js draws (its ico())
  //   gate      hidden on the Rollback screen until the player has used what it is about
  //   since     a firmware younger than 1.1.2: an older save hears about it when it opens, like everyone else
  var FW_TIERS = [5, 10, 25, 50];
  var FIRMWARE = {
    baseline: {
      id: 'baseline', name: 'Standard', icon: 'cyan', tag: 'No specialty',
      line: 'A little more of everything.', job: 'do a bit of everything',
      mul: [['alloy', 1.08], ['power', 1.08], ['dmg', 1.08], ['hp', 1.08]], add: [],
      slope: { per: 0.004, keys: ['dmg', 'hp'] },
      prizes: [
        { at: 5, text: '+3% Alloy and Power on every run', mul: [['alloy', 1.03], ['power', 1.03]] },
        { at: 10, text: '+3% squad HP on every run', mul: [['hp', 1.03]] },
        { at: 25, text: '+1% Rollback XP from every run', rule: { rbXp: 0.01 } },
        { at: 50, text: 'every run starts with the Ore Smelter at Lv 5', rule: { smelterLv: 5 } },
      ],
    },
    logistics: {
      id: 'logistics', name: 'Refinery', icon: 'alloy', tag: 'Economy',
      line: 'More Alloy and Power. Troops and Haulers are made faster.', job: 'fill the yard and outbuild them',
      mul: [['alloy', 1.25], ['power', 1.25], ['build', 1.15], ['fuel', 1.20]], add: [],
      slope: { per: 0.005, keys: ['alloy', 'power'] },
      prizes: [
        { at: 5, text: '+3% Alloy and Power on every run', mul: [['alloy', 1.03], ['power', 1.03]] },
        { at: 10, text: '+10% to every fuel boost on every run', mul: [['fuel', 1.10]] },
        { at: 25, text: 'Haulers are built 10% faster on every run', mul: [['haulerBuild', 1.10]] },
        { at: 50, text: '2 more Haulers at the start of every run', rule: { startHaulers: 2 } },
      ],
    },
    siege: {
      id: 'siege', name: 'Siege', icon: 'strike', tag: 'Ground push',
      line: 'Structures take more. Breakers hit harder.', job: 'crack structures',
      mul: [['dmg', 1.15], ['breaker', 1.25], ['struct', 1.30]], add: [],
      slope: { per: 0.004, keys: ['struct'] },
      prizes: [
        { at: 5, text: '+3% squad damage on every run', mul: [['dmg', 1.03]] },
        { at: 10, text: '+5% squad damage against structures on every run', mul: [['struct', 1.05]] },
        { at: 25, text: '+5% Breaker damage on every run', mul: [['breaker', 1.05]] },
        { at: 50, text: 'the Dropships you start a run with have 2 veteran stars', rule: { startVets: 2 } },
      ],
    },
    choir: {
      id: 'choir', name: 'Choir', icon: 'mast', tag: 'Lantern casts',
      line: 'The Lantern fills faster. Broadcasts cost less, and Spike and Barrage hit harder.', job: 'win with the Lantern',
      mul: [['signal', 1.50], ['bcCost', 0.75], ['bcDmg', 1.50]], add: [['signalCap', 4]],   // 1.2.0, first measured with a player who casts: it was no stronger than Standard (0.99), now 1.13; Siege 1.19
      slope: { per: 0.004, keys: ['signal'] },
      prizes: [
        { at: 5, text: '+3% Lantern charging on every run', mul: [['signal', 1.03]] },
        { at: 10, text: '+1 maximum Signal on every run', add: [['signalCap', 1]] },
        { at: 25, text: 'Spike costs 1 less Signal on every run', add: [['spikeCut', 1]] },
        { at: 50, text: 'the first broadcast of every raid is free', rule: { freeCast: 1 } },
      ],
    },
    swarm: {
      id: 'swarm', name: 'Swarm', icon: 'scrapper', tag: 'Breakers and Wisps',
      line: 'Breakers and Wisps are cheaper and train faster. EMP hits harder.', job: 'flood them with Breakers and Wisps',
      mul: [['cost_scrapper', 0.75], ['cost_wisp', 0.60], ['train_scrapper', 0.70], ['train_wisp', 0.70], ['dmg_emp', 1.30]], add: [],
      slope: { per: 0.004, keys: ['dmg_emp'] },
      prizes: [
        { at: 5, text: '+3% EMP damage on every run', mul: [['dmg_emp', 1.03]] },
        { at: 10, text: 'Wisps cost 10% less on every run', mul: [['cost_wisp', 0.90]] },
        { at: 25, text: 'Breakers cost 10% less on every run', mul: [['cost_scrapper', 0.90]] },
        { at: 50, text: 'Redaction Flak hurts your Wisps a quarter less on every run', rule: { wispFlak: 0.75 } },
      ],
      gate: { text: 'train a Wisp', why: 'you have Wisps now',
        open: function (s) { return safePos(s.built && s.built.wisp) > 0 || safePos(s.research && s.research.unlock_wisp) > 0; } },
    },
    sigint: {
      id: 'sigint', name: 'Survey', icon: 'data', tag: 'Recon and Data',
      line: 'More Data. Recon flights are shorter and bring back more.', job: 'send flights and bank Data',
      mul: [['data', 1.35], ['reconTime', 0.80], ['recon', 1.25]], add: [], rule: { overwriteCopy: 1 }, ruleText: '+1 Intercept from every base you overwrite',
      slope: { per: 0.005, keys: ['data'] },
      prizes: [
        { at: 5, text: '+3% Data on every run', mul: [['data', 1.03]] },
        { at: 10, text: '+10% Recon rewards on every run', mul: [['recon', 1.10]] },
        { at: 25, text: '1 Decode Charge from every Rollback', rule: { rollbackCharge: 1 } },
        { at: 50, text: '+1 Intercept from every Expedition', rule: { expedCopy: 1 } },
      ],
      gate: { text: 'send a Recon flight or an Expedition', why: 'you have sent crews out to look',
        open: function (s) { return safePos(s.life && s.life.recon) > 0 || safePos(s.life && s.life.expeditions) > 0; } },
    },
    cultivar: {
      id: 'cultivar', name: 'Cultivar', icon: 'leaf', tag: 'The Dome', since: '1.2.0',
      line: 'The Dome grows faster and its strains give more.', job: 'keep every bed in the Dome planted',
      empty: 'An empty Dome is a quiet run.',   // said on the card while a bed stands empty
      mul: [['domeGrow', 1.50], ['domeYield', 1.50], ['strain', 1.25]], add: [],
      slope: { per: 0.004, keys: ['domeGrow'] },
      prizes: [
        { at: 5, text: '+3% Dome growth on every run', mul: [['domeGrow', 1.03]] },
        { at: 10, text: 'each Genome point gives 1.2% instead of 1% on every run', rule: { genomePer: 0.002 } },
        { at: 25, text: '+5% Biomass on every run', mul: [['domeYield', 1.05]] },
        { at: 50, text: '+5% to strain bonuses on every run', mul: [['strain', 1.05]] },
      ],
      gate: { text: 'build the Dome', why: 'the Dome stands',
        open: function (s) { return safePos(s.life && s.life.harvests) > 0 || !!(s.baseLayout && s.baseLayout.dome && s.baseLayout.dome.status === 'built'); } },
    },
    // ---- Redlines (1.2.0): one verb goes dark and another gets much stronger. They stand in a second row, run only as the first firmware, never
    // with a Trial and never as the Dual-Core second, and are never recommended.
    //   parent, need  the core firmware and the Mastery it takes, the full Rollbacks, and the verb that must have been used once
    //   dark          what this run goes without: units, casts (the Lantern in raids), ships (how many Dropships fly), air (levels the flying one gains)
    //   loss          what the card leads with, in the warning color
    glass: {
      id: 'glass', name: 'Glass Doctrine', icon: 'power', tag: 'Redline', since: '1.2.0', redline: true, parent: 'choir',
      need: { level: 10, rollbacks: 3, text: 'Cast Barrage once', open: function (s) { return safePos(s.bcUsed && s.bcUsed.wave) > 0; } },
      dark: { units: ['bulwark', 'howitzer'] },
      loss: 'No Bulwarks and no Howitzers: you cannot train them, and none of them fly.',
      line: 'Broadcasts are cheap, and Spike and Barrage hit far harder.', job: 'break bases from above', why: 'you have mastered Choir and cast Barrage',
      mul: [['bcDmg', 2.00], ['bcCost', 0.50], ['bcStep', 0.50], ['signal', 1.50]], add: [],
      slope: { per: 0.003, keys: ['bcDmg'] },
      prizes: [
        { at: 5, text: '+5% Spike and Barrage damage on every run', mul: [['bcDmg', 1.05]] },
        { at: 10, text: 'broadcasts cost 5% less Signal on every run', rule: { bcBack: 0.05 } },
        { at: 25, text: '+1 maximum Signal on every run', add: [['signalCap', 1]] },
        { at: 50, text: 'the first Spike of a raid is free when it destroys a structure', rule: { spikeFree: 1 } },
      ],
    },
    deadair: {
      id: 'deadair', name: 'Dead Air', icon: 'howitzer', tag: 'Redline', since: '1.2.0', redline: true, parent: 'siege',
      need: { level: 10, rollbacks: 3, text: 'Research the Bulwark or the Howitzer',
        open: function (s) { return ['bulwark', 'howitzer'].some(function (u) { return safePos(s.built && s.built[u]) > 0; }) || safePos(s.research && s.research.unlock_bul) > 0 || safePos(s.research && s.research.unlock_how) > 0; } },
      dark: { casts: true, ships: 1, air: 2 },
      loss: 'No broadcasts in raids, and only one Dropship flies. The others wait on the strip, safe.',
      keeps: 'The Lantern still defends your base.',
      line: 'Bulwarks and Howitzers train fast and hit far harder.', job: 'win with one heavy Dropship', why: 'you have mastered Siege and know the heavy troops',
      mul: [['heavyDmg', 1.80], ['train_bulwark', 1 / 3], ['train_howitzer', 1 / 3]], add: [], ruleText: 'Your one Dropship counts as 2 levels higher, up to Lv.8, and fights with the strength of the whole fleet',   // Lv.8: MAX_SHIP_LVL in sim.js
      slope: { per: 0.003, keys: ['heavyDmg'] },
      prizes: [
        { at: 5, text: '+3% squad HP on every run', mul: [['hp', 1.03]] },
        { at: 10, text: '+5% Bulwark and Howitzer HP on every run', mul: [['heavyHp', 1.05]] },
        { at: 25, text: '+10% raid loot on every run', mul: [['loot', 1.10]] },
        { at: 50, text: 'a Dropship benched by Dead Air earns a veteran star for every second clean win', rule: { benchVet: 0.5 } },
      ],
    },
  };
  var FIRMWARE_IDS = Object.keys(FIRMWARE);
  var CORE_IDS = FIRMWARE_IDS.filter(function (id) { return !FIRMWARE[id].redline; }), REDLINE_IDS = FIRMWARE_IDS.filter(function (id) { return FIRMWARE[id].redline; });
  var ALL_PRIZES = [];   // every prize of the table in one list, in its order
  FIRMWARE_IDS.forEach(function (id) { FIRMWARE[id].prizes.forEach(function (p) { p.id = id; p.name = FIRMWARE[id].name; ALL_PRIZES.push(p); }); });
  // the same words for the same number everywhere: [how it is said, what it is]
  var FW_WORDS = {
    alloy: ['more', 'Alloy'], power: ['more', 'Power'], data: ['more', 'Data'], dmg: ['more', 'squad damage'], hp: ['more', 'squad HP'],
    build: ['more', 'training speed, Haulers too'], fuel: ['fuel', 'every fuel boost'], breaker: ['more', 'Breaker damage'],
    struct: ['more', 'squad damage against structures'], signal: ['more', 'Lantern charging'], bcDmg: ['more', 'Spike and Barrage damage'],
    dmg_emp: ['more', 'EMP damage'], recon: ['more', 'Recon rewards'], bcCost: ['cast', ''], reconTime: ['short', ''],
    cost_scrapper: ['cost', 'Breakers'], cost_wisp: ['cost', 'Wisps'], train_scrapper: ['train', 'Breakers'], train_wisp: ['train', 'Wisps'],
    signalCap: ['cap', 'maximum Signal'], haulerBuild: ['more', 'Hauler build speed'], salvage: ['more', 'Salvage'],
    researchSpeed: ['more', 'research speed'], armoryLuck: ['more', 'Armory luck'],
    domeGrow: ['more', 'Dome growth'], domeYield: ['more', 'Biomass'], strain: ['fuel', 'every strain bonus'],
    heavyDmg: ['more', 'Bulwark and Howitzer damage in raids'], heavyHp: ['more', 'Bulwark and Howitzer HP'], loot: ['more', 'raid loot'],
    train_bulwark: ['train', 'Bulwarks'], train_howitzer: ['train', 'Howitzers'],
  };   // bcStep has no words: it is the other half of "Broadcasts cost 50% less" (each further use of a broadcast in a raid costs more, and that part is halved too)
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function pctText(x) { return String(Math.round(x * 1000) / 10); }
  // [['alloy', 1.25], ['power', 1.25]] -> ['+25% Alloy and Power']: neighbors that say the same number in the same way share a sentence
  function firmwareWords(mul, add) {
    var out = [], rows = (mul || []).map(function (r) { return [r[0], r[1], 0]; }).concat((add || []).map(function (r) { return [r[0], r[1], 1]; }));
    for (var i = 0; i < rows.length; i++) {
      var w = FW_WORDS[rows[i][0]], names = [];
      if (!w) continue;
      var j = i;
      for (; j < rows.length; j++) { var w2 = FW_WORDS[rows[j][0]]; if (!w2 || w2[0] !== w[0] || rows[j][1] !== rows[i][1] || rows[j][2] !== rows[i][2]) break; names.push(w2[1]); }
      var v = rows[i][1], up = pctText(v - 1), down = pctText(1 - v), who = andList(names);
      out.push(w[0] === 'more' ? '+' + up + '% ' + who : w[0] === 'fuel' ? '+' + up + '% to ' + who : w[0] === 'cast' ? 'Broadcasts cost ' + down + '% less Signal'
        : w[0] === 'short' ? 'Recon flights are ' + down + '% shorter' : w[0] === 'cost' ? who + ' cost ' + down + '% less' : w[0] === 'train' ? who + ' train in ' + (v === 1 / 3 ? 'a third of the time' : down + '% less time') : '+' + v + ' ' + who);
      i = j - 1;
    }
    return out;
  }
  var FW_SECOND = 0.6;   // the Dual-Core Firmware law: how much of its effect a second firmware gives
  function firmwareAt(id, share) {
    var F = FIRMWARE[id], k = share == null ? 1 : share;
    if (!F) return { mul: [], add: [] };
    return { mul: F.mul.map(function (r) { return [r[0], k === 1 ? r[1] : 1 + k * (r[1] - 1)]; }), add: F.add.map(function (r) { return [r[0], k === 1 ? r[1] : Math.round(k * r[1])]; }) };
  }
  // what the card of a firmware says, in full: every number it changes this run
  function firmwareEffects(id, share) {
    var F = FIRMWARE[id]; if (!F) return [];
    var a = firmwareAt(id, share), out = firmwareWords(a.mul, a.add);
    if (F.ruleText && (share == null || share === 1)) out.push(F.ruleText);
    return out;
  }
  function firmwareDesc(id) { return firmwareEffects(id).map(function (t) { return t + '.'; }).join(' '); }

  // What a level of Mastery paid the whole account up to 1.1.1. Nothing pays this any more: the milestones above replaced it. It stays here for one
  // thing, counting once what an older save was getting, so that no total of that save goes down (migrateFirmware). The old table also named Crew XP,
  // Chamber, Workshop, Strip, Expedition and Intercept Charge speed: the sim never read those (wave5_bridge.js rates()), so there is nothing to keep.
  var FW_OLD_PER = {
    baseline: { alloy: 0.02, power: 0.02 },
    siege: { dmg: 0.04 },
    logistics: { alloy: 0.04, power: 0.04 },
    swarm: { build: 0.03 },
    choir: { signal: 0.04 },
    sigint: { data: 0.05, researchSpeed: 0.04, armoryLuck: 0.04 },
  };
  var FW_ECON = ['alloy', 'power', 'data', 'salvage'];
  var FW_KEPT = ['alloy', 'power', 'data', 'salvage', 'dmg', 'build', 'signal', 'researchSpeed', 'armoryLuck'];
  var FW_STATS = FW_KEPT.concat(['globalXp', 'chamberSpeed', 'workshopAccel', 'stripSpeed', 'expedSpeed']);   // what computeInterconnect multiplies with
  var FW_KEEP_OLD = true;   // false: an older save gets the milestones and nothing of what its levels paid before

  var SUB_IDS = ['quartermaster', 'forgemaster', 'vanguard', 'lookout', 'archivist', 'cantor'];
  var SLOT_IDS = ['extraction', 'foundry', 'strike', 'recon', 'research', 'lantern'];

  // Three One-Tap Crew Loadout Presets
  var CREW_LOADOUT_PRESETS = {
    combat: {
      id: 'combat',
      name: 'Combat Push',
      icon: 'strike',
      desc: 'Maximizes Strike damage, Lantern charging, and Dropship training throughput for pushing frontier walls.',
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
      reward: { allOutput: 0.08 },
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
      desc: 'Bring 3 different Firmwares to Mastery Lv.5, complete 2 Rollbacks, and reach Total Crew Level 15.',
      check: function (s) {
        var bm = s && s.buildMastery || {};
        var mastered = 0;
        for (var i = 0; i < FIRMWARE_IDS.length; i++) {
          var entry = bm[FIRMWARE_IDS[i]];
          var lv = typeof entry === 'number' ? entry : safePos(entry && entry.lvl);
          if (lv >= FW_TIERS[0]) mastered++;
        }
        return mastered >= 3 && safePos(s && s.rollbacks) >= 2 && totalSubLevel(s) >= 15;
      },
      reward: {},   // 1.2.0: it named Crew XP and Doctrine Points that nothing ever paid or showed; the milestone stays in the save and promises nothing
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

    // Expeditions outputs
    { from: 'exped', to: 'intercepts', label: 'Intercepts brought back',  stat: 'interceptDrops' },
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
    { from: 'intercepts', to: 'fleet',    label: 'Decoded Combat Bonuses', stat: 'interceptDecode' },
    { from: 'intercepts', to: 'pipeline', label: 'Decoded Output Bonuses', stat: 'interceptDecode' },
    { from: 'intercepts', to: 'galaxy',   label: 'Alien Intel',            stat: 'interceptDecode' },

    // Firmware outputs (3): what the run's firmware and the account milestones change
    { from: 'firmware', to: 'pipeline',   label: 'Alloy, Power, Data & Fuel Boosts', stat: 'firmwareOutput' },
    { from: 'firmware', to: 'fleet',      label: 'Squad Damage, HP & Troop Costs',   stat: 'firmwareCombat' },
    { from: 'firmware', to: 'intercepts', label: 'Survey: Extra Intercepts',         stat: 'firmwareIntercepts' },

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
    ensureFirmware(s);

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

    // 4. Intercept Signal Charges: nothing earns, spends or shows them (taken out in 1.2.0). The fields stay, so a save keeps the shape it had.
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

  // ---------------------------------------------------------------- 1. Firmware: Mastery, milestones, gates
  function fwLevel(s, id) { var e = s && s.buildMastery && s.buildMastery[id]; return Math.max(0, Math.floor(safePos(typeof e === 'number' ? e : e && e.lvl))); }
  function fwTier(lvl) { var t = 0; for (var i = 0; i < FW_TIERS.length; i++) if (lvl >= FW_TIERS[i]) t = FW_TIERS[i]; return t; }
  // s.fw, additive and kept through a Rollback: { v, ms: { id: highest milestone reached }, kept: { stat: factor }, open: { id: 1 }, opened: [ids to announce], news }
  // Made once for a save from before 1.1.2. Its Mastery becomes the higher of the two levels it had (never their sum), XP and the count of Rollbacks stay as they
  // were, the milestones its levels already reach are its own at once, and what the old levels paid stays as a fixed factor that never grows again.
  var FW_VERSION = 2;
  function ensureFirmware(s) {
    var fw = s.fw, i, id, c = s.endgame && s.endgame.carrier, sec = c && c.secondaryFirmware, cleared = null;
    // a Dual-Core slot that names nothing we know, or a Redline (never a second firmware), is emptied before anything counts it as used
    if (sec && (!FIRMWARE[sec] || FIRMWARE[sec].redline)) { c.secondaryFirmware = null; cleared = FIRMWARE[sec] ? FIRMWARE[sec].name : String(sec).slice(0, 24); }
    if (!fw || typeof fw !== 'object' || Array.isArray(fw) || fw.v !== FW_VERSION) fw = migrateFirmware(s);
    if (cleared) fw.news = Object.assign({ earned: [], kept: false }, fw.news, { cleared: cleared, redline: !!FIRMWARE[sec] });
    if (!fw.ms || typeof fw.ms !== 'object') fw.ms = {};
    if (!fw.kept || typeof fw.kept !== 'object') fw.kept = {};
    if (!fw.open || typeof fw.open !== 'object') fw.open = {};
    if (!Array.isArray(fw.opened)) fw.opened = [];
    for (i = 0; i < FIRMWARE_IDS.length; i++) {
      id = FIRMWARE_IDS[i];
      var at = fwTier(fwLevel(s, id)), F = FIRMWARE[id];
      if (at > safePos(fw.ms[id])) fw.ms[id] = at;
      if ((F.gate || F.need) && !fw.open[id] && (firmwareUsed(s, id) || (F.gate ? F.gate.open(s) : redlineNeeds(s, id).every(function (n) { return n.on; })))) { fw.open[id] = 1; fw.opened.push(id); }
    }
    return fw;
  }
  // what a Redline asks for before it opens, each with how far this player is: [{ text, have, on }]
  function redlineNeeds(s, id) {
    var F = FIRMWARE[id], N = F && F.need; if (!N) return [];
    var lv = fwLevel(s, F.parent), rb = Math.floor(safePos(s.rollbacks)), used = !!N.open(s);
    return [
      { text: FIRMWARE[F.parent].name + ' Mastery Lv ' + N.level, have: lv < N.level ? 'Lv ' + lv + ' now' : '', on: lv >= N.level },
      { text: N.rollbacks + ' full Rollbacks', have: rb < N.rollbacks ? rb + ' so far' : '', on: rb >= N.rollbacks },
      { text: N.text, have: '', on: used },
    ];
  }
  // a Redline is not mentioned at all before its parent has half of the Mastery it asks for
  function redlineShown(s, id) { var F = FIRMWARE[id]; return !!(s.fw && s.fw.open && s.fw.open[id]) || fwLevel(s, F.parent) >= F.need.level / 2; }
  // a firmware the player has put anything into never hides
  function firmwareUsed(s, id) {
    var e = s.buildMastery && s.buildMastery[id], c = s.endgame && s.endgame.carrier;
    return fwLevel(s, id) > 0 || safePos(e && e.xp) > 0 || safePos(s.fwLvl && s.fwLvl[id]) > 0 || s.build === id || !!(c && c.secondaryFirmware === id);
  }
  function migrateFirmware(s) {
    var fw = s.fw = { v: FW_VERSION, ms: {}, kept: {}, open: {}, opened: [], news: null }, earned = [], i, k, id, old = {}, count = 0;
    for (k = 0; k < FW_KEPT.length; k++) old[FW_KEPT[k]] = 1;
    for (i = 0; i < FIRMWARE_IDS.length; i++) {
      id = FIRMWARE_IDS[i];
      var lv = fwLevel(s, id), e = s.buildMastery && s.buildMastery[id], best = Math.max(lv, Math.floor(safePos(s.fwLvl && s.fwLvl[id])));
      if (lv > 0) { count++; for (k in FW_OLD_PER[id]) old[k] += softLogScale(lv, FW_OLD_PER[id][k], 80); }
      if (e && typeof e === 'object') e.lvl = best;
      fw.ms[id] = fwTier(best);
      for (k = 0; k < FW_TIERS.length; k++) if (best >= FW_TIERS[k]) earned.push([id, FW_TIERS[k]]);
      if (FIRMWARE[id].gate && !FIRMWARE[id].since && (firmwareUsed(s, id) || FIRMWARE[id].gate.open(s))) fw.open[id] = 1;   // silently: this player has known it all along
    }
    for (k = 0; k < FW_ECON.length; k++) old[FW_ECON[k]] *= 1 + count * 0.05;   // what each firmware touched once used to add to the four resources
    if (FW_KEEP_OLD) {
      var now = accountMuls(s), wide = breadthOf(s);
      for (k in old) { var had = old[k] / ((now[k] || 1) * (FW_ECON.indexOf(k) >= 0 ? wide : 1)); if (had > 1.0005) fw.kept[k] = Math.round(had * 1e4) / 1e4; }
    }
    if (earned.length) fw.news = { earned: earned, kept: Object.keys(fw.kept).length > 0, cleared: null };
    return fw;
  }
  // the prizes this account has, in the table's order: [{ id, name, at, text, mul, add, rule }]
  function claimedPrizes(s, list) {
    var ms = s && s.fw && s.fw.ms || {};
    return (list || ALL_PRIZES).filter(function (p) { return p.at <= (ms[p.id] || 0); });
  }
  function accountMuls(s, list) {
    var out = {};
    claimedPrizes(s, list).forEach(function (p) { (p.mul || []).forEach(function (r) { out[r[0]] = (out[r[0]] || 1) * r[1]; }); });
    return out;
  }
  // for the readers that run many times a second: the full repair only when the save has no firmware record yet
  function fwReady(s) { if (!(s.fw && s.fw.v === FW_VERSION && s.fw.ms && s.buildMastery)) ensureInterconnect(s); }
  // the milestones as rows for computeMods: [[key, factor, label]]
  function firmwareAccount(s) {
    fwReady(s);
    var mul = [], add = [];
    claimedPrizes(s).forEach(function (p) {
      var label = 'Mastery: ' + p.name + ' Lv ' + p.at;
      (p.mul || []).forEach(function (r) { mul.push([r[0], r[1], label]); });
      (p.add || []).forEach(function (r) { add.push([r[0], r[1], label]); });
    });
    return { mul: mul, add: add };
  }
  // the sum of one rule over the prizes the account has (0 when it has none)
  function firmwareRule(s, name) {
    if (!s) return 0;
    fwReady(s);
    return claimedPrizes(s).reduce(function (a, p) { return a + safePos(p.rule && p.rule[name]); }, 0);
  }
  // A bigger share of its own milestone makes coming back to a firmware worth it: its slope grows with the milestone it has reached
  function firmwareSlope(s, id) {
    var F = FIRMWARE[id]; if (!F) return 1;
    var at = safePos(s && s.fw && s.fw.ms && s.fw.ms[id]), res = at >= 50 ? 1.75 : at >= 25 ? 1.5 : at >= 10 ? 1.25 : 1;
    return 1 + softLogScale(fwLevel(s, id), F.slope.per * res, 80);
  }
  // The first life has no firmware yet: Standard starts with the first Rollback, so a first life takes as long as it did before 1.1.2
  function firmwareWaits(s) { return !!s && s.build === 'baseline' && !(safePos(s.rollbacks) > 0 || safePos(s.rbRank) > 0); }
  // What a firmware does in this run: its own rows, then what its Mastery adds. share 0.6 for a Dual-Core second firmware.
  function firmwareActive(s, id, share) {
    var F = FIRMWARE[id]; if (!F) return null;
    fwReady(s);
    if (id === s.build && firmwareWaits(s)) return { name: F.name, lvl: fwLevel(s, id), mul: [], add: [], slope: [] };
    var k = share == null ? 1 : share, a = firmwareAt(id, k), f = 1 + k * (firmwareSlope(s, id) - 1), lvl = fwLevel(s, id);
    return { name: F.name, lvl: lvl, mul: a.mul, add: a.add, slope: f > 1 ? F.slope.keys.map(function (key) { return [key, f]; }) : [] };
  }
  function firmwareSecond(s) {
    var c = s && s.endgame && s.endgame.carrier, id = c && c.secondaryFirmware;
    return id && id !== s.build && FIRMWARE[id] && !FIRMWARE[id].redline && c.unlockedLaws && c.unlockedLaws.dual_firmware ? id : null;
  }
  // One number of the firmwares on its own: for what is read before the sum of all effects exists (fuel boosts, and the Dome, whose strains
  // are themselves a part of that sum). This run's firmware with its Mastery, a second one at 60%, and the account's milestones.
  function firmwareMul(s, key) {
    if (!s || typeof s !== 'object') return 1;
    fwReady(s);
    var K = FW_BY_KEY[key]; if (!K) return 1;
    var f = 1, take = function (r) { if (r[0] === key) f *= r[1]; }, run = K.ids[s.build] ? firmwareActive(s, s.build) : null, sec = firmwareSecond(s), ms = s.fw.ms;
    if (run) { run.mul.forEach(take); run.slope.forEach(take); }
    if (sec && K.ids[sec]) { sec = firmwareActive(s, sec, FW_SECOND); sec.mul.forEach(take); sec.slope.forEach(take); }
    for (var i = 0; i < K.prizes.length; i++) if (K.prizes[i][0].at <= (ms[K.prizes[i][0].id] || 0)) f *= K.prizes[i][1];
    return f;
  }
  // number -> who touches it: { ids: { firmware: 1 }, prizes: [[prize, factor]] }. This is asked many times a second, mostly for a number nobody touches.
  var FW_BY_KEY = (function () {
    var out = {}, at = function (key) { return out[key] = out[key] || { ids: {}, prizes: [] }; };
    FIRMWARE_IDS.forEach(function (id) { var F = FIRMWARE[id]; (F.mul || []).forEach(function (r) { at(r[0]).ids[id] = 1; }); (F.slope.keys || []).forEach(function (key) { at(key).ids[id] = 1; }); });
    ALL_PRIZES.forEach(function (p) { (p.mul || []).forEach(function (r) { at(r[0]).prizes.push([p, r[1]]); }); });
    return out;
  })();
  function firmwareFuelMul(s) { return firmwareMul(s, 'fuel'); }
  // What this run's own firmware goes without (a Redline): { id, name, units, casts, ships, air } or null
  function firmwareDark(s) { var F = s && FIRMWARE[s.build]; return F && F.dark ? Object.assign({ id: F.id, name: F.name }, F.dark) : null; }
  function firmwareOpen(s, id) {
    var F = FIRMWARE[id]; if (!F) return false;
    if (!F.gate && !F.need) return true;
    ensureInterconnect(s);
    return !!s.fw.open[id];
  }
  function breadthOf(s) {
    var b = 0, ms = s && s.fw && s.fw.ms || {};
    for (var i = 0; i < FIRMWARE_IDS.length; i++) { var at = safePos(ms[FIRMWARE_IDS[i]]); b += FIRMWARE[FIRMWARE_IDS[i]].redline ? (at >= 10 ? 0.02 : 0) : (at >= 5 ? 0.02 : 0) + (at >= 25 ? 0.02 : 0); }
    return 1 + Math.min(0.2, b);   // a Redline adds its 2% once, at Lv 10
  }

  // XP from one level to the next. To Lv 10 as it always was. Above that it grew 22% a level, which only the free level of each Rollback ever climbed;
  // that level is gone, so from 10 to 25 a level asks 11% more than the one before and after that 5% more: about 70 hours of one firmware to Lv 25, 500 to Lv 50.
  function firmwareMasteryNeed(lvl) {
    var l = Math.max(0, Math.floor(safePos(lvl))), a = Math.min(l, 10);
    var raw = 100 * Math.pow(1.22, a) * (1 + 0.1 * a) * Math.pow(1.11, Math.max(0, Math.min(l, 25) - 10)) * Math.pow(1.05, Math.min(1000, Math.max(0, l - 25)));
    return Math.max(100, Math.round(raw));
  }

  function getFirmwareCatchUpMul(s, id) {
    ensureInterconnect(s);
    if (!FIRMWARE[id]) return 1;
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
    var fid = FIRMWARE[id] ? id : (FIRMWARE[s.build] ? s.build : 'baseline');
    var entry = s.buildMastery[fid], before = safePos(s.fw.ms[fid]);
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
    var reached = fwTier(entry.lvl), prizes = FIRMWARE[fid].prizes.filter(function (p) { return p.at > before && p.at <= reached; }).map(function (p) { return { at: p.at, text: p.text }; });
    if (reached > before) s.fw.ms[fid] = reached;
    return {
      id: fid,
      name: FIRMWARE[fid].name,
      prizes: prizes,   // milestones this step reached for the first time
      gained: gained,
      catchUpMul: catchUpMul,
      levelsGained: levelsGained,
      lvl: entry.lvl,
      xp: entry.xp,
      need: need,
    };
  }

  // what an older save keeps of the old percents per level, in words
  function firmwareKept(s) {
    ensureInterconnect(s);
    return firmwareWords(FW_KEPT.filter(function (k) { return s.fw.kept[k] > 1.0005; }).map(function (k) { return [k, s.fw.kept[k]]; }).sort(function (a, b) { return b[1] - a[1]; }));
  }
  // what baseXp would do to a firmware, without doing it: { lvl, xp, need, gained }
  function firmwareAfterXp(s, id, baseXp) {
    ensureInterconnect(s);
    var e = s.buildMastery[id] || {}, gained = safePos(baseXp) * getFirmwareCatchUpMul(s, id), lvl = fwLevel(s, id), xp = safePos(e.xp) + gained, n = 0;
    while (xp >= firmwareMasteryNeed(lvl) && n++ < 1000) { xp -= firmwareMasteryNeed(lvl); lvl++; }
    return { lvl: lvl, xp: xp, need: firmwareMasteryNeed(lvl), gained: gained };
  }

  // Account-wide factors outside computeMods' own rows: what an older save keeps (s.fw.kept), and the breadth of a collection.
  // The milestones themselves are rows of their own (firmwareAccount), so the ledgers can name them.
  function getFirmwareMasteryBonuses(s) {
    ensureInterconnect(s);
    var muls = {}, kept = s.fw.kept, totalMasteryLvl = 0, masteredCount = 0;
    for (var k = 0; k < FW_STATS.length; k++) muls[FW_STATS[k]] = clamp(safeNum(kept[FW_STATS[k]], 1) || 1, 1, 100);
    for (var i = 0; i < FIRMWARE_IDS.length; i++) {
      var lv = fwLevel(s, FIRMWARE_IDS[i]);
      totalMasteryLvl += lv;
      if (lv >= FW_TIERS[0]) masteredCount++;
    }
    muls.totalMasteryLvl = totalMasteryLvl;
    muls.masteredCount = masteredCount;
    muls.breadthMul = breadthOf(s);   // +2% for each firmware at Lv 5, +2% more at Lv 25, 20% at most
    return muls;
  }

  // Everything the Rollback screen says about firmware, as plain data
  function firmwareCards(s) {
    ensureInterconnect(s);
    var run = FIRMWARE[s.build] ? s.build : 'baseline', top = 'baseline', i, id;
    for (i = 0; i < FIRMWARE_IDS.length; i++) if (fwLevel(s, FIRMWARE_IDS[i]) > fwLevel(s, top)) top = FIRMWARE_IDS[i];
    var cards = [], redlines = [], locked = [], waits = firmwareWaits(s);
    for (i = 0; i < FIRMWARE_IDS.length; i++) {
      id = FIRMWARE_IDS[i]; var F = FIRMWARE[id];
      if (!firmwareOpen(s, id)) {
        if (F.redline) { if (redlineShown(s, id)) redlines.push({ id: id, name: F.name, icon: F.icon, tag: F.tag, loss: F.loss, keeps: F.keeps || '', line: F.line, effects: firmwareEffects(id), redline: true, open: false, parent: FIRMWARE[F.parent].name, needs: redlineNeeds(s, id) }); }
        else if (safePos(s.rollbacks) >= 3) locked.push({ id: id, name: F.name, text: F.gate.text });
        continue;
      }
      var lvl = fwLevel(s, id), xp = safePos(s.buildMastery[id].xp), need = firmwareMasteryNeed(lvl), up = getFirmwareCatchUpMul(s, id), at = safePos(s.fw.ms[id]);
      var next = F.prizes.filter(function (p) { return p.at > at; })[0] || null, away = next ? next.at - lvl : 0, gap = fwLevel(s, top) - lvl;
      var tried = lvl > 0 || safePos(s.fwLvl && s.fwLvl[id]) > 0;   // one never run says what it is for; its catch-up stands on a chip
      var why = next && away <= 3 ? 'next' : up > 2 && tried ? 'behind' : 'job';
      (F.redline ? redlines : cards).push({
        redline: !!F.redline, open: true, loss: F.loss || '', keeps: F.keeps || '', parent: F.parent ? FIRMWARE[F.parent].name : '', needs: [], empty: F.empty || '',
        id: id, name: F.name, icon: F.icon, tag: F.tag, line: F.line, effects: firmwareEffects(id), standard: id === 'baseline', running: id === run && !waits,
        lvl: lvl, xp: xp, need: need, frac: clamp(xp / need, 0, 1), catchUp: up, rollbacks: Math.floor(safePos(s.fwLvl && s.fwLvl[id])),
        slope: '+' + pctText(firmwareSlope(s, id) - 1) + '% ' + andList(F.slope.keys.map(function (k) { return FW_WORDS[k][1]; })), slopePct: firmwareSlope(s, id) - 1,
        next: next ? { at: next.at, text: next.text, away: away } : null, why: why,
        prizes: F.prizes.map(function (p) { return { at: p.at, text: p.text, on: p.at <= at }; }),
        say: why === 'next' ? 'Mastery Lv ' + next.at + ' is ' + away + (away === 1 ? ' level' : ' levels') + ' away: ' + next.text + '.'
          : why === 'behind' ? 'Behind ' + FIRMWARE[top].name + ' by ' + gap + '. Mastery fills ' + (Math.round(up * 10) / 10) + ' times as fast.' : 'This run: ' + F.job + '.',
      });
    }
    // at most one is recommended, never Standard and never a Redline (they are not in this list): a milestone within 2 levels, else the one that catches up fastest
    var pick = null;
    cards.forEach(function (c) { if (!c.standard && c.next && c.next.away <= 2 && (!pick || c.next.away < pick.next.away)) pick = c; });
    if (!pick) cards.forEach(function (c) { if (!c.standard && c.catchUp > 2 && (!pick || c.catchUp > pick.catchUp)) pick = c; });
    return { cards: cards, redlines: redlines, locked: locked, recommended: pick ? pick.id : null, run: run, waits: waits };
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

  // ---------------------------------------------------------------- 6. Service Record Cross-Milestones
  function computeCrossMilestones(s) {
    ensureInterconnect(s);
    var unlocked = s.crossMilestones.unlocked;
    var newlyUnlocked = [];
    var list = [];
    var agg = {
      allOutput: 0, combat: 0, globalXp: 0, dpGain: 0,
      armoryLuck: 0, researchSpeed: 0, workshopAccel: 0, diplomacy: 0,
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
    var milestones = computeCrossMilestones(s);
    var mb = milestones.bonuses;

    return {
      firmware: firmware,
      crew: crew,
      dome: dome,
      exped: exped,
      chambers: chambers,
      armory: armory,
      milestones: milestones,
      combined: {
        allYieldMul: crew.allYieldMul * mb.allOutputMul * firmware.breadthMul,
        combatMul: crew.combatMul * armory.combatMul * firmware.dmg * mb.combatMul,
        subXpMul: dome.subXpMul * crew.subXpSynergy * firmware.globalXp * mb.globalXpMul,
        expedSpeedMul: dome.expedSpeedMul * firmware.expedSpeed,
        chamberResidueMul: dome.chamberResidueMul * firmware.chamberSpeed,
        diplomacyGainMul: dome.diplomacyGainMul * mb.diplomacyMul,
        dropshipVetXpMul: exped.dropshipVetXpMul * firmware.globalXp,
        surveySpeedMul: exped.surveySpeedMul,
        armoryRarityMul: exped.armoryRarityMul * firmware.armoryLuck * mb.armoryLuckMul,
        rollbackDpMul: exped.rollbackDpMul * crew.dpGainMul * mb.dpGainMul,
        workshopTierAccel: chambers.workshopTierAccel * firmware.workshopAccel * mb.workshopAccelMul,
        effectiveWsTier: chambers.effectiveWsTier,
        researchSpeedMul: chambers.researchSpeedMul * firmware.researchSpeed * mb.researchSpeedMul,
        stripSpeedMul: chambers.stripSpeedMul * firmware.stripSpeed,
        armoryEnhanceMul: chambers.armoryEnhanceMul,
        lanternSignalMul: firmware.signal,
        pipelineOutputMul: mb.allOutputMul,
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
    FIRMWARE_CORE: CORE_IDS,
    FIRMWARE_REDLINES: REDLINE_IDS,
    FIRMWARE: FIRMWARE,
    FIRMWARE_TIERS: FW_TIERS,
    FIRMWARE_SECOND: FW_SECOND,
    SUB_IDS: SUB_IDS,
    SLOT_IDS: SLOT_IDS,
    CREW_LOADOUT_PRESETS: CREW_LOADOUT_PRESETS,
    CREW_LOADOUT_ORDER: CREW_LOADOUT_ORDER,
    ARMORY_GRADES: ARMORY_GRADES,
    PITY_THRESHOLDS: PITY_THRESHOLDS,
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
    firmwareAfterXp: firmwareAfterXp,
    firmwareKept: firmwareKept,
    firmwareActive: firmwareActive,
    firmwareWaits: firmwareWaits,
    firmwareSecond: firmwareSecond,
    firmwareAccount: firmwareAccount,
    firmwareRule: firmwareRule,
    firmwareFuelMul: firmwareFuelMul,
    firmwareMul: firmwareMul,
    firmwareDark: firmwareDark,
    firmwareOpen: firmwareOpen,
    firmwareEffects: firmwareEffects,
    firmwareDesc: firmwareDesc,
    firmwareCards: firmwareCards,
    firmwarePrizes: function (s) { ensureInterconnect(s); return claimedPrizes(s); },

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
