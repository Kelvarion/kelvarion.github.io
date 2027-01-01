// Signal and Static: sound. Effects, voices and the instruments of the score are recordings (all CC0 1.0; sfx_rec.js loads them,
// sfx_index.js lists them, assets/snd/sources.txt says where they come from). The DSP kit below can still make every one of them
// itself; it does so only where a recording does not come.
//
// How it works
// - A sound is one or more short buffers: decoded from the packs, or rendered once by the kit in a worker. Each play is one buffer
//   source + gain (+ panner). A pool caps the live voices (VOICE_MAX), every cue
//   has a cooldown and its own concurrency cap, and sounds of one kind that arrive in the same frame merge into one
//   voice placed at the instance nearest the middle of the view. A 60-trooper fight costs a dozen or so voices.
// - Raids: world3d.js calls SFX.raidFrame(R, camera, dt) once a frame. It reads the sim's new shots, shells and
//   effects, watches state (structures cracking and falling, the firewall, the uplink, the response fuse, the clock),
//   pans each voice by where it is on screen and turns distant ones down. The base view does the same through
//   SFX.baseFrame for skirmishes.
//   SFX.defenseFrame(basedef, camera, dt) does the same for a live Base Defense, and SFX.world(cue, x, z) takes the
//   base's own work sounds (hand-overs, cells).
// - Music: a lookahead sequencer writes one bar at a time over the recorded instruments. The raid track adds layers as
//   the raid heats up (clock, stage, uplink, fighting, the last 45 s); the base and Star Chart themes walk through
//   sections. Victory and defeat have short motifs. Ambience is a quiet looped bed per screen.
// - Mix: effects, music and ambience have their own buses and volumes, then a gentle high shelf (-4 dB above
//   4.5 kHz), a compressor and a soft clipper, so the output never clips.
// Settings (localStorage): sns_sound on/off (everything), sns_music (on unless 'off'), sns_vol (master),
// sns_mvol (music), sns_svol (effects).
const SFX = (() => {
'use strict';
const HAS_WIN = typeof window !== 'undefined';
const HAS_DOC = typeof document !== 'undefined';
const wall = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const lsGet = k => { try { return HAS_WIN && window.localStorage ? window.localStorage.getItem(k) : null; } catch (e) { return null; } };
const lsSet = (k, v) => { try { if (HAS_WIN && window.localStorage) window.localStorage.setItem(k, v); } catch (e) { /* session only */ } };
const lsNum = (k, d) => { const v = parseFloat(lsGet(k)); return isFinite(v) && v >= 0 && v <= 1 ? v : d; };
const KEY = { on: 'sns_sound', mus: 'sns_music', vol: 'sns_vol', mvol: 'sns_mvol', svol: 'sns_svol' };
let enabled = lsGet(KEY.on) !== 'off';
let musicOn = lsGet(KEY.mus) !== 'off';        // on by default since sfx v7; a save that switched it off stays off
let volume = lsNum(KEY.vol, 0.55), musicVol = lsNum(KEY.mvol, 0.4), fxVol = lsNum(KEY.svol, 0.8);

const VOICE_MAX = 24, UI_MAX = 6;  // live effect voices; interface voices have their own small pool
const FX_TRIM = 0.9, MUS_TRIM = 0.5, AMB_TRIM = 0.55, REV_RET = 0.45;

// ================================================================ KIT: the DSP and every sound's recipe.
// It refers to nothing outside itself, so a render worker runs the same source (KIT.toString(), see startWorker).
function KIT() {
'use strict';
const RS = 24000;                  // render rate for effects and percussion (pads, bass and beds use 16 kHz)
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function lcg(seed) { let s = (seed >>> 0) || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------------------------------------------------------------- DSP: renders layers into Float32Arrays
// RBJ biquad: lp / hp / bp (bp has 0 dB peak gain)
function Flt(type, f, q, sr) { this.type = type; this.q = q || 0.707; this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.cf = -1; this.set(f); }
Flt.prototype.set = function (f) {
  f = clamp(f, 20, this.sr * 0.45);
  if (f === this.cf) return;
  this.cf = f;
  const w = TAU * f / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * this.q), a0 = 1 + al;
  let b0, b1, b2;
  if (this.type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
  else if (this.type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }
  this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
};
Flt.prototype.run = function (x) {
  const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
  this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
  return y;
};
// polyBLEP: takes the alias buzz off the saw and square
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
// One layer: a source (sin / tri / saw / sqr / bits / noise / pink / crackle) with a pitch glide (f -> f1 over sw s),
// an optional filter with its own glide (lp|bp|hp -> lp1|bp1|hp1 over fsw s, plus hp under lp/bp), an
// attack-hold-decay envelope (a, hold, d = decay time constant), optional vibrato [Hz, depth, delay], tremolo
// [Hz, depth] and FM (fm = ratio, fmI = index, fmD = index decay), starting `at` s in and lasting `len` s.
// Runs in slices so a long render can be spread over idle time.
function Layer(L, r, sr) {
  this.L = L; this.sr = sr; this.r = L.r || r;
  this.n0 = Math.floor((L.at || 0) * sr);
  this.len = L.len ? Math.ceil(L.len * sr) : Infinity;
  this.src = L.src || 'sin';
  this.a = Math.max(1, (L.a == null ? 0.002 : L.a) * sr);
  this.hold = (L.hold || 0) * sr;
  this.dk = 1 / Math.max(1, (L.d == null ? 0.2 : L.d) * sr);
  this.f0 = L.f || 440; this.lf = L.f1 ? Math.log(L.f1 / this.f0) : 0; this.swN = Math.max(1, (L.sw || 0.1) * sr);
  this.lvl = L.lvl == null ? 1 : L.lvl;
  const ft = L.lp ? 'lp' : L.bp ? 'bp' : L.hp ? 'hp' : null;
  this.flt = null; this.flt2 = null; this.lff = 0; this.ff0 = 0; this.fswN = 1;
  if (ft) {
    this.ff0 = L[ft];
    const ff1 = L[ft + '1'] || this.ff0;
    this.lff = Math.log(ff1 / this.ff0);
    this.fswN = Math.max(1, (L.fsw || 0.2) * sr);
    this.flt = new Flt(ft, this.ff0, L.q || (ft === 'bp' ? 1 : 0.707), sr);
    if (L.hp && ft !== 'hp') this.flt2 = new Flt('hp', L.hp, 0.707, sr);
  }
  this.ph = L.ph || 0; this.mph = 0; this.ck = 0; this.bf = this.f0; this.p0 = 0; this.p1 = 0; this.p2 = 0; this.i = 0; this.done = false;
  this.ckDecay = Math.exp(-1 / ((L.ckd || 0.0025) * sr)); this.ckP = (L.dens || 0) / sr; this.ckMin = L.ck == null ? 0.5 : L.ck;
  this.bitN = Math.max(1, Math.round((L.step || 0.01) * sr));
  this.fmD = L.fmD ? 1 / (L.fmD * sr) : 0;
  this.drive = L.drive || 0; this.dn = this.drive ? 1 / Math.tanh(this.drive) : 1;   // soft saturation: adds the harmonics a small speaker can play
}
Layer.prototype.run = function (out, budget) {
  const L = this.L, sr = this.sr, n0 = this.n0;
  const n = Math.min(this.len, out.length - n0);
  if (n <= 0) { this.done = true; return 1; }
  const i0 = this.i, end = Math.min(n, i0 + budget);
  const src = this.src, rr = this.r, a = this.a, hold = this.hold, dk = this.dk, f0 = this.f0, lf = this.lf, swN = this.swN, lvl = this.lvl;
  const flt = this.flt, flt2 = this.flt2, lff = this.lff, ff0 = this.ff0, fswN = this.fswN;
  const drive = this.drive, dn = this.dn;
  const vib = L.vib, am = L.am, fmR = L.fm, fmI = L.fmI || 0, fmD = this.fmD;
  const osc = src === 'sin' || src === 'tri' || src === 'saw' || src === 'sqr' || src === 'bits';
  let ph = this.ph, mph = this.mph, ck = this.ck, bf = this.bf, p0 = this.p0, p1 = this.p1, p2 = this.p2;
  let i = i0;
  for (; i < end; i++) {
    let v;
    if (osc) {
      let f = lf ? f0 * Math.exp(lf * (i < swN ? i / swN : 1)) : f0;
      if (src === 'bits') { if (i % this.bitN === 0) bf = L.range[0] * Math.pow(L.range[1] / L.range[0], rr()); f = bf; }
      if (vib) f *= 1 + vib[1] * Math.sin(TAU * vib[0] * i / sr) * (vib[2] ? Math.min(1, i / (vib[2] * sr)) : 1);
      if (fmR) {
        const idx = fmI * (fmD ? Math.exp(-i * fmD) : 1);
        mph += f * fmR / sr; if (mph >= 1) mph -= Math.floor(mph);
        f *= 1 + idx * Math.sin(TAU * mph);
      }
      const dt = (f < 0 ? -f : f) / sr;
      if (src === 'sin') v = Math.sin(TAU * ph);
      else if (src === 'tri') v = 1 - 4 * Math.abs(ph - 0.5);
      else if (src === 'saw') v = 2 * ph - 1 - blep(ph, dt);
      else v = (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep(ph < 0.5 ? ph + 0.5 : ph - 0.5, dt);
      ph += f / sr; if (ph >= 1 || ph < 0) ph -= Math.floor(ph);
    } else if (src === 'noise') v = rr() * 2 - 1;
    else if (src === 'pink') {
      const w = rr() * 2 - 1;
      p0 = 0.99765 * p0 + w * 0.099046; p1 = 0.963 * p1 + w * 0.2965164; p2 = 0.57 * p2 + w * 1.0526913;
      v = (p0 + p1 + p2 + w * 0.1848) * 0.22;
    } else { // crackle: sparse random clicks, each a few ms of decaying noise
      ck *= this.ckDecay;
      if (rr() < this.ckP) ck = this.ckMin + (1 - this.ckMin) * rr();
      v = (rr() * 2 - 1) * ck;
    }
    if (drive) v = Math.tanh(v * drive) * dn;
    if (flt) {
      if (lff && (i & 15) === 0) flt.set(ff0 * Math.exp(lff * (i < fswN ? i / fswN : 1)));
      v = flt.run(v);
      if (flt2) v = flt2.run(v);
    }
    let e = i < a ? i / a : i < a + hold ? 1 : Math.exp(-(i - a - hold) * dk);
    if (am) e *= 1 - am[1] * (0.5 + 0.5 * Math.sin(TAU * am[0] * i / sr));
    if (n - i < 48) e *= (n - i) / 48;
    out[n0 + i] += v * e * lvl;
  }
  this.i = i; this.ph = ph; this.mph = mph; this.ck = ck; this.bf = bf; this.p0 = p0; this.p1 = p1; this.p2 = p2;
  if (i >= n) this.done = true;
  return i - i0 + 1;
};
// Loudness proxy: max 40 ms RMS after a rough ear weighting (low cut at 110 Hz, presence lift above 1.8 kHz), in dBFS
function loud(buf, sr) {
  const hp = new Flt('hp', 110, 0.6, sr), hs = new Flt('hp', 1800, 0.7, sr);
  const W = Math.max(1, Math.round(0.04 * sr)), H = Math.max(1, Math.round(0.005 * sr));
  const sq = new Float64Array(buf.length);
  for (let i = 0; i < buf.length; i++) { const x = hp.run(buf[i]); const v = x + 0.55 * hs.run(x); sq[i] = v * v; }
  let acc = 0, best = 0;
  for (let i = 0; i < buf.length; i++) {
    acc += sq[i]; if (i >= W) acc -= sq[i - W];
    if (i >= W - 1 && i % H === 0 && acc > best) best = acc;
  }
  const ms = buf.length < W ? acc / Math.max(1, buf.length) : best / W;
  return 10 * Math.log10(ms + 1e-12);
}
// The open ground around a shot or a blast: three early reflections off rock and walls, each duller than the last
const TAPS = [[0.047, 0.24, 2600], [0.103, 0.16, 1700], [0.181, 0.1, 1100]], TAIL_S = 0.24;
function reflect(out, sr, amount) {
  const dry = out.slice();
  for (const [sec, g, hz] of TAPS) {
    const lp = new Flt('lp', hz, 0.707, sr), d = Math.round(sec * sr);
    for (let i = 0; i + d < out.length; i++) out[i + d] += lp.run(dry[i]) * g * amount;
  }
}
// The deepest part of a heavy sound, turned into harmonics a small speaker can play (the ear hears the low note back from
// them); the low end itself stays for headphones
function exciter(out, sr, amount) {
  const l1 = new Flt('lp', 170, 0.707, sr), l2 = new Flt('lp', 170, 0.707, sr), lo = Float32Array.from(out, v => l2.run(l1.run(v)));
  let pk = 0;
  for (let i = 0; i < lo.length; i++) pk = Math.max(pk, Math.abs(lo[i]));
  if (!pk) return;
  const h1 = new Flt('hp', 270, 0.8, sr), h2 = new Flt('hp', 270, 0.8, sr), top = new Flt('lp', 1500, 0.707, sr);
  for (let i = 0; i < out.length; i++) {
    const x = lo[i] / pk;
    out[i] += top.run(h2.run(h1.run(Math.abs(x) + 0.7 * Math.tanh(4 * x)))) * pk * amount;
  }
}
// DC block, edge fades, loop crossfade, then level: `db` = loudness target (effects), `pk` = peak target (instruments)
function finish(out, sr, def) {
  if (def.body) exciter(out, sr, def.body);
  if (def.tail) reflect(out, sr, def.tail);
  if (def.band) for (const [type, hz] of [['hp', def.band[0]], ['hp', def.band[0]], ['lp', def.band[1]], ['lp', def.band[1]]]) { const f = new Flt(type, hz, 0.707, sr); for (let i = 0; i < out.length; i++) out[i] = f.run(out[i]); }
  let x1 = 0, y1 = 0;
  const R = 1 - TAU * 18 / sr;
  for (let i = 0; i < out.length; i++) { const x = out[i], y = x - x1 + R * y1; x1 = x; y1 = y; out[i] = y; }
  if (def.loop) {
    const xf = Math.round(def.loop * sr), n = out.length - xf, o2 = new Float32Array(n);
    for (let i = 0; i < n; i++) o2[i] = out[i];
    for (let i = 0; i < xf; i++) { const k = i / xf; o2[i] = out[i] * Math.sin(k * Math.PI / 2) + out[n + i] * Math.cos(k * Math.PI / 2); }
    out = o2;
  } else {
    const fi = Math.min(out.length, 12); for (let i = 0; i < fi; i++) out[i] *= i / fi;
    const fo = Math.min(out.length, Math.round(0.006 * sr)); for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= i / fo;
  }
  let pk = 0;
  for (let i = 0; i < out.length; i++) { const v = out[i] < 0 ? -out[i] : out[i]; if (v > pk) pk = v; }
  let g = 1;
  if (def.db != null) g = Math.pow(10, (def.db - loud(out, sr)) / 20);
  else if (def.pk) g = pk > 0 ? def.pk / pk : 1;
  if (pk * g > 0.95) g = 0.95 / pk;
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}
// A render in progress: one variant of one sound
function Job(def, name, vi) {
  const sr = def.sr || RS;
  this.def = def; this.name = name; this.vi = vi; this.sr = sr;
  const r = lcg(hashStr(name) + vi * 7919 + 1);
  const j = (def.n || 1) > 1 ? 0.94 + 0.12 * r() : 1;
  this.out = new Float32Array(Math.max(16, Math.ceil((def.len + (def.tail ? TAIL_S : 0)) * sr)));
  this.layers = def.gen(r, j, vi).map(L => new Layer(L, r, sr));
  this.li = 0;
}
Job.prototype.step = function (budget) {
  while (this.li < this.layers.length && budget > 0) {
    const ly = this.layers[this.li];
    budget -= ly.run(this.out, budget);
    if (ly.done) this.li++;
  }
  if (this.li < this.layers.length) return false;
  this.out = finish(this.out, this.sr, this.def);
  return true;
};

// ---------------------------------------------------------------- the sounds
const metal = (fs, ds, ls, at) => fs.map((f, k) => ({ src: 'sin', f, at: at || 0, a: 0.0006, d: ds[k], lvl: ls[k] }));
const chordL = (ms, o) => ms.map((m, k) => Object.assign({ f: mtof(m) * (k % 2 ? 1.003 : 0.997) }, o));
const notesL = (fs, gap, o) => fs.map((f, k) => Object.assign({ f, at: (o.at || 0) + k * gap }, o, { at: (o.at || 0) + k * gap }));
// A thump a phone can play: speakers that small give nothing under about 250 Hz, so every heavy sound also gets a
// saturated knock and a short slap of noise above it
const knock = (f, lvl, d, at) => [
  { src: 'tri', at: at || 0, f: f * 2.1, f1: f * 1.25, sw: d, a: 0.001, d: d * 0.8, lvl: lvl * 0.55, drive: 2.5, lp: 2400 },
  { src: 'noise', at: at || 0, a: 0.0004, d: d * 0.8, lvl: lvl * 1.1, bp: f * 4.2, q: 0.9 }];
// n = variants, len = seconds, db = loudness target (dBFS, 40 ms window), gen(r, j, vi) -> layers (j = small pitch spread)
const SND = {
  // ---- small arms: player rifles (teal), energy and EMP rifles, STATIC conscripts (carmine), marksmen
  gun_b: { n: 4, len: 0.17, db: -27, tail: 0.55, gen: (r, j) => [
    { src: 'saw', f: 1350 * j, f1: 420 * j, sw: 0.055, a: 0.0008, d: 0.028, lvl: 0.45, lp: 3400 },
    { src: 'noise', a: 0.0005, d: 0.018, lvl: 0.8, bp: 2000 * j, q: 0.9 },
    { src: 'noise', a: 0.001, d: 0.045, lvl: 0.35, lp: 900 },
    { src: 'sin', f: 180, f1: 90, sw: 0.05, a: 0.001, d: 0.03, lvl: 0.5 }] },
  gun_e: { n: 3, len: 0.2, db: -28, tail: 0.45, gen: (r, j) => [
    { src: 'tri', f: 1900 * j, f1: 520 * j, sw: 0.09, a: 0.001, d: 0.06, lvl: 0.7, lp: 3800 },
    { src: 'sin', f: 950 * j, f1: 260 * j, sw: 0.09, a: 0.001, d: 0.07, lvl: 0.4 },
    { src: 'noise', a: 0.0005, d: 0.012, lvl: 0.4, bp: 2600, q: 1 }] },
  gun_r: { n: 4, len: 0.18, db: -27, tail: 0.6, gen: (r, j) => [
    { src: 'sqr', f: 820 * j, f1: 240 * j, sw: 0.07, a: 0.0008, d: 0.035, lvl: 0.35, lp: 2600 },
    { src: 'noise', a: 0.0005, d: 0.022, lvl: 0.9, bp: 1500 * j, q: 1.1 },
    { src: 'noise', a: 0.001, d: 0.06, lvl: 0.3, lp: 700 },
    { src: 'sin', f: 140, f1: 70, sw: 0.06, a: 0.001, d: 0.04, lvl: 0.5 }] },
  snipe_b: { n: 3, len: 0.55, db: -22, tail: 1.0, body: 1.8, gen: (r, j) => [
    ...knock(300, 0.4, 0.05),
    { src: 'noise', a: 0.0003, d: 0.012, lvl: 1, hp: 1400, lp: 5000 },
    { src: 'sin', f: 2300 * j, f1: 1500 * j, sw: 0.12, a: 0.0005, d: 0.06, lvl: 0.18 },
    { src: 'sin', f: 95, f1: 50, sw: 0.15, a: 0.001, d: 0.09, lvl: 0.7 },
    { src: 'noise', at: 0.005, a: 0.004, d: 0.16, lvl: 0.35, lp: 1100 }] },
  // ---- STATIC defences
  turret: { n: 3, len: 0.28, db: -23, tail: 0.7, body: 2.0, gen: (r, j) => [
    ...knock(330, 0.42, 0.032),
    { src: 'sin', f: 150 * j, f1: 55, sw: 0.09, a: 0.001, d: 0.06, lvl: 0.9 },
    { src: 'noise', a: 0.0005, d: 0.035, lvl: 0.8, lp: 2400 * j },
    { src: 'noise', a: 0.0003, d: 0.006, lvl: 0.5, bp: 3200, q: 2 },
    { src: 'sqr', f: 210 * j, f1: 120, sw: 0.05, a: 0.001, d: 0.03, lvl: 0.25, lp: 1200 }] },
  lance: { n: 2, len: 0.55, db: -21, tail: 0.6, body: 1.5, gen: (r, j) => [
    ...knock(260, 0.35, 0.06),
    { src: 'saw', f: 160 * j, f1: 900 * j, sw: 0.07, a: 0.004, d: 0.1, lvl: 0.5, lp: 600, lp1: 2600, fsw: 0.08, len: 0.2 },
    { src: 'saw', at: 0.07, f: 900 * j, f1: 140 * j, sw: 0.3, a: 0.002, d: 0.14, lvl: 0.45, lp: 2200, lp1: 400, fsw: 0.3 },
    { src: 'sin', f: 80, f1: 45, sw: 0.3, a: 0.003, d: 0.15, lvl: 0.6 },
    { src: 'noise', at: 0.06, a: 0.001, d: 0.05, lvl: 0.4, bp: 1800, q: 0.8 }] },
  coil: { n: 3, len: 0.32, db: -24, gen: (r, j) => [
    { src: 'bits', range: [700, 3000], step: 0.004, a: 0.001, d: 0.09, lvl: 0.35, lp: 3600 },
    { src: 'crackle', dens: 900, ck: 0.6, a: 0.001, d: 0.1, lvl: 0.9, bp: 2200 * j, q: 0.7 },
    { src: 'sqr', f: 120 * j, a: 0.002, d: 0.08, lvl: 0.25, lp: 900 }] },
  flak: { n: 3, len: 0.42, db: -22, gen: (r, j) => {
    const L = [];
    for (let k = 0, at = 0; k < 3; k++, at += 0.055 + 0.035 * r()) {
      const lv = 1 - k * 0.22;
      L.push({ src: 'noise', at, a: 0.0006, d: 0.03, lvl: 0.9 * lv, lp: 2000 * j, q: 0.9 },
        { src: 'sin', at, f: 160 * j, f1: 80, sw: 0.05, a: 0.001, d: 0.035, lvl: 0.6 * lv });
    }
    return L; } },
  flame: { n: 2, len: 0.5, db: -24, gen: (r, j) => [
    { src: 'noise', a: 0.03, d: 0.16, lvl: 0.9, lp: 700 * j, lp1: 1300, fsw: 0.1 },
    { src: 'noise', a: 0.02, d: 0.2, lvl: 0.6, lp: 180 },
    { src: 'crackle', dens: 260, ck: 0.5, a: 0.01, d: 0.2, lvl: 0.4, lp: 3000 }] },
  mortar: { n: 2, len: 0.6, db: -20, tail: 0.8, body: 2.9, gen: (r, j) => [
    ...knock(240, 0.6, 0.06),
    { src: 'sin', f: 105 * j, f1: 38, sw: 0.25, a: 0.002, d: 0.13, lvl: 1 },
    { src: 'noise', a: 0.001, d: 0.07, lvl: 0.7, lp: 700 },
    { src: 'noise', a: 0.001, d: 0.03, lvl: 0.5, bp: 320 * j, q: 3 },
    { src: 'noise', at: 0.04, a: 0.02, d: 0.2, lvl: 0.18, bp: 1400, q: 0.6 }] },
  rocket: { n: 3, len: 0.45, db: -25, gen: (r, j) => [
    { src: 'noise', a: 0.01, d: 0.12, lvl: 0.9, bp: 650 * j, bp1: 2400 * j, fsw: 0.25, q: 1.2 },
    { src: 'saw', f: 260 * j, f1: 520 * j, sw: 0.25, a: 0.01, d: 0.1, lvl: 0.12, lp: 1500 },
    { src: 'sin', f: 120, f1: 70, sw: 0.08, a: 0.001, d: 0.04, lvl: 0.4 }] },
  // ---- explosions and impacts
  boom_s: { n: 3, len: 0.8, db: -19, tail: 0.9, body: 3.3, gen: (r, j) => [
    ...knock(235, 0.6, 0.07),
    { src: 'sin', f: 120 * j, f1: 34, sw: 0.3, a: 0.002, d: 0.16, lvl: 1 },
    { src: 'noise', a: 0.001, d: 0.12, lvl: 0.9, lp: 2600 * j, lp1: 220, fsw: 0.45 },
    { src: 'crackle', at: 0.04, dens: 140, ck: 0.4, a: 0.02, d: 0.25, lvl: 0.35, lp: 2500 }] },
  boom_r: { n: 3, len: 1.0, db: -18, tail: 1.0, body: 3.5, gen: (r, j) => [
    ...knock(200, 0.65, 0.09),
    { src: 'sin', f: 100 * j, f1: 30, sw: 0.35, a: 0.002, d: 0.2, lvl: 1 },
    { src: 'noise', a: 0.001, d: 0.16, lvl: 1, lp: 2000 * j, lp1: 160, fsw: 0.55 },
    { src: 'sqr', f: 70, f1: 40, sw: 0.2, a: 0.002, d: 0.08, lvl: 0.2, lp: 500 },
    { src: 'crackle', at: 0.06, dens: 120, ck: 0.4, a: 0.03, d: 0.35, lvl: 0.35, lp: 2200 }] },
  melee_b: { n: 4, len: 0.35, db: -23, gen: (r, j) => [
    ...metal([480 * j, 1290 * j, 2150 * j * (0.97 + 0.06 * r())], [0.09, 0.06, 0.04], [0.5, 0.35, 0.2]),
    { src: 'noise', a: 0.0005, d: 0.025, lvl: 0.8, lp: 1400 },
    { src: 'sin', f: 110, f1: 60, sw: 0.06, a: 0.001, d: 0.05, lvl: 0.8 }] },
  melee_r: { n: 3, len: 0.25, db: -25, gen: (r, j) => [
    { src: 'noise', a: 0.015, d: 0.03, lvl: 0.6, bp: 900 * j, bp1: 2200 * j, fsw: 0.05, q: 1.5, len: 0.07 },
    { src: 'sin', at: 0.035, f: 130, f1: 70, sw: 0.05, a: 0.001, d: 0.04, lvl: 0.8 },
    { src: 'noise', at: 0.035, a: 0.0005, d: 0.02, lvl: 0.6, lp: 1500 }] },
  ping: { n: 4, len: 0.14, db: -33, gen: (r, j) => [
    ...metal([1700 * j, 2650 * j * (0.96 + 0.08 * r())], [0.03, 0.02], [0.6, 0.35]),
    { src: 'noise', a: 0.0003, d: 0.006, lvl: 0.5, bp: 2500, q: 1.5 }] },
  // ---- Ruling 249 alien hit timbres: Brood organic/acid fizz, Synod crystal chime, Null glitch/static crackle
  alien_brood: { n: 3, len: 0.22, db: -28, gen: (r, j) => [
    { src: 'sin', f: 340 * j, f1: 115 * j, sw: 0.085, a: 0.002, d: 0.06, lvl: 0.65 },
    { src: 'noise', a: 0.004, d: 0.095, lvl: 0.55, bp: 2200 * j, bp1: 3600 * j, fsw: 0.12, q: 1.4 },
    { src: 'crackle', dens: 520, ck: 0.45, a: 0.003, d: 0.09, lvl: 0.48, bp: 2800 * j, q: 1.1 }] },
  alien_synod: { n: 3, len: 0.28, db: -29, gen: (r, j) => [
    { src: 'sin', f: 1480 * j, fm: 2.75, fmI: 0.7, fmD: 0.08, a: 0.0008, d: 0.13, lvl: 0.55 },
    { src: 'sin', f: 2420 * j * (0.98 + 0.04 * r()), a: 0.001, d: 0.11, lvl: 0.35 },
    { src: 'tri', f: 3680 * j, a: 0.0006, d: 0.06, lvl: 0.2, lp: 4800 }] },
  alien_null: { n: 3, len: 0.19, db: -27, gen: (r, j) => [
    { src: 'bits', range: [420, 3100], step: 0.005, a: 0.0006, d: 0.075, lvl: 0.42, lp: 3800 },
    { src: 'crackle', dens: 1100, ck: 0.65, a: 0.0005, d: 0.07, lvl: 0.75, bp: 2400 * j, q: 1.2 },
    { src: 'sqr', f: 210 * j, f1: 95 * j, sw: 0.05, a: 0.0008, d: 0.04, lvl: 0.22, lp: 1400 }] },
  // ---- Ruling 251: Vex chitin crack/skitter, Abyssal pelagic sonar harmonic, Coalition orbital drop chime
  alien_vex: { n: 3, len: 0.19, db: -27, gen: (r, j) => [
    { src: 'saw', f: 1850 * j, f1: 560 * j, sw: 0.028, a: 0.0004, d: 0.024, lvl: 0.55, bp: 2200 * j, q: 1.6 },
    { src: 'noise', a: 0.0003, d: 0.014, lvl: 0.85, bp: 3400 * j, q: 2.1 },
    { src: 'crackle', at: 0.012, dens: 1350, ck: 0.55, ckd: 0.0018, a: 0.001, d: 0.075, lvl: 0.72, bp: 3100 * j, q: 1.3 }] },
  alien_abyssal: { n: 3, len: 0.34, db: -28, gen: (r, j) => [
    { src: 'sin', f: 215 * j, f1: 185 * j, sw: 0.22, a: 0.003, d: 0.19, lvl: 0.65 },
    { src: 'sin', f: 860 * j, fm: 1.5, fmI: 0.35, fmD: 0.14, a: 0.002, d: 0.21, lvl: 0.42 },
    { src: 'pink', a: 0.008, d: 0.13, lvl: 0.32, lp: 680 * j }] },
  coalition_strike: { n: 1, len: 1.55, db: -16, gen: () => [
    { src: 'noise', a: 0.04, d: 0.26, lvl: 0.55, bp: 2600, bp1: 420, fsw: 0.38, q: 1.1, len: 0.45 },
    { src: 'sin', at: 0.26, f: 94, f1: 36, sw: 0.42, a: 0.002, d: 0.28, lvl: 0.92 },
    ...notesL([587.3, 880, 1174.7, 1760], 0.055, { src: 'sin', at: 0.18, fm: 2.5, fmI: 0.52, fmD: 0.22, a: 0.002, d: 0.52, lvl: 0.32 }),
    ...chordL([62, 69, 74], { src: 'tri', at: 0.28, a: 0.04, d: 0.55, lvl: 0.16, lp: 2400 })] },
  // ---- troopers falling: a cartoon puff, never gore
  die_b: { n: 2, len: 0.45, db: -24, gen: (r, j) => [
    { src: 'noise', a: 0.004, d: 0.07, lvl: 0.5, lp: 1300 },
    { src: 'tri', f: 660 * j, a: 0.003, hold: 0.07, d: 0.03, lvl: 0.45, lp: 2500, len: 0.12 },
    { src: 'tri', at: 0.1, f: 440 * j, f1: 400 * j, sw: 0.2, a: 0.003, d: 0.12, lvl: 0.45, lp: 2200 }] },
  die_r: { n: 3, len: 0.35, db: -27, gen: (r, j) => [
    { src: 'noise', a: 0.003, d: 0.06, lvl: 0.6, lp: 1600 },
    { src: 'sqr', f: 520 * j, f1: 140 * j, sw: 0.18, a: 0.002, d: 0.08, lvl: 0.25, lp: 1400 }] },
  // ---- structures under stress, falling, changing sides
  crack: { n: 3, len: 0.9, db: -21, gen: (r, j) => [
    { src: 'saw', f: 190 * j, f1: 150 * j, sw: 0.6, a: 0.02, d: 0.3, lvl: 0.3, lp: 700, vib: [7, 0.03] },
    { src: 'crackle', dens: 180, ck: 0.5, a: 0.005, d: 0.3, lvl: 0.7, lp: 2800 },
    { src: 'noise', a: 0.001, d: 0.02, lvl: 0.7, bp: 1800, q: 1.2 },
    ...metal([310 * j, 845 * j], [0.2, 0.12], [0.3, 0.15])] },
  crack_big: { n: 2, len: 1.4, db: -18, gen: (r, j) => [
    { src: 'saw', f: 95 * j, f1: 70 * j, sw: 1, a: 0.03, d: 0.45, lvl: 0.35, lp: 500, vib: [5, 0.04] },
    { src: 'crackle', dens: 220, ck: 0.5, a: 0.005, d: 0.45, lvl: 0.7, lp: 2400 },
    { src: 'noise', a: 0.001, d: 0.03, lvl: 0.8, bp: 1300, q: 1.1 },
    { src: 'sin', f: 70, f1: 40, sw: 0.3, a: 0.002, d: 0.15, lvl: 0.6 },
    ...metal([180 * j, 510 * j, 980 * j], [0.35, 0.2, 0.12], [0.3, 0.18, 0.08])] },
  collapse_s: { n: 2, len: 1.1, db: -17, tail: 0.8, body: 3.1, gen: (r, j) => [
    ...knock(220, 0.55, 0.09),
    { src: 'sin', f: 110 * j, f1: 34, sw: 0.4, a: 0.002, d: 0.22, lvl: 1 },
    { src: 'noise', a: 0.002, d: 0.18, lvl: 1, lp: 2600, lp1: 220, fsw: 0.7 },
    { src: 'crackle', at: 0.08, dens: 110, ck: 0.5, a: 0.04, d: 0.35, lvl: 0.5, lp: 2600 },
    ...metal([230 * j, 610 * j], [0.25, 0.15], [0.2, 0.1], 0.04)] },
  collapse_m: { n: 2, len: 1.8, db: -15, tail: 0.9, body: 3.3, gen: (r, j) => [
    ...knock(190, 0.6, 0.12), ...knock(150, 0.4, 0.1, 0.22),
    { src: 'sin', f: 85 * j, f1: 28, sw: 0.6, a: 0.003, d: 0.35, lvl: 1 },
    { src: 'noise', a: 0.002, d: 0.25, lvl: 1, lp: 2400, lp1: 180, fsw: 1.0 },
    { src: 'noise', at: 0.22, a: 0.01, d: 0.3, lvl: 0.6, lp: 900, lp1: 150, fsw: 0.8 },
    { src: 'crackle', at: 0.1, dens: 90, ck: 0.5, a: 0.05, d: 0.6, lvl: 0.55, lp: 2600 },
    ...metal([140 * j, 395 * j, 760 * j], [0.4, 0.25, 0.15], [0.25, 0.15, 0.08], 0.05)] },
  collapse_b: { n: 2, len: 2.8, db: -13, tail: 1.0, body: 3.3, gen: (r, j) => [
    ...knock(175, 0.65, 0.16), ...knock(140, 0.45, 0.14, 0.3),
    { src: 'sin', f: 65 * j, f1: 22, sw: 1.0, a: 0.004, d: 0.6, lvl: 1 },
    { src: 'noise', a: 0.002, d: 0.4, lvl: 1, lp: 2200, lp1: 140, fsw: 1.6 },
    { src: 'noise', at: 0.3, a: 0.02, d: 0.5, lvl: 0.7, lp: 800, lp1: 120, fsw: 1.2 },
    { src: 'sin', at: 0.28, f: 55, f1: 30, sw: 0.5, a: 0.003, d: 0.3, lvl: 0.6 },
    { src: 'crackle', at: 0.12, dens: 80, ck: 0.5, a: 0.08, d: 1.0, lvl: 0.55, lp: 2400 },
    ...metal([95 * j, 260 * j, 540 * j, 905 * j], [0.7, 0.45, 0.3, 0.18], [0.25, 0.18, 0.1, 0.05], 0.06)] },
  mast_down: { n: 1, len: 1.6, db: -17, gen: () => [
    { src: 'saw', f: 820, f1: 60, sw: 0.9, a: 0.005, d: 0.5, lvl: 0.5, lp: 2400, lp1: 300, fsw: 0.9 },
    { src: 'crackle', dens: 600, ck: 0.5, a: 0.002, d: 0.35, lvl: 0.6, bp: 2000, q: 0.6 },
    { src: 'sin', f: 75, f1: 40, sw: 0.4, a: 0.003, d: 0.2, lvl: 0.7 },
    { src: 'tri', at: 0.75, f: 659, a: 0.005, d: 0.25, lvl: 0.35, lp: 3000 },
    { src: 'tri', at: 0.87, f: 988, a: 0.005, d: 0.4, lvl: 0.35, lp: 3500 }] },
  convert: { n: 2, len: 0.75, db: -23, gen: (r, j) => [
    ...notesL([523 * j, 659 * j, 784 * j, 1047 * j], 0.05, { src: 'sqr', a: 0.002, d: 0.08, lvl: 0.25, lp: 2600, len: 0.25 }),
    { src: 'sin', at: 0.2, f: 1568 * j, a: 0.01, d: 0.3, lvl: 0.25 }] },
  shatter: { n: 2, len: 0.9, db: -19, gen: r => {
    const L = [{ src: 'noise', a: 0.0005, d: 0.05, lvl: 0.8, hp: 1200, lp: 5200 }, { src: 'sin', f: 120, f1: 60, sw: 0.1, a: 0.001, d: 0.06, lvl: 0.6 }];
    for (let k = 0; k < 9; k++) L.push({ src: 'sin', at: r() * 0.25, f: 1300 + r() * 2400, a: 0.0005, d: 0.03 + r() * 0.08, lvl: 0.15 + r() * 0.15 });
    return L; } },
  shield_fade: { n: 1, len: 0.6, db: -26, gen: () => [{ src: 'sin', f: 1200, f1: 500, sw: 0.5, a: 0.01, d: 0.2, lvl: 0.4, am: [18, 0.4] }] },
  // ---- the Quota Core: firewall, uplink, overwrite
  firewall: { n: 1, len: 2.4, db: -13, gen: () => [
    { src: 'noise', a: 0.0005, d: 0.08, lvl: 0.8, hp: 900, lp: 4800 },
    { src: 'bits', range: [300, 2400], step: 0.012, len: 0.3, a: 0.001, d: 0.15, lvl: 0.22, lp: 3200 },
    { src: 'sin', f: 70, f1: 30, sw: 0.8, a: 0.003, d: 0.4, lvl: 0.9 },
    ...chordL([52, 64, 68, 71, 76], { src: 'saw', at: 0.05, a: 0.004, d: 0.6, lvl: 0.12, lp: 2600, lp1: 900, fsw: 1.2 }),
    ...notesL([1319, 1661, 1976], 0.07, { src: 'sin', at: 0.12, a: 0.003, d: 0.35, lvl: 0.12 })] },
  reboot: { n: 1, len: 0.9, db: -19, gen: () => [
    ...notesL([600, 450, 300, 180], 0.11, { src: 'sqr', a: 0.002, hold: 0.07, d: 0.03, lvl: 0.3, lp: 1500, len: 0.14 }),
    { src: 'crackle', dens: 500, ck: 0.5, a: 0.001, d: 0.3, lvl: 0.4, bp: 1500, q: 0.8 }] },
  uplink: { n: 1, len: 1.0, db: -21, gen: () => [
    { src: 'sin', f: 659, a: 0.004, d: 0.35, lvl: 0.6 }, { src: 'tri', f: 1318, a: 0.004, d: 0.18, lvl: 0.2, lp: 3000 },
    { src: 'sin', f: 988, a: 0.01, d: 0.3, lvl: 0.25 }] },
  stage: { n: 1, len: 1.4, db: -18, gen: () => [
    { src: 'noise', a: 0.5, d: 0.08, lvl: 0.5, bp: 400, bp1: 2600, fsw: 0.55, q: 1, len: 0.62 },
    ...chordL([52, 59, 64, 67], { src: 'saw', at: 0.55, a: 0.004, d: 0.4, lvl: 0.18, lp: 2000 }),
    { src: 'sin', at: 0.55, f: 82.4, a: 0.003, d: 0.4, lvl: 0.6 }] },
  overwrite: { n: 1, len: 2.8, db: -14, gen: () => [
    { src: 'noise', a: 0.6, d: 0.5, hold: 0.1, lvl: 0.6, bp: 300, bp1: 3000, fsw: 0.7, q: 0.9 },
    { src: 'sin', at: 0.7, f: 55, f1: 41, sw: 1.2, a: 0.004, d: 0.6, lvl: 0.9 },
    ...chordL([52, 59, 64, 68, 71], { src: 'saw', at: 0.62, a: 0.08, d: 0.7, lvl: 0.1, lp: 1800 }),
    { src: 'noise', at: 0.7, a: 0.001, d: 0.12, lvl: 0.6, hp: 1200, lp: 4500 }] },
  // the core's purge pulse: a 1.5 s charge you can hear coming, then a ring-shaped slam
  pulse_chg: { n: 1, len: 1.6, db: -22, gen: () => [
    { src: 'saw', f: 110, f1: 440, sw: 1.45, a: 0.35, hold: 1.05, d: 0.05, lvl: 0.3, lp: 500, lp1: 2200, fsw: 1.45, am: [13, 0.45], len: 1.52 },
    { src: 'sin', f: 220, f1: 880, sw: 1.45, a: 0.5, hold: 0.95, d: 0.05, lvl: 0.22, len: 1.52 },
    { src: 'noise', a: 0.9, hold: 0.55, d: 0.04, lvl: 0.25, bp: 600, bp1: 2400, fsw: 1.45, q: 1.2, len: 1.52 }] },
  pulse_hit: { n: 1, len: 1.3, db: -16, tail: 0.6, body: 2.9, gen: () => [
    ...knock(220, 0.55, 0.1),
    { src: 'sin', f: 95, f1: 32, sw: 0.4, a: 0.002, d: 0.22, lvl: 1 },
    { src: 'saw', f: 1300, f1: 90, sw: 0.25, a: 0.002, d: 0.12, lvl: 0.35, lp: 2600, lp1: 300, fsw: 0.3 },
    { src: 'noise', a: 0.001, d: 0.1, lvl: 0.8, lp: 2400, lp1: 250, fsw: 0.5 },
    { src: 'sin', at: 0.02, f: 620, fm: 1.5, fmI: 0.8, fmD: 0.2, a: 0.003, d: 0.3, lvl: 0.16, am: [9, 0.5] }] },
  // a sealed core shrugging off a hit: a dull, short clank (it repeats, so it stays small)
  sealed: { n: 1, len: 0.3, db: -28, gen: () => [
    { src: 'sqr', f: 196, f1: 150, sw: 0.08, a: 0.002, d: 0.06, lvl: 0.3, lp: 900 },
    ...metal([620, 1450], [0.08, 0.05], [0.25, 0.1])] },
  // ---- the alien capitals answer the second stage their own way (sim FACTION_RESPONSE)
  bloom: { n: 1, len: 2.0, db: -17, gen: () => [            // Spore Bloom (Mycelia): a breathing swell, a heartbeat, rising bubbles
    { src: 'pink', a: 0.5, hold: 0.3, d: 0.4, lvl: 0.8, lp: 500, lp1: 1600, fsw: 0.8, am: [5, 0.5] },
    { src: 'sin', f: 70, f1: 48, sw: 0.12, a: 0.004, d: 0.1, lvl: 0.8, len: 0.35 },
    { src: 'sin', at: 0.28, f: 66, f1: 45, sw: 0.12, a: 0.004, d: 0.12, lvl: 0.7, len: 0.4 },
    ...[0.35, 0.5, 0.62, 0.8, 0.95].map((at, k) => ({ src: 'sin', at, f: 380 + k * 90, f1: 700 + k * 160, sw: 0.08, a: 0.004, d: 0.05, lvl: 0.18, len: 0.15 })),
    { src: 'tri', at: 0.4, f: mtof(64), a: 0.3, d: 0.6, lvl: 0.15, vib: [4, 0.012], lp: 1500 }] },
  reflash: { n: 1, len: 2.0, db: -17, gen: () => [          // Prism Reflash (Archon Synod): a flash, a prism arpeggio, the aegis hum
    { src: 'noise', a: 0.25, d: 0.15, lvl: 0.4, bp: 1200, bp1: 3600, fsw: 0.35, q: 2, len: 0.5 },
    ...notesL([69, 73, 76, 80, 81].map(mtof), 0.045, { src: 'sin', fm: 2, fmI: 0.9, fmD: 0.25, a: 0.002, d: 0.4, lvl: 0.16 }),
    { src: 'sin', at: 0.2, f: 220, a: 0.15, hold: 0.6, d: 0.5, lvl: 0.35, am: [11, 0.35] },
    { src: 'sin', at: 0.2, f: 330.5, a: 0.15, hold: 0.6, d: 0.5, lvl: 0.2, am: [11, 0.35] }] },
  bleed: { n: 1, len: 2.0, db: -17, gen: () => [            // Carrier Bleed (Null Relay): Signal drains away, then the guns overcharge
    { src: 'sin', f: 900, f1: 90, sw: 0.9, a: 0.01, d: 0.4, lvl: 0.4, vib: [7, 0.03] },
    { src: 'sin', f: 905, f1: 91, sw: 0.9, a: 0.01, d: 0.4, lvl: 0.3, vib: [6.3, 0.03] },
    { src: 'bits', range: [200, 1600], step: 0.02, a: 0.01, hold: 0.5, d: 0.1, lvl: 0.1, lp: 2400, len: 0.75 },
    { src: 'sin', at: 0.05, f: 60, f1: 30, sw: 0.8, a: 0.05, d: 0.4, lvl: 0.6 },
    { src: 'saw', at: 0.85, f: 140, f1: 420, sw: 0.7, a: 0.1, hold: 0.4, d: 0.15, lvl: 0.18, lp: 900, lp1: 2200, fsw: 0.7, am: [18, 0.5], len: 1.05 }] },
  // ---- STATIC's answers: reprints, the Quota response, reinforcements, alarms
  print: { n: 2, len: 0.5, db: -24, gen: (r, j) => [
    { src: 'noise', a: 0.0008, d: 0.03, lvl: 0.7, lp: 900 }, { src: 'sin', f: 150, f1: 90, sw: 0.05, a: 0.001, d: 0.04, lvl: 0.6 },
    { src: 'saw', at: 0.05, f: 300 * j, f1: 640 * j, sw: 0.15, a: 0.01, d: 0.06, lvl: 0.15, lp: 1100, len: 0.18 },
    { src: 'noise', at: 0.21, a: 0.0008, d: 0.03, lvl: 0.7, lp: 800 }, { src: 'sin', at: 0.21, f: 130, f1: 80, sw: 0.05, a: 0.001, d: 0.05, lvl: 0.6 }] },
  resp_print: { n: 1, len: 1.4, db: -14, gen: () => [
    { src: 'sin', f: 70, f1: 32, sw: 0.4, a: 0.002, d: 0.25, lvl: 1 }, { src: 'noise', a: 0.001, d: 0.1, lvl: 0.9, lp: 1500 },
    ...metal([180, 420, 735], [0.35, 0.22, 0.14], [0.35, 0.25, 0.12]),
    { src: 'saw', at: 0.12, f: 440, a: 0.02, hold: 0.45, d: 0.15, lvl: 0.2, lp: 1400 }, { src: 'saw', at: 0.12, f: 466, a: 0.02, hold: 0.45, d: 0.15, lvl: 0.2, lp: 1400 },
    { src: 'saw', at: 0.12, f: 220, a: 0.02, hold: 0.45, d: 0.15, lvl: 0.18, lp: 900 }] },
  alarm: { n: 1, len: 0.42, db: -22, gen: () => [
    { src: 'sqr', f: 700, a: 0.01, hold: 0.13, d: 0.02, lvl: 0.3, lp: 1500, len: 0.18 },
    { src: 'sqr', at: 0.18, f: 560, a: 0.01, hold: 0.15, d: 0.04, lvl: 0.3, lp: 1300, len: 0.24 }] },
  reinforce: { n: 1, len: 1.3, db: -18, gen: () => [
    { src: 'noise', a: 0.25, d: 0.4, lvl: 0.7, bp: 1800, bp1: 500, fsw: 1.0, q: 0.8 },
    { src: 'saw', f: 196, a: 0.06, hold: 0.5, d: 0.2, lvl: 0.25, lp: 900 }, { src: 'saw', f: 147, a: 0.06, hold: 0.5, d: 0.2, lvl: 0.2, lp: 700 },
    { src: 'sin', f: 60, a: 0.2, d: 0.4, lvl: 0.4 }] },
  klaxon: { n: 1, len: 1.0, db: -19, gen: () => [0, 0.45].flatMap(at => [
    { src: 'saw', at, f: 520, f1: 390, sw: 0.4, a: 0.02, hold: 0.25, d: 0.08, lvl: 0.3, lp: 1400, len: 0.42 },
    { src: 'sqr', at, f: 260, f1: 195, sw: 0.4, a: 0.02, hold: 0.25, d: 0.08, lvl: 0.15, lp: 900, len: 0.42 }]) },
  // ---- dropships and squads
  drop_go: { n: 2, len: 0.9, db: -19, gen: (r, j) => [
    { src: 'saw', f: 70 * j, f1: 175 * j, sw: 0.6, a: 0.08, d: 0.3, lvl: 0.4, lp: 600, lp1: 1500, fsw: 0.6 },
    { src: 'noise', a: 0.1, d: 0.3, lvl: 0.8, bp: 500, bp1: 2000, fsw: 0.7, q: 0.9 },
    { src: 'sin', f: 55, f1: 80, sw: 0.5, a: 0.1, d: 0.3, lvl: 0.5 }] },
  drop_land: { n: 2, len: 1.1, db: -16, tail: 0.7, body: 3.3, gen: (r, j) => [
    ...knock(215, 0.6, 0.07),
    { src: 'sin', f: 75 * j, f1: 30, sw: 0.35, a: 0.002, d: 0.18, lvl: 1 },
    { src: 'noise', a: 0.002, d: 0.12, lvl: 0.9, lp: 700, lp1: 200, fsw: 0.3 },
    ...metal([235 * j, 610 * j, 1020 * j], [0.18, 0.1, 0.07], [0.3, 0.18, 0.1], 0.04),
    { src: 'noise', at: 0.14, a: 0.04, d: 0.25, lvl: 0.22, bp: 2400, q: 0.7 }] },
  steps: { n: 3, len: 1.1, db: -27, gen: (r, j, vi) => {
    const L = [], cnt = 5 + vi * 3;
    for (let k = 0; k < cnt; k++) {
      const at = 0.04 + k * 0.072 + r() * 0.02, lv = 1 - k / cnt * 0.6;
      L.push({ src: 'noise', at, a: 0.002, d: 0.022, lvl: 0.8 * lv, lp: k % 2 ? 700 : 480, len: 0.12 },
        { src: 'noise', at: at + 0.006, a: 0.001, d: 0.012, lvl: 0.25 * lv, bp: 2000, q: 1, len: 0.08 });
    }
    return L; } },
  // ---- the Lantern's broadcasts
  bc_spike: { n: 1, len: 0.5, db: -17, gen: () => [
    { src: 'saw', f: 1400, f1: 150, sw: 0.1, a: 0.001, d: 0.11, lvl: 0.45, lp: 2200, len: 0.12 },
    { src: 'sin', f: 95, f1: 45, sw: 0.12, a: 0.001, d: 0.12, lvl: 0.7 },
    { src: 'noise', at: 0.01, a: 0.001, d: 0.05, lvl: 0.35, bp: 3000, bp1: 900, fsw: 0.1, q: 2 },
    { src: 'sin', at: 0.02, f: 2600, fm: 1.5, fmI: 0.3, fmD: 0.05, a: 0.001, d: 0.06, lvl: 0.12 }] },
  spike_hit: { n: 2, len: 1.7, db: -12, tail: 0.6, body: 3.1, gen: (r, j) => [
    ...knock(265, 0.7, 0.1),
    { src: 'noise', a: 0.0005, d: 0.035, lvl: 1, hp: 700, lp: 6000 },
    { src: 'sin', f: 150 * j, f1: 34, sw: 0.32, a: 0.001, d: 0.3, lvl: 1 },
    { src: 'sin', f: 58 * j, f1: 30, sw: 0.5, a: 0.004, d: 0.5, lvl: 0.9 },
    { src: 'saw', f: 320 * j, f1: 55, sw: 0.22, a: 0.001, d: 0.16, lvl: 0.5, lp: 1400, lp1: 200, fsw: 0.3 },
    { src: 'noise', at: 0.015, a: 0.003, d: 0.38, lvl: 0.55, lp: 2400, lp1: 180, fsw: 0.5 },
    ...[1760, 2637, 3520].map((f, k) => ({ src: 'sin', f: f * j, fm: 1.41, fmI: 0.5, fmD: 0.1, a: 0.001, d: 0.22 - k * 0.05, lvl: 0.12 })),
    { src: 'crackle', at: 0.04, dens: 400, ck: 0.4, a: 0.002, d: 0.36, lvl: 0.42, bp: 2500, q: 0.7 }] },
  bc_beacon: { n: 1, len: 1.1, db: -18, gen: () => [
    { src: 'sin', f: 1400, f1: 420, sw: 0.32, a: 0.01, d: 0.2, lvl: 0.35, len: 0.34 },
    { src: 'noise', a: 0.08, d: 0.15, lvl: 0.3, bp: 1200, bp1: 500, fsw: 0.3, q: 1, len: 0.36 },
    { src: 'sin', at: 0.34, f: 110, f1: 55, sw: 0.1, a: 0.001, d: 0.07, lvl: 0.8 },
    ...metal([380, 980], [0.12, 0.08], [0.25, 0.12], 0.34),
    { src: 'tri', at: 0.52, f: 1319, a: 0.003, d: 0.08, lvl: 0.3, len: 0.12 }, { src: 'tri', at: 0.64, f: 1976, a: 0.003, d: 0.2, lvl: 0.3 }] },
  bc_surge: { n: 1, len: 1.1, db: -18, gen: () => [
    { src: 'noise', a: 0.25, d: 0.3, lvl: 0.6, bp: 400, bp1: 2200, fsw: 0.6, q: 1.1, am: [16, 0.6] },
    { src: 'saw', f: 220, f1: 440, sw: 0.6, a: 0.2, d: 0.35, lvl: 0.25, lp: 1600, am: [16, 0.5] },
    { src: 'saw', f: 330, f1: 660, sw: 0.6, a: 0.2, d: 0.35, lvl: 0.18, lp: 1800, am: [16, 0.5] },
    { src: 'tri', at: 0.55, f: 880, a: 0.005, d: 0.3, lvl: 0.3 }] },
  // The Medkit (1.2.0), made on purpose: the canister comes down and sets itself on the ground, softly; then the healing begins as one
  // warm swell of held notes. Nothing sounds at each heal tick.
  bc_medkit: { made: true, n: 1, len: 0.72, db: -21, gen: () => [
    { src: 'noise', a: 0.16, d: 0.06, lvl: 0.42, bp: 2100, bp1: 620, fsw: 0.3, q: 1.1, len: 0.32 },
    { src: 'sin', f: 920, f1: 410, sw: 0.28, a: 0.08, d: 0.08, lvl: 0.2, len: 0.32 },
    ...knock(165, 0.42, 0.07, 0.29),
    { src: 'sin', at: 0.29, f: 128, f1: 74, sw: 0.1, a: 0.002, d: 0.1, lvl: 0.7 },
    { src: 'noise', at: 0.4, a: 0.0006, d: 0.018, lvl: 0.45, bp: 2600, q: 1.2, len: 0.06 }, { src: 'noise', at: 0.47, a: 0.0006, d: 0.018, lvl: 0.35, bp: 3100, q: 1.2, len: 0.06 }] },   // two catches open
  bc_mend: { made: true, n: 1, len: 1.9, db: -23, gen: () => [
    ...[[523.25, 0.34], [659.26, 0.24], [783.99, 0.28], [1046.5, 0.16]].flatMap(([f, lvl], k) => [{ src: 'sin', at: k * 0.09, f, a: 0.34, hold: 0.28, d: 0.5, lvl }, { src: 'sin', at: k * 0.09, f: f * 1.004, a: 0.4, hold: 0.24, d: 0.5, lvl: lvl * 0.5 }]),
    { src: 'tri', f: 261.63, a: 0.4, hold: 0.3, d: 0.55, lvl: 0.26, lp: 900 },
    { src: 'noise', a: 0.5, d: 0.6, lvl: 0.07, bp: 3400, q: 0.9 }] },
  bc_hijack: { n: 1, len: 1.0, db: -18, gen: () => [
    { src: 'bits', range: [300, 1400], step: 0.025, a: 0.005, hold: 0.45, d: 0.05, lvl: 0.3, lp: 2600, len: 0.55, am: [40, 0.8] },
    { src: 'noise', a: 0.45, d: 0.05, lvl: 0.3, bp: 600, bp1: 2400, fsw: 0.5, q: 1.5, len: 0.55 },
    { src: 'sqr', at: 0.55, f: 784, a: 0.003, d: 0.12, lvl: 0.25, lp: 2400, len: 0.15 }, { src: 'sqr', at: 0.66, f: 1175, a: 0.003, d: 0.25, lvl: 0.25, lp: 2600 }] },
  bc_blackout: { n: 1, len: 1.8, db: -14, tail: 0.6, body: 2.9, gen: () => [
    ...knock(225, 0.6, 0.12),
    { src: 'sin', f: 60, f1: 28, sw: 0.6, a: 0.003, d: 0.35, lvl: 1 },
    { src: 'saw', f: 240, f1: 35, sw: 1.2, a: 0.004, d: 0.5, lvl: 0.45, lp: 1800, lp1: 150, fsw: 1.2 },
    { src: 'noise', a: 0.001, d: 0.1, lvl: 0.7, lp: 3000, lp1: 300, fsw: 0.4 },
    { src: 'crackle', at: 0.1, dens: 300, ck: 0.5, a: 0.05, d: 0.6, lvl: 0.4, bp: 1800, q: 0.7 }] },
  // The Barrage, 1.1.1 (the Founder: it sounded like a volley of whistling arrows). Made here on purpose (`made`), not recorded:
  // a deep rack launch from orbit, the roar of a heavy rocket, and an artillery blast. The cue names stay.
  bc_wave: { made: true, n: 1, len: 1.1, db: -17, tail: 0.6, body: 2.6, gen: () => [
    ...knock(190, 0.65, 0.09),
    { src: 'noise', a: 0.0005, d: 0.035, lvl: 1.5, bp: 1800, q: 0.7, len: 0.14 },   // the rack's latches let go
    { src: 'noise', at: 0.02, a: 0.02, hold: 0.06, d: 0.22, lvl: 0.5, lp: 1200, lp1: 220, fsw: 0.5 },   // the rush out of the tubes
    { src: 'sin', f: 90, f1: 38, sw: 0.45, a: 0.004, hold: 0.14, d: 0.28, lvl: 1.1 },
    { src: 'tri', f: 180, f1: 76, sw: 0.45, a: 0.004, d: 0.22, lvl: 0.3, drive: 2 }] },
  bar_whistle: { made: true, n: 3, len: 0.86, db: -27, body: 1.4, gen: (r, j) => [
    { src: 'pink', a: 0.3, hold: 0.44, d: 0.07, lvl: 1.0, bp: 650 * j, bp1: 260 * j, fsw: 0.85, q: 1.3, am: [31 * j, 0.45] },
    { src: 'noise', a: 0.35, hold: 0.39, d: 0.07, lvl: 0.4, lp: 900 * j, lp1: 300 * j, fsw: 0.85, am: [47, 0.35] },
    { src: 'saw', f: 130 * j, f1: 62 * j, sw: 0.85, a: 0.25, hold: 0.47, d: 0.07, lvl: 0.25, lp: 650, lp1: 260, fsw: 0.85, fm: 0.53, fmI: 0.5 }] },
  bar_pop: { made: true, n: 4, len: 1.1, db: -13, tail: 0.8, body: 2.2, gen: (r, j) => [
    { src: 'noise', a: 0.0003, d: 0.022, lvl: 2.4, hp: 1300, len: 0.12 },   // the crack
    { src: 'noise', a: 0.001, d: 0.1, lvl: 0.85, lp: 2600 * j, lp1: 240, fsw: 0.3 },
    ...knock(150 * j, 0.95, 0.1),
    { src: 'sin', f: 110 * j, f1: 28, sw: 0.5, a: 0.002, hold: 0.07, d: 0.24, lvl: 1.4, drive: 1.5 },   // the sub-boom
    { src: 'pink', at: 0.08, a: 0.04, d: 0.32, lvl: 0.7, lp: 420 * j, lp1: 110, fsw: 0.7 },   // rubble coming down
    { src: 'crackle', at: 0.14, dens: 110, ck: 0.5, a: 0.01, d: 0.28, lvl: 0.3, bp: 1400 * j, q: 0.8 }] },
  // ---- squad skills
  charge: { n: 1, len: 0.35, db: -24, gen: () => notesL([1175, 1175], 0.12, { src: 'sin', a: 0.002, hold: 0.05, d: 0.02, lvl: 0.4, len: 0.09 }) },
  suppress: { n: 1, len: 0.6, db: -21, gen: r => {
    const L = [];
    for (let k = 0; k < 7; k++) {
      const at = k * 0.06 + r() * 0.01;
      L.push({ src: 'noise', at, a: 0.0005, d: 0.02, lvl: 0.8, bp: 1700 + r() * 400, q: 1, len: 0.08 }, { src: 'sin', at, f: 170, f1: 90, sw: 0.04, a: 0.001, d: 0.025, lvl: 0.5, len: 0.08 });
    }
    return L; } },
  triage: { n: 1, len: 1.0, db: -22, gen: () => [
    ...notesL([784, 988, 1175], 0.07, { src: 'sin', a: 0.02, d: 0.35, lvl: 0.4 }),
    { src: 'noise', a: 0.2, d: 0.3, lvl: 0.12, bp: 3000, q: 1 }] },
  mark: { n: 1, len: 0.5, db: -23, gen: () => [
    ...notesL([880, 1109, 1397], 0.07, { src: 'sqr', a: 0.002, hold: 0.03, d: 0.02, lvl: 0.22, lp: 2400, len: 0.06 }),
    { src: 'sin', at: 0.22, f: 1760, a: 0.003, d: 0.18, lvl: 0.35 }] },
  brace: { n: 1, len: 0.8, db: -21, gen: () => [
    { src: 'sin', f: 120, f1: 70, sw: 0.08, a: 0.001, d: 0.06, lvl: 0.8 }, ...metal([260, 690], [0.15, 0.1], [0.3, 0.15]),
    { src: 'saw', at: 0.05, f: 110, a: 0.08, hold: 0.3, d: 0.2, lvl: 0.2, lp: 500, am: [9, 0.3] }] },
  heal: { n: 2, len: 0.35, db: -32, gen: (r, j) => [{ src: 'sin', f: 1568 * j, a: 0.03, d: 0.1, lvl: 0.4 }, { src: 'sin', f: 2093 * j, at: 0.04, a: 0.03, d: 0.1, lvl: 0.3 }] },
  beacon_lost: { n: 1, len: 0.7, db: -21, gen: () => [
    { src: 'tri', f: 1319, f1: 330, sw: 0.4, a: 0.003, d: 0.2, lvl: 0.45, lp: 3000 },
    { src: 'crackle', dens: 500, ck: 0.5, a: 0.001, d: 0.2, lvl: 0.5, bp: 1800, q: 0.8 },
    { src: 'noise', a: 0.001, d: 0.05, lvl: 0.5, lp: 1200 }] },
  jam: { n: 1, len: 0.3, db: -24, gen: () => [
    { src: 'sqr', f: 140, a: 0.005, hold: 0.16, d: 0.04, lvl: 0.35, lp: 1000, len: 0.26 },
    { src: 'sqr', f: 148, a: 0.005, hold: 0.16, d: 0.04, lvl: 0.35, lp: 1000, len: 0.26 }] },
  injunct: { n: 1, len: 0.8, db: -25, gen: () => [
    { src: 'sin', f: 500, f1: 1150, sw: 0.75, a: 0.05, hold: 0.55, d: 0.05, lvl: 0.4, vib: [11, 0.02] },
    { src: 'tri', f: 250, f1: 575, sw: 0.75, a: 0.05, hold: 0.55, d: 0.05, lvl: 0.2, lp: 1500 }] },
  tick: { n: 1, len: 0.12, db: -24, gen: () => [{ src: 'sin', f: 1650, a: 0.0008, d: 0.018, lvl: 0.8 }, { src: 'sin', f: 830, a: 0.0008, d: 0.03, lvl: 0.4 }] },
  hq_laser: { n: 1, len: 0.45, db: -19, gen: () => [
    { src: 'saw', f: 1420, f1: 260, sw: 0.19, a: 0.004, d: 0.1, lvl: 0.35, lp: 3200 },
    { src: 'tri', f: 880, f1: 180, sw: 0.22, a: 0.005, d: 0.12, lvl: 0.4 },
    { src: 'noise', at: 0.02, a: 0.002, d: 0.08, lvl: 0.4, bp: 2600, bp1: 480, fsw: 0.14, q: 1 },
    { src: 'sin', f: 90, f1: 45, sw: 0.2, a: 0.002, d: 0.1, lvl: 0.5 }] },
  // a Supply Pod popped like bubble wrap: a hollow thump dropping from 780 to 210 Hz and the membrane's snap; four takes, 6% apart.
  // made: no recording on purpose
  pod_pop: { n: 4, len: 0.14, db: -19, made: 1, gen: (r, j) => [
    { src: 'sin', f: 780 * j, f1: 210 * j, sw: 0.045, a: 0.0008, d: 0.022, lvl: 1, len: 0.11 },
    { src: 'noise', a: 0.0002, d: 0.0045, lvl: 0.85, hp: 2800, lp: 9000, len: 0.012 }] },
  pod_beryl: { n: 2, len: 0.55, db: -27, made: 1, gen: (r, j) => [
    { src: 'sin', f: 2637 * j, at: 0.045, a: 0.002, d: 0.13, lvl: 0.55 }, { src: 'sin', f: 3951 * j, at: 0.062, a: 0.002, d: 0.1, lvl: 0.3 },
    { src: 'sin', f: 5274 * j, at: 0.085, a: 0.002, d: 0.08, lvl: 0.14 }] },
  // ---- interface
  // the title screen's Begin Transmission: a sweep up, a little data chatter, then a D major add9 (the base theme's key)
  begin: { n: 1, len: 2.0, db: -19, gen: () => [
    { src: 'noise', a: 0.45, d: 0.06, lvl: 0.5, bp: 300, bp1: 2400, fsw: 0.5, q: 1, len: 0.55 },
    { src: 'bits', range: [600, 2400], step: 0.03, at: 0.1, a: 0.01, hold: 0.35, d: 0.05, lvl: 0.12, lp: 3000, len: 0.5 },
    ...chordL([50, 54, 57, 64], { src: 'saw', at: 0.5, a: 0.05, d: 0.7, lvl: 0.09, lp: 1800, lp1: 900, fsw: 1.2 }),
    { src: 'sin', at: 0.5, f: mtof(38), a: 0.01, d: 0.5, lvl: 0.4 },
    { src: 'sin', at: 0.52, f: mtof(86), fm: 3.5, fmI: 0.6, fmD: 0.2, a: 0.003, d: 0.45, lvl: 0.18 }] },
  click: { n: 3, len: 0.06, db: -33, gen: (r, j) => [
    { src: 'sin', f: 1150 * j, f1: 700 * j, sw: 0.025, a: 0.0005, d: 0.012, lvl: 0.6 },
    { src: 'noise', a: 0.0003, d: 0.004, lvl: 0.3, bp: 2500, q: 1.2 }] },
  tab: { n: 2, len: 0.17, db: -33, gen: (r, j) => [   // a screen or a card sliding in: a soft swish with a tick on it
    { src: 'noise', a: 0.045, d: 0.03, lvl: 0.55, bp: 900 * j, bp1: 3200 * j, fsw: 0.11, q: 1.3 },
    { src: 'sin', f: 640 * j, f1: 540 * j, sw: 0.04, a: 0.001, d: 0.02, lvl: 0.55 }, { src: 'tri', f: 1280 * j, a: 0.001, d: 0.01, lvl: 0.12 }] },
  buy: { n: 1, len: 0.45, db: -27, gen: () => [
    { src: 'sin', f: 1318.5, fm: 4, fmI: 1.2, fmD: 0.03, a: 0.001, d: 0.12, lvl: 0.7 },
    { src: 'sin', f: 2637, a: 0.001, d: 0.04, lvl: 0.12 }] },
  toast: { n: 1, len: 0.5, db: -33, gen: () => [
    { src: 'sin', f: 988, a: 0.005, d: 0.09, lvl: 0.5, len: 0.15 }, { src: 'sin', at: 0.09, f: 1319, a: 0.005, d: 0.18, lvl: 0.45 }] },
  // Caret, SIGNAL's insertion process (ui.js): one soft run of synthetic syllables per phrase it says. Six variants,
  // two each of a rise, a fall and a rise-then-fall, at different base pitches; a warble and a formant band keep it
  // a voice rather than a beep
  talk: { n: 6, len: 0.2, db: -32, gen: (r, j, vi) => {
    const f = [540, 600, 500, 660, 560, 620][vi % 6] * j, shape = vi % 3, sy = shape === 2 ? 3 : 2, L = [];
    for (let k = 0; k < sy; k++) {
      const at = 0.006 + k * 0.052, u = k / (sy - 1);
      const m = shape === 0 ? 1 + 0.32 * u : shape === 1 ? 1.32 - 0.32 * u : 1 + 0.3 * Math.sin(Math.PI * u);
      const f0 = f * m, f1 = f0 * (shape === 1 ? 0.94 : 1.05);
      L.push({ src: 'tri', at, f: f0, f1, sw: 0.04, a: 0.004, hold: 0.018, d: 0.012, lvl: 0.55, bp: 1500 + 300 * r(), q: 0.9, len: 0.05, vib: [32, 0.012] },
        { src: 'sqr', at, f: f0 * 2, f1: f1 * 2, sw: 0.04, a: 0.004, hold: 0.014, d: 0.01, lvl: 0.08, lp: 2600, len: 0.045 });
    }
    return L; } },
  unlock: { n: 1, len: 1.9, db: -20, gen: () => [
    ...notesL([659, 831, 988, 1319, 1661], 0.08, { src: 'sin', fm: 3.5, fmI: 0.6, fmD: 0.15, a: 0.004, d: 0.5, lvl: 0.32 }),
    ...chordL([64, 68, 71], { src: 'saw', at: 0.3, a: 0.3, d: 0.6, lvl: 0.07, lp: 1400 })] },
  result_win: { n: 1, len: 1.8, db: -22, gen: () => [
    { src: 'noise', a: 0.18, d: 0.08, lvl: 0.5, bp: 500, bp1: 2400, fsw: 0.25, q: 1, len: 0.3 },
    ...chordL([64, 68, 71, 75, 78], { src: 'tri', at: 0.22, a: 0.02, d: 0.7, lvl: 0.18, lp: 2600 })] },
  result_lose: { n: 1, len: 1.8, db: -24, gen: () => [
    { src: 'noise', a: 0.18, d: 0.08, lvl: 0.5, bp: 1800, bp1: 500, fsw: 0.25, q: 1, len: 0.3 },
    ...chordL([52, 55, 59, 66], { src: 'tri', at: 0.22, a: 0.03, d: 0.7, lvl: 0.2, lp: 1600 })] },
  squad_order: { n: 2, len: 0.2, db: -27, gen: (r, j) => [
    { src: 'tri', f: 523 * j, a: 0.002, d: 0.04, lvl: 0.5, len: 0.07, lp: 2500 }, { src: 'tri', at: 0.05, f: 784 * j, a: 0.002, d: 0.06, lvl: 0.45, lp: 2800 }] },
  radio_order: { n: 3, len: 0.16, db: -26, gen: (r, j) => [
    { src: 'noise', a: 0.0006, d: 0.016, lvl: 0.72, bp: 2650 * j, bp1: 1800 * j, fsw: 0.025, q: 2.2, len: 0.04 },
    { src: 'sqr', at: 0.012, f: 1680 * j, a: 0.0005, hold: 0.01, d: 0.012, lvl: 0.22, bp: 2100 * j, q: 1.4, len: 0.032 },
    { src: 'tri', at: 0.048, f: 960 * j, f1: 1320 * j, sw: 0.035, a: 0.001, d: 0.026, lvl: 0.42, lp: 3200, len: 0.06 },
    { src: 'noise', at: 0.078, a: 0.0005, d: 0.014, lvl: 0.55, bp: 2300 * j, q: 2.0, len: 0.035 }] },
  launch: { n: 1, len: 0.9, db: -21, gen: () => [
    { src: 'saw', f: 110, f1: 330, sw: 0.5, a: 0.05, d: 0.25, lvl: 0.25, lp: 900, lp1: 2200, fsw: 0.5 },
    { src: 'noise', a: 0.06, d: 0.3, lvl: 0.7, bp: 700, bp1: 2400, fsw: 0.5, q: 0.9 },
    { src: 'tri', at: 0.25, f: 659, f1: 988, sw: 0.2, a: 0.01, d: 0.18, lvl: 0.25 }] },
  build_place: { n: 1, len: 0.4, db: -24, gen: () => [
    { src: 'tri', f: 320, f1: 560, sw: 0.08, a: 0.003, d: 0.06, lvl: 0.5, lp: 2400 },
    { src: 'noise', a: 0.001, d: 0.03, lvl: 0.5, bp: 1600, q: 1.2 },
    ...metal([410, 1090], [0.08, 0.05], [0.25, 0.12], 0.05)] },
  build_done: { n: 1, len: 1.1, db: -22, gen: () => notesL([440, 554, 659, 880], 0.075, { src: 'sin', fm: 2, fmI: 0.6, fmD: 0.08, a: 0.003, d: 0.3, lvl: 0.4 }) },
  research_done: { n: 1, len: 1.1, db: -22, gen: () => notesL([523, 659, 784, 1047], 0.08, { src: 'sin', fm: 3, fmI: 0.5, fmD: 0.1, a: 0.003, d: 0.32, lvl: 0.4 }) },
  milestone: { n: 1, len: 1.1, db: -21, gen: () => notesL([587, 880, 1175, 1760], 0.085, { src: 'tri', a: 0.003, d: 0.3, lvl: 0.35, lp: 3200 }) },
  jackpot: { n: 1, len: 1.2, db: -20, gen: () => [
    ...notesL([523, 659, 784, 1047, 1319], 0.065, { src: 'sin', fm: 3.5, fmI: 0.7, fmD: 0.12, a: 0.003, d: 0.3, lvl: 0.35 }),
    { src: 'noise', at: 0.25, a: 0.05, d: 0.25, lvl: 0.1, bp: 3500, q: 1.2 }] },
  sweep_win: { n: 1, len: 1.1, db: -21, gen: () => notesL([392, 523, 659, 784], 0.085, { src: 'tri', a: 0.003, d: 0.3, lvl: 0.38, lp: 3000 }) },
  loss: { n: 1, len: 0.9, db: -22, gen: () => [
    { src: 'tri', f: 330, a: 0.01, hold: 0.12, d: 0.1, lvl: 0.4, lp: 1800, len: 0.3 },
    { src: 'tri', at: 0.2, f: 247, f1: 233, sw: 0.4, a: 0.01, d: 0.3, lvl: 0.4, lp: 1500 },
    { src: 'sin', at: 0.2, f: 62, a: 0.01, d: 0.3, lvl: 0.3 }] },
  // ---- the things that used to be silent or borrowed another sound
  deny: { n: 1, len: 0.3, db: -25, gen: () => [
    { src: 'sqr', f: 208, a: 0.004, hold: 0.05, d: 0.025, lvl: 0.4, lp: 1100, len: 0.1 },
    { src: 'sqr', at: 0.11, f: 156, a: 0.004, hold: 0.07, d: 0.04, lvl: 0.4, lp: 900 }] },
  ready: { n: 1, len: 0.5, db: -31, gen: () => [
    { src: 'sin', f: 1175, a: 0.004, d: 0.09, lvl: 0.45 }, { src: 'sin', at: 0.09, f: 1568, a: 0.004, d: 0.18, lvl: 0.4 }] },
  count: { n: 1, len: 0.22, db: -23, gen: () => [
    { src: 'sin', f: 880, a: 0.001, d: 0.05, lvl: 0.7 }, { src: 'tri', f: 1760, a: 0.001, d: 0.025, lvl: 0.2 },
    { src: 'noise', a: 0.0003, d: 0.004, lvl: 0.3, bp: 2600, q: 1.5 }] },
  level_up: { n: 1, len: 0.95, db: -22, gen: () => [   // a level that matters: a thump under a rising fifth, not the coin of a purchase
    { src: 'sin', f: 196, f1: 98, sw: 0.09, a: 0.001, d: 0.09, lvl: 0.55, drive: 1.8 },
    ...notesL([494, 740, 988], 0.07, { src: 'tri', at: 0.02, a: 0.003, d: 0.26, lvl: 0.34, lp: 3400 }),
    { src: 'sin', at: 0.16, f: 1976, fm: 2, fmI: 0.5, fmD: 0.1, a: 0.003, d: 0.2, lvl: 0.12 }] },
  press: { n: 3, len: 0.11, db: -28, gen: (r, j) => [
    { src: 'sin', f: 520 * j, f1: 330 * j, sw: 0.035, a: 0.0008, d: 0.025, lvl: 0.7, drive: 1.8 },
    { src: 'sin', at: 0.012, f: 1560 * j, a: 0.001, d: 0.022, lvl: 0.22 },
    { src: 'noise', a: 0.0003, d: 0.005, lvl: 0.45, bp: 3000, q: 1.2 }] },
  // a unit is ready: two quiet airy notes a fifth apart (880 to 1318.5 Hz). No noise and nothing low, so it can't read as a knock.
  // made: the recording of this name was a door slam and is not played
  trained: { n: 2, len: 0.46, db: -32, made: 1, gen: (r, j) => [
    { src: 'sin', f: 880 * j, a: 0.008, d: 0.08, lvl: 0.5 }, { src: 'sin', f: 1318.5 * j, at: 0.09, a: 0.008, d: 0.08, lvl: 0.45 },
    { src: 'sin', f: 2637 * j, at: 0.09, a: 0.008, d: 0.05, lvl: 0.05 }] },
  stamp: { n: 1, len: 0.6, db: -18, tail: 0.5, body: 1.8, gen: () => [...knock(230, 0.8, 0.07),
    { src: 'sin', f: 90, f1: 45, sw: 0.1, a: 0.001, d: 0.1, lvl: 0.7, drive: 2 },
    { src: 'noise', a: 0.0005, d: 0.03, lvl: 0.7, lp: 2600 }, ...metal([520, 1340], [0.09, 0.06], [0.2, 0.1], 0.012)] },
  rollback: { n: 1, len: 2.2, db: -18, gen: () => [
    { src: 'saw', f: 660, f1: 70, sw: 1.5, a: 0.02, hold: 0.6, d: 0.4, lvl: 0.3, lp: 3000, lp1: 250, fsw: 1.6, vib: [9, 0.02] },
    { src: 'noise', a: 0.9, d: 0.15, lvl: 0.45, bp: 2600, bp1: 300, fsw: 1.2, q: 1.1, len: 1.3 },
    { src: 'sin', at: 1.25, f: 73, f1: 36, sw: 0.5, a: 0.003, d: 0.3, lvl: 0.9, drive: 2 }, ...knock(200, 0.5, 0.1, 1.25),
    ...chordL([62, 69, 74], { src: 'tri', at: 1.3, a: 0.02, d: 0.45, lvl: 0.16, lp: 2400 })] },
  away_open: { n: 1, len: 1.1, db: -25, gen: () => [
    { src: 'bits', range: [700, 2600], step: 0.028, a: 0.01, hold: 0.18, d: 0.05, lvl: 0.1, lp: 3200, len: 0.32 },
    ...notesL([659, 880, 988, 1319], 0.085, { src: 'sin', at: 0.12, fm: 2, fmI: 0.5, fmD: 0.1, a: 0.004, d: 0.26, lvl: 0.32 })] },
  // ---- your own troops
  squad_hit: { n: 3, len: 0.2, db: -29, gen: (r, j) => [
    { src: 'sin', f: 190 * j, f1: 90, sw: 0.06, a: 0.001, d: 0.045, lvl: 0.7, drive: 2.4, lp: 1400 },
    { src: 'noise', a: 0.0005, d: 0.02, lvl: 0.55, lp: 1700 },
    { src: 'noise', at: 0.05, a: 0.002, d: 0.035, lvl: 0.22, bp: 2400 * j, q: 2 }] },
  squad_down: { n: 1, len: 1.0, db: -20, gen: () => [
    { src: 'noise', a: 0.0006, d: 0.05, lvl: 0.55, bp: 2200, q: 0.8 },
    { src: 'sqr', at: 0.03, f: 740, a: 0.004, hold: 0.1, d: 0.04, lvl: 0.28, lp: 2200, len: 0.18 },
    { src: 'sqr', at: 0.2, f: 494, f1: 370, sw: 0.3, a: 0.004, hold: 0.14, d: 0.12, lvl: 0.3, lp: 1800 },
    { src: 'crackle', at: 0.34, dens: 420, ck: 0.5, a: 0.01, d: 0.18, lvl: 0.3, bp: 1900, q: 0.9 }] },
  // ---- base defense
  def_alarm: { n: 1, len: 0.9, db: -19, gen: () => [0, 0.36].flatMap(at => [
    { src: 'saw', at, f: 622, a: 0.008, hold: 0.12, d: 0.03, lvl: 0.3, lp: 2400, len: 0.18 },
    { src: 'saw', at: at + 0.17, f: 466, a: 0.008, hold: 0.12, d: 0.04, lvl: 0.3, lp: 2000, len: 0.2 }]) },
  def_win: { n: 1, len: 2.0, db: -18, gen: () => [...knock(220, 0.6, 0.08),
    ...notesL([50, 57, 62, 66].map(mtof), 0.11, { src: 'saw', a: 0.01, hold: 0.1, d: 0.22, lvl: 0.16, lp: 2600 }),
    ...chordL([62, 66, 69, 74], { src: 'saw', at: 0.45, a: 0.02, hold: 0.35, d: 0.5, lvl: 0.1, lp: 2400 }),
    ...notesL([1175, 1480, 1760, 2349], 0.07, { src: 'sin', at: 0.5, a: 0.003, d: 0.3, lvl: 0.13 })] },
  def_lost: { n: 1, len: 2.0, db: -20, body: 1.8, gen: () => [
    { src: 'sin', f: 98, f1: 49, sw: 0.9, a: 0.01, d: 0.6, lvl: 0.55, drive: 2.4 },
    ...chordL([57, 60], { src: 'saw', a: 0.03, hold: 0.25, d: 0.15, lvl: 0.14, lp: 1400, len: 0.5 }),
    ...chordL([55, 58], { src: 'saw', at: 0.45, a: 0.03, hold: 0.25, d: 0.15, lvl: 0.14, lp: 1200, len: 0.5 }),
    ...chordL([50, 53, 57], { src: 'saw', at: 0.9, a: 0.05, hold: 0.3, d: 0.45, lvl: 0.12, lp: 1100, lp1: 500, fsw: 0.9 })] },
  // ---- the base at work: Riggers, Cell Runners, and the odd sound of the place
  deposit: { n: 3, len: 0.45, db: -27, gen: (r, j) => [
    { src: 'sin', f: 300 * j, f1: 190 * j, sw: 0.08, a: 0.001, d: 0.05, lvl: 0.7, drive: 2 },
    { src: 'noise', a: 0.0005, d: 0.02, lvl: 0.6, lp: 2200 },
    ...metal([640 * j, 1490 * j], [0.08, 0.05], [0.22, 0.12], 0.015),
    { src: 'sin', at: 0.09, f: 1319 * j, a: 0.004, d: 0.1, lvl: 0.18 }] },
  // a worker's small legs: three to five dry ticks of servo and claw, nothing under 2 kHz (no knock, no thump). made: no recording on purpose
  crawler_skitter: { made: 1, n: 4, len: 0.34, db: -40, band: [2200, 5800], gen: (r, j) => {
    const L = [];
    for (let k = 0, at = 0.004, n = 3 + Math.floor(r() * 3); k < n; k++, at += 0.035 + 0.025 * r()) {
      const f = (2900 + 1700 * r()) * j;
      L.push({ src: 'noise', at, a: 0.0004, d: 0.0032, lvl: 0.55 + 0.35 * r(), bp: f, q: 2.5, len: 0.028 });
      L.push({ src: 'sin', at, f, f1: f * 1.12, sw: 0.01, a: 0.0008, d: 0.0028, lvl: 0.18 + 0.16 * r(), len: 0.024 });
    }
    return L; } },
  // ruling 459: a Hauler cutting at an Alloy Lode. One short dry rasp that swells and dies, then two or three hard little grains of
  // crystal letting go. Nothing under 650 Hz, nothing held, no note. made: no recording on purpose
  mining_cut: { made: 1, n: 5, len: 0.48, db: -38, band: [650, 5600], gen: (r, j) => {
    const L = [
      { src: 'noise', at: 0.004, a: 0.055, hold: 0.07 + 0.06 * r(), d: 0.055, lvl: 0.5, bp: (820 + 220 * r()) * j, bp1: (1150 + 380 * r()) * j, fsw: 0.3, q: 1.6, len: 0.36 },
      { src: 'crackle', at: 0.02, dens: 230 + 130 * r(), ck: 0.45, a: 0.045, hold: 0.1, d: 0.05, lvl: 0.55, bp: 1350 * j, q: 1.1, len: 0.32 },
    ];
    for (let k = 0, at = 0.08 + 0.06 * r(), n = 2 + Math.floor(r() * 2); k < n; k++, at += 0.065 + 0.065 * r())
      L.push({ src: 'noise', at, a: 0.0003, d: 0.0016 + 0.0012 * r(), lvl: 0.95 - 0.18 * k, bp: (2900 + 2300 * r()) * j, q: 4.5, len: 0.012 });
    return L; } },
  cell_take: { n: 2, len: 0.3, db: -30, gen: (r, j) => [
    { src: 'sin', f: 480 * j, f1: 1400 * j, sw: 0.11, a: 0.006, d: 0.07, lvl: 0.45 },
    { src: 'crackle', dens: 700, ck: 0.5, a: 0.002, d: 0.06, lvl: 0.45, bp: 3000, q: 1 }] },
  radio_far: { n: 4, len: 0.8, db: -37, gen: (r, j, vi) => {
    const L = [{ src: 'noise', a: 0.02, hold: 0.5, d: 0.06, lvl: 0.25, bp: 1800, q: 0.8, len: 0.7 }];
    for (let k = 0, at = 0.05; k < 4 + vi; k++, at += 0.055 + 0.05 * r()) L.push({ src: 'tri', at, f: (420 + 380 * r()) * j, f1: (420 + 380 * r()) * j, sw: 0.04, a: 0.005, hold: 0.02, d: 0.012, lvl: 0.5, bp: 1300, q: 1.2, len: 0.06 });
    L.push({ src: 'sin', at: 0.68, f: 1500, a: 0.002, hold: 0.03, d: 0.01, lvl: 0.3, len: 0.06 });
    return L; } },
  gust: { n: 2, len: 3.0, db: -34, gen: (r, j) => [
    { src: 'pink', a: 1.3, hold: 0.2, d: 0.5, lvl: 1, bp: 320 * j, bp1: 780 * j, fsw: 1.5, q: 0.9 },
    { src: 'noise', a: 1.5, d: 0.4, lvl: 0.12, bp: 1400 * j, bp1: 2200 * j, fsw: 1.6, q: 3 }] },
  clank: { n: 3, len: 0.6, db: -36, tail: 1, gen: (r, j) => [
    ...metal([340 * j * (0.9 + 0.2 * r()), 910 * j, 1720 * j], [0.14, 0.09, 0.05], [0.45, 0.3, 0.15]),
    { src: 'noise', a: 0.0005, d: 0.015, lvl: 0.4, lp: 1600 }] },
  fizzle: { n: 1, len: 0.9, db: -22, gen: () => [
    { src: 'sin', f: 920, f1: 170, sw: 0.45, a: 0.004, d: 0.18, lvl: 0.4, am: [26, 0.7] },
    { src: 'crackle', dens: 900, ck: 0.55, a: 0.002, d: 0.22, lvl: 0.6, bp: 2400, q: 0.8 },
    { src: 'sqr', at: 0.3, f: 150, f1: 90, sw: 0.25, a: 0.01, hold: 0.08, d: 0.1, lvl: 0.3, lp: 900 }] },
};
// Ambient beds and loops (16 kHz is plenty under 2 kHz). loop = crossfade seconds.
const AMB = {
  amb_base: { sr: 16000, len: 9, loop: 1, db: -30, gen: () => [
    { src: 'pink', a: 0.5, hold: 9, lvl: 1, lp: 380, am: [0.111, 0.5] },
    { src: 'sin', f: 55, a: 0.5, hold: 9, lvl: 0.06 }, { src: 'sin', f: 110.4, a: 0.5, hold: 9, lvl: 0.035, am: [0.222, 0.5] }] },   // no throb in it either (it had a low pulse, 100 a minute)
  amb_raid: { sr: 16000, len: 9, loop: 1, db: -28, gen: () => [
    { src: 'pink', a: 0.5, hold: 9, lvl: 1, lp: 600, am: [0.222, 0.5] },
    { src: 'noise', a: 0.5, hold: 9, lvl: 0.6, lp: 90 },
    ...[1.3, 4.1, 6.6].map(at => ({ src: 'sin', at, f: 52, f1: 34, sw: 0.4, a: 0.01, d: 0.25, lvl: 0.25, len: 1.2 }))] },
  amb_space: { sr: 16000, len: 9, loop: 1, db: -31, gen: () => [
    { src: 'sin', f: 41.2, a: 0.5, hold: 9, lvl: 0.4, am: [0.111, 0.4] }, { src: 'sin', f: 61.7, a: 0.5, hold: 9, lvl: 0.2, am: [0.222, 0.5] },
    { src: 'noise', a: 0.5, hold: 9, lvl: 0.5, bp: 900, bp1: 1500, fsw: 9, q: 6, am: [0.333, 0.6] },
    { src: 'noise', a: 0.5, hold: 9, lvl: 0.15, bp: 2600, q: 10, am: [0.444, 0.7] }] },
  din: { sr: 16000, len: 4.5, loop: 0.5, db: -24, gen: r => {
    const L = [];
    for (let k = 0; k < 70; k++) L.push({ src: 'noise', at: r() * 4.4, a: 0.001, d: 0.02 + r() * 0.03, lvl: 0.2 + r() * 0.5, bp: 900 + r() * 900, q: 1, len: 0.15 });
    for (let k = 0; k < 6; k++) L.push({ src: 'sin', at: r() * 4.2, f: 70, f1: 40, sw: 0.15, a: 0.002, d: 0.1, lvl: 0.3, len: 0.3 });
    return L; } },
  drone: { sr: 16000, len: 4.5, loop: 0.5, pk: 0.8, gen: () => [
    { src: 'saw', f: 82.4, a: 0.5, hold: 5, lvl: 0.4, lp: 700, am: [0.444, 0.3] }, { src: 'saw', f: 82.9, a: 0.5, hold: 5, lvl: 0.4, lp: 700 },
    { src: 'sin', f: 164.8, a: 0.5, hold: 5, lvl: 0.3, am: [0.889, 0.4] }] },
  // Ruling 249: rising harmonic uplink tension shimmer (80% -> 100%)
  uplink_tension: { sr: 16000, len: 4.5, loop: 0.5, pk: 0.72, gen: () => [
    { src: 'sin', f: 329.6, a: 0.4, hold: 5, lvl: 0.36, am: [1.333, 0.28] },
    { src: 'tri', f: 493.9, a: 0.4, hold: 5, lvl: 0.26, lp: 2200, am: [2.667, 0.34] },
    { src: 'sin', f: 659.3, a: 0.4, hold: 5, lvl: 0.18, vib: [5.5, 0.008] },
    { src: 'sin', f: 987.8, a: 0.4, hold: 5, lvl: 0.11, am: [4, 0.4] }] },
};
// Music instruments, rendered at reference notes (refs, MIDI) and pitched by playback rate.
// sus = held instruments (cut with a release), pk = peak level of the render.
const INS = {
  pad:   { refs: [45, 57], sr: 16000, len: 7, pk: 0.8, sus: 1, rel: 1.5, gen: f => [
    ...[0.996, 1, 1.004].map(d => ({ src: 'saw', f: f * d, a: 0.9, hold: 2.5, d: 2.5, lvl: 0.33, lp: Math.min(3000, f * 7), lp1: Math.min(4200, f * 11), fsw: 3 })),
    { src: 'sqr', f: f / 2, a: 0.9, hold: 2.5, d: 2.5, lvl: 0.12, lp: 600 },
    { src: 'sin', f: f * 2, a: 1.2, d: 3, lvl: 0.08 }] },
  bass:  { refs: [33, 45], sr: 16000, len: 1.2, pk: 0.85, sus: 1, rel: 0.07, gen: f => [
    { src: 'saw', f, a: 0.004, hold: 0.08, d: 0.35, lvl: 0.55, lp: f * 14, lp1: f * 4, fsw: 0.3, q: 1.4 },
    { src: 'sin', f, a: 0.004, hold: 0.2, d: 0.5, lvl: 0.6, drive: 2.2 },
    { src: 'tri', f: f * 4, a: 0.004, hold: 0.05, d: 0.18, lvl: 0.13, lp: 1400 }] },
  sub:   { refs: [33], sr: 16000, len: 2.4, pk: 0.85, sus: 1, rel: 0.3, gen: f => [{ src: 'sin', f, a: 0.02, hold: 0.6, d: 0.8, lvl: 1 }] },
  pluck: { refs: [57, 69], len: 1.4, pk: 0.8, gen: f => [
    { src: 'sin', f, fm: 3.99, fmI: 1.4, fmD: 0.05, a: 0.002, d: 0.35, lvl: 0.8 },
    { src: 'tri', f: f * 2, a: 0.001, d: 0.06, lvl: 0.15 }] },
  bell:  { refs: [69, 81], len: 3.2, pk: 0.8, gen: f => [
    { src: 'sin', f, fm: 3.5, fmI: 1.8, fmD: 0.6, a: 0.002, d: 0.9, lvl: 0.7 },
    { src: 'sin', f: f * 2, a: 0.002, d: 0.3, lvl: 0.12 }] },
  lead:  { refs: [69], len: 2.2, pk: 0.8, sus: 1, rel: 0.2, gen: f => [
    { src: 'sqr', f, vib: [5.2, 0.006, 0.25], a: 0.012, hold: 0.8, d: 0.9, lvl: 0.32, lp: 2600 },
    { src: 'saw', f: f * 1.003, vib: [5.2, 0.006, 0.25], a: 0.012, hold: 0.8, d: 0.9, lvl: 0.25, lp: 2200 }] },
  brass: { refs: [57], sr: 16000, len: 2.4, pk: 0.8, sus: 1, rel: 0.45, gen: f => [
    ...[0.995, 1, 1.005].map(d => ({ src: 'saw', f: f * d, a: 0.03, hold: 0.5, d: 0.8, lvl: 0.3, lp: f * 2, lp1: f * 9, fsw: 0.08, q: 0.9 }))] },
  kick:  { refs: [60], len: 0.5, pk: 0.9, gen: () => [
    { src: 'sin', f: 135, f1: 46, sw: 0.09, a: 0.0015, d: 0.17, lvl: 1, drive: 2 }, { src: 'noise', a: 0.0005, d: 0.004, lvl: 0.55, lp: 3000 },
    { src: 'sin', f: 330, f1: 130, sw: 0.035, a: 0.001, d: 0.035, lvl: 0.55, drive: 3, lp: 2200 }] },
  snare: { refs: [60], len: 0.35, pk: 0.9, gen: () => [
    { src: 'noise', a: 0.001, d: 0.09, lvl: 0.7, bp: 1900, q: 0.8 }, { src: 'tri', f: 190, f1: 160, sw: 0.05, a: 0.001, d: 0.05, lvl: 0.5 },
    { src: 'noise', a: 0.001, d: 0.03, lvl: 0.25, hp: 3500, lp: 7000 }] },
  hat:   { refs: [60], len: 0.09, pk: 0.9, gen: () => [{ src: 'noise', a: 0.0008, d: 0.02, lvl: 0.8, bp: 6000, q: 0.8 }] },
  shaker: { refs: [60], len: 0.12, pk: 0.9, gen: () => [{ src: 'noise', a: 0.012, d: 0.035, lvl: 0.8, bp: 4200, q: 0.7 }] },
  tom:   { refs: [60], len: 0.5, pk: 0.9, gen: () => [
    { src: 'sin', f: 150, f1: 95, sw: 0.12, a: 0.002, d: 0.2, lvl: 1 }, { src: 'noise', a: 0.001, d: 0.04, lvl: 0.3, lp: 900 }] },
  swell: { refs: [60], len: 2.2, pk: 0.8, gen: () => [
    { src: 'noise', a: 1.9, d: 0.08, lvl: 0.7, bp: 250, bp1: 3200, fsw: 2.0, q: 0.9 },
    { src: 'saw', f: 110, f1: 220, sw: 2, a: 1.9, d: 0.1, lvl: 0.12, lp: 1200 }] },
  crash: { refs: [60], len: 2.2, pk: 0.8, gen: () => [
    { src: 'noise', a: 0.002, d: 0.7, lvl: 0.6, hp: 2500, lp: 7500 }, { src: 'noise', a: 0.002, d: 0.3, lvl: 0.3, bp: 900, q: 0.6 }] },
};
const DEFS = Object.assign(Object.create(null), SND, AMB);
for (const k in INS) for (const ref of INS[k].refs) {
  const I = INS[k], f = mtof(ref);
  DEFS[k + '@' + ref] = { n: 1, len: I.len, pk: I.pk, sr: I.sr, gen: () => I.gen(f) };
}
return { RS, TAU, clamp, mtof, lcg, hashStr, Flt, Layer, loud, finish, Job, SND, AMB, INS, DEFS };
}
// ================================================================ end of KIT
const { TAU, clamp, mtof, lcg, hashStr, Flt, Layer, loud, finish, Job, SND, AMB, INS, DEFS } = KIT();

// ---------------------------------------------------------------- the bank: renders in a worker (or idle-time slices)
const bufs = new Map();        // name -> [AudioBuffer per variant]
let mkBufCtx = null;           // fallback factory where the AudioBuffer constructor is missing
function toBuf(data, sr) {
  let b = null;
  try { b = new AudioBuffer({ length: data.length, sampleRate: sr, numberOfChannels: 1 }); }
  catch (e) { try { if (mkBufCtx) b = mkBufCtx.createBuffer(1, data.length, sr); } catch (e2) { b = null; } }
  if (b) b.copyToChannel(data, 0);
  return b;
}
// ---- the recordings (sfx_rec.js, sfx_index.js). REC: effects, beds and voices; MUS: the instruments. null: only the kit below.
// On a phone the effects are decoded at 24 kHz, the rate the kit renders at, and the raid's when a raid or a defense begins.
const LEAN = (() => { try { return HAS_WIN && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
const RECORD = HAS_WIN && window.SNSRec && window.SNS_SOUND_INDEX && window.SNSRec.canDecode() ? window.SNSRec : null;
const packs = RECORD ? RECORD.makePacks(window.SNS_SOUND_INDEX) : null;
const voiceBufs = new Map();   // 'voice_wren#0' -> AudioBuffer: the syllables of the channel (comms.js)
const madeHere = new Set();    // 'name#variant' the kit rendered although a recording may still come; the recording takes its place
let recordedN = 0;
const REC = RECORD ? RECORD.makeSampleBank(window.SNS_SOUND_INDEX, packs, {
  rate: LEAN ? 24000 : 32000,
  onReady(name, vi, b) {
    recordedN++;
    if (/^voice_/.test(name)) { voiceBufs.set(name + '#' + vi, b); return; }
    pend.delete(name + '#' + vi); madeHere.delete(name + '#' + vi);
    const arr = slot(name);
    if (arr) arr[vi] = b;
  },
  onFail(name, vi) { if (!/^voice_/.test(name)) { pend.delete(name + '#' + vi); warm([name]); } },
}) : null;
const MUS = RECORD ? RECORD.makeMusicSampler(window.SNS_SOUND_INDEX, packs) : null;
const lenOf = name => { const a = bufs.get(name), b = a && a.find(Boolean); return b ? b.duration : DEFS[name] ? DEFS[name].len : 0.3; };
// After the first picture of the game: fetch the packs one behind the other, the base first, and decode what the first taps need. The rest
// is decoded once the sound is on; a phone decodes the raid's when a raid begins. A pack that does not come holds up none of the others.
let fetched = false;
// Victory and defeat: their instruments, from the recordings or, where those cannot be had, from the kit
const loadSting = () => MUS.load(STING, 'sting').then(() => { if (!MUS.ready('brass', 'sting')) warm(STING.flatMap(insNames)); });
// The raid's own sounds are decoded when a raid begins (M.setMood) and let go again at home (ruling 488)
function decodePack(id) { if (live && id === 'home') warm(REC.names().filter(n => REC.pack(n) === id)); else if (live && id === 'score' && live.music) loadSting(); }
function fetchSounds() {
  if (!REC || fetched || !enabled) return;
  fetched = true;
  const next = id => packs.fetch(id).catch(() => { /* the kit plays */ }).then(() => { if (id === 'home') warm(WARM_FIRST); decodePack(id); });
  ['home', 'music', 'voice', 'raid', 'score'].reduce((p, id) => p.then(() => next(id)), Promise.resolve());
}
// a recording is used where there is one, except where the kit's own recipe is marked made
const taped = (name, vi) => !!REC && !(DEFS[name] && DEFS[name].made) && REC.has(name, vi);
function slot(name) {
  let arr = bufs.get(name);
  if (!arr) { const n = DEFS[name] ? DEFS[name].n || 1 : REC ? REC.variants(name) : 0; if (!n) return null; arr = new Array(n).fill(null); bufs.set(name, arr); }
  return arr;
}
let renderMs = 0, renderedN = 0;
// A buffer, or null while it is on its way. sync: render it here and now if it is not here (QA, and tiny interface sounds on first use).
function bufFor(name, vi, sync) {
  const arr = slot(name);
  if (!arr) return null;
  const n = arr.length;
  vi = ((vi | 0) % n + n) % n;
  if (arr[vi]) return arr[vi];
  if (!sync || !DEFS[name]) { warm([name]); return null; }
  if (taped(name, vi)) { madeHere.add(name + '#' + vi); REC.load(name, vi); }   // for this once; the recording takes its place
  if (name === 'begin' && begun) { arr[vi] = begun; begun = null; return arr[vi]; }   // made while the game was loading
  const t0 = wall(), job = new Job(DEFS[name], name, vi);
  job.step(Infinity);
  arr[vi] = toBuf(job.out, job.sr);
  renderMs += wall() - t0; renderedN++;
  return arr[vi];
}
const isReady = name => { const a = bufs.get(name); return !!(a && a.every(Boolean)); };
const pend = new Set();        // 'name#variant' asked for and not back yet
const warmQ = [];
let worker = null;             // null: not tried yet, false: unavailable (idle-time slices instead)
let warmJob = null, warmPending = false;
function landed(name, vi, data, sr) {
  if (!(REC && REC.coming(name, vi))) pend.delete(name + '#' + vi);
  const arr = slot(name);
  if (arr && !arr[vi]) { arr[vi] = toBuf(data, sr); renderedN++; }
}
// Render in a worker built from KIT's own source, so the game's frames never pay for it. Works from file:// too
// (a blob worker); where a browser refuses, the same jobs run in idle-time slices instead.
function startWorker() {
  worker = false;
  if (!HAS_WIN || typeof Worker === 'undefined' || typeof Blob === 'undefined' || !window.URL || !URL.createObjectURL) return;
  try {
    const src = "'use strict';const K=(" + KIT.toString() + ")();const Q=[];let on=false;" +
      "function step(){on=false;const it=Q.shift();if(it){const d=K.DEFS[it[0]];if(d){const t0=Date.now(),j=new K.Job(d,it[0],it[1]);j.step(Infinity);" +
      "self.postMessage({n:it[0],v:it[1],sr:j.sr,d:j.out,ms:Date.now()-t0},[j.out.buffer]);}}if(Q.length){on=true;setTimeout(step,0);}}" +
      "self.onmessage=function(e){for(const it of e.data.q)Q.push(it);if(!on){on=true;setTimeout(step,0);}};";
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = e => { const m = e.data; renderMs += m.ms || 0; landed(m.n, m.v, m.d, m.sr); };
    w.onerror = ev => { if (ev && ev.preventDefault) ev.preventDefault(); dropWorker(w); };
    worker = w;
  } catch (e) { worker = false; }
}
function dropWorker(w) {
  if (worker !== w) return;
  worker = false;
  try { w.terminate(); } catch (e) { /* gone */ }
  for (const key of pend) { const i = key.lastIndexOf('#'), nm = key.slice(0, i), v = +key.slice(i + 1); if (DEFS[nm] && (madeHere.has(key) || !(REC && REC.coming(nm, v)))) warmQ.push([nm, v]); }
  kickWarm();
}
function warm(names) {
  const add = [];
  for (const nm of names) {
    const arr = slot(nm);
    if (!arr) continue;
    for (let v = 0; v < arr.length; v++) {
      const key = nm + '#' + v;
      if (arr[v] || pend.has(key)) continue;
      if (taped(nm, v)) { pend.add(key); REC.load(nm, v); }                 // onReady or onFail takes it from here
      else if (DEFS[nm]) { pend.add(key); add.push([nm, v]); }
    }
  }
  render(add);
}
// A slow line: what has been asked for and lies in a pack that is still on its way, the kit makes for the time being
let meanAt = 0;
function meanwhile() {
  if (!REC || wall() - unlockAt < 5000 || wall() - meanAt < 3000) return;
  meanAt = wall();
  const add = [];
  for (const key of pend) {
    const i = key.lastIndexOf('#'), nm = key.slice(0, i), v = +key.slice(i + 1);
    if (DEFS[nm] && REC.coming(nm, v) && !madeHere.has(key) && packs.state(REC.pack(nm)) !== 'here') { madeHere.add(key); add.push([nm, v]); }
  }
  render(add);
}
function render(add) {
  if (!add.length) return;
  if (worker === null) startWorker();
  if (worker) { try { worker.postMessage({ q: add }); return; } catch (e) { dropWorker(worker); return; } }
  for (const it of add) warmQ.push(it);
  kickWarm();
}
function kickWarm() {
  if (warmPending || (!warmQ.length && !warmJob) || !HAS_WIN) return;
  warmPending = true;
  if (window.requestIdleCallback) window.requestIdleCallback(warmStep, { timeout: 200 }); else setTimeout(warmStep, 16);
}
// the fallback: one slice per idle period, sized to the time the browser says is free (1-8 ms)
function warmStep(dl) {
  warmPending = false;
  const t0 = wall(), budget = dl && dl.timeRemaining ? clamp(dl.timeRemaining() - 1, 1, 8) : 3;
  while (wall() - t0 < budget) {
    if (!warmJob) {
      const nx = warmQ.shift();
      if (!nx) break;
      const arr = slot(nx[0]);
      if (arr[nx[1]]) { pend.delete(nx[0] + '#' + nx[1]); continue; }
      warmJob = new Job(DEFS[nx[0]], nx[0], nx[1]);
    }
    if (warmJob.step(2000)) { landed(warmJob.name, warmJob.vi, warmJob.out, warmJob.sr); warmJob = null; }
  }
  renderMs += wall() - t0;
  kickWarm();
}

// ---------------------------------------------------------------- engine: the bus graph for one AudioContext
// Soft clipper: linear to 0.8, then eases into 0.944 (the curve's end), so a pile-up can bend but never clip.
const CLIP = (() => {
  const n = 2049, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, ax = Math.abs(x); c[i] = Math.sign(x) * (ax < 0.8 ? ax : 0.8 + 0.18 * Math.tanh((ax - 0.8) / 0.18)); }
  return c;
})();
// The room's echo is 1.7 s of stereo noise, dying away. It is summed while the game loads (prepare, world3d.js), so the
// first click only copies it in. A device that plays at another rate sums its own after the click, a slice at a time.
const IR = new Map();   // rate -> [left, right]
function* irSteps(sr) {
  const len = Math.floor(sr * 1.7), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(len), r = lcg(77 + ch * 13);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const k = 0.35 + 0.6 * Math.min(1, t / 1.1);     // the tail darkens as it decays
      lp += (1 - k) * ((r() * 2 - 1) - lp);
      d[i] = t < 0.012 ? 0 : lp * Math.exp(-t / 0.26);
      if (i % 12000 === 11999) yield;
    }
    out.push(d);
  }
  IR.set(sr, out);
}
function prepare(sr = 48000) { if (!IR.has(sr)) { const it = irSteps(sr); while (!it.next().done) { /* behind the loading screen */ } } }
// The sound of Begin Transmission is asked for in the first tap itself: made there, it held that picture back by 20 ms (1.1.1)
let begun = null;
function prepareBegin() { try { const job = new Job(DEFS.begin, 'begin', 0); job.step(Infinity); begun = toBuf(job.out, job.sr); } catch (e) { /* made in the tap, as before */ } }
function irBuffer(ac) {
  const d = IR.get(ac.sampleRate), b = ac.createBuffer(2, d[0].length, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) b.copyToChannel(d[ch], ch);
  return b;
}
function makeIR(ac, rev) {
  // an offline render (tests) wants it at once
  if (IR.has(ac.sampleRate) || !ac.resume || ac.startRendering) { prepare(ac.sampleRate); rev.buffer = irBuffer(ac); return; }
  const it = irSteps(ac.sampleRate), go = () => { if (it.next().done) rev.buffer = irBuffer(ac); else setTimeout(go, 0); };
  setTimeout(go, 0);
}
function Engine(ac) {
  const E = { ac, n: 0 };
  const G = v => { const g = ac.createGain(); g.gain.value = v; return g; };
  E.G = G;
  const shelf = ac.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5200; shelf.gain.value = -2.5;
  const low = ac.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 32; low.Q.value = 0.7;   // nothing plays it; it only eats headroom
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.25;
  const clip = ac.createWaveShaper(); clip.curve = CLIP; clip.oversample = 'none';
  E.comp = comp;
  E.mix = G(1); E.master = G(0);
  E.mix.connect(low); low.connect(shelf); shelf.connect(comp); comp.connect(E.master); E.master.connect(clip); clip.connect(ac.destination);
  E.tap = clip;
  E.sfx = G(1); E.sfxV = G(0); E.sfx.connect(E.sfxV); E.sfxV.connect(E.mix);
  E.ui = G(1); E.ui.connect(E.sfxV);
  E.amb = G(1); E.ambV = G(0); E.amb.connect(E.ambV); E.ambV.connect(E.mix);
  E.mus = G(1); E.duck = G(1); E.musV = G(0); E.mus.connect(E.duck); E.duck.connect(E.musV); E.musV.connect(E.mix);
  E.rev = ac.createConvolver(); makeIR(ac, E.rev);
  E.revRet = G(REV_RET); E.rev.connect(E.revRet); E.revRet.connect(E.mix);
  E.musSend = G(0.32); E.musV.connect(E.musSend); E.musSend.connect(E.rev);
  // a ping-pong echo in time with the music, for the plucked, rung and sung lines: left, right, left, each duller
  E.echo = G(1);
  const dl = ac.createDelay(1.5), dr = ac.createDelay(1.5), fl = ac.createBiquadFilter(), fr = ac.createBiquadFilter();
  const pl = ac.createStereoPanner(), pr = ac.createStereoPanner(), fbl = G(0.42), fbr = G(0.42);
  fl.type = fr.type = 'lowpass'; fl.frequency.value = fr.frequency.value = 2600; pl.pan.value = -0.7; pr.pan.value = 0.7;
  E.echo.connect(dl); dl.connect(fl); fl.connect(pl); pl.connect(E.duck); fl.connect(fbl); fbl.connect(dr);
  dr.connect(fr); fr.connect(pr); pr.connect(E.duck); fr.connect(fbr); fbr.connect(dl);
  E.echoTime = function (beat, t) { dl.delayTime.setTargetAtTime(beat * 0.75, t, 0.05); dr.delayTime.setTargetAtTime(beat * 0.5, t, 0.05); };
  E.sfxRev = G(1); E.sfxRevV = G(0); E.sfxRev.connect(E.sfxRevV); E.sfxRevV.connect(E.rev);
  E.vols = function (on, master, music, fx, t) {
    const s = (p, v) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.04); };
    s(E.master.gain, on ? master : 0);
    s(E.musV.gain, music * MUS_TRIM);
    s(E.sfxV.gain, fx * FX_TRIM); s(E.sfxRevV.gain, fx * FX_TRIM);
    s(E.ambV.gain, fx * AMB_TRIM);
  };
  E.hushAmb = function (t) { E.ambV.gain.cancelScheduledValues(t); E.ambV.gain.setTargetAtTime(0, t, 0.02); };
  // One voice: buffer source -> gain (-> panner) -> bus, plus an optional reverb send.
  // o: { b, vi, t, g, pan, rate, to, send, dur, rel, loop, off, sync }
  E.voice = function (o) {
    const buf = o.buf || bufFor(o.b, o.vi, !!o.sync);
    if (!buf) return null;
    const src = ac.createBufferSource(); src.buffer = buf;
    const rate = o.rate || 1;
    if (rate !== 1) src.playbackRate.value = rate;
    if (o.loop) src.loop = true;
    const g = G(o.g);
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; src.connect(f); f.connect(g); }
    else src.connect(g);
    let out = g, pn = null;
    if (o.pan && (o.pan > 0.02 || o.pan < -0.02)) { pn = ac.createStereoPanner(); pn.pan.value = clamp(o.pan, -1, 1); g.connect(pn); out = pn; }
    out.connect(o.to || E.sfx);
    if (o.send) { const s = G(o.send); out.connect(s); s.connect(E.sfxRev); }
    const t = Math.max(o.t || 0, ac.currentTime);
    src.start(t, o.off || 0);
    let end = o.loop ? Infinity : t + (buf.duration - (o.off || 0)) / rate;
    if (o.dur != null && !o.loop) {
      const rel = o.rel || 0.06, off = t + o.dur;
      if (off < end) { g.gain.setValueAtTime(o.g, off); g.gain.setTargetAtTime(0, off, rel / 3); end = Math.min(end, off + rel * 1.8); src.stop(end); }
    }
    E.n++;
    return { src, g, pn, t, end };
  };
  E.kill = function (v, t, fade) {
    if (!v) return;
    try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, (fade || 0.03) / 3); v.src.stop(t + (fade || 0.03) * 2.5); } catch (e) { /* already stopped */ }
  };
  return E;
}

