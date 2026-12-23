// Local timer notifications (ruling 318), Android app only. No server, no push, no network: the app hands Android a few
// alarms when it goes to the background and takes them all back when the player returns. On the web every call here does
// nothing and Settings shows no toggles. The planning functions are pure so tests/notify_test.cjs can run them in node.
(function (root) {
'use strict';
const MIN_SECS = 300;          // nothing shorter is worth a ping
const MERGE_SECS = 25 * 60;    // completions this close share one notification
const MAX_PER_DAY = 3, DAY_MS = 86400000;
const OFFER_AFTER_SECS = 45;   // never at launch
const KEY = 'sns_notify';
const DEFAULTS = { asked: false, on: false, build: true, squad: true, storage: true, planned: [], fired: [] };

// Game seconds left -> real seconds away until it finishes. Offline time counts in full for `full` seconds, then at
// `tail`; past `cap` nothing counts, so a job that needs more never finishes while away: null.
function realSecs(left, full, cap, tail) {
  const t = left <= full ? left : tail > 0 ? full + (left - full) / tail : Infinity;
  return t <= cap ? t : null;
}

// What is running right now: { cat, name, left } in game seconds
function gather(s, SNS, trainSecs) {
  const out = [], add = (cat, name, left) => { if (Number.isFinite(left) && left > 0) out.push({ cat, name, left }); };
  const lab = s.lab || [], threads = lab.length ? SNS.labThreads(s) : 0;
  for (const p of lab.slice(0, threads)) add('build', 'Research', p.left);
  for (const d of s.dropships || []) if (d.job) add('build', d.name, d.job.left);
  const layouts = [SNS.ensureBaseLayout(s)].concat(Object.values(s.outposts || {}).map(o => o.layout));
  for (const L of layouts) for (const id in L || {}) if (L[id] && L[id].status === 'building') add('build', (SNS.BASE_BUILDINGS[id] || {}).name || 'Construction', SNS.buildSecsLeft(L[id]));
  add('squad', 'Squad training', trainSecs || 0);
  for (const r of (s.exped && s.exped.runs) || []) add('squad', 'Expedition', r.left);
  return out;
}

function list(names) {
  const u = [...new Set(names)];
  if (u.length > 3) return `${u[0]}, ${u[1]} & ${u.length - 2} more`;
  return u.length > 2 ? `${u[0]}, ${u[1]} & ${u[2]}` : u.join(' & ');
}
function message(group) {
  const names = group.filter(g => g.cat !== 'storage').map(g => g.name), full = group.length > names.length;
  if (!names.length) return 'Offline storage is full. Collect at Forward Command.';
  return `${list(names)} ready at Forward Command.` + (full ? ' Offline storage is full.' : '');
}

// The notifications to schedule: filtered, merged, capped at MAX_PER_DAY in any 24 h (counting ones already delivered)
function plan(items, o) {
  const prefs = o.prefs || DEFAULTS;
  if (!prefs.on) return [];
  const due = [];
  for (const it of items) {
    const secs = realSecs(it.left, o.full, o.cap, o.tail);
    if (prefs[it.cat] && secs != null && secs >= MIN_SECS) due.push({ cat: it.cat, name: it.name, secs });
  }
  if (prefs.storage && o.cap >= MIN_SECS) due.push({ cat: 'storage', name: 'Offline storage', secs: o.cap });
  due.sort((a, b) => a.secs - b.secs);
  const out = [], sent = (o.fired || []).slice();
  for (let i = 0; i < due.length;) {
    let j = i + 1;
    while (j < due.length && due[j].secs - due[i].secs <= MERGE_SECS) j++;
    const group = due.slice(i, j), at = Math.round(o.now + group[group.length - 1].secs * 1000);
    i = j;
    if (sent.filter(t => t > at - DAY_MS && t <= at).length >= MAX_PER_DAY) continue;
    sent.push(at);
    out.push({ at, title: 'Signal and Static', body: message(group) });
  }
  return out;
}

// The one-time in-app question. Android's own permission dialog only ever follows a tap on Enable.
function shouldOffer(c) {
  return !!(c.native && !c.asked && !c.on && c.stage > 0 && (c.raidsWon >= 1 || c.longJob) &&
    !c.inRaid && !c.modal && !c.coach && c.sessionSecs >= OFFER_AFTER_SECS);
}

// On returning: what was due has been delivered, the rest is cancelled
function reconcile(p, now) {
  p.fired = (p.fired || []).concat((p.planned || []).filter(t => t <= now)).filter(t => t > now - DAY_MS && t <= now);
  p.planned = [];
  return p;
}

// ---------------------------------------------------------------- the native bridge
let plug = null, granted = false;
const t0 = Date.now();
function native() {
  const C = root.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
  if (!plug) plug = (C.Plugins && C.Plugins.SnsNotify) || (C.registerPlugin ? C.registerPlugin('SnsNotify') : null);
  return plug;
}
function prefs() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(root.localStorage.getItem(KEY)) || {}); } catch (e) { return Object.assign({}, DEFAULTS); }
}
function store(p) { try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { } }
function set(k, v) { const p = prefs(); p[k] = !!v; store(p); }
const quiet = pr => Promise.resolve(pr).catch(() => null);
async function refresh() {
  const N = native(); if (!N) return false;
  const r = await quiet(N.status());
  granted = !!(r && r.granted);
  return granted;
}
// Settings and the card's Enable button: this is the only path to Android's permission dialog
async function enable() {
  const N = native(); if (!N) return false;
  const p = prefs(); p.asked = true; store(p);
  const r = await quiet(N.request());
  granted = !!(r && r.granted);
  set('on', granted);
  return granted;
}
function background(s, SNS, trainSecs) {
  const N = native(); if (!N || !s) return null;
  const now = Date.now(), p = reconcile(prefs(), now);
  const items = p.on ? plan(gather(s, SNS, trainSecs), { now, prefs: p, fired: p.fired, full: SNS.offlineFullHours(s) * 3600, cap: SNS.offlineCapHours(s) * 3600, tail: SNS.offlineTail(s) }) : [];
  p.planned = items.map(i => i.at);
  store(p);
  quiet(N.schedule({ items }));
  return items;
}
function foreground() {
  const N = native(); if (!N) return Promise.resolve(false);
  store(reconcile(prefs(), Date.now()));
  quiet(N.cancelAll());
  return refresh();
}

root.SNS_NOTIFY = {
  MIN_SECS, MERGE_SECS, MAX_PER_DAY, realSecs, gather, plan, shouldOffer, reconcile,
  available: () => !!native(), granted: () => granted, sessionSecs: () => (Date.now() - t0) / 1000,
  prefs, set, enable, refresh, background, foreground,
};
})(typeof window !== 'undefined' ? window : globalThis);
