// Signal and Static: the chirps of squad orders and the warning that a building is under fire: when each may play, and its sound.
// The sound is a recording (SFX.recorded, beta.58); the oscillators below play only where there is none.
// Implements:
//   - Grok Ruling 254 C17: Brood War-style per-cue overlap-throttled order comms
//     (ord_move, ord_focus, ord_hold, ord_retreat, ord_flare)
//   - Ruling 249 Part B #4: Spatialized 2-note under-attack warning sting with 7s
//     quiet gate & Reprint Bay alarm non-overlap + rising uplink tension harmonic
//     chord (0.80 -> 1.00)
// Standalone UMD/IIFE.

(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SNS_COMMS_SFX = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  const clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  // Canonical per-cue cooldowns (ms) for Brood War-style overlap throttling
  const ORDER_COOLDOWN_MS = {
    ord_move: 140,
    ord_focus: 160,
    ord_hold: 160,
    ord_retreat: 220,
    ord_flare: 260,
  };
  const GLOBAL_ORDER_GAP_MS = 55;
  const UNDER_ATTACK_COOLDOWN_MS = 7000; // quiet gate (Ruling 362: 6 to 8 s)
  const UPLINK_STEP_COOLDOWN_MS = 320;
  const UPLINK_THRESHOLD = 0.80;

  const ORDER_ALIASES = {
    move: 'ord_move',
    ord_move: 'ord_move',
    focus: 'ord_focus',
    ord_focus: 'ord_focus',
    hold: 'ord_hold',
    ord_hold: 'ord_hold',
    retreat: 'ord_retreat',
    ord_retreat: 'ord_retreat',
    flare: 'ord_flare',
    ord_flare: 'ord_flare',
  };

  let audioCtx = null;
  let customClock = null;
  let enabled = true;
  let masterVol = 0.72;
  let lastAnyOrderAt = -Infinity;
  let lastOrderAt = Object.create(null);
  let lastUnderAttackAt = -Infinity;
  let reprintAlarmUntil = -Infinity;
  let lastUplinkAt = -Infinity;
  let uplinkResolved = false;
  let activeOrderEnds = [];
  const MAX_ORDER_VOICES = 3;

  function nowMs() {
    if (typeof customClock === 'function') {
      return Number(customClock()) || 0;
    }
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function isMutedByHost() {
    if (!enabled || masterVol <= 0) return true;
    try {
      if (root && root.SFX && root.SFX.enabled === false) return true;
    } catch (_) { /* ignore host access errors */ }
    return false;
  }

  function isReprintAlarmActive(now, opts) {
    if (opts && opts.reprintAlarmActive) return true;
    if (now < reprintAlarmUntil) return true;
    try {
      const live = root && root.SFX && root.SFX.__qa && root.SFX.__qa.live;
      if (live && typeof live.recent === 'function' && live.recent('resp_print', 2.0)) {
        return true;
      }
    } catch (_) { /* ignore */ }
    return false;
  }

  // the game's own mix (sfx.js): playing through it means the volume sliders and the limiter apply here too
  function hostOut() {
    try { return root && root.SFX && typeof root.SFX.output === 'function' ? root.SFX.output() : null; } catch (_) { return null; }
  }

  // the recording, played by the game's own sound engine: true, false (something more urgent is speaking) or null (none here)
  function recorded(name, pan) {
    try { return root && root.SFX && typeof root.SFX.recorded === 'function' ? root.SFX.recorded(name, { pan: clamp(Number(pan) || 0, -1, 1) }) : null; } catch (_) { return null; }
  }

  function ensureContext(explicitCtx) {
    if (explicitCtx) {
      audioCtx = explicitCtx;
      return audioCtx;
    }
    const host = hostOut();
    if (host) {
      audioCtx = host.ctx;
      return audioCtx;
    }
    if (audioCtx) return audioCtx;
    if (!root) return null;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      audioCtx = new AC({ latencyHint: 'interactive' });
      if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try {
          const p = audioCtx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (_) { /* ignore */ }
      }
    } catch (_) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function setParam(param, value, atTime) {
    if (!param) return;
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(value, atTime);
    } else if ('value' in param) {
      param.value = value;
    }
  }

  function expRamp(param, value, endTime) {
    if (!param) return;
    const safeVal = Math.max(0.0001, value);
    if (typeof param.exponentialRampToValueAtTime === 'function') {
      param.exponentialRampToValueAtTime(safeVal, endTime);
    } else if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(safeVal, endTime);
    } else if ('value' in param) {
      param.value = safeVal;
    }
  }

  function linRamp(param, value, endTime) {
    if (!param) return;
    if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(value, endTime);
    } else if ('value' in param) {
      param.value = value;
    }
  }

  function createOutputBus(ctx, panValue, startAt, gainScale) {
    const outGain = ctx.createGain();
    const level = clamp((gainScale == null ? 1 : gainScale) * masterVol, 0.0001, 1);
    const host = hostOut(), shared = !!(host && host.ctx === ctx);
    const dest = shared ? host.node : ctx.destination;
    setParam(outGain.gain, shared ? level * 2.2 : level, startAt);   // the shared mix turns it down by about this much

    let panner = null;
    const clampedPan = clamp(Number(panValue) || 0, -1, 1);
    if (typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      setParam(panner.pan, clampedPan, startAt);
      outGain.connect(panner);
      panner.connect(dest);
    } else {
      outGain.connect(dest);
    }
    return { input: outGain, panner: panner, pan: clampedPan };
  }

  function synthTone(ctx, dest, spec) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const t0 = spec.start;
    const dur = Math.max(0.015, spec.dur || 0.09);
    const attack = Math.min(dur * 0.4, spec.attack != null ? spec.attack : 0.004);
    const peak = Math.max(0.0005, spec.gain != null ? spec.gain : 0.22);

    osc.type = spec.type || 'sine';
    setParam(osc.frequency, spec.f0, t0);
    if (spec.f1 != null && spec.f1 !== spec.f0) {
      if (spec.linearFreq) {
        linRamp(osc.frequency, spec.f1, t0 + (spec.sweepDur || dur));
      } else {
        expRamp(osc.frequency, spec.f1, t0 + (spec.sweepDur || dur));
      }
    }

    setParam(env.gain, 0.0001, t0);
    linRamp(env.gain, peak, t0 + attack);
    if (spec.hold && spec.hold > 0) {
      setParam(env.gain, peak, t0 + attack + spec.hold);
    }
    expRamp(env.gain, 0.0001, t0 + dur);

    let lastNode = osc;
    let filter = null;
    if (spec.filterFreq && typeof ctx.createBiquadFilter === 'function') {
      filter = ctx.createBiquadFilter();
      filter.type = spec.filterType || 'bandpass';
      setParam(filter.frequency, spec.filterFreq, t0);
      if (spec.filterQ != null && filter.Q) {
        setParam(filter.Q, spec.filterQ, t0);
      }
      lastNode.connect(filter);
      lastNode = filter;
    }

    lastNode.connect(env);
    env.connect(dest);

    osc.start(t0);
    osc.stop(t0 + dur + 0.012);
    return { osc: osc, env: env, filter: filter, start: t0, end: t0 + dur, f0: spec.f0, f1: spec.f1 != null ? spec.f1 : spec.f0 };
  }

  // ---- Grok Ruling 254 C17: Order Acknowledgment Comms ----
  function playOrder(kind, opts) {
    const o = opts || {};
    const cue = ORDER_ALIASES[String(kind || '').trim().toLowerCase()];
    if (!cue) {
      return { played: false, reason: 'unknown', cue: String(kind || '') };
    }
    if (isMutedByHost()) {
      return { played: false, reason: 'muted', cue: cue };
    }

    const now = nowMs();
    activeOrderEnds = activeOrderEnds.filter(function (endAt) { return endAt > now; });
    const cueGap = ORDER_COOLDOWN_MS[cue] || 150;
    const prevCueAt = lastOrderAt[cue] != null ? lastOrderAt[cue] : -Infinity;
    if (!o.force && (now - prevCueAt < cueGap || now - lastAnyOrderAt < GLOBAL_ORDER_GAP_MS || activeOrderEnds.length >= MAX_ORDER_VOICES)) {
      return { played: false, reason: 'throttled', cue: cue };
    }

    const rec = o.ctx ? null : recorded(cue, o.pan);
    if (rec !== null) {
      if (rec) { lastOrderAt[cue] = now; lastAnyOrderAt = now; activeOrderEnds.push(now + 200); }
      return { played: rec, reason: rec ? 'recorded' : 'lane', cue: cue, nodes: [] };
    }

    const ctx = ensureContext(o.ctx);
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
      return { played: false, reason: 'no_audio', cue: cue };
    }

    const t0 = Number(ctx.currentTime) || 0;
    const bus = createOutputBus(ctx, o.pan || 0, t0, 0.85);
    const nodes = [];
    let totalDur = 0.09;

    if (cue === 'ord_move') {
      // Crisp 90ms rising radio blip
      nodes.push(synthTone(ctx, bus.input, {
        type: 'triangle',
        f0: 620,
        f1: 1180,
        start: t0,
        dur: 0.09,
        attack: 0.004,
        gain: 0.24,
        filterType: 'bandpass',
        filterFreq: 1150,
        filterQ: 1.4,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'sine',
        f0: 1240,
        f1: 1760,
        start: t0 + 0.012,
        dur: 0.072,
        attack: 0.003,
        gain: 0.11,
      }));
      totalDur = 0.09;
    } else if (cue === 'ord_focus') {
      // Twin tactical lock ticks
      nodes.push(synthTone(ctx, bus.input, {
        type: 'square',
        f0: 960,
        f1: 1220,
        start: t0,
        dur: 0.048,
        attack: 0.002,
        gain: 0.18,
        filterType: 'lowpass',
        filterFreq: 2600,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'square',
        f0: 1280,
        f1: 1620,
        start: t0 + 0.068,
        dur: 0.058,
        attack: 0.002,
        gain: 0.21,
        filterType: 'lowpass',
        filterFreq: 3000,
      }));
      totalDur = 0.126;
    } else if (cue === 'ord_hold') {
      // Authoritative flat clamp tone (steady fundamental + fifth)
      nodes.push(synthTone(ctx, bus.input, {
        type: 'triangle',
        f0: 440,
        f1: 440,
        start: t0,
        dur: 0.11,
        attack: 0.003,
        hold: 0.045,
        gain: 0.24,
        filterType: 'lowpass',
        filterFreq: 1400,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'sine',
        f0: 660,
        f1: 660,
        start: t0,
        dur: 0.095,
        attack: 0.003,
        hold: 0.035,
        gain: 0.12,
      }));
      totalDur = 0.11;
    } else if (cue === 'ord_retreat') {
      // Clean falling sweep
      nodes.push(synthTone(ctx, bus.input, {
        type: 'triangle',
        f0: 940,
        f1: 370,
        start: t0,
        dur: 0.155,
        attack: 0.004,
        gain: 0.25,
        filterType: 'lowpass',
        filterFreq: 1900,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'sine',
        f0: 620,
        f1: 280,
        start: t0 + 0.015,
        dur: 0.14,
        attack: 0.004,
        gain: 0.13,
      }));
      totalDur = 0.155;
    } else if (cue === 'ord_flare') {
      // Clean Boom Beach flare pop: launch thump + crisp harmonic pop + high fizz ping
      nodes.push(synthTone(ctx, bus.input, {
        type: 'sine',
        f0: 230,
        f1: 72,
        start: t0,
        dur: 0.11,
        attack: 0.002,
        gain: 0.30,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'triangle',
        f0: 880,
        f1: 1680,
        start: t0 + 0.018,
        dur: 0.11,
        attack: 0.003,
        gain: 0.20,
        filterType: 'bandpass',
        filterFreq: 1500,
        filterQ: 1.2,
      }));
      nodes.push(synthTone(ctx, bus.input, {
        type: 'sine',
        f0: 1980,
        f1: 1420,
        start: t0 + 0.055,
        dur: 0.13,
        attack: 0.005,
        gain: 0.10,
      }));
      totalDur = 0.185;
    }

    lastOrderAt[cue] = now;
    lastAnyOrderAt = now;
    const releaseMs = Math.ceil(totalDur * 1000);
    activeOrderEnds.push(now + releaseMs);

    return {
      played: true,
      cue: cue,
      pan: bus.pan,
      durationMs: releaseMs,
      nodes: nodes,
    };
  }

  // ---- Ruling 249 Part B #4: Spatialized 2-Note Under-Attack Sting ----
  function playUnderAttack(pan, opts) {
    const o = opts || {};
    if (isMutedByHost()) {
      return { played: false, reason: 'muted' };
    }
    const now = nowMs();
    if (isReprintAlarmActive(now, o)) {
      return { played: false, reason: 'reprint_alarm_ducked' };
    }
    if (!o.force && now - lastUnderAttackAt < UNDER_ATTACK_COOLDOWN_MS) {
      return { played: false, reason: 'throttled', waitMs: Math.ceil(UNDER_ATTACK_COOLDOWN_MS - (now - lastUnderAttackAt)) };
    }
    const rec = o.ctx ? null : recorded('under_attack', pan);
    if (rec !== null) {
      if (rec) lastUnderAttackAt = now;
      return { played: rec, reason: rec ? 'recorded' : 'lane', cue: 'under_attack', nodes: [] };
    }

    const ctx = ensureContext(o.ctx);
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
      return { played: false, reason: 'no_audio' };
    }

    const t0 = Number(ctx.currentTime) || 0;
    const bus = createOutputBus(ctx, pan, t0, 0.78);
    const nodes = [];

    // Distinct 2-note descending tactical radio warning sting (D5-sharp -> A#4, clear of Reprint Bay siren)
    nodes.push(synthTone(ctx, bus.input, {
      type: 'triangle',
      f0: 784,
      f1: 760,
      start: t0,
      dur: 0.115,
      attack: 0.004,
      hold: 0.045,
      gain: 0.24,
      filterType: 'bandpass',
      filterFreq: 1100,
      filterQ: 1.1,
    }));
    nodes.push(synthTone(ctx, bus.input, {
      type: 'triangle',
      f0: 587.33,
      f1: 554.37,
      start: t0 + 0.135,
      dur: 0.165,
      attack: 0.004,
      hold: 0.055,
      gain: 0.26,
      filterType: 'bandpass',
      filterFreq: 950,
      filterQ: 1.1,
    }));

    lastUnderAttackAt = now;
    return {
      played: true,
      cue: 'under_attack',
      pan: bus.pan,
      nodes: nodes,
    };
  }

  // ---- Ruling 249 Part B #4: Subtle Rising Harmonic Uplink Tension Chord (0.80 -> 1.00) ----
  function playUplinkTension(frac, opts) {
    const o = opts || {};
    const f = Number(frac);
    if (!isFinite(f) || f < UPLINK_THRESHOLD) {
      if (f < 0.75) uplinkResolved = false;
      return { played: false, reason: 'below_threshold' };
    }
    if (isMutedByHost()) {
      return { played: false, reason: 'muted' };
    }

    const clampedFrac = clamp(f, UPLINK_THRESHOLD, 1.0);
    if (clampedFrac >= 1.0 && uplinkResolved && !o.force) {
      return { played: false, reason: 'already_resolved' };
    }

    const now = nowMs();
    if (!o.force && clampedFrac < 1.0 && now - lastUplinkAt < UPLINK_STEP_COOLDOWN_MS) {
      return { played: false, reason: 'throttled' };
    }

    const ctx = ensureContext(o.ctx);
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
      return { played: false, reason: 'no_audio' };
    }

    // u in [0, 1] maps 0.80 -> 1.00 smoothly upward across a fifth (D4 -> A4)
    const u = (clampedFrac - UPLINK_THRESHOLD) / (1.0 - UPLINK_THRESHOLD);
    const rootHz = 293.66 * Math.pow(1.5, u); // 293.66 Hz at 0.80 -> 440.49 Hz at 1.00
    const fifthHz = rootHz * 1.4983;          // crisp tempered fifth
    const upperHz = clampedFrac >= 1.0 ? rootHz * 2.0 : rootHz * 1.8877; // resolves to clean octave at 1.00

    const t0 = Number(ctx.currentTime) || 0;
    const bus = createOutputBus(ctx, 0, t0, 0.55);
    const dur = clampedFrac >= 1.0 ? 0.52 : 0.36;
    const baseGain = 0.075 + 0.075 * u;

    const nodes = [
      synthTone(ctx, bus.input, {
        type: 'sine',
        f0: rootHz,
        f1: rootHz * (1 + 0.018 * (1 - u * 0.4)),
        start: t0,
        dur: dur,
        attack: 0.045,
        hold: dur * 0.25,
        gain: baseGain,
      }),
      synthTone(ctx, bus.input, {
        type: 'triangle',
        f0: fifthHz,
        f1: fifthHz * (1 + 0.015),
        start: t0 + 0.015,
        dur: dur * 0.92,
        attack: 0.055,
        hold: dur * 0.22,
        gain: baseGain * 0.72,
        filterType: 'lowpass',
        filterFreq: 1800 + 900 * u,
      }),
      synthTone(ctx, bus.input, {
        type: 'sine',
        f0: upperHz,
        f1: upperHz * (clampedFrac >= 1.0 ? 1.0 : 1.02),
        start: t0 + 0.03,
        dur: dur * 0.88,
        attack: 0.06,
        hold: dur * 0.2,
        gain: baseGain * 0.52,
      }),
    ];

    lastUplinkAt = now;
    if (clampedFrac >= 1.0) {
      uplinkResolved = true;
    }

    return {
      played: true,
      cue: 'uplink_tension',
      frac: clampedFrac,
      rootHz: Number(rootHz.toFixed(2)),
      resolved: clampedFrac >= 1.0,
      nodes: nodes,
    };
  }

  function notifyReprintAlarm(durationMs) {
    const dur = Math.max(0, Number(durationMs == null ? 2400 : durationMs) || 0);
    reprintAlarmUntil = Math.max(reprintAlarmUntil, nowMs() + dur);
  }

  function init(ctx) {
    return ensureContext(ctx);
  }

  function setAudioContext(ctx) {
    audioCtx = ctx || null;
  }

  function setClock(fn) {
    customClock = typeof fn === 'function' ? fn : null;
  }

  function setEnabled(on) {
    enabled = !!on;
  }

  function setVolume(v) {
    masterVol = clamp(Number(v), 0, 1);
  }

  function reset() {
    lastAnyOrderAt = -Infinity;
    lastOrderAt = Object.create(null);
    lastUnderAttackAt = -Infinity;
    reprintAlarmUntil = -Infinity;
    lastUplinkAt = -Infinity;
    uplinkResolved = false;
    activeOrderEnds = [];
  }

  function getState() {
    return {
      enabled: enabled,
      volume: masterVol,
      hasContext: !!audioCtx,
      underAttackCooldownMs: UNDER_ATTACK_COOLDOWN_MS,
      orderCooldownsMs: Object.assign({}, ORDER_COOLDOWN_MS),
      uplinkThreshold: UPLINK_THRESHOLD,
      uplinkResolved: uplinkResolved,
    };
  }

  return {
    playOrder: playOrder,
    playUnderAttack: playUnderAttack,
    playUplinkTension: playUplinkTension,
    notifyReprintAlarm: notifyReprintAlarm,
    init: init,
    setAudioContext: setAudioContext,
    setClock: setClock,
    setEnabled: setEnabled,
    setVolume: setVolume,
    reset: reset,
    getState: getState,
    ORDER_COOLDOWN_MS: ORDER_COOLDOWN_MS,
    UNDER_ATTACK_COOLDOWN_MS: UNDER_ATTACK_COOLDOWN_MS,
    UPLINK_THRESHOLD: UPLINK_THRESHOLD,
  };
});