// ---------------------------------------------------------------- cues: what each named sound does in the mix
// b = buffer (default: the cue's name), g = gain, r = rate, rj = random rate spread, cd = seconds between plays,
// max = at most this many at once, p = priority (higher steals lower when the pool is full), rv = reverb send,
// sp = placed in the world (panned and distance-attenuated), ui = interface pool, duck = dip the music to this gain
const CUES = {
  gun_b: { cd: 0.055, max: 5, p: 1, rj: 0.05, sp: 1 },
  gun_e: { cd: 0.07, max: 4, p: 1, rj: 0.05, sp: 1 },
  gun_r: { cd: 0.06, max: 5, p: 1, rj: 0.05, sp: 1 },
  snipe_b: { cd: 0.12, max: 3, p: 2, rv: 0.12, sp: 1 },
  snipe_r: { b: 'snipe_b', r: 0.8, cd: 0.14, max: 3, p: 2, rv: 0.12, sp: 1 },
  turret: { cd: 0.08, max: 4, p: 2, rj: 0.04, sp: 1 },
  turret_h: { b: 'turret', r: 1.12, g: 0.9, cd: 0.1, max: 2, p: 2, sp: 1 },
  turret_s: { b: 'turret', r: 1.25, g: 0.75, cd: 0.1, max: 3, p: 1, sp: 1 },
  lance: { cd: 0.12, max: 3, p: 2, rv: 0.1, sp: 1 },
  coil: { cd: 0.1, max: 3, p: 2, sp: 1 },
  arc: { b: 'coil', r: 1.3, g: 0.5, cd: 0.09, max: 3, p: 1, sp: 1 },
  flak: { cd: 0.1, max: 3, p: 2, sp: 1 },
  flame: { cd: 0.16, max: 3, p: 2, sp: 1 },
  mortar: { cd: 0.15, max: 3, p: 2, rv: 0.1, sp: 1 },
  mortar_h: { b: 'mortar', r: 1.1, cd: 0.15, max: 2, p: 2, sp: 1 },
  rocket: { cd: 0.07, max: 4, p: 2, rj: 0.05, sp: 1 },
  boom_s: { cd: 0.07, max: 4, p: 2, rj: 0.06, rv: 0.12, sp: 1 },
  boom_r: { cd: 0.09, max: 4, p: 2, rj: 0.05, rv: 0.15, sp: 1 },
  breach: { b: 'boom_r', r: 0.8, g: 1.4, cd: 0.2, max: 2, p: 3, rv: 0.2, sp: 1 },
  melee_b: { cd: 0.06, max: 4, p: 2, rj: 0.05, sp: 1 },
  melee_r: { cd: 0.08, max: 3, p: 1, rj: 0.06, sp: 1 },
  ping: { cd: 0.1, max: 2, p: 1, rj: 0.08, sp: 1 },
  alien_brood: { cd: 0.09, max: 3, p: 2, rj: 0.07, sp: 1 },
  alien_synod: { cd: 0.09, max: 3, p: 2, rj: 0.05, sp: 1, rv: 0.12 },
  alien_null: { cd: 0.09, max: 3, p: 2, rj: 0.06, sp: 1 },
  alien_vex: { cd: 0.085, max: 3, p: 2, rj: 0.08, sp: 1 },
  alien_abyssal: { cd: 0.1, max: 3, p: 2, rj: 0.05, sp: 1, rv: 0.22 },
  coalition_strike: { cd: 0.5, max: 1, p: 3, rv: 0.35, duck: 0.55 },
  die_b: { cd: 0.12, max: 3, p: 2, rj: 0.05, sp: 1 },
  die_r: { cd: 0.08, max: 3, p: 2, rj: 0.07, sp: 1 },
  crack: { cd: 0.25, max: 2, p: 2, rv: 0.1, sp: 1 },
  crack_big: { cd: 0.4, max: 2, p: 3, rv: 0.15, sp: 1 },
  collapse_s: { cd: 0.12, max: 3, p: 3, rv: 0.2, sp: 1 },
  collapse_m: { cd: 0.15, max: 3, p: 3, rv: 0.25, sp: 1, duck: 0.75 },
  collapse_b: { cd: 0.2, max: 2, p: 3, rv: 0.3, sp: 1, duck: 0.6 },
  mast_down: { cd: 0.3, max: 2, p: 3, rv: 0.25, sp: 1, duck: 0.65 },
  convert: { cd: 0.12, max: 3, p: 2, sp: 1 },
  shatter: { cd: 0.25, max: 2, p: 3, rv: 0.15, sp: 1 },
  shieldbreak: { b: 'shatter', r: 1.15, g: 0.6, cd: 0.25, max: 2, p: 2, sp: 1 },
  shield_fade: { cd: 0.3, max: 2, p: 1, sp: 1 },
  firewall: { cd: 1, max: 1, p: 3, rv: 0.3, duck: 0.45 },
  reboot: { cd: 1, max: 1, p: 3, sp: 1 },
  uplink: { cd: 0.3, max: 2, p: 3, rv: 0.2 },
  stage: { cd: 1, max: 1, p: 3, rv: 0.25, duck: 0.6 },
  overwrite: { cd: 2, max: 1, p: 3, rv: 0.35, duck: 0.5 },
  pulse_chg: { cd: 1, max: 1, p: 3, sp: 1 },
  pulse_hit: { cd: 1, max: 1, p: 3, rv: 0.25, sp: 1, duck: 0.7 },
  sealed: { cd: 1.4, max: 1, p: 1, sp: 1 },
  lockdown: { b: 'klaxon', g: 0.85, cd: 2, max: 1, p: 3 },
  pulse_jam: { b: 'shield_fade', r: 0.75, g: 1.4, cd: 0.6, max: 1, p: 3, sp: 1 },
  bloom: { cd: 1.5, max: 1, p: 3, rv: 0.25, duck: 0.6 },
  reflash: { cd: 1.5, max: 1, p: 3, rv: 0.3, duck: 0.6 },
  bleed: { cd: 1.5, max: 1, p: 3, rv: 0.25, duck: 0.6 },
  print: { cd: 0.3, max: 2, p: 2, sp: 1 },
  resp_print: { cd: 0.5, max: 2, p: 3, rv: 0.2, sp: 1, duck: 0.6 },
  alarm: { cd: 0.3, max: 2, p: 3, sp: 1 },
  reinforce: { cd: 1, max: 1, p: 3, rv: 0.2, sp: 1 },
  klaxon: { cd: 1.5, max: 1, p: 3 },
  drop_go: { cd: 0.12, max: 3, p: 3, sp: 1 },
  drop_land: { cd: 0.1, max: 3, p: 3, rv: 0.12, sp: 1 },
  steps: { cd: 0.15, max: 3, p: 1, sp: 1 },
  bc_spike: { cd: 0.1, max: 2, p: 3, rv: 0.2, sp: 1 },
  spike_hit: { cd: 0.1, max: 2, p: 3, rv: 0.3, sp: 1, duck: 0.65 },
  bc_beacon: { cd: 0.2, max: 2, p: 3, rv: 0.2, sp: 1 },
  bc_surge: { cd: 0.2, max: 2, p: 3, rv: 0.2, sp: 1 },
  bc_medkit: { cd: 0.2, max: 2, p: 3, rv: 0.15, sp: 1 },
  bc_mend: { cd: 0.3, max: 2, p: 3, rv: 0.3, sp: 1 },
  bc_hijack: { cd: 0.2, max: 2, p: 3, rv: 0.15, sp: 1 },
  bc_blackout: { cd: 0.2, max: 2, p: 3, rv: 0.3, sp: 1, duck: 0.6 },
  bc_wave: { cd: 0.3, max: 1, p: 3, rv: 0.2, sp: 1, duck: 0.7 },
  bar_whistle: { g: 0.85, cd: 0.14, max: 3, p: 1, rv: 0.12, sp: 1 },
  bar_pop: { g: 0.8, cd: 0.07, max: 3, p: 3, rj: 0.05, rv: 0.18, sp: 1, duck: 0.65 },   // three at a time: the oldest boom gives way
  feedback: { b: 'coil', r: 0.75, g: 0.9, cd: 0.3, max: 2, p: 3, sp: 1 },
  stun: { b: 'coil', r: 0.65, g: 0.8, cd: 0.3, max: 2, p: 2, sp: 1 },
  charge: { cd: 0.2, max: 2, p: 3, sp: 1 },
  suppress: { cd: 0.2, max: 2, p: 3, sp: 1 },
  triage: { cd: 0.3, max: 2, p: 3, rv: 0.2, sp: 1 },
  mark: { cd: 0.2, max: 2, p: 3, sp: 1 },
  brace: { cd: 0.2, max: 2, p: 3, sp: 1 },
  heal: { cd: 0.35, max: 2, p: 1, sp: 1 },
  beacon_lost: { cd: 0.4, max: 1, p: 3, sp: 1 },
  jam: { cd: 0.25, max: 1, p: 3, ui: 1 },
  injunct: { cd: 0.3, max: 2, p: 2, sp: 1 },
  tick: { cd: 0.25, max: 1, p: 3, ui: 1 },
  hq_laser: { cd: 0.2, max: 2, p: 3, rv: 0.15, sp: 1 },
  click: { cd: 0.03, max: 2, ui: 1, rj: 0.03 },
  tab: { cd: 0.04, max: 2, ui: 1, rj: 0.02 },
  buy: { cd: 0.06, max: 3, ui: 1 },
  buy2: { b: 'buy', cd: 0.06, max: 2, ui: 1 },
  // 1.2.0 (ruling 521): a level, a refit or a ship paid for (playCommit): a weight drops into its seat, a latch closes, the coin under it
  commit: { b: 'build_place', r: 0.82, g: 1.1, cd: 0.1, max: 2, ui: 1, rj: 0.02 },
  commit_latch: { b: 'clank', r: 1.4, g: 0.32, cd: 0.1, max: 2, ui: 1, rj: 0.03 },
  toast: { cd: 1.2, max: 1, ui: 1 },
  talk: { cd: 0.09, max: 2, ui: 1, rj: 0.03, sync: 1, duck: 0.72 },   // the music steps back while Caret speaks
    // Caret's voice, a phrase at a time (ui.js limits it too)
  // sync: rendered on the spot if the worker hasn't got to it (these can come with the very first tap)
  begin: { cd: 2, max: 1, ui: 1, rv: 0.25, sync: 1 },
  unlock: { cd: 1, max: 1, ui: 1, rv: 0.25, sync: 1 },
  result_win: { cd: 1, max: 1, ui: 1, rv: 0.2, sync: 1 },
  result_lose: { cd: 1, max: 1, ui: 1, rv: 0.2, sync: 1 },
  squad_order: { cd: 0.06, max: 2, ui: 1 },
  radio_order: { cd: 0.05, max: 2, ui: 1, rj: 0.03, duck: 0.7 },
  launch: { cd: 0.15, max: 2, p: 3 },
  land: { b: 'drop_land', g: 0.8, cd: 0.15, max: 2, p: 3 },
  build_place: { cd: 0.1, max: 2, ui: 1 },
  build_done: { cd: 0.25, max: 1, ui: 1 },
  research_done: { cd: 0.25, max: 1, ui: 1 },
  milestone: { cd: 0.4, max: 1, ui: 1, rv: 0.15 },
  jackpot: { cd: 0.4, max: 1, ui: 1, rv: 0.15 },
  pod_pop: { cd: 0.03, max: 3, ui: 1, sync: 1 },
  pod_beryl: { cd: 0.1, max: 2, ui: 1, rv: 0.2, sync: 1 },
  sweep_warn: { b: 'klaxon', r: 1.1, g: 0.8, cd: 0.5, max: 1, ui: 1 },
  sweep_win: { cd: 0.4, max: 1, ui: 1 },
  loss: { cd: 0.5, max: 1, ui: 1 },
  strike: { b: 'hq_laser', cd: 0.2, max: 2, p: 3, rv: 0.2 },   // Fortify's laser asked for this and nothing answered
  deny: { cd: 0.25, max: 1, ui: 1, sync: 1 },
  ready: { cd: 2, max: 1, ui: 1 },
  level_up: { cd: 0.4, max: 1, ui: 1, rv: 0.12, sync: 1 },
  loot_in: { b: 'buy', g: 0.85, cd: 0.06, max: 3, ui: 1 },   // one chip of loot landing; play() sets the tone
  count: { cd: 0.2, max: 2, ui: 1, sync: 1 },
  press: { cd: 0.03, max: 2, ui: 1, rj: 0.03, sync: 1 },
  trained: { cd: 4, max: 1, ui: 1, rj: 0.04 },
  stamp: { cd: 1, max: 1, ui: 1, rv: 0.2 },
  rollback: { cd: 2, max: 1, ui: 1, rv: 0.35, duck: 0.35 },
  away_open: { cd: 2, max: 1, ui: 1, rv: 0.2 },
  squad_hit: { cd: 1.2, max: 1, p: 1, rj: 0.06, sp: 1 },
  squad_down: { cd: 0.8, max: 1, p: 3, rv: 0.15, duck: 0.6 },
  def_alarm: { cd: 2, max: 1, p: 3, rv: 0.15, duck: 0.5 },
  def_win: { cd: 2, max: 1, ui: 1, rv: 0.3, duck: 0.25, sync: 1 },
  def_lost: { cd: 2, max: 1, ui: 1, rv: 0.3, duck: 0.25, sync: 1 },
  // no sound for drilling: with Haulers at the lodes all the time it purred without end (24 Dec 2026, Founder)
  deposit: { g: 0.8, cd: 0.7, max: 2, p: 0.5, rj: 0.1, sp: 1 },
  cell_take: { g: 0.7, cd: 1.3, max: 1, p: 0.5, rj: 0.1, sp: 1 },
  // every 2.6 to 3.8 s at most while a worker walks, the one nearest the middle of the view: never louder for a crowd (one), fading as the camera pulls back past `far`
  crawler_skitter: { cd: 2.6, cdj: 1.2, max: 1, p: 0.2, rj: 0.08, sp: 1, one: 1, far: 36 },
  // ruling 459: at most one cut every 2.2 to 3.6 s however many Haulers work, and only with the view on the lodes (near: how
  // far from the middle of the view a cut can be heard; far: how far out the camera may stand)
  mining_cut: { cd: 2.2, cdj: 1.4, max: 1, p: 0.2, rj: 0.06, sp: 1, one: 1, far: 24, near: 7 },
  radio_far: { cd: 5, max: 1, p: 0.5, rv: 0.4, rj: 0.05 },
  gust: { cd: 6, max: 1, p: 0.5, rj: 0.1 },
  clank: { cd: 3, max: 1, p: 0.5, rv: 0.35, rj: 0.12, sp: 1 },
  fizzle: { cd: 0.2, max: 2, p: 3, rv: 0.2, sp: 1 },
  // rec: there is a recording and no recipe; without it the caller plays what it played before (cue() answers null)
  ord_move: { cd: 0.05, max: 2, ui: 1, rec: 1 }, ord_focus: { cd: 0.05, max: 2, ui: 1, rec: 1 }, ord_hold: { cd: 0.05, max: 2, ui: 1, rec: 1 }, ord_retreat: { cd: 0.05, max: 2, ui: 1, rec: 1 },
  ord_flare: { cd: 0.05, max: 2, ui: 1, rv: 0.1, rec: 1 },
  under_attack: { cd: 6, max: 1, p: 3, duck: 0.6, rec: 1 },
  saturate_vein: { cd: 2, max: 1, ui: 1, rv: 0.12, rec: 1 }, saturate_power: { cd: 2, max: 1, ui: 1, rv: 0.12, rec: 1 },
  comms_open_crew: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_open_mycelia: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_open_archon: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_open_null: { cd: 1, max: 1, ui: 1, rec: 1 },
  comms_open_vex: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_open_abyssal: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_open_static: { cd: 1, max: 1, ui: 1, rec: 1 }, comms_close: { cd: 0.5, max: 1, ui: 1, rec: 1 },
};
// Sounds heard in crowds: no two quite as loud as each other (1 dB up or down)
const VARY = new Set(['gun_b', 'gun_e', 'gun_r', 'turret', 'boom_s', 'boom_r', 'melee_b', 'melee_r', 'ping', 'crawler_skitter', 'mining_cut', 'deposit', 'click', 'press']);
// One voice at a time (item 165). An alert speaks over the squads, the squads over Caret, Caret over an order; an equal takes the
// place of the last one. Whatever is lower while a higher one speaks is dropped, never queued: a late alarm is a wrong one.
const LANE = { klaxon: 5, sweep_warn: 5, def_alarm: 5, under_attack: 4, squad_down: 4, talk: 3, radio_order: 2, squad_order: 2, ord: 2, ready: 1 };
const VOICE_WEAK = 14;   // Battery Saver: fewer voices at once, the lightest give way
let weakAt = -1e9, weakIs = false;
function weakPhone() {
  const t = wall();
  if (t - weakAt > 1000) { weakAt = t; try { weakIs = !!(HAS_WIN && window.World && window.World.getQuality && window.World.getQuality() === 'low'); } catch (e) { weakIs = false; } }
  return weakIs;
}
// Rendered first after the first tap, in this order: the interface, then the commonest raid sounds
const STING = ['brass', 'snare', 'bass', 'sub', 'bell', 'tom', 'kick', 'crash'];   // victory and defeat
const raidNames = () => REC.names().filter(n => REC.pack(n) === 'raid');
const WARM_FIRST = ['click', 'press', 'tab', 'buy', 'build_place', 'clank', 'toast', 'deny', 'squad_order', 'radio_order', 'gun_b', 'gun_r', 'turret', 'melee_b', 'die_b', 'die_r', 'boom_s', 'boom_r', 'drop_land', 'drop_go', 'steps', 'rocket', 'bc_spike', 'spike_hit'];

