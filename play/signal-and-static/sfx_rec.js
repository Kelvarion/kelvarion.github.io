// Signal and Static: the recorded sounds (beta.58; Ruling 362 and 362-B). sfx.js asks here first and makes a sound itself only where a
// recording is missing: no line, a page opened from a file, a browser that cannot read Ogg Opus.
//
// makeSampleBank: effects, beds and the voices of the channel. makeMusicSampler: the instruments of the score.
// The recordings lie in five packs (assets/snd/*.bin, one Ogg Opus file behind the other); sfx_index.js says where each one begins.
// A pack is fetched as a whole, after the first picture of the game; a sound is decoded when it is asked for.
// The bank's level and loop points are written into the buffer, so voices, beds and loops in sfx.js work on it as on a rendered one.
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.SNSRec = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';
  const AGAIN = [2000, 6000];                              // a pack that did not come is asked for twice more, then the synth has it
  const decs = Object.create(null);
  // decodes without a tap and without a live AudioContext, and to the rate we ask for
  const decoder = rate => decs[rate] || (decs[rate] = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(1, 1, rate));
  const canDecode = () => !!(root.OfflineAudioContext || root.webkitOfflineAudioContext) && typeof root.fetch === 'function' && typeof root.AudioBuffer === 'function' && !/^file:/.test(root.location ? root.location.protocol : 'file:');

  // ---- the packs: one request each, shared by everything that asks
  function makePacks(index) {
    const P = Object.create(null);
    const get = (id, turn) => root.fetch(index.packs[id].file + '?v=' + index.packs[id].v, { credentials: 'same-origin' }).then(r => {
      if (!r.ok) throw new Error('status ' + r.status);
      return r.arrayBuffer();
    }).then(b => {
      if (b.byteLength !== index.packs[id].bytes) throw new Error('size ' + b.byteLength);
      P[id].buf = b; P[id].state = 'here'; return b;
    }).catch(e => {
      if (turn >= AGAIN.length || root.navigator && root.navigator.onLine === false && turn > 0) { P[id].state = 'failed'; throw e; }
      return new Promise(ok => setTimeout(ok, AGAIN[turn])).then(() => get(id, turn + 1));
    });
    return {
      state: id => (P[id] ? P[id].state : 'idle'),
      fetch(id) {
        if (!P[id]) { P[id] = { state: 'loading', buf: null, p: null }; P[id].p = get(id, 0); P[id].p.catch(() => { /* asked again by nobody: the synth plays */ }); }
        return P[id].p;
      },
      // the bytes of one sound (decodeAudioData takes its buffer away, so it gets a copy)
      cut: (id, from, bytes) => P[id].buf.slice(from, from + bytes),
    };
  }

  // ---- effects, beds, syllables. onReady(name, vi, buffer); onFail(name, vi): this one is not coming
  function makeSampleBank(index, packs, opt) {
    const cues = index.cues, failed = new Set(), busy = new Set(), queue = [];
    let streak = 0, at = 0, off = false;
    const take = (name, vi) => { const c = cues[name]; return c ? c[1][vi % c[1].length] : null; };
    function bake(ab, e) {
      const sr = ab.sampleRate, a = e[4] != null ? Math.round(e[4] * sr) : 0, n = e[4] != null ? Math.round((e[5] - e[4]) * sr) : ab.length;
      const out = new root.AudioBuffer({ length: Math.max(1, Math.min(n, ab.length - a)), sampleRate: sr, numberOfChannels: ab.numberOfChannels });
      for (let c = 0; c < ab.numberOfChannels; c++) {
        const d = ab.getChannelData(c).slice(a, a + out.length);
        for (let i = 0; i < d.length; i++) d[i] *= e[3];
        out.copyToChannel(d, c);
      }
      return out;
    }
    const drop = (name, vi) => { busy.delete(name + '#' + vi); failed.add(name + '#' + vi); opt.onFail(name, vi); };
    async function run() {
      if (at >= 4) return;
      const job = queue.shift();
      if (!job) return;
      at++;
      const [name, vi] = job, e = take(name, vi);
      try {
        if (off) throw new Error('not here');
        const ab = await decoder(opt.rate).decodeAudioData(packs.cut(cues[name][0], e[0], e[1])), b = bake(ab, e);
        streak = 0; busy.delete(name + '#' + vi); opt.onReady(name, vi, b);
      } catch (err) {
        if (++streak >= 6) off = true;                      // this browser cannot read them: stop asking, the synth for all
        drop(name, vi);
      }
      at--; run();
    }
    function load(name, vi) {
      const key = name + '#' + vi, e = take(name, vi);
      if (!e || failed.has(key) || busy.has(key)) return;
      busy.add(key);
      packs.fetch(cues[name][0]).then(() => { if (off) drop(name, vi); else { queue.push([name, vi]); run(); } }, () => drop(name, vi));
    }
    return {
      load, bake,
      variants: name => (cues[name] ? cues[name][1].length : 0),
      pack: name => (cues[name] ? cues[name][0] : null),
      seconds: name => (cues[name] ? Math.max(...cues[name][1].map(e => e[2])) : 0),
      has: (name, vi) => !!cues[name] && !off && packs.state(cues[name][0]) !== 'failed' && !failed.has(name + '#' + (vi % cues[name][1].length)),
      coming: (name, vi) => busy.has(name + '#' + vi),
      names: () => Object.keys(cues),
      get off() { return off; }, get missing() { return [...failed]; },
    };
  }

  // ---- the instruments of the score. The score itself is written by sfx.js, note for note as before; only the last step changes: a note
  // that used to pitch a rendered buffer pitches the nearest recorded one.
  // An instrument plays from recordings only when enough of its notes arrived: a single missing note is covered by its neighbour (never
  // more than REACH semitones away); more than that, and this one instrument stays on the synth. The choice is taken at the start of a
  // theme and every fourth bar, never inside a bar.
  function makeMusicSampler(index, packs, opt) {
    opt = opt || {};
    const REACH = 5, WAIT = opt.wait == null ? 4000 : opt.wait;   // ms the first theme waits for the recordings before it starts on the synth
    const INST = Object.create(null), DRUM = { kick: 1, snare: 1, hat: 1, shaker: 1, tom: 1, swell: 1, crash: 1 };
    for (const n in index.instruments) { const I = index.instruments[n]; INST[n] = { rate: I.rate, pack: I.pack, zones: I.zones.map(z => ({ from: z[0], bytes: z[1], midi: z[2], gain: z[3], file: z[4] })) }; }
    // How a player would take the part in each theme. use: other recording; hold/rel: seconds until the key or string is damped, db: level
    const ART = { raid: { bass: { use: 'bass_r' }, sub: { use: 'bass', db: 1 }, pluck: { hold: 0.17, rel: 0.24 } }, defense: { bass: { use: 'bass_r' }, sub: { use: 'bass', db: 1 }, pluck: { hold: 0.2, rel: 0.26 } } };
    // Hands are not a clock: late = most seconds late, vary = most dB softer or louder, weak = dB off the beat
    const HAND = { pluck: { late: 0.009, vary: 1.1, weak: 1.3 }, bell: { late: 0.012, vary: 1.2, weak: 0.6 }, pad: { late: 0.03, vary: 0.5 }, bass: { late: 0.004, vary: 0.6 }, bass_r: { late: 0.003, vary: 0.8, weak: 1.2 },
      lead: { late: 0.007, vary: 0.5 }, brass: { late: 0.008, vary: 0.5 }, kick: { late: 0.002, vary: 0.5 }, snare: { late: 0.003, vary: 0.7 }, hat: { late: 0.004, vary: 1.2 }, shaker: { late: 0.006, vary: 1.2 }, tom: { late: 0.004, vary: 0.8 } };
    const buf = Object.create(null), failed = new Set(), turn = Object.create(null), asked = Object.create(null);
    let seed = 362, streak = 0;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    async function one(z, n) {
      if (streak >= 6) { failed.add(z.file); return; }           // six in a row: no Ogg Opus here; stop asking
      try { const b = await decoder(INST[n].rate).decodeAudioData(packs.cut(INST[n].pack, z.from, z.bytes)); buf[z.file] = b; streak = 0; }
      catch (e) { failed.add(z.file); streak++; }
    }
    const part = (ins, key) => { const a = ART[key] && ART[key][ins]; return a && a.use ? a.use : ins; };
    // the instruments a theme needs, and what they turn into in it. The promise is kept when each of them has come or has failed.
    function load(need, key) {
      for (const n of new Set(need.map(i => part(i, key)))) {
        if (!INST[n] || asked[n]) continue;
        const A = asked[n] = { t0: Date.now(), state: 'loading' };
        A.p = packs.fetch(INST[n].pack).then(async () => { for (let i = 0; i < INST[n].zones.length; i += 4) await Promise.all(INST[n].zones.slice(i, i + 4).map(z => one(z, n))); A.state = 'done'; })
          .catch(() => { for (const z of INST[n].zones) failed.add(z.file); A.state = 'done'; });
      }
      return Promise.all(need.map(i => asked[part(i, key)] && asked[part(i, key)].p));
    }
    const near = (n, m) => { let b = null; for (const z of INST[n].zones) if (buf[z.file] && (!b || Math.abs(z.midi - m) < Math.abs(b.midi - m))) b = z; return b; };
    // Every pitch the part can ask for must have a recording within reach
    function ok(n) {
      if (!INST[n] || !asked[n]) return false;
      const Z = INST[n].zones;
      if (DRUM[n]) return Z.some(z => buf[z.file]);
      return Z.every(z => { const b = near(n, z.midi); return !!b && Math.abs(b.midi - z.midi) <= REACH; });
    }
    const whole = n => !!INST[n] && (asked[n] && asked[n].state === 'done' ? ok(n) : INST[n].zones.every(z => buf[z.file]));
    const real = (ins, key) => { const a = ART[key] && ART[key][ins]; return a && a.use && whole(a.use) ? a.use : ins; };
    const ready = (ins, key) => whole(real(ins, key));
    return {
      load, ready,
      get missing() { return [...failed]; }, get loaded() { return Object.keys(buf).length; }, get buffers() { return buf; },
      // true while it is still worth holding the first bar back for the recordings
      waiting: (need, key) => need.some(i => { const A = asked[part(i, key)]; return !ready(i, key) && !!A && A.state === 'loading' && Date.now() - A.t0 < WAIT; }),
      latch: (need, key) => new Set(need.filter(i => ready(i, key))),
      // The note: { buf, rate, g, dt, hold, rel, pan } or null (then the synth plays it). beat = how far into the bar, in beats
      pick(ins, midi, key, beat) {
        const n = real(ins, key);
        if (!whole(n)) return null;
        let z;
        if (DRUM[n]) { const L = INST[n].zones.filter(q => buf[q.file]); z = L[turn[n] = ((turn[n] == null ? -1 : turn[n]) + 1) % L.length]; }
        else { z = near(n, midi); const T = INST[n].zones.filter(q => q.midi === z.midi && buf[q.file]); if (T.length > 1) z = T[turn[n] = ((turn[n] || 0) + 1) % T.length]; }   // two takes: never the same one twice running
        const h = HAND[n] || {}, a = ART[key] && ART[key][ins] || {}, off = beat != null && Math.abs(beat - Math.round(beat)) > 0.1;
        const dB = (h.vary || 0) * (rnd() * 2 - 1) - (off ? h.weak || 0 : 0) + (a.db || 0);
        return { buf: buf[z.file], rate: Math.pow(2, ((DRUM[n] ? (n === 'tom' ? midi - 60 : 0) : midi - z.midi)) / 12), g: z.gain * Math.pow(10, dB / 20), dt: (h.late || 0) * rnd(), hold: a.hold, rel: a.rel,
          pan: n === 'pluck' ? Math.max(-0.4, Math.min(0.4, (midi - 74) / 34)) : null, z, n };   // the piano sits like a piano: low keys left, high keys right
      },
    };
  }

  // The next take: never the one just played (a plain random pick repeats one time in three)
  function nextVariant(last, name, n) {
    if (n < 2) return 0;
    const p = last[name] == null ? -1 : last[name];
    let v = Math.floor(Math.random() * (p < 0 ? n : n - 1));
    if (p >= 0 && v >= p) v++;
    return (last[name] = v);
  }
  return { makePacks, makeSampleBank, makeMusicSampler, nextVariant, canDecode };
});
