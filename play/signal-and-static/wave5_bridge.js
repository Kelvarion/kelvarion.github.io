// Signal and Static: Wave 5 composition bridge (SC Ruling 265, 22 Dec 2026).
// One fault-tolerant facade between sim.js / ui.js and the eight standalone Wave 5 modules plus the lore pack, so the
// wiring after Forward Command's merge is a handful of one-line hooks:
//   sim.js  : newState/load  -> SNS_WAVE5_BRIDGE.initWave5State(s)          (idempotent; also migrates an old save)
//             computeMods(s) -> SNS_WAVE5_BRIDGE.composeWave5Mods(s, mods)  (adds labelled, finite factors; returns mods)
//             the sim tick   -> SNS_WAVE5_BRIDGE.tickWave5(s, dt, opts)
//   ui.js   : getUiSnapshot(s), getInspectorLinkMeta(sysId), flavorFor(table, id), leadText(id)
// It reads each module's real API (interconnect.js, endgame.js, basedef_v2.js, hotdrop.js, flexcard.js, ui_theme_v2.js,
// sfx_comms.js) lazily from the page globals, from configure({...}) (tests, dependency injection) or, under Node, from
// require() next to this file. A missing or throwing module is skipped and reported in status().errors: the game never
// sees an exception from here. configure({ ENDGAME: false }) switches one module off (tests, safe mode). All state it owns is plain JSON under s.w5; the modules keep their own fields
// (s.buildMastery, s.crewLoadouts, s.armoryMastery, s.interceptCharges, s.crossMilestones, s.endgame, s.basedef, s.hotDrop).
// s.lore (the Wave 1 story list) and s.archive are NOT touched here except through opts.unlockArchive.
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.SNS_WAVE5_BRIDGE = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = 1;
  var MOD_FLOOR = 0.01, MOD_CEIL = 1e6;       // each bridged factor stays inside this band (Ruling 255)
  var LORE_COOLDOWN_SECS = 90;                  // game seconds between two archive pings (Ruling 252-A pacing)
  var ECON_KEYS = ['alloy', 'power', 'data', 'salvage'];

  // ---------------------------------------------------------------- dependencies
  var injected = {};
  var errors = [];
  var NAMES = { INTERCONNECT: 'interconnect.js', ENDGAME: 'endgame.js', BASEDEF: 'basedef_v2.js', HOTDROP: 'hotdrop.js',
    FLEXCARD: 'flexcard.js', UI_V2: 'ui_theme_v2.js', COMMS_SFX: 'sfx_comms.js' };
  var GLOBAL = { INTERCONNECT: 'SNS_INTERCONNECT', ENDGAME: 'SNS_ENDGAME', BASEDEF: 'SNS_BASEDEF', HOTDROP: 'SNS_HOTDROP',
    FLEXCARD: 'SNS_FLEXCARD', UI_V2: 'SNS_UI_V2', COMMS_SFX: 'SNS_COMMS_SFX', TEXT: 'SNS_GUIDE_TEXT', W3D_PERF: 'SNS_W3D_PERF' };
  var cache = {};

  function note(where, e) {
    if (errors.length < 40) errors.push(where + ': ' + (e && e.message ? e.message : String(e)));
  }
  // configure({ INTERCONNECT, ENDGAME, ... }): inject modules (Node tests, or a build that bundles them); {} clears
  function configure(deps) {
    injected = {}; cache = {};
    if (deps && typeof deps === 'object') for (var k in deps) if (Object.prototype.hasOwnProperty.call(deps, k)) injected[k] = deps[k];
    return status();
  }
  function dep(name) {
    if (Object.prototype.hasOwnProperty.call(injected, name)) return injected[name] || null;   // configure({ X: false }) switches a module off
    if (cache[name] !== undefined) return cache[name] || null;
    var m = null;
    try { if (root && root[GLOBAL[name]]) m = root[GLOBAL[name]]; } catch (e) { /* no global */ }
    if (!m && NAMES[name] && typeof require === 'function') {
      try { m = require('./' + NAMES[name]); } catch (e) { m = null; }
    }
    cache[name] = m || false;
    return m;
  }
  function guard(where, fn, fallback) {
    try { return fn(); } catch (e) { note(where, e); return fallback; }
  }
  function status() {
    var have = {};
    for (var k in GLOBAL) have[k] = !!dep(k);
    return { version: VERSION, modules: have, errors: errors.slice() };
  }
  function clearErrors() { errors.length = 0; }

  // ---------------------------------------------------------------- small numeric helpers
  function num(v, fb) { var n = Number(v); return isFinite(n) ? n : (fb === undefined ? 1 : fb); }
  function factor(v) {
    var n = Number(v);
    if (!isFinite(n)) return 1;
    return n < MOD_FLOOR ? MOD_FLOOR : n > MOD_CEIL ? MOD_CEIL : n;
  }
  function posInt(v) { var n = Math.floor(Number(v)); return isFinite(n) && n > 0 ? n : 0; }

  // ---------------------------------------------------------------- state
  function w5(s) {
    if (!s.w5 || typeof s.w5 !== 'object' || Array.isArray(s.w5)) s.w5 = {};
    var w = s.w5;
    w.v = VERSION;
    if (!w.lore || typeof w.lore !== 'object') w.lore = {};
    if (!Array.isArray(w.lore.unlocked)) w.lore.unlocked = [];
    w.lore.cooldown = Math.max(0, num(w.lore.cooldown, 0));
    w.lore.read = Array.isArray(w.lore.read) ? w.lore.read : [];
    w.lore.pings = posInt(w.lore.pings);
    return w;
  }

  // Idempotent: builds every Wave 5 field a fresh or old save can lack, never overwriting a field that already exists.
  function initWave5State(s) {
    if (!s || typeof s !== 'object') return s;
    var IC = dep('INTERCONNECT'), EG = dep('ENDGAME'), BD = dep('BASEDEF'), HD = dep('HOTDROP');
    w5(s);
    if (IC) guard('ensureInterconnect', function () { IC.ensureInterconnect(s); });
    if (EG) guard('ensureEndgame', function () { EG.syncCarrierLock(s); });   // ensureEndgame is internal; this runs it
    if (BD) guard('ensureDefenseState', function () { BD.ensureDefenseState(s); });
    // A save that already has progress must never be dropped into the 45-second prologue
    if (HD && !s.hotDrop) guard('hotDrop', function () { if (!HD.shouldStartHotDrop(s)) HD.skipHotDrop(s, 'legacy save'); });
    return s;
  }
  // Same as init, and says what it had to add (for a log line or a test). Safe to call on every load.
  function migrateWave5Save(s) {
    var had = s && typeof s === 'object' ? ['w5', 'buildMastery', 'crewLoadouts', 'interceptCharges', 'endgame', 'basedef', 'hotDrop'].filter(function (k) { return s[k]; }) : [];
    initWave5State(s);
    var added = ['w5', 'buildMastery', 'crewLoadouts', 'interceptCharges', 'endgame', 'basedef', 'hotDrop'].filter(function (k) { return s && s[k] && had.indexOf(k) < 0; });
    return { migrated: added.length > 0, added: added, had: had };
  }

  // ---------------------------------------------------------------- mods
  function pushMul(mods, key, label, f) {
    var v = factor(f);
    if (v === 1) return;
    if (!mods.mul) mods.mul = {};
    (mods.mul[key] = mods.mul[key] || []).push([label, v]);
  }
  function pushAdd(mods, key, label, v) {
    var n = Number(v);
    if (!isFinite(n) || n === 0) return;
    if (!mods.add) mods.add = {};
    (mods.add[key] = mods.add[key] || []).push([label, Math.max(-1e12, Math.min(1e12, n))]);
  }
  function mergeEndgame(mods, eg) {
    var k, i, row;
    if (!eg) return;
    for (k in (eg.mul || {})) for (i = 0; i < eg.mul[k].length; i++) { row = eg.mul[k][i]; pushMul(mods, k, row[0], row[1]); }
    for (k in (eg.add || {})) for (i = 0; i < eg.add[k].length; i++) { row = eg.add[k][i]; pushAdd(mods, k, row[0], row[1]); }
  }

  // Adds the Wave 5 factors to sim.js computeMods(s)'s { mul: { key: [[label, f]] }, add: { key: [[label, v]] } }.
  // Each source is its own labelled row so the Pipeline's ledger can show where a number comes from.
  // opts.cache (the sim passes it): the Wave 5 rows are recomputed at most twice per game second per save object (computeMods runs
  // hundreds of times a second); touch(s) drops it at once after a player change. Without opts.cache every call recomputes.
  var modsCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function touch(s) { if (modsCache && s && typeof s === 'object') { modsCache.delete(s); if (s.w5 && typeof s.w5 === 'object') modsCache.delete(s.w5); } }
  function composeWave5Mods(s, mods, opts) {
    mods = mods && typeof mods === 'object' ? mods : {};
    if (!mods.mul) mods.mul = {};
    if (!mods.add) mods.add = {};
    if (!s || typeof s !== 'object') return mods;
    if (!(opts && opts.cache && modsCache)) return composeInto(s, mods);
    // keyed on s.w5: the sim's shallow copies of a save (Object.assign({}, s, ...), made by the power band and the fleet read) share it
    var holder = s.w5 && typeof s.w5 === 'object' ? s.w5 : s, key = Math.floor(num(s.t, 0) * 2), hit = modsCache.get(holder);
    if (!hit || hit.key !== key) { hit = { key: key, rows: composeInto(s, { mul: {}, add: {} }) }; modsCache.set(holder, hit); }
    ['mul', 'add'].forEach(function (kind) {
      for (var k in hit.rows[kind]) for (var i = 0; i < hit.rows[kind][k].length; i++) (mods[kind][k] = mods[kind][k] || []).push(hit.rows[kind][k][i]);   // rows are read-only downstream
    });
    return mods;
  }
  function composeInto(s, mods) {
    var IC = dep('INTERCONNECT'), EG = dep('ENDGAME'), BD = dep('BASEDEF');
    if (IC) guard('composeInterconnect', function () {
      var c = IC.computeInterconnect(s), fw = c.firmware || {}, crew = c.crew || {}, arm = c.armory || {}, ms = (c.milestones && c.milestones.bonuses) || {};
      // the default Combat loadout is +8% from Crew level 0: no free power before the player has put a level into a crew
      var cmb = (num(crew.totalLevel, 0) > 0 ? num(crew.combatMul) : 1) * num(arm.combatMul) * num(ms.combatMul);
      for (var i = 0; i < ECON_KEYS.length; i++) {
        var k = ECON_KEYS[i];
        pushMul(mods, k, 'Firmware Mastery from before 1.1.2, kept', fw[k]);
        pushMul(mods, k, 'Firmwares at Mastery Lv 5 and 25', fw.breadthMul);
        pushMul(mods, k, 'Crew Levels', crew.allYieldMul);
        pushMul(mods, k, 'Service Milestones', ms.allOutputMul);
      }
      // the account milestones of every firmware, each a row of its own; what an older save keeps of the old percents per level
      if (IC.firmwareAccount) { var acc = IC.firmwareAccount(s); acc.mul.forEach(function (r) { pushMul(mods, r[0], r[2], r[1]); }); acc.add.forEach(function (r) { pushAdd(mods, r[0], r[2], r[1]); }); }
      pushMul(mods, 'dmg', 'Firmware Mastery from before 1.1.2, kept', fw.dmg);
      pushMul(mods, 'dmg', 'Crew, Armory, Milestones', cmb);
      pushMul(mods, 'hp', 'Crew, Armory, Milestones', Math.sqrt(factor(cmb)));
      pushMul(mods, 'build', 'Firmware Mastery from before 1.1.2, kept', fw.build);
      pushMul(mods, 'signal', 'Firmware Mastery from before 1.1.2, kept', fw.signal);
      pushMul(mods, 'labSpeed', 'Calibration Chambers', num(c.chambers && c.chambers.researchSpeedMul) * num(fw.researchSpeed) * num(ms.researchSpeedMul));
      pushMul(mods, 'gearLuck', 'Expeditions and Armory', num(c.exped && c.exped.armoryRarityMul) * num(fw.armoryLuck) * num(ms.armoryLuckMul));
    }, null);
    if (EG) guard('composeEndgame', function () { mergeEndgame(mods, EG.computeEndgameMods(s)); }, null);
    if (BD) guard('composeBaseDef', function () {
      var bd = s.basedef;
      if (!bd) return;
      if (bd.fortified && bd.fortified.remainingSecs > 0) for (var i = 0; i < ECON_KEYS.length; i++) pushMul(mods, ECON_KEYS[i], 'Victory boost', bd.fortified.outputMult);
      if (bd.interference && bd.interference.remainingSecs > 0) for (var j = 0; j < ECON_KEYS.length; j++) pushMul(mods, ECON_KEYS[j], 'Output -15%, 5 min', bd.interference.mult);
    }, null);
    return mods;
  }

  // Rates that are not computeMods keys: the sim applies each one inside its own system.
  function rates(s) {
    var IC = dep('INTERCONNECT'), EG = dep('ENDGAME');
    var out = { subXp: 1, expedSpeed: 1, chamberResidue: 1, diplomacyGain: 1, dropshipVetXp: 1, surveySpeed: 1,
      rollbackDp: 1, workshopTierAccel: 1, stripSpeed: 1, armoryEnhance: 1 };
    if (IC) guard('rates', function () {
      var c = IC.computeInterconnect(s).combined;
      out.subXp = factor(c.subXpMul); out.expedSpeed = factor(c.expedSpeedMul); out.chamberResidue = factor(c.chamberResidueMul);
      out.diplomacyGain = factor(c.diplomacyGainMul);
      out.dropshipVetXp = factor(c.dropshipVetXpMul); out.surveySpeed = factor(c.surveySpeedMul); out.rollbackDp = factor(c.rollbackDpMul);
      out.workshopTierAccel = factor(c.workshopTierAccel); out.stripSpeed = factor(c.stripSpeedMul); out.armoryEnhance = factor(c.armoryEnhanceMul);
    });
    if (EG) guard('ratesEndgame', function () { var e = s.endgame; if (e && e.dpRollbackMul > 1) out.rollbackDp = factor(out.rollbackDp * e.dpRollbackMul); });
    return out;
  }

  // ---------------------------------------------------------------- lore beats (Ruling 252 / 252-A)
  function loreTable() {
    var T = dep('TEXT');
    return (T && Array.isArray(T.archiveExtra)) ? T.archiveExtra : [];
  }
  function beatDone(s, beat, opts) {
    var m = /^(\w+):(.+)$/.exec(String(beat || ''));
    if (!m) return false;
    var st = s.stats || {};
    switch (m[1]) {
      case 'raid': return num(st.raidsWon, 0) >= Number(m[2]);
      case 'intercept': return num(st.intercepts, 0) >= Number(m[2]);
      case 'node': return (opts && typeof opts.nodeCount === 'function' ? num(opts.nodeCount(s), 0) : num(s.record, 0)) >= Number(m[2]);
      case 'world':
        if (opts && typeof opts.worldTaken === 'function') return !!opts.worldTaken(s, m[2]);
        var W = s.galaxy && s.galaxy.worlds, w = W && W[m[2]];
        return !!(w && (w.owned || w.taken || w.surveyed));
      default: return false;
    }
  }
  // The next entry whose beat has happened, in table order, or null. Never more than one at a time.
  function nextLore(s, opts) {
    var w = w5(s).lore, list = loreTable(), live = (opts && opts.factions) || null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (w.unlocked.indexOf(e.id) >= 0) continue;
      if (e.hold && !(live && live.indexOf(e.faction) >= 0)) continue;
      if (beatDone(s, e.beat, opts)) return e;
    }
    return null;
  }
  // At most one archive entry per call, and not again for LORE_COOLDOWN_SECS of game time: an old save that has already
  // met a dozen beats gets its backlog one quiet ping at a time, never as a dump. opts.unlockArchive(s, id) is sim.js's own.
  function tickLore(s, dt, opts) {
    var w = w5(s).lore;
    w.cooldown = Math.max(0, w.cooldown - Math.max(0, num(dt, 0)));
    if (w.cooldown > 0) return null;
    var e = nextLore(s, opts);
    if (!e) return null;
    w.unlocked.push(e.id); w.pings++; w.cooldown = (opts && opts.loreCooldown) != null ? Number(opts.loreCooldown) : LORE_COOLDOWN_SECS;
    if (opts && typeof opts.unlockArchive === 'function') guard('unlockArchive', function () { opts.unlockArchive(s, e.id, e); });
    return { id: e.id, code: e.code, title: e.title, faction: e.faction, beat: e.beat };
  }
  function markLoreRead(s) { var w = w5(s).lore; w.read = w.unlocked.slice(); return w.read.length; }
  function loreView(s) {
    var w = w5(s).lore, list = loreTable();
    return { total: list.length, unlocked: w.unlocked.length, unread: w.unlocked.filter(function (id) { return w.read.indexOf(id) < 0; }).length,
      entries: list.filter(function (e) { return w.unlocked.indexOf(e.id) >= 0; }).map(function (e) { return { id: e.id, code: e.code, title: e.title, source: e.source, date: e.date, faction: e.faction, body: e.body }; }) };
  }
  function flavorFor(table, id) {
    var T = dep('TEXT');
    return (T && T.flavor && T.flavor[table] && T.flavor[table][id]) || '';
  }
  function leadText(id) {
    var T = dep('TEXT');
    return (T && T.leadText && T.leadText[id]) || null;
  }

  // ---------------------------------------------------------------- tick
  // Firmware Mastery XP (22 Dec 2026): nothing used to write s.buildMastery, so the Mastery tab never moved in a live run.
  // The active Firmware earns MASTERY_XP_PS per game-second, up to 5x deeper in the run (depth 60+); a Dual-Core second
  // Firmware earns 60% of it. XP is granted in 5 s clocks (so grantFirmwareMasteryXp's loop and the save stay cheap); a long
  // offline step is clamped to 1 h of earning. The catch-up multiplier inside grantFirmwareMasteryXp still lifts lagging Firmwares.
  var MASTERY_XP_PS = 0.2, MASTERY_CLOCK = 5, MASTERY_STEP_CAP = 3600;
  function masteryRate(s) { return MASTERY_XP_PS * (1 + Math.min(60, Math.max(0, num(s && s.depth, 0))) / 15); }
  function tickMastery(s, step) {
    var IC = dep('INTERCONNECT');
    if (!IC || !s || !s.w5 || typeof s.build !== 'string') return null;
    s.w5.masteryClock = num(s.w5.masteryClock, 0) + Math.min(MASTERY_STEP_CAP, step);
    if (s.w5.masteryClock < MASTERY_CLOCK) return null;
    var secs = s.w5.masteryClock; s.w5.masteryClock = 0;
    var xp = masteryRate(s) * secs, res = IC.grantFirmwareMasteryXp(s, s.build, xp), second = null;
    var dcc = s.endgame && s.endgame.carrier, sf = dcc && dcc.secondaryFirmware;
    if (sf && sf !== s.build && dcc.unlockedLaws && dcc.unlockedLaws.dual_firmware) second = IC.grantFirmwareMasteryXp(s, sf, xp * 0.6);
    if ((res && res.prizes && res.prizes.length) || (second && second.prizes && second.prizes.length)) touch(s);   // a milestone counts from this moment
    return { main: res, second: second, xp: xp };
  }
  // A Rollback pays the firmware that ran half an hour of its own earning, with the catch-up on top (1.1.2: it used to add a whole level).
  var ROLLBACK_MASTERY_SECS = 1800;
  function rollbackMastery(s, id, dry) {
    var IC = dep('INTERCONNECT'); if (!IC || !s || !IC.FIRMWARE[id]) return null;
    var xp = masteryRate(s) * ROLLBACK_MASTERY_SECS;
    return dry ? IC.firmwareAfterXp(s, id, xp) : IC.grantFirmwareMasteryXp(s, id, xp);
  }

  // opts: { inRaid, homeDefense (false = skip the siege radar), holdFight (a live defense stands still), holdFirst (the first attack of a game waits until the field is seen), unlockArchive(s, id), factions: ['mycelia', ...], nodeCount, worldTaken }
  function tickWave5(s, dt, opts) {
    var out = { radar: null, hotDrop: null, carrier: null, lore: null };
    if (!s || typeof s !== 'object') return out;
    opts = opts || {};
    var step = Math.max(0, num(dt, 0));
    w5(s);
    var IC = dep('INTERCONNECT'), BD = dep('BASEDEF'), HD = dep('HOTDROP'), EG = dep('ENDGAME');
    if (BD && step > 0 && !opts.inRaid && opts.homeDefense !== false) out.radar = guard('tickRadar', function () { return BD.tickSiegeRadar(s, step, { holdFight: !!opts.holdFight, holdFirst: !!opts.holdFirst }); }, null);
    else if (BD && step > 0 && BD.tickBuffs) guard('tickBuffs', function () { BD.tickBuffs(s, step); }, null);
    if (HD && s.hotDrop && s.hotDrop.active && step > 0) out.hotDrop = guard('tickHotDrop', function () { return HD.tickHotDrop(s, step); }, null);
    if (EG && step > 0) {
      var eg = s.endgame, run = eg && eg.deepBand && eg.deepBand.active;
      if (run && run.mode && !run.done && !run.complete && opts.sweepEnc) out.sweep = guard('tickSweep', function () { return EG.tickDeepBandEncounter(run, step, opts.sweepEnc); }, null);
      s.w5.carrierClock = (num(s.w5 && s.w5.carrierClock, 0)) + step;
      if (s.w5.carrierClock >= 30) { s.w5.carrierClock = 0; out.carrier = guard('syncCarrier', function () { return EG.syncCarrierLock(s); }, null); }
    }
    if (IC && step > 0 && !opts.noMastery) out.mastery = guard('tickMastery', function () { return tickMastery(s, step); }, null);
    out.lore = guard('tickLore', function () { return tickLore(s, step, opts); }, null);
    return out;
  }

  // ---------------------------------------------------------------- UI helpers
  function systemIds() {
    var IC = dep('INTERCONNECT'); if (!IC) return [];
    var seen = {}, q = ['pipeline'], out = [];
    while (q.length) {
      var id = q.shift(); if (seen[id]) continue; seen[id] = 1;
      var n = IC.systemLinks(id); if (!n) continue;
      out.push(id);
      n.fedBy.concat(n.feeds).forEach(function (e) { if (!seen[e.id]) q.push(e.id); });
    }
    return out;
  }
  // The Inspector's "Fed by / Feeds" strip for one system: the graph rows, the ready-made strip HTML, and the flavor line.
  function getInspectorLinkMeta(sysId) {
    var IC = dep('INTERCONNECT'), UI = dep('UI_V2');
    var n = IC ? guard('systemLinks', function () { return IC.systemLinks(sysId); }, null) : null;
    if (!n) return null;
    var fed = n.fedBy.map(function (e) { return e.id; }), feeds = n.feeds.map(function (e) { return e.id; });
    var html = UI ? guard('fedByFeedsHtml', function () { return UI.fedByFeedsHtml(n.fedBy, n.feeds); }, '') : '';
    return { id: n.id, name: n.name, icon: n.icon, category: n.category, fedBy: n.fedBy, feeds: n.feeds, fedByIds: fed, feedsIds: feeds,
      html: html, iconHtml: UI ? guard('iconHtml', function () { return UI.iconHtml(n.icon); }, '') : '' };
  }
  // Everything the Wave 5 panels draw from, in one plain object (no HTML except the Inspector strip).
  function getUiSnapshot(s) {
    var IC = dep('INTERCONNECT'), EG = dep('ENDGAME'), BD = dep('BASEDEF'), HD = dep('HOTDROP'), FC = dep('FLEXCARD'), snap = { status: status() };
    if (!s || typeof s !== 'object') return snap;
    initWave5State(s);
    if (IC) {
      snap.interconnect = guard('snapIC', function () { var c = IC.computeInterconnect(s); return { combined: c.combined, milestones: c.milestones.bonuses, mastery: c.firmware.masteredCount }; }, null);
      snap.graph = guard('graph', function () { return IC.validateClosedLoopGraph(); }, null);
      snap.frontier = guard('frontier', function () { var d = Math.max(1, posInt(s.endgame && s.endgame.deepBand && s.endgame.deepBand.highestCleared) + 1); return { depth: d, scale: IC.frontierScale(d) }; }, null);
    }
    if (EG) snap.endgame = guard('snapEG', function () {
      var eg = s.endgame, mods = EG.computeEndgameMods(s);
      return { carrierDb: EG.carrierAmplitudeDb(s, { skipWrite: true }), laws: Object.keys(eg.carrier.unlockedLaws || {}).filter(function (k) { return eg.carrier.unlockedLaws[k]; }),
        highestBand: eg.deepBand.highestCleared, handovers: eg.handovers, relayBeacons: eg.relayBeacons, busSummary: mods.busSummary, links: mods.links,
        handoverPreview: EG.sectorHandoverPreview(s) };
    }, null);
    if (BD) snap.siege = guard('snapBD', function () {
      var b = s.basedef;
      return { phase: b.phase, alert: !!b.alert, alertWaiting: b.phase === 'alert', nextAlertIn: b.nextAlertIn, fortified: b.fortified || null, interference: b.interference || null,
        barricades: b.barricades.length, stats: b.stats, power: BD.estimateDefensePower(s) };
    }, null);
    if (HD) snap.hotDrop = guard('snapHD', function () { return { pending: HD.shouldStartHotDrop(s), view: s.hotDrop ? HD.getHotDropView(s) : null }; }, null);
    if (FC) snap.flex = guard('snapFlex', function () { return FC.buildFlexCardData(s, {}); }, null);
    snap.lore = loreView(s);
    snap.rates = rates(s);
    return snap;
  }

  // ---------------------------------------------------------------- Base Defense panel (Wave 5 slice 2)
  // One plain object for the Base Defense card and panel: the siege radar, the defense power, the turret roles and the last result.
  // No HTML. null when basedef_v2.js is missing. The radar only runs while the game says so (sim.js homeDefenseOn); this only reads.
  function defenseView(s) {
    var BD = dep('BASEDEF');
    if (!BD || !s || typeof s !== 'object') return null;
    return guard('defenseView', function () {
      var b = BD.ensureDefenseState(s);
      var ids = [];
      var L = s.baseLayout || {};
      for (var id in L) if (Object.prototype.hasOwnProperty.call(L, id) && L[id] && L[id].kind === 'turret' && (!L[id].status || L[id].status === 'built')) ids.push(id);
      ids.sort();
      var roles = BD.TURRET_ROLE_ORDER.map(function (r) { var t = BD.TURRET_ROLES[r]; return { id: r, name: t.name, short: t.short, summary: t.summary, range: t.range }; });
      var turrets = ids.map(function (id, i) { var r = BD.getTurretRole(s, id); return { id: id, label: 'Turret ' + (i + 1), role: r, roleName: BD.TURRET_ROLES[r].short, stars: BD.turretStars(b, id), held: b.vets && b.vets[id] > 0 ? b.vets[id] : 0 }; });
      var a = b.alert, vd = a ? BD.testVerdict(s, 0) : null;   // read only: the test fights are run by defenseTests
      var alert = a ? { id: a.id, faction: a.faction, factionName: a.factionName, flank: a.flank, flankLabel: a.flankLabel, baited: !!a.baited, called: !!a.called, raise: a.raise ? { row: a.raise.row, more: a.raise.more, pct: Math.max(1, Math.round(100 * a.raise.share)) } : null, rival: a.rival || null, era: a.era,
        attackerPower: a.attackerPower, defensePower: BD.estimateDefensePower(s), autoOdds: vd && vd.alone != null ? vd.alone / vd.of : null,
        verdict: vd ? { alone: vd.alone, fight: vd.fight, of: vd.of, done: vd.done, better: vd.better, lines: BD.verdictText(vd) } : null, stakes: a.stakesText, bountyAuto: BD.bountyFor(s, a, false), bountyLive: BD.bountyFor(s, a, true), boost: BD.boostWorth(s),
        waitingSecs: a.waitingSecs || 0, waves: BD.wavePlan(a).map(function (w) { return w.units; }), roster: BD.fullTeam(a).map(function (e) { return { type: e.type, name: e.name, count: e.count, boss: !!e.boss, elite: e.elite || null }; }) } : null;
      var lo = b.lastOutcome;
      return { phase: b.phase, prepT: b.prepT || 0, nextAlertIn: b.nextAlertIn, alert: alert, power: BD.estimateDefensePower(s), turrets: turrets, roles: roles, bestRole: a && BD.bestRoleAgainst ? BD.bestRoleAgainst(a) : '', barricades: b.barricades.length,
        fortified: b.fortified && b.fortified.remainingSecs > 0 ? { remainingSecs: b.fortified.remainingSecs, label: b.fortified.label, pct: Math.round((BD.FORTIFIED_TUNE.outputMult - 1) * 100), turretPct: Math.round((BD.FORTIFIED_TUNE.turretMult - 1) * 100) } : null,
        turretBonus: !!(b.turretBonus || (b.fortified && b.fortified.remainingSecs > 0)),
        interference: b.interference && b.interference.remainingSecs > 0 ? { remainingSecs: b.interference.remainingSecs, label: b.interference.label, pct: BD.INTERFERENCE_TUNE.penaltyPct } : null,
        stats: { wins: b.stats.wins || 0, losses: b.stats.losses || 0 }, row: b.row > 0 ? b.row : 0, bestRow: Math.max(b.row || 0, (s.stats && s.stats.bestRow) || 0), bannerAt: BD.VET_TUNE.bannerAt, chips: b.patchbayChips || { progress: 0, unlocked: 0 },
        last: lo ? { result: lo.result, mode: lo.mode, away: !!lo.away, flank: lo.flank, flankLabel: lo.flankLabel || '', factionName: lo.factionName || '', fellBack: !!lo.fellBack, row: lo.row != null ? lo.row : null, next: lo.next || 0, newStars: lo.newStars || 0, banner: !!lo.banner, rival: lo.rival || null,
          fight: lo.fight ? { secs: lo.fight.secs, stopped: lo.fight.stopped, total: lo.fight.total, hqPct: lo.fight.hqPct } : null, tests: lo.tests ? { held: lo.tests.held, of: lo.tests.of } : null,
          units: (lo.units || []).map(function (r) { var def = BD.ENEMY_UNITS[r.type] || null, nm = r.count === 1 ? r.name : (def && def.plural) || r.name + 's'; return { count: r.count, boss: !!r.boss, elite: r.elite || null, label: String(nm).replace(/^STATIC /, '') }; }),
          interference: lo.result === 'win' ? null : { pct: BD.INTERFERENCE_TUNE.penaltyPct, mins: Math.round(BD.INTERFERENCE_TUNE.duration / 60) }, coachLine: /scramble|barricade|Signal Surge/i.test(lo.coachLine || '') ? '' : lo.coachLine, bounty: lo.bounty ? { salvage: lo.bounty.salvage, alloy: lo.bounty.alloy, power: lo.bounty.power, beryl: lo.bounty.beryl, boost: lo.bounty.boost || null } : null } : null,
        tools: { on: BD.toolsOf(s), open: BD.TOOLS.base.concat(BD.TOOLS.air.filter(function (k) { return BD.toolOpen(s, k); })) }, call: BD.callState(s), liveReady: true, live: liveSummary(s) };
    }, null);
  }

  // ---------------------------------------------------------------- live defense (slice 2e): the fight, the funnel and the Blast Barricades
  function liveSummary(s) {
    var b = s.basedef, live = b && b.live, BD0 = dep('BASEDEF'); if (!live) return null;
    var alive = 0, total = live.enemies.length, k;
    for (k = 0; k < live.enemies.length; k++) if (!live.enemies[k].dead) alive++;
    var hq = live.structures && live.structures.hq, sq = 0;
    for (k = 0; k < live.squads.length; k++) if (!live.squads[k].dead && !live.squads[k].retreated) sq++;
    var ships = (Array.isArray(s.dropships) ? s.dropships : []).map(function (d) {
      var n = 0, u = d.units || {}; for (var t in u) n += Math.max(0, Math.floor(u[t] || 0));
      return { id: d.id, name: d.name || d.id, troops: n, scrambled: !!live.scrambledShips[d.id] };
    }).filter(function (d) { return d.troops > 0 || d.scrambled; });
    var waves = live.waves > 0 ? live.waves : 1, wave = live.wave > 0 ? live.wave : (live.spawned ? 1 : 0);
    var aims = 0, stopped = live.shotsStopped || 0, boss = null, broken = 0, elite = null, small = 0;
    for (k = 0; k < live.enemies.length; k++) { var el = live.enemies[k]; if (el.dead) continue; if (el.small) small++;
      if (el.elite) elite = { id: el.id, kind: el.elite, hp: el.hp + (el.shield || 0), maxHp: el.maxHp + (el.maxShield || 0), ward: !!el.ward, broken: !!el.broken }; }
    for (k = 0; k < live.enemies.length; k++) if (live.enemies[k].broken && !live.enemies[k].dead) broken++;
    for (k = 0; k < live.enemies.length; k++) if (live.enemies[k].boss && !live.enemies[k].dead) boss = { name: live.enemies[k].boss, hp: live.enemies[k].hp + (live.enemies[k].shield || 0), maxHp: live.enemies[k].maxHp + (live.enemies[k].maxShield || 0), aiming: !!live.enemies[k].aim, broken: !!live.enemies[k].broken };
    for (k = 0; k < live.enemies.length; k++) if (!live.enemies[k].dead && live.enemies[k].aim) aims++;
    var downs = 0; for (k in live.structures) if (live.structures[k].disabled) downs++; (live.barricades || []).forEach(function (w) { if (w.disabled) downs++; });
    if (live.waveTotal > total) total = live.waveTotal;   // everybody who is still to land counts as well
    return { elapsed: live.elapsed, alive: alive, total: total, down: live.enemies.length - alive, aims: aims, broken: broken, shotsStopped: stopped, focus: live.focus ? live.focus.id : null, boss: boss, elite: elite, small: small, choice: live.choice ? { wave: live.choice.wave, kinds: live.choice.kinds.slice(), down: downs, over: (live.tools || ['overcharge']).indexOf('overcharge') >= 0 } : null, longOver: !!live.longOver, wave: wave, waves: waves, rest: !!live.rest, nextIn: wave < waves ? Math.max(0, (live.nextWaveT || 0) - live.elapsed) : null, hq: hq ? { hp: Math.max(0, hq.hp), maxHp: hq.maxHp, shield: hq.shield || 0 } : null, squads: sq,
      signal: live.signal, signalMax: live.maxSignal, tools: (live.tools || ['overcharge', 'decoy']).map(function (k) {
        var bc = BD0.DEFENSE_BROADCASTS[k], cd = (bc ? live.broadcastCds[k] : live.abilityCds[k]) || 0, cost = bc ? BD0.broadcastCost(live, k) : 0;
        return { id: k, cd: cd, cdMax: (bc || BD0.DEFENSE_ABILITIES[k]).cd, cost: cost, spent: cost > live.maxSignal, short: bc && live.signal < cost ? 1 - live.signal / cost : 0, on: k === 'overcharge' ? live.overchargeT > 0 : k === 'surge' ? live.zones.length > 0 : k === 'medkit' ? (live.medkits || []).length > 0 : false };
      }),
      cds: { laser: live.abilityCds.hq_laser || 0, overcharge: live.abilityCds.overcharge || 0, decoy: live.abilityCds.decoy || 0 },
      cdMax: { laser: 10, overcharge: 25, decoy: 20 }, overchargeT: live.overchargeT || 0, surgeT: live.signalSurgeT || 0, surges: live.signalSurgeCount || 0, order: live.squadOrder || '',
      disabled: (live.disabledBuildings || []).slice(), ships: ships, spawned: !!live.spawned };
  }
  function defenseLaunch(s, opts) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseLaunch', function () { return BD.startLiveDefense(s, opts); }, { ok: false, reason: 'Could not start the defense.' });
  }
  // Item 179: which two tools stand between the Command Laser and the squads in the next fight
  function defenseTool(s, k) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseTool', function () { return BD.pickTool(s, k); }, { ok: false, reason: 'Could not take it.' });
  }
  // Item 180: the player calls the next attack
  function defenseCall(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseCall', function () { return BD.callAttack(s); }, { ok: false, reason: 'Could not call them.' });
  }
  // Item 184: one of the three cards between two waves
  function defensePick(s, kind) {
    var BD = dep('BASEDEF'); if (!BD || !s || !s.basedef || !s.basedef.live) return { ok: false, reason: 'No live defense.' };
    return guard('defensePick', function () { return BD.pickChoice(s, kind); }, { ok: false, reason: 'Could not use it.' });
  }
  // One-tap aims (basedef_v2 castAimed, the same ones the "if you fight" test fights use)
  function defenseCast(s, kind) {
    var BD = dep('BASEDEF'); if (!BD || !s || !s.basedef || !s.basedef.live) return { ok: false, reason: 'No live defense.' };
    return guard('defenseCast', function () { return BD.castAimed(s, kind); }, { ok: false, reason: 'Could not use it.' });
  }
  // Item 175: the attacker the player tapped; every turret that reaches it aims at it for six seconds
  function defenseFocus(s, id) {
    var BD = dep('BASEDEF'); if (!BD || !s || !s.basedef || !s.basedef.live) return { ok: false, reason: 'No live defense.' };
    return guard('defenseFocus', function () { return BD.focusFire(s, id); }, { ok: false, reason: 'Could not use it.' });
  }
  // Runs some of the waiting test fights (about ms of work, at least one), so a phone never stops for all sixteen
  function defenseFallBack(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseFallBack', function () { return BD.fallBackDefense(s); }, { ok: false, reason: 'Could not fall back.' });
  }
  function defenseTests(s, ms) {
    var BD = dep('BASEDEF'); if (!BD || !s) return null;
    return guard('defenseTests', function () { return BD.testVerdict(s, ms); }, null);
  }
  function defenseScramble(s, shipId) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseScramble', function () { return BD.scrambleDropship(s, shipId || null); }, { ok: false, reason: 'Could not send the squad.' });
  }
  // Item 178: Move, Hold or Aim for every squad that was sent
  function defenseOrder(s, order) {
    var BD = dep('BASEDEF'); if (!BD || !s || !s.basedef || !s.basedef.live) return { ok: false, reason: 'No live defense.' };
    return guard('defenseOrder', function () { return BD.squadOrder(s, order); }, { ok: false, reason: 'Could not give the order.' });
  }
  // The attack briefing (items 2, 3, 6): the base from above (buildings, turrets with their reach, walls, the way the
  // team walks), one tag for each kind of attacker, what the Defense rating is made of and what a loss costs. Read only.
  function unitTag(def, BD, type) {
    if (!def) return '';
    if (BD.unitIgnoresWalls(type)) return 'ignores walls';
    if ((def.range || 0) >= 10) return 'long range';
    if ((def.wallDmgMul || 1) >= 2) return 'breaks walls';
    if ((def.shield || 0) > 0) return 'shielded';
    if ((def.speed || 0) >= 4) return 'fast';
    if ((def.armor || 0) >= 0.2) return 'armored';
    return '';
  }
  var ELITE_TAG = { shielded: 'elite, stun breaks its shield', commander: 'elite, the others hit harder', splitter: 'elite, splits in two' };
  function defenseBrief(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return null;
    return guard('defenseBrief', function () {
      var b = BD.ensureDefenseState(s), a = b.alert, L = s.baseLayout || {}, id, e;
      var turrets = [], buildings = [];
      var ids = Object.keys(L).sort();
      for (var i = 0; i < ids.length; i++) {
        id = ids[i]; e = L[id];
        if (!e || (e.status && e.status !== 'built') || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
        if (e.kind === 'turret') { var role = BD.getTurretRole(s, id); turrets.push({ id: id, x: e.x, z: e.z, role: role, range: BD.TURRET_ROLES[role].range }); }
        else buildings.push({ id: id, x: e.x, z: e.z, hq: id === 'hq' });
      }
      var f = a ? defenseFunnel(s) : null, route = f && f.routes[0] ? f.routes[0].points : [];
      var units = a ? BD.fullTeam(a).map(function (r) {
        var def = BD.ENEMY_UNITS[r.type] || null, nm = r.count === 1 ? r.name : (def && def.plural) || r.name + 's';
        return { type: r.type, count: r.count, boss: !!r.boss, elite: r.elite || null, label: String(nm).replace(/^STATIC /, ''), tag: r.boss ? 'boss, four times the health' : r.elite ? ELITE_TAG[r.elite] : unitTag(def, BD, r.type),
          heavy: !!(def && def.tags && def.tags.indexOf('heavy') >= 0), ranged: !!(def && def.range >= 6) };
      }) : [];
      return { r: BD.DEFAULT_PLATEAU_R, flank: a ? a.flank : null, turrets: turrets, buildings: buildings,
        walls: b.barricades.map(function (w) { return { x: w.x, z: w.z, angle: w.angle || 0, level: w.level || 1 }; }), wallLen: BD.BARRICADE_TUNE.length, wallMax: BD.BARRICADE_TUNE.maxCount,
        route: route, sealed: !!(f && f.sealed), units: units, hint: a ? BD.counterHint(a) : null, waves: a ? BD.wavePlan(a).length : 0, parts: BD.defensePowerParts(s),
        loss: { pct: BD.INTERFERENCE_TUNE.penaltyPct, mins: Math.round(BD.INTERFERENCE_TUNE.duration / 60) } };
    }, null);
  }
  var funnelCache = null;
  // The dotted approach routes for the flank of the queued alert (or all four flanks with no alert), rebuilt only when a barricade or the layout changes.
  function defenseFunnel(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return null;
    return guard('defenseFunnel', function () {
      var b = BD.ensureDefenseState(s), L = s.baseLayout || {}, key = [b.navRev, b.barricades.length, Object.keys(L).length, b.alert ? b.alert.flank : '-'].join('|');
      if (funnelCache && funnelCache.key === key && funnelCache.s === s) return funnelCache.val;
      var pv = BD.previewApproachPaths(L, b.barricades, BD.DEFAULT_PLATEAU_R), flank = b.alert ? b.alert.flank : null;
      var routes = pv.paths.filter(function (p) { return !flank || p.flank === flank; }).map(function (p) {
        return { flank: p.flank, label: p.label, open: !!p.open, sealed: !!p.sealed, breach: p.breachTarget ? (p.breachTarget.id || true) : null, points: (p.points || []).map(function (q) { return [q.x, q.z]; }) };
      });
      var val = { flank: flank, sealed: flank ? !!(pv.flanks[flank] && pv.flanks[flank].sealed) : !!pv.anyFlankSealed, routes: routes, key: key };
      funnelCache = { key: key, s: s, val: val };
      return val;
    }, null);
  }
  function barricadeList(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return null;
    return guard('barricadeList', function () {
      if (BD.settleWalls && BD.settleWalls(s)) funnelCache = null;
      var b = BD.ensureDefenseState(s), T = BD.BARRICADE_TUNE;
      return { max: T.maxCount, free: Math.max(0, T.maxCount - b.barricades.length), items: b.barricades.map(function (r, i) { var nx = T.levels[Math.min(T.maxLevel, (r.level || 1) + 1)];
        return { id: r.id, n: i + 1, x: r.x, z: r.z, angle: r.angle || 0, level: r.level || 1, hp: r.hp, maxHp: r.maxHp || r.hp, upgradeCost: (r.level || 1) < T.maxLevel ? nx.cost : null }; }) };
    }, null);
  }
  function barricadeAdd(s) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('barricadeAdd', function () {
      var b = BD.ensureDefenseState(s), f = defenseFunnel(s), flank = (b.alert && b.alert.flank) || 'north';
      var route = f && f.routes.filter(function (r) { return r.flank === flank; })[0] || (f && f.routes[0]), pts = route && route.points || [];
      var tries = [], i, tot = 0, segs = [];
      for (i = 1; i < pts.length; i++) { var sl = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(sl); tot += sl; }
      // points 35% to 80% of the way from the edge to Forward Command, each with a barricade angle across the line of travel
      for (i = 0; i < 9 && tot > 0; i++) {
        var want = tot * (0.35 + i * 0.055), k = 0; while (k < segs.length - 1 && want > segs[k]) { want -= segs[k]; k++; }
        var f = segs[k] > 0 ? want / segs[k] : 0, ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
        tries.push([ax + (bx - ax) * f, az + (bz - az) * f, Math.atan2(bz - az, bx - ax) + Math.PI / 2 * -1]);
      }
      for (var wide = 0; wide < 2; wide++) for (i = 0; i < tries.length; i++) {   // close to the way in first, then anywhere near it
        var q = tries[i], at = wide ? BD.nearWallSpot(s, q[0], q[1], q[2], null) : BD.nearWallSpot(s, q[0], q[1], q[2], null, null, 4.5, 2.25);
        if (at) { var r1 = BD.placeBarricade(s, at.x, at.z, { angle: q[2] }); if (r1.ok) { funnelCache = null; return r1; } }
      }
      return { ok: false, reason: 'No free spot on their path: remove or move a wall first.' };
    }, { ok: false, reason: 'Could not place a wall.' });
  }
  // item 10 "Place for me": the rules choose the layout (BD.placeWallsForMe); free is how many walls are still free
  function barricadeAuto(s) {
    var BD = dep('BASEDEF'); if (!BD || !s || !BD.placeWallsForMe) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('barricadeAuto', function () { var r = BD.placeWallsForMe(s); funnelCache = null; return r; }, { ok: false, reason: 'Could not place the walls.' });
  }
  function barricadeNudge(s, id, dx, dz, dAngle) {
    var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('barricadeNudge', function () {
      var r = (BD.ensureDefenseState(s).barricades.filter(function (q) { return q.id === id; }))[0]; if (!r) return { ok: false, reason: 'Wall not found.' };
      var res = BD.moveBarricade(s, id, r.x + (dx || 0), r.z + (dz || 0), (r.angle || 0) + (dAngle || 0)); funnelCache = null; return res;
    }, { ok: false, reason: 'Could not move it.' });
  }
  function barricadeUpgrade(s, id) { var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' }; return guard('barricadeUpgrade', function () { var r = BD.upgradeBarricade(s, id); funnelCache = null; return r; }, { ok: false, reason: 'Could not upgrade it.' }); }
  function barricadeRemove(s, id) { var BD = dep('BASEDEF'); if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' }; return guard('barricadeRemove', function () { var r = BD.removeBarricade(s, id); funnelCache = null; return r; }, { ok: false, reason: 'Could not remove it.' }); }
  // Auto-Defend the queued alert. The module settles everything: bounty on a win, a short Signal Interference on a loss, nothing lost either way.
  function defenseAuto(s) {
    var BD = dep('BASEDEF');
    if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseAuto', function () { var r = BD.autoResolveDefense(s, {}); if (r && r.ok) settleChips(s); return r; }, { ok: false, reason: 'Could not settle the alert.' });
  }
  function defenseSetRole(s, turretId, role) {
    var BD = dep('BASEDEF');
    if (!BD || !s) return { ok: false, reason: 'Base Defense is not available.' };
    return guard('defenseSetRole', function () { return BD.setTurretRole(s, turretId, role); }, { ok: false, reason: 'Could not change the role.' });
  }

  // ---------------------------------------------------------------- Patchbay panel (Wave 5 slice 2b)
  var MOD_LABEL = { alloy: 'Alloy', power: 'Power', data: 'Data', salvage: 'Salvage', signal: 'Lantern charge speed', signalCap: 'maximum Signal', dataFlat: 'Data/s', build: 'troop and Hauler speed', dmg: 'Squad damage', hp: 'Squad hull',
    loot: 'Raid loot', labSpeed: 'Research speed', gearLuck: 'Gear luck' };
  // Chip numbers that no rule of the game reads (24 Dec 2026): the panel shows none of them, so nobody tunes a chip for nothing.
  var MOD_UNREAD = { alienDmg: 1, counterDmg: 1, ttk: 1, berylPace: 1, dpMul: 1, garrison: 1 };
  // Every siege the player holds pays Patchbay chip progress (basedef_v2 counts whole chips in patchbayChips.unlocked). Each whole chip is turned
  // into one Transponder Chip here, in a fixed order: the next chip the player does not own yet, then copies once all 16 are owned.
  function settleChips(s) {
    var BD = dep('BASEDEF'), EG = dep('ENDGAME');
    if (!BD || !EG || !s || !s.basedef) return 0;
    var w = w5(s), have = Math.max(0, Math.floor(num(w.chipsGranted, 0))), want = Math.max(0, Math.floor(num(s.basedef.patchbayChips && s.basedef.patchbayChips.unlocked, 0))), n = 0;
    guard('settleChips', function () {
      var eg = EG.ensureEndgame(s);
      while (have < want) {
        var next = null, ids = EG.PATCHBAY_CHIP_IDS;
        for (var i = 0; i < ids.length; i++) if (!eg.patchbay.chips[ids[i]]) { next = ids[i]; break; }
        if (!next) next = ids[have % ids.length];
        EG.grantChip(s, next, 1);
        have++; n++;
      }
      w.chipsGranted = have;
    }, null);
    return n;
  }
  function chipEffectLine(id, lvl, s) {
    var EG = dep('ENDGAME'), def = EG && EG.PATCHBAY_CHIPS[id]; if (!def) return '';
    var e = null; try { e = def.effect(lvl, s); } catch (x) { e = null; }
    var bits = [];
    if (e && e.mul) for (var k in e.mul) if (!MOD_UNREAD[k]) bits.push('+' + Math.round(e.mul[k] * 100) + '% ' + (MOD_LABEL[k] || k));
    if (e && e.add) for (var a in e.add) bits.push('+' + Math.round(e.add[a] * 100) / 100 + ' ' + (MOD_LABEL[a] || a));
    return bits.join(' · ');
  }
  function patchbayView(s) {
    var EG = dep('ENDGAME');
    if (!EG || !s || typeof s !== 'object') return null;
    return guard('patchbayView', function () {
      settleChips(s);
      var eg = EG.ensureEndgame(s), pb = eg.patchbay, caps = EG.patchbaySocketCaps(s);
      var where = {};
      pb.econBus.forEach(function (c, i) { if (c) where[c] = { bus: 'econ', slot: i }; });
      pb.combatBus.forEach(function (c, i) { if (c) where[c] = { bus: 'combat', slot: i }; });
      var chips = Object.keys(pb.chips).map(function (id) {
        var d = EG.PATCHBAY_CHIPS[id], c = pb.chips[id], cost = EG.chipTuneCost(id, c.lvl), ok = true;
        for (var k in cost) if (num(s.res && s.res[k], 0) < cost[k]) ok = false;
        return { id: id, name: d.name, cat: d.cat, bus: d.bus, desc: d.desc, lvl: c.lvl, copies: c.copies || 0, effect: chipEffectLine(id, c.lvl, s), tuneCost: cost, canTune: ok, at: where[id] || null };
      }).sort(function (a, b) { return EG.PATCHBAY_CHIP_IDS.indexOf(a.id) - EG.PATCHBAY_CHIP_IDS.indexOf(b.id); });
      var name = function (id) { return id && EG.PATCHBAY_CHIPS[id] ? EG.PATCHBAY_CHIPS[id].name : null; };
      var pm = EG.computePatchbayMods(s), mods = [];
      Object.keys(pm.mul || {}).forEach(function (k) { var f = 1; pm.mul[k].forEach(function (r) { f *= r[1]; }); if (f !== 1 && !MOD_UNREAD[k]) mods.push({ key: k, label: MOD_LABEL[k] || k, pct: Math.round((f - 1) * 1000) / 10 }); });
      return { sockets: { econ: caps.econ, combat: caps.combat, max: caps.maxTotal },
        econBus: pb.econBus.map(function (c) { return c ? { id: c, name: name(c) } : null; }), combatBus: pb.combatBus.map(function (c) { return c ? { id: c, name: name(c) } : null; }),
        chips: chips, owned: chips.length, total: EG.PATCHBAY_CHIP_IDS.length, mods: mods, links: (pm.links || []).length,
        presets: EG.PATCHBAY_PRESET_IDS.map(function (id) { return { id: id, name: pb.presets[id].name, active: pb.activePreset === id }; }),
        nextChipPct: s.basedef && s.basedef.patchbayChips ? Math.round(num(s.basedef.patchbayChips.progress, 0)) : 0 };
    }, null);
  }
  function patchbayInstall(s, bus, slot, chipId) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'The Patchbay is not available.' };
    return guard('patchbayInstall', function () { var r = EG.installChip(s, bus, slot, chipId); touch(s); return r; }, { ok: false, msg: 'Could not change the rack.' });
  }
  function patchbayTune(s, chipId) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'The Patchbay is not available.' };
    return guard('patchbayTune', function () { var r = EG.tuneChip(s, chipId); touch(s); return r; }, { ok: false, msg: 'Could not tune the chip.' });
  }
  function patchbayPreset(s, action, id) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'The Patchbay is not available.' };
    return guard('patchbayPreset', function () { var r = action === 'save' ? EG.savePatchPreset(s, id) : EG.loadPatchPreset(s, id); touch(s); return r; }, { ok: false, msg: 'Could not use the preset.' });
  }

  // ---------------------------------------------------------------- Deep-Band Sweeps panel (Wave 5 slice 2b)
  // A sweep is three tactical encounters, played one after another in the panel (no 3D scene). The module's own tick runs them; the
  // squad's strength is the player's real one: the module's squad numbers are the band's scaled defaults, so they are divided by the band
  // scale and multiplied by the player's Squad damage / Squad hull factors. Leaving the screen pauses a sweep; nothing is ever lost on a loss.
  var DB_MODE_TEXT = { convoy: 'Break the freighter before it warps out. Choose what the squad shoots first.',
    last_stand: 'Hold the Relay Dish through three waves. Repairing keeps it up but your squad fires at 60%.',
    escort: 'Walk the Relay Drone through the sweep lanes. The squad avoids lanes on its own.' };
  var DB_REPAIR_FRAC = 0.06, DB_REPAIR_DPS_MUL = 0.6;
  // Entry floor (22 Dec 2026, FC): the first two bands never ask for more than a starter squad can reasonably bring. The autopilot needs about x1.8 to x2.1
  // for Band 1 and x1.7 to x2.4 for Band 2 (five seeds), so Band 1 is held at x2.4 (any squad of x1.2 to x1.5 wins it), Band 2 at x1.8 (helps, does not
  // guarantee), and from Band 3 on the real squad decides. The floor is the strength the sweep is FOUGHT at; the panel says so.
  var DB_ENTRY_FLOOR = { 1: 2.4, 2: 1.8 };
  function dbFloor(band) { return DB_ENTRY_FLOOR[band] || 0; }
  function dbStrength(ctl, band) {
    ctl = ctl || {};
    var f = dbFloor(band || 0);
    return { dmg: Math.max(0.1, num(ctl.dmgMul, 1), f), hp: Math.max(0.1, num(ctl.hpMul, 1), f) };
  }
  function encStats(enc) {
    var m = enc.mode;
    if (m === 'convoy') {
      var cars = enc.cars.filter(function (c) { return c.alive; }), esc = enc.escorts.filter(function (c) { return c.alive; });
      return { bars: [ { id: 'train', label: 'Freighter', cur: sum(cars, 'hp'), max: sum(enc.cars, 'maxHp'), tone: 'threat' },
        { id: 'escort', label: 'Escorts', cur: sum(esc, 'hp'), max: sum(enc.escorts, 'maxHp'), tone: 'threat' },
        { id: 'squad', label: 'Your squad', cur: enc.squadHp, max: enc.squadMaxHp, tone: 'good' },
        { id: 'warp', label: 'Warp-out', cur: enc.warpTimer, max: enc.maxWarpTimer, tone: 'warn', unit: 's' } ],
        note: 'Engines left: ' + enc.cars.filter(function (c) { return c.role === 'engine' && c.alive; }).length + ' · Escorts: ' + esc.length };
    }
    if (m === 'last_stand') {
      var alive = enc.activeEnemies.filter(function (u) { return u.alive; }).length;
      return { bars: [ { id: 'dish', label: 'Relay Dish', cur: enc.dishHp, max: enc.dishMaxHp, tone: 'good' }, { id: 'squad', label: 'Your squad', cur: enc.squadHp, max: enc.squadMaxHp, tone: 'good' } ],
        note: 'Wave ' + Math.min(enc.totalWaves, enc.wavesSpawned) + ' of ' + enc.totalWaves + ' · Attackers: ' + alive + ' · Down: ' + enc.enemiesKilled };
    }
    var hz = enc.hazards.filter(function (h) { return h.phase === 'telegraph'; }).length;
    return { bars: [ { id: 'route', label: 'Route', cur: enc.drone.x, max: enc.routeLen, tone: 'good' }, { id: 'drone', label: 'Relay Drone', cur: enc.drone.hp, max: enc.drone.maxHp, tone: 'good' },
      { id: 'squad', label: 'Your squad', cur: enc.squadHp, max: enc.squadMaxHp, tone: 'good' }, { id: 'time', label: 'Time', cur: enc.timer, max: enc.maxTimer, tone: 'warn', unit: 's' } ],
      note: (hz ? 'Sweep lane charging · ' : '') + 'Relics: ' + enc.relicsCollected + ' of ' + enc.relics.length };
  }
  function sum(a, k) { var t = 0; for (var i = 0; i < a.length; i++) t += num(a[i][k], 0); return t; }
  function stepOpts(enc, ctl) {
    ctl = ctl || {};
    if (enc.mode === 'convoy') return { focus: ctl.focus === 'engines' || ctl.focus === 'escorts' || ctl.focus === 'cargo' ? ctl.focus : 'auto' };
    if (enc.mode === 'last_stand') return ctl.repair ? { repairRate: enc.dishMaxHp * DB_REPAIR_FRAC, squadDps: enc.squadDps * DB_REPAIR_DPS_MUL } : {};
    return {};
  }
  function deepBandView(s, ctl) {
    var EG = dep('ENDGAME');
    if (!EG || !s || typeof s !== 'object') return null;
    return guard('deepBandView', function () {
      var eg = EG.ensureEndgame(s), db = eg.deepBand, run = db.active, next = run ? run.band : db.highestCleared + 1, prev = run || EG.genDeepBand(s.seed || 1, next);
      var cond = prev.interferenceInfo, caps = EG.patchbaySocketCaps(s), st = dbStrength(ctl, next), real = dbStrength(ctl, 0);
      var cur = run ? run.encounters[run.currentIdx || 0] : null;
      return { highest: db.highestCleared, cleared: db.bandsClearedTotal, harmonic: db.harmonicTuning, harmonicPct: Math.round(db.harmonicTuning * 2),
        sockets: caps.total, socketsNext: db.highestCleared < 10 ? 'Band 10' : db.highestCleared < 25 ? 'Band 25' : null, band: next, resumed: !!run,
        interference: { id: cond.id, name: cond.name, desc: cond.desc },
        chain: prev.encounters.map(function (e, i) { return { mode: e.mode, name: e.name, text: DB_MODE_TEXT[e.mode], done: !!run && (run.currentIdx || 0) > i, now: !!run && (run.currentIdx || 0) === i }; }),
        rewards: prev.rewards, strength: st, boost: (st.dmg > real.dmg + 1e-9 || st.hp > real.hp + 1e-9) ? { dmg: st.dmg, hp: st.hp } : null,
        active: run ? { idx: run.currentIdx || 0, total: run.encounters.length, mode: cur.mode, name: cur.name, status: cur.status, reason: cur.reason, stats: encStats(cur), text: DB_MODE_TEXT[cur.mode] } : null };
    }, null);
  }
  function deepBandStart(s, ctl) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'Deep-Band Sweeps are not available.' };
    return guard('deepBandStart', function () {
      var eg = EG.ensureEndgame(s);
      if (eg.deepBand.active) return { ok: true, resumed: true, band: eg.deepBand.active.band };
      var run = EG.startDeepBand(s, eg.deepBand.highestCleared + 1), st = dbStrength(ctl, run.band);
      run.currentIdx = 0;
      for (var i = 0; i < run.encounters.length; i++) {
        var e = run.encounters[i], sc = run.scale || 1;
        e.squadDps = Math.round(e.squadDps / sc * st.dmg * 1000) / 1000;
        e.squadMaxHp = Math.max(1, Math.round(e.squadMaxHp / sc * st.hp)); e.squadHp = e.squadMaxHp;
      }
      return { ok: true, resumed: false, band: run.band };
    }, { ok: false, msg: 'Could not start the sweep.' });
  }
  // One step of the running encounter. Returns { state: 'idle'|'running'|'encounter_won'|'band_won'|'lost', ... }
  function deepBandTick(s, dt, ctl) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { state: 'idle' };
    return guard('deepBandTick', function () {
      var eg = EG.ensureEndgame(s), run = eg.deepBand.active;
      if (!run) return { state: 'idle' };
      var enc = run.encounters[run.currentIdx || 0];
      if (enc.status === 'active') EG.tickDeepBandEncounter(enc, Math.max(0, Math.min(5, num(dt, 0))), stepOpts(enc, ctl));
      if (enc.status === 'lost') { eg.deepBand.active = null; return { state: 'lost', reason: enc.reason, mode: enc.mode, band: run.band }; }
      if (enc.status === 'won') {
        run.currentIdx = (run.currentIdx || 0) + 1;
        if (run.currentIdx >= run.encounters.length) { var res = EG.completeDeepBand(s, run); return { state: 'band_won', result: res, band: run.band }; }
        return { state: 'encounter_won', next: run.encounters[run.currentIdx].mode };
      }
      return { state: 'running' };
    }, { state: 'idle' });
  }
  function deepBandAbandon(s) { var EG = dep('ENDGAME'); if (EG && s) guard('deepBandAbandon', function () { EG.ensureEndgame(s).deepBand.active = null; }, null); return { ok: true }; }
  // The highest band a sensible autopilot (escorts first, repair when the dish is below 70%) clears with this squad: the panel's "rated for" line.
  function deepBandRating(s, ctl) {
    var EG = dep('ENDGAME'); if (!EG || !s) return 0;
    return guard('deepBandRating', function () {
      var seed = s.seed || 1, best = 0, miss = 0;
      for (var b = 1; b <= 400 && miss < 2; b++) {
        var st = dbStrength(ctl, b), run = EG.genDeepBand(seed, b), allWon = true;
        for (var i = 0; i < run.encounters.length && allWon; i++) {
          var e = run.encounters[i], sc = run.scale || 1;
          e.squadDps = e.squadDps / sc * st.dmg; e.squadMaxHp = Math.max(1, Math.round(e.squadMaxHp / sc * st.hp)); e.squadHp = e.squadMaxHp;
          var t = 0;
          while (e.status === 'active' && t < 300) {
            var o = e.mode === 'convoy' ? { focus: 'escorts' } : e.mode === 'last_stand' && e.dishHp < e.dishMaxHp * 0.7 ? { repairRate: e.dishMaxHp * DB_REPAIR_FRAC, squadDps: e.squadDps * DB_REPAIR_DPS_MUL } : {};
            EG.tickDeepBandEncounter(e, 0.25, o); t += 0.25;
          }
          if (e.status !== 'won') allWon = false;
        }
        if (allWon) { best = b; miss = 0; } else miss++;
      }
      return best;
    }, 0);
  }

  // ---------------------------------------------------------------- Sector Handover and Carrier Lock panels (Wave 5 slice 2c)
  var CARRIER_RECORD_LABEL = { deepestBand: 'Deepest Deep-Band', totalFirmwareMastery: 'Firmware mastery', totalSubLvl: 'Subroutine levels', alienCapitals: 'Alien capitals taken', chipsTuned: 'Patchbay chip tunes', handovers: 'Sector Handovers' };
  var CARRIER_RECORD_ORDER = ['deepestBand', 'totalFirmwareMastery', 'totalSubLvl', 'alienCapitals', 'chipsTuned', 'handovers'];
  // Laws whose effect is live in the sim today
  var LAW_LIVE = { dual_firmware: true, auto_low_bands: true, extra_jumper: true, uncapped_overdrive: true };
  // the second firmware's list: every core firmware of the one table the player has opened, Standard too, each with what it gives at 60%.
  // A Redline never runs second. `limit`: what the second firmware cannot undo while a Redline runs first ('' without one).
  function dualOptions(s) {
    var IC = dep('INTERCONNECT'); if (!IC || !IC.FIRMWARE) return [];
    return IC.FIRMWARE_IDS.filter(function (id) { return !IC.FIRMWARE[id].redline && IC.firmwareOpen(s, id); }).map(function (id) {
      return { id: id, name: IC.FIRMWARE[id].name, primary: id === (s.build || 'baseline'), effects: IC.firmwareEffects(id, IC.FIRMWARE_SECOND), limit: dualLimit(s, id) };
    });
  }
  function dualLimit(s, id) {
    var IC = dep('INTERCONNECT'), run = IC && IC.FIRMWARE[s.build], two = IC && IC.FIRMWARE[id];
    if (!run || !run.redline || !run.dark || !run.dark.casts || !two || !(two.mul || []).some(function (r) { return r[0] === 'bcDmg'; })) return '';
    return two.name + ' at 60% cannot override ' + run.name + '. Casts in raids stay dark. Charging and cap still apply.';
  }
  var AUTO_SWEEP_COOLDOWN_S = 600;
  function handoverView(s) {
    var EG = dep('ENDGAME');
    if (!EG || !s || typeof s !== 'object') return null;
    return guard('handoverView', function () {
      var eg = EG.ensureEndgame(s), p = EG.sectorHandoverPreview(s), lib = 0, off = 0, k;
      if (s.liberated && typeof s.liberated === 'object') for (k in s.liberated) lib += num(s.liberated[k], 0);
      var W = s.galaxy && s.galaxy.worlds; if (W && typeof W === 'object') for (k in W) if (W[k] && W[k].owned && k !== 'kerros' && !W[k].fed) off++;
      return { eligible: p.eligible, reason: p.reason, relays: p.stabilizedRelays, minRelays: p.minRelays, handovers: p.handoversBefore, next: p.nextHandover,
        beacons: { now: eg.relayBeacons, gain: p.beaconsGained, after: p.totalBeaconsAfter },
        dividend: { before: p.dividendMulBefore, after: p.dividendMulAfter }, dp: { before: p.dpMulBefore, after: p.dpMulAfter },
        sockets: { before: p.socketsBefore, after: p.socketsAfter }, db: { before: p.carrierDbBefore, after: p.carrierDbAfter },
        loses: { liberated: lib, worlds: off, record: num(s.record, 0) } };
    }, null);
  }
  function handoverPerform(s) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'Sector Handover is not available.' };
    return guard('handoverPerform', function () {
      var r = EG.performSectorHandover(s); touch(s);
      if (!r.ok) return { ok: false, msg: r.reason || 'Not ready for a Sector Handover.' };
      if (root && root.SNS && root.SNS.handoverRelease) root.SNS.handoverRelease(s);   // the sector itself goes back, not only its counts (28 Dec 2026)
      return r;
    }, { ok: false, msg: 'Could not run the Sector Handover.' });
  }
  function carrierView(s) {
    var EG = dep('ENDGAME');
    if (!EG || !s || typeof s !== 'object') return null;
    return guard('carrierView', function () {
      var eg = EG.ensureEndgame(s), lock = EG.syncCarrierLock(s), db = lock.db, rec = lock.records, mods = EG.computeEndgameMods(s), mul = 1, i;
      var rows = (mods.mul && mods.mul.alloy) || []; for (i = 0; i < rows.length; i++) if (/^Carrier Lock/.test(rows[i][0])) mul = rows[i][1];
      var ids = Object.keys(EG.BROADCAST_LAWS).sort(function (a, b) { return EG.BROADCAST_LAWS[a].minDb - EG.BROADCAST_LAWS[b].minDb; }), next = null;
      var laws = ids.map(function (id) {
        var L = EG.BROADCAST_LAWS[id], on = EG.hasBroadcastLaw(s, id);
        if (!on && !next) next = { id: id, name: L.name, minDb: L.minDb, toGo: Math.max(0, Math.round((L.minDb - db) * 10) / 10) };
        return { id: id, name: L.name, minDb: L.minDb, desc: L.desc, unlocked: on, live: LAW_LIVE[id] !== false };
      });
      var maxAuto = Math.floor(num(eg.deepBand.highestCleared, 0) * 0.5), wait = s.w5 && typeof s.w5.autoSweepAt === 'number' ? Math.max(0, s.w5.autoSweepAt + AUTO_SWEEP_COOLDOWN_S - num(s.t, 0)) : 0;
      return { db: db, bestDb: num(eg.carrier.bestDb, 0), mul: mul, laws: laws, next: next,
        records: CARRIER_RECORD_ORDER.map(function (k) { return { id: k, label: CARRIER_RECORD_LABEL[k], value: num(rec[k], 0) }; }),
        dual: { unlocked: EG.hasBroadcastLaw(s, 'dual_firmware'), primary: s.build || 'baseline', secondary: eg.carrier.secondaryFirmware || null,
          options: dualOptions(s) },
        autoSweep: { unlocked: EG.hasBroadcastLaw(s, 'auto_low_bands'), band: maxAuto, wait: wait, cooldown: AUTO_SWEEP_COOLDOWN_S, active: !!eg.deepBand.active } };
    }, null);
  }
  // Auto-Sweep Low Bands law: resolves a band up to half the deepest one cleared. The module gives it no cost, so the bridge adds a game-time cooldown.
  function carrierAutoSweep(s) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'Auto-Sweep is not available.' };
    return guard('carrierAutoSweep', function () {
      var v = carrierView(s); if (!v) return { ok: false, msg: 'Auto-Sweep is not available.' };
      if (!v.autoSweep.unlocked) return { ok: false, msg: 'Requires the Auto-Sweep Low Bands law.' };
      if (v.autoSweep.active) return { ok: false, msg: 'Finish or abandon the sweep in progress first.' };
      if (v.autoSweep.band < 1) return { ok: false, msg: 'Clear Band 2 first: Auto-Sweep covers half your deepest band.' };
      if (v.autoSweep.wait > 0) return { ok: false, msg: 'Auto-Sweep is recharging.' };
      var r = EG.autoSweepBand(s, v.autoSweep.band); touch(s); if (!r.ok) return { ok: false, msg: r.msg || 'Auto-Sweep failed.' };
      w5(s).autoSweepAt = num(s.t, 0); return r;
    }, { ok: false, msg: 'Auto-Sweep failed.' });
  }

  function carrierSetSecondary(s, fwId) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'Carrier Lock is not available.' };
    return guard('carrierSetSecondary', function () {
      EG.ensureEndgame(s);
      if (fwId && fwId === s.build) return { ok: false, msg: 'Your second firmware must differ from the one you rolled back with.' };
      var r = EG.setSecondaryFirmware(s, fwId || null); touch(s); return r;
    }, { ok: false, msg: 'Could not change the second firmware.' });
  }

  // ---------------------------------------------------------------- Relay Frequency Code (blueprint share) panel
  // The code holds the home base's layout (buildings, turrets with their Base Defense role, Blast Barricades). endgame.js names the roles
  // standard / kinetic / emp / rail / flak / interceptor; Base Defense has autocannon / rail / arc / repair, so four of them are paired up here.
  var RFC_TO_CODE = { autocannon: 'standard', rail: 'rail', arc: 'emp', repair: 'interceptor' };
  var RFC_FROM_CODE = { standard: 'autocannon', kinetic: 'autocannon', rail: 'rail', emp: 'arc', flak: 'arc', interceptor: 'repair' };
  function blueprintExport(s) {
    var EG = dep('ENDGAME'), BD = dep('BASEDEF'); if (!EG || !s) return { ok: false, msg: 'Relay Frequency Codes are not available.' };
    return guard('blueprintExport', function () {
      var L = s.baseLayout || {}, b = [], t = [], bar = [], id, e;
      for (id in L) {
        e = L[id]; if (!e || typeof e !== 'object' || !isFinite(e.x) || !isFinite(e.z)) continue;
        if (e.kind === 'turret' || /^turret_/.test(id)) t.push({ id: id, x: e.x, z: e.z, lvl: e.lvl || 1, role: RFC_TO_CODE[BD ? BD.getTurretRole(s, id) : 'autocannon'] || 'standard' });
        else b.push({ id: id, x: e.x, z: e.z, lvl: e.lvl || 1, status: e.status === 'building' ? 'building' : 'built' });
      }
      ((s.basedef && s.basedef.barricades) || []).forEach(function (r) { if (r && isFinite(r.x) && isFinite(r.z)) bar.push({ id: String(r.id || 'bar'), x: r.x, z: r.z, rot: num(r.angle, 0), len: num(r.length, 3), tier: r.level || 1 }); });
      if (!b.length && !t.length) return { ok: false, msg: 'Build something at Forward Command first: there is no layout to share yet.' };
      var eg = EG.ensureEndgame(s);
      var code = EG.encodeBaseBlueprint({ buildings: b, turrets: t, barricades: bar }, { name: 'Forward Command', band: eg.deepBand.highestCleared, carrierDb: EG.carrierAmplitudeDb(s, { skipWrite: true }), seed: s.seed });
      return { ok: true, code: code, stats: { buildings: b.length, turrets: t.length, barricades: bar.length } };
    }, { ok: false, msg: 'This layout could not be turned into a code (a structure is outside the plateau).' });
  }
  function blueprintCheck(s, code) {
    var EG = dep('ENDGAME'); if (!EG || !s) return { ok: false, msg: 'Relay Frequency Codes are not available.' };
    return guard('blueprintCheck', function () {
      var d = EG.decodeBaseBlueprint(code); if (!d.ok) return { ok: false, msg: d.msg };
      var L = s.baseLayout || {}, match = 0, differ = 0, missing = 0;
      d.layout.turrets.forEach(function (tr) {
        var cur = L[tr.id];
        if (cur && (cur.kind === 'turret' || /^turret_/.test(tr.id))) { match++; var BD = dep('BASEDEF'); if (BD && BD.getTurretRole(s, tr.id) !== RFC_FROM_CODE[tr.role]) differ++; } else missing++;
      });
      return { ok: true, stats: d.stats, meta: d.meta, turretsMatched: match, rolesToChange: differ, turretsMissing: missing };
    }, { ok: false, msg: 'Could not read that code.' });
  }
  // Applying a code sets the Base Defense role of every turret the player already has at that id. It places nothing, moves nothing, costs nothing.
  function blueprintApply(s, code) {
    var EG = dep('ENDGAME'), BD = dep('BASEDEF'); if (!EG || !BD || !s) return { ok: false, msg: 'Relay Frequency Codes are not available.' };
    return guard('blueprintApply', function () {
      var d = EG.decodeBaseBlueprint(code); if (!d.ok) return { ok: false, msg: d.msg };
      var L = s.baseLayout || {}, set = 0;
      d.layout.turrets.forEach(function (tr) {
        var cur = L[tr.id], role = RFC_FROM_CODE[tr.role];
        if (cur && (cur.kind === 'turret' || /^turret_/.test(tr.id)) && role && BD.getTurretRole(s, tr.id) !== role && BD.setTurretRole(s, tr.id, role).ok) set++;
      });
      touch(s); return { ok: true, rolesSet: set };
    }, { ok: false, msg: 'Could not apply that code.' });
  }

  return {
    carrierSetSecondary: carrierSetSecondary, rollbackMastery: rollbackMastery, blueprintExport: blueprintExport, blueprintCheck: blueprintCheck, blueprintApply: blueprintApply,
    handoverView: handoverView, handoverPerform: handoverPerform, carrierView: carrierView, carrierAutoSweep: carrierAutoSweep,
    patchbayView: patchbayView, patchbayInstall: patchbayInstall, patchbayTune: patchbayTune, patchbayPreset: patchbayPreset, settleChips: settleChips,
    deepBandView: deepBandView, deepBandStart: deepBandStart, deepBandTick: deepBandTick, deepBandAbandon: deepBandAbandon, deepBandRating: deepBandRating,
    defenseView: defenseView, defenseBrief: defenseBrief, defenseAuto: defenseAuto, defenseSetRole: defenseSetRole,
    defenseLaunch: defenseLaunch, defensePick: defensePick, defenseCall: defenseCall, defenseTool: defenseTool, defenseFallBack: defenseFallBack, defenseTests: defenseTests, defenseCast: defenseCast, defenseFocus: defenseFocus, defenseScramble: defenseScramble, defenseOrder: defenseOrder, defenseFunnel: defenseFunnel,
    barricadeList: barricadeList, barricadeAdd: barricadeAdd, barricadeAuto: barricadeAuto, barricadeNudge: barricadeNudge, barricadeUpgrade: barricadeUpgrade, barricadeRemove: barricadeRemove,
    VERSION: VERSION, MOD_FLOOR: MOD_FLOOR, MOD_CEIL: MOD_CEIL, LORE_COOLDOWN_SECS: LORE_COOLDOWN_SECS,
    configure: configure, status: status, clearErrors: clearErrors,
    initWave5State: initWave5State, migrateWave5Save: migrateWave5Save,
    composeWave5Mods: composeWave5Mods, touch: touch, rates: rates, tickWave5: tickWave5,
    nextLore: nextLore, tickLore: tickLore, markLoreRead: markLoreRead, loreView: loreView, flavorFor: flavorFor, leadText: leadText,
    systemIds: systemIds, getInspectorLinkMeta: getInspectorLinkMeta, getUiSnapshot: getUiSnapshot,
  };
});