// ---------------------------------------------------------------- music
// Chords: b = bass note, p = pad voicing (MIDI). Keys: base D major, raid E minor (with a phrygian F), Star Chart C lydian.
const CH = {
  D: { b: 38, p: [50, 54, 57, 61, 64] }, Bm: { b: 35, p: [50, 54, 57, 59, 64] }, G: { b: 31, p: [50, 55, 59, 61, 66] },
  A: { b: 33, p: [52, 57, 59, 62, 66] }, Em: { b: 40, p: [50, 55, 59, 62, 66] }, Fsm: { b: 42, p: [52, 57, 61, 64] }, C: { b: 36, p: [52, 55, 59, 64] },
  rEm: { b: 28, p: [52, 55, 59, 62] }, rC: { b: 36, p: [48, 55, 59, 64] }, rAm: { b: 33, p: [52, 57, 60, 64] }, rB: { b: 35, p: [51, 54, 59, 63] },
  rF: { b: 29, p: [53, 57, 60, 65] }, rD: { b: 38, p: [50, 54, 57, 62] },
  gC: { b: 36, p: [48, 55, 59, 64, 66] }, gD: { b: 36, p: [50, 54, 57, 62] }, gEm: { b: 35, p: [52, 55, 59, 62] },
  gAm: { b: 33, p: [52, 55, 59, 60, 64] }, gG: { b: 31, p: [50, 55, 57, 64] },
};
// Base theme sections (one chord a bar) and where each may go next
const BASE_SEC = {
  intro: { prog: ['D', 'Bm', 'G', 'A'], bars: 4, bell: 1 },
  A:  { prog: ['D', 'Bm', 'G', 'A'], bars: 8, arp: 'up', sub: 1 },
  B:  { prog: ['Em', 'Fsm', 'G', 'D'], bars: 8, arp: 'off', sub: 1, mel: 'M1' },
  C:  { prog: ['G', 'D', 'C', 'A'], bars: 8, bass: 1, perc: 1, mel: 'M2' },
  D:  { prog: ['Bm', 'G', 'D', 'A'], bars: 4, blip: 1 },
  A2: { prog: ['D', 'Bm', 'G', 'A'], bars: 8, arp: 'updown', sub: 1, perc: 1, mel: 'M3' },
};
const BASE_NEXT = { intro: ['A'], A: ['B', 'C'], B: ['C', 'D'], C: ['D', 'A2'], D: ['A', 'A2', 'B'], A2: ['B', 'D'] };
// melodies: [eighth-note slot in the 4-bar phrase, MIDI, length in eighths]
const MEL = {
  M1: [[0, 71, 3], [3, 69, 1], [4, 67, 2], [6, 66, 2], [8, 64, 3], [11, 66, 1], [12, 69, 4], [16, 71, 2], [18, 74, 2], [20, 73, 3], [23, 71, 1], [24, 69, 6], [30, 66, 2]],
  M2: [[0, 74, 1], [1, 71, 1], [2, 74, 2], [4, 78, 2], [6, 76, 2], [8, 74, 3], [11, 69, 1], [12, 73, 2], [14, 74, 2], [16, 76, 2], [18, 72, 2], [20, 67, 3], [23, 69, 1], [24, 69, 2], [26, 73, 2], [28, 76, 4]],
  M3: [[0, 78, 4], [4, 76, 2], [6, 73, 2], [8, 74, 6], [14, 71, 2], [16, 74, 2], [18, 78, 2], [20, 79, 4], [24, 76, 6], [30, 73, 2]],
};
// Raid: four-bar progressions picked by intensity, bass ostinati (16 steps, semitones over the bass note), and lead
// lines ([sixteenth slot in the phrase, MIDI, length in sixteenths])
const RAID_PROG = { A: ['rEm', 'rEm', 'rC', 'rD'], B: ['rEm', 'rC', 'rAm', 'rB'], C: ['rC', 'rD', 'rEm', 'rEm'], D: ['rEm', 'rF', 'rEm', 'rB'] };
const OST = {
  o1: [0, null, 0, null, 12, null, 0, null, 0, null, 7, null, 0, null, 10, null],
  o2: [0, 0, null, 0, 0, null, 12, null, 0, 0, null, 0, 7, null, 10, null],
  o3: [0, null, null, 0, null, null, 0, null, 12, null, null, 0, null, 7, null, null],
};
const LEAD = {
  A: [[0, 64, 2], [2, 67, 2], [4, 71, 4], [8, 69, 2], [10, 67, 2], [12, 66, 4], [16, 67, 4], [20, 71, 4], [24, 72, 6], [30, 71, 2], [32, 74, 4], [36, 72, 2], [38, 71, 2], [40, 69, 8], [48, 66, 4], [52, 69, 4], [56, 74, 8]],
  B: [[0, 76, 3], [3, 79, 3], [6, 78, 2], [8, 76, 4], [12, 71, 4], [16, 72, 3], [19, 76, 3], [22, 79, 2], [24, 81, 4], [28, 79, 4], [32, 81, 6], [38, 79, 2], [40, 76, 4], [44, 72, 4], [48, 75, 6], [54, 78, 2], [56, 83, 8]],
  D: [[0, 71, 2], [2, 76, 2], [4, 79, 4], [8, 78, 2], [10, 76, 2], [12, 74, 4], [16, 77, 6], [22, 76, 2], [24, 72, 4], [28, 69, 4], [32, 71, 4], [36, 76, 4], [40, 79, 6], [46, 78, 2], [48, 75, 4], [52, 78, 4], [56, 81, 4], [60, 83, 4]],
};
const GAL_PROG = [['gC', 'gD', 'gC', 'gD'], ['gEm', 'gAm', 'gG', 'gD']];
const PENTA_D = [74, 76, 78, 81, 83, 86, 88, 90];
// Each theme: tempo, layer mix levels, the instruments it needs, and the function that writes one bar.
const THEME = {
  base: { bpm: 80, mix: { pad: 1, arp: 1, bass: 1, mel: 1, perc: 1, blip: 1 }, need: ['pad', 'pluck', 'bell', 'sub', 'bass', 'kick', 'shaker'] },
  raid: { bpm: 124, mix: { pad: 1, pulse: 1, hat: 1, kick: 1, bass: 1, snare: 1, arp: 1, lead: 1, fx: 1 }, need: ['pad', 'sub', 'bass', 'kick', 'snare', 'hat', 'pluck', 'lead', 'tom', 'swell', 'crash'] },
  defense: { bpm: 108, mix: { pad: 1, pulse: 1, hat: 1, kick: 1, bass: 1, snare: 1, arp: 1, lead: 1, fx: 1 }, need: ['pad', 'sub', 'bass', 'kick', 'snare', 'hat', 'pluck', 'lead', 'tom', 'swell', 'crash'] },   // the raid's music, held back: you are the one dug in
  galaxy: { bpm: 64, mix: { pad: 1, bell: 1, sub: 1, fx: 1 }, need: ['pad', 'bell', 'sub', 'swell'] },
};
const insNames = ins => INS[ins].refs.map(r => ins + '@' + r);
function insBuf(ins, midi) {
  const I = INS[ins];
  let best = I.refs[0];
  for (const r of I.refs) if (Math.abs(r - midi) < Math.abs(best - midi)) best = r;
  return [ins + '@' + best, Math.pow(2, (midi - best) / 12)];
}

