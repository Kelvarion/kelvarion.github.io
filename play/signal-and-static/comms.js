// Signal and Static: Channels, the communication screen (F16, 24 Dec 2026).
// One speaker in a large window, their words typed out with a quiet voice, SIGNAL's answers as buttons with the exact
// effect on the right. The words are in comms_text.js and comms_text2.js (the second book), the rules in sim.js (comms*, and the diplomacy functions that
// were there before), the pictures in assets/comms/ (comms_media.js lists the files that exist), the look in comms.css.
//
// Parts: TEXT (pages, placeholders, which greeting comes next), VOICES (a babble of short sounds for each speaker, recorded or, where the
// recordings do not come, made by the kit of sfx.js, and the plan that times letters and syllables together), SCREEN (the window, the typing, the answers), SCENES (first words, hub, request,
// treaty, move, gifts and envoy, topics, questions, goodbye), and the DOORS (matters that wait, the card, the small line).
// ui.js hands over what it owns through init(api) and calls frame() instead of the 3D world while a channel is open.
// A new speaker is one entry in comms_text.js, one in VOICES, and four media files.
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.SNSComms = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';
  const HAS_DOC = typeof document !== 'undefined';
  const press = () => (HAS_DOC && document.documentElement.classList && !document.documentElement.classList.contains('is-touch') ? 'Click' : 'Tap');
  const words = () => root.SNS_COMMS_TEXT;
  const cast = () => root.SNS_CREW_TEXT;
  const media = fid => { const M = root.SNS_COMMS_MEDIA; return (M && M.files && M.files[fid]) || {}; };
  const FIDS = ['mycelia', 'archon', 'abyssal', 'null', 'vex', 'static'];
  const LISTENERS = ['mycelia', 'archon', 'abyssal'];     // the three who can be moved by words
  // the four of the colony (crew_text.js): no relation, no treaty, a quiet line in their place
  const CREW = {
    wren: { short: 'Wren', color: '#5eead4', line: 'Calling from your base' }, pike: { short: 'Pike', color: '#fb923c', line: 'Drop bay' },
    doc: { short: 'Doc', color: '#fde68a', line: 'Infirmary' }, brandt: { short: 'Brandt', color: '#cbd5e1', line: 'Stores' },
    caret: { short: 'Caret', color: '#22d3ee', line: 'Inside your own system' },
  };
  const CREW_IDS = Object.keys(CREW), isCrew = f => !!CREW[f] && !!cast();
  // the six you can call from the base (1.0.10): the crew, Caret, and STATIC's carrier, intercepted. STATIC stays a faction
  // in the rules; here it also has a tree of things to say (crew_text.js people.static), before and after the far map opens.
  const CHANNELS = [...CREW_IDS, 'static'];
  const BAND_AT = { neutral: [0, 'Neutral'], cordial: [25, 'Cordial'], trusted: [60, 'Trusted'], allied: [90, 'Allied'] };
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================================================================ TEXT
  // "main | second voice"; what stands wholly in round brackets is what happens, not speech: a page, or the beat after the bar
  const isAct = t => /^\([^()]*\)$/.test(t);
  // Two marks for the pace, never shown: ~a stretch at half speed~ and ^ a hold of half a second (^^ a whole one). One or two
  // lines for each speaker at most, where the meaning asks for it.
  function marks(t) {
    let text = '', from = -1; const slow = [], hold = [];
    for (const c of t) {
      if (c === '~') { if (from < 0) from = text.length; else { slow.push([from, text.length]); from = -1; } }
      else if (c === '^') { const h = hold[hold.length - 1]; if (h && h[0] === text.length) h[1] = Math.min(1, h[1] + 0.5); else hold.push([text.length, 0.5]); }
      else text += c;
    }
    return { text, slow, hold };
  }
  // One sentence, one line (the Founder, 25 Dec 2026): every sentence of a page begins on a line of its own, the very short
  // ones too, and a line breaks nowhere else unless large text makes it. lineStarts says where each line begins; the text
  // is not changed. "..." is a breath inside a sentence, not its end.
  function lineStarts(t) {
    const at = [0], end = /([.?!]+)['"\u2019\u201d)\]]* +(?=(?:\.\.\.)?['"\u2018\u201c(]?[A-Z0-9])/g;
    for (let m; (m = end.exec(t));) if (!/^\.{2,}$/.test(m[1])) at.push(m.index + m[0].length);
    return at;
  }
  // [from, to] of each line; the space between two lines stays with the first, so the text reads the same as ever
  const lineSpans = (t, at) => (at || lineStarts(t)).map((a, k, all) => [a, k + 1 < all.length ? all[k + 1] : t.length]);
  const linesHtml = t => lineSpans(t).map(([a, b]) => `<span class="cm-ln">${esc(t.slice(a, b))}</span>`).join('');
  function splitPage(page) {
    const i = page.indexOf('|'), m = marks((i < 0 ? page : page.slice(0, i)).trim()), under = i < 0 ? '' : marks(page.slice(i + 1).trim()).text;
    return { main: m.text, under, uact: isAct(under), act: isAct(m.text), slow: m.slow, hold: m.hold, lines: lineStarts(m.text) };
  }
  const fill = (t, vars) => t.replace(/\{(world|time|treaty)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m));
  const pagesOf = (alt, vars) => (Array.isArray(alt) ? alt : [alt]).filter(p => typeof p === 'string').map(p => fill(p, vars));
  // the next alternative of a pool; every one is used before the first returns (counted in the save)
  function fromPool(SNS, S, key, pool, vars) {
    if (!pool || !pool.length) return null;
    return pagesOf(pool[SNS.commsPick(S, key, pool.length)], vars);
  }
  const bandKey = (SNS, E) => E.treaty >= 3 ? 'federated' : SNS.relationBand(E.rel).toLowerCase();
  // the pool for a band; a speaker with fewer moods answers from the nearest one below
  function bandPool(g, key) {
    const order = ['hostile', 'wary', 'neutral', 'cordial', 'trusted', 'allied', 'federated'];
    for (let i = order.indexOf(key); i >= 0; i--) if (g[order[i]] && g[order[i]].length) return order[i];
    return order.find(k => g[k] && g[k].length) || null;
  }
  // Which greeting opens this call. Something that happened comes before the mood; a state that lasts (a dormant treaty, a
  // siege) is named once, not at every call. Returns { key, vars, state }.
  function greetKey(SNS, S, fid) {
    const g = words()[fid].greet, G = SNS.ensureGalaxy(S), E = G.empires[fid], L = SNS.commsState(S).last[fid] || {}, N = SNS.commsNews(S, fid);
    const name = id => (G.worlds[id] && G.worlds[id].name) || 'that world';
    const why = re => { for (const h of N.hist) { const m = re.exec(String(h.why).replace(/ \(at cap\)$/, '')); if (m) return m; } return null; };
    // the smaller news come at every second call at most, so that the mood of the day keeps its turn
    const TU = SNS.COMMS_TUNE, turn = (SNS.commsState(S).calls[fid] || 0) % 2 === 0, dark = Object.values(G.worlds).find(w => w.owned && w.dark > 0);
    const siege = () => { if (S.siege) add('siege', null, 'siege:' + Math.round(S.siege.postedT || 0)); };
    const quietNews = () => { if (N.gap >= TU.long) add('long'); if (turn && N.lost > 0) add('lost'); };
    const soon = () => { if (N.gap >= 0 && N.gap < TU.soon) add('soon', null, 'soon:' + Math.floor((S.t || 0) / TU.soonOnce)); };
    const c = [], add = (key, vars, state) => { const p = key.split('.').reduce((o, k) => o && o[k], g); if (p && p.length && (!state || !(L.ks || [L.k]).includes(state))) c.push({ key, vars: vars || {}, state: state || null }); };
    let m;
    if (LISTENERS.includes(fid)) {
      if ((m = why(/^(?:You raided|Razed living world) (.+)$/))) add('betrayed', { world: m[1] });
      if (SNS.renewDue(E)) add('renew', null, 'renew:' + (S.rollbacks || 0));
      if (why(/^Request: /)) add('thanks');
      if (N.treaty > N.treatyWas) add(['', 'pact', 'accord', 'federation'][N.treaty]);
      if ((m = why(/^You let them (?:bloom into|seal|hush) (.+)$/))) add('allowed', { world: m[1] });
      if ((m = why(/^You denied them (.+)$/))) add('denied', { world: m[1] });
      if ((m = why(/^Spared living world (.+)$/))) add('spared', { world: m[1] });
      if (why(/^(?:Decoded|Surveyed) /)) add('heard');
      if (why(/^Request expired/)) add('expired');
      if (why(/^Declined: /)) add('declined');
      if ((m = why(/^You signed a .+ with the (\w+)$/))) { const r = Object.keys(SNS.FACTION_SHORT).find(k => SNS.FACTION_SHORT[k] === m[1]); if (r) add('rival.' + r); }
      if (dark) add('dark', { world: dark.name }, 'dark:' + dark.id);
      siege(); quietNews();
      if (turn && N.freed > 0) add('bases');
      if (turn && G.envoys.some(v => v.at === fid && !(v.cd > 0))) add('envoy', null, 'envoy:' + (E.treaty || 0));
      soon();
    } else if (fid === 'null') {
      const I = E && !E.broken && E.intent, d = dark;
      if (I && SNS.intentHitsYou(S, 'null')) add('move', { world: name(I.target) }, 'move:' + I.target);
      if (d) add('dark', { world: d.name }, 'dark:' + d.id);
      quietNews(); soon();
    } else if (fid === 'vex') {
      const w = Object.values(G.worlds).find(x => x.infestedBy === 'vex');
      if (N.cleared.length) add('cleared');
      if (w) add('nest', { world: w.name }, 'nest:' + w.id);
      siege(); quietNews(); soon();
    } else if (fid === 'static') {
      if (S.siege) add('siege', null, 'siege:' + Math.round(S.siege.postedT || 0));
      if (N.freed > 0) add('freed');
      const sev = SNS.sevWay && SNS.sevWay(S);             // after The Severance: named once
      if (sev && !SNS.commsState(S).used['static.greet.sev_' + sev]) add('sev_' + sev);
      if (SNS.frontierOpen(S) && !SNS.commsState(S).used['static.greet.lien']) add('lien');
      quietNews(); soon();
    }
    if (c.length) return c[0];
    return { key: bandPool(g, E && fid !== 'static' && fid !== 'vex' ? bandKey(SNS, E) : 'hostile'), vars: {}, state: null };
  }
  function greeting(SNS, S, fid) {
    const k = greetKey(SNS, S, fid), pool = k.key.split('.').reduce((o, x) => o && o[x], words()[fid].greet);
    return { key: k.key, state: k.state, pages: fromPool(SNS, S, `${fid}.greet.${k.key}`, pool, k.vars) };
  }

  // ================================================================ VOICES
  // Each voice: cps = letters a second, per = letters to a syllable, step = seconds before the next one may start, then a
  // recipe for the sound kit of sfx.js (n variants, len seconds, db loudness, gen -> layers). A sound ends inside its own step, so
  // the next one never cuts it off; only the two with `over` (glass and choir) ring into each other. dur = how long it is heard. Interface clicks are -33 on
  // that loudness scale; these sit clearly under them, and over the music, which steps back while somebody speaks. Numbers: PRINT=1 node tests/comms_test.cjs.
  const pent = [0, 2, 4, 7, 9];                            // a five-note scale, in semitones
  const st = n => Math.pow(2, n / 12);
  const VOICES = {
    mycelia: { cps: 32, per: [3, 4], step: 0.13, n: 6, len: 0.112, db: -37, gen: (r, j, vi) => {   // three hummed vowels, a little apart
      const f = 165 * st([0, 3, 5, 7, 3, -2][vi % 6]), L = [];
      [[0, 1, 1], [0.012, 1.189, 0.6], [0.022, 0.749, 0.7]].forEach(([at, m, lvl], k) => {
        const f0 = f * m * (1 + 0.012 * (r() - 0.5));
        L.push({ src: 'saw', at, f: f0, f1: f0 * (vi % 2 ? 1.04 : 0.97), sw: 0.08, a: 0.022, hold: 0.02, d: 0.015, lvl: 0.34 * lvl, lp: [620, 480, 760][(vi + k) % 3], q: 1.6, len: 0.09, vib: [5.5, 0.01] },
          { src: 'sin', at, f: f0 * 2, a: 0.024, hold: 0.016, d: 0.015, lvl: 0.16 * lvl, len: 0.09 });
      });
      return L; } },
    archon: { cps: 30, per: [4, 4], step: 0.15, over: true, n: 5, len: 0.34, dur: 0.17, db: -39, gen: (r, j, vi) => {    // struck glass, five notes
      const f = 988 * st(pent[vi % 5]);
      return [{ src: 'sin', f, a: 0.0012, d: 0.075, lvl: 0.7 }, { src: 'sin', f: f * 2.76, a: 0.0008, d: 0.018, lvl: 0.1 }, { src: 'noise', a: 0.0004, d: 0.003, lvl: 0.06, bp: 5200, q: 1 }]; } },
    abyssal: { cps: 24, per: [10, 13], step: 0.5, over: true, fade: 0.16, n: 4, len: 1.1, dur: 0.75, db: -36, gen: (r, j, vi) => {   // two slow glides a fifth apart
      const f = [98, 110, 123.5, 92.5][vi % 4], g = vi % 2 ? 0.89 : 1.12;
      return [
        { src: 'sin', f, f1: f * g, sw: 0.7, a: 0.12, hold: 0.12, d: 0.24, lvl: 0.55 },
        { src: 'sin', at: 0.06, f: f * 1.5, f1: f * 1.5 * g, sw: 0.7, a: 0.14, hold: 0.1, d: 0.24, lvl: 0.36 },
        { src: 'sin', f: f * 2, f1: f * 2 * g, sw: 0.7, a: 0.12, hold: 0.1, d: 0.2, lvl: 0.3 },
        { src: 'sin', at: 0.06, f: f * 3, f1: f * 3 * g, sw: 0.7, a: 0.14, hold: 0.06, d: 0.18, lvl: 0.13 }]; } },
    null: { cps: 30, per: [3, 5], step: 0.12, rest: 0.3, n: 3, len: 0.06, db: -39, back: 'click' },   // the player's own click, backwards, with gaps; its end, where the peak sits, fades
    vex: { cps: 34, per: [3, 5], step: 0.16, n: 6, len: 0.1, db: -39.5, bed: 'vex_bed', gen: (r, j, vi) => {      // dry clicks over a low growl
      const L = [], n = 2 + vi % 4;
      for (let k = 0; k < n; k++) L.push({ src: 'noise', at: 0.004 + k * (0.019 + 0.007 * r()), a: 0.0003, d: 0.0028, lvl: 0.75 - 0.1 * k, bp: 2100 + 900 * r(), q: 2.4, len: 0.02 });
      return L; } },
    vex_bed: { n: 1, len: 1.5, loop: 0.3, db: -41, gen: () => [{ src: 'saw', f: 78, a: 0.001, hold: 2, d: 1, lvl: 0.3, lp: 420, am: [27, 0.7], drive: 1.6, vib: [0.8, 0.05] }] },   // one growl, held for the whole line
    caret: { cps: 36, per: [3, 4], step: 0.11, n: 5, len: 0.096, db: -40.5, gen: (r, j, vi) => {   // clean chimes on five notes
      const f = 660 * st(pent[[0, 2, 1, 3, 2][vi % 5]]);
      return [{ src: 'sin', f, a: 0.002, d: 0.03, lvl: 0.6, len: 0.09 }, { src: 'sin', f: f * 2, a: 0.0015, d: 0.014, lvl: 0.14, len: 0.06 }]; } },
    static: { cps: 32, per: [3, 4], step: 0.13, pre: 0.42, n: 3, len: 0.112, db: -39, rate: 0.84, gen: (r, j, vi) => [   // a telephone line: one flat note, deep
      { src: 'sqr', f: 233, a: 0.006, hold: 0.045 + 0.012 * vi, d: 0.014, lvl: 0.34, lp: 3400, hp: 300, len: 0.11 },
      { src: 'sqr', f: 699, a: 0.006, hold: 0.04 + 0.012 * vi, d: 0.012, lvl: 0.12, lp: 3400, hp: 300, len: 0.11 },
      { src: 'noise', a: 0.004, hold: 0.05, d: 0.02, lvl: 0.05, lp: 3000, hp: 400, len: 0.11 }] },
    // the crew: four short voices, under the others. A soft reed on one or two vowels each.
    wren: { cps: 34, per: [3, 4], step: 0.12, n: 5, len: 0.102, db: -39.3, gen: (r, j, vi) => {      // warm, a little breath, falling at the end
      const f = 208 * st([0, 2, 4, -1, 2][vi % 5]);
      return [{ src: 'saw', f, f1: f * 0.94, sw: 0.08, a: 0.012, hold: 0.026, d: 0.018, lvl: 0.4, lp: [820, 700, 940][vi % 3], q: 1.2, len: 0.1 },
        { src: 'sin', f: f * 2, f1: f * 1.9, sw: 0.08, a: 0.012, hold: 0.02, d: 0.018, lvl: 0.2, len: 0.1 },
        { src: 'noise', a: 0.01, hold: 0.018, d: 0.02, lvl: 0.07, bp: 1700, q: 0.8, len: 0.1 }]; } },
    pike: { cps: 38, per: [2, 4], step: 0.1, n: 6, len: 0.082, db: -40, gen: (r, j, vi) => {      // higher, jumping, quick
      const f = 247 * st([0, 5, 2, 7, 4, 9][vi % 6]);
      return [{ src: 'tri', f, f1: f * (vi % 2 ? 1.12 : 0.93), sw: 0.06, a: 0.006, hold: 0.022, d: 0.014, lvl: 0.55, lp: 1700, len: 0.08 },
        { src: 'saw', f, f1: f * (vi % 2 ? 1.12 : 0.93), sw: 0.06, a: 0.006, hold: 0.018, d: 0.014, lvl: 0.16, lp: 1250, q: 1.4, len: 0.08 }]; } },
    doc: { cps: 26, per: [4, 5], step: 0.27, n: 4, len: 0.25, db: -40, gen: (r, j, vi) => {       // low, slow, soft: a long note, and the next one waits for it
      const f = 110 * st([0, -2, 2, -4][vi % 4]);
      return [{ src: 'saw', f, f1: f * 0.96, sw: 0.18, a: 0.04, hold: 0.05, d: 0.05, lvl: 0.42, lp: [520, 610][vi % 2], q: 1.1, len: 0.25 },
        { src: 'sin', f: f * 2, f1: f * 1.92, sw: 0.18, a: 0.04, hold: 0.04, d: 0.05, lvl: 0.26, len: 0.25 }]; } },
    brandt: { cps: 32, per: [3, 4], step: 0.13, n: 3, len: 0.108, db: -40, gen: (r, j, vi) => [   // dry, even: every one the same note, sinking a very little
      { src: 'saw', f: 208, f1: 201, sw: 0.07, a: 0.005, hold: 0.03 + 0.006 * vi, d: 0.02, lvl: 0.4, lp: 1050, q: 1.6, len: 0.1 },
      { src: 'sin', f: 416, f1: 402, sw: 0.07, a: 0.005, hold: 0.025, d: 0.02, lvl: 0.16, len: 0.09 }] },
    // the two tones before STATIC's first word
    static_tone: { n: 2, len: 0.16, db: -39, gen: (r, j, vi) => [{ src: 'sin', f: vi ? 1400 : 950, a: 0.006, hold: 0.085, d: 0.012, lvl: 0.5, lp: 3400, hp: 300, len: 0.14 }] },
  };
  // One variant as samples, through sfx.js's own kit (the same renderer and loudness rule as every other sound)
  function renderVoice(SFX, name, vi) {
    const D = SFX && SFX.__qa && SFX.__qa.dsp, V = VOICES[name];
    if (!D || !V) return null;
    if (V.back) {
      const base = D.DEFS[V.back], job = new D.Job(Object.assign({}, base, { db: V.db }), V.back, vi % (base.n || 1));
      job.step(Infinity);
      const d = job.out.slice().reverse(), n = Math.round(0.016 * job.sr);
      for (let i = 0; i < n; i++) d[d.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n);
      const g = Math.pow(10, (V.db - D.loud(d, job.sr)) / 20); for (let i = 0; i < d.length; i++) d[i] *= g;
      return { data: d, sr: job.sr };
    }
    const job = new D.Job({ n: 1, len: V.len, db: V.db, loop: V.loop, gen: (r, j) => V.gen(r, j, vi) }, 'cm_' + name, vi);
    job.step(Infinity);
    return { data: job.out, sr: job.sr };
  }
  // When each letter shows and each syllable starts. The screen plays this plan and the offline check renders the same one.
  // o: { first: the first page of a call, silent: no voice (what happens is not spoken), slow, hold: the marks of the page,
  // lines: where its lines begin (a short breath before each) }.
  // The last syllable is over when the last letter stands, so that nothing has to be cut off there.
  function planSpeech(fid, text, o) {
    o = o || {};
    const V = VOICES[fid] || VOICES.static, at = new Float32Array(text.length), syl = [];
    let seed = 7; for (let i = 0; i < text.length; i++) seed = (Math.imul(seed, 31) + text.charCodeAt(i)) >>> 0;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let t = 0, letters = 0, need = 0, free = 0, last = -1;
    if (!o.silent && o.first && V.pre) { syl.push({ t: 0, v: fid + '_tone', vi: 0 }, { t: 0.17, v: fid + '_tone', vi: 1 }); t = V.pre; }
    const dt = 1 / (o.silent ? 42 : V.cps);
    const slow = o.slow || [], hold = o.hold || [], lines = o.lines || [], dur = V.dur || V.len;
    for (let i = 0; i < text.length; i++) {
      for (const h of hold) if (h[0] === i && i) { t += h[1]; letters = need; }
      if (i && lines.includes(i)) t += 0.06;
      at[i] = t;
      const c = text[i];
      if (/[A-Za-z0-9]/.test(c)) {
        if (!o.silent && letters >= need && t >= free) {
          letters = 0; need = V.per[0] + Math.floor(rnd() * (V.per[1] - V.per[0] + 1));
          if (!(V.rest && last >= 0 && rnd() < V.rest)) {
            let vi = Math.floor(rnd() * V.n); if (vi === last && V.n > 1) vi = (vi + 1) % V.n;
            syl.push({ t, v: fid, vi }); last = vi;
          }
          free = t + V.step;
        }
        letters++;
      }
      t += slow.some(x => i >= x[0] && i < x[1]) ? dt * 2 : dt;
      // a breath after the mark: a colon or semicolon takes longer than a comma, shorter than a full stop
      if (/[,;:]/.test(c)) { t += c === ',' ? 0.12 : 0.18; letters = need; } else if (/[.?]/.test(c) && i < text.length - 1) { t += 0.24; letters = need; }
    }
    const own = () => syl.filter(x => x.v === fid).length;
    while (own() > 1 && syl[syl.length - 1].t + dur > t) syl.pop();
    return { at, syl, end: own() ? Math.max(t, syl[syl.length - 1].t + dur) : t };
  }

  const bufs = new Map();                                  // 'name#variant' -> AudioBuffer
  let now0 = null, bed0 = null, busy = 0, cuts = 0, voiceOn = true, spoken = 0;             // the syllable sounding now; the player's own switch; a count for tests
  const lsGet = k => { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (e) { /* this session only */ } };
  voiceOn = lsGet('sns_comms_voice') !== 'off';
  // "Text speed" (Settings, Comfort): how fast a speaker's letters come. Instant shows a page whole; one short phrase of the voice still plays.
  const SPEED = { slow: 0.6, normal: 1, fast: 1.8, instant: Infinity }, PHRASE = 0.75;
  const speed = () => SPEED[lsGet('sns_textspeed')] || 1;
  // A speaker's recordings (sfx.js, SFX.syllables) fit one for one: the same names, the same number of takes, none longer than the made one.
  // A line uses them only if every one of this speaker is here, so a voice never changes halfway. mode: settled at the start of each line.
  const RECS = f => ['', '_tone', '_bed'].map(p => f + p).filter(n => VOICES[n]), mode = {};
  const recs = () => (root.SFX && root.SFX.syllables) || null;
  const everyRec = (f, ok) => RECS(f).every(n => { for (let i = 0; i < VOICES[n].n; i++) if (!ok(n, i)) return false; return true; });
  const settle = f => { const R = recs(); return (mode[f] = R && everyRec(f, (n, i) => R.get(n, i)) ? 'recorded' : 'made'); };
  let askedAt = 0, askedFor = null;
  function voiceBuf(ctx, name, vi) {
    if (mode[name.replace(/_(tone|bed)$/, '')] === 'recorded') return recs().get(name, vi);
    return madeBuf(ctx, name, vi);
  }
  function madeBuf(ctx, name, vi) {
    const key = name + '#' + vi;
    if (bufs.has(key)) return bufs.get(key);
    let b = null;
    try { const r = renderVoice(root.SFX, name, vi); if (r) { b = ctx.createBuffer(1, r.data.length, r.sr); b.copyToChannel(r.data, 0); } } catch (e) { b = null; }
    bufs.set(key, b);
    return b;
  }
  // the recordings are asked for while the window is still dark; if they are not here within a third of a second, the syllables are made,
  // one a frame, so the first words never stutter
  function warm() {
    const SFX = root.SFX, out = voiceOn && SFX && SFX.enabled && SFX.output ? SFX.output() : null;
    if (!out || !fid) return;
    const R = recs(), t = root.performance.now();
    if (R) {
      if (askedFor !== fid) { askedFor = fid; askedAt = t; for (const n of RECS(fid)) R.ask(n, VOICES[n].n); }
      if (everyRec(fid, (n, i) => R.get(n, i))) return;
      if (t - askedAt < 330 && !everyRec(fid, (n, i) => !R.coming(n, i))) return;
    }
    for (const name of [fid, fid + '_tone', fid + '_bed']) for (let i = 0; VOICES[name] && i < VOICES[name].n; i++) if (!bufs.has(name + '#' + i)) { madeBuf(out.ctx, name, i); return; }
  }
  function hush(ctx, sec) {
    if (!now0) return;
    try { const t = ctx.currentTime; now0.g.gain.cancelScheduledValues(t); now0.g.gain.setTargetAtTime(0, t, sec / 3); now0.src.stop(t + sec * 1.6); } catch (e) { /* already over */ }
    now0 = null;
  }
  function syllable(name, vi) {
    const SFX = root.SFX, out = voiceOn && SFX && SFX.enabled && SFX.output ? SFX.output() : null;
    if (!out || out.ctx.state !== 'running') return;
    const b = voiceBuf(out.ctx, name, vi);
    if (!b) return;
    if (now0 && !VOICES[name].over && out.ctx.currentTime < now0.end - 0.001) cuts++;     // must never happen; the tests read it
    hush(out.ctx, (VOICES[name].fade || 0.03));            // never two at once
    if (VOICES[name].bed) bedOn(out, VOICES[name].bed);
    const src = out.ctx.createBufferSource(), g = out.ctx.createGain(), rate = VOICES[name].rate || 1;
    src.buffer = b; src.playbackRate.value = rate; src.connect(g); g.connect(out.node); src.start(); spoken++;
    if (out.duck) out.duck(0.45, 0.6);
    const me = now0 = { src, g, end: out.ctx.currentTime + b.duration / rate };
    busy = root.performance.now() + (VOICES[name].over ? VOICES[name].step * 900 : b.duration * 1000 / rate + 12);
    src.onended = () => { try { g.disconnect(); } catch (e) { /* gone */ } if (now0 === me) now0 = null; };
  }
  // the growl under a whole line: one sound that goes round until the line is over
  function bedOn(out, name) {
    if (bed0) return;
    const b = voiceBuf(out.ctx, name, 0);
    if (!b) return;
    const src = out.ctx.createBufferSource(), g = out.ctx.createGain(), t = out.ctx.currentTime;
    src.buffer = b; src.loop = true; src.connect(g); g.connect(out.node);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.05); src.start();
    src.onended = () => { try { g.disconnect(); } catch (e) { /* gone */ } };
    bed0 = { src, g };
  }
  function bedOff(ctx) {
    if (!bed0) return;
    try { const t = ctx.currentTime; bed0.g.gain.cancelScheduledValues(t); bed0.g.gain.setTargetAtTime(0, t, 0.02); bed0.src.stop(t + 0.1); } catch (e) { /* already over */ }
    bed0 = null;
  }
  const quiet = () => { const o = root.SFX && root.SFX.output && root.SFX.output(); busy = 0; if (o) { hush(o.ctx, 0.06); bedOff(o.ctx); } else now0 = bed0 = null; };

  // ================================================================ SCREEN
  let api = null, el = null, Q = {};                       // el = #comms; Q = its parts
  let open = false, closing = 0, fid = null, scene = '', speaking = false;
  let page = null, after = null, list = [], listAt = 0, hubSig = '', heard = new Set(), youSaid = '', firstPage = true, facts = '';
  let pageAt = 0, pickAt = -1e9, phrase = null;                           // when this page began (a press meant for the answer before it does not end it); the voice under a page shown whole
  const PAGE_GUARD = 350, FRAME_MAX = 0.1;                // ms; and the most of the clock one drawn picture may take, in seconds: 2 to 4 letters
  let talkPage = 0, downAt = 0, inputAt = 0, keyed = false, waveLvl = 0, waveOn = false, tickAt = 0, giftLine = 0, moveAsked = false, notReadyShown = false, justMet = '', firstCall = false, callOpt = null;
  const ACT = { S: null };
  const SNSx = () => root.SNS;
  const G = () => SNSx().ensureGalaxy(api.S());
  const farOpen = () => !!SNSx().galaxyOpen(api.S());
  const tree = f => CHANNELS.includes(f || fid) && !!(cast() && cast().people[f || fid]);   // has a tree of things to say
  const E = f => (isCrew(f || fid) || ((f || fid) === 'static' && !farOpen()) ? null : G().empires[f || fid] || null);
  const X = f => (isCrew(f || fid) ? cast().people[f || fid] : words()[f || fid]);
  const face = f => (tree(f) ? cast().people[f || fid] : X(f));                             // the name and title on the plate
  const C = () => SNSx().commsState(api.S());
  const color = f => (isCrew(f) ? CREW[f].color : SNSx().FACTIONS[f] && SNSx().FACTIONS[f].color) || '#38bdf8';
  const short = f => (isCrew(f) ? CREW[f].short : SNSx().FACTION_SHORT[f] || f);
  const initial = f => (isCrew(f) ? short(f) : X(f).name.replace(/^The /, '')).charAt(0);
  const listens = f => LISTENERS.includes(f || fid);
  const now = () => root.performance.now();
  const sigN = {};
  const mine = k => { const p = cast().SIGNAL[k], i = sigN['crew.' + k] = ((sigN['crew.' + k] == null ? -1 : sigN['crew.' + k]) + 1) % p.length; return p[i]; };
  const sig = (k, vars) => { const p = (isCrew(fid) ? cast() : words()).SIGNAL[k], i = sigN[k] = ((sigN[k] == null ? -1 : sigN[k]) + 1) % p.length; return fill(p[i], vars); };
  const sfx = c => { if (root.SFX) root.SFX.play(c); };
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);

  function build() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'comms'; el.className = 'cm'; el.hidden = true; el.tabIndex = -1;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="cm-back" aria-hidden="true"></div>
      <button class="cm-alarm" data-cm="alarm" hidden></button>
      <div class="cm-in">
        <section class="cm-left">
          <div class="cm-view">
            <div class="cm-none" aria-hidden="true"><b></b></div>
            <div class="cm-pic" aria-hidden="true"></div><div class="cm-veil" aria-hidden="true"></div><div class="cm-rim" aria-hidden="true"></div>
            <div class="cm-why" hidden></div>
            <div class="cm-tools"><button class="cm-tool cm-logb" data-cm="log" aria-haspopup="dialog" title="Everything said in this call">Log</button><button class="cm-tool" data-cm="voice"></button><button class="cm-tool cm-skip" data-cm="skip">Skip</button><button class="cm-tool" data-cm="close" aria-label="Close the channel" title="Close the channel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
          </div>
          <canvas class="cm-wave" aria-hidden="true"></canvas>
          <div class="cm-plate"><b></b><span></span></div>
          <div class="cm-rel"></div>
          <nav class="cm-chips" aria-label="Contacts"></nav>
        </section>
        <section class="cm-right">
          <div class="cm-say">
            <div class="cm-you" hidden></div>
            <div class="cm-words"></div><div class="cm-sr" aria-live="polite" aria-atomic="true"></div>
            <div class="cm-res" hidden></div>
            <div class="cm-go" aria-hidden="true">${press()} to go on</div>
          </div>
          <div class="cm-list"></div>
        </section>
        <div class="cm-log" hidden><div class="cm-logp" role="dialog" aria-modal="true" aria-label="Log of this call"><header><b>Log</b><span>This call</span><button class="cm-tool" data-cm="logx" aria-label="Close the log" title="Close the log"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="cm-logs" tabindex="0"></div></div></div>
      </div>`;
    document.body.appendChild(el);
    for (const k of ['back', 'in', 'view', 'none', 'pic', 'veil', 'why', 'wave', 'plate', 'rel', 'chips', 'right', 'say', 'you', 'words', 'res', 'list', 'go', 'alarm', 'rim', 'sr', 'log', 'logs']) Q[k] = el.querySelector('.cm-' + k);
    Q.voice = el.querySelector('[data-cm="voice"]');
    el.addEventListener('pointerdown', () => { downAt = inputAt = now(); keyed = false; }, true);
    el.addEventListener('click', onClick);
    el.addEventListener('scroll', e => { if (e.target === Q.list) more(); }, true);
    root.addEventListener('resize', () => { if (open) { sizeWave(); more(); } });
  }
  function onClick(e) {
    if (!open) return;
    if (root.SFX) root.SFX.unlock();
    const b = e.target.closest('[data-cm]');
    if (!Q.log.hidden && !(b && b.dataset.cm === 'alarm')) { if (!e.target.closest('.cm-logp') || (b && b.dataset.cm === 'logx')) { sfx('click'); logClose(); } return; }
    if (!b) {
      if (!Q.why.hidden) { Q.why.hidden = true; relHtml(); return; }
      if (stage && stage.click(e, null)) return;
      if (e.target.closest('.cm-view,.cm-right,.cm-in')) advance(true);
      return;
    }
    const k = b.dataset.cm;
    if (stage && stage.click(e, b)) return;
    if (k === 'alarm') { toAlarm(); return; }
    if (k === 'close' || k === 'skip') { sfx('click'); close(); return; }
    if (k === 'voice') { voiceOn = !voiceOn; lsSet('sns_comms_voice', voiceOn ? 'on' : 'off'); if (!voiceOn) quiet(); voiceBtn(); sfx('click'); return; }
    if (k === 'log') { sfx('click'); logOpen(); return; }
    if (k === 'rel') { sfx('click'); Q.why.hidden = !Q.why.hidden; relHtml(); return; }
    if (k === 'chip') { if (isCrew(b.dataset.f) && !reached(b.dataset.f)) { sfx('deny'); result(gone(b.dataset.f) ? `${esc(short(b.dataset.f))} went home.` : `${esc(short(b.dataset.f))} has not called yet.`); return; } if (b.dataset.f !== fid) { sfx('tab'); openChannel(b.dataset.f, { from: 'chip' }); } return; }
    if (k === 'ans') {
      if (e.detail > 0 && downAt < Math.max(listAt + 60, pickAt + PAGE_GUARD)) return;    // a tap that was already on its way when the answers appeared, or the second half of a double click
      choose(+b.dataset.i);
    }
  }
  // ---- the log: what was said in this call, both sides, in order. Gone with the call, never in the save. The talk waits
  // where it is while the log is open: letters, voice and the goodbye's own clock.
  let said = [], logAt = 0;
  function logOpen() {
    logAt = now(); quiet(); phrase = null; setTalk(false);
    let who = '';
    Q.logs.innerHTML = said.map(x => {
      const nm = x.me ? 'SIGNAL' : x.act ? '' : x.by || face().name, head = nm && nm !== who ? `<b>${esc(nm)}</b>` : ''; who = x.act ? '' : nm;
      return `<div class="cm-l${x.me ? ' me' : ''}${x.act ? ' act' : ''}">${head}<p>${linesHtml(x.t)}</p>${x.under ? `${whoHtml(x.who)}<p class="u${x.uact ? ' act' : ''}">${linesHtml(x.under)}</p>` : ''}</div>`;
    }).join('') || '<div class="cm-l act"><p>Nothing has been said yet.</p></div>';
    Q.log.hidden = false; Q.logs.scrollTop = Q.logs.scrollHeight; Q.logs.focus({ preventScroll: true });
  }
  function logClose() {
    if (Q.log.hidden) return;
    Q.log.hidden = true; Q.logs.innerHTML = '';
    if (closing) closing += now() - logAt;
    inputAt = listAt = now();
    if (page && !page.done) { page.seen = 0; setTalk(!page.p.act); }
    const b = el.querySelector('[data-cm="log"]'); if (b) b.focus({ preventScroll: true });
  }
  function voiceBtn() {
    Q.voice.innerHTML = voiceOn
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/></svg>';
    const t = voiceOn ? `Voices on. ${press()} to turn them off.` : `Voices off. ${press()} to turn them on.`;
    Q.voice.title = t; Q.voice.setAttribute('aria-label', t); Q.voice.setAttribute('aria-pressed', String(voiceOn));
  }

  // ---- the picture: two loops on top of each other, both starting and ending on the poster frame
  let vid = null;                                          // { idle, talk } while a channel with videos is open
  function dropMedia() {
    if (vid) for (const v of [vid.idle, vid.talk]) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* already gone */ } v.remove(); }
    vid = null;
    if (Q.pic) Q.pic.textContent = '';
  }
  function setMedia(f, dead) {
    dropMedia();
    const M = media(f), F = X(f);
    Q.none.firstChild.textContent = initial(f);
    Q.back.style.backgroundImage = M.poster && !dead ? `url("${M.poster}")` : '';
    el.classList.toggle('nopic', !M.poster || !!dead);
    if (dead || !M.poster) return;
    const img = document.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.src = M.poster;
    img.onerror = () => { img.remove(); Q.back.style.backgroundImage = ''; el.classList.add('nopic'); };
    Q.pic.appendChild(img);
    if (!M.idle || !M.talk || api.calm()) return;
    const mk = (src, cls) => {
      const v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
      v.className = cls; v.src = src;
      v.onerror = () => { if (vid && (vid.idle === v || vid.talk === v)) { const w = vid; vid = null; for (const x of [w.idle, w.talk]) x.remove(); } };   // the poster stays
      Q.pic.appendChild(v);
      return v;
    };
    vid = { idle: mk(M.idle, 'cm-idle'), talk: mk(M.talk, 'cm-talk'), t: 0 };
    vid.idle.oncanplay = () => { if (vid) vid.idle.classList.add('on'); };
    vid.idle.play().catch(() => {});
    pace();
  }
  const pace = () => { if (vid) for (const v of [vid.idle, vid.talk]) v.playbackRate = /cm-b-(hostile|wary)/.test(el.className) ? 0.85 : 1; };
  function setTalk(on) {
    if (speaking === on) return;
    speaking = on;
    el.classList.toggle('talking', on);
    if (!vid) return;
    clearTimeout(vid.t);
    const a = on ? vid.talk : vid.idle, b = on ? vid.idle : vid.talk, me = vid;
    try { if (on) a.currentTime = 0; } catch (e) { /* not loaded yet: it starts at 0 anyway */ }
    a.play().catch(() => {});
    vid.talk.classList.toggle('on', on);
    vid.t = setTimeout(() => { if (vid === me) b.pause(); }, 160);
  }
  function sizeWave() {
    const r = Q.wave.getBoundingClientRect(), k = Math.min(2, root.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (Q.wave.width !== w || Q.wave.height !== h) { Q.wave.width = w; Q.wave.height = h; }
    waveOn = true;
  }
  function drawWave(t) {
    if (!waveOn) return;
    const c = Q.wave, x = c.getContext('2d'), w = c.width, h = c.height, mid = h / 2, A = waveLvl * (h / 2 - 2);
    x.clearRect(0, 0, w, h);
    x.strokeStyle = color(fid); x.lineWidth = Math.max(1, h / 12); x.globalAlpha = 0.45 + 0.55 * waveLvl;
    x.beginPath(); x.moveTo(0, mid);
    if (A < 0.4) { x.lineTo(w, mid); waveOn = speaking; }
    else for (let i = 0; i <= 96; i++) {
      const u = i / 96, env = Math.sin(Math.PI * u);
      x.lineTo(u * w, mid + A * env * (0.62 * Math.sin(u * 34 + t * 11) + 0.38 * Math.sin(u * 71 - t * 17)));
    }
    x.stroke();
  }

  // ---- name, relation, contacts
  const treatyName = f => { const n = E(f) ? E(f).treaty || 0 : 0; return n === 2 ? (SNSx().ACCORD_NAME[f] || short(f)) + ' Accord' : SNSx().TREATIES[n]; };
  const bandOf = f => { if (isCrew(f)) return 'crew'; const e = E(f); return !e ? 'hostile' : e.broken ? 'broken' : f === 'vex' ? 'hostile' : bandKey(SNSx(), e); };
  function relHtml() {
    const e = E(), F = X();
    el.className = el.className.replace(/ ?cm-b-\w+/g, '') + ' cm-b-' + bandOf(fid);
    const big = +document.documentElement.style.getPropertyValue('--tsu') >= 1.25;   // the player's large text
    el.classList.toggle('cm-longtitle', big && String(face().title).length > 24);   // a small phone lays such a plate over the picture (comms.css)
    let h = '';
    if (e && !e.broken && (listens() || fid === 'null')) {
      const cap = SNSx().relationCap(api.S(), fid), r = Math.floor(e.rel);
      h = `<button class="cm-relb" data-cm="rel" aria-expanded="${!Q.why.hidden}" title="What moved this relation">
        <span class="meter ${r >= 25 ? 'good' : r < 0 ? 'threat' : 'cyan'} relbar"><i style="width:${((e.rel + 100) / 2).toFixed(2)}%"></i><b class="capmk" style="left:${(cap + 100) / 2}%"></b><span class="meter-txt">${r} · ${e.treaty >= 3 ? 'Federated' : SNSx().relationBand(e.rel)}</span></span>
        ${listens() ? `<span class="chip${e.treaty ? ' gd' : ''}">${esc(treatyName(fid))}</span>` : ''}</button>`;
    }
    if (isCrew(fid) && CREW[fid].line.toLowerCase() !== F.title) h = `<div class="cm-fact">${esc(CREW[fid].line)}</div>`;
    // STATIC before the Star Chart: one short line, so its words keep their room on a small phone (the account line speaks of the others)
    if (fid === 'static' && tree() && !farOpen()) h += '<div class="cm-fact">They can hear you.</div>';
    // (on a small phone with large text STATIC's words need the room its account line would take)
    else if (F.fact && !(e && e.broken) && !(fid === 'static' && innerWidth < 500 && big)) h += `<div class="cm-fact">${esc(F.fact)}</div>`;
    if (Q.rel.innerHTML !== h) Q.rel.innerHTML = h;
    if (!Q.why.hidden) whyHtml();
  }
  function whyHtml() {
    const e = E(), D = SNSx().DIPLO_TUNE, cap = SNSx().relationCap(api.S(), fid), rows = [];
    for (const h of (e.hist || []).slice(0, 4)) rows.push(`<div><b class="${h.d >= 0 ? 'up' : 'dn'}">${h.d >= 0 ? '+' : ''}${h.d}</b><span>${esc(h.why)}</span></div>`);
    const per = [], er = SNSx().envoyRate(api.S(), fid);
    if (e.rel < cap) { if (er > 0) per.push([`+${er}`, 'an hour from your envoy']); if (e.treaty >= 1 && e.treaty < 3) per.push([`+${D.tradePerH}`, 'an hour from the treaty']); }
    if (e.rel < 0 && D.hostilePerH) per.push([`+${D.hostilePerH}`, 'an hour, until it is back at 0']);
    Q.why.innerHTML = `<h4>Why ${Math.floor(e.rel)}</h4>${rows.join('') || '<div class="mute">Nothing has moved it yet.</div>'}${per.map(p => `<div><b class="up">${p[0]}</b><span>${p[1]}</span></div>`).join('')}${listens() && e.treaty < 3 ? `<div class="mute">${e.rel >= cap ? 'It is at the most' : 'The most'} this treaty allows${e.rel >= cap ? '' : ` is ${cap}`}.</div>` : ''}`;
  }
  const gone = f => isCrew(f) && !!SNSx().crewGone && SNSx().crewGone(api.S(), f);   // went home, and does not call any more
  const reached = f => isCrew(f) ? !gone(f) && SNSx().crewMet(api.S(), f) || (open && f === fid) || crewWaits() === f : f === 'static' || (open && f === fid) || !!C().met[f] || !!(E(f) && E(f).met && !(f === 'null' || f === 'vex')) || ((f === 'null' || f === 'vex') && !!(E(f) && E(f).met));
  let chipSig = '';
  function chipsHtml() {
    if (firstCall) { if (Q.chips.innerHTML) Q.chips.innerHTML = ''; return; }   // the very first talk: nobody else is there yet
    const far = SNSx().galaxyOpen(api.S()), near = cast() ? CHANNELS.filter(f => cast().people[f]) : [], away = FIDS.filter(f => !near.includes(f)), ids = far ? [...near, ...away] : near;
    const waits = f => matters(f).length + (f === 'static' ? unread() : 0);
    const nu = fresh(), s = ids.map(f => `${f}${f === fid ? '*' : ''}${reached(f) ? 1 : 0}${waits(f) ? 1 : 0}${nu.includes(f) ? 'n' : ''}`).join();
    if (s === chipSig) return;
    chipSig = s;
    const chip = f => {
      const M = media(f), ok = reached(f), n = waits(f), nm = ok || near.includes(f) ? short(f) : 'Not met';
      return `<button class="cm-chip${f === 'static' && near.includes(f) ? ' intercept' : ''}${f === fid ? ' on' : ''}${ok ? '' : ' off'}${gone(f) ? ' gone' : ''}" data-cm="chip" data-f="${f}" style="--fc:${color(f)}" title="${esc(face(f).name)}, ${esc(tree(f) ? face(f).title : short(f))}${nu.includes(f) ? ', something new to say' : ''}${ok ? '' : ': ' + esc(gone(f) ? 'Went home' : isCrew(f) ? 'Has not called yet' : words().NO_CONTACT)}"${f === fid ? ' aria-current="true"' : ''}>
        <span class="cm-face">${M.chip ? `<img src="${M.chip}" alt="" decoding="async" onerror="this.remove()">` : ''}<b>${esc(initial(f))}</b></span>${n ? '<i class="cm-dot"></i>' : nu.includes(f) ? '<i class="cm-dot new"></i>' : ''}<small>${esc(nm)}</small></button>`;
    };
    Q.chips.innerHTML = (near.length ? `<div class="cm-row near" role="group" aria-label="Channels"><h5>Channels</h5>${near.map(chip).join('')}</div>` : '')
      + (far ? `<div class="cm-row" role="group" aria-label="Far away">${near.length ? '<h5>Far away</h5>' : ''}${away.map(chip).join('')}</div>` : '');
    const on = Q.chips.querySelector('.on');
    if (on && Q.chips.scrollWidth > Q.chips.clientWidth) Q.chips.scrollLeft = on.offsetLeft - Q.chips.clientWidth / 2 + 24;
  }

  // ---- who the second voice is (1.1.0): on the channels of our own, and STATIC's, a small face and a name stand over it.
  // [whose picture, the name]. Pike's is somebody in the next room who is never named: no picture, and no name made up.
  // What happens, "(He puts the cup down.)", is nobody's voice: no face over it, and it stands in italics (1.1.2). Doc has
  // only those, so Doc is not in this list.
  const UNDER = { wren: ['caret', 'Caret'], pike: [null, 'Next room'], brandt: ['brandt', "Brandt's book"], caret: ['caret', 'Caret readout'], static: ['static', 'STATIC file'] };
  function whoHtml(f) {
    const u = UNDER[f];
    if (!u) return '';
    const M = u[0] ? media(u[0]) : {};
    return `<div class="cm-who" style="--wc:${u[0] ? color(u[0]) : '#94a3b8'}"><span class="cm-face" aria-hidden="true">${M.chip ? `<img src="${M.chip}" alt="" decoding="async" onerror="this.remove()">` : ''}<b>${u[0] ? esc(short(u[0]).charAt(0)) : '&middot;&middot;'}</b></span><span>${esc(u[1])}</span></div>`;
  }

  const voiceUnder = p => (p.under && !p.uact ? fid : '');                 // whose face stands over the second line of a page

  // ---- their words. pages: strings; o: { you, word, instant, then }. All pages are laid out unseen first, so nothing moves
  // while text types and the next page never pushes the answers.
  let queue = [], qi = 0;
  function say(pages, o, then) {
    o = o || {};
    queue = (pages || []).map(splitPage); qi = 0;
    after = then || null;
    clearList();
    if (o.you !== undefined) { youSaid = o.you || ''; if (youSaid) said.push({ me: 1, t: youSaid }); }
    Q.you.hidden = !youSaid;
    if (youSaid) Q.you.innerHTML = `<b>SIGNAL</b><span>${linesHtml(youSaid)}</span>`;
    result('');
    if (!queue.length) { finishSay(); return; }
    Q.words.innerHTML = queue.map(p => `<div class="cm-page cm-sizer" aria-hidden="true"><p class="cm-main${p.act ? ' act' : ''}">${linesHtml(p.main)}</p>${p.under ? `${whoHtml(voiceUnder(p))}<p class="cm-under${p.uact ? ' act' : ''}">${linesHtml(p.under)}</p>` : ''}</div>`).join('') + '<div class="cm-page cm-live"></div>';
    Q.live = Q.words.lastChild;
    Q.words.scrollTop = 0;
    showPage(o.word || '', !!o.instant);
  }
  function showPage(word, instant) {
    settle(fid);
    const p = queue[qi], plan = planSpeech(fid, p.main, { first: firstPage, silent: p.act, slow: p.slow, hold: p.hold, lines: p.lines });
    if (!p.act) firstPage = false;
    let w0 = -1, w1 = -1;
    if (word) { const re = new RegExp('\\b' + word + '\\b', 'g'); let m; while ((m = re.exec(p.main))) { w0 = m.index; w1 = w0 + word.length; } }
    page = { p, plan, x: 0, seen: 0, n: -1, si: 0, w0, w1, late: w0 < 0, done: false };
    layPage();
    pageAt = now(); phrase = null; quiet();
    el.classList.remove('waiting');
    if (!instant && speed() === Infinity) { if (plan.syl.length) phrase = { syl: plan.syl.filter(s => s.t < PHRASE + (VOICES[fid] && VOICES[fid].pre || 0)), si: 0, t0: 0 }; finishPage(); }
    else if (instant) finishPage(); else { setTalk(!p.act); paint(0); }
  }
  // the page is built once, line by line: each stretch of text is a shown and an unseen part, and a letter moves from one to the other
  function layPage() {
    const g = page, t = g.p.main, P = document.createElement('p');
    P.className = 'cm-main' + (g.p.act ? ' act' : '');
    g.segs = [];
    const seg = (row, a, b) => { if (b <= a) return; const on = document.createTextNode(''), off = document.createElement('span'); off.className = 'cm-off'; off.textContent = t.slice(a, b); row.append(on, off); g.segs.push({ a, b, on, off, n: a }); };
    for (const [a, b] of lineSpans(t, g.p.lines)) {
      const row = document.createElement('span'); row.className = 'cm-ln'; P.append(row);
      if (g.w0 >= a && g.w0 < b) { seg(row, a, g.w0); g.word = document.createElement('em'); g.word.className = 'cm-off'; g.word.textContent = t.slice(g.w0, g.w1); row.append(g.word); seg(row, g.w1, b); } else seg(row, a, b);
    }
    Q.live.replaceChildren(P);
    if (g.p.under) { g.under = document.createElement('p'); g.under.className = 'cm-under' + (g.p.uact ? ' act' : ''); if (/^I am Caret/.test(g.p.under)) g.under.dataset.say = '1'; g.under.innerHTML = linesHtml(g.p.under); Q.live.insertAdjacentHTML('beforeend', whoHtml(voiceUnder(g.p))); g.who = Q.live.querySelector('.cm-who'); Q.live.append(g.under); }
  }
  function paint(n) {
    const g = page, t = g.p.main;
    if (g.n === n && !g.dirty) return;
    g.n = n; g.dirty = false;
    for (const s of g.segs) {
      const cut = Math.max(s.a, Math.min(s.b, n));
      if (cut === s.n) continue;
      s.n = cut; s.on.data = t.slice(s.a, cut);
      if (cut >= s.b) s.off.remove(); else s.off.textContent = t.slice(cut, s.b);
    }
    if (g.word && g.late) g.word.className = 'cm-word';
    if (g.under && g.done) { g.under.classList.add('in'); if (g.who) g.who.classList.add('in'); }
  }
  function finishPage() {
    const g = page;
    if (!g || g.done) return;
    g.done = true; g.late = true; g.dirty = true;
    paint(g.p.main.length);
    if (!phrase) quiet();                                   // silent the moment the text ends
    said.push({ t: g.p.main, under: g.p.under, uact: g.p.uact, who: voiceUnder(g.p), act: g.p.act, by: stage ? Q.plate.children[0].textContent : '' });   // in a scene more than one can be on the line
    Q.sr.textContent = (g.p.act ? '' : X().name + ': ') + g.p.main + (g.p.under ? ' ' + g.p.under : '');   // a screen reader hears the line once, whole
    setTalk(false);
    if (voiceUnder(g.p) === 'wren' && voiceOn && api.blip) api.blip();   // Caret, who talks into her sentences
    if (qi < queue.length - 1) el.classList.add('waiting'); else finishSay();
  }
  function finishSay() { const f = after; after = null; el.classList.remove('waiting'); setTalk(false); if (f) f(); }
  // a tap or Enter: the first finishes the typing, the next goes on
  // (by hand: the second half of a double click, or a key pressed twice, was meant for what stood there before this page)
  function advance(hand) {
    inputAt = now();
    if (hand && page && inputAt - pageAt < PAGE_GUARD) return true;
    if (page && !page.done) { quiet(); finishPage(); return true; }
    if (page && qi < queue.length - 1) { qi++; showPage(''); return true; }
    if (scene === 'bye') { close(); return true; }
    return false;
  }
  const typing = () => !!(page && (!page.done || qi < queue.length - 1));
  function result(html) { Q.res.hidden = !html; Q.res.innerHTML = html || ''; }
  // what a word or a deed did to relation, read from the rules before and after
  function moved(before, extra) {
    const e = E(), d = e ? Math.round(e.rel - before) : 0, bits = [];
    if (e) bits.push(d ? `<b class="${d > 0 ? 'up' : 'dn'}">Relation ${signed(d)}</b> now ${Math.floor(e.rel)}, ${SNSx().relationBand(e.rel)}` : 'Relation unchanged');
    if (extra) bits.push(extra);
    result(bits.join(' · '));
    relHtml();
    if (d) rim(d > 0);
  }
  // the answer lands: the light on the speaker's edges turns warmer or colder, once, and goes back
  let rimT = 0;
  function rim(up) {
    clearTimeout(rimT);
    Q.rim.className = 'cm-rim ' + (up ? 'up' : 'dn'); void Q.rim.offsetWidth; Q.rim.classList.add('on');
    rimT = setTimeout(() => Q.rim.classList.remove('on'), 1100);
  }

  // ---- the answers. a: { say, tag, cls, off: reason, dim, go }
  function clearList() { list = []; Q.list.innerHTML = ''; Q.list.classList.remove('more', 'in'); }
  function answers(as, o) {
    o = o || {};
    list = as.filter(Boolean); listAt = now();
    facts = o.facts || '';
    const f = facts ? `<div class="cm-facts">${facts}</div>` : '';
    Q.list.innerHTML = f + '<div class="cm-answers">' + list.map((a, i) => `<button class="cm-ans${a.off ? ' off' : ''}${a.dim ? ' dim' : ''}${a.cls ? ' ' + a.cls : ''}" data-cm="ans" data-i="${i}" style="--i:${i}"${a.off && !a.anyway ? ' aria-disabled="true"' : ''}>
      <kbd>${i + 1}</kbd><span class="cm-line">${esc(a.say)}${a.off ? `<small${a.wait ? ' data-wait' : ''}>${esc(a.off)}</small>` : ''}</span>${a.tag && !a.off ? `<span class="cm-tag${a.tagCls ? ' ' + a.tagCls : ''}">${a.tag}</span>` : ''}</button>`).join('') + '</div>';
    Q.list.scrollTop = 0;
    Q.list.classList.add('in');
    more();
    if (keyed) { const b = Q.list.querySelector('.cm-ans'); if (b) b.focus({ preventScroll: true }); }
  }
  function more() { Q.list.classList.toggle('more', Q.list.scrollHeight - Q.list.scrollTop - Q.list.clientHeight > 6); }
  function choose(i) {
    const a = list[i];
    if (!a) return;
    inputAt = now();
    if (a.off && !a.anyway) {
      sfx('deny');
      const b = Q.list.querySelector(`[data-i="${i}"]`);
      if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); }
      return;
    }
    sfx(a.sound || 'click');
    pickAt = now();
    a.go(a);
  }

  // ================================================================ SCENES
  const D = () => SNSx().DIPLO_TUNE;
  // the relation change the rules will really apply (a treaty caps it)
  function effRel(d) { const e = E(), r = Math.round(Math.max(-100, Math.min(SNSx().relationCap(api.S(), fid), e.rel + d)) - e.rel); return r; }
  const relTag = d => { const r = effRel(d); return { tag: r ? signed(r) : d > 0 ? 'At the cap' : 'No change', tagCls: r > 0 ? 'up' : r < 0 ? 'dn' : '' }; };
  const pool = (path, p, vars) => fromPool(SNSx(), api.S(), `${fid}.${path}`, p, vars);
  const keep = () => { api.save(); };

  function start() {
    scene = 'start'; talkPage = 0; justMet = ''; giftLine = 0; notReadyShown = false; firstPage = true;
    const s = api.S();
    if (isCrew(fid)) { crewStart(); return; }
    if (tree()) { staticStart(); return; }
    const e = E(), c = C();
    c.calls[fid] = (c.calls[fid] || 0) + 1;
    if (e && e.broken) { say([words().EMPTY], { you: '' }, () => answers([{ say: '...', tag: 'Close', go: () => close() }])); return; }
    if (fid === 'static' && SNSx().sevWay && SNSx().sevWay(s)) c.met[fid] = 1;   // after The Severance they have spoken
    if (!c.met[fid]) { firstWords(); return; }
    const g = greeting(SNSx(), s, fid);
    const extra = g.state ? { k: g.state } : undefined;
    SNSx().commsNote(s, fid, extra);
    keep();
    say(g.pages, { you: '' }, () => hub());
  }
  function firstWords() {
    scene = 'first';
    const F = X().first;
    say(F.lines, { you: '' }, () => answers(F.options.map((o, i) => Object.assign({
      say: o.say,
      go: () => {
        const r0 = E() ? E().rel : 0;
        justMet = fid;                                      // their own question waits for the next call: one good talk at a time
        SNSx().commsHail(api.S(), fid, i); SNSx().commsNote(api.S(), fid); keep(); chipSig = '';
        const back = o.reply.map(p => p);
        say(back, { you: o.say, word: o.word }, () => { if (listens()) moved(r0); if (tree()) crewHub(); else hub(); });
        chipsHtml();
      },
    }, listens() ? relTag(SNSx().COMMS_TUNE.firstRel[i]) : {}))));
  }

  // the subjects that exist now; more than five and the quiet ones share a line
  function hub(quietly) {
    if (E() && E().broken) { start(); return; }
    scene = 'hub';
    if (!quietly) talkPage = 0;
    if (!listens()) { saysList(); return; }
    const s = api.S(), e = E(), A = [], q = e.req, I = e.intent;
    if (q) A.push({ say: sig('request'), tag: `${esc(q.title)}${q.accepted ? ' · accepted' : ''}`, cls: 'due', go: request });
    if (e.treaty < 3) {
      const b = SNSx().treatyBlock(s, fid);
      if (!b) A.push({ say: sig('treatyReady'), tag: 'Ready to sign', tagCls: 'up', cls: 'due', go: treaty });
      else if (notReadyShown || (c3() && !q)) { notReadyShown = true; A.push({ say: sig('treatyNot'), tag: esc(nextTreaty()), go: treaty }); }
    }
    if (I) A.push({ say: sig('move', { world: worldName(I.target) }), tag: `<span data-gtimer="intent:${fid}">${api.time(api.timer('intent:' + fid))}</span>`, cls: SNSx().intentHitsYou(s, fid) ? 'due' : '', go: move });
    if (justMet !== fid && SNSx().commsAskDue(s, fid)) A.push({ say: sig('question'), tag: 'They will remember', cls: 'due', go: question });
    const small = [talkSubject(), giftSubject()].filter(Boolean), bye = { say: sig('bye'), tag: 'Close', cls: 'last', go: goodbye };
    hubSig = signature();
    if (A.length + small.length + 1 <= 5) answers([...A, ...small, bye]);
    else answers([...A, { say: sig('back'), tag: small.length > 1 ? 'Talk · gifts · envoy' : 'Talk', go: () => { scene = 'small'; answers([...small, { say: sig('back'), tag: 'Back', cls: 'last', go: () => hub() }]); } }, A.length < 4 ? bye : null].filter(Boolean));
  }
  const c3 = () => (C().calls[fid] || 0) % 3 === 0;        // one call in three also says what is still missing
  const nextTreaty = () => { const n = E().treaty + 1; return n === 2 ? (SNSx().ACCORD_NAME[fid] || short(fid)) + ' Accord' : SNSx().TREATIES[n]; };
  const worldName = id => { const w = G().worlds[id]; return w ? w.name : 'that world'; };
  const signature = () => { const s = api.S(), e = E(); return e ? [e.req && e.req.id, e.req && e.req.accepted ? 1 : 0, e.treaty, SNSx().treatyBlock(s, fid) ? 0 : 1, e.intent && e.intent.target, SNSx().commsAskDue(s, fid), e.broken ? 1 : 0].join() : ''; };

  // ---- a request
  function deliverable(q) {
    const s = api.S(), R = SNSx().REQ_DELIVER.filter(k => k in q.need && (q.prog[k] || 0) < q.need[k]);
    const give = R.map(k => [k, Math.min(q.need[k] - (q.prog[k] || 0), Math.floor(SNSx().diploStock(s, k)))]).filter(x => x[1] > 0);
    const met = k => (q.prog[k] || 0) + ((give.find(x => x[0] === k) || [0, 0])[1]) >= q.need[k];
    return { R, give, full: q.any ? Object.keys(q.need).some(met) : Object.keys(q.need).every(met) };
  }
  function request(a, again) {
    const s = api.S(), e = E(), q = e.req, you = youFrom(a);
    if (!q) { hub(); return; }
    scene = 'request';
    const T = X().req[q.renew ? 'renew' : q.kind] || X().req.renew, key = 'req.' + (q.renew ? 'renew' : q.kind);
    const show = () => {
      const q2 = E().req;
      if (!q2) { hub(); return; }
      const d = deliverable(q2), done = relTag(D().reqRel);
      const names = d.give.map(x => `${api.fmt(x[1])} ${api.res(x[0])}`).join(' and ');
      answers([
        q2.accepted ? null : { say: sig('accept'), tag: /\d/.test(done.tag) ? `${done.tag} when done` : done.tag, tagCls: done.tagCls, go: a => { if (!SNSx().acceptRequest(s, fid).ok) { hub(); return; } keep(); say(pool(key + '.accept', T.accept), { you: a.say }, () => { result('Accepted. Deeds count from now on.'); hub(); }); } },
        d.R.length ? { say: d.full || !d.give.length ? sig('give') : sig('givePart'), tag: `Give ${esc(names)}${d.full ? ` · ${done.tag}` : ''}`, tagCls: d.full ? done.tagCls : '', off: d.give.length ? '' : `You have no ${d.R.map(k => api.res(k)).join(' or ')} yet`, sound: 'buy', go: a => give(a, T, key) } : null,
        Object.assign({ say: sig('decline'), go: a => { const r0 = E().rel; if (!SNSx().declineRequest(s, fid).ok) { hub(); return; } keep(); say(pool(key + '.decline', T.decline), { you: a.say }, () => { moved(r0); hub(); }); } }, relTag(D().declineRel)),
        { say: sig('think'), tag: 'No change', cls: 'last', go: () => { you0(''); hub(); } },
      ], { facts: api.reqFacts(fid, E()) });
    };
    if (again) { you0(you); show(); return; }               // after a part delivery their last words stay; the facts and answers are new
    say(pool(key + '.ask', T.ask), { you }, show);
  }
  function give(a, T, key) {
    const s = api.S(), r0 = E().rel, q = E().req, reward = q && q.reward ? Object.assign({}, q.reward) : null, t0 = E().treaty;
    const r = SNSx().fulfilRequest(s, fid);
    if (!r.ok) { result(esc(r.msg)); request(a); return; }
    keep();
    if (r.done) say(pool(key + '.done', T.done), { you: a.say }, () => { moved(r0, [reward ? '+' + Object.keys(reward).map(k => `${api.fmt(reward[k])} ${api.res(k)}`).join(', +') : '', E().treaty > t0 ? treatyName(fid) + ' restored' : ''].filter(Boolean).join(' · ')); hub(); });
    else say(pool(key + '.part', T.part), { you: a.say }, () => { result('Delivered what you had.'); if (E().req) request({ say: youSaid }, true); else hub(); });
  }
  const youFrom = a => (a && a.say) || '';
  const you0 = t => { if (t && t !== youSaid) said.push({ me: 1, t }); youSaid = t; Q.you.hidden = !t; };

  // ---- a treaty
  function treaty(a) {
    const s = api.S(), e = E(), step = e.treaty + 1, T = X().treaty[step], b = T ? SNSx().treatyBlock(s, fid) : 'x';
    if (!T) { hub(); return; }
    scene = 'treaty';
    const nm = nextTreaty(), key = `treaty.${step}.`;
    say(pool(key + (b ? 'notyet' : 'ready'), b ? T.notyet : T.ready, { treaty: nm }), { you: youFrom(a) }, () => answers([
      { say: sig('sign'), tag: `Sign the ${esc(nm)}`, tagCls: 'up', off: b ? b.replace(/\.$/, '') : '', sound: 'victory', go: x => {
        const r = SNSx().signTreaty(api.S(), fid);
        if (!r.ok) { result(esc(r.msg)); return; }
        keep(); chipSig = '';
        say(pool(key + 'signed', T.signed, { treaty: nm }), { you: x.say }, () => { result(`<b class="up">${esc(nm)} signed</b>`); relHtml(); hub(); });
      } },
      { say: b ? sig('back') : sig('notSign'), tag: 'No change', cls: 'last', go: () => { you0(''); hub(); } },
    ], { facts: api.treatyFacts(fid, E()) }));
  }

  // ---- their next move
  function move(a) {
    const s = api.S(), e = E(), I = e.intent;
    if (!I) { hub(); return; }
    scene = 'move';
    const vars = { world: worldName(I.target), time: api.time(api.timer('intent:' + fid)) }, M = X().move, K = SNSx().INTENTS[I.kind];
    moveAsked = false;
    const deed = (fn, k, x) => { const r0 = E().rel, r = SNSx()[fn](api.S(), fid); if (!r.ok) { result(esc(r.msg)); return; } keep(); say(pool('move.' + k, M[k], vars), { you: x.say }, () => { moved(r0); hub(); }); };
    const off = b => b ? b.replace(/\.$/, '') : '';
    const show = () => {
      if (!E().intent) { hub(); return; }
      answers([
        Object.assign({ say: sig('allow', vars), off: off(SNSx().answerBlock(s, fid, 'allow')), go: x => deed('allowIntent', 'allow', x) }, relTag(D().allowRel)),
        Object.assign({ say: sig('deny', vars), off: off(SNSx().answerBlock(s, fid, 'deny')), go: x => deed('denyIntent', 'deny', x) }, relTag(D().denyRel)),
        K.wait ? Object.assign({ say: sig('wait', vars), off: off(SNSx().waitBlock(s, fid)), go: x => deed('askToWait', 'wait', x) }, relTag(D().waitRel))
          : moveAsked || !M.wait.length ? null : { say: sig('wait', vars), tag: 'No change', go: x => { moveAsked = true; say(pool('move.wait', M.wait, vars), { you: x.say }, show); } },
        { say: sig('undecided'), tag: 'No change', cls: 'last', go: () => { you0(''); hub(); } },
      ], { facts: api.moveFacts(fid, E()) });
    };
    say(pool('move.tell', M.tell, vars), { you: youFrom(a) }, show);
  }

  // ---- gift and envoy, one group
  function giftSubject() {
    const e = E();
    if (e.treaty >= 3) return null;                         // their worlds are yours: no gifts, the envoy post is closed
    const gift = !SNSx().giftBlock(api.S(), fid) && e.rel < SNSx().relationCap(api.S(), fid);
    return { say: sig('gifts'), tag: fid === 'abyssal' ? 'Envoy' : gift ? 'Gift · envoy' : 'Envoy', go: gifts };
  }
  function gifts(a) {
    const s = api.S(), e = E(), env = G().envoys.find(x => x.at === fid), id = 'none:' + fid;
    scene = 'gifts';
    const show = () => {
      const G2 = X().gift, V = X().envoy, here = G().envoys.find(x => x.at === fid), es = SNSx().envoyStatus(s, fid), cost = SNSx().giftCost(s, fid);
      const cap = E().rel >= SNSx().relationCap(s, fid), block = SNSx().giftBlock(s, fid), A = [];
      if (fid === 'abyssal') {   // they take no gifts, and say so
        const all = [].concat(G2.thanks, G2.full, G2.wait);
        A.push({ say: sig('giftNone'), tag: 'No change', go: x => say(pagesOf(all[giftLine++ % all.length]), { you: x.say }, show) });
      } else {
        const why = cap ? `Relation is at the cap (${SNSx().relationCap(s, fid)})` : E().giftCd > 0 ? `Next gift in ${api.time(E().giftCd)}` : block, k = cap ? 'full' : E().giftCd > 0 ? 'wait' : 'poor';
        A.push(Object.assign({ say: sig(fid === 'mycelia' ? 'giftBiomass' : fid === 'archon' ? 'giftData' : 'giftNone') }, relTag(D().gift[fid]), why
          ? { off: why.replace(/\.$/, ''), anyway: true, go: x => say(pool('gift.' + k, G2[k]), { you: x.say }, show) }
          : { sound: 'buy', go: x => { const r0 = E().rel, r = SNSx().giftFaction(s, fid); if (!r.ok) { result(esc(r.msg)); return; } keep(); say(pool('gift.thanks', G2.thanks), { you: x.say }, () => { moved(r0); show(); }); } }));
        if (!why && cost) A[0].tag = `${A[0].tag} · ${Object.keys(cost).map(k2 => `${api.fmt(cost[k2])} ${api.res(k2)}`).join(', ')}`;
      }
      if (here) {
        A.push({ say: sig('envoyAsk'), tag: es.reason ? (here.cd > 0 ? 'On the way' : 'Idle') : `+${es.rate} an hour`, go: x => say(pool(es.reason && !(here.cd > 0) ? 'envoy.idle' : 'envoy.there', es.reason && !(here.cd > 0) ? V.idle : V.there), { you: x.say }, () => { result(here.cd > 0 ? 'On the way.' : es.reason ? 'Idle: ' + esc(es.reason) + '.' : `At work: +${es.rate} relation an hour, up to ${es.cap}.`); show(); }) });
        A.push({ say: sig('envoyBack'), tag: 'Envoy comes home', go: x => { SNSx().recallEnvoy(s, fid); keep(); say(pool('envoy.back', V.back), { you: x.say }, () => { result('Envoy recalled.'); show(); }); } });
      } else {
        const b = SNSx().envoyBlock(s, fid);
        A.push({ say: sig('envoySend'), tag: `+${D().envoyPerH * ((D().envoyMul && D().envoyMul[fid]) || 1)} an hour`, tagCls: 'up', off: b ? b.replace(/\.$/, '') : '', sound: 'launch', go: x => { const r = SNSx().assignEnvoy(s, fid); if (!r.ok) { result(esc(r.msg)); return; } keep(); say(pool('envoy.sent', V.sent), { you: x.say }, () => { result(`Envoy on the way: ${Math.round(D().envoyTravel / 60)} minutes.`); show(); }); } });
      }
      A.push({ say: sig('back'), tag: 'Back', cls: 'last', go: () => { you0(''); hub(); } });
      answers(A);
    };
    if (!env && !SNSx().envoyBlock(s, fid) && !heard.has(id)) { heard.add(id); say(pool('envoy.none', X().envoy.none), { you: youFrom(a) }, show); }
    else { you0(''); result(''); show(); }
  }

  // ---- topics
  const partIn = secs => `The next part in ${api.time(secs)}`;
  function topicState(t) {
    const e = E(), c = C(), asked = !!(c.topics[fid] && c.topics[fid][t.id]);
    if (!SNSx().commsNeeds(api.S(), fid, t.needs)) return null;
    const need = BAND_AT[t.min] || BAND_AT.neutral, r = Math.floor(e.rel), wait = !asked && t.tale && t.tale[0] > 1 ? SNSx().commsTaleWait(api.S(), fid) : 0;
    return { t, asked, off: asked ? '' : r < need[0] ? `Needs ${need[1]} (${need[0]}), now ${r}` : wait ? partIn(wait) : '', wait: wait > 0 && r >= need[0] };
  }
  // what is new comes first, and the next part of a story before everything else
  const topics = () => { const all = X().topics.map(topicState).filter(Boolean), open = all.filter(x => !x.asked && !x.off); return [...open.filter(x => x.t.tale), ...open.filter(x => !x.t.tale), ...all.filter(x => x.off), ...all.filter(x => x.asked)]; };
  function talkSubject() { const n = topics().filter(x => !x.asked && !x.off).length; return { say: sig('talk'), tag: n ? `${n} new` : 'Talk', go: a => { talkPage = 0; you0(''); result(''); talk(); } }; }
  function talk() {
    scene = 'talk';
    const all = topics(), per = all.length <= 4 ? 4 : 3, pages = Math.ceil(all.length / per);
    if (talkPage >= pages) talkPage = 0;
    const part = all.slice(talkPage * per, talkPage * per + per);
    answers([...part.map(x => Object.assign({ say: x.t.ask, off: x.off, wait: x.wait, dim: x.asked, go: () => topic(x.t) }, x.asked ? { tag: 'Asked' } : x.t.tale ? { tag: `Part ${x.t.tale[0]} of ${x.t.tale[1]}`, tagCls: 'soft' } : relTag(SNSx().COMMS_TUNE.topicRel))),
      pages > 1 ? { say: 'More questions', tag: `${talkPage + 1} of ${pages}`, go: () => { talkPage = (talkPage + 1) % pages; talk(); } } : null,
      { say: sig('back'), tag: 'Back', cls: 'last', go: () => { you0(''); hub(); } }]);
  }
  function topic(t) {
    scene = 'topic';
    const r0 = E().rel;
    say(pagesOf(t.lines), { you: t.ask }, () => {
      const r = SNSx().commsTopic(api.S(), fid, t.id, !!t.tale); keep();
      if (r.ok && r.d) moved(r0); else relHtml();
      if (t.more) answers([{ say: t.more.say, go: () => { SNSx().commsMore(api.S(), fid, t.id); keep(); say(pagesOf(t.more.lines), { you: t.more.say }, talk); } }, { say: sig('back'), tag: 'Back', cls: 'last', go: talk }]);
      else talk();
    });
  }

  // ---- their question to the player
  function question(a) {
    const id = SNSx().commsAskDue(api.S(), fid), Z = id && X().asks.find(x => x.id === id);
    if (!Z) { hub(); return; }
    scene = 'question';
    say(pagesOf(Z.lines), { you: youFrom(a) }, () => answers(Z.options.map((o, i) => ({
      say: o.say, tag: 'They will remember this', tagCls: 'soft',
      go: () => {
        const r0 = E().rel, r = SNSx().commsAnswer(api.S(), fid, id, i);
        if (!r.ok) { result(esc(r.msg)); hub(); return; }
        keep(); chipSig = '';
        if (root.SNST) root.SNST.design(`comms:answer:${fid}`);
        say(pagesOf(o.reply), { you: o.say }, () => { moved(r0); hub(); });
      },
    }))));
  }

  // ---- the three who sign nothing: things SIGNAL can say, the unused first, four at a time
  function saysList() {
    const T = X(), c = C(), used = c.topics[fid] || {}, src = T.echo || T.says, e = E();
    let all = src.map((x, i) => ({ x, i, n: used[i] || 0 }));
    if (T.survey) all.splice(3, 0, { survey: true, i: 'survey', n: (c.asked[fid] && 'survey' in c.asked[fid]) ? (used.survey || 1) : 0 });
    all = all.map((a, k) => [a, k]).sort((p, q) => p[0].n - q[0].n || p[1] - q[1]).map(p => p[0]).slice(0, 4);
    hubSig = signature();
    answers([...all.map(a => a.survey ? { say: T.survey.say, tag: a.n ? T.survey.done || 'Taken' : T.survey.tag || 'Three questions', dim: !!a.n, go: survey }
      : { say: a.x.say, dim: !!a.n, go: () => { SNSx().commsTopic(api.S(), fid, a.i); keep(); say(a.x.back ? [a.x.back] : pagesOf(a.x.lines), { you: isAct(a.x.say) ? '' : a.x.say, word: a.x.word }, () => hub(true)); } }),
      ...(tree() ? [{ say: 'Something else.', tag: 'Back', go: () => { you0(''); crewHub(); } }] : []),
      { say: 'Goodbye.', tag: 'Close', cls: 'last', go: goodbye }],
      { facts: e && e.intent && !e.broken ? api.moveFacts(fid, e) : '' });
  }
  function survey() {
    const V = X().survey, c = C(), done = c.asked[fid] && 'survey' in c.asked[fid];
    scene = 'survey';
    if (done) { SNSx().commsTopic(api.S(), fid, 'survey'); say(pagesOf(V.again), { you: V.say }, () => hub(true)); return; }
    const ask = (i, you) => {
      if (i >= V.q.length) { (c.asked[fid] || (c.asked[fid] = {})).survey = 1; SNSx().commsTopic(api.S(), fid, 'survey'); keep(); say(pagesOf(V.end), { you }, () => hub(true)); return; }
      say(i ? [V.q[i].line] : [V.intro, V.q[0].line], { you }, () => answers(V.q[i].options.map(o => ({ say: o, tag: `${i + 1} of ${V.q.length}`, tagCls: 'soft', go: () => ask(i + 1, o) }))));
    };
    ask(0, V.say);
  }

  function goodbye(a) {
    const T = tree() && scene !== 'hub' ? cast().people[fid] : X(), e = E(), cold = T.byeCold && e && e.rel < 0;
    const p = pool(cold ? 'byeCold' : 'bye', cold ? T.byeCold : T.bye);
    scene = 'bye';
    say(p, { you: youFrom(a) }, () => { closing = now() + (api.calm() ? 2200 : 1500); });
  }

  // ---- the crew: a call that waits comes first, else a greeting and a few subjects. Nothing here moves a number.
  const crewCall = id => cast().calls.find(c => c.id === id);
  // who is calling now. The two calls about a talk with somebody else wait until that talk is over.
  function crewWaits() {
    if (!cast()) return null;
    const id = SNSx().crewDue(api.S());
    return !id || (open && ((id === 'forest' && fid === 'mycelia') || (id === 'morning' && fid === 'null'))) ? null : SNSx().crewWho(id);
  }
  // the later subjects (sim.js crewMore): looked at when the game looks for a caller, on opening, and after a question
  function crewTick() {
    if (!cast() || !SNSx().crewMore || !api || !api.S()) return;
    let changed = false;
    for (const id of CHANNELS) if (cast().people[id] && SNSx().crewMore(api.S(), id, cast().people[id])) changed = true;
    if (changed) { keep(); chipSig = ''; }
  }
  // who has something new to say
  const fresh = () => (cast() && api && api.S() ? CHANNELS.filter(id => SNSx().crewState(api.S()).fresh[id] && !gone(id) && SNSx().crewMet(api.S(), id)) : []);
  function crewStart() {
    const S = api.S(), N = SNSx(), id = (callOpt && callOpt.call) || N.crewDue(S);
    if (id && N.crewWho(id) === fid) { call(id, callOpt || {}); return; }
    const g = crewGreet();
    N.crewNote(S, fid); keep();
    say(g, { you: sig('hello') }, () => crewHub());
  }
  const awayTold = new Set();                              // who has already said how long the player was away, this time
  function crewGreet() {
    if (X().greetOpen && SNSx().sevWay && SNSx().sevWay(api.S()) === 'open') return pool('greet.open', X().greetOpen);   // the others went home: nothing that speaks of them
    const S = api.S(), own = face().greet, P = fid === 'static' && farOpen() ? Object.assign({}, own, { usual: [...own.usual, ...X().greet.hostile] }) : own, W = SNSx().crewNews(S, fid), away = api.away ? api.away() : 0;
    const k = S.siege && W.siege !== Math.round(S.siege.postedT || 0) ? 'siege' : W.lost ? 'lost' : W.won ? 'won' : away > SNSx().CREW_TUNE.away && !awayTold.has(fid) ? 'away' : 'usual';
    if (k === 'away') awayTold.add(fid);
    const h = Math.round(away / 3600);
    return pool('greet.' + k, P[k], { time: h < 48 ? `${h} hours` : `${Math.round(h / 24)} days` });
  }
  // STATIC: what has really changed far away is said first (the book's own greetings), else the carrier's
  function staticStart() {
    const S = api.S(), N = SNSx(), c = C();
    let pages = null;
    bannerHide(); bannerWaits = null;
    if (unread()) { N.crewNote(S, 'static'); keep(); reactNext(); return; }   // what STATIC wrote comes first
    if (farOpen()) {
      c.calls.static = (c.calls.static || 0) + 1;
      if (N.sevWay && N.sevWay(S)) c.met.static = 1;
      const e = E();
      if (e && e.broken) { say([words().EMPTY], { you: '' }, () => answers([{ say: '...', tag: 'Close', go: () => close() }])); return; }
      if (!c.met.static) { firstWords(); return; }
      const k = greetKey(N, S, 'static');
      if (/^(freed|lien|sev_)/.test(k.key)) pages = greeting(N, S, 'static').pages;
      N.commsNote(S, 'static', k.state ? { k: k.state } : undefined);
    }
    pages = pages || crewGreet();
    N.crewNote(S, 'static'); keep();
    say(pages, { you: '' }, crewHub);
  }
  // One call. o: { replay: with the answer that was given, nothing stored }
  function call(id, o) {
    if (scenes[id]) { scene = 'scene'; stage = scenes[id]; stage.begin(host, o); return; }
    const S = api.S(), T = crewCall(id), seen = SNSx().crewState(S).seen, lines = (T.open && SNSx().sevWay(S) === 'open' ? T.open : T.lines).slice();
    scene = 'call';
    const was = T.recall ? seen[T.recall[0]] : -1;
    if (was >= 0) lines.splice(1, 0, T.recall[was + 1]);
    const over = a => answers([{ say: sig('talk'), go: () => { you0(''); crewHub(); } }, { say: sig('bye'), tag: 'Close', cls: 'last', go: goodbye }]);
    if (o.replay && !T.options) { say(lines, { you: '' }, over); return; }
    if (o.replay) { const x = T.options[seen[id]] || T.options[0]; say(lines, { you: '' }, () => say(x.reply, { you: x.say }, over)); return; }
    if (!T.options) { SNSx().crewAnswer(S, id, 0); SNSx().crewNote(S, fid); keep(); chipSig = ''; say(lines, { you: '' }, over); return; }   // something to hear, nothing to decide
    say(lines, { you: '' }, () => answers(T.options.map((x, i) => ({
      say: x.say,
      go: () => {
        SNSx().crewAnswer(S, id, i); SNSx().crewNote(S, fid); keep(); chipSig = '';
        if (root.SNST) root.SNST.design(`comms:answer:${fid}`);
        say([...x.reply, ...(T.end || [])], { you: x.say }, firstCall ? firstEnd : over);
        chipsHtml();
      },
    }))));
  }
  // A scene of its own (a call that takes the whole screen over, with its own pictures and buttons): scenes[id] = { begin(host, o), end(),
  // later(), frame(t), key(e), click(e, button), busy() }. It uses the same words, letters, voices, log and keys as every call.
  const scenes = {};
  let stage = null;
  const host = {
    say, answers, clearList, typing: () => typing(), advance, now, esc, media, color, sfx, quiet, keep, relHtml, close: () => close(),
    get el() { return el; }, get Q() { return Q; }, get api() { return api; }, get fid() { return fid; }, get page() { return page; }, get speaking() { return speaking; },
    note: (t, act) => { said.push(act ? { act: 1, t } : { me: 1, t }); },
    you: t => { youSaid = t; if (t) said.push({ me: 1, t }); Q.you.hidden = !t; Q.you.innerHTML = t ? `<b>SIGNAL</b><span>${linesHtml(t)}</span>` : ''; },
    wipe: () => { quiet(); page = null; queue = []; qi = 0; after = null; youSaid = ''; phrase = null; el.classList.remove('waiting'); Q.you.hidden = true; Q.words.innerHTML = ''; result(''); clearList(); setTalk(false); },
    // somebody else is on the line. pic: false leaves the window as it is
    speaker: (f, o) => { o = o || {}; fid = f; firstPage = !o.on; el.style.setProperty('--fc', color(f)); Q.plate.children[0].textContent = o.name || X(f).name; Q.plate.children[1].textContent = o.title == null ? X(f).title : o.title; if (o.pic !== false) { setMedia(f); pace(); } waveOn = true; },
  };
  // the first call ends in the base: with the guide, or without
  function firstEnd() {
    scene = 'firstend';
    const s = cast().SIGNAL;
    answers([{ say: s.showMe, go: () => close() }, { say: s.iKnow, tag: 'Hints off', cls: 'last', go: () => { close(); api.hintsOff(); } }]);
  }
  // how much of a subject is still to be said: 2 never asked, 1 more to discuss under it, 0 all of it heard
  const branchSeen = () => SNSx().crewState(api.S()).branch[fid] || {};
  const saidNow = n => (n.choices || []).filter(x => SNSx().crewWhen(api.S(), x.when));   // 1.1.1: never one about something not got yet
  const unsaid = n => { const seen = branchSeen(); return saidNow(n).some(x => !seen[x.id] || unsaid(x)); };
  const stateOf = t => (!(SNSx().crewState(api.S()).topics[fid] || {})[t.id] ? 2 : t.live || unsaid(t) ? 1 : 0);
  const subjectAnswer = t => { const k = stateOf(t); return { say: t.ask, dim: k === 0, tag: t.live ? 'Live' : k === 1 ? 'More to discuss' : k === 0 ? 'Asked' : '', tagCls: k === 1 ? 'soft' : '', go: a => openTopic(t, a) }; };
  const SHOWN = 4;                                         // subjects on the first list; the rest are one tap further
  const lastSubject = {};                                  // the last one each speaker was asked about, this time
  function crewHub(all) {
    scene = 'crew';
    crewTick();
    const S = api.S(), C = SNSx().crewState(S);
    if (C.fresh[fid]) { delete C.fresh[fid]; keep(); chipSig = ''; }   // they are in front of the player now
    chipsHtml();
    const list = SNSx().crewSubjects(S, fid, face()).map((t, i) => [t, i]).sort((p, q) => stateOf(q[0]) - stateOf(p[0]) || p[1] - q[1]).map(p => p[0]);
    // the subject just talked about stays in sight while there is more under it, after the ones never asked
    const held = list.findIndex(t => t.id === lastSubject[fid] && stateOf(t) === 1);
    if (held >= SHOWN && list.length > SHOWN + 1) list.splice(SHOWN - 1, 0, list.splice(held, 1)[0]);
    if (all === true) { scene = 'branch'; answers([...list.slice(SHOWN).map(subjectAnswer), { say: 'Something newer.', tag: 'Back', cls: 'last', go: () => { you0(''); crewHub(); } }]); return; }
    const short1 = list.length <= SHOWN + 1;
    answers([...list.slice(0, short1 ? list.length : SHOWN).map(subjectAnswer),
      short1 ? null : { say: 'Something from before.', tag: `${list.length - SHOWN} more`, go: () => { you0(''); crewHub(true); } },
      fid === 'static' && farOpen() && E() && C && SNSx().commsState(S).met.static ? { say: 'About my account.', tag: 'Accounts', go: () => { you0(''); scene = 'hub'; saysList(); } } : null,
      { say: fid === 'static' ? mine('bye') : sig('bye'), tag: 'Close', cls: 'last', go: goodbye }].filter(Boolean));
  }
  function openTopic(t, a) {
    const S = api.S();
    lastSubject[fid] = t.id;
    SNSx().crewTopic(S, fid, t.id); keep(); crewTick();
    let node = t;
    if (t.live === 'hint') {                               // Caret looks at the game now
      const h = caretNext(SNSx(), S), w = caretSay(SNSx(), S, h); keep();
      node = { id: t.id, lines: w.lines, choices: w.choices, again: h.more ? t : null };
    }
    say(node.lines, { you: a.say }, () => (node.choices ? talkOn([node]) : crewHub()));
  }
  // inside a subject: what can be said back. path = the nodes we are under. What is still unsaid at this level comes first,
  // then what was left unsaid further up, then what has been said here, dimmed and still there to hear again.
  function talkOn(path) {
    scene = 'branch';
    const seen = branchSeen(), at = path.length - 1, here = saidNow(path[at]), opts = [];
    const add = (x, i) => opts.push({ x, i });
    here.filter(x => !seen[x.id]).forEach(x => add(x, at));
    for (let i = at - 1; i >= 0; i--) saidNow(path[i]).filter(x => !seen[x.id]).forEach(x => add(x, i));
    here.filter(x => seen[x.id]).forEach(x => add(x, at));
    answers([...opts.map(({ x, i }) => {
      const done = !!seen[x.id], more = done && unsaid(x);
      return { say: x.ask, dim: done && !more, tag: more ? 'More to discuss' : '', tagCls: 'soft', go: a => {
        SNSx().crewBranch(api.S(), fid, x.id); keep(); chipSig = '';
        const up = path.slice(0, i + 1);
        say(x.lines, { you: a.say }, () => talkOn(x.choices ? [...up, x] : up));
      } };
    }), path[0].again ? { say: 'What else is there?', tag: 'Next', go: a => openTopic(path[0].again, a) } : null,
    { say: 'Back to topics.', tag: 'Topics', cls: 'last', go: () => { you0(''); crewHub(); } }]);
  }

  // ================================================================ STATIC WRITES FIRST (1.1.0)
  // STATIC answers what the player just did. Nine messages in ten only wait in its channel with a count on the button; the
  // few great moments also show a small banner, at most one in REACT_TUNE.banner. The words are comms_text2.js static.react,
  // the state is S.comms.react (kept through a Rollback). Times are the real clock, in seconds.
  // once: one time in the save. major: may raise the banner, and does not wait for the quiet gap. cd: seconds before again.
  const REACT = {
    first_win: { once: true, major: true }, node4: { once: true, major: true }, node8: { once: true, major: true },
    starchart: { once: true, major: true }, rollback: { cd: 300, major: true },   // every restart (1.2.0); it was once in a save, and never in one that had restarted before 1.1.0
    blitz3: { cd: 1800, major: true, text: 'blitz' }, defense: { cd: 1500, major: true },
    blitz: { cd: 1800 }, surge: { cd: 1800 }, flawless: { cd: 1500 }, pullout: { cd: 1200 }, climb: { cd: 1800 },
    beryl: { cd: 1800 }, overkill: { cd: 1800 }, away: { cd: 900 },
  };
  // quiet: between two quiet messages. banner: between two banners. bannerWait: a banner that found no calm moment is dropped.
  // blitz2, blitz3: that many nodes inside that many seconds. surge: points (3 a Hauler job begun, 1 a fuel unit) in surgeIn.
  const REACT_TUNE = { quiet: 180, banner: 28 * 60, bannerMs: 6000, bannerWait: 600, box: 3, away: 4 * 3600,
    blitz2: 600, blitz3: 900, surge: 21, surgeIn: 600, beryl: 3, berylIn: 300, climb: 1200, small: 10, ships: 4 };
  const clockNow = () => Date.now() / 1000;
  const since = (at, t) => (at == null || t < at ? Infinity : t - at);   // a clock that was set back never blocks
  const nodesNow = (SNS, S) => SNS.runNodes(S);
  function reactState(SNS, S) {
    const C = SNS.commsState(S);
    let R = C.react;
    if (!R || typeof R !== 'object' || Array.isArray(R)) {
      R = C.react = { done: {}, at: {}, box: [] };
      // what was already true when these began is not news
      const n = nodesNow(SNS, S), won = (S.stats && S.stats.raidsWon) || 0;
      if (won) R.done.first_win = 1;
      if (n >= 4 || (S.rollbacks || 0)) R.done.node4 = 1;
      if (n >= 8) R.done.node8 = 1;
      if (SNS.galaxyOpen(S)) R.done.starchart = 1;
    }
    if (!R.done || typeof R.done !== 'object') R.done = {};
    if (!R.at || typeof R.at !== 'object') R.at = {};
    if (!Array.isArray(R.box)) R.box = [];
    return R;
  }
  const reactText = key => { const W = words(); return (W && W.static && W.static.react && W.static.react[key]) || null; };
  // One moment happened. Returns { key, major, banner } when a message was left, else null.
  function reactFire(SNS, S, id, t, vars) {
    const d = REACT[id], key = (d && d.text) || id, X0 = d && reactText(key), R = reactState(SNS, S);
    if (!X0) return null;
    if (d.once) { if (R.done[id]) return null; }
    else if (since(R.at[id], t) < d.cd) return null;
    if (!d.major && since(R.quietAt, t) < REACT_TUNE.quiet) return null;
    R.at[id] = Math.floor(t);
    if (d.once) R.done[id] = 1; else R.quietAt = Math.floor(t);
    R.box = R.box.filter(x => x.k !== key && reactText(x.k));
    R.box.push(Object.assign({ k: key, v: SNS.commsPick(S, 'static.react.' + key, X0.msg.length) }, vars));
    while (R.box.length > REACT_TUNE.box) R.box.shift();
    return { key, major: !!d.major, banner: X0.banner || '' };
  }
  const unread = () => (api && api.S() && words() && api.S().comms && api.S().comms.react ? (api.S().comms.react.box || []).filter(x => reactText(x.k)).length : 0);

  // ---- what the player did, read from the save about once a second. M lives for this visit; the save keeps only the marks.
  const reactMemory = () => ({ S: null, was: null, raid: null, nodes: [], ups: [], spends: [] });
  function reactSample(SNS, S) {
    const st = S.stats || {};
    return { won: st.raidsWon || 0, lost: st.lost || 0, nodes: nodesNow(SNS, S), rb: SNS.crewState(S).run | 0, held: st.assaultsHeld || 0,
      spent: (S.premium && S.premium.spent) || 0, fuel: (S.life && S.life.fuel) || 0, jobs: SNS.busyHaulers ? SNS.busyHaulers(S, 'hq') : 0, chart: !!SNS.galaxyOpen(S) };
  }
  // a raid that is over: its object still says how it ended, and who came home
  function reactRaid(M, R, now, was, fire) {
    if (!R || R.test || !R.squads) return;
    const dropped = R.squads.filter(q => q.state !== 'orbit');
    if (!dropped.length) return;
    const fallen = dropped.reduce((a, q) => a + (q.members || []).filter(m => !(m.hp > 0)).length, 0);
    if (R.status === 'victory') {
      if (!R.reclaimId && dropped.length >= REACT_TUNE.ships && (R.buildings || []).length <= REACT_TUNE.small) fire('overkill');
      else if (!R.reclaimId && !fallen && now.won > was.won) fire('flawless');
    } else if (R.status !== 'defeat' && R.status !== 'timeout' && now.lost === was.lost) fire('pullout');
  }
  // the campaign starts again: what STATIC wrote about the run before goes, unread or not. A great moment nobody read may come again when
  // the new run gets there; the first win does not (raids won are counted over all runs).
  function reactRestart(R, now) {
    for (const x of R.box) if (x.k === 'node4' && now.nodes < 4 || x.k === 'node8' && now.nodes < 8 || x.k === 'starchart' && !now.chart) delete R.done[x.k];
    R.box = [];
  }
  // away: seconds the game says it was shut, used on the first look of a visit. t: the real clock.
  function reactWatch(SNS, S, M, t, away) {
    const R = reactState(SNS, S), out = [], fire = (id, vars) => { const f = reactFire(SNS, S, id, t, vars); if (f) out.push(f); return f; };
    const now = reactSample(SNS, S), first = M.S !== S || !M.was, was = M.was;
    const gone = Math.max(R.seen && t > R.seen ? t - R.seen : 0, first && !M.S ? away || 0 : 0);
    const playing = now.won > 0 || now.rb > 0 || S.rollbacks > 0;               // nothing before the first win: the guide has the player's ear
    R.seen = Math.floor(t);
    const rebase = () => { M.S = S; M.was = now; M.raid = S.raid || null; M.nodes = []; M.ups = []; M.spends = []; };
    if (gone >= REACT_TUNE.away && playing) {
      const h = Math.round(gone / 3600);
      fire('away', { x: h < 48 ? `${h} hours` : `${Math.round(h / 24)} days` });
      rebase();
    }
    if (first || gone >= REACT_TUNE.away) { if (first) rebase(); }
    if (now.rb > (was ? was.rb : now.rb)) { reactRestart(R, now); fire('rollback'); R.rbAt = Math.floor(t); rebase(); return out; }
    // the great moments that happen once
    if (now.won >= 1) fire('first_win');
    if (now.nodes >= 4) fire('node4');
    if (now.nodes >= 8) fire('node8');
    if (now.chart) fire('starchart');
    if (first || gone >= REACT_TUNE.away || !playing) { M.was = now; M.raid = S.raid || null; return out; }
    // raids
    if (M.raid && M.raid !== S.raid) reactRaid(M, M.raid, now, was, fire);
    M.raid = S.raid || null;
    // nodes in a burst
    for (let i = was.nodes; i < now.nodes; i++) M.nodes.push(t);
    M.nodes = M.nodes.filter(a => t - a < REACT_TUNE.blitz3);
    if (now.nodes > was.nodes) {
      // just after a Rollback the same burst is the climb back, and STATIC says that
      const climbing = !!R.rbAt && since(R.rbAt, t) < REACT_TUNE.climb;
      if (climbing && now.nodes >= 3 && fire('climb')) { delete R.rbAt; M.nodes = []; }
      else if (M.nodes.length >= 3) { if (fire('blitz3')) M.nodes = []; }
      else if (!climbing && M.nodes.filter(a => t - a < REACT_TUNE.blitz2).length >= 2) fire('blitz');
    }
    // building in a burst
    const pts = 3 * Math.max(0, now.jobs - was.jobs) + Math.max(0, now.fuel - was.fuel);
    if (pts) M.ups.push([t, pts]);
    M.ups = M.ups.filter(a => t - a[0] < REACT_TUNE.surgeIn);
    if (M.ups.reduce((a, u) => a + u[1], 0) >= REACT_TUNE.surge && fire('surge')) M.ups = [];
    // Beryl spent again and again
    if (now.spent > was.spent) M.spends.push(t);
    M.spends = M.spends.filter(a => t - a < REACT_TUNE.berylIn);
    if (M.spends.length >= REACT_TUNE.beryl && fire('beryl')) M.spends = [];
    if (now.held > was.held) fire('defense');
    M.was = now;
    return out;
  }

  // ---- the banner: STATIC's face and one line, for a few seconds. One tap takes the call; left alone it goes.
  let bannerEl = null, bannerT = 0, bannerWaits = null;
  const react = reactMemory();
  function bannerHide() { clearTimeout(bannerT); if (bannerEl) bannerEl.hidden = true; }
  const bannerUp = () => !!(bannerEl && !bannerEl.hidden);
  function bannerShow(text) {
    if (!bannerEl) { bannerEl = document.createElement('div'); bannerEl.id = 'cm-intercept'; bannerEl.hidden = true; bannerEl.setAttribute('role', 'status'); document.body.appendChild(bannerEl); }
    const M = media('static');
    bannerEl.innerHTML = `<button type="button" data-act="comms_open" data-f="static"><span class="cm-face">${M.chip ? `<img src="${M.chip}" alt="" onerror="this.remove()">` : ''}<b>S</b></span><span class="ci-t"><b>STATIC · intercepted</b><span>${esc(text)}</span></span></button>`;
    bannerEl.firstChild.setAttribute('aria-label', `STATIC says: ${text} Open Comms`);
    bannerEl.hidden = false;
    bannerEl.style.top = Math.round(stripBottom() + 6) + 'px';
    sfx('toast');
    clearTimeout(bannerT); bannerT = setTimeout(bannerHide, REACT_TUNE.bannerMs);
  }
  // free: nothing else is asking for the player (the guide may stand by, but is not pointing at anything)
  function reactTick(free) {
    const S = api.S(), N = SNSx(), t = clockNow(), R = reactState(N, S);
    const news = reactWatch(N, S, react, t, api.away ? api.away() : 0);
    const great = news.find(x => x.major && x.banner);
    if (great && since(R.bannerAt, t) >= REACT_TUNE.banner) bannerWaits = { text: great.banner, key: great.key, until: t + REACT_TUNE.bannerWait };
    if (news.length) { chipSig = ''; keep(); }
    if (bannerUp() && (S.raid || !free)) bannerHide();
    if (bannerWaits && (t > bannerWaits.until || !(R.box || []).some(x => x.k === bannerWaits.key))) bannerWaits = null;
    const ringing = !!(lineEl && !lineEl.hidden && !lineMini());
    const due = crewWaits() && N.crewDue(S), callFirst = !!due && !N.crewState(S).rung[due];   // one of the crew about to ring goes first
    if (bannerWaits && free && !S.raid && !ringing && !callFirst && since(R.bannerAt, t) >= REACT_TUNE.banner) {
      R.bannerAt = Math.floor(t); bannerShow(bannerWaits.text); bannerWaits = null; keep();
    }
  }

  // ---- the message, said in STATIC's channel, with what SIGNAL can say back
  function reactNext() {
    const S = api.S(), N = SNSx(), R = reactState(N, S);
    R.box = R.box.filter(x => reactText(x.k));
    const m = R.box[0];
    if (!m) { crewHub(); return; }
    scene = 'react';
    const X0 = reactText(m.k), pages = X0.msg[(m.v | 0) % X0.msg.length].map(p => p.replace(/\{time\}/g, m.x || 'a while'));
    say(pages, { you: '' }, () => {
      // read now: the count goes down, whatever is answered
      const Rn = reactState(N, api.S()), i = Rn.box.findIndex(x => x.k === m.k);
      if (i >= 0) { Rn.box.splice(i, 1); keep(); chipSig = ''; chipsHtml(); }
      answers(X0.replies.map(o => ({ say: o.say, go: a => {
        if (root.SNST) root.SNST.design('comms:react:' + m.k);
        say(o.lines, { you: a.say }, () => {
          const left = unread();
          answers([left ? { say: 'There is more.', tag: `${left} waiting`, go: () => { you0(''); reactNext(); } } : { say: mine('talk'), go: () => { you0(''); crewHub(); } },
            { say: mine('bye'), tag: 'Close', cls: 'last', go: goodbye }]);
        });
      } })));
    });
  }

  // ---- Caret's advice: everything that can be done now, in order of weight. Reads the save; the words are caretHints.
  function caretList(SNS, S) {
    const out = [], add = (key, extra) => out.push(Object.assign({ key, n: 0, x: '' }, extra));
    const base = SNS.activeOutpost && SNS.activeOutpost(S) ? S.activeBase : 'hq';
    const home = id => !!(SNS.isHomeBuilt && SNS.isHomeBuilt(S, id)), open = id => !!(SNS.systemOpen && SNS.systemOpen(S, id));
    const won = (S.stats && S.stats.raidsWon) || 0;
    if (S.siege) add('siege', { x: S.siege.name || 'your base' });
    const pods = (S.supplyPods || []).length; if (pods) add('pods', { n: pods });
    const first = SNS.caretHint(S);                            // the lost raid and the Haulers, as the rules read them
    if (first.key === 'lost') add('lost', { x: first.x });
    const busy = SNS.busyHaulers ? SNS.busyHaulers(S, base) : 0;
    if (busy) add('building', { n: busy });
    const F = SNS.rbFormula(S); if (F.ok && F.ranks >= 1) add('rollback', { n: F.after.rank });
    const dp = Math.floor(S.dp || 0);
    if (dp > 0 && (SNS.DOCTRINE || []).some(d => { const l = (S.doctrine || {})[d.id] || 0; return typeof d.cost === 'function' && l < d.max && d.cost(l) <= dp; })) add('dp', { n: dp });
    if (home('lab') && !(S.lab || []).length) add('research');
    if (open('pipeline')) {
      const n = Object.keys(SNS.BASE_ENGINES || {}).filter(id => SNS.engineOpen(S, id) && SNS.maxEngineFuel(S, id) > 0).length;
      if (n) add('engines', { n });
    }
    const fleet = SNS.flyers ? SNS.flyers(S) : S.dropships || [];   // Dead Air: a benched ship asks for nothing
    const ships = fleet.filter(d => !d.job && Object.values(d.units || {}).reduce((a, v) => a + v, 0) > 0);
    const empty = home('barracks') ? fleet.reduce((a, d) => a + SNS.seatsOpen(S, d), 0) : 0;
    const target = (S.worldBases || []).find(b => !b.cleared);
    if (empty > 0) add('army', { n: empty });
    else if (ships.length && target) add('ready', { x: target.name });
    if (won && open('world') && SNS.dailyStatus && !SNS.dailyStatus(S).cleared) add('daily');
    for (const op of Object.values(S.outposts || {})) {
      if (op.offline || !(SNS.rigRoom(op, true, 'harv') > (op.haulerQueue || 0)) || !SNS.canAfford(S, SNS.outpostRigCost(op, 'harv', 1, S))) continue;
      add('outposts', { x: op.name }); break;
    }
    if (home('dome') && SNS.ensureDome) {
      const D = SNS.ensureDome(S), bed = SNS.bedCost(S);
      if ((isFinite(bed) && D.biomass >= bed) || (SNS.DOME_UP || []).some(u => (D.up[u.id] || 0) < u.max && D.biomass >= SNS.domeUpCost(S, u.id))) add('dome');
    }
    if (open('workshop') && (SNS.WORKSHOP || []).some(w => SNS.workshopAffordN(S, w.id, 1) >= 1)) add('workshop');
    if (SNS.galaxyOpen(S) && S.galaxy && S.galaxy.worlds) {
      const n = Object.values(S.galaxy.worlds).filter(w => w.id !== 'kerros' && !w.owned && !w.fed).length;
      if (n) add('chart', { n });
    }
    if (!out.length) add('calm');
    return out;
  }
  // the next one not yet said in this round; a new round never begins with what was said last
  function caretNext(SNS, S) {
    const list = caretList(SNS, S), C = SNS.commsState(S);
    let said = Array.isArray(C.focus) ? C.focus : [], h = list.find(x => !said.includes(x.key));
    if (!h) { const last = said[said.length - 1]; said = []; h = list.find(x => x.key !== last) || list[0]; }
    C.focus = [...said.filter(k => k !== h.key), h.key].slice(-24);
    h.more = list.length > 1;
    return h;
  }
  // its words: the ways of putting it are taken in turn
  function caretSay(SNS, S, h) {
    const H = cast().caretHints[h.key], ways = [(h.n === 1 && H.one) || H.lines, ...(H.alt || [])];
    const lines = ways[SNS.commsPick(S, 'caret.' + h.key, ways.length)];
    return { lines: lines.map(l => l.replace(/\{n\}/g, h.n).replace(/\{x\}/g, () => h.x)), choices: H.choices };
  }

  // ================================================================ open, close, each frame
  // an unmet speaker is hailed; a chip switches without closing
  function openChannel(f, o) {
    if (!api || !api.S() || !(FIDS.includes(f) || isCrew(f)) || !words()) return false;
    const S = api.S();
    if (S.raid || (!isCrew(f) && !(f === 'static' && cast()) && !SNSx().galaxyOpen(S))) return false;
    if (!isCrew(f) && (f !== 'static' || SNSx().galaxyOpen(S))) SNSx().ensureGalaxy(S);
    build();
    const was = open;
    if (stage) { const s = stage; stage = null; s.end(); }
    if (was) endCall();
    fid = f; open = true; closing = 0; firstCall = !!(o && o.first); callOpt = o && o.call ? o : null; page = null; queue = []; after = null; youSaid = ''; speaking = false; chipSig = '';
    lineHide(); bannerHide();
    el.hidden = false;
    document.body.classList.add('in-channel');             // the guide's card and other small panels step aside (comms.css)
    el.style.setProperty('--fc', color(f));
    el.classList.remove('closing', 'waiting', 'talking');
    el.classList.toggle('firstcall', firstCall);
    el.setAttribute('aria-label', `Channel: ${face().name}, ${!tree() && SNSx().FACTIONS[f] ? SNSx().FACTIONS[f].name : face().title}`);
    Q.why.hidden = true; Q.log.hidden = true; said = []; Q.sr.textContent = ''; clearTimeout(rimT); Q.rim.className = 'cm-rim';
    Q.plate.children[0].textContent = face().name; Q.plate.children[1].textContent = face().title;
    Q.words.innerHTML = ''; Q.you.hidden = true; result(''); clearList(); voiceBtn(); relHtml(); chipsHtml(); setMedia(f, !!(E() && E().broken)); relHtml(); pace();
    sizeWave(); waveLvl = 0; alarmBar();
    if (root.SNST) root.SNST.design('comms:open:' + f);
    if (voiceOn && root.SFX && root.SFX.recorded) root.SFX.recorded('comms_open_' + (isCrew(f) ? 'crew' : f));   // the line opens
    if (!was) el.focus({ preventScroll: true });
    // the first call can come while the 3D world still loads and draws no frames: then this clock lets Wren speak
    clearInterval(idleT); idleT = setInterval(() => { if (!open) clearInterval(idleT); else if (now() - framed > 150) frame(); }, 40);
    // a dark window and the carrier line first, then the picture
    clearTimeout(ACT.t);
    if (api.calm() || (o && o.instant)) { el.classList.remove('opening'); start(); if (o && o.instant) while (typing()) advance(); }
    else { el.classList.add('opening'); ACT.t = setTimeout(() => { if (open && fid === f) { el.classList.remove('opening'); start(); } }, was ? 260 : 400); }
    return true;
  }
  // An attack goes before every talk: a red bar above the picture, which takes its own row, so nothing of the talk is covered
  let alarmSig = '';
  function alarmBar() {
    const a = api.alarm ? api.alarm() : null, s = a ? [a.title, a.text, a.go].join('|') : '';
    if (s === alarmSig) return;
    const same = a && !Q.alarm.hidden && Q.alarm.firstChild && Q.alarm.firstChild.textContent === a.title;
    alarmSig = s; Q.alarm.hidden = !a; el.classList.toggle('alarm', !!a);
    if (same) { Q.alarm.children[1].textContent = a.text; return; }                   // only its seconds changed: a finger may be on it
    if (a) { Q.alarm.innerHTML = `<b>${esc(a.title)}</b><span>${esc(a.text)}</span><i aria-hidden="true">${esc(a.go)}</i>`; Q.alarm.setAttribute('aria-label', `${a.title}. ${a.text} ${a.label}`); }
    sizeWave(); more();
  }
  // One tap: the channel closes and the attack is in front of the player. No answer is counted, and a call that was still open rings again.
  function toAlarm() {
    if (!open) return;
    const id = isCrew(fid) && SNSx().crewDue(api.S());
    firstCall = false;
    if (id && SNSx().crewWho(id) === fid) { delete SNSx().crewState(api.S()).rung[id]; lineAt = -Infinity; }
    sfx('click'); close(); api.toAlarm();
  }
  function endCall() {
    clearTimeout(ACT.t);
    quiet(); setTalk(false); Q.log.hidden = true; said = [];
    if (isCrew(fid)) {
      const S = api.S();
      if (firstCall && !('boot' in SNSx().crewState(S).seen)) SNSx().crewAnswer(S, 'boot', -1);   // skipped: past, and never quoted
      firstCall = false; callOpt = null;
      if (SNSx().crewMet(S, fid)) SNSx().crewNote(S, fid);
    } else {
      if (tree()) SNSx().crewNote(api.S(), fid);
      if (C().met[fid] && (fid !== 'static' || farOpen())) SNSx().commsNote(api.S(), fid);
    }
    keep();
  }
  function close() {
    if (!open) return;
    if (stage) { const s = stage; stage = null; s.end(); }
    endCall();
    document.body.classList.remove('in-channel');
    clearInterval(idleT);
    open = false; closing = 0; page = null; after = null; list = []; scene = '';
    el.classList.add('closing');
    ACT.t = setTimeout(() => { if (open) return; el.hidden = true; el.classList.remove('closing', 'opening', 'waiting'); dropMedia(); Q.back.style.backgroundImage = ''; Q.words.innerHTML = ''; clearList(); }, api.calm() ? 0 : 200);
    if (voiceOn && root.SFX && root.SFX.recorded) root.SFX.recorded('comms_close');
    if (api.closed) api.closed(fid);
  }
  // called once per display frame by ui.js while a channel is open, in place of the 3D world
  let framed = 0, idleT = 0;
  // the syllables that are due by x: each waits until the one before is over (a slow picture, a fast text speed); of several that
  // wait, only the last is spoken. Returns the next index.
  function due(syl, i, x, t) {
    while (i < syl.length && syl[i].t <= x) {
      if (i + 1 < syl.length && syl[i + 1].t <= x) { i++; continue; }
      if (t < busy) break;
      syllable(syl[i].v, syl[i].vi); waveLvl = 1; i++;
    }
    return i;
  }
  function frame() {
    if (!open) return;
    const t = framed = now();
    warm();
    if (!Q.log.hidden) {                                    // the talk stands still behind the log; an attack still shows its bar
      if (api.S().raid) close(); else if (t - tickAt >= 250) { tickAt = t; alarmBar(); }
      return;
    }
    if (page && !page.done) {
      // the page's own clock: it starts with the first picture that shows it, and a slow moment (saving, loading) holds it instead of
      // swallowing the first letters and syllables
      const g = page, k = speed(), at = g.plan.at;
      if (g.seen) g.x += Math.min(FRAME_MAX, Math.max(0, (t - g.seen) / 1000)) * (k === Infinity ? 4 : k);
      g.seen = t;
      const x = g.x;
      g.si = due(g.plan.syl, g.si, x, t);
      let n = Math.max(0, g.n); while (n < at.length && at[n] <= x) n++;
      if (!g.late && x >= at[g.w0] + 0.5) { g.late = true; g.dirty = true; }
      if (n >= at.length && g.late && x >= g.plan.end && (g.w0 < 0 || x >= at[g.w0] + 1.3) && (t >= busy || (VOICES[fid] || VOICES.static).over)) finishPage(); else paint(n);
    }
    if (phrase) {
      if (!phrase.t0) phrase.t0 = t;
      const n = phrase.si; phrase.si = due(phrase.syl, n, (t - phrase.t0) / 1000, t); if (phrase.si > n) waveOn = true;
      if (phrase.si >= phrase.syl.length && t >= busy) { phrase = null; quiet(); }
    }
    waveLvl *= speaking ? 0.955 : 0.88;
    drawWave(t / 1000);
    if (closing && t > closing) { close(); return; }
    if (stage) { stage.frame(t); return; }                  // no contacts, no alert and no other matter during a scene
    if (t - tickAt < 250) return;
    tickAt = t;
    if (api.S().raid) { close(); return; }
    for (const e of el.querySelectorAll('[data-gtimer]')) { const v = api.time(api.timer(e.dataset.gtimer)); if (e.textContent !== v) e.textContent = v; }
    for (const e of el.querySelectorAll('[data-have]')) { const v = `(have ${api.fmt(SNSx().diploStock(api.S(), e.dataset.have))})`; if (e.textContent !== v) e.textContent = v; }
    const part = el.querySelector('[data-wait]');           // the next part of a story: the time runs, and when it is up the subject opens
    if (part) { const w = SNSx().commsTaleWait(api.S(), fid); if (w) { const v = partIn(w); if (part.textContent !== v) part.textContent = v; } else if (scene === 'talk' && t - inputAt > 1500) talk(); }
    relHtml(); chipsHtml();
    alarmBar();
    // a subject came or went while the hub is up: show it, never under a finger that is about to tap
    if (scene === 'hub' && listens() && list.length && t - inputAt > 1500 && signature() !== hubSig) hub(true);
  }
  // the keyboard: 1 to 5 answer, Enter or Space goes on, the arrows walk the answers, Esc goes back, then closes
  function key(e) {
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return open;
    const k = e.key;
    if (k === 'Tab') {
      const b = [...(Q.log.hidden ? el : Q.log).querySelectorAll('button')].filter(x => x.offsetParent), i = b.indexOf(document.activeElement);
      e.preventDefault(); if (b.length) b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
      return true;
    }
    if (root.SFX) root.SFX.unlock();
    if (!Q.log.hidden) { if (k === 'Escape') { e.preventDefault(); sfx('click'); logClose(); } return true; }   // the arrows scroll it
    if (stage && stage.key(e)) { keyed = true; return true; }
    if (k === 'Escape') { e.preventDefault(); inputAt = now(); if (!Q.why.hidden) { Q.why.hidden = true; relHtml(); } else if (typing() || ['hub', 'first', 'start', 'bye', 'survey', 'call', 'firstend', 'crew', 'react'].includes(scene) || !list.length) close(); else { sfx('click'); you0(''); if (scene === 'branch') crewHub(); else hub(); } return true; }
    if (/^[1-9]$/.test(k)) { if (!e.repeat && list[+k - 1]) { keyed = true; choose(+k - 1); } e.preventDefault(); return true; }
    if (k === 'Enter' || k === ' ') {
      const f = document.activeElement, b = f && f !== el && el.contains(f) && f.closest('button');
      if (typing() || !b) { keyed = true; e.preventDefault(); if (!e.repeat) advance(true); }
      // an answer is final: the key that ended the text, still held or pressed a second time, must not give one unread
      else if (b.dataset.cm === 'ans' && (e.repeat || now() - listAt < 400)) e.preventDefault();
      return true;                                          // on a button the browser's own click does it
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      const b = [...Q.list.querySelectorAll('.cm-ans')], i = b.indexOf(document.activeElement);
      e.preventDefault(); keyed = true; listAt = 0; if (b.length) b[i < 0 ? 0 : (i + (k === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus();
      return true;
    }
    return true;                                            // no game key works behind an open channel
  }
  const back = () => { if (!open) return false; if (!Q.log.hidden) logClose(); else if (stage) stage.back(); else close(); return true; };

  // ================================================================ DOORS
  // What waits with a faction: a request not answered, a treaty ready to sign, a move that hits the player, a question
  function matters(f) {
    if (isCrew(f)) return crewWaits() === f ? ['crew:' + SNSx().crewDue(api.S())] : [];
    const S = api.S(), N = SNSx(), g = S.galaxy;
    if (!g || !g.empires || !g.empires[f] || !N.galaxyOpen(S)) return [];
    const e = g.empires[f], out = [];
    if (e.broken) return out;
    if (listens(f) && e.treaty < 3) {
      if (e.met && e.req && !e.req.accepted) out.push('req:' + e.req.id);
      if (e.met && !N.treatyBlock(S, f)) out.push(`treaty:${f}:${e.treaty + 1}`);
    }
    if (e.intent && N.intentHitsYou(S, f)) out.push(`move:${f}:${e.intent.target}`);
    const q = open && justMet === f ? null : N.commsAskDue(S, f);
    if (q) out.push(`ask:${f}:${q}`);
    return out;
  }
  const waiting = () => [...CREW_IDS, ...FIDS].reduce((n, f) => n + matters(f).length, 0) + unread();   // and what STATIC wrote
  // the channel the Star Chart's head button opens: someone who waits, else the last one spoken to, else the first met
  function best(home) {
    // from the Star Chart, STATIC's post does not take the place of a first hail: its chip carries the count until then
    const c = C(), who = crewWaits(), f = (home && (who || (unread() && 'static'))) || FIDS.find(x => matters(x).length) || who || (unread() && Object.keys(c.met).some(k => FIDS.includes(k) && k !== 'static') ? 'static' : null);
    if (f) return f;
    if (home && fresh().length) return fresh()[0];          // the dot on the button leads to the one with something new
    if (home && cast()) {                                  // the door in the base: the crew first
      const L = SNSx().crewState(api.S()).last, k = CREW_IDS.filter(x => L[x] && !gone(x) && SNSx().crewMet(api.S(), x)).sort((a, b) => (L[b].t || 0) - (L[a].t || 0))[0];
      if (k || !SNSx().galaxyOpen(api.S())) return k || 'wren';
    }
    const last = Object.keys(c.last).sort((a, b) => (c.last[b].t || 0) - (c.last[a].t || 0))[0];
    return last || LISTENERS.find(x => E(x) && E(x).met) || 'mycelia';
  }
  // the wide card on top of the Faction tab
  function card(f) {
    const F = X(f), M = media(f), e = E(f), met = !!C().met[f], n = matters(f).length;
    const mood = e && e.broken ? 'Nobody answers any more' : !met ? words().NO_CONTACT : f === 'vex' || f === 'static' ? 'On the line' : ({ hostile: 'Cold last time', wary: 'Careful with you', neutral: 'Polite so far', cordial: 'Glad to hear you', trusted: 'Waiting to hear from you', allied: 'Always there for you', federated: 'One of you now' })[bandOf(f)] || '';
    return `<div class="cm-card" style="--fc:${color(f)}"><div class="cm-cpic">${M.poster ? `<img src="${M.poster}" alt="" decoding="async" onerror="this.remove()">` : ''}<b class="cm-cini">${esc(F.name.replace(/^The /, '').charAt(0))}</b></div>
      <div class="cm-cbody"><b>${esc(F.name)}</b><span>${esc(F.title)}</span><small>${esc(mood)}</small><button class="btn ${n ? 'primary' : ''}" data-act="comms_open" data-f="${f}">${met || (e && e.broken) ? 'Open channel' : 'Hail them'}${n ? `<i class="cm-n">${n}</i>` : ''}</button></div></div>`;
  }

  // ---- the small line: somebody would like a word. At most once in 20 minutes, never into a fight, a dialog or the first ten
  // minutes of a new game. 25 Dec 2026: a call nobody took is not lost. After a few seconds the line folds into the caller's
  // small picture at the right edge of the base; it stays there until the call is taken or closed with the ×.
  const LINE_MS = 8000, LINE_GAP = 1200, LINE_FIRST = 600, LINE_CREW = 300;   // the crew may ring again after five minutes, once for each call
  let lineEl = null, lineT = 0, lineP = 0, known = null, lineAt = -Infinity, checkAt = 0;
  let sign = null, shut = {};                              // sign: the faction whose sign waits and for what; shut: what the player closed
  function lineHide() { clearTimeout(lineT); clearInterval(lineP); if (lineEl) lineEl.hidden = true; lineBox(); }
  // where the plate stands, for the bubbles of the base: they step out from under it (world3d.js callAside)
  function lineBox() {
    const v = document.getElementById('view'), o = v ? v.getBoundingClientRect() : { left: 0, top: 0 };
    const b = lineEl && !lineEl.hidden ? [...lineEl.children].map(e => e.getBoundingClientRect()).filter(r => r.width > 2) : [];
    root.__uiCall = b.length ? { l: Math.min(...b.map(r => r.left)) - o.left - 4, t: Math.min(...b.map(r => r.top)) - o.top - 4, r: Math.max(...b.map(r => r.right)) - o.left + 4, b: Math.max(...b.map(r => r.bottom)) - o.top + 4 } : null;
  }
  const lineMini = () => !!(lineEl && lineEl.classList.contains('mini'));
  function signNow() {                                      // who still waits after the line has folded
    const S = api.S(), who = crewWaits(), id = who && SNSx().crewDue(S), rung = who && SNSx().crewState(S).rung[id];
    if (who && rung === 1) return who;
    if (sign && !shut[sign.k] && matters(sign.f).includes(sign.k)) return sign.f;
    sign = null; return null;
  }
  function signShut() {
    const S = api.S(), f = lineEl && lineEl.dataset.f, id = isCrew(f) && SNSx().crewDue(S);
    if (id) SNSx().crewState(S).rung[id] = 2; else if (sign) shut[sign.k] = 1;
    lineHide();
  }
  function miniTick(ok) {
    const f = ok ? signNow() : null;
    if (!f) { if (lineMini()) lineHide(); return; }
    if (lineEl && !lineEl.hidden && (!lineMini() || lineEl.dataset.f === f)) { if (lineMini()) linePlace(); return; }
    lineShow(f, true);
  }
  // o.stay: a scene rings until it is answered, and says "Not now" in place of the cross (o.not: what that does)
  function lineShow(f, mini, o) {
    if (!lineEl) { lineEl = document.createElement('div'); lineEl.id = 'comms-line'; lineEl.hidden = true; document.body.appendChild(lineEl); lineEl.addEventListener('click', e => { if (e.target.closest('.cl-x')) { e.stopPropagation(); signShut(); } }); }
    const M = media(f), crew = isCrew(f), nm = crew ? X(f).name : SNSx().FACTIONS[f].name.replace(/^The /, ''), who = crew ? short(f) : f === 'static' ? 'STATIC' : 'The ' + short(f);
    lineEl.innerHTML = `<button data-act="comms_open" data-f="${f}" style="--fc:${color(f)}" title="${esc(nm)}"><span class="cm-face">${M.chip ? `<img src="${M.chip}" alt="" onerror="this.remove()">` : ''}<b>${esc(initial(f))}</b></span><span class="cl-t">${esc(who)}<i> ${crew ? 'is calling' : 'would like a word'}</i></span></button>${o && o.stay ? '<button class="cm-notnow" type="button">Not now</button>' : `<button class="cl-x" type="button" style="--fc:${color(f)}" aria-label="Close this call" title="Not now">✕</button>`}`;
    if (o && o.stay) lineEl.lastChild.addEventListener('click', e => { e.stopPropagation(); sfx('click'); lineHide(); o.not(); });
    lineEl.firstChild.setAttribute('aria-label', `${who} ${crew ? 'called' : 'would like a word'}. Take the call`);
    lineEl.hidden = false; lineEl.dataset.f = f; lineEl.classList.toggle('mini', !!mini);
    linePlace(); clearInterval(lineP);
    if (mini) return;
    lineP = setInterval(linePlace, 200);   // the guide's card may grow a line meanwhile
    sfx('toast');
    clearTimeout(lineT); if (!(o && o.stay)) lineT = setTimeout(() => { clearInterval(lineP); if (lineEl && !lineEl.hidden) { lineEl.classList.add('mini'); linePlace(); } }, LINE_MS);
  }
  function stripBottom() {                                  // the bottom of whatever already holds the strip below the top bar
    let top = 0;
    for (const e of [document.querySelector('.top-rail'), ...document.querySelectorAll('#overlay .grp-strip, #overlay .scr-bar'), ...['worldbar', 'nextline', 'buildbanner'].map(i => document.getElementById(i))]) { const r = e && !e.hidden ? e.getBoundingClientRect() : null; if (r && r.width > 2 && r.top < 150) top = Math.max(top, r.bottom); }
    return top;
  }
  function linePlace() {
    lineEl.style.top = Math.round(stripBottom() + 6) + 'px';
    // a list on an upright phone starts right under the tabs: there the sign lies on the goal row and covers no card
    const strip = document.querySelector('#overlay .grp-strip'), goal = innerWidth <= 560 && !lineMini() && strip && strip.getClientRects().length && !document.querySelector('#overlay .gal-map') && document.querySelector('.tr-guide'), gr = goal && goal.getBoundingClientRect();
    lineEl.classList.toggle('on-goal', !!(gr && gr.width > 2)); if (gr && gr.width > 2) lineEl.style.top = Math.max(0, Math.round(gr.bottom - lineEl.firstChild.offsetHeight)) + 'px';
    const cb = document.querySelector('#coach:not([hidden]) .co-bubble'), a = cb && cb.getBoundingClientRect(), z = lineEl.firstChild.getBoundingClientRect();   // and never under the guide's card
    if (a && a.width && a.left < z.right && a.right > z.left && a.top < z.bottom + 6 && a.bottom > z.top - 6) lineEl.style.top = Math.round(a.bottom + 8) + 'px';
    lineBox();
  }
  // ui.js calls this now and then while no channel is open; free = no raid, fight, dialog, guide card or title screen is up
  // (crewFree: the same for the crew, who may also call while the guide is up)
  function watch(free, onChart, crewFree, mini) {
    const t = now();
    if (open || t - checkAt < 1000 || !api || !api.S()) return;
    checkAt = t;
    crewTick();
    reactTick(crewFree);
    if (bannerUp()) return;                                // one thing at a time: a caller waits the few seconds
    if (lineMini() || !lineEl || lineEl.hidden) miniTick(mini);
    const ringing = !!(lineEl && !lineEl.hidden && !lineMini());
    const S = api.S(), who = crewWaits(), rung = who && SNSx().crewState(S).rung, id = who && SNSx().crewDue(S);
    if (ringing && isCrew(lineEl.dataset.f)) { if (!crewFree) { lineHide(); lineAt = -Infinity; if (who) delete rung[id]; } return; }   // cut short: it rings again later
    if (id && scenes[id]) { if (crewFree) lineShow(who, false, { stay: true, not: () => scenes[id].later() }); return; }   // a scene rings until it is answered
    if (who && crewFree && !rung[id] && !(S.t >= lineAt && S.t - lineAt < LINE_CREW)) { rung[id] = 1; lineAt = S.t; lineShow(who); return; }
    if (!SNSx().galaxyOpen(S) || !S.galaxy) { known = null; return; }
    const cur = FIDS.flatMap(f => matters(f).map(k => [f, k]));
    if (!known || onChart) { known = new Set(cur.map(x => x[1])); if (ringing || onChart) lineHide(); return; }   // what already waited at the start is no news, and the Star Chart shows the count itself
    if (!free) { if (ringing) lineHide(); return; }
    if (S.t < LINE_FIRST && !(S.rollbacks > 0)) return;
    if (S.t - lineAt < LINE_GAP && S.t >= lineAt) return;
    const next = cur.find(x => !known.has(x[1]));
    if (!next) { known = new Set(cur.map(x => x[1])); return; }
    known = new Set(cur.map(x => x[1])); lineAt = S.t; sign = { f: next[0], k: next[1] };
    lineShow(next[0]);
  }

  // dev hook (#comms=<id>&state=<name>, never in a release build): puts the save where that picture needs it
  function devState(f, name) {
    const S = api.S(), N = SNSx(), g = N.ensureGalaxy(S), e = g.empires[f], c = N.commsState(S);
    for (const b of S.worldBases) b.cleared = true;   // the Star Chart needs all of Kerros
    if (isCrew(f)) {                                       // everything up to that call is past, answered with the first answer
      const K = N.crewState(S), i = N.CREW_CALLS.findIndex(x => x[0] === name);
      K.old = 0; K.seen = {}; N.CREW_CALLS.forEach((x, k) => { if (x[0] !== 'bootold' && (i < 0 || k < i)) K.seen[x[0]] = 0; });
      return;
    }
    if (name === 'first') { delete c.met[f]; return; }
    c.met[f] = 1; c.askAt[f] = S.t;
    if (e) e.met = true;
    if (name === 'broken' && e) e.broken = true;
    const D0 = N.ensureDome(S); D0.biomass = Math.max(D0.biomass || 0, 900);
    if (!listens(f)) { if (name === 'move' && f === 'null') { for (const w of Object.values(g.worlds)) { if (w.id === 'kerros' || w.kind === 'capital') continue; const was = w.owned; w.owned = true; e.intent = { kind: 'hush', target: w.id, left: 7440 }; if (N.intentValid(S, f)) { w.faction = 'signal'; break; } w.owned = was; e.intent = null; } } return; }
    const rel = { hostile: -62, wary: -20, cordial: 31, trusted: 66, allied: 93 }[name];
    if (rel != null) { e.treaty = rel > 70 ? 2 : rel > 40 ? 1 : 0; e.rel = rel; }
    if (name === 'federated') { e.treaty = 3; e.rel = 100; }
    if (name === 'full' || name === 'treaty') e.rel = 27;
    if (name === 'full' || name === 'request') { if (f === 'abyssal') { e.pastTreaty = 1; N.offerRequest(S, f); } else N.offerRequest(S, f, f === 'mycelia' ? 'feed' : 'records'); }
    if (name === 'full') c.askAt = {};
    if ((name === 'full' || name === 'move') && f !== 'abyssal') for (const w of Object.values(g.worlds)) { e.intent = { kind: f === 'mycelia' ? 'bloom' : 'seal', target: w.id, left: 7440 }; if (N.intentValid(S, f)) break; e.intent = null; }
    if (name === 'question') c.askAt = {};
    if (name === 'notyet') e.rel = 14;
    if (name === 'topic' || name === 'closed') e.rel = 14;
  }
  // goes on to the named scene once the channel is up
  function devScene(name) {
    if (isCrew(fid)) { if (crewCall(name)) call(name, {}); while (typing()) advance(); if (name === 'asked') { crewHub(); choose(0); while (typing()) advance(); } if (name === 'usual') { crewHub(); } return; }
    const go = { request, treaty, notyet: treaty, move, question, gifts, talk: () => talk(), closed: () => { talkPage = 1; talk(); }, topic: () => (listens() ? topic(X().topics[0]) : choose(0)), rel: () => { Q.why.hidden = false; relHtml(); }, bye: goodbye }[name];
    while (typing()) advance();
    if (go) { if (name === 'move' && !listens()) return; you0(''); go(); while (typing()) advance(); }
  }

  function init(a) { api = a; }
  return {
    init, open: openChannel, close, back, key, frame, watch, matters, waiting, fresh, best, card,
    // the page adds a scene; holds(): the game's clock stands still while one plays
    addScene: (id, s) => { scenes[id] = s; }, holds: () => !!stage, lineHide, S: () => (api ? api.S() : null),
    isOpen: () => open, ringing: () => !!(lineEl && !lineEl.hidden && !lineMini()) || bannerUp(), unread,
    get faction() { return fid; }, get scene() { return scene; },
    __qa: { REACT, REACT_TUNE, reactState, reactFire, reactWatch, reactMemory, caretList, caretNext, caretSay, bannerShow, settleVoice: f => settle(f), marks,CREW_IDS, crewCall, crewWaits, lineStarts, splitPage, UNDER, voiceUnder, fill, pagesOf, greetKey, greeting, planSpeech, renderVoice, VOICES, FIDS, LISTENERS, devState, devScene, advance, typing, lineShow, effRel, choose, show: p => { scene = 'topic'; say([p], { you: '', instant: true }, null); }, speak: p => { scene = 'topic'; say([].concat(p), { you: '' }, null); }, state: () => ({ fid, scene, open, n: list.length, typing: typing(), voiceOn, spoken, cuts, bed: !!bed0, sounding: !!now0, said: said.slice(), video: !!vid, list: list.map(a => ({ say: a.say, tag: a.tag || '', off: a.off || '' })) }) },
  };
});
