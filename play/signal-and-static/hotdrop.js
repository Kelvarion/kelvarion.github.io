// Signal and Static: Ruling 260 45-Second "Hot Drop" Action Prologue State Machine.
// Standalone, zero-dependency UMD/IIFE module exporting window.SNS_HOTDROP and module.exports.
// Arc: Dropship Alpha touchdown -> Riflemen open fire with orange laser bolts ->
//      Beat 1: tap 1 Boom Beach Flare to dodge mortar cone ->
//      Beat 2: fire 1 Lantern Spike to shatter STATIC Jammer ->
//      Forward Command reclaimed -> seamless Act I handoff.
// Instant skipHotDrop(s) for veterans & auto-skipped on Rollback #1+.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SNS_HOTDROP = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var TOTAL_DURATION = 45;
  var ORANGE_LASER_HEX = '#ff7a1a';

  var PHASE_ORDER = ['touchdown', 'engage', 'beat1_flare', 'beat2_spike', 'reclaim', 'complete'];

  var PHASES = {
    touchdown: {
      id: 'touchdown',
      index: 0,
      startSec: 0,
      endSec: 8,
      title: 'Dropship Alpha Touchdown',
      prompt: 'Dropship Alpha breaching Kerros cloud deck — deploying Riflemen.',
      radio: 'Wren: "Ramp down! Guns hot — keep the ridge clear while Forward Command boots!"',
      interactive: false,
    },
    engage: {
      id: 'engage',
      index: 1,
      startSec: 8,
      endSec: 14,
      title: 'First Contact',
      prompt: 'Riflemen engaging STATIC pickets with orange laser bursts.',
      radio: 'Pike: "Orange tracers on target! Wait — mortar lock on our position!"',
      interactive: false,
    },
    beat1_flare: {
      id: 'beat1_flare',
      index: 2,
      startSec: 14,
      endSec: 26,
      title: 'Beat 1 · Toss Rally Flare',
      prompt: 'Tap a safe flank to drop 1 Boom Beach Flare and pull Riflemen out of the mortar cone!',
      radio: 'Wren: "Drop a Flare on the flank — move the squad before that shell lands!"',
      interactive: true,
      action: 'flare',
    },
    beat2_spike: {
      id: 'beat2_spike',
      index: 3,
      startSec: 26,
      endSec: 38,
      title: 'Beat 2 · Shatter the Jammer',
      prompt: 'Lantern charged! Fire 1 Signal Spike directly at the STATIC Jammer tower.',
      radio: 'SIGNAL: "Lantern uplink hot. One Signal Spike will shatter the STATIC Jammer."',
      interactive: true,
      action: 'spike',
    },
    reclaim: {
      id: 'reclaim',
      index: 4,
      startSec: 38,
      endSec: 45,
      title: 'Forward Command Reclaimed',
      prompt: 'STATIC Jammer destroyed — Forward Command relay locking onto SIGNAL.',
      radio: 'Wren: "Beacon is green! Forward Command is ours. Welcome back, SIGNAL."',
      interactive: false,
    },
    complete: {
      id: 'complete',
      index: 5,
      startSec: 45,
      endSec: 45,
      title: 'Act I · Forward Command Online',
      prompt: 'Prologue complete. Seamless handoff to Act I.',
      radio: '',
      interactive: false,
    },
  };

  function safePos(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function makeInitialSquad() {
    return [
      { id: 'r1', callsign: 'Pike',  role: 'lancer', x: 10.5, z: 1.5, hp: 100, maxHp: 100, firing: false, laserColor: ORANGE_LASER_HEX },
      { id: 'r2', callsign: 'Mora',  role: 'lancer', x: 11.2, z: -0.6, hp: 100, maxHp: 100, firing: false, laserColor: ORANGE_LASER_HEX },
      { id: 'r3', callsign: 'Brand', role: 'lancer', x: 10.0, z: -1.8, hp: 100, maxHp: 100, firing: false, laserColor: ORANGE_LASER_HEX },
    ];
  }

  function makeHandoff(skipped, reason) {
    return {
      screen: 'base',
      targetBase: 'hq',
      act: 1,
      nextStage: 0,
      skipped: !!skipped,
      reason: reason || (skipped ? 'skipped' : 'reclaimed'),
      banner: skipped ? 'Forward Command Online — Act I Ready' : 'Forward Command Reclaimed — Act I Online',
      rewards: skipped ? { alloy: 0, power: 0 } : { alloy: 40, power: 15 },
    };
  }

  function shouldStartHotDrop(s) {
    if (!s || typeof s !== 'object') return true;
    // Auto-skip on Rollback #1+
    if (safePos(s.rollbacks) >= 1) return false;
    // Auto-skip for saves that already completed or skipped the prologue
    if (s.hotDrop && (s.hotDrop.completed || s.hotDrop.skipped)) return false;
    // Auto-skip for veteran / already-progressed saves
    if (safePos(s.stage) > 0) return false;
    if (s.stats && (safePos(s.stats.raidsWon) > 0 || safePos(s.stats.won) > 0)) return false;
    return true;
  }

  function ensureHotDropState(s) {
    if (!s || typeof s !== 'object') return null;
    if (!s.hotDrop || typeof s.hotDrop !== 'object') {
      s.hotDrop = {
        active: false,
        completed: false,
        skipped: false,
        autoSkippedReason: null,
        phase: 'touchdown',
        elapsed: 0,
        phaseElapsed: 0,
        totalDuration: TOTAL_DURATION,
        dropship: { callsign: 'Dropship Alpha', altitude: 28, landed: false, rampOpen: false, x: 15.5, z: 0 },
        riflemen: makeInitialSquad(),
        laserBolts: [],
        laserStyle: { color: ORANGE_LASER_HEX, label: 'orange_laser', boltsFired: 0 },
        mortar: { active: false, x: 10.6, z: -0.3, radius: 4.5, warnRemaining: 0, impacted: false, dodged: false },
        flare: { used: false, x: null, z: null, atSec: null },
        jammer: { id: 'static_jammer_01', name: 'STATIC Jammer', x: -3.5, z: -1.5, hp: 180, maxHp: 180, shieldActive: true, shattered: false },
        lantern: { ready: false, spikeFired: false, targetId: null, atSec: null },
        forwardCommandReclaimed: false,
        handoff: null,
        events: [],
      };
    }
    return s.hotDrop;
  }

  function applyReclaimRewards(s, hd) {
    if (!s || !hd || hd._rewardsGranted) return;
    hd._rewardsGranted = true;
    if (!hd.skipped) {
      if (!s.res || typeof s.res !== 'object') s.res = { alloy: 0, power: 0, data: 0, salvage: 0, keys: 0 };
      s.res.alloy = safePos(s.res.alloy) + 40;
      s.res.power = safePos(s.res.power) + 15;
    }
    if (!s.flags || typeof s.flags !== 'object') s.flags = {};
    s.flags.hotDropDone = true;
    s.flags.forwardCommandReclaimed = true;
  }

  function startHotDrop(s, opts) {
    if (!s || typeof s !== 'object') return { ok: false, msg: 'Invalid state.' };
    opts = opts || {};
    var hd = ensureHotDropState(s);

    if (!opts.force && !shouldStartHotDrop(s)) {
      var reason = safePos(s.rollbacks) >= 1 ? 'rollback_auto_skip' : 'veteran_auto_skip';
      hd.active = false;
      hd.completed = true;
      hd.skipped = true;
      hd.autoSkippedReason = reason;
      hd.phase = 'complete';
      hd.forwardCommandReclaimed = true;
      hd.handoff = makeHandoff(true, reason);
      applyReclaimRewards(s, hd);
      return { ok: true, started: false, skipped: true, reason: reason, handoff: hd.handoff };
    }

    // Reset fresh prologue state
    s.hotDrop = null;
    hd = ensureHotDropState(s);
    hd.active = true;
    hd.phase = 'touchdown';
    hd.events.push({ t: 0, type: 'start', text: 'Dropship Alpha inbound on Forward Command.' });
    return { ok: true, started: true, skipped: false, phase: hd.phase, view: getHotDropView(s) };
  }

  function skipHotDrop(s, reason) {
    if (!s || typeof s !== 'object') return { ok: false, msg: 'Invalid state.' };
    var hd = ensureHotDropState(s);
    hd.active = false;
    hd.completed = true;
    hd.skipped = true;
    hd.autoSkippedReason = reason || 'player_skip';
    hd.phase = 'complete';
    hd.forwardCommandReclaimed = true;
    hd.jammer.hp = 0;
    hd.jammer.shieldActive = false;
    hd.jammer.shattered = true;
    hd.handoff = makeHandoff(true, hd.autoSkippedReason);
    hd.events.push({ t: hd.elapsed, type: 'skip', text: 'Hot Drop skipped — jumping directly to Act I.' });
    applyReclaimRewards(s, hd);
    return { ok: true, skipped: true, phase: 'complete', handoff: hd.handoff };
  }

  function enterPhase(hd, nextPhase, eventText) {
    if (hd.phase === nextPhase) return;
    hd.phase = nextPhase;
    hd.phaseElapsed = 0;
    if (eventText) hd.events.push({ t: Math.round(hd.elapsed * 10) / 10, type: 'phase_' + nextPhase, text: eventText });
  }

  function spawnOrangeVolley(hd, dt) {
    // Advance existing bolts and spawn fresh orange laser bolts while Riflemen are firing
    var kept = [];
    for (var i = 0; i < hd.laserBolts.length; i++) {
      var b = hd.laserBolts[i];
      b.t += dt;
      if (b.t < b.dur) kept.push(b);
    }
    hd.laserBolts = kept;

    if (hd.phase === 'engage' || hd.phase === 'beat1_flare' || hd.phase === 'beat2_spike') {
      for (var r = 0; r < hd.riflemen.length; r++) {
        var unit = hd.riflemen[r];
        unit.firing = true;
        hd.laserStyle.boltsFired++;
        hd.laserBolts.push({
          fromId: unit.id,
          x0: unit.x,
          z0: unit.z,
          x1: hd.jammer.x + (r - 1) * 1.1,
          z1: hd.jammer.z + (r - 1) * 0.6,
          color: ORANGE_LASER_HEX,
          t: 0,
          dur: 0.35,
        });
      }
    } else {
      for (var u = 0; u < hd.riflemen.length; u++) hd.riflemen[u].firing = false;
    }
  }

  function triggerFlare(s, x, z) {
    if (!s || typeof s !== 'object' || !s.hotDrop) return { ok: false, msg: 'Hot Drop is not active.' };
    var hd = s.hotDrop;
    if (!hd.active || hd.completed) return { ok: false, msg: 'Hot Drop already finished.' };
    if (hd.flare.used) return { ok: false, msg: 'Rally Flare already deployed.' };
    if (hd.phase !== 'beat1_flare' && hd.phase !== 'engage') {
      return { ok: false, msg: 'Flare is only required during the mortar lock beat.', phase: hd.phase };
    }

    // Ensure safe flank destination outside the mortar cone
    var fx = Number.isFinite(Number(x)) ? Number(x) : 4.2;
    var fz = Number.isFinite(Number(z)) ? Number(z) : 5.4;
    var distFromMortar = Math.hypot(fx - hd.mortar.x, fz - hd.mortar.z);
    if (distFromMortar < hd.mortar.radius + 1.0) {
      // Nudge cleanly to safe flank rim so the player always feels crisp responsiveness
      var ang = Math.atan2(fz - hd.mortar.z, fx - hd.mortar.x) || 0.9;
      fx = Math.round((hd.mortar.x + Math.cos(ang) * (hd.mortar.radius + 2.0)) * 10) / 10;
      fz = Math.round((hd.mortar.z + Math.sin(ang) * (hd.mortar.radius + 2.0)) * 10) / 10;
    }

    hd.flare = { used: true, x: fx, z: fz, atSec: hd.elapsed };
    for (var i = 0; i < hd.riflemen.length; i++) {
      hd.riflemen[i].x = fx + (i - 1) * 0.85;
      hd.riflemen[i].z = fz + (i === 1 ? 0.7 : -0.4);
    }
    hd.mortar.active = false;
    hd.mortar.impacted = true;
    hd.mortar.dodged = true;
    hd.mortar.warnRemaining = 0;
    hd.lantern.ready = true;
    hd.events.push({ t: Math.round(hd.elapsed * 10) / 10, type: 'flare', text: 'Boom Beach Flare deployed — Riflemen dodged the STATIC mortar cone!' });

    enterPhase(hd, 'beat2_spike', 'Lantern Signal online — target the STATIC Jammer with Signal Spike!');
    return {
      ok: true,
      phase: hd.phase,
      mortarDodged: true,
      flare: Object.assign({}, hd.flare),
      lanternReady: hd.lantern.ready,
    };
  }

  function triggerLanternSpike(s, targetId) {
    if (!s || typeof s !== 'object' || !s.hotDrop) return { ok: false, msg: 'Hot Drop is not active.' };
    var hd = s.hotDrop;
    if (!hd.active || hd.completed) return { ok: false, msg: 'Hot Drop already finished.' };
    if (hd.lantern.spikeFired) return { ok: false, msg: 'Lantern Spike already fired.' };
    if (hd.phase !== 'beat2_spike') {
      return { ok: false, msg: 'Complete Beat 1 (Flare dodge) before firing the Lantern Spike.', phase: hd.phase };
    }

    var tid = targetId || hd.jammer.id;
    hd.lantern.ready = false;
    hd.lantern.spikeFired = true;
    hd.lantern.targetId = tid;
    hd.lantern.atSec = hd.elapsed;

    hd.jammer.hp = 0;
    hd.jammer.shieldActive = false;
    hd.jammer.shattered = true;
    hd.forwardCommandReclaimed = true;

    hd.events.push({ t: Math.round(hd.elapsed * 10) / 10, type: 'spike', text: 'Lantern Signal Spike shattered the STATIC Jammer!' });
    enterPhase(hd, 'reclaim', 'Forward Command relay reclaimed — switching beacon to SIGNAL.');

    return {
      ok: true,
      phase: hd.phase,
      jammerShattered: true,
      forwardCommandReclaimed: true,
      targetId: tid,
    };
  }

  function finishHotDrop(s, hd) {
    hd.active = false;
    hd.completed = true;
    hd.skipped = false;
    hd.forwardCommandReclaimed = true;
    hd.phase = 'complete';
    hd.elapsed = Math.min(TOTAL_DURATION, Math.max(hd.elapsed, 0));
    hd.handoff = makeHandoff(false, 'reclaimed');
    hd.events.push({ t: Math.round(hd.elapsed * 10) / 10, type: 'complete', text: 'Seamless Act I handoff complete.' });
    applyReclaimRewards(s, hd);
    return hd.handoff;
  }

  function tickHotDrop(s, dt) {
    if (!s || typeof s !== 'object' || !s.hotDrop) return null;
    var hd = s.hotDrop;
    if (!hd.active || hd.completed) return getHotDropView(s);

    var step = safePos(dt);
    if (step <= 0) return getHotDropView(s);

    hd.elapsed += step;
    hd.phaseElapsed += step;

    if (hd.phase === 'touchdown') {
      var frac = Math.min(1, hd.phaseElapsed / 6.5);
      hd.dropship.altitude = Math.max(0, Math.round((28 * (1 - frac)) * 10) / 10);
      if (frac >= 1) {
        hd.dropship.landed = true;
        hd.dropship.rampOpen = true;
      }
      if (hd.phaseElapsed >= 8) {
        hd.dropship.altitude = 0;
        hd.dropship.landed = true;
        hd.dropship.rampOpen = true;
        enterPhase(hd, 'engage', 'Riflemen deployed — opening fire with orange laser bolts.');
      }
    } else if (hd.phase === 'engage') {
      if (hd.phaseElapsed >= 6) {
        hd.mortar.active = true;
        hd.mortar.warnRemaining = 12;
        enterPhase(hd, 'beat1_flare', 'STATIC mortar cone painted on Riflemen — tap Flare to dodge!');
      }
    } else if (hd.phase === 'beat1_flare') {
      if (hd.mortar.active) {
        hd.mortar.warnRemaining = Math.max(0, hd.mortar.warnRemaining - step);
        // Gentle safety assist if player lets Beat 1 timer run all the way out: Wren fires emergency flare
        if (hd.phaseElapsed >= 12 && !hd.flare.used) {
          triggerFlare(s, 4.2, 5.4);
        }
      }
    } else if (hd.phase === 'beat2_spike') {
      hd.lantern.ready = true;
      // Gentle safety assist if Beat 2 timer expires without manual tap so prologue never stalls past 45s
      if (hd.phaseElapsed >= 12 && !hd.lantern.spikeFired) {
        triggerLanternSpike(s, hd.jammer.id);
      }
    } else if (hd.phase === 'reclaim') {
      if (hd.phaseElapsed >= 7 || hd.elapsed >= TOTAL_DURATION) {
        finishHotDrop(s, hd);
      }
    }

    spawnOrangeVolley(hd, step);

    // Hard 45s cap guarantee so prologue always hands off cleanly within budget
    if (hd.active && hd.elapsed >= TOTAL_DURATION) {
      if (!hd.flare.used) triggerFlare(s, 4.2, 5.4);
      if (!hd.lantern.spikeFired) triggerLanternSpike(s, hd.jammer.id);
      finishHotDrop(s, hd);
    }

    return getHotDropView(s);
  }

  function getHotDropView(s) {
    var hd = s && s.hotDrop;
    if (!hd) return null;
    var pDef = PHASES[hd.phase] || PHASES.complete;
    return {
      active: !!hd.active,
      completed: !!hd.completed,
      skipped: !!hd.skipped,
      autoSkippedReason: hd.autoSkippedReason || null,
      phase: hd.phase,
      phaseTitle: pDef.title,
      prompt: pDef.prompt,
      radio: pDef.radio,
      interactive: !!pDef.interactive,
      expectedAction: pDef.action || null,
      elapsed: Math.round(hd.elapsed * 100) / 100,
      remaining: Math.max(0, Math.round((TOTAL_DURATION - hd.elapsed) * 100) / 100),
      progress: Math.min(1, hd.elapsed / TOTAL_DURATION),
      dropship: Object.assign({}, hd.dropship),
      riflemen: hd.riflemen.map(function (u) { return Object.assign({}, u); }),
      laserBolts: hd.laserBolts.map(function (b) { return Object.assign({}, b); }),
      laserColor: ORANGE_LASER_HEX,
      boltsFired: hd.laserStyle.boltsFired,
      mortar: Object.assign({}, hd.mortar),
      flare: Object.assign({}, hd.flare),
      jammer: Object.assign({}, hd.jammer),
      lantern: Object.assign({}, hd.lantern),
      forwardCommandReclaimed: !!hd.forwardCommandReclaimed,
      handoff: hd.handoff ? Object.assign({}, hd.handoff) : null,
      canSkip: !!hd.active && !hd.completed,
    };
  }

  return {
    TOTAL_DURATION: TOTAL_DURATION,
    ORANGE_LASER_HEX: ORANGE_LASER_HEX,
    PHASES: PHASES,
    PHASE_ORDER: PHASE_ORDER,
    shouldStartHotDrop: shouldStartHotDrop,
    startHotDrop: startHotDrop,
    tickHotDrop: tickHotDrop,
    triggerFlare: triggerFlare,
    triggerLanternSpike: triggerLanternSpike,
    skipHotDrop: skipHotDrop,
    getHotDropView: getHotDropView,
  };
});