// ---------------------------------------------------------------- the mixer: voices, cues, raid listener, music
function Mixer(E, opt) {
  opt = opt || {};
  const ac = E.ac;
  const M = {
    E, now: opt.clock || (() => ac.currentTime),
    voices: [], uiv: [], last: Object.create(null), pend: Object.create(null), seen: new WeakSet(),
    cam: null, lookX: 0, lookZ: 0, lookD: 30, arena: 14,
    stats: { started: 0, dropped: 0, stolen: 0, cooled: 0, quiet: 0, peak: 0, peakUi: 0, notes: 0, cues: Object.create(null), cpuMs: 0, frames: 0, sumVoices: 0 },
    mood: null, I: 0.25, climax: false, themes: Object.create(null), theme: null, rs: null,
    amb: null, ambWant: null, dinV: null, dinG: null, dinLvl: 0, swV: null, swG: null, swLvl: 0, swF: -1,
    tenV: null, tenG: null, tenLvl: 0, tenF: -1,
    duckTill: -1, duckDepth: 1, motifAt: -99, buyAt: -9, buyRun: 0, gunN: 0, music: opt.music !== false,
  };
  let V3 = null, V3b = null;
  const takes = Object.create(null);   // which take each sound played last: never the same one twice running
  const nextTake = b => { const n = (slot(b) || [0]).length; return RECORD ? RECORD.nextVariant(takes, b, n) : (Math.random() * 8) | 0; };
  const stat = name => M.stats.cues[name] || (M.stats.cues[name] = { req: 0, play: 0, cool: 0, drop: 0 });
  const recent = (name, s) => M.now() - (M.last[name] == null ? -1e9 : M.last[name]) < s;
  M.recent = recent;
  function prune(pool, t) { for (let i = pool.length - 1; i >= 0; i--) if (pool[i].end <= t) pool.splice(i, 1); }
  function steal(pool, ok, t) {
    let bi = -1;
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i];
      if (!ok(v)) continue;
      if (bi < 0 || v.p < pool[bi].p || (v.p === pool[bi].p && v.t < pool[bi].t)) bi = i;
    }
    if (bi < 0) return false;
    E.kill(pool[bi], t, 0.025);
    pool.splice(bi, 1);
    M.stats.stolen++;
    return true;
  }
  // ---- listener: where the camera looks, so voices pan by screen position and fade with distance
  function listen(cam) {
    M.cam = null;
    if (!cam || !cam.matrixWorld || typeof THREE === 'undefined') return;
    if (!V3) { V3 = new THREE.Vector3(); V3b = new THREE.Vector3(); }
    M.cam = cam;
    const e = cam.matrixWorld.elements;          // the pose the last frame drew with
    M.cx = e[12]; M.cy = e[13]; M.cz = e[14];
    cam.getWorldDirection(V3b);
    const t = V3b.y < -0.05 ? -M.cy / V3b.y : 40;
    M.lookX = M.cx + V3b.x * t; M.lookZ = M.cz + V3b.z * t; M.lookD = clamp(t, 8, 90);
  }
  function spatial(x, z) {
    const c = M.cam;
    if (!c) return [clamp(x / (M.arena + 4), -1, 1) * 0.6, 1];
    V3.set(x, 0.8, z);
    const dx = x - M.cx, dy = 0.8 - M.cy, dz = z - M.cz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    V3.project(c);
    let g = Math.pow(clamp(M.lookD / Math.max(1, d), 0.25, 1.2), 0.85);
    const off = Math.max(Math.abs(V3.x), Math.abs(V3.y));
    if (off > 1) g *= Math.max(0.3, 1 - (off - 1) * 0.9);
    if (V3.z > 1) g *= 0.4;
    return [clamp(V3.x, -1, 1) * 0.75, Math.min(1.1, g)];
  }
  // ---- the lane: may this voice speak now? If it may, it holds the lane for `secs` and a weaker one still speaking stops.
  const lane = M.lane = { p: 0, till: -1, v: null, name: '' };
  M.speak = function (name, secs) {
    const p = LANE[name], t = M.now();
    if (p == null) return true;
    if (t < lane.till && p < lane.p) { M.stats.laned = (M.stats.laned || 0) + 1; return false; }
    if (t < lane.till && lane.v && lane.name !== name) { E.kill(lane.v, t, 0.05); for (const pool of [M.voices, M.uiv]) { const i = pool.indexOf(lane.v); if (i >= 0) pool.splice(i, 1); } }
    lane.p = p; lane.till = t + secs; lane.v = null; lane.name = name;
    return true;
  };
  // ---- play a cue now (o: { x, z (world), g, rate, pan, vi, n (merged count), delay })
  M.cue = function (name, o) {
    const C = CUES[name];
    if (!C) return null;
    o = o || {};
    const t = M.now(), st = stat(name);
    st.req += o.n || 1;
    if (t - (M.last[name] == null ? -1e9 : M.last[name]) < (C.cd || 0.05)) { st.cool++; M.stats.cooled++; return null; }
    let pan = o.pan || 0, g = (C.g == null ? 1 : C.g) * (o.g == null ? 1 : o.g), lp = 0;
    if (C.sp && o.x != null) {
      const s = spatial(o.x, o.z); pan = s[0]; g *= s[1];
      if (s[1] < 0.66) lp = 700 + 14000 * s[1] * s[1];             // distant or off screen: duller, not only quieter
      if (C.far && M.cam) g *= Math.pow(clamp(C.far / M.lookD, 0.25, 1), 1.4);
      if (C.near && M.cam) g *= clamp((C.near - Math.hypot(o.x - M.lookX, o.z - M.lookZ)) / (C.near * 0.35), 0, 1) * clamp((C.far * 1.25 - M.lookD) / (C.far * 0.25), 0, 1);
      g *= 0.92 + Math.random() * 0.16;                              // no two shots quite alike
    }
    if (o.n > 1 && !C.one) g *= 1 + Math.min(0.35, Math.log2(o.n) * 0.08);   // a crowd of one sound reads a little louder
    if (g < 0.04) { st.drop++; M.stats.quiet++; return null; }
    const pool = C.ui ? M.uiv : M.voices, cap = C.ui ? UI_MAX : (M.weak != null ? M.weak : weakPhone()) ? VOICE_WEAK - UI_MAX : VOICE_MAX - UI_MAX, pr = C.p || 1;   // both pools together stay under the limit
    prune(pool, t);
    let same = 0;
    for (const v of pool) if (v.cue === name) same++;
    if (same >= (C.max || 4) && !steal(pool, v => v.cue === name, t)) { st.drop++; M.stats.dropped++; return null; }
    if (pool.length >= cap && !steal(pool, v => v.p < pr || (v.p === pr && t - v.t > 0.25), t)) { st.drop++; M.stats.dropped++; return null; }
    const rate = (C.r || 1) * (o.rate || 1) * (C.rj ? 1 + (Math.random() * 2 - 1) * C.rj : 1);
    const b = C.b || name;
    if (C.rec && !isReady(b)) { warm([b]); st.drop++; return null; }
    if (VARY.has(b)) g *= Math.pow(10, (Math.random() * 2 - 1) / 20);
    if (LANE[name] != null && !M.speak(name, lenOf(b) / rate)) { st.drop++; return null; }
    // an interface sound not rendered yet renders now (they are tiny); anything else waits for the worker
    const v = E.voice({ b, vi: o.vi != null ? o.vi : nextTake(b), t: t + (o.delay || 0), g, pan, rate, to: C.ui ? E.ui : E.sfx, send: weakPhone() ? 0 : C.rv || 0, lp, sync: !!C.sync || (!!C.ui && !!DEFS[b] && DEFS[b].len <= 0.5) });
    if (!v) { if (LANE[name] != null) lane.till = -1; st.drop++; return null; }   // not rendered yet: a silent voice holds nobody back
    M.last[name] = t + (C.cdj ? Math.random() * C.cdj : 0);
    v.cue = name; v.p = pr;
    if (LANE[name] != null) lane.v = v;
    pool.push(v);
    if (C.duck) M.duck(C.duck);
    st.play++; M.stats.started++;
    if (pool === M.voices) { if (pool.length > M.stats.peak) M.stats.peak = pool.length; }
    else if (pool.length > M.stats.peakUi) M.stats.peakUi = pool.length;
    if (M.onCue) M.onCue(name, t, g, pan);
    return v;
  };
  // ---- same-frame merging: one voice per cue per frame, at the instance nearest the middle of the view
  function cand(cue, x, z, extra) {
    const d2 = (x - M.lookX) * (x - M.lookX) + (z - M.lookZ) * (z - M.lookZ);
    const c = M.pend[cue];
    if (!c) M.pend[cue] = { n: 1, x, z, d2, extra };
    else { c.n++; if (d2 < c.d2) { c.x = x; c.z = z; c.d2 = d2; c.extra = extra; } }
  }
  function flush() {
    const P = M.pend;
    M.pend = Object.create(null);
    for (const cue in P) { const c = P[cue]; M.cue(cue, Object.assign({ x: c.x, z: c.z, n: c.n }, c.extra)); }
  }
  M.duck = function (depth, hold) {
    const t = M.now(), p = E.duck.gain, h = hold || 0.45;
    if (t < M.duckTill && depth >= M.duckDepth) return;
    p.cancelScheduledValues(t); p.setTargetAtTime(depth, t, 0.03); p.setTargetAtTime(1, t + h, 0.4);
    M.duckTill = t + h + 0.15; M.duckDepth = depth;
  };

  // ---- raid: classify the sim's new output
  function bld(R, id) {
    const rs = M.rs;
    let b = rs.bmap.get(id);
    if (!b && id && !rs.bmapMiss.has(id)) { rs.bmap = new Map(R.buildings.map(x => [x.id, x])); b = rs.bmap.get(id); if (!b) rs.bmapMiss.add(id); }
    return b;
  }
  function shotCue(sh, R) {
    const c = sh.color;
    if (sh.red) {
      const id = sh.src || '';
      if (id.startsWith('edef')) { M.gunN++; cand(sh.thick ? 'snipe_r' : 'gun_r', sh.x1, sh.y1); return; }
      const b = bld(R, id), ty = b ? b.type : '';
      if (ty === 'flak' || (b && b.antiAir)) return;          // the burst at the target speaks for it
      M.gunN++;
      cand(ty === 'plasma' || sh.thick ? 'lance' : ty === 'emp_tower' || c === '#e879f9' ? 'coil' : 'turret', sh.x1, sh.y1);
      return;
    }
    if (sh.src) {
      M.gunN++;
      cand(sh.thick ? 'snipe_b' : c === '#3ec6ff' || c === '#c084fc' ? 'gun_e' : 'gun_b', sh.x1, sh.y1);
      if (sh.hitB) {
        const fac = R && R.faction;
        const hitCue = fac === 'mycelia' ? 'alien_brood'
          : fac === 'archon' ? 'alien_synod'
          : fac === 'null' ? 'alien_null'
          : fac === 'vex' ? 'alien_vex'
          : fac === 'abyssal' ? 'alien_abyssal'
          : 'ping';
        cand(hitCue, sh.x2, sh.y2);
      }
      return;
    }
    if (c === '#34d399' || (c === '#2ad4ff' && sh.h1 > 2)) { cand('heal', sh.x2, sh.y2); return; }   // mending beams
    if (c === '#2ad4ff') { cand('turret_h', sh.x1, sh.y1); return; }                                   // a hijacked defence
    cand('arc', sh.x2, sh.y2);                                                                          // a coil arcing on
  }
  function shellCue(sh) {
    if (sh.kind === 'mortar') cand('mortar', sh.x1, sh.y1);
    else if (sh.kind === 'spike') cand('bc_spike', sh.x2, sh.y2);
    else if (sh.kind === 'barrage') cand('bar_whistle', sh.x2, sh.y2);
    else if (sh.kind === 'injunction') cand('injunct', sh.x1, sh.y1);
    else if (sh.kind === 'pulse') cand('pulse_chg', sh.x1, sh.y1);
    else cand(sh.color === '#2ad4ff' ? 'mortar_h' : 'rocket', sh.x1, sh.y1);
  }
  const faction = tx => /^SPORE BLOOM/.test(tx) ? 'bloom' : /^PRISM REFLASH/.test(tx) ? 'reflash' : /^CARRIER BLEED/.test(tx) ? 'bleed' : null;
  function fxCue(fx) {
    const c = fx.color, tx = fx.text || '';
    switch (fx.kind) {
      case 'hit': if (c === '#60a5fa') cand('melee_b', fx.x, fx.y); else if (c === '#fda4af') cand('melee_r', fx.x, fx.y); return;
      case 'fire': cand(c === '#ff4d6a' ? 'boom_r' : 'boom_s', fx.x, fx.y); return;
      case 'boom': if (tx === 'BREACH!') cand('breach', fx.x, fx.y); else if (fx.small) cand('boom_s', fx.x, fx.y); return;
      case 'spike': cand('spike_hit', fx.x, fx.y); return;
      case 'barrage_zone': cand('bc_wave', fx.x, fx.y); return;
      case 'burst': if (!fx.fizzle) cand('bar_pop', fx.x, fx.y); return;
      case 'collapse': cand('mast_down', fx.x, fx.y); return;
      case 'convert': cand(/PLATING/.test(tx) ? 'shatter' : /HIJACK/.test(tx) ? 'bc_hijack' : 'convert', fx.x, fx.y); return;
      case 'overwrite': cand('overwrite', fx.x, fx.y); return;
      case 'poof':
        if (tx) { if (/BEACON/.test(tx)) cand('beacon_lost', fx.x, fx.y); return; }
        if (c === '#93c5fd') cand('die_b', fx.x, fx.y); else if (c === '#ff6b6b') cand('die_r', fx.x, fx.y);
        return;
      case 'heal': cand(tx === 'TRIAGE' ? 'triage' : 'heal', fx.x, fx.y); return;
      case 'emp': cand(tx === 'BLACKOUT' ? 'bc_blackout' : 'feedback', fx.x, fx.y); return;
      case 'drop':
        if (fx.cue === 'land') { cand('drop_land', fx.x, fx.y); if (fx.troops) cand('steps', fx.x, fx.y, { vi: fx.troops > 9 ? 2 : fx.troops > 5 ? 1 : 0, delay: 0.1 }); }
        else cand('drop_go', fx.x, fx.y);
        return;
      case 'beacon': cand('bc_beacon', fx.x, fx.y); return;
      case 'medkit': cand('bc_medkit', fx.x, fx.y); cand('bc_mend', fx.x, fx.y, { delay: 0.32 }); return;
      case 'flame': cand('flame', fx.x1 != null ? fx.x1 : fx.x, fx.y1 != null ? fx.y1 : fx.y); return;
      case 'flak': cand('flak', fx.x, fx.y); return;
      case 'print': {
        const fac = faction(tx);   // an alien capital's uplink-stage team comes with its faction's sting
        if (fac) cand(fac, fx.x, fx.y, { g: 0.8 });
        else cand(/RESPONSE/.test(tx) ? 'resp_print' : /REINFORC|PURGE/.test(tx) ? 'reinforce' : 'print', fx.x, fx.y);
        return;
      }
      case 'pulse': cand('pulse_hit', fx.x, fx.y); return;
      case 'order': {
        const fac = /^LOCKDOWN/.test(tx) ? 'lockdown' : faction(tx);   // STATIC's lockdown, or an alien capital's answer
        if (fac) { cand(fac, fx.x, fx.y, { delay: 0.7 }); return; }    // after the stage sting lands
        const k = tx === 'SURGE' ? 'bc_surge' : tx === 'CHARGE PLANTED' ? 'charge' : tx === 'SUPPRESSING FIRE' ? 'suppress' : /^MARKED/.test(tx) ? 'mark'
          : tx === 'BRACE' ? 'brace' : tx === 'INJUNCTION' ? 'stun' : tx === 'SEALED' ? 'sealed' : tx === 'PULSE JAMMED' ? 'pulse_jam' : /REBOOT/.test(tx) ? 'reboot'
          : /^(JAMMED|PLATED|WARDED)$/.test(tx) ? 'jam' : null;
        if (k) cand(k, fx.x, fx.y);
        return;
      }
      case 'shieldbreak': cand('shieldbreak', fx.x, fx.y); return;
      case 'shieldfade': cand('shield_fade', fx.x, fx.y); return;
      case 'coalition': cand('coalition_strike', fx.x, fx.y); return;
      case 'jam': cand(/NO EFFECT/.test(tx) ? 'fizzle' : 'jam', fx.x, fx.y); return;
    }
  }
  function markSeen(R) {
    for (const k of ['fx', 'shots', 'shells']) for (const o of (R[k] || [])) M.seen.add(o);
  }
  function scanRaid(R) {
    const seen = M.seen;
    for (const fx of (R.fx || [])) { if (seen.has(fx)) continue; seen.add(fx); fxCue(fx); }
    for (const sh of (R.shots || [])) { if (seen.has(sh)) continue; seen.add(sh); shotCue(sh, R); }
    for (const sh of (R.shells || [])) { if (seen.has(sh) || sh.delay > 0) continue; seen.add(sh); shellCue(sh); }
  }
  // ---- raid: watch the state for what the effects list doesn't say
  const crackLv = b => { const f = b.maxHp > 0 ? b.hp / b.maxHp : 1; return f < 0.34 ? 2 : f < 0.67 ? 1 : 0; };
  function raidBegin(R) {
    const rs = M.rs = { R, crack: new WeakMap(), gone: new WeakSet(), uplink: !!R.uplink, status: R.status, stage: R.stage, tick: -1, alarmAt: -1,
      sps: 0, bmap: new Map((R.buildings || []).map(b => [b.id, b])), bmapMiss: new Set(), ended: R.status !== 'active', mastN: 0, mastDown: 0, mastAt: -1,
      sq: new Map() };
    watchSquads(R);   // a first look, so nothing sounds for what was already so
    for (const b of (R.buildings || [])) { if (b.destroyed) rs.gone.add(b); rs.crack.set(b, crackLv(b)); }
    markSeen(R);
    // a raid straight after another (no trip through the base): bring the raid track back in
    if (R.status === 'active' && M.mood === 'raid' && M.music && (!M.theme || M.theme.ended)) M.startTheme('raid');
  }
  // your own squads: a hit is heard, and a squad lost has a sound of its own
  function watchSquads(R) {
    const rs = M.rs;
    for (const q of (R.squads || [])) {
      let hp = 0, x = 0, z = 0, n = 0;
      for (const m of (q.members || [])) if (m.hp > 0) { hp += m.hp; x += m.x || 0; z += m.y || 0; n++; }
      const was = rs.sq.get(q.id);
      if (was && R.status === 'active') {
        if (q.state === 'wiped' && was.state !== 'wiped') M.cue('squad_down');
        else if (hp < was.hp - 0.5 && n) cand('squad_hit', x / n, z / n);
      }
      rs.sq.set(q.id, { hp, state: q.state });
    }
  }
  function monitor(R, dt) {
    const rs = M.rs, t = R.t || 0, active = R.status === 'active';
    for (const b of (R.buildings || [])) {
      if (b.destroyed) {
        if (!rs.gone.has(b)) { rs.gone.add(b); cand(b.isCore || b.r >= 2.1 ? 'collapse_b' : b.r >= 1.6 ? 'collapse_m' : 'collapse_s', b.x, b.y); }
        continue;
      }
      if (b.converted || (b.isCore && R.uplink)) continue;
      const lv = crackLv(b);
      if (lv > (rs.crack.get(b) || 0)) { rs.crack.set(b, lv); cand(b.isCore || b.r >= 2.1 ? 'crack_big' : 'crack', b.x, b.y); }
    }
    // firewall down (the uplink opens) and firewall rebooted; then the stage sting, for masts -> firewall (the
    // firewall's fall and its reboot have their own)
    const up = !!R.uplink;
    if (up && !rs.uplink && active) M.cue('firewall');
    else if (!up && rs.uplink && active) { const core = (R.buildings || []).find(b => b.isCore) || {}; M.cue('reboot', { x: core.x, z: core.y }); }
    rs.uplink = up;
    if (R.stage !== rs.stage) {
      const from = rs.stage;
      rs.stage = R.stage;
      if (from != null && active && R.stage !== 'done' && !recent('firewall', 1.5) && !recent('reboot', 1.5)) M.cue('stage');
    }
    // the uplink hold: a drone that climbs with progress while troopers stand in the ring,
    // plus a rising harmonic tension tone across the final 80% -> 100% stretch
    // (a raid behind an open window stands still: no tone holds on, the next moving frame brings it back)
    rs.still = t === rs.wasT ? (rs.still || 0) + dt : 0; rs.wasT = t;
    if (up && active && rs.still < 0.3) {
      const U = R.uplink, f = clamp(U.progress / (U.need || 1), 0, 1);
      swell(U.holders > 0 ? 0.3 + 0.7 * f : 0.12 * f, f);
      M.uplinkTension(U.holders > 0 ? f : 0);
    } else {
      swell(0, 0);
      M.uplinkTension(0);
    }
    // the Quota response fuse: an alarm that quickens as it runs down
    const P = R.resp;
    if (P && !P.done && P.at != null && active) {
      const left = P.at - t;
      if (left > 0 && t >= rs.alarmAt) {
        const bay = (R.buildings || []).find(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent);
        if (bay && !(bay.stunT > 0)) {
          const frac = clamp(1 - left / (P.delay || 30), 0, 1);
          M.cue('alarm', { x: bay.x, z: bay.y, rate: 1 + frac * 0.3, g: 0.55 + 0.5 * frac });
          rs.alarmAt = t + (left > 10 ? 2 : left > 5 ? 1 : 0.5);
        }
      }
    }
    // the last 20 s of the clock tick, rising
    if (R.clockOn && active && R.timeLeft <= 20 && R.timeLeft > 0) {
      const s = Math.ceil(R.timeLeft);
      if (s !== rs.tick) { rs.tick = s; M.cue('tick', { rate: 1 + (20 - s) * 0.025, g: 0.45 + (20 - s) * 0.03 }); }
    }
    if (R.status !== rs.status) { const was = rs.status; rs.status = R.status; if (was === 'active') raidEnd(R.status); }
    watchSquads(R);
    // fighting density: shots a second, smoothed; it drives the distant-battle bed and the music
    rs.sps += (M.gunN / Math.max(0.004, dt) - rs.sps) * Math.min(1, dt * 1.5);
    M.gunN = 0;
    din(active ? clamp((rs.sps - 4) / 45, 0, 1) : 0);
  }
  function raidIntensity(R) {
    const rs = M.rs;
    if (R.status !== 'active') return 0;
    let I = R.clockOn ? 0.32 : 0.1;
    if ((R.t || 0) - rs.mastAt > 0.5 || rs.mastAt < 0) {
      rs.mastAt = R.t || 0; rs.mastN = 0; rs.mastDown = 0;
      for (const b of (R.buildings || [])) if (b.type === 'mast') { rs.mastN++; if (b.destroyed || b.converted) rs.mastDown++; }
      rs.core = (R.buildings || []).find(b => b.isCore);
    }
    const core = rs.core;
    // the stages set the floor: masts 0.32-0.46, firewall 0.5-0.66 (as the core's HP falls), uplink 0.66-0.96
    if (R.uplink) I = 0.66 + 0.3 * clamp(R.uplink.progress / (R.uplink.need || 1), 0, 1);
    else if (R.clockOn) {
      if (R.stage === 'masts') I = 0.32 + 0.14 * (rs.mastN ? rs.mastDown / rs.mastN : 0);
      else I = 0.5 + (core && core.maxHp ? 0.16 * (1 - clamp(core.hp / core.maxHp, 0, 1)) : 0);
    }
    I += 0.16 * clamp(rs.sps / 40, 0, 1);
    if (R.clockOn && R.timeLeft < 45) I += 0.22 * (1 - Math.max(0, R.timeLeft) / 45);
    if (R.resp && !R.resp.done && R.resp.at != null) I += 0.06;
    M.climax = !!R.uplink || (R.clockOn && R.timeLeft < 30);
    return clamp(I, 0, 1);
  }
  function raidEnd(status) {
    swell(0, 0); M.uplinkTension(0); din(0);
    if (status === 'victory') M.motif('win');
    else if (status === 'defeat' || status === 'timeout') M.motif('lose');
    else if (M.theme && M.theme.key === 'raid') fadeTheme(M.theme, 1.2);
  }
  M.intensity = function (target, dt) { const k = target > M.I ? 0.35 : 0.12; M.I += clamp(target - M.I, -k * dt, k * dt); };
  M.raidFrame = function (R, cam, dt) {
    if (!R) return;
    const w0 = wall();
    dt = clamp(dt || 0.016, 0.001, 0.25);
    listen(cam);
    M.arena = R.arenaR || 14;
    // a new raid, or back after a gap (hidden tab, sound switched off, a long stall): catch up silently
    const w = opt.clock ? M.now() * 1000 : w0, gap = w - (M.frameWall == null ? -1e9 : M.frameWall);
    M.frameWall = w;
    if (!M.rs || M.rs.R !== R || gap > 600) raidBegin(R);
    else {
      scanRaid(R);
      monitor(R, dt);
      flush();
    }
    M.intensity(raidIntensity(R), dt);
    M.stats.frames++; M.stats.sumVoices += M.voices.length;
    M.stats.cpuMs += wall() - w0;
  };
  // ---- base view: skirmish fire at Forward Command and the outposts
  M.baseFrame = function (s, cam, dt) {
    const w0 = wall();
    dt = clamp(dt || 0.016, 0.001, 0.25);
    listen(cam);
    M.arena = 22;
    const sk = s && s.skirmish;
    let fight = false;
    if (sk) {
      const seen = M.seen;
      for (const sh of (sk.shots || [])) {
        if (seen.has(sh)) continue;
        seen.add(sh);
        // a maul-man's blow (sim tags it melee) clangs like a Breaker's, instead of a shot and a ping
        if (sh.hqLaser) cand('hq_laser', sh.x2, sh.z2); else if (sh.melee) cand('melee_b', sh.x1, sh.z1); else cand(sh.color === '#60a5fa' ? 'turret_s' : 'gun_r', sh.x1, sh.z1);
      }
      for (const fx of (sk.fx || [])) { if (seen.has(fx)) continue; seen.add(fx); if (fx.kind === 'spark' && !fx.melee) cand('ping', fx.x, fx.z); }
      fight = !!((sk.raiders && sk.raiders.length) || sk.sweepActive);
    }
    flush();   // skirmish fire, and whatever the Riggers and Cell Runners were up to this frame
    if (M.mood !== 'defense') {
      M.intensity(fight ? 0.75 : 0.35, dt);
    }
    M.stats.cpuMs += wall() - w0;
  };

  // a sound from something in the base (world3d: a Rigger handing over, a Cell Runner taking a cell)
  M.world = function (name, x, z) { if (CUES[name]) cand(name, x, z); };
  // ---- the live Base Defense (world3d calls this once a frame with the save's basedef)
  M.defenseFrame = function (bd, cam, dt) {
    const phase = bd && bd.phase, on = phase === 'prep' || phase === 'live', live = on ? bd.live : null;
    dt = clamp(dt || 0.016, 0.001, 0.25);
    if (!on || !live) { M.df = null; return; }
    listen(cam);
    M.arena = 22;
    let D = M.df;
    if (!D || D.live !== live) {
      D = M.df = { live, ev: (live.events || []).length, shots: {}, hp: {}, cd: {}, dead: {}, hq: 1, tick: -1, squads: 0 };
      const hq = live.structures && live.structures.hq; if (hq && hq.maxHp) D.hq = hq.hp / hq.maxHp;
      for (const id in (live.structures || {})) D.shots[id] = live.structures[id].shotCount || 0;
    }
    if (phase === 'prep') {   // five rising ticks before the siege
      const n = Math.ceil(bd.prepT || 0);
      if (n !== D.tick && n > 0 && n <= 5) { D.tick = n; M.cue('count', { rate: 1 + (5 - n) * 0.09, g: 0.8 + (5 - n) * 0.08 }); }
    }
    const byId = id => (live.enemies || []).find(e => e.id === id);
    for (; D.ev < (live.events || []).length; D.ev++) {
      const e = live.events[D.ev];
      if (e.kind === 'wave_spawn') { M.cue('klaxon'); M.cue('drop_land', { delay: 0.35 }); }
      else if (e.kind === 'enemy_kill') { const en = byId(e.id); if (en) cand('die_r', en.x, en.z); }
      else if (e.kind === 'broadcast') {
        const k = { spike: 'spike_hit', blackout: 'bc_blackout', surge: 'bc_surge', beacon: 'bc_beacon', hijack: 'bc_hijack', barrage: 'bc_wave' }[e.broadcast];
        if (k) cand(k, e.x, e.z);
        else if (e.broadcast === 'medkit') { cand('bc_medkit', e.x, e.z); cand('bc_mend', e.x, e.z, { delay: 0.32 }); }
      } else if (e.kind === 'ability') { if (e.ability === 'overcharge') M.cue('bc_surge'); else if (e.ability === 'decoy') cand('bc_beacon', e.x, e.z); }
      else if (e.kind === 'rocket_launch') cand('bar_whistle', e.x, e.z);   // the Barrage at home sounds as it does in a raid
      else if (e.kind === 'rocket') cand('bar_pop', e.x, e.z);
      else if (e.kind === 'heavy_aim') cand('charge', e.x, e.z);
      else if (e.kind === 'heavy_hit') cand('boom_s', e.x, e.z);
      else if (e.kind === 'heavy_stopped') cand('stun', e.x, e.z);
      else if (e.kind === 'plating_broken') cand(e.boss ? 'crack_big' : 'crack', e.x, e.z);
      else if (e.kind === 'ward_broken' || e.kind === 'split') cand('crack', e.x, e.z);   // item 182
      else if (e.kind === 'scramble') M.cue('drop_go');
      else if (e.kind === 'barricade_breached') M.cue('collapse_s');
      else if (e.kind === 'turret_disabled') { const t = live.structures[e.id]; cand('feedback', t ? t.x : 0, t ? t.z : 0); }
      else if (e.kind === 'signal_surge') M.cue('pulse_hit');
    }
    let near = 0;
    let hurt = null;
    for (const id in (live.structures || {})) {
      const t = live.structures[id], was = D.hp[id];
      D.hp[id] = t.hp;
      if (phase === 'live' && t.kind !== 'barricade' && was != null && t.hp < was - 0.01 && (!hurt || t.kind === 'hq')) hurt = t;   // a wall is there to be hit
      if (t.kind !== 'turret') continue;
      const n = t.shotCount || 0;
      if (n > (D.shots[id] || 0) && t.role !== 'repair') cand(t.role === 'rail' ? 'snipe_b' : t.role === 'arc' ? 'arc' : 'turret_s', t.x, t.z);
      D.shots[id] = n;
    }
    for (const e of (live.enemies || [])) {
      if (e.dead) continue;
      near++;
      const was = D.cd[e.id];
      if (was != null && e.cd > was + 0.05 && !(e.tags && e.tags.indexOf('siege') >= 0)) cand(e.range > 3 ? 'gun_r' : 'melee_r', e.x, e.z);
      D.cd[e.id] = e.cd || 0;
    }
    let up = 0;
    for (const q of (live.squads || [])) {
      if (q.dead) { if (D.dead[q.id] === false) cand('die_b', q.x, q.z); D.dead[q.id] = true; continue; }
      if (q.retreated) continue;
      up++; D.dead[q.id] = false;
      const was = D.cd[q.id];
      if (was != null && q.cd > was + 0.05) cand(q.range > 3 ? 'gun_b' : 'melee_b', q.x, q.z);
      D.cd[q.id] = q.cd || 0;
    }
    if (D.squads > 0 && !up && (live.squads || []).some(q => q.dead)) M.cue('squad_down');
    D.squads = up;
    const hq = live.structures && live.structures.hq;
    if (hq && hq.maxHp) {   // the alarm at three quarters, half and a quarter, each higher
      const f = hq.hp / hq.maxHp;
      [0.75, 0.5, 0.25].forEach((th, k) => { if (D.hq > th && f <= th) M.cue('def_alarm', { rate: [1, 1.12, 1.25][k] }); });
      D.hq = f;
    }
    flush();
    // your building under fire: two notes over the radio, from its side, at most every seven seconds (sfx_comms.js keeps the time)
    if (hurt && !opt.clock && HAS_WIN && window.SNS_COMMS_SFX) window.SNS_COMMS_SFX.playUnderAttack(spatial(hurt.x, hurt.z)[0]);
    const hqLost = hq && hq.maxHp ? 1 - clamp(hq.hp / hq.maxHp, 0, 1) : 0;
    M.intensity(phase === 'prep' ? 0.3 : clamp((near ? 0.62 : 0.45) + 0.4 * hqLost, 0, 1), dt);
    M.climax = hqLost > 0.6;
  };

  // ---- beds: ambience per screen, the distant battle, the uplink drone
  function setAmb(name) {
    const t = M.now();
    if (M.amb && M.amb.name === name && M.amb.buf === bufFor(name, 0, false)) return;
    if (M.amb) { const a = M.amb; a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(0, t, 0.7); for (const v of a.vs) if (v) try { v.src.stop(t + 4); } catch (e) { /* */ } }
    M.amb = null; M.ambWant = name || null;
    if (!name || !isReady(name)) { if (name) warm([name]); return; }
    M.ambWant = null;
    const buf = bufFor(name, 0, false), g = E.G(0);
    g.connect(E.amb);
    const vs = [-0.55, 0.55].map((pan, k) => E.voice({ b: name, t, g: 1, pan, loop: true, to: g, off: k ? buf.duration * 0.47 : 0 }));
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.5, t + 0.1, 1.2);
    M.amb = { name, g, vs, buf };
  }
  function din(lvl) {
    lvl = clamp(lvl, 0, 1);
    if (Math.abs(lvl - M.dinLvl) < 0.02) return;
    M.dinLvl = lvl;
    const t = M.now();
    if (!M.dinV) {
      if (lvl <= 0 || !isReady('din')) { if (lvl > 0) warm(['din']); return; }
      M.dinG = E.G(0); M.dinG.connect(E.sfx);
      M.dinV = E.voice({ b: 'din', t, g: 1, loop: true, to: M.dinG });
    }
    M.dinG.gain.cancelScheduledValues(t);
    M.dinG.gain.setTargetAtTime(lvl * 0.7, t, 0.6);
  }
  function swell(lvl, f) {
    const t = M.now();
    if (lvl <= 0 && !M.swV) return;
    if (!M.swV) {
      if (!isReady('drone')) { warm(['drone']); return; }
      M.swG = E.G(0); M.swG.connect(E.mus);
      M.swV = E.voice({ b: 'drone', t, g: 1, loop: true, to: M.swG });
      if (!M.swV) return;
    }
    if (Math.abs(lvl - M.swLvl) > 0.02 || lvl === 0) {
      M.swLvl = lvl;
      M.swG.gain.cancelScheduledValues(t);
      M.swG.gain.setTargetAtTime(lvl * 0.5, t, lvl > 0 ? 0.4 : 0.25);
    }
    if (Math.abs(f - M.swF) > 0.01) { M.swF = f; M.swV.src.playbackRate.setTargetAtTime(Math.pow(2, f), t, 0.3); }   // an octave over the whole hold
    if (lvl === 0) { const v = M.swV, g = M.swG; M.swV = null; M.swG = null; M.swF = -1; try { v.src.stop(t + 1.5); } catch (e) { /* */ } setTimeoutSafe(() => { try { g.disconnect(); } catch (e) { /* */ } }, 2000); }
  }
  // Rising harmonic uplink tension tone for 80% -> 100% (accepts 0..1 or 0..100)
  M.uplinkTension = function (pct) {
    const p = Number(pct) || 0;
    const norm = p > 1.001 ? clamp(p / 100, 0, 1) : clamp(p, 0, 1);
    const active = norm >= 0.8;
    const u = active ? clamp((norm - 0.8) / 0.2, 0, 1) : 0;
    const lvl = active ? 0.22 + 0.58 * u : 0;
    const t = M.now();
    if (lvl <= 0 && !M.tenV) return;
    if (!M.tenV) {
      if (!isReady('uplink_tension')) { warm(['uplink_tension']); return; }
      M.tenG = E.G(0); M.tenG.connect(E.mus);
      M.tenV = E.voice({ b: 'uplink_tension', t, g: 1, loop: true, to: M.tenG });
      if (!M.tenV) return;
    }
    if (Math.abs(lvl - M.tenLvl) > 0.015 || lvl === 0) {
      M.tenLvl = lvl;
      M.tenG.gain.cancelScheduledValues(t);
      M.tenG.gain.setTargetAtTime(lvl * 0.42, t, lvl > 0 ? 0.22 : 0.2);
    }
    if (Math.abs(u - M.tenF) > 0.01) {
      M.tenF = u;
      M.tenV.src.playbackRate.setTargetAtTime(Math.pow(2, u * 0.5), t, 0.18);   // rises a tritone/fifth from 80% to 100%
    }
    if (lvl === 0) {
      const v = M.tenV, g = M.tenG; M.tenV = null; M.tenG = null; M.tenF = -1;
      try { v.src.stop(t + 1.2); } catch (e) { /* */ }
      setTimeoutSafe(() => { try { g.disconnect(); } catch (e) { /* */ } }, 1600);
    }
  };
  const setTimeoutSafe = (fn, ms) => { if (!opt.clock && typeof setTimeout !== 'undefined') setTimeout(fn, ms); };

  // ---- music
  let writing = null;   // the theme writing its next bar: its notes are listed so a fade can drop the ones not begun
  function note(ins, midi, t, dur, vel, pan, to) {
    const I = INS[ins];
    if (!I) return;
    const s = MUS && (!writing || (writing.smp && writing.smp.has(ins))) ? MUS.pick(ins, midi, writing ? writing.key : 'sting', writing ? (t - writing.next) / writing.beat : null) : null;
    const [b, rate] = s ? [null, s.rate] : insBuf(ins, midi);
    const v = s ? E.voice({ buf: s.buf, rate, t: t + s.dt, g: vel * s.g, pan: s.pan == null ? pan : s.pan, to, dur: s.hold || (I.sus ? dur : null), rel: s.rel || I.rel })
      : E.voice({ b, rate, t, g: vel, pan, to, dur: I.sus ? dur : null, rel: I.rel });
    if (!v) return;
    M.stats.notes++;
    if (writing) writing.vs.push(v);
  }
  function dropAhead(th, t) {
    for (const v of th.vs) if (v.t > t + 0.005) { try { v.src.stop(t); } catch (e) { /* never started */ } }
    th.vs = [];
  }
  const ECHOED = { arp: 1, mel: 1, blip: 1, bell: 1, lead: 1 };
  function mkTheme(key) {
    const D = THEME[key];
    const th = { key, D, bus: E.G(0), L: Object.create(null), on: Object.create(null), bar: 0, secKey: null, sec: null, secBar: 0, pass: 0, next: 0,
      beat: 60 / D.bpm, rng: lcg(hashStr(key) + 99), ended: false, prog: null, vs: [] };
    th.barDur = th.beat * 4;
    th.bus.connect(E.mus);
    th.send = E.G(0.3); th.send.connect(E.echo);
    for (const ln in D.mix) { const g = E.G(0); g.connect(th.bus); th.L[ln] = g; if (ECHOED[ln]) g.connect(th.send); }
    return th;
  }
  function lay(th, name, want, t0) {
    const g = th.L[name].gain, v = th.D.mix[name];
    if (want && !th.on[name]) { g.cancelScheduledValues(t0); g.setValueAtTime(0.0001, t0); g.linearRampToValueAtTime(v, t0 + th.barDur * 0.6); }
    else if (!want && th.on[name]) { g.cancelScheduledValues(t0); g.setValueAtTime(v, t0); g.linearRampToValueAtTime(0, t0 + th.barDur * 0.5); }
    th.on[name] = want;
    return want;
  }
  function fadeTheme(th, sec) {
    const t = M.now();
    th.bus.gain.cancelScheduledValues(t);
    th.bus.gain.setTargetAtTime(0, t, sec / 3);
    th.send.gain.cancelScheduledValues(t); th.send.gain.setTargetAtTime(0, t, sec / 3);
    th.ended = true;
    dropAhead(th, t);
  }
  M.startTheme = function (key) {
    if (!THEME[key]) return;
    const t = M.now();
    if (M.theme && M.theme.key !== key) fadeTheme(M.theme, 1.5);
    const th = M.themes[key] || (M.themes[key] = mkTheme(key));
    if (M.theme === th && !th.ended) return;
    dropAhead(th, t);
    th.bus.gain.cancelScheduledValues(t);
    th.bus.gain.setTargetAtTime(1, t + 0.2, 0.8);
    th.send.gain.cancelScheduledValues(t); th.send.gain.setTargetAtTime(0.3, t + 0.2, 0.8);
    E.echoTime(th.beat, t);
    th.next = 0; th.ended = false; th.sec = null; th.secBar = 0;
    for (const ln in th.on) th.on[ln] = false;
    M.theme = th;
    if (MUS) { MUS.load(THEME[key].need, key); if (key === 'raid' || key === 'defense' || packs.state('score') === 'here') loadSting(); }
    warm(THEME[key].need.filter(ins => !(MUS && (MUS.ready(ins, key) || MUS.waiting([ins], key)))).flatMap(insNames));   // nothing that will not be heard
  };
  M.stopMusic = function () { if (M.theme) fadeTheme(M.theme, 1.2); M.theme = null; };
  function baseBar(th, t0) {
    if (!th.sec || th.secBar >= th.sec.bars) {
      const nx = th.secKey ? BASE_NEXT[th.secKey] : ['intro'];
      th.secKey = nx[Math.floor(th.rng() * nx.length)];
      th.sec = BASE_SEC[th.secKey]; th.secBar = 0; th.pass++;
    }
    const S = th.sec, b = th.secBar, ch = CH[S.prog[b % S.prog.length]], beat = th.beat, e8 = beat / 2, r = th.rng;
    const busy = M.I > 0.6;
    lay(th, 'pad', true, t0);
    ch.p.forEach((n, k) => note('pad', n, t0, th.barDur + 0.1, 0.075, k % 2 ? 0.3 : -0.3, th.L.pad));
    if (lay(th, 'bass', !!(S.sub || S.bass), t0)) {
      if (S.bass) { note('bass', ch.b + 12, t0, beat * 1.8, 0.2, 0, th.L.bass); note('bass', ch.b + 12 + (r() < 0.5 ? 7 : 12), t0 + 2 * beat, beat * 1.8, 0.16, 0, th.L.bass); }
      else note('sub', ch.b + 12, t0, th.barDur * 0.98, 0.2, 0, th.L.bass);
    }
    if (lay(th, 'arp', !!S.arp, t0)) {
      const tones = ch.p.slice().sort((x, y) => x - y).map(n => n + 12), L = tones.length;
      const steps = S.arp === 'off' ? [1, 3, 6, 7, 9, 11, 14] : [0, 2, 4, 6, 8, 10, 12, 14];
      steps.forEach((s, k) => {
        if (r() < 0.1) return;
        const idx = S.arp === 'updown' ? [0, 1, 2, 3, 4, 3, 2, 1][k % 8] : k;
        note('pluck', tones[idx % L] + (idx >= L ? 12 : 0), t0 + s * beat / 4, 0, 0.1, k % 2 ? 0.35 : -0.35, th.L.arp);
      });
    }
    if (lay(th, 'mel', !!S.mel, t0)) {
      const inst = S.mel === 'M2' ? 'pluck' : 'bell', lift = th.pass % 3 === 2 && b >= 4 ? 12 : 0;
      for (const [sl, m, d] of MEL[S.mel]) if (Math.floor(sl / 8) === b % 4) note(inst, m + lift, t0 + (sl % 8) * e8, d * e8, inst === 'pluck' ? 0.17 : 0.13, 0.15, th.L.mel);
    }
    if (lay(th, 'perc', !!S.perc || busy, t0)) {
      // no kick here (1.0.6): on a quiet base a lone drum every bar reads as something knocking
      for (let s = 0; s < 8; s++) note('shaker', 60, t0 + s * e8, 0, s % 2 ? 0.07 : 0.045, 0.2, th.L.perc);
    }
    if (lay(th, 'blip', !!(S.blip || S.bell), t0)) {
      const n = S.bell ? 2 : 2 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const m = S.bell ? ch.p[(k * 2 + b) % ch.p.length] + 24 : PENTA_D[Math.floor(r() * PENTA_D.length)];
        note(S.bell ? 'bell' : 'pluck', m, t0 + (S.bell ? k * 2.5 * beat : Math.floor(r() * 16) * beat / 4), 0, S.bell ? 0.09 : 0.06 + r() * 0.04, (r() - 0.5) * 1.2, th.L.blip);
      }
    }
  }
  function raidBar(th, t0) {
    const I = M.I, climax = M.climax, b = th.secBar % 4, beat = th.beat, s16 = beat / 4, r = th.rng;
    if (!th.prog || b === 0) {
      const opts = I < 0.35 ? ['A', 'C'] : I < 0.7 ? ['A', 'B', 'C'] : climax ? ['D', 'B', 'D'] : ['B', 'D'];
      let k = opts[Math.floor(r() * opts.length)];
      if (k === th.secKey && opts.length > 1) k = opts[(opts.indexOf(k) + 1) % opts.length];
      th.secKey = k; th.prog = RAID_PROG[k];
    }
    const ch = CH[th.prog[b]];
    lay(th, 'pad', true, t0);
    ch.p.forEach((n, k) => note('pad', n, t0, th.barDur + 0.05, 0.08 - 0.025 * I, k % 2 ? 0.25 : -0.25, th.L.pad));
    if (lay(th, 'pulse', I < 0.45, t0)) for (const q of [0, 2]) note('sub', ch.b + 12, t0 + q * beat, beat * 0.9, 0.22, 0, th.L.pulse);
    if (lay(th, 'hat', I >= 0.12, t0)) {
      const dense = I >= 0.7;
      for (let s = 0; s < 16; s += dense ? 1 : 2) note('hat', 60, t0 + s * s16, 0, (0.045 + 0.04 * I) * (s % 4 === 2 ? 1 : 0.6) * (dense && s % 2 ? 0.6 : 1), s % 4 === 2 ? 0.15 : -0.1, th.L.hat);
    }
    if (lay(th, 'kick', I >= 0.3, t0)) for (const s of (I >= 0.65 ? [0, 4, 8, 12] : I >= 0.5 ? [0, 6, 8] : [0, 8])) note('kick', 60, t0 + s * s16, 0, 0.55, 0, th.L.kick);
    if (lay(th, 'bass', I >= 0.3, t0)) {
      const o = OST[I >= 0.8 || climax ? (th.secBar % 2 ? 'o3' : 'o2') : I >= 0.55 ? 'o2' : 'o1'];
      for (let s = 0; s < 16; s++) if (o[s] != null) note('bass', ch.b + o[s], t0 + s * s16, s16 * 0.9, 0.34, 0, th.L.bass);
    }
    if (lay(th, 'snare', I >= 0.5, t0)) {
      note('snare', 60, t0 + 4 * s16, 0, 0.3, 0.05, th.L.snare); note('snare', 60, t0 + 12 * s16, 0, 0.3, 0.05, th.L.snare);
      if (b === 3 && I >= 0.6) for (const s of [13, 14, 15]) note('snare', 60, t0 + s * s16, 0, 0.12 + 0.05 * (s - 13), 0.05, th.L.snare);
    }
    if (lay(th, 'arp', I >= 0.55, t0)) {
      const tones = ch.p.slice().sort((x, y) => x - y).map(n => n + 12), L = tones.length;
      const pat = th.secKey === 'B' || th.secKey === 'D' ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, 2, 1, 3, 0, 2, 1, 3];
      for (let s = 0; s < 16; s++) note('pluck', tones[pat[s % 8] % L] + (s >= 8 && th.secBar % 2 ? 12 : 0), t0 + s * s16, 0, 0.11, s % 2 ? 0.35 : -0.35, th.L.arp);
    }
    if (lay(th, 'lead', (I >= 0.78 || climax) && !!LEAD[th.secKey], t0)) {
      for (const [sl, m, d] of LEAD[th.secKey]) if (Math.floor(sl / 16) === b) note('lead', m, t0 + (sl % 16) * s16, d * s16 * 0.95, 0.15, 0.1, th.L.lead);
    }
    if (lay(th, 'fx', I >= 0.6, t0)) {
      if (I >= 0.8 && b === 3) [12, 13, 14, 15].forEach((s, k) => note('tom', 60 - k * 2, t0 + s * s16, 0, 0.3, (k - 1.5) * 0.3, th.L.fx));
      if (b === 2) note('swell', 60, t0 + 2 * th.barDur - 2.0, 0, 0.16, 0, th.L.fx);
      if (climax && b === 0) note('crash', 60, t0, 0, 0.14, 0, th.L.fx);
    }
  }
  function galaxyBar(th, t0) {
    const b = th.secBar, r = th.rng, beat = th.beat;
    if (b % 4 === 0) th.prog = GAL_PROG[Math.floor(b / 4) % 2];
    const ch = CH[th.prog[b % 4]];
    lay(th, 'pad', true, t0);
    ch.p.forEach((n, k) => note('pad', n, t0, th.barDur + 0.4, 0.07, k % 2 ? 0.4 : -0.4, th.L.pad));
    if (lay(th, 'sub', true, t0) && b % 2 === 0) note('sub', ch.b + 12, t0, th.barDur * 1.8, 0.16, 0, th.L.sub);
    lay(th, 'bell', true, t0);
    const n = 2 + Math.floor(r() * 3), used = new Set();
    for (let k = 0; k < n; k++) {
      let s = Math.floor(r() * 8);
      while (used.has(s)) s = (s + 3) % 8;
      used.add(s);
      note('bell', ch.p[Math.floor(r() * ch.p.length)] + (r() < 0.6 ? 24 : 12), t0 + s * beat / 2, 0, 0.08 + r() * 0.07, (r() - 0.5) * 1.3, th.L.bell);
    }
    if (lay(th, 'fx', true, t0) && b % 6 === 5) note('swell', 60, t0 + th.barDur - 2.0, 0, 0.07, 0, th.L.fx);
  }
  const WRITE = { base: baseBar, raid: raidBar, galaxy: galaxyBar, defense: raidBar };
  M.musicTick = function () {
    const th = M.theme;
    if (!th || th.ended) return;
    // a theme starts as soon as each instrument has either its recordings or its synth; the choice is renewed every fourth bar
    if (MUS && th.bar % 4 === 0 && th.next <= M.now() + 0.3) { if (!th.bar && MUS.waiting(th.D.need, th.key)) return; th.smp = MUS.latch(th.D.need, th.key); }
    const lack = th.D.need.filter(ins => !(th.smp && th.smp.has(ins)) && !insNames(ins).every(isReady));
    if (lack.length) { warm(lack.flatMap(insNames)); return; }
    const t = M.now();
    if (th.next < t + 0.02) th.next = t + 0.06;
    let guard = 0;
    while (th.next < t + 0.3 && guard++ < 4) {
      th.vs = th.vs.filter(v => v.t > t);
      writing = th;
      try { WRITE[th.key](th, th.next); } finally { writing = null; }
      th.next += th.barDur; th.bar++; th.secBar++;
    }
  };
  // Victory and defeat: short motifs. After a raid the raid track stops for them; anywhere else (a claim or a colony on
  // the Star Chart) the music dips under them, and they come in its key: E for the raid, D for the base, C for the chart.
  const TONAL = { brass: 1, bass: 1, sub: 1, bell: 1 };
  M.motif = function (kind) {
    const t = M.now() + 0.08;
    if (t - M.motifAt < 4) return;
    M.motifAt = t;
    const at = M.theme && !M.theme.ended ? M.theme.key : M.mood, key = at === 'defense' ? 'raid' : at, tr = key === 'base' ? -2 : key === 'galaxy' ? -4 : 0;
    if (M.theme && M.theme.key === 'raid') fadeTheme(M.theme, 0.6);
    else if (M.theme) M.duck(0.35, kind === 'win' ? 1.6 : 2.4);
    if (!M.music || (!(MUS && MUS.ready('brass', 'sting')) && !insNames('brass').every(isReady))) { M.cue(kind === 'win' ? 'result_win' : 'result_lose'); return; }
    if (!M.sting) { M.sting = E.G(0.9); M.sting.connect(E.mus); }
    const n = (ins, m, dt, dur, vel, pan) => note(ins, m + (TONAL[ins] ? tr : 0), t + dt, dur, vel, pan || 0, M.sting);
    if (kind === 'win') {
      n('snare', 60, 0, 0, 0.12); n('snare', 60, 0.16, 0, 0.16);
      n('brass', 59, 0, 0.13, 0.28, -0.2); n('brass', 64, 0, 0.13, 0.28, 0.2);
      n('brass', 61, 0.16, 0.13, 0.28, -0.2); n('brass', 66, 0.16, 0.13, 0.28, 0.2);
      [64, 68, 71, 76].forEach((m, k) => n('brass', m, 0.32, 1.5, 0.26, (k - 1.5) * 0.2));
      n('bass', 40, 0.32, 1.4, 0.45); n('sub', 40, 0.32, 1.6, 0.35);
      [76, 80, 83, 88].forEach((m, k) => n('bell', m, 0.32 + k * 0.11, 0, 0.16, k % 2 ? 0.35 : -0.35));
      n('tom', 55, 0.32, 0, 0.45); n('kick', 60, 0.32, 0, 0.45); n('crash', 60, 0.32, 0, 0.2);
    } else {
      n('brass', 55, 0, 0.5, 0.24, -0.2); n('brass', 59, 0, 0.5, 0.2, 0.2);
      n('brass', 54, 0.56, 0.5, 0.24, -0.2); n('brass', 57, 0.56, 0.5, 0.2, 0.2);
      [52, 55, 59].forEach((m, k) => n('brass', m, 1.12, 1.6, 0.22, (k - 1) * 0.25));
      n('sub', 28, 1.12, 2.2, 0.4); n('bass', 28, 1.12, 1.0, 0.3);
      n('bell', 71, 1.12, 0, 0.13, 0.3); n('bell', 67, 1.5, 0, 0.11, -0.3);
      n('tom', 50, 1.12, 0, 0.45);
    }
  };
  // ---- screens
  M.setMood = function (mood) {
    if (mood === M.mood) return;
    M.mood = mood;
    setAmb(mood === 'raid' || mood === 'defense' ? 'amb_raid' : mood === 'galaxy' ? 'amb_space' : 'amb_base');
    if (mood !== 'raid') { din(0); swell(0, 0); M.uplinkTension(0); M.rs = null; }
    if (mood !== 'defense') M.df = null;
    if ((mood === 'raid' || mood === 'defense') && REC) warm(raidNames());
    if (M.music) M.startTheme(mood); else M.stopMusic();
  };
  M.setMusic = function (on) { M.music = on; if (on && M.mood) M.startTheme(M.mood); else M.stopMusic(); };
  // housekeeping, ~20 times a second
  M.tick = function () {
    if (M.ambWant && isReady(M.ambWant)) setAmb(M.ambWant);
    else if (M.amb && M.amb.buf !== bufFor(M.amb.name, 0, false)) setAmb(M.amb.name);   // its recording has come
    if (M.music) M.musicTick();
  };
  return M;
}

