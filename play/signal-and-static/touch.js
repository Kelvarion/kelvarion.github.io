// The answer to the finger (items 152, 154, 159, 161 and 168): vibration on phones, the press every button makes, the
// "not enough" answer and the loot that flies in. Sound stays in sfx.js; this file makes none.
//   SNSTouch.cue(name, arg)   called by SFX.play for every interface cue, before the sound switch: a muted phone still ticks
//   SNSTouch.raid(R) / .defense(bd)   what happens in a fight, read from the state a few times a second
//   SNSTouch.deny(button, missing)    a small shake, the short resource lit in the top bar, "+40" above it
// The vibration core (Buzzer) has no page in it, so tests/touch_test.cjs runs it in Node with a clock of its own.
(function (root, make) {
  const T = make(root);
  if (typeof module === 'object' && module.exports) module.exports = T;
  root.SNSTouch = T;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const doc = root.document || null, KEY = 'sns_haptics';

  // ---------------------------------------------------------------- vibration
  // on/off in milliseconds, the first value is on. Rank: 0 a light tick, 1 something done, 2 something that matters,
  // 3 the end of a fight or an alert. note: 1 = a notice, which stays (shortened) when the phone asks for less movement.
  const PAT = {
    tap: [[6], 0], order: [[8], 0], tick: [[10], 0], ready: [[10], 0], hit: [[8], 0], lost: [[10], 0],
    buy: [[8], 1], buyMid: [[12], 1], buyBig: [[14, 30, 22], 1], level: [[12], 1, 1], open: [[12], 1],
    deny: [[18, 40, 18], 1, 1], pop: [[14], 1], place: [[18], 1], stamp: [[20], 1], launch: [[25], 1], land: [[35], 1], go: [[40], 2],
    built: [[15, 40, 30], 1, 1], done: [[12, 40, 22], 1, 1], unlock: [[12, 30, 12, 30, 24], 2, 1], rollback: [[20, 30, 20, 30, 60], 2, 1],
    blast: [[45, 30, 70], 2], firewall: [[30, 50, 60], 2, 1], squadDown: [[50, 40, 50], 2, 1],
    alert: [[40, 60, 40, 60, 40], 3, 1], win: [[20, 60, 20, 60, 40], 3, 1], loss: [[90], 3, 1], defLost: [[60, 60, 30], 3, 1],
  };
  const GAP = 80, WINDOW = 10000, CEIL = 12, CEIL_LIGHT = 8;   // twelve in ten seconds; the light ticks leave four for what matters
  // o: { send(pattern), now(), after(fn, ms), able(), on(), away(), calm(), low() }
  function Buzzer(o) {
    let last = -1e9, until = -1e9, rank = -1, held = null, times = [];
    const log = [];
    const total = p => p.reduce((a, b) => a + b, 0);
    function shape(name) {
      const P = PAT[name]; if (!P) return null;
      let p = P[0];
      if (o.calm()) { if (!P[2]) return null; p = p.map((v, i) => i % 2 ? v : Math.min(v, 60)); }   // less movement: notices only
      if (o.low()) p = [Math.min(p[0], 40)];                                                        // a weak phone: one short tick
      return p;
    }
    function fire(name, t) {
      const p = shape(name), r = PAT[name][1];
      if (!p) return false;
      times = times.filter(x => t - x < WINDOW);
      if (times.length >= (r ? CEIL : CEIL_LIGHT)) return false;
      if (o.send(p.length === 1 ? p[0] : p) === false) return false;
      last = t; until = t + total(p); rank = r; times.push(t);
      log.push([Math.round(t), name, p.join(' ')]); if (log.length > 400) log.shift();
      return true;
    }
    const allowed = () => o.able() && o.on() && !o.away();
    function buzz(name) {
      if (!PAT[name] || !allowed()) return false;
      const t = o.now(), r = PAT[name][1];
      if (held) { if (r > PAT[held][1]) held = name; return false; }          // one waits already: the weightier of the two goes
      if (t < until && r <= rank && rank > 0) return false;                  // never cuts into a running pattern that matters as much
      if (t - last < GAP) {
        if (r <= rank) return false;
        held = name;                                                         // "bought" straight after "pressed": it waits out the gap
        o.after(() => { const n = held; held = null; if (n && allowed()) fire(n, o.now()); }, GAP - (t - last) + 1);
        return false;
      }
      return fire(name, t);
    }
    return { buzz, log, stop() { held = null; } };
  }

  // ---- the page's own buzzer
  const mq = q => { try { return !!(root.matchMedia && root.matchMedia(q).matches); } catch (_) { return false; } };
  const calm = () => (root.SNSMotion ? root.SNSMotion.less() : mq('(prefers-reduced-motion: reduce)'));
  const low = () => { try { return !!(root.World && root.World.getQuality && root.World.getQuality() === 'low'); } catch (_) { return false; } };
  // a phone or a tablet: the finger is the main pointer. A desktop browser has navigator.vibrate too, and must stay still.
  const able = () => !!(root.navigator && typeof root.navigator.vibrate === 'function') && mq('(pointer: coarse)');
  // a browser refuses to vibrate, with an error in its log, until the page has had a first tap (a call that rings on loading)
  const tapped = () => { const u = root.navigator && root.navigator.userActivation; return !u || u.hasBeenActive; };
  let onPref = null;
  const on = () => { if (onPref == null) { try { onPref = root.localStorage.getItem(KEY) !== '0'; } catch (_) { onPref = true; } } return onPref; };
  function setOn(v) {
    onPref = !!v;
    try { root.localStorage.setItem(KEY, v ? '1' : '0'); } catch (_) { /* this session only */ }
    if (!v) { B.stop(); try { root.navigator.vibrate(0); } catch (_) { /* no such thing here */ } } else buzz('done');
  }
  const B = Buzzer({
    send: p => { try { return root.navigator.vibrate(p); } catch (_) { return false; } },
    now: () => (root.performance ? root.performance.now() : Date.now()), after: (f, ms) => root.setTimeout(f, ms),
    able, on, calm, low, away: () => !!(doc && doc.hidden) || !tapped(),
  });
  const buzz = n => { try { return B.buzz(n); } catch (_) { return false; } };
  if (doc) doc.addEventListener('visibilitychange', () => { if (doc.hidden) { B.stop(); if (able() && tapped()) try { root.navigator.vibrate(0); } catch (_) { /* */ } } });

  // What each interface cue feels like. A cue that is not here (a click, a tab, a notice, Caret) has no vibration.
  const CUE = {
    press: 'tap', build_place: 'place', build_done: 'built', research_done: 'done', milestone: 'unlock', unlock: 'unlock', jackpot: 'unlock', pod_pop: 'pop',
    deny: 'deny', launch: 'launch', radio_order: 'order', squad_order: 'order', away_open: 'open', sweep_warn: 'alert', level_up: 'level', ready: 'ready',
    stamp: 'stamp', rollback: 'rollback', sweep_win: 'win', def_win: 'win', victory: 'win', defeat: 'loss', def_lost: 'defLost', loss: 'defLost', strike: 'launch', hq_laser: 'launch',
    coalition_strike: 'blast', loot_in: 'tick',
  };
  function cue(name, arg) {
    if (name === 'buy') { const f = typeof arg === 'number' ? arg : 0.03; return buzz(f >= 0.5 ? 'buyBig' : f >= 0.15 ? 'buyMid' : 'buy'); }
    // in a raid the chime of a new stage waits a moment: the firewall's own pattern goes first, and then speaks for both
    if (name === 'milestone' && RD) { root.setTimeout(() => { if (root.performance.now() - RAIDBIG > 1200) buzz('unlock'); }, 120); return true; }
    return CUE[name] ? buzz(CUE[name]) : false;
  }

  // ---- a raid, read from its state: landings, losses, the firewall, the heavy falls
  let RD = null, RAIDBIG = -1e9;   // the raid being watched; when its firewall fell
  function raid(R, say) {
    const go = say || buzz;
    if (!R) { RD = null; return; }
    const t = R.t || 0;
    if (!RD || RD.R !== R) { RD = { R, at: -1, sq: new Map(), gone: new Set(), up: !!R.uplink, first: true }; }
    if (t - RD.at < 0.06 && !RD.first) return;
    RD.at = t;
    const first = RD.first; RD.first = false;
    let hit = false, lost = false;
    for (const q of (R.squads || [])) {
      let hp = 0, n = 0;
      for (const m of (q.members || [])) if (m.hp > 0) { hp += m.hp; n++; }
      const w = RD.sq.get(q.id);
      if (w && R.status === 'active') {
        if (q.state === 'wiped' && w.state !== 'wiped') go('squadDown');
        else if (q.state === 'deployed' && w.state === 'dropping') go('land');
        else if (q.state === 'dropping' && w.state === 'orbit') go('launch');
        else if (q.state === 'deployed') { if (n < w.n) lost = true; else if (hp < w.hp * 0.96) hit = true; }
      }
      RD.sq.set(q.id, { hp, n, state: q.state });
    }
    if (lost) { if (t - (RD.lostAt || -9) >= 0.5) { RD.lostAt = t; go('lost'); } }
    else if (hit && t - (RD.hitAt || -9) >= 0.34) { RD.hitAt = t; go('hit'); }
    for (const b of (R.buildings || [])) if (b.destroyed && !RD.gone.has(b)) { RD.gone.add(b); if (!first && (b.isCore || b.r >= 2.1)) go('blast'); }
    if (!!R.uplink !== RD.up) { RD.up = !!R.uplink; if (RD.up && !first) { RAIDBIG = root.performance ? root.performance.now() : 0; go('firewall'); } }
  }
  // ---- the live defense: five ticks, the landing, the alarm at three quarters, half and a quarter, squads down, a wall broken,
  // the boss as it comes and as it falls. The up to thirty other attackers are not felt.
  let DF = null;
  function defense(bd, say) {
    const go = say || buzz, ph = bd && bd.phase, L = ph === 'prep' || ph === 'live' ? bd.live : null;
    if (!L) { DF = null; return; }
    const hq = L.structures && L.structures.hq, f = hq && hq.maxHp ? hq.hp / hq.maxHp : 1;
    if (!DF || DF.L !== L) DF = { L, tick: -1, live: ph === 'live', hq: f, sq: {}, brk: (L.events || []).length };
    if (ph === 'prep') { const n = Math.ceil(bd.prepT || 0); if (n !== DF.tick && n > 0 && n <= 5) { DF.tick = n; go('tick'); } }
    else if (!DF.live) { DF.live = true; go('go'); }
    if ([0.75, 0.5, 0.25].some(x => DF.hq > x && f <= x)) go('alert');
    DF.hq = f;
    let up = 0, fell = false;   // these are single troopers: one lost is a light tick, the last one is a squad lost (as squad_down sounds)
    for (const q of (L.squads || [])) { if (q.dead) { if (DF.sq[q.id] === false) fell = true; } else if (!q.retreated) up++; DF.sq[q.id] = !!q.dead; }
    if (fell) go(up ? 'lost' : 'squadDown');
    for (; DF.brk < (L.events || []).length; DF.brk++) {
      const e = L.events[DF.brk];
      if (e.kind === 'barricade_breached') go('blast');
      else if (e.kind === 'boss_spawn') { DF.boss = e.id; go('alert'); }
      else if (e.kind === 'enemy_kill' && DF.boss != null && e.id === DF.boss) go('unlock');
    }
  }

  // ---------------------------------------------------------------- the press (item 168)
  // A finger is often gone after 40 ms and the click then draws the panel anew: the button stays down for 80 ms, on the new
  // copy of itself if there is one, and comes back in 90 ms. How deep it goes is one rule in ui_theme_v2.css (.pressed).
  const PRESS = 'button,[role="button"],.sqcard[data-act],summary', DOWN_MS = 80;
  const off = b => b.disabled || b.getAttribute('aria-disabled') === 'true';
  function trail(el) {   // enough to find the same button after a redraw
    let box = el.parentElement; while (box && !box.id) box = box.parentElement;
    const d = Object.entries(el.dataset).filter(([, v]) => v.length < 60);
    if (!box || !d.length) return null;
    return { id: box.id, sel: el.tagName.toLowerCase() + d.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${root.CSS.escape(v)}"]`).join('') };
  }
  function twin(tr) { if (!tr) return null; const box = doc.getElementById(tr.id); try { return box && box.querySelector(tr.sel); } catch (_) { return null; } }
  let P = null;
  function keep() {
    if (!P) return;
    const now = root.performance.now();
    if (!P.el.isConnected) { const n = twin(P.tr); if (n) P.el = n; else if (P.up) { P = null; return; } }
    if ((P.up && now - P.at >= DOWN_MS) || now - P.at > 4000) { release(); return; }
    if (!P.el.classList.contains('pressed') && !off(P.el)) P.el.classList.add('pressed');
    root.requestAnimationFrame(keep);
  }
  function release() {
    const el = P && P.el; P = null;
    if (!el) return;
    const s = root.getComputedStyle(el), from = { scale: s.scale, translate: s.translate };
    el.classList.remove('pressed');
    if (el.animate && !calm() && from.scale !== 'none') el.animate([from, { scale: '1', translate: '0px 0px' }], { duration: 90, easing: 'ease-out' });
  }
  function onDown(e) {
    if (e.button > 0 || !e.target || !e.target.closest) return;
    const el = e.target.closest(PRESS);
    if (P) release();
    if (!el || off(el)) return;
    P = { el, tr: trail(el), at: root.performance.now(), up: false };
    el.classList.add('pressed');
    root.requestAnimationFrame(keep);
  }

  // ---------------------------------------------------------------- "not enough" (item 154)
  const fmt = v => (typeof root.SNSFmt === 'function' ? root.SNSFmt(Math.ceil(v)) : String(Math.ceil(v)));
  // missing: { alloy: 40, ... }. The button shakes, each short resource lights up in the top bar with what it lacks above it.
  function deny(btn, missing) {
    if (!doc) return;
    const still = calm();
    if (btn && btn.isConnected && btn.animate && !still) btn.animate([0, -5, 5, -4, 3, 0].map(x => ({ translate: x + 'px 0px' })), { duration: 220, easing: 'ease-out' });
    for (const x of doc.querySelectorAll('.lack,.lack-ring')) x.remove();
    let i = 0;
    for (const [k, v] of Object.entries(missing || {})) {
      if (!(v > 0)) continue;
      const num = doc.querySelector(`.top-rail [data-hudv="${k}"]`), own = num && num.closest('.rd'), rd = own && own.getClientRects().length ? own : doc.querySelector('.top-rail .rd-more');   // a full top bar folds a stock behind the arrow
      if (!rd || !rd.getClientRects().length) continue;
      // the light is an element of its own over the counter: the top bar is drawn anew many times a second
      const r = rd.getBoundingClientRect(), el = doc.createElement('div'), ring = doc.createElement('div');
      ring.className = 'lack-ring'; ring.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      doc.body.appendChild(ring); root.setTimeout(() => ring.remove(), 1400);
      el.className = 'lack'; el.setAttribute('aria-hidden', 'true'); el.textContent = '+' + fmt(v);
      doc.body.appendChild(el);
      const w = el.offsetWidth, x = Math.max(4, Math.min(root.innerWidth - w - 4, r.left + r.width / 2 - w / 2));
      el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(r.bottom + 3 + (num ? 0 : i * 24)) + 'px';
      if (el.animate && !still) el.animate([{ translate: '0px -6px', opacity: 0 }, { translate: '0px 0px', opacity: 1 }], { duration: 120, easing: 'ease-out' });
      root.setTimeout(() => el.remove(), 1400);
      i++;
    }
  }

  // ---------------------------------------------------------------- loot flies in (item 159)
  // The chips of a card come in one after the other, 150 ms apart, each a tone higher. A tap (or a key) lands them all.
  function loot(box, sel, play, wait) {
    const chips = box ? [...box.querySelectorAll(sel)] : [];
    if (!chips.length || calm() || !chips[0].animate) return null;
    const timers = [], anims = []; let done = false;
    const first = wait || 200, gap = Math.min(150, 900 / chips.length), b = box.getBoundingClientRect();
    // a reward counts up from 0: it is measured at its full width, or a chip would start from the row it stood in as "+0"
    const nums = [...box.querySelectorAll('[data-count]')], was = nums.map(x => x.textContent);
    nums.forEach(x => { x.textContent = fmt(+x.dataset.count || 0); });
    const at = chips.map(c => c.getBoundingClientRect());
    const wide = nums.map(x => x.getBoundingClientRect().width);   // each number keeps its full width while it grows: no chip changes rows in flight
    nums.forEach((x, i) => { x.textContent = was[i]; x.style.display = 'inline-block'; x.style.minWidth = Math.ceil(wide[i]) + 'px'; });
    chips.forEach((c, i) => {
      const r = at[i], dx = b.left + b.width / 2 - (r.left + r.width / 2);
      const a = c.animate([{ opacity: 0, translate: `${Math.round(dx * 0.7)}px 46px`, scale: '1.35' }, { opacity: 1, offset: 0.35 }, { opacity: 1, translate: '0px 0px', scale: '1' }],
        { duration: 340, delay: first + i * gap, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' });
      anims.push(a);
      timers.push(root.setTimeout(() => { if (!done && c.isConnected && play) play(i); }, first + i * gap + 230));
    });
    const land = () => { if (done) return; done = true; timers.forEach(root.clearTimeout); anims.forEach(a => { try { a.finish(); } catch (_) { /* gone */ } }); end(); };
    const end = () => { doc.removeEventListener('pointerdown', land, true); doc.removeEventListener('keydown', land, true); };
    doc.addEventListener('pointerdown', land, true); doc.addEventListener('keydown', land, true);
    root.setTimeout(end, first + chips.length * gap + 400);
    return { n: chips.length, land };
  }

  if (doc) {
    doc.addEventListener('pointerdown', onDown, true);
    for (const n of ['pointerup', 'pointercancel']) doc.addEventListener(n, () => { if (P) P.up = true; }, true);
    root.addEventListener('blur', () => { if (P) P.up = true; });
  }
  return { cue, buzz, raid, defense, deny, loot, setOn, able, low, calm, get on() { return on(); }, PAT, CUE, Buzzer, get log() { return B.log; } };
});