// ---------------------------------------------------------------- live wiring
let ctx = null, live = null, tickTimer = 0, mood = 'base', preRes = null, uiPend = null, uiOther = false, uiQueued = false, unlockAt = -1e9;
const micro = typeof queueMicrotask === 'function' ? queueMicrotask : fn => Promise.resolve().then(fn);
// R221 F12 / Codex #799 #8: Android audio focus (MainActivity calls SFX.focus).
// Explicit 'loss' / 'loss_transient' / 'denied' latches focusLost and suspends WebAudio;
// explicit 'gain' clears focusLost, restores full volume, and resumes when visible;
// 'duck' clears focusLost, drops gain to 0.33, and resumes when visible.
let duckMul = 1, focusLost = false;
function applyVols() { if (!live || !ctx) return; live.E.vols(enabled && !focusLost, volume * duckMul, musicOn && !still ? musicVol : 0, fxVol, ctx.currentTime); if (still) live.E.hushAmb(ctx.currentTime); }
// A scene in the channel can ask for real silence: music and the base's own sounds stop, the settings stay as they are
let still = false;
function setStill(on) { still = !!on; applyVols(); }
function focus(state) {
  if (state === 'loss' || state === 'loss_transient' || state === 'denied') {
    focusLost = true;
    duckMul = 1;
    applyVols();
    if (ctx) ctx.suspend().catch(() => {});
    return;
  }
  if (state === 'duck') {
    focusLost = false;
    duckMul = 0.33;
    applyVols();
    if (ctx && ctx.state === 'suspended' && enabled && !(HAS_DOC && document.hidden)) ctx.resume().catch(() => {});
    return;
  }
  if (state === 'gain') {
    focusLost = false;
    duckMul = 1;
    applyVols();
    if (ctx && ctx.state === 'suspended' && enabled && !(HAS_DOC && document.hidden)) ctx.resume().catch(() => {});
  }
}
// Codex R2 Low #9: apply any Android audio-focus state MainActivity dispatched before sfx.js loaded
if (HAS_WIN && typeof window.__snsLastAudioFocus === 'string' && window.__snsLastAudioFocus) {
  focus(window.__snsLastAudioFocus);
}
function unlock() {
  if (!enabled || !HAS_WIN) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!ctx) {
      ctx = new AC({ latencyHint: 'interactive' });
      unlockAt = wall();
      mkBufCtx = ctx;
      live = Mixer(Engine(ctx), { music: musicOn });
      applyVols();
      fetchSounds();
      warm(WARM_FIRST);
      live.setMood(mood);
      if (!REC) warm(Object.keys(DEFS));
      else {
        for (const id of ['home', 'raid', 'score']) if (packs.state(id) === 'here' || packs.state(id) === 'failed') decodePack(id);   // the others follow as they come
      }
      tickTimer = setInterval(() => { if (live && ctx.state === 'running') { try { live.tick(); meanwhile(); } catch (e) { /* audio optional */ } } }, 50);
    }
    if (ctx.state === 'suspended' && !focusLost && !(HAS_DOC && document.hidden)) { unlockAt = wall(); ctx.resume().catch(() => {}); }
  } catch (e) { /* audio optional */ }
}
if (HAS_DOC) document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (enabled && !focusLost) { applyVols(); ctx.resume().catch(() => {}); }
});
// Ready to play: running, or starting up from the tap that unlocked it (sounds queued then play as it starts)
const ready = () => enabled && live && !focusLost && !(HAS_DOC && document.hidden) && (ctx.state === 'running' || (ctx.state === 'suspended' && wall() - unlockAt < 1000));
// Interface taps: a click, tab or toast sound waits for the end of the tap's handler, and gives way to anything more
// specific the tap set off (a purchase beats a toast, which beats the click; a launch or an order beats all three).
// Purchases are sized by the share of the bank they spent.
const UI_RANK = { click: 0, tab: 0, press: 0.5, toast: 1, buy: 2, commit: 2.5, level_up: 3 };
function uiDefer(kind, arg) {
  if (uiPend && uiPend.k === 'level_up') return;   // the level that matters is the sound of this tap
  if (kind === 'buy' && uiPend && uiPend.k === 'commit') { uiPend.a = arg; return; }   // a level paid for is one sound (playCommit has its own coin)
  if (kind === 'buy') { if (!uiPend || uiPend.k !== 'buy' || (arg || 0) > (uiPend.a || 0)) uiPend = { k: 'buy', a: arg }; }
  else if (!uiPend || UI_RANK[kind] > UI_RANK[uiPend.k]) uiPend = { k: kind };
  if (!uiQueued) { uiQueued = true; micro(uiResolve); }
}
function uiResolve() {
  uiQueued = false;
  const p = uiPend, other = uiOther;
  uiPend = null; uiOther = false; preRes = null;
  if (!p || !ready()) return;
  if (p.k === 'buy') playBuy(p.a);
  else if (p.k === 'commit') playCommit(p.a);
  else if (!other || p.k === 'level_up') live.cue(p.k);
}
// 16 Dec 2026 (playtester: "make the sound when you make hauler repeat the escalation"): every buy pressed again within 1.2 s of the
// last one steps the pitch up one semitone, up to 8 steps; 1.2 s idle and the run starts over. The volume depends on the size of the
// purchase only, never on the run.
const BUY_RUN_MAX = 8, BUY_RUN_WINDOW = 1.2;
const buyStep = (run, dt) => dt < BUY_RUN_WINDOW ? Math.min((run | 0) + 1, BUY_RUN_MAX) : 0;
function buyCue(run, size) {
  const semi = Math.min(Math.max(run | 0, 0), BUY_RUN_MAX) - Math.round(size * 12);
  return { rate: Math.pow(2, semi / 12), g: 0.8 + 0.4 * size };
}
function playBuy(f) {
  const t = live.now(), dt = t - live.buyAt;
  if (dt < 0.065) { live.buyRun = buyStep(live.buyRun, dt); return; }   // rapid buys: rate-limited, the run still climbs
  live.buyRun = buyStep(live.buyRun, dt);
  live.buyAt = t;
  const size = clamp(Math.log10(Math.max(f || 0.01, 0.001) * 100) / 2, 0, 1);   // 1% of the bank -> 0, 10% -> 0.5, all of it -> 1
  const c = buyCue(live.buyRun, size);
  live.cue('buy', c);
  if (size > 0.6) live.cue('buy2', { rate: c.rate / 2, g: 0.6 * size });   // a low octave under a big buy
}
function playCommit(f) {
  const size = clamp(Math.log10(Math.max(f || 0.1, 0.001) * 100) / 2, 0, 1);
  live.cue('commit', { g: 0.85 + 0.3 * size });
  later(() => { if (ready()) live.cue('commit_latch'); }, 70);
  later(() => { if (ready()) live.cue('buy2', { rate: Math.pow(2, -Math.round(size * 7) / 12), g: 0.45 + 0.2 * size }); }, 130);
}
function snapRes(S) {
  const r = S && S.res;
  if (!r || typeof r !== 'object') return null;
  const o = {};
  for (const k in r) if (typeof r[k] === 'number' && r[k] > 0) o[k] = r[k];
  return o;
}
// ui.js: SFX.play('click', S) before an action and SFX.spent(S) after it
function spent(S) {
  if (!preRes || !S || !S.res) return;
  let f = 0;
  for (const k in preRes) { const now = S.res[k]; if (typeof now === 'number' && now < preRes[k]) f = Math.max(f, (preRes[k] - now) / preRes[k]); }
  preRes = null;
  if (f > 0.00005) { touchCue('buy', f); if (ready()) uiDefer('buy', f); }
}
// Vibration (touch.js) hears every interface cue first: a phone with the sound off still ticks
function touchCue(cue, arg) { if (HAS_WIN && window.SNSTouch) try { window.SNSTouch.cue(cue, arg); } catch (e) { /* vibration optional */ } }
function play(cue, arg) {
  touchCue(cue, arg);
  if ((cue === 'click' || cue === 'tab' || cue === 'press') && arg && typeof arg === 'object' && arg.res) preRes = snapRes(arg);
  if (!ready()) return;
  try {
    if (cue === 'click' || cue === 'tab' || cue === 'press') { uiDefer(cue); return; }
    if (cue === 'toast' || cue === 'level_up' || cue === 'commit') { uiDefer(cue); return; }
    if (cue === 'buy') { uiDefer('buy', typeof arg === 'number' ? arg : 0.03); return; }
    if (uiQueued) uiOther = true;
    switch (cue) {
      case 'victory': live.motif('win'); return;
      case 'defeat': live.motif('lose'); return;
      case 'milestone':
        // in a raid the firewall's fall, a cracked plating and a new stage have their own stings: the feed's chime for
        // the same moment waits a beat and steps aside
        if (live.mood === 'raid') { later(() => { if (!live.recent('firewall', 1.2) && !live.recent('shatter', 1.2) && !live.recent('stage', 1.2)) live.cue('milestone'); }, 120); return; }
        live.cue('milestone'); return;
      case 'sweep_warn': if (live.mood === 'raid' && live.recent('resp_print', 1.5)) return; live.cue('sweep_warn'); return;
      case 'result_win': case 'result_lose': if (live.now() - live.motifAt < 4) return; live.cue(cue); return;
      case 'uplink': live.cue('uplink', { rate: Math.pow(2, ((arg || 1) - 1) * 4 / 12) }); return;   // each quarter a major third higher
      case 'loot_in': live.cue('loot_in', { rate: Math.pow(2, LOOT_STEP[Math.min(LOOT_STEP.length - 1, arg | 0)] / 12) }); return;   // each chip a tone higher
      case 'talk': live.cue('talk'); return;   // Caret: any of its six contours, never the same one twice running
      case 'troop_run': live.cue('steps', { vi: arg > 9 ? 2 : arg > 5 ? 1 : 0 }); return;
      case 'collapse': live.cue(arg && arg.r >= 2.1 ? 'collapse_b' : 'collapse_m', arg && arg.x != null ? { x: arg.x, z: arg.y } : null); return;
      case 'shot': live.cue('gun_b'); return;
      case 'hit': live.cue('ping'); return;
      case 'blast': live.cue('boom_s'); return;
      case 'spike': live.cue('bc_spike'); return;
      case 'dropship_launch': live.cue('drop_go'); return;
      case 'coalition_strike': live.cue('coalition_strike'); return;
      default: live.cue(cue);
    }
  } catch (e) { /* audio optional */ }
}
const LOOT_STEP = [-5, -3, -1, 0, 2, 4, 6, 7];
// An order's chirp (sfx_comms.js) asks for the lane first: false while an alert or a lost squad is speaking
function speak(name, secs) {
  if (!ready()) return true;
  const ok = live.speak(name, secs || 0.2);
  if (ok && uiQueued) uiOther = true;   // the chirp is the sound of this tap, not the click as well
  return ok;
}
// A sound that exists only as a recording (sfx_comms.js, comms.js, world3d.js). true: it plays; false: something more urgent is speaking or
// it was just played; null: no recording here, the caller does what it did before
function recorded(name, o) {
  if (!REC || !ready() || !CUES[name]) return null;
  if (!isReady(CUES[name].b || name)) { warm([CUES[name].b || name]); return null; }
  if (uiQueued) uiOther = true;
  try { return !!live.cue(name, o || null); } catch (e) { return null; }
}
// The syllables of a speaker (comms.js): ask for them; one of them, or null; is one still on its way?
const syllables = {
  ask(name, n) { if (REC && enabled) for (let i = 0; i < n; i++) if (!voiceBufs.has('voice_' + name + '#' + i) && REC.has('voice_' + name, i)) REC.load('voice_' + name, i); },
  get: (name, vi) => voiceBufs.get('voice_' + name + '#' + vi) || null,
  coming: (name, vi) => !!REC && REC.coming('voice_' + name, vi),
};
function later(fn, ms) { setTimeout(() => { if (ready()) try { fn(); } catch (e) { /* audio optional */ } }, ms); }
function raidFrame(R, camera, dt) { if (ready()) try { live.raidFrame(R, camera, dt); } catch (e) { /* audio optional */ } }
function baseFrame(s, camera, dt) { if (ready()) try { live.baseFrame(s, camera, dt); } catch (e) { /* audio optional */ } }
function defenseFrame(bd, camera, dt) { if (ready()) try { live.defenseFrame(bd, camera, dt); } catch (e) { /* audio optional */ } }
function world(name, x, z) { if (ready()) try { live.world(name, x, z); } catch (e) { /* audio optional */ } }
// the order chirps (sfx_comms.js) play through this mix, so the volume sliders and the limiter apply to them too
function output() { return ctx && live ? { ctx, node: live.E.ui, duck: live.duck } : null; }
function uplinkTension(pct) { if (ready() && live && live.uplinkTension) try { live.uplinkTension(pct); } catch (e) { /* audio optional */ } }
function setEnabled(on) {
  enabled = !!on;
  lsSet(KEY.on, enabled ? 'on' : 'off');
  if (enabled) unlock();
  if (!ctx) return;
  applyVols();
  if (enabled && !(HAS_DOC && document.hidden)) ctx.resume().catch(() => {});
  else if (!enabled) setTimeout(() => { if (!enabled && ctx) ctx.suspend().catch(() => {}); }, 200);   // silent: no audio work at all
}
function setMusicEnabled(on) {
  musicOn = !!on;
  lsSet(KEY.mus, musicOn ? 'on' : 'off');
  if (musicOn && enabled) unlock();
  if (live) { live.setMusic(musicOn); applyVols(); }
}
let idleT = 0;
function releaseRaid() { if (REC && mood !== 'raid' && mood !== 'defense') for (const n of raidNames()) if (!WARM_FIRST.includes(n)) bufs.delete(n); }
function setMood(m) {
  if (!THEME[m]) return;
  const was = mood;
  mood = m;
  if (live) live.setMood(m);
  if (m === 'raid' || m === 'defense') clearTimeout(idleT);
  else if (was === 'raid' || was === 'defense') { clearTimeout(idleT); idleT = setTimeout(releaseRaid, 20000); }   // the result's tails ring out first
}
const vol01 = v => clamp(Number(v) || 0, 0, 1);
function setVolume(v) { volume = vol01(v); lsSet(KEY.vol, String(volume)); applyVols(); }
function setMusicVolume(v) { musicVol = vol01(v); lsSet(KEY.mvol, String(musicVol)); applyVols(); }
function setFxVolume(v) { fxVol = vol01(v); lsSet(KEY.svol, String(fxVol)); applyVols(); }

// ---------------------------------------------------------------- QA (tests and the headless kit; nothing calls these in play)
function analyse(buf, from, to) {
  const sr = buf.sampleRate, n = to ? Math.min(buf.length, Math.ceil(to * sr)) : buf.length, s0 = Math.floor((from || 0) * sr);
  const chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  let peak = 0, sum = 0, clip = 0, hot = 0;
  const W = Math.round(0.4 * sr);
  let acc = 0, bestW = 0;
  const hf = new Flt('hp', 4000, 0.707, sr);
  let hfSum = 0;
  const win = new Float64Array(n);
  for (let i = s0; i < n; i++) {
    let m = 0;
    for (const d of chans) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) peak = a; if (a >= 0.999) clip++; if (a >= 0.8) hot++; m += d[i] * d[i]; }
    m /= chans.length; sum += m; win[i] = m;
    acc += m; if (i - s0 >= W) acc -= win[i - W];
    if (acc > bestW) bestW = acc;
    const h = hf.run(chans[0][i]); hfSum += h * h;
  }
  const len = Math.max(1, n - s0), db = x => +(10 * Math.log10(x + 1e-12)).toFixed(1);
  return { seconds: +(len / sr).toFixed(1), peak: +peak.toFixed(3), peakDb: +(20 * Math.log10(peak + 1e-9)).toFixed(1), rmsDb: db(sum / len), rms400Db: db(bestW / W),
    over4kShareDb: db(hfSum / Math.max(1e-12, sum)), clippedSamples: clip, samplesOver0p8: hot };
}
// Run fn(t0, t1) over consecutive ~0.25 s slices in lockstep with an offline render (suspend/resume), so the graph only
// holds the voices of the moment, as it does live (building a whole raid's voices up front makes the render crawl)
function renderStepped(oac, secs, fn) {
  const q = 128 / oac.sampleRate, slice = q * Math.max(1, Math.round(0.25 / q));
  fn(0, slice);
  for (let i = 1; i * slice < secs; i++) {
    const a = i * slice;
    oac.suspend(a).then(() => { try { fn(a, a + slice); } catch (e) { if (typeof console !== 'undefined') console.error(e); } oac.resume(); });
  }
  return oac.startRendering();
}
// 16-bit PCM WAV of a rendered buffer, base64 (so a headless check can save a clip someone can listen to)
function wavB64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, data = [];
  for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  const bytes = new Uint8Array(44 + n * ch * 2), dv = new DataView(bytes.buffer);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) bytes[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, Math.round(clamp(data[c][i], -1, 1) * 32767), true); o += 2; }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const QA = {
  get live() { return live; },
  defs: () => Object.keys(DEFS),
  renderRaw(name, vi) { const d = DEFS[name]; if (!d) return null; const j = new Job(d, name, vi || 0); j.step(Infinity); return { data: j.out, sr: j.sr }; },
  levels() {   // every sound: length, peak and loudness as rendered
    const out = {};
    for (const k in DEFS) { const d = DEFS[k], j = new Job(d, k, 0); j.step(Infinity); let pk = 0; for (const v of j.out) pk = Math.max(pk, Math.abs(v)); out[k] = { s: +(j.out.length / j.sr).toFixed(2), peak: +pk.toFixed(3), loud: +loud(j.out, j.sr).toFixed(1) }; }
    return out;
  },
  stats() {
    if (!live) return null;
    const s = live.stats;
    return { state: ctx.state, sampleRate: ctx.sampleRate, mood: live.mood, theme: live.theme && live.theme.key, intensity: +live.I.toFixed(2), climax: live.climax,
      voicesNow: live.voices.length, peakVoices: s.peak, peakUiVoices: s.peakUi, avgVoices: s.frames ? +(s.sumVoices / s.frames).toFixed(1) : 0,
      started: s.started, stolen: s.stolen, dropped: s.dropped, cooled: s.cooled, tooQuiet: s.quiet, notes: s.notes, nodesMade: live.E.n,
      raidFrames: s.frames, cpuMsTotal: +s.cpuMs.toFixed(1), cpuMsPerFrame: s.frames ? +(s.cpuMs / s.frames).toFixed(3) : 0, renderMs: +renderMs.toFixed(0),
      buffers: bufs.size, decodedMB: +([...bufs.values()].flat(2).concat([...voiceBufs.values()], MUS ? Object.values(MUS.buffers) : []).reduce((a, b) => a + (b && b.numberOfChannels ? b.length * b.numberOfChannels * 4 : 0), 0) / 1048576).toFixed(1), rendered: renderedN, pending: pend.size, worker: worker ? 'on' : worker === false ? 'off (idle-time slices)' : 'not started',
      warmQueue: warmQ.length, cues: s.cues,
      recorded: REC ? { decoded: recordedN, instruments: MUS.loaded, missing: REC.missing.concat(MUS.missing), madeMeanwhile: [...madeHere], packs: Object.fromEntries(Object.keys(window.SNS_SOUND_INDEX.packs).map(k => [k, packs.state(k)])), phone: LEAN } : null };
  },
  // everything recorded, decoded and in place (or given up): for renders offline and for the checks
  async allRecorded(ms) {
    if (!REC) return null;
    const t0 = wall(), names = REC.names(), voices = names.filter(n => /^voice_/.test(n));
    warm(names.filter(n => !/^voice_/.test(n)));
    for (const n of voices) syllables.ask(n.slice(6), REC.variants(n));
    for (const k in THEME) MUS.load(THEME[k].need, k);
    loadSting();
    const busy = () => names.some(n => { for (let v = 0; v < REC.variants(n); v++) if (REC.coming(n, v)) return true; return false; }) || Object.keys(THEME).some(k => MUS.waiting(THEME[k].need, k));
    while (busy() && wall() - t0 < (ms || 60000)) await new Promise(ok => setTimeout(ok, 50));
    const out = {};
    for (const n of names) { const a = /^voice_/.test(n) ? Array.from({ length: REC.variants(n) }, (_, i) => syllables.get(n.slice(6), i)) : bufs.get(n); out[n] = a.map((b, i) => (b ? { s: +b.duration.toFixed(3), sr: b.sampleRate, kb: Math.round(b.length * b.numberOfChannels / 256), made: madeHere.has(n + '#' + i), peak: +b.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(3) } : null)); }
    return { ms: Math.round(wall() - t0), cues: out, instruments: Object.fromEntries(Object.entries(MUS.buffers).map(([k, b]) => [k, Math.round(b.length * b.numberOfChannels / 256)])), missing: REC.missing.concat(MUS.missing) };
  },
  reset() { if (live) { const s = live.stats; Object.assign(s, { started: 0, dropped: 0, stolen: 0, cooled: 0, quiet: 0, peak: 0, peakUi: 0, notes: 0, cpuMs: 0, frames: 0, sumVoices: 0, cues: Object.create(null) }); } },
  // Live meter on the output (after the clipper): peak and loudest 400 ms RMS since it started
  meter(on) {
    if (!live) return null;
    clearInterval(QA._mt);   // stop (or restart) cleanly: never leave an analyser hanging off the output
    if (QA._an) { try { live.E.tap.disconnect(QA._an); } catch (e) { /* already detached */ } QA._an = null; }
    if (on === false) { const r = QA._m; QA._m = null; return r; }
    const an = QA._an = ctx.createAnalyser(); an.fftSize = 2048; live.E.tap.connect(an);
    const d = new Float32Array(an.fftSize), m = QA._m = { peak: 0, maxRmsDb: -120, samples: 0, over: 0 };
    QA._mt = setInterval(() => {
      an.getFloatTimeDomainData(d);
      let s = 0;
      for (const v of d) { const a = Math.abs(v); if (a > m.peak) m.peak = a; if (a >= 0.999) m.over++; s += v * v; }
      m.samples++; m.maxRmsDb = Math.max(m.maxRmsDb, +(10 * Math.log10(s / d.length + 1e-12)).toFixed(1));
    }, 40);
    return m;
  },
  // Record a screen's music and bed offline. o: { mood, seconds, sr, I (number or t => number), at: [[t, (M, t) => {}]], wav }
  async offlineScene(o) {
    const secs = o.seconds || 30, sr = o.sr || 48000;
    const oac = new OfflineAudioContext(2, Math.ceil(sr * (secs + 3)), sr);
    mkBufCtx = mkBufCtx || oac;
    for (const k in DEFS) for (let v = 0; v < (DEFS[k].n || 1); v++) bufFor(k, v, true);
    let clock = 0;
    const E = Engine(oac), M = Mixer(E, { clock: () => clock, music: o.music !== false });
    E.vols(true, o.master == null ? 0.55 : o.master, o.music === false ? 0 : (o.musicVol == null ? 0.4 : o.musicVol), o.fx == null ? 0.8 : o.fx, 0);
    if (o.mood !== 'none') M.setMood(o.mood || 'base');   // 'none': no music or bed (a sound board)
    let t = 0;
    const buf = await renderStepped(oac, secs + 3, (t0, t1) => {
      for (; t < Math.min(t1, secs); t += 0.05) {
        clock = t;
        if (o.I != null) M.I = typeof o.I === 'function' ? o.I(t) : o.I;
        if (o.climax != null) M.climax = typeof o.climax === 'function' ? !!o.climax(t) : !!o.climax;
        for (const [at, fn] of (o.at || [])) if (at >= t && at < t + 0.05) fn(M, t);
        M.tick();
      }
    });
    const res = analyse(buf);
    res.notes = M.stats.notes; res.nodes = E.n;
    if (o.wav) res.wav = wavB64(buf);
    return res;
  },
  // Drive a raid in the sim with no rendering and record the whole mix offline: same cues, voice pool and music.
  // o: { S (a save holding an active raid; it is mutated, pass a copy), seconds, dt, sr, step(S, t), log }
  async offlineRaid(o) {
    const SNS = o.SNS || (HAS_WIN ? window.SNS : null);
    const secs = o.seconds || 40, dt = o.dt || 0.05, sr = o.sr || 48000, tail = 4;
    const oac = new OfflineAudioContext(2, Math.ceil(sr * (secs + tail)), sr);
    mkBufCtx = mkBufCtx || oac;
    for (const k in DEFS) for (let v = 0; v < (DEFS[k].n || 1); v++) bufFor(k, v, true);
    let clock = 0;
    const E = Engine(oac), M = Mixer(E, { clock: () => clock, music: o.music !== false });
    E.vols(true, o.master == null ? 0.55 : o.master, o.music === false ? 0 : (o.musicVol == null ? 0.4 : o.musicVol), o.fx == null ? 0.8 : o.fx, 0);
    const log = o.log ? [] : null;
    if (log) M.onCue = (name, t, g, pan) => log.push([+t.toFixed(3), name, +g.toFixed(2), +pan.toFixed(2)]);
    M.setMood('raid');
    const S = o.S;
    let maxV = 0, sumV = 0, frames = 0, endedAt = null, t = 0, done = false;
    M.raidFrame(S.raid, null, dt);
    const w0 = wall();
    const buf = await renderStepped(oac, secs + tail, (t0, t1) => {
      while (!done && t < t1 - 1e-9 && t < secs) {
        if (o.step) o.step(S, t);
        if (S.raid && S.raid.status === 'active') SNS.tickRaid(S, dt);
        t += dt; clock = t;
        if (S.raid) M.raidFrame(S.raid, null, dt);
        M.tick();
        maxV = Math.max(maxV, M.voices.length); sumV += M.voices.length; frames++;
        if (S.raid && S.raid.status !== 'active' && endedAt == null) endedAt = clock;
        if (endedAt != null && clock - endedAt > 3.5) done = true;
      }
    });
    const rendered = clock;
    const res = analyse(buf, 0, rendered + 0.5);
    res.wallSeconds = +((wall() - w0) / 1000).toFixed(1);
    res.simSeconds = +rendered.toFixed(1); res.status = S.raid && S.raid.status; res.peakVoices = maxV; res.avgVoices = +(sumV / Math.max(1, frames)).toFixed(1);
    res.started = M.stats.started; res.stolen = M.stats.stolen; res.dropped = M.stats.dropped; res.cooled = M.stats.cooled; res.notes = M.stats.notes; res.nodes = E.n;
    res.voicesPerSec = +(M.stats.started / Math.max(1, rendered)).toFixed(1);
    const req = {}; for (const k in M.stats.cues) { const c = M.stats.cues[k]; req[k] = c.req + '/' + c.play; }
    res.cues = req;
    if (log) res.log = log;
    res.cpuMsPerFrame = +(M.stats.cpuMs / Math.max(1, M.stats.frames)).toFixed(3);
    if (o.wav) res.wav = wavB64(buf);
    return res;
  },
  analyse,
  dsp: { Job, Layer, Flt, finish, loud, DEFS, SND, INS, AMB, CUES, THEME, LANE, Mixer, VOICE_MAX, VOICE_WEAK, UI_MAX },
};

return {
  buyStep, buyCue, unlock, prepare, prepareBegin, fetchSounds, recorded, syllables, focus, play, spent, speak, raidFrame, baseFrame, defenseFrame, world, output, uplinkTension, setStill, setEnabled, setMusicEnabled, setMood, setVolume, setMusicVolume, setFxVolume,
  get enabled() { return enabled; }, get musicEnabled() { return musicOn; }, get volume() { return volume; },
  get musicVolume() { return musicVol; }, get fxVolume() { return fxVol; },
  __qa: QA,
};
})();
if (typeof window !== 'undefined') window.SFX = SFX;   // world3d.js tests `window.SFX` (a top-level const is not on window)
if (typeof module !== 'undefined' && module.exports) module.exports = SFX;
