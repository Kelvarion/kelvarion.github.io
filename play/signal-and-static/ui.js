// Signal and Static: the SIGNAL console. Drives the 60fps loop, the top rail, the base context panel and its
// action row, the system screens (Pipeline, Workshop, Research & Subroutines, Intercepts, Command, Help),
// the Kerros globe briefing and the incursion HUD.
{
'use strict';
// Sound is optional. Inside this block SFX is sfx.js's object when it loaded, and otherwise a silent stand-in, so a
// missing or broken sfx.js (one that threw while loading leaves its const uninitialised, and then even `typeof SFX`
// throws) makes a silent game instead of stopping at the first sound hook: a broadcast press, a purchase, a render.
const SFX = (() => {
  try { if (window.SFX) return window.SFX; } catch (_) { /* no sound */ }
  const quiet = { enabled: false, musicEnabled: false, volume: 0, fxVolume: 0, musicVolume: 0 };
  return new Proxy(quiet, { get: (t, k) => (k in t ? t[k] : () => {}) });
})();
const KEY = 'sns_alpha_v2';
// Closed beta (7 Dec 2026). index.html holds the version, the release flag and the two outside links; the release
// build (tools/build_release.py) flips SNS_RELEASE, which ignores every dev hook and hides Time Lapse and Developer
// Tools. The source folder keeps all of them. SNST is telemetry.js (opt-in stats, a no-op here); SNSSaveCode is
// savecode.js (save codes). Both have stand-ins so a missing file never stops the game.
const RELEASE = window.SNS_RELEASE === true;
const VERSION = String(window.SNS_VERSION || '0.0.0');
const VERSION_TAG = 'v' + VERSION + (RELEASE ? '' : ' · dev');
const SNST = window.SNST || { available: () => false, consent: () => null, setConsent() {}, raidStart() {}, raidEnd() {}, funnel() {}, design() {} };
const SAVE_BACKUP_KEY = KEY + '_before_import';   // the campaign an import replaced, so the Import screen can put it back
// Cosmetic purchases live outside the campaign save, so "Reset all progress" and save imports never take one away.
// Before a store build ships, ownership must be checked by the purchase server (concept doc section 10).
const COSM_KEY = 'sns_cosmetics_v1';
const STORE_LIVE = false; // Beta: web paints are selectable with no hardcoded $ prices; native Play uses live Billing prices
const PAINT_OPTS = [
  { id: 'teal',             name: 'Signal Teal',      sw: '#14b8a6', team: '#0d9488', hi: '#2dd4bf', pale: '#99f6e4', free: true },
  { id: 'cobalt',           name: 'Meridian Cobalt',  sw: '#3b82f6', team: '#2563eb', hi: '#60a5fa', pale: '#93c5fd', free: true },
  { id: 'glacier',          name: 'Kestrel Frost',    sw: '#c9d6e2', team: '#4f6d86', hi: '#bae6fd', pale: '#e0f2fe', sku: 'sns_paint_kestrel_frost', packId: 'kestrel_frost' },
  { id: 'blackout',         name: 'Blackout',         sw: '#2f363e', team: '#3a4550', hi: '#2dd4bf', pale: '#99f6e4', free: true },
  { id: 'solar_gold',       name: 'Solar Gold',       sw: '#f59e0b', team: '#d97706', hi: '#fbbf24', pale: '#fef08a', sku: 'sns_paint_solar_gold', packId: 'solar_gold' },
  { id: 'stealth_obsidian', name: 'Stealth Obsidian', sw: '#1e242c', team: '#27303b', hi: '#38bdf8', pale: '#bae6fd', sku: 'sns_paint_stealth_obsidian', packId: 'stealth_obsidian' },
];
let cosm = { paint: 'teal', owned: ['teal'] };
function isPaintOwned(p) {
  if (!p) return false;
  if (p.free || cosm.owned.includes(p.id)) return true;
  const ent = S && S.entitlements;
  if (ent && ((p.packId && (ent[p.packId] || ent['paint_' + p.packId])) || (p.sku && ent[p.sku]) || ent.paint_bundle || ent.sns_paint_bundle || ent.commanders_convenience || ent.sns_commanders_convenience)) return true;
  return !STORE_LIVE && !(typeof billingState !== 'undefined' && billingState.available && p.sku && billingState.entitlements && billingState.entitlements.some(e => e.productId === p.sku));
}
function loadCosmetics() {
  try {
    const c = JSON.parse(localStorage.getItem(COSM_KEY) || 'null');
    if (c && typeof c === 'object') {
      if (c.paint === 'indigo') c.paint = 'blackout';   // Indigo was retired (too close to the Null); alpha owners get Blackout
      if (Array.isArray(c.owned)) c.owned = c.owned.map(id => id === 'indigo' ? 'blackout' : id);
      const owned = Array.isArray(c.owned) ? c.owned.filter(id => PAINT_OPTS.some(p => p.id === id)) : [];
      if (!owned.includes('teal')) owned.unshift('teal');
      const validPaint = PAINT_OPTS.some(p => p.id === c.paint);
      cosm = { paint: (owned.includes(c.paint) || (!STORE_LIVE && validPaint)) ? c.paint : 'teal', owned };
    }
  } catch (_) { /* unreadable storage: fall back to the free default */ }
  return cosm;
}
function saveCosmetics() { try { localStorage.setItem(COSM_KEY, JSON.stringify(cosm)); } catch (_) {} }
function applyPaint() {
  const p = PAINT_OPTS.find(o => o.id === cosm.paint) || PAINT_OPTS[0];
  if (window.World && World.setPaint) World.setPaint(p.id);
  const r = document.documentElement.style;
  r.setProperty('--team', p.team); r.setProperty('--team-hi', p.hi); r.setProperty('--team-pale', p.pale);
  if (window.World && World.FOE) r.setProperty('--threat', '#' + World.FOE.light.toString(16).padStart(6, '0'));   // STATIC's colour lives in world3d.js
}
function paintRowHtml() {
  return `<div class="paint-row">${PAINT_OPTS.map(p => {
    const own = isPaintOwned(p), on = cosm.paint === p.id;
    const liveSku = p.sku && typeof billingState !== 'undefined' && billingState.entitlements ? billingState.entitlements.find(e => e.productId === p.sku) : null;
    const sub = on ? 'On' : own ? (p.free ? 'Free' : 'Owned') : (liveSku && liveSku.price ? liveSku.price : 'Store');
    return `<button class="paint-sw${on ? ' on' : ''}${own ? '' : ' locked'}" data-act="paint" data-v="${p.id}" aria-pressed="${on}" title="${esc(p.name)}${own ? '' : (liveSku && liveSku.price ? ' · ' + esc(liveSku.price) : '')}">
      <i style="--sw:${p.sw}"></i><b>${esc(p.name)}</b><em>${esc(sub)}</em></button>`;
  }).join('')}</div>`;
}
function showPaintOffer(id) {
  const p = PAINT_OPTS.find(o => o.id === id); if (!p) return;
  const liveSku = p.sku && typeof billingState !== 'undefined' && billingState.entitlements ? billingState.entitlements.find(e => e.productId === p.sku) : null;
  const canBuyLive = !!(liveSku && liveSku.price && typeof billingState !== 'undefined' && billingState.available);
  modal(`
    <div class="row sp"><h2 id="paint-title">${esc(p.name)} paint</h2><button class="btn" data-act="settings">Back</button></div>
    <div class="paint-offer"><i style="--sw:${p.sw}"></i><div>Recolours your buildings, troops and dropships.<br><span class="mute small">Cosmetic only. Yours to keep, even after a reset.</span></div></div>
    ${canBuyLive
      ? `<button class="btn primary" data-act="buy_store_sku" data-sku="${esc(p.sku)}" style="width:100%">Unlock via Google Play · ${esc(liveSku.price)}</button>`
      : `<div class="small mute" style="margin-top:8px;text-align:center">Available as an optional cosmetic in the Google Play Store build.</div>`}`, 'debug-box');
  const dialog = $('modal').querySelector('.debug-box');
  dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'paint-title');
}
function equipPaint(id) {
  if (cosm.paint === id) return;
  cosm.paint = id; saveCosmetics();
  save();
  location.reload();   // materials are built with the paint baked in; a reload repaints everything cleanly
}
const { TIME_LAPSE_SPEEDS } = SNS;
let saveStamp;
let S = null, screen = 'base', sel = null, selBase = 'hq';
let buildMode = null, buildHover = null, moveMode = false, moveId = null;
let selShipSlot = null, helpTopic = 'start', squadCustom = false;
let worldTab = 'bases';
let selPipe = 'smelter', selResearch = 'drills', selWorldBase = null, selWork = 'treads', selGalaxyWorld = 'kestrel4';
let galTab = null, galFaction = null; // Star Chart side panel: tab (null = pick for the system) and the faction a chip opened
let wsMode = (() => { try { const v = localStorage.getItem('sns_buymul'); return ['1', '5', '10', '25', '100', 'max'].includes(v) ? v : '1'; } catch (_) { return '1'; } })(), pipeTab = 'engines', wsTab = 'bench', gearFilter = 'all', expZone = 'cinder', expCrew = [];
function buyMulBar() {
  const opts = [['1', '×1'], ['5', '×5'], ['10', '×10'], ['25', '×25'], ['100', '×100'], ['max', 'MAX']];
  return `<div class="buy-mul-bar" aria-label="Buy quantity" title="How many to buy per press">${opts.map(([v, l]) => `<button class="bm-btn${wsMode === v ? ' on' : ''}" data-act="ws_mode" data-v="${v}">${l}</button>`).join('')}</div>`;
}
function pickBuyN(maxAfford, capRem) {
  let n = wsMode === 'max' ? Math.max(1, maxAfford || 0) : (+wsMode || 1);
  if (capRem != null && capRem > 0) n = Math.min(n, capRem);
  return Math.max(1, n);
}
// Ruling 306: what a base holds of a rig, what it can hold, and the batch the button would buy
function rigView(kind, op) {
  const t = op || S, cap = SNS.rigCap(!!op, kind), room = SNS.rigRoom(t, !!op, kind);
  const have = Math.floor(t.rigs?.[kind] || 0), queued = cap - room - have;
  const max = op ? SNS.maxOutpostRigs(S, op, kind) : SNS.maxRigs(S, kind);
  const n = room ? pickBuyN(max, room) : 0;
  const cost = !room ? null : op ? SNS.outpostRigCost(op, kind, n) : SNS.rigCost(S, kind, n);
  return { cap, room, have, queued, max, n, cost, full: !room, can: !!cost && SNS.canAfford(S, cost) };
}
function saturatedNote(...views) {
  const v = views.filter(x => x.full);
  return v.length ? `<div class="cc-link small">Site Saturated (${v.map(x => `${x.cap}/${x.cap}`).join(' · ')}) — Upgrade Workshop or expand to a new Outpost</div>` : '';
}
let confirm = null, lastHudText = 0, lastRaidHud = 0, raidEndedShown = false, lastStructSig = '';
let currentCmds = [];
let goalCue = '';   // the console action the goal bar is asking for right now (renderMission sets it): that card takes the pulse
// Touch vs mouse hint wording. Start from the device (maxTouchPoints, ontouchstart, coarse/no-hover pointer, or native Capacitor app), then follow whatever the player used last: a tap switches to "Tap" hints, a mouse click switches back to "Right-click / Esc".
let raidUsesTouch = (() => {
  try {
    const mq = q => window.matchMedia(q).matches;
    return navigator.maxTouchPoints > 0 || ('ontouchstart' in window)
      || mq('(pointer: coarse)') || mq('(hover: none)')
      || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  } catch (_) { return false; }
})();
function syncTouchClass() {
  try { document.documentElement.classList.toggle('is-touch', !!raidUsesTouch); } catch (_) {}
}
syncTouchClass();
window.addEventListener('pointerdown', e => {
  if (e.pointerType) {
    const next = e.pointerType !== 'mouse';
    if (next !== raidUsesTouch) { raidUsesTouch = next; syncTouchClass(); }
  }
}, true);
const tapWord = cap => raidUsesTouch ? (cap ? 'Tap' : 'tap') : (cap ? 'Click' : 'click');

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- formatting
// #789: Number format setting — defaults to Full comma-formatted numbers (53,000, 1,250,400) for < 1e9 so economy growth feels tangible.
const NUM_FMT_PREF = 'sns_num_fmt';
let numFmtMode = (() => { try { return localStorage.getItem(NUM_FMT_PREF) === 'compact' ? 'compact' : 'full'; } catch (_) { return 'full'; } })();
function setNumFmtMode(m) {
  numFmtMode = m === 'compact' ? 'compact' : 'full';
  try { localStorage.setItem(NUM_FMT_PREF, numFmtMode); } catch (_) {}
}
function fmt(n) {
  if (n == null || !isFinite(n)) return '0';
  const a = Math.abs(n);
  if (a < 1000) return a < 1 && a % 1 ? n.toFixed(2) : a < 10 && a % 1 ? n.toFixed(1) : String(Math.floor(n));
  if (numFmtMode === 'full' && a < 1e9) return (n < 0 ? '-' : '') + Math.floor(a).toLocaleString('en-US');
  const u = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let i = -1, v = a;
  while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  // past the last suffix (1e21 and up) fall back to short scientific notation, e.g. "2.40e3619"
  if (v >= 1000) { const e = Math.floor(Math.log10(a)); return (n < 0 ? '-' : '') + (a / Math.pow(10, e)).toFixed(2) + 'e' + e; }
  return (n < 0 ? '-' : '') + (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + u[i];
}
function fmtT(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(s).padStart(2, '0')}`;
}
// Dropship Strip timers (beta.20 items 15, 16): the clock and the one-line state of a ship that is being built or refitted
function jobLine(ds) {
  const j = ds && ds.job; if (!j) return '';
  return j.kind === 'build' ? `Under construction: ${fmtT(j.left)}` : `Refitting to Lv.${j.toLvl}: ${fmtT(j.left)}`;
}
const jobStage = f => f < 0.25 ? 'Frame' : f < 0.55 ? 'Plating' : f < 0.85 ? 'Engines' : 'Lights';
// the live parts of every job readout (time text and bar) change in place each tick; the cards re-draw only when a job starts or ends
function jobTick() {
  if (!S || !S.dropships) return;
  for (const el of document.querySelectorAll('[data-jt]')) {
    const ds = S.dropships.find(d => d.id === el.dataset.jt);
    if (!ds || !ds.job) continue;
    const txt = el.dataset.full ? jobLine(ds) : fmtT(ds.job.left);
    if (el.textContent !== txt) el.textContent = txt;
  }
  for (const el of document.querySelectorAll('[data-jb]')) {
    const ds = S.dropships.find(d => d.id === el.dataset.jb);
    if (!ds || !ds.job) continue;
    const w = (SNS.jobFrac(ds) * 100).toFixed(1) + '%';
    if (el.style.width !== w) el.style.width = w;
  }
}
const pct = f => Math.round(f * 100) + '%';
const pct1 = f => (Math.floor(Math.max(0, Math.min(1, f || 0)) * 1000) / 10).toFixed(1) + '%';
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// ---------------------------------------------------------------- glyphs & semantic tokens
const GLYPH = {
  more: '<path fill="currentColor" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  medal: '<path fill="currentColor" d="M7 2h4l1.6 4.2L14 2h4l-3.2 7.1A6.5 6.5 0 1112 22a6.5 6.5 0 01-2.8-12.9L7 2zm5 10l-1.2 2.5-2.7.3 2 1.9-.5 2.7 2.4-1.3 2.4 1.3-.5-2.7 2-1.9-2.7-.3L12 12z"/>',
  chamber: '<path fill="currentColor" d="M9 2h6v2h-1v5.2l5.4 9.4A2.3 2.3 0 0117.4 22H6.6a2.3 2.3 0 01-2-3.4L10 9.2V4H9V2zm-.4 12l-2.3 4h11.4l-2.3-4H8.6z"/>',
  residue: '<path fill="currentColor" d="M12 2.5c3 4.2 6.5 7.6 6.5 11.6a6.5 6.5 0 01-13 0C5.5 10.1 9 6.7 12 2.5zm-2.6 11.2a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2z"/>',
  trial: '<path fill="currentColor" d="M5 3h14v2.5l-5 5.5 5 5.5V19H5v-2.5l5-5.5-5-5.5V3zm3.3 2.5L12 9.6l3.7-4.1H8.3zM12 13.4l-4 4.1h8l-4-4.1z"/>',
  gear: '<path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8.5-2.6zM12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z"/>',
  route: '<path d="M5 19c0-4.5 4-4.5 7-7.5S19 8 19 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3.2 3"/><circle cx="5" cy="19" r="2.7" fill="currentColor"/><circle cx="19" cy="5" r="2.7" fill="currentColor"/>',
  credits: '<path d="M5 19c0-4.5 4-4.5 7-7.5S19 8 19 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3.2 3"/><circle cx="5" cy="19" r="2.7" fill="currentColor"/><circle cx="19" cy="5" r="2.7" fill="currentColor"/>',
  leaf: '<path fill="currentColor" d="M20 3.5C11 3.5 4.5 8 4.5 15c0 1.6.4 3 1 4.2L3.8 21l1.4 1.4 1.8-1.8c1.2.6 2.6.9 4 .9 7 0 9-8 9-18zm-11 13.6c2-4 5-6.6 8-8.1-2.6 2-5 4.6-6.6 8.9l-1.4-.8z"/>',
  biomass: '<path fill="currentColor" d="M20 3.5C11 3.5 4.5 8 4.5 15c0 1.6.4 3 1 4.2L3.8 21l1.4 1.4 1.8-1.8c1.2.6 2.6.9 4 .9 7 0 9-8 9-18zm-11 13.6c2-4 5-6.6 8-8.1-2.6 2-5 4.6-6.6 8.9l-1.4-.8z"/>',
  isotopes: '<path fill="currentColor" d="M12 2l7.5 4.3v8.6L12 19.2l-7.5-4.3V6.3L12 2zm0 3.1L7.2 7.9v5.6l4.8 2.8 4.8-2.8V7.9L12 5.1z"/><circle cx="12" cy="10.7" r="2.2" fill="currentColor"/>',
  genome: '<path d="M7 2.5c0 6.5 10 6.5 10 9.5s-10 3-10 9.5M17 2.5c0 6.5-10 6.5-10 9.5s10 3 10 9.5M8.5 6h7M8.5 18h7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  lock: '<path fill="currentColor" d="M7 10V7a5 5 0 0110 0v3h1.5v11h-13V10H7zm2.5 0h5V7a2.5 2.5 0 00-5 0v3z"/>',
  alloy: '<path fill="currentColor" d="M12 2.2l8.2 4.6v10.4L12 21.8 3.8 17.2V6.8L12 2.2z"/>',
  power: '<path fill="currentColor" d="M13 1.5L4.2 13.2h6.2L9.2 22.5 19.8 9.6h-6.3L13 1.5z"/>',
  data: '<path fill="currentColor" d="M7 2h4v3h6V2h3v6h-3v2h3v6h-3v3h-6v-3H7v3H4v-6h3v-2H4V2h3zm2 6v6h6V8H9z"/>',
  salvage: '<path fill="currentColor" d="M3 15l5-9h3.2L8.6 11H16l2.4-5H21l-5 9H3zm2.2 2.2h13.6V20H5.2v-2.8z"/>',
  keys: '<path fill="currentColor" fill-opacity=".3" d="M7 3h10l5 6-10 12L2 9z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M7 3h10l5 6-10 12L2 9z"/><path fill="none" stroke="currentColor" stroke-width="1.3" d="M2 9h20M9.5 9 12 21l2.5-12M7 3l2.5 6M17 3l-2.5 6"/>',
  threat: '<path fill="currentColor" d="M12 2.4l10.2 18.2H1.8L12 2.4zm1.15 6.2h-2.3l.35 6.6h1.6l.35-6.6zM12 17.2a1.35 1.35 0 110 2.7 1.35 1.35 0 010-2.7z"/>',
  depth: '<path fill="currentColor" d="M12 2l9 5-9 5-9-5 9-5zm0 8.2l7.2 4L12 18.2 4.8 14.2 12 10.2zM12 16l6 3.3L12 22l-6-2.7L12 16z"/>',
  supply: '<path fill="currentColor" d="M3 3h8v8H3V3zm10 0h8v5h-8V3zM3 13h8v8H3v-8zm10 3h8v5h-8v-5z"/>',
  time: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7.2V12l3.6 2.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  strike: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path stroke="currentColor" stroke-width="2.2" d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  garrison: '<path fill="currentColor" d="M12 2.2l8 3.2v6.2c0 5-3.3 8.2-8 10.2-4.7-2-8-5.2-8-10.2V5.4l8-3.2z"/>',
  grid: '<path fill="currentColor" d="M11 21V13.2A7 7 0 0112 3a7 7 0 011 10.2V21h-2zM5.2 8.2a8.5 8.5 0 000 7.6l-1.7 1a10.2 10.2 0 010-9.6l1.7 1zm13.6 0l1.7-1a10.2 10.2 0 010 9.6l-1.7-1a8.5 8.5 0 000-7.6z"/>',
  foundry: '<path fill="currentColor" d="M3 20V10l4-2v2l4-2v2l4-3V4h3v5l3 2v9H3zm3-2h3v-3H6v3zm5 0h3v-3h-3v3zm5 0h3v-3h-3v3z"/>',
  dmg: '<path fill="currentColor" d="M12 2.4l2.2 5.4 5.8.5-4.4 3.8 1.4 5.7L12 14.8l-5 3 1.4-5.7L4 8.3l5.8-.5L12 2.4z"/>',
  hp: '<path fill="currentColor" d="M12 20s-7-4.4-7-9.2C5 7.6 7.2 6 9.4 6c1.3 0 2.2.6 2.6 1.4C12.4 6.6 13.3 6 14.6 6 16.8 6 19 7.6 19 10.8 19 15.6 12 20 12 20z"/>',
  drone: '<path fill="currentColor" d="M3 14l9-8 9 8-3.2 1.2L12 10.2 6.2 15.2 3 14zm2 3h14v2H5v-2z"/>',
  help: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M11 16.3h2.1v2.1H11zM12.1 5.6c2.2 0 3.8 1.4 3.8 3.4 0 1.6-1 2.4-2 3-.6.4-.8.7-.8 1.4v.5h-2.1v-.8c0-1.3.6-2 1.5-2.6.8-.5 1.3-.9 1.3-1.6 0-.9-.8-1.5-1.8-1.5s-1.8.6-1.9 1.6H8.2c.1-2.1 1.7-3.4 3.9-3.4z"/>',
  recon: '<path fill="currentColor" d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12zm10 3.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z"/>',
  anchor: '<path fill="currentColor" d="M12 2.5a3 3 0 013 3c0 1.2-.7 2.2-1.7 2.7V11h4.2l-1.2 8.2A6 6 0 0112 21a6 6 0 01-4.3-1.8L6.5 11H11V8.2A3 3 0 0112 2.5z"/>',
  dp: '<path fill="currentColor" d="M12 2l2.4 6.4L21 9l-5 4.2L17.5 20 12 16.6 6.5 20 8 13.2 3 9l6.6-.6L12 2z"/>',
  mast: '<path fill="currentColor" d="M11 21V11.5A6 6 0 0112 2a6 6 0 011 9.5V21h-2zM6 8.5a7.5 7.5 0 000 5l-1.8 1.1a9.4 9.4 0 010-7.2L6 8.5zm12 0l1.8-1.1a9.4 9.4 0 010 7.2L18 13.5a7.5 7.5 0 000-5z"/>',
  scrapper: '<path fill="currentColor" d="M3 5l6-2.5L15 5v6.5c0 4-2.5 6.8-6 8.5-3.5-1.7-6-4.5-6-8.5V5zm2.2 2.4v2h7.6v-2H5.2z"/><path fill="currentColor" d="M17.5 3.5l3.2 1.2-2.6 7.5 1.1.4-.8 2.2-1.1-.4-1.3 3.8-2-.7 1.3-3.8-1-.4.8-2.2 1 .4 1.4-8z"/>',
  lancer: '<path fill="currentColor" d="M2 10h13l2-1.5h5v2.4h-4.5l-1.5 1.1h-3.5l1.2 4.5h-2.4l-1.1-4.5H7.5L6 15.5H3.5l1.2-3.5H2v-2z"/>',
  medic: '<path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/>',
  sniper: '<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path stroke="currentColor" stroke-width="2.2" d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  rocket: '<path fill="currentColor" d="M14.5 3.5c3.2-.8 5.8-.5 6 .5s-.5 3.2-2.5 6L12 16l-4-4 6.5-8.5zM6 14l4 4-4.5 2.5L3.5 18.5 6 14z"/>',
  bulwark: '<path fill="currentColor" d="M4 13h16v5H4v-5zm3-4h8l2 4H5l2-4zm8-1h7v2h-7V8z"/>',
  wisp: '<path fill="currentColor" d="M12 2l1.6 6.2L20 10l-6.4 1.8L12 18l-1.6-6.2L4 10l6.4-1.8L12 2z"/>',
  howitzer: '<path fill="currentColor" d="M2 10h12l6-3v6l-6-1H8v3H5v-3H2v-2zm2 8h4v2H4v-2zm8 0h4v2h-4v-2z"/>',
  kinetic: '<path fill="currentColor" d="M12 2l8 9-8 4-8-4 8-9zm0 15l6-3v4l-6 4-6-4v-4l6 3z"/>',
  energy: '<path fill="currentColor" d="M13 1.5L4.2 13.2h6.2L9.2 22.5 19.8 9.6h-6.3L13 1.5z"/>',
  emp: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 3"/>',
  good: '<path fill="currentColor" d="M9.5 16.6L4.8 12l-1.6 1.6L9.5 20 21 8.5 19.4 6.9 9.5 16.6z"/>',
  cyan: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="2" d="M5 12a7 7 0 0114 0M2 12a10 10 0 0120 0"/>',
  sub: '<path fill="currentColor" d="M12 2l4 4-4 4-4-4 4-4zm-6 8l4 4-4 4-4-4 4-4zm12 0l4 4-4 4-4-4 4-4zm-6 4l4 4-4 4-4-4 4-4z"/>',
  compass: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><polygon fill="currentColor" points="12,5 15,12 12,19 9,12"/><circle cx="12" cy="12" r="1.8" fill="#1f1302"/>',
  pipe: '<path fill="currentColor" d="M2 9h6v6H2V9zm14 0h6v6h-6V9zM9 10.5h6v3H9v-3zM10.5 4h3v6.5h-3V4zm0 9.5h3V20h-3v-6.5z"/>',
  base: '<path fill="currentColor" d="M12 3L2 10h3v10h5v-6h4v6h5V10h3L12 3z"/>',
};
const rv = k => SNS.revealed(S, k);   // beta.23 item 16: is this part of the screen shown yet? (always true for a save that is not revealing)
const RES_NAME = { alloy: 'Alloy', power: 'Power', data: 'Data', salvage: 'Salvage', keys: 'Beryl', isotopes: 'Isotopes', dp: 'Doctrine Points', residue: 'Wreckage', medal: 'Commendations', credits: 'Relay Credits', biomass: 'Biomass', genome: 'Genome' };
const RESEARCH_KIND = {
  drills: 'strike', unlock_sniper: 'sniper', triage: 'medic', unlock_rocket: 'rocket', charges: 'scrapper', unlock_bul: 'bulwark', rangefind: 'sniper', unlock_how: 'howitzer',
  bandwidth: 'supply', uplink: 'data', lines: 'foundry', thread: 'data', templates: 'foundry', salvager: 'salvage', labs: 'time',
  recon: 'recon', broadcast: 'mast', reconslot: 'recon', decrypt: 'mast', unlock_wisp: 'wisp', subslot: 'sub', emp: 'emp', dampers: 'cyan', jammer: 'threat',
};
const DOCTRINE_KIND = { quartermaster: 'pipe', hardened: 'hp', miners: 'alloy', rapid: 'foundry', archive: 'data', bandwidth: 'supply', memory: 'grid', momentum: 'drone', watch: 'time' };
const SLOT_KIND = { extraction: 'alloy', foundry: 'foundry', strike: 'strike', recon: 'recon', research: 'data', lantern: 'mast' };
const BUILD_KIND = { baseline: 'cyan', siege: 'strike', logistics: 'alloy', swarm: 'scrapper', choir: 'mast', sigint: 'data' };
const WORK_KIND = { treads: 'alloy', pumps: 'power', sorting: 'salvage', scrubbers: 'data', jigs: 'foundry', rifling: 'dmg', lamina: 'hp', rails: 'drone', antenna: 'mast', emitters: 'mast', relays: 'cyan', codecs: 'data', window: 'time', servos: 'grid', autofeed: 'pipe', scheduler: 'time', autodecode: 'sub', orders: 'strike' };
function dur(sec) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + 's';
  const m = Math.floor(sec / 60), s2 = sec % 60;
  if (m < 60) return m + 'm' + (s2 ? ' ' + String(s2).padStart(2, '0') + 's' : '');
  const h = Math.floor(m / 60); return h + 'h ' + String(m % 60).padStart(2, '0') + 'm';
}

// Ruling 257 (22 Dec 2026): the v2 vector set (ui_theme_v2.js) wins where it has a glyph, under the same name or an alias
// below; the old GLYPH table stays the fallback so a missing v2 file or an untouched name draws exactly as before.
const V2_ALIAS = { compass: 'world_map', world: 'world_map', route: 'star_chart', galaxy: 'star_chart', pipe: 'pipeline', keys: 'beryl', sub: 'subroutine', medal: 'record', leaf: 'dome' };
function ico(name) {
  const U = window.SNS_UI_V2, k = V2_ALIAS[name] || name;
  if (U && U.hasIcon(k)) return U.iconHtml(k);
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${GLYPH[name] || GLYPH.cyan}</svg>`;
}
// Model art: the game's own 3D models rendered once into an image (World.portrait) and attached through a stylesheet
// rule, so the markup stays a short tag. Until the renderer is ready, or with no key, it is a glyph tile.
const artOk = new Set(), artTried = new Set(), artPending = new Set(), artQueue = [];
let artSheet = null, artPump = 0;
function artRule(key, url) {
  if (!artSheet) { artSheet = document.createElement('style'); document.head.appendChild(artSheet); }
  artSheet.sheet.insertRule(`.art[data-art="${key}"]{background-image:url(${url})}`, artSheet.sheet.cssRules.length);
  artOk.add(key);
}
// Wave 5 exit gate (Ruling 258): a portrait that is not cached yet is rendered in its own timer slice, one per slice, never inside a click.
// Until it lands the tile keeps its place as a pending placeholder, and the finished rule fills every tile already on screen.
function artPumpRun() {
  artPump = 0;
  const key = artQueue.shift();
  if (key) {
    let url = null; try { url = World.portrait(key); } catch (e) { /* the tile stays a placeholder */ }
    artPending.delete(key);
    if (url) {
      artRule(key, url);
      document.querySelectorAll('i.art.pend').forEach(el => { if (el.dataset.art === key) { el.classList.remove('pend'); el.textContent = ''; } });
    }
  }
  if (artQueue.length) artPump = setTimeout(artPumpRun, 16);
}
function art(key, glyph, cls) {
  if (key && !artTried.has(key) && window.World && World.ready && World.portrait) {
    artTried.add(key);
    const cached = World.portraitCached ? World.portraitCached(key) : undefined;
    if (cached) artRule(key, cached);
    else if (World.portraitCached) { artPending.add(key); artQueue.push(key); if (!artPump) artPump = setTimeout(artPumpRun, 0); }
    else { const url = World.portrait(key); if (url) artRule(key, url); }
  }
  const c = cls ? ' ' + cls : '';
  if (key && artPending.has(key)) return `<i class="art pend${c}" data-art="${key}">${ico(glyph || 'cyan')}</i>`;
  return key && artOk.has(key) ? `<i class="art${c}" data-art="${key}"></i>` : `<i class="art glyph${c}">${ico(glyph || 'cyan')}</i>`;
}
function tok(name, extra) { return `<span class="tok ${name}${extra ? ' ' + extra : ''}">${ico(name)}</span>`; }
function rc(kind, text) { return `<span class="rc ${kind}" title="${esc(RES_NAME[kind] || kind)}">${ico(kind)}<b>${text}</b></span>`; }
const costStr = c => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => rc(k, fmt(v))).join('');
// r3: a price with the resource you are short of in red, so a greyed button says what is missing
const costNeed = c => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => (S.res[k] || 0) + 1e-9 < v ? rc(k, fmt(v)).replace('class="rc ', 'class="rc short ') : rc(k, fmt(v))).join('');
// Where Salvage comes from, for a price it blocks: re-raid an online node, or press Alloy at the Scrap Compactor
const SALVAGE_HINT = 'Salvage comes from raids (re-raiding an online node pays it again) and from the Scrap Compactor, which presses Alloy into Salvage: tap Salvage in the top bar';
// A dropship's Alloy and Power price is a stretch of your income (the rules' DROPSHIP_PRICE_SECS): say it as time
function priceMinutes(cost) {
  const rt = S.rate || {};
  let secs = 0;
  for (const k of ['alloy', 'power']) if (cost && cost[k] && rt[k] > 0) secs = Math.max(secs, cost[k] / rt[k]);
  return secs > 0 ? secs / 60 : null;
}
const minTxt = m => m == null ? '' : m < 1.5 ? `${Math.max(1, Math.round(m * 60))} s` : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`;
// Troop prices (rules TRAIN_TUNE + LOSS_TUNE, 8 Dec 2026; owner: "Training troops shouldn't be free"). A price as plain
// text (costPlain, with the raid levers) for text written live (the training meter, toasts, tooltips), and as time of income
const incomeTxt = c => { const m = priceMinutes(c); return m == null ? '' : `≈ ${minTxt(m)} of income`; };
// What a trooper costs now: the cheapest fresh one (a Breaker) and its replacement, and how many replacements are owed
function troopPriceInfo(c) {
  try {
    c = c || SNS.ctx(S);
    let owed = 0;
    for (const u in S.replace || {}) owed += S.replace[u] || 0;
    return { fresh: SNS.unitCostBase(S, c, 'scrapper'), rep: SNS.replaceCost(S, c, 'scrapper'), owed, floor: typeof SNS.trainFloorOn === 'function' && SNS.trainFloorOn(S) };
  } catch (_) { return null; }
}
// What the bank paid since `before` (a copy of S.res), for the toasts that say what a refit cost
function resPaid(before) {
  const out = {};
  for (const k of ['alloy', 'power', 'salvage']) { const d = (before[k] || 0) - (S.res[k] || 0); if (d >= 0.5) out[k] = d; }
  return out;
}
// What crewing `seats` more seats of this ship's squad type costs now (fresh troopers), for the ship tips
function crewCostEst(ds, seats) {
  try {
    const c = SNS.ctx(S), mix = SNS.loadoutMix(S, ds), n = SNS.seatsOf(mix), out = {};
    if (!(n > 0) || !(seats > 0)) return null;
    for (const u in mix) { const b = SNS.unitCostBase(S, c, u); for (const k in b) out[k] = (out[k] || 0) + b[k] * mix[u]; }
    for (const k in out) out[k] = Math.ceil(out[k] * seats / n);
    return out;
  } catch (_) { return null; }
}
// What switching a ship to squad type `preset` would train, priced now (reserve troopers board free), for the picker
function switchBill(ds, preset) {
  try {
    const r = SNS.squadCost(S, Object.assign({}, ds, { loadout: { preset, mix: {} } }), SNS.ctx(S));
    return r.missing > 0 && costPlain(r.cost) ? r.cost : null;
  } catch (_) { return null; }
}
// The result card's line on what the losses cost to replace (the rules' raidRefitBill, priced before Return to Base)
function refitBillTxt(sum) {
  const b = sum && sum.refitBill;
  if (!b || !b.n || !costPlain(b.cost)) return 'Refit the losses at the Barracks.';
  const t = incomeTxt(b.cost);
  return `Replacing the ${b.n} trooper${b.n === 1 ? '' : 's'} lost costs ${costStr(b.cost)}${t ? ` (${t})` : ''}: ${S.autoRefit ? 'Auto-Refit pays it as the bank allows' : 'refit at the Barracks'}.`;
}
// Bandwidth caps the troops in the field (Command Bandwidth research raises it): a ship it cannot crew is no step up.
// The rules may say so themselves (reason: 'bandwidth'); otherwise the UI reads the cap.
function bandwidthInfo() {
  try { const used = SNS.supplyUsed(S), cap = SNS.ctx(S).A('supply'); return { used, cap, free: Math.max(0, cap - used) }; } catch (_) { return null; }
}
function bandwidthNote(force) {
  const B = bandwidthInfo();
  if (!B || (!force && B.free >= 3)) return '';
  return `Bandwidth is full (${fmt(B.used)}/${fmt(B.cap)}): research Command Bandwidth to crew more troops.`;
}
// The rules' biggest measured step for a base (SNS.leverOptions, best first), cached for a few seconds: it scores
// every option on a copy of the save, too much for every frame
const leverCache = { key: '', t: 0, v: null, arr: null };
function topLever(base) {
  if (typeof SNS.leverOptions !== 'function' || !base) return null;
  const key = `${base.id}|${(S.dropships || []).length}|${(S.dropships || []).map(d => d.lvl || 1).join(',')}`, now = performance.now();
  if (leverCache.key === key && now - leverCache.t < 4000) return leverCache.v;
  let v = null, arr = null;
  // levers Bandwidth can't crew are flagged blocked (round 3): they are no step until Command Bandwidth is researched
  try { arr = SNS.leverOptions(S, base); v = Array.isArray(arr) ? arr.find(o => o && o.label && o.kind !== 'research' && !o.blocked) || null : null; } catch (_) {}
  Object.assign(leverCache, { key, t: now, v, arr });
  return v;
}
// the share of a price already in the bank (the scarcest resource decides)
function costFill(cost) { let f = 1; for (const [k, v] of Object.entries(cost || {})) if (v > 0) f = Math.min(f, (S.res[k] || 0) / v); return Math.max(0, Math.min(1, f)); }
function dropshipTimeHtml(cost) {
  const m = priceMinutes(cost), f = costFill(cost);
  return `<span class="ds-time">${m != null && m >= 1 ? `≈ ${minTxt(m)} of income` : `${Math.floor(f * 100)}% saved`}</span><span class="ds-fill"><i style="width:${(f * 100).toFixed(0)}%"></i></span>`;
}
// the tap-to-explain: what is missing, why the price moves, and where a short Salvage comes from
function dropshipTip(cost, missing) {
  const m = priceMinutes(cost);
  const parts = [missing.length ? `Need ${missing.join(' and ')}.` : 'Build another Dropship on the next pad.'];
  if (m != null && m >= 1) parts.push(`Its Alloy and Power price is about ${minTxt(m)} of your current income, so the number rises as your income grows; the time it takes to save stays about the same.`);
  if ((S.res.salvage || 0) < (cost.salvage || 0)) parts.push(SALVAGE_HINT + '.');
  const seats = (SNS.SHIP_SEATS && SNS.SHIP_SEATS[1]) || 6, crew = S.dropships[0] ? crewCostEst(S.dropships[0], seats) : null;
  if (crew) parts.push(`Crewing its ${seats} seats costs about ${costPlain(crew)} more at the Barracks.`);
  return parts.join(' ');
}

function missingResources(cost) {
  return Object.entries(cost).flatMap(([kind, required]) => {
    const short = Math.ceil(required - (S.res[kind] || 0) - 1e-9);
    return short > 0 ? [`${fmt(short)} more ${RES_NAME[kind]}`] : [];
  });
}

function trainingShortage(u, c) {
  const unit = SNS.UNITS[u];
  if (!SNS.unitUnlocked(S, u)) return `${unit.name} is locked.`;
  const missing = missingResources(SNS.unitCost(S, c, u));
  const used = SNS.supplyUsed(S), cap = c.A('supply');
  const free = Math.max(0, cap - used);
  if (free < unit.supply) missing.push(`${unit.supply - free} more Bandwidth (${used}/${cap} used, ${unit.supply} needed for this unit)`);
  return `${unit.name} needs ${missing.join(' and ')}.`;
}
function head(kind, title, aside) { return `<div class="hd">${tok(kind)}<h3>${title}</h3>${aside ? `<span class="aside">${aside}</span>` : ''}</div>`; }

// Chunky meter with its number inside the bar (liveId lets updateLiveBars move it every frame)
function meter(kind, frac, text, liveId, small) {
  const w = Math.max(0, Math.min(100, (Number(frac) || 0) * 100));
  const lid = liveId ? ` data-bar="${liveId}"` : '';
  const tid = liveId ? ` data-bartxt="${liveId}"` : '';
  const key = liveId ? cycleKey(liveId) : null;
  // a work bar (see CYCLE_SECS): while it cycles the fill's width belongs to updateFastBars
  // (the thin real-progress line under the fill was removed 16 Dec 2026, ruling 89)
  const on = !!(key && cycles[key] && cycles[key].on);
  return `<div class="meter ${kind}${small ? ' sm' : ''}${key ? ' work' : ''}"><i${lid}${on ? ' data-cyc="1"' : ''} style="width:${on ? 0 : w.toFixed(2)}%"></i><div class="meter-txt"${tid}>${text}</div></div>`;
}

// 9 Dec 2026 (owner: pipelines should visibly fill fast while each fill adds little). The Pipeline, the Calibration
// Chambers run as work cycles: the fill runs to the end every few seconds and pays out a
// small step, shown as it lands. The numbers and the thin line under the fill stay the true progress. A level that is
// only a few cycles away fills its bar directly, so the early game reads as it always did.
const CYCLE_SECS = 3.5, CYCLE_MIN_LEVEL = 3;   // a level shorter than this many cycles is not cycled
const cycles = {};   // key -> { ph, at, on }
function cycleKey(id) { const k = id.replace(/_insp$/, ''); return /^(eng_|ch_)/.test(k) ? k : null; }
// what a work bar is working on: { need, have, rate (per second), speed (cycle multiplier) }
function cycleWork(key) {
  const hot = S.overclockT > 0 ? 1.6 : 1;
  if (key.startsWith('eng_')) {
    const k = key.slice(4), eng = S.engines && S.engines[k];
    if (!eng || !engOn(k)) return null;
    return { need: SNS.engineNeed(k, eng.lvl), have: eng.xp, rate: SNS.engineRate(S, k), speed: hot * (((SNS.PIPE_LANES || {})[S.pipeFocus || 'alloy'] || []).includes(k) ? 1.35 : 1), pop: true };
  }
  const ch = S.chambers && S.chambers[key.slice(3)];
  if (!ch) return null;
  return { need: SNS.chamberNeed(ch.lvl), have: ch.xp, rate: SNS.chamberRate(S, key.slice(3), SNS.ctx(S)), speed: S.chamberFocus === key.slice(3) ? 1.5 : 1, pop: true };
}
const calmBars = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
// one step of a cycle per frame; returns the fill's width as a fraction, or null for a bar that shows real progress
function cycleStep(key, W, now) {
  const C = cycles[key] || (cycles[key] = { ph: (key.length * 0.37) % 1, at: now, on: false, wraps: 0 });
  if (C.at === now) return C.on ? C.ph : null;
  const dt = Math.min(0.1, Math.max(0, (now - C.at) / 1000));
  C.at = now;
  const period = CYCLE_SECS / (W.speed || 1);
  C.on = !calmBars() && W.rate > 0 && W.need / W.rate > period * CYCLE_MIN_LEVEL;
  C.popTxt = null;
  if (!C.on) return null;
  C.ph += dt / period;
  if (C.ph >= 1) { C.ph %= 1; C.wraps++; if (W.pop) C.popTxt = '+' + fmt(W.rate * period); }
  return C.ph;
}
// the step that just landed, floating off the end of its bar
function cyclePop(fill, txt) {
  const m = fill.parentElement; if (!m || !fill.getClientRects().length) return;
  const s = document.createElement('span'); s.className = 'meter-pop'; s.textContent = txt;
  m.appendChild(s);
  setTimeout(() => s.remove(), 900);
}

function bldgUnlocked(id) {
  return SNS.isHomeBuilt(S, id);
}
function canResearch(id) { return S.trial !== 'blind' && !SNS.researchBlock(S, id); }
function labIdle() { return (S.lab || []).length < SNS.labThreads(S); }
function compChips(o, cls) {
  const k = SNS.UNIT_ORDER.filter(u => o && o[u]);
  return k.length ? `<div class="chips">${k.map(u => {
    const U = SNS.UNITS[u];
    return `<span class="ub ${U.dt} ${u}${cls ? ' ' + cls : ''}" title="${esc(U.name)}: ${esc(U.role)}">${ico(u)}<b>${o[u]} ${esc(U.name)}</b></span>`;
  }).join('')}</div>` : '<span class="mute small">Empty</span>';
}
function seatsHtml(ds) {
  const list = [];
  for (const u of SNS.UNIT_ORDER) for (let i = 0; i < (ds.units[u] || 0); i++) list.push(u);
  // heavy units take several seats, so their cell spans that many columns
  const cells = list.map(u => { const n = SNS.unitSeats(u); return `<div class="seat filled ${u}"${n > 1 ? ` style="grid-column:span ${n}"` : ''} title="${esc(SNS.UNITS[u].name)}${n > 1 ? ` · ${n} seats` : ''}">${ico(u)}</div>`; });
  for (let i = SNS.seatsOf(ds.units); i < SNS.shipCap(ds); i++) cells.push('<div class="seat"></div>');
  return `<div class="seats">${cells.join('')}</div>`;
}
function seg(act, cur, opts) { return `<div class="seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
// Ruling 249 Part A: compact (i) disclosure replacing static instructional essays
function uiTipHtml(label, body) {
  return `<details class="ui-tip"><summary><span>${label}</span><span class="ui-tip-i" aria-hidden="true">i</span></summary><div class="ut-body">${body}</div></details>`;
}
// Ruling 249: Squad Synergies (Shatter Surge, Iron Phalanx, Ghost Sight) — prefers SNS.raidSynergies(R) with clean fallback
function activeSynergies(arg) {
  try {
    if (typeof SNS.raidSynergies === 'function') {
      const res = SNS.raidSynergies(arg);
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.active)) return res.active;
    }
  } catch (_) {}
  const squads = arg && Array.isArray(arg.squads) ? arg.squads : (S && S.dropships ? S.dropships : []);
  const types = new Set();
  for (const q of squads) {
    if (!q || q.state === 'wiped') continue;
    if (Array.isArray(q.members) && q.members.length) {
      for (const m of q.members) if (m.hp > 0 && m.u) types.add(m.u);
    } else if (q.units) {
      for (const [u, n] of Object.entries(q.units)) if (n > 0) types.add(u);
    }
  }
  const out = [];
  if ((types.has('rocket') || types.has('howitzer')) && types.has('scrapper')) out.push({ id: 'shatter', name: 'Shatter Surge', desc: 'Breakers & explosives shred armor together.' });
  if (types.has('bulwark') && types.has('medic')) out.push({ id: 'phalanx', name: 'Iron Phalanx', desc: 'Bulwarks & Medics fortify frontline hold.' });
  if (types.has('sniper') && types.has('wisp')) out.push({ id: 'ghost', name: 'Ghost Sight', desc: 'Spotters & Wisps extend precision targeting.' });
  return out;
}
function synergyBadgesHtml(arg, compact) {
  const list = activeSynergies(arg);
  if (!list.length) return '';
  return `<div class="syn-row" aria-label="Active squad synergies">${list.map(x => {
    const id = String(x.id || x.key || x.name || '').toLowerCase();
    const cls = id.includes('shatter') ? 'shatter' : id.includes('phalanx') || id.includes('iron') ? 'phalanx' : id.includes('ghost') ? 'ghost' : '';
    const icon = cls === 'shatter' ? 'rocket' : cls === 'phalanx' ? 'hp' : cls === 'ghost' ? 'sniper' : 'good';
    return `<span class="syn-badge ${cls}" title="${esc(x.desc || x.effect || x.name)}">${ico(icon)}${esc(x.name || x.label || id)}</span>`;
  }).join('')}${compact ? '' : ''}</div>`;
}
// Ruling 249: Daily Sector Contract summary (reads SNS.dailyContract if exported, else deterministic UTC schedule)
const DAILY_MODS_FALLBACK = [
  { name: 'Low Orbit Ion',   desc: 'Signal charges faster; turrets cycle quicker.' },
  { name: 'Heavy Plating',   desc: 'Fortified defenses; explosives & melee hit harder.' },
  { name: 'Rapid Print',     desc: 'Reprint Bays warm quickly; bonus Data on overwrite.' },
  { name: 'Dust Storm',      desc: 'Shortened turret optics; close-range squads excel.' },
  { name: 'Overcharged Bus', desc: 'High voltage grid; bonus Beryl & Salvage payout.' },
  { name: 'Silent Relay',    desc: 'Jamming masts amplified; Blackout deals extra stun.' },
  { name: 'Scrap Windfall',  desc: 'Rich ore silos; +35% Salvage on victory.' },
];
function dailyContractInfo() {
  try {
    if (typeof SNS.dailyContract === 'function') {
      const r = SNS.dailyContract(S);
      if (r && typeof r === 'object') {
        return {
          num: r.dailyNumber || r.number || r.num || 1,
          modName: r.modifierName || (r.modifier && r.modifier.name) || r.modName || 'Sector Modifier',
          modDesc: r.modifierDesc || (r.modifier && r.modifier.desc) || r.modDesc || '',
          streak: Math.max(0, Number(r.streak) || 0),
          cleared: !!(r.cleared || r.doneToday || r.wonToday),
          bestSecs: r.bestSecs || r.secs || 0,
          razed: r.razed || 0,
          lost: r.lost || 0,
          dayStr: r.dayKey || new Date().toISOString().slice(0, 10),
        };
      }
    }
  } catch (_) {}
  const now = new Date();
  const epochDays = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
  const num = Math.max(1, epochDays - 20800);
  const mod = DAILY_MODS_FALLBACK[Math.abs(epochDays) % DAILY_MODS_FALLBACK.length];
  const dayStr = now.toISOString().slice(0, 10);
  const ds = (S && S.dailyContract) || {};
  return {
    num,
    modName: mod.name,
    modDesc: mod.desc,
    streak: Math.max(0, Number(ds.streak) || 0),
    cleared: ds.lastDay === dayStr,
    bestSecs: ds.bestSecs || 0,
    razed: ds.razed || 0,
    lost: ds.lost || 0,
    dayStr,
  };
}
function dailyContractCardHtml(readyCount, compact) {
  if (!S || (SNS.mapTutorialLock && SNS.mapTutorialLock(S))) return '';
  const dc = dailyContractInfo();
  const pips = [1, 2, 3, 4, 5, 6, 7].map(d => {
    const on = dc.streak >= d, mile = d === 3 || d === 7;
    return `<span class="daily-pip${on ? ' on' : ''}${mile ? ' mile' : ''}" title="${mile ? `${d}-day streak Beryl bonus` : `Day ${d}`}">${mile ? `${d}d` : d}</span>`;
  }).join('');
  if (compact) {
    return `<div class="daily-card" style="margin-bottom:8px"><div class="daily-top"><b>${ico('keys')} Daily #${dc.num} · ${esc(dc.modName)}</b><div class="daily-acts"><button class="btn sm ${dc.cleared ? '' : (readyCount ? 'primary' : '')}" data-act="daily_launch" ${readyCount ? '' : 'disabled'}>${dc.cleared ? 'Replay' : 'Launch Daily'}</button><button class="btn sm" data-act="share_daily">Share #${dc.num}</button></div></div></div>`;
  }
  return `<div class="daily-card">
    <div class="daily-top"><b>${ico('keys')} Daily Contract #${dc.num}</b><span class="chip ${dc.cleared ? 'gd' : 'or'}">${dc.cleared ? '✓ Cleared today' : 'UTC Daily'}</span></div>
    <div class="daily-mod"><b>${esc(dc.modName)}:</b> ${esc(dc.modDesc)}</div>
    <div class="daily-pips" aria-label="Daily streak">${pips}<span class="small mute" style="margin-left:4px">3d &amp; 7d Beryl streak</span></div>
    <div class="daily-acts">
      <button class="btn sm ${!dc.cleared && readyCount ? 'primary' : ''}" data-act="daily_launch" style="flex:1;min-height:36px" ${readyCount ? '' : 'disabled'}>${ico('strike')} ${dc.cleared ? 'Replay Daily' : readyCount ? 'Launch Daily' : 'Fill a ship first'}</button>
      <button class="btn sm" data-act="share_daily" style="min-height:36px" title="Copy Daily Contract #${dc.num} share card">Share #${dc.num}</button>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- save / load
function save() {
  if (!S || tabPaused || saveHeld) return false;
  if (!document.hidden) S.last = Date.now();
  S.lastHi = Math.max(S.lastHi || 0, S.last || 0);   // 8 Dec 2026 (P7): the high-water mark of the clock; it never goes down
  try {
    if (readResetStamp(localStorage.getItem(KEY)) !== saveStamp) return false;
    localStorage.setItem(KEY, SNS.encodeCampaignSave(S, saveStamp));
    return true;
  } catch (e) { storageFail(); return false; }
}
// Storage (8 Dec 2026, beta P0-2): a blocked or full browser store used to lose progress with no word. Say so on every screen.
function storageFail() {
  try {
    if (document.getElementById('storage-banner')) return;
    const b = document.createElement('div');
    b.id = 'storage-banner'; b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9999;background:#7c2d12;color:#fff;padding:8px 12px;border-radius:8px;font:calc(13px*var(--ts,1))/1.35 system-ui,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.4)';
    b.textContent = "This browser isn't letting the game save. Progress will be lost when you close it. Use a normal window, or Settings › Export Save often.";
    (document.body || document.documentElement).appendChild(b);
  } catch (e) { }
}
function storageProbe() {
  try {
    const k = KEY + ':probe';
    localStorage.setItem(k, '1');
    const ok = localStorage.getItem(k) === '1';
    localStorage.removeItem(k);
    if (!ok) storageFail();
  } catch (e) { storageFail(); }
}
// Two tabs (8 Dec 2026, beta P1-1): the tab opened later plays. An older tab stops saving and offers Play here, which reloads it.
const TAB_ID = Math.random().toString(36).slice(2), TAB_T0 = Date.now();
let tabPaused = false;
function tabChannel() {
  try {
    if (!('BroadcastChannel' in window)) return;
    const ch = new BroadcastChannel('sns');
    ch.onmessage = e => {
      const m = e.data || {};
      if (m.type === 'hello' && m.id !== TAB_ID && m.t > TAB_T0 && !tabPaused) pauseTab();
    };
    ch.postMessage({ type: 'hello', id: TAB_ID, t: TAB_T0 });
  } catch (e) { }
}
function pauseTab() {
  tabPaused = true;
  try {
    const b = document.createElement('div');
    b.id = 'tab-banner'; b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9999;background:#1e3a5f;color:#fff;padding:8px 12px;border-radius:8px;font:calc(13px*var(--ts,1))/1.35 system-ui,sans-serif;display:flex;gap:10px;align-items:center;justify-content:space-between';
    b.innerHTML = '<span>Signal and Static is open in another tab.</span>';
    const btn = document.createElement('button');
    btn.textContent = 'Play here'; btn.style.cssText = 'font:inherit;padding:4px 10px;border-radius:6px;border:0;cursor:pointer';
    btn.addEventListener('click', () => location.reload());
    b.appendChild(btn);
    (document.body || document.documentElement).appendChild(b);
  } catch (e) { }
}
function readResetStamp(raw) {
  try { return JSON.parse(raw)?.resetStamp; } catch (error) { return undefined; }
}

function loadSaved() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageFail(); }
  if (!raw) return null;
  try { return SNS.decodeCampaignSave(raw); } catch (e) { keepUnreadable(raw); }
  return null;
}
// A save that will not load (16 Dec 2026, beta.19): the new campaign used to be saved over it during the same start-up. Its text is
// copied aside first, never over an earlier copy; if it cannot be copied, nothing is saved this session and the old text stays put.
let saveHeld = false;
function keepUnreadable(raw) {
  let kept = false;
  try {
    for (let i = 1; i <= 5 && !kept; i++) {
      const k = KEY + ':unreadable' + i, have = localStorage.getItem(k);
      if (have == null) localStorage.setItem(k, raw);
      kept = localStorage.getItem(k) === raw;
    }
    if (kept) localStorage.removeItem(KEY);   // or its old reset stamp would stop the new campaign from saving
  } catch (e) { }
  saveHeld = !kept;
  try {
    const b = document.createElement('div');
    b.id = 'unreadable-banner'; b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9999;background:#7c2d12;color:#fff;padding:8px 12px;border-radius:8px;font:calc(13px*var(--ts,1))/1.35 system-ui,sans-serif;display:flex;gap:10px;align-items:center;justify-content:space-between';
    const t = document.createElement('span');
    t.textContent = kept ? 'Your saved game could not be read, so a new one has started. The old save is kept on this device.'
      : 'Your saved game could not be read. It has been left as it is, so this new game will not be saved.';
    const x = document.createElement('button');
    x.textContent = 'Close'; x.style.cssText = 'font:inherit;padding:4px 10px;border-radius:6px;border:0;cursor:pointer';
    x.addEventListener('click', () => b.remove());
    b.appendChild(t); b.appendChild(x);
    (document.body || document.documentElement).appendChild(b);
  } catch (e) { }
}

// ---------------------------------------------------------------- currency ledger, system intros
// Every currency sits on a tier, so its numbers mean something: bulk (thousands), refined (hundreds), scarce (tens),
// rare (single digits). Clicking a resource opens its ledger: where it comes from, what it is for, which converter
// feeds it, and every multiplier behind its rate.
const CURRENCY_INFO = {
  alloy:    { tier: 'Bulk', tierTip: 'counted in thousands', scr: 'pipeline', earn: ['Haulers on the Alloy Lodes', 'Raid loot', 'Supply Pods and base defence'], spend: ['Buildings, Haulers and squads', 'Pipeline fuel', 'Scrap Compactor → Salvage'] },
  power:    { tier: 'Bulk', tierTip: 'counted in thousands', scr: 'pipeline', earn: ['Ion Kites over the Updraft Vents', 'Raid loot'], spend: ['Dropship launches and training', 'Pipeline fuel', 'Decrypt Cycles → Data', 'Terraforming'] },
  salvage:  { tier: 'Refined', tierTip: 'counted in hundreds', scr: 'workshop', earn: ['Raid loot', 'Base defence and clicked raiders', 'Scrap Compactor ← Alloy'], spend: ['Workshop refits and automation', 'Scrap Press fuel', 'Armory overhauls', 'Calibration Still → Chamber fill'] },
  data:     { tier: 'Scarce', tierTip: 'counted in tens: 100 Data is a lot', scr: 'research', earn: ['Raid loot (Static Masts, Ledger Archives, the Quota Core)', 'Archive Relay research and Signal Nodes', 'Clicked raiders and Supply Pods', 'Decrypt Cycles ← Power'], spend: ['Research', 'Signal Decoder fuel', 'Dropships 3 to 6', 'Diplomatic gifts'] },
  isotopes: { tier: 'Exotic', tierTip: 'mined off-world', scr: 'galaxy', earn: ['Worlds you own (more at higher terraform levels)', 'Trade routes'], spend: ['Terraforming', 'Colony Packs'] },
  keys:     { tier: 'Rare', tierTip: 'single digits', scr: 'command', earn: ['Quota Cores and Ledger Archives', 'Every third snipe in a streak', 'The Voltaic Archive node', 'All of Kerros online (once a run)', 'Six tasks, each paid once (first build, first raid win, 10 Dropship launches, 10 Lantern casts, first research, all five Forward Command structures)'], spend: ['Overclock (jump ahead in time)', 'Rushing research', 'Finishing a build now (1 per 1.5 min left)', 'Covering a resource shortfall (1 per 20 units)'], note: 'Beryl is never sold for troops or raid wins. Store packs are placeholders until launch.' },
};
const STAT_LEDGER = { dmg: 'Squad damage', hp: 'Squad HP', loot: 'Incursion loot', signal: 'Lantern Signal regen' };
function mulRows(c, k) {
  const by = {};
  for (const [lbl, f] of (c.m.mul[k] || [])) by[lbl || 'Base'] = (by[lbl || 'Base'] || 1) * f;
  return Object.entries(by).filter(([, f]) => Math.abs(f - 1) > 0.0005).sort((a, b) => b[1] - a[1]);
}
function ledgerBreakdown(c, k) {
  let rows = mulRows(c, k);
  if (k === 'alloy' && S.galaxy) { const gb = SNS.galaxyBonus(S); if (gb.alloyMul > 1) rows.push(['Star Chart worlds', gb.alloyMul]); }
  if (k === 'data' && S.galaxy) { const gb = SNS.galaxyBonus(S); if (gb.dataMul > 1) rows.push(['Star Chart worlds', gb.dataMul]); }
  if (k === 'dmg' && S.galaxy) { const gb = SNS.galaxyBonus(S); if (gb.dmgMul > 1) rows.push(['Star Chart worlds', gb.dmgMul]); }
  if (!rows.length) return '<div class="small mute">No multipliers yet. Signal Nodes, the Pipeline, the Workshop and Intercepts all add here.</div>';
  const tot = rows.reduce((a, r) => a * r[1], 1);
  return `<div class="lg-rows">${rows.map(([l, f]) => `<div class="kv"><span>${esc(l)}</span><b style="color:${f >= 1 ? 'var(--good)' : 'var(--threat)'}">×${f.toFixed(2)}</b></div>`).join('')}
    <div class="kv lg-tot"><span>Total</span><b>×${tot.toFixed(2)}</b></div></div>`;
}
function converterCard(k) {
  const X = SNS.CONVERTERS[k];
  if (!X || !SNS.convertOpen(S, k)) return '';
  const q1 = SNS.convertQuote(S, k, 1), q10 = SNS.convertQuote(S, k, 10), mx = SNS.convertMax(S, k), qm = SNS.convertQuote(S, k, mx);
  const heat = SNS.convertUnit(S, k) / SNS.convertQuote(S, k, 0).unit;
  const pressure = (S.convert && S.convert[k]) ? `<span class="chip">price ×${Math.pow(X.g, S.convert[k]).toFixed(2)} from recent use · eases over 10 min</span>` : '';
  // the Calibration Still (6 Dec 2026, was the Residue Still): each unit is RESIDUE_XP fill straight into the focused chamber
  const still = k === 'residue', per = still ? (SNS.RESIDUE_XP || 15) : 1, name = still ? 'Chamber fill' : RES_NAME[k];
  const into = still && SNS.CHAMBERS ? SNS.CHAMBERS[S.chamberFocus] || SNS.CHAMBERS.assault : null;
  const amt = n => `+${fmt(n * per)}${still ? ' fill' : ''}`;
  return `<div class="card s-cyan lg-conv">
    <div class="row sp"><b>${esc(X.name)}</b><span class="small mute">${esc(RES_NAME[X.from])} → ${esc(name)}</span></div>
    <div class="small mute" style="margin:2px 0 6px">${esc(X.desc)} ${still ? `${per} fill` : `1 ${esc(name)}`} costs ${rc(X.from, fmt(q1.cost))} right now${X.secs ? `: never less than ${X.secs}s of your ${esc(RES_NAME[X.from])} income` : ''}${into ? `. It goes into the ${esc(into.name)}${S.chamberFocus ? ' (focused)' : ''}` : ''}.</div>
    ${pressure}
    <div class="row" style="gap:6px;margin-top:6px">
      <button class="btn buy" data-act="convert" data-k="${k}" data-n="1" ${mx >= 1 ? '' : 'disabled'}>${amt(1)} <span class="cost">${costStr({ [X.from]: q1.cost })}</span></button>
      <button class="btn buy" data-act="convert" data-k="${k}" data-n="10" ${mx >= 10 ? '' : 'disabled'}>${amt(10)} <span class="cost">${costStr({ [X.from]: q10.cost })}</span></button>
      <button class="btn buy" data-act="convert" data-k="${k}" data-n="max" ${mx >= 1 ? '' : 'disabled'}>Max ${amt(mx)} <span class="cost">${costStr({ [X.from]: qm.cost })}</span></button>
    </div>
  </div>`;
}
let ledgerKind = null;
function showLedger(k) {
  ledgerKind = k;
  const c = SNS.ctx(S);
  const info = CURRENCY_INFO[k];
  if (!info) {
    // a stat (squad damage, loot…): just its multipliers
    modal(`<div class="row sp"><h2>${esc(STAT_LEDGER[k] || k)} ×${c.P(k).toFixed(2)}</h2><button class="btn" data-act="closemodal">Close</button></div>
      <div class="small mute" style="margin:4px 0 8px">Every source that multiplies it, largest first. Each one is a system you can push.</div>
      ${ledgerBreakdown(c, k)}`, 'ledger-box');
    return;
  }
  const stock = k === 'isotopes' ? (S.res.isotopes || 0) : S.res[k] || 0;
  const rate = S.rate && S.rate[k];
  const feeds = Object.values(SNS.CONVERTERS).filter(X => X.from === k && SNS.convertOpen(S, X.id));
  modal(`<div class="row sp"><h2>${ico(k)} ${esc(RES_NAME[k])} <span class="chip lg-tier t-${info.tier.toLowerCase()}" title="${esc(info.tierTip)}">${info.tier}</span></h2><button class="btn" data-act="closemodal">Close</button></div>
    <div class="row" style="gap:14px;margin:4px 0 10px"><div><div class="small mute">Stock</div><b class="num" style="font-size:calc(20px*var(--ts,1))">${fmt(stock)}</b></div>
      ${rate ? `<div><div class="small mute">Income</div><b class="num" style="font-size:calc(20px*var(--ts,1))">+${fmt(rate)}/s</b></div>` : ''}
      <div class="small mute" style="align-self:end">${esc(info.tierTip)}</div></div>
    <div class="lg-grid">
      <div><h4>Comes from</h4><ul class="lg-list">${info.earn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h4>Spent on</h4><ul class="lg-list">${info.spend.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
    ${info.note ? `<div class="small mute">${esc(info.note)}</div>` : ''}
    ${converterCard(k)}
    ${feeds.length ? `<div class="small mute" style="margin-top:6px">Surplus ${esc(RES_NAME[k])} can feed ${feeds.map(X => `<button class="btn sm" data-act="ledger" data-k="${X.id === 'residue' ? 'salvage' : X.id}">${esc(X.name)}</button>`).join(' ')}</div>` : ''}
    ${['alloy', 'power', 'data', 'salvage'].includes(k) ? `<h4 style="margin-top:10px">Why the rate is what it is</h4>${ledgerBreakdown(c, k)}` : ''}
    ${k === 'salvage' && SNS.convertOpen(S, 'residue') ? converterCard('residue') : ''}
    ${info.scr ? `<button class="btn primary" data-act="screen" data-s="${info.scr}" style="width:100%;margin-top:10px">Open ${esc({ pipeline: 'Pipeline', workshop: 'Workshop', research: 'Research', galaxy: 'Star Chart', command: 'Command' }[info.scr])}</button>` : ''}`, 'ledger-box');
}
// ---------------------------------------------------------------- unlock gates: texts read the rules, never a hardcoded "win 2"
// The rules may count new Signal Nodes instead of wins: SNS.unlockProgress(S) when it exists, the wins count otherwise.
function unlockInfo(key) {
  const f = SNS.unlockProgress;
  if (typeof f === 'function') {
    try {
      const p = f(S, key);
      if (typeof p === 'number' && isFinite(p)) return { have: p };
      if (p && typeof p === 'object') {
        const q = key && p[key] && typeof p[key] === 'object' ? p[key] : p;
        const num = ks => { for (const k of ks) if (typeof q[k] === 'number' && isFinite(q[k])) return q[k]; return null; };
        const have = num(['have', 'count', 'nodes', 'progress', 'value', 'n']);
        if (have != null) return { have, need: num(['need', 'goal', 'at']) };
      }
    } catch (_) { /* fall back to the wins count */ }
  }
  return { have: S.stats?.raidsWon || 0, wins: true };
}
function unlockNeed(key) {
  const i = unlockInfo(key);
  if (i.need != null) return i.need;
  const T = SNS.UNLOCK_NODES || SNS.UNLOCK_AT || SNS.UNLOCK_WINS || {};
  return T[key];
}
const ordinal = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
// "your 4th incursion win (2/4)" or, once the rules count nodes, "4 Signal Nodes (2/4)"
function gateReq(key) {
  const need = unlockNeed(key);
  if (!need) return 'more progress';
  const i = unlockInfo(key), have = Math.min(need, i.have);
  return i.wins ? `your ${ordinal(need)} incursion win (${have}/${need})` : `${need} Signal Node${need === 1 ? '' : 's'}${nodeSrc(false, key)} (${have}/${need})`;
}
// Where Signal Nodes come from, after a node count in a lock note. The owner asked "where do I build Signal Nodes?"
// (7 Dec 2026): they are not built; each STATIC base overwritten in a raid comes online as one. `short` drops the map
// (inside a raid, where the base is right there).
function nodeSrc(short, key) { return unlockInfo(key).wins ? '' : short ? ' · overwrite STATIC bases' : ' · overwrite STATIC bases on the World Map'; }
// "Opens with your 4th incursion win (2/4)" / "Opens at 4 Signal Nodes (2/4)"
function gateText(key, verb = 'Opens') {
  if (!unlockNeed(key)) return `${verb} later in the campaign`;
  return `${verb} ${unlockInfo(key).wins ? 'with' : 'at'} ${gateReq(key)}`;
}
// What a building waits for: a rung of the unlock ladder ('<key>_open') or another building. The Research Spire needs
// the Dropship Strip and the first Signal Node.
function planReqName(plan) {
  const r = plan && plan.req;
  if (!r) return '';
  if (r === 'research_open' && !SNS.isHomeBuilt(S, 'hangar')) return SNS.BASE_BUILDINGS.hangar?.name || 'the Dropship Strip';
  if (/_open$/.test(r)) return gateReq(r.replace(/_open$/, ''));
  return SNS.BASE_BUILDINGS[r]?.name || '';
}
// a short lock note for a count the rules give directly (broadcast unlocks)
function gateNote(n) { return unlockInfo().wins ? `${n} win${n === 1 ? '' : 's'}` : `${n} Signal Node${n === 1 ? '' : 's'}`; }
// The guide's steps by name (the rules' GUIDE), so a step added to the guide does not shift every check
const GSTEP = SNS.GUIDE || { hub: 0, haulers: 1, base: 2, fill: 3, raid: 4, lab: 5 };
// Pipeline engines open with a guide step, not with a raid; the Salvage lane fills from raids and opens with the first
// win (the owner's order, 7 Dec 2026). The rules decide (SNS.engineOpen); this only words the lock.
const SALVAGE_LOCK = 'Fills from raids: opens with your first raid win';
const engOn = id => typeof SNS.engineOpen === 'function' ? SNS.engineOpen(S, id) : (S.stage != null ? S.stage : 99) >= (SNS.BASE_ENGINES[id]?.minStage || 0);
const salvOn = () => typeof SNS.salvageLaneOpen === 'function' ? SNS.salvageLaneOpen(S) : (S.stage != null ? S.stage : 99) >= GSTEP.raid;
function engineLockText(id) {
  if ((SNS.PIPE_LANES?.salvage || []).includes(id) && !salvOn()) return SALVAGE_LOCK;
  const ms = SNS.BASE_ENGINES[id]?.minStage || 0, stg = SNS.STAGES[ms - 1];
  return stg ? `Opens with “${stg.title.replace(/^Step \d+ · /, '')}”` : 'Opens later';
}
const SUBS_LOCK_TIP = 'Opens when you recover your first Subroutine. They turn up when you overwrite STATIC bases and on Patrol or Deep Scan recon flights.';
// Broadcast names with their key (keyboard only) and the unlock count the rules give
const bcName = id => { const b = SNS.BROADCASTS[id]; return b ? `${raidUsesTouch ? '' : b.hk + ' '}${esc(b.name)}` : id; };
// What a broadcast costs in this raid: Trials and Null Monoliths can raise it (the sim's broadcastCost)
const bcCost = (R, id) => (typeof SNS.broadcastCost === 'function' ? SNS.broadcastCost(R, id) : SNS.BROADCASTS[id]?.cost || 0);
// Broadcasts open one at a time (6 Dec 2026). The rules say which are open and which one comes next; a sim without
// broadcastUnlockInfo(s) falls back to each broadcast's own unlock count against unlockProgress(s).
function bcInfo() {
  if (typeof SNS.broadcastUnlockInfo === 'function') {
    try {
      const r = SNS.broadcastUnlockInfo(S);
      if (r && Array.isArray(r.unlocked)) {
        const unlocked = Object.keys(SNS.BROADCASTS).filter(id => r.unlocked.includes(id));   // Q to Y order
        const nx = r.next && SNS.BROADCASTS[r.next.id] ? r.next : null;
        return { unlocked, next: nx ? { id: nx.id, at: nx.at || 0, have: Math.min(nx.have || 0, nx.at || 0) } : null };
      }
    } catch (_) { }
  }
  const have = typeof SNS.unlockProgress === 'function' ? SNS.unlockProgress(S) : 0;
  const all = Object.values(SNS.BROADCASTS);
  const unlocked = all.filter(b => SNS.broadcastUnlocked(S, b.id)).map(b => b.id);
  const nx = all.filter(b => !unlocked.includes(b.id)).sort((a, b) => (a.unlock || 0) - (b.unlock || 0))[0];
  return { unlocked, next: nx ? { id: nx.id, at: nx.unlock || 0, have: Math.min(have, nx.unlock || 0) } : null };
}
const bcOpen = id => bcInfo().unlocked.includes(id);
// a locked broadcast's note: the next one names its gate, the rest wait their turn
const bcLock = id => { const nx = bcInfo().next; return bcOpen(id) ? '' : nx && nx.id === id ? ` (opens at ${gateNote(nx.at)}${nodeSrc()})` : ' (opens later)'; };
function bcLockedMsg(id) {
  const ab = SNS.BROADCASTS[id], nx = bcInfo().next;
  if (nx && nx.id === id) return `${ab.name} opens at ${gateNote(nx.at)}${nodeSrc(!!S.raid)} (${nx.have}/${nx.at}).`;
  return `${ab.name} isn't open yet. Broadcasts open one at a time${nx ? `; next is ${SNS.BROADCASTS[nx.id].name} at ${gateNote(nx.at)}${nodeSrc(!!S.raid)} (${nx.have}/${nx.at})` : ''}.`;
}
// a counter that names a broadcast the player can't fire yet says so
function bcCounterNote(txt) {
  let out = String(txt || '');
  for (const b of Object.values(SNS.BROADCASTS)) if (out.includes(b.name) && !bcOpen(b.id)) { out += ` (${b.name}${bcLock(b.id)})`; break; }
  return out;
}
// Help: the open broadcasts in full, then the next one and its gate (the rest stay a surprise)
const BC_HELP = {
  beacon: 'a relay on clear ground. Its bubble cancels static, heals troops a little, speeds up Signal, and dropships can land inside it. STATIC shoots at it.',
  spike: 'a precision hit that arcs to a second structure.',
  overclock: 'troops inside the field fire and move faster for 7s.',
  hijack: 'a STATIC defence fights for you for 9s.',
  blackout: 'stuns everything and punches a hole in static; it is the only broadcast that works inside a field.',
  wave: 'a beam across the base that stops at static.',
};
function lanternHelpList() {
  const info = bcInfo(), B = SNS.BROADCASTS;
  const left = Object.keys(B).length - info.unlocked.length - (info.next ? 1 : 0);
  return `<ul>${info.unlocked.map(id => `<li><b>${bcName(id)}</b>: ${esc(BC_HELP[id] || B[id].desc)}</li>`).join('') || '<li>No broadcasts are open yet.</li>'}
    ${info.next ? `<li class="mute"><b>Next to open: ${esc(B[info.next.id].name)}</b> at ${gateNote(info.next.at)}${nodeSrc()} (${info.next.have}/${info.next.at}). Broadcasts open one at a time${left > 0 ? `, ${NUM_WORD[left] ? NUM_WORD[left].toLowerCase() : left} more after that` : ''}.</li>` : ''}</ul>`;
}
// A broadcast that opens gets one card (S.bcSeen) and a NEW mark on the Lantern's deck until it is first fired (S.bcUsed).
// Both are additive save fields: a save without them marks what is already open as seen, and as used if it has broadcast before.
function bcFlags() {
  if (!S || (S.bcSeen && S.bcUsed)) return;
  const open = bcInfo().unlocked;
  if (!S.bcSeen) { S.bcSeen = {}; for (const id of open) S.bcSeen[id] = 1; }
  if (!S.bcUsed) { S.bcUsed = {}; if ((S.life && S.life.bcast) > 0) for (const id of open) S.bcUsed[id] = 1; }
}
// Kerros once it is beaten (7 Dec 2026): no Scan and no reprint. Every base on it stays SIGNAL's, and the Star Chart's
// systems carry the run on as Signal Nodes (SNS.runNodes) toward the Rollback
const kerrosLine = () => {
  const B = (S.worldBases || []).filter(b => !b.test), on = B.filter(b => b.cleared).length;
  return { on, of: B.length || 6, done: SNS.kerrosDone(S), nodes: SNS.nodeRecord(S), need: SNS.ROLLBACK_MIN };
};
const NUM_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const mulTxt = v => '×' + String(+(+v).toFixed(2));
// The first time a system opens, one card says what it does, what feeds it and what it feeds
const SYSTEM_INTRO = {
  // shown as soon as the Extraction Hub stands (7 Dec 2026), so it says what each lane is for and when the third opens
  pipeline:   { name: 'Pipeline', what: `${NUM_WORD[Object.keys(SNS.BASE_ENGINES).length] || Object.keys(SNS.BASE_ENGINES).length} engines in ${(NUM_WORD[Object.keys(SNS.PIPE_LANES || {}).length] || '3').toLowerCase()} lanes turn raw income into multipliers. They fill and level on their own, online and offline; fuel speeds them up, and every 10th level is a big jump.`,
    lines: [['Alloy lane', 'Haulers bring in Alloy; the Smelter and the Drill turn it into tougher squads.'], ['Power lane', 'Ion Kites charge the Capacitor; the Decoder turns Power into raid loot and Data.'], ['Salvage lane', 'fills from raids, so it opens with your first raid win.']],
    fed: 'Alloy from Haulers, Power from Ion Kites, Salvage from raids', feeds: 'Alloy, Power, squad strength, raid loot, Data and Signal' },
  world:      { name: 'World Map', what: window.SNS_GUIDE_TEXT.worldCard, fed: 'Squads from the Barracks, Power for each launch', feeds: 'Loot of every kind, Signal Nodes, and each new system after this one' },
  workshop:   { name: 'Workshop', what: `Spend Salvage on refits with no level cap (+${Math.round((SNS.wsTierMul(SNS.WS_TIER) - 1) * 100)}% to a refit every ${SNS.WS_TIER} levels) and on automation that plays parts of the game for you.`, fed: 'Salvage from raids, base defence and the Scrap Compactor (Alloy → Salvage: tap Salvage in the top bar)', feeds: 'Every income, squad stats and the Lantern' },
  research:   { name: 'Research', what: 'Data is scarce: spend it on new units, rule changes and capped boosts. Projects take real time and keep running offline.', fed: 'Data from raids, the Archive Relay and Decrypt Cycles (Power → Data)', feeds: 'Squads, the Lantern, lab speed and Subroutine slots' },
  intercepts: { name: 'Intercepts', what: 'Ledger transmissions recovered from raids. Copies give a bonus now; decoding burns copies for a permanent level that survives Rollback.', fed: 'Overwrites and recon', feeds: 'Alloy, Power, Data, Salvage, squad stats, training and Signal' },
  record:     { name: 'Service Record', what: 'Lifetime milestones that pay Commendations, spent in the Locker on upgrades that are never reset.', fed: 'Everything you do', feeds: 'Permanent bonuses to every system' },
  dome:       { name: 'Reclamation Dome', what: 'Grow Kerros flora in beds. Each strain levels up and boosts one stat; Compost resets the beds for a permanent Genome bonus.', fed: 'Time, and Biomass from its own harvests', feeds: 'Alloy, Power, Data, Salvage and squad stats' },
  galaxy:     { name: 'Star Chart', what: 'Past Kerros, you can hear it: three civilisations share the Meridian Cluster with you. Every system you hold adds to every income.', lines: [['Relation', 'one number per faction, -100 to 100, capped by your treaty.'], ['Treaty', 'Contact, Trade Pact, Accord, Federation: each step lifts the cap and pays for good.'], ['Envoy', 'post one with a faction and relation climbs on its own, offline too.'], ['Request', 'each faction asks for one thing at a time; do it for relation and a reward.'], ['Intent', 'what each faction does next on the map, with a countdown and a way to stop it.'], ['Conquest', 'machine worlds are overwritten; living worlds lose their heart, and SIGNAL colonises them after the battle.']], fed: 'Isotopes mined by your systems, Alloy, Power and Data', feeds: 'Alloy, Data and squad damage across the whole empire' },
  command:    { name: 'Rollback', what: `Rollback restarts the campaign for permanent bonuses once ${(NUM_WORD[SNS.ROLLBACK_MIN] || String(SNS.ROLLBACK_MIN)).toLowerCase()} Signal Nodes are online.`
    + ` Kerros holds ${SNS.KERROS_BASES}; each Star Chart system you take is one more. Overclock spends Beryl to jump ahead in time. Recovered memories are kept here.`, fed: 'Signal Nodes', feeds: 'Every later run' },
};
// ---------------------------------------------------------------- CARET: SIGNAL's insertion process, the mechanics guide
// Owner request (7 Dec 2026): a tutorial character that is on screen while it talks and is part of SIGNAL. When Wren
// rebooted SIGNAL at 3% memory integrity, one small process came up whole: the insertion routine, the mark that says
// "something is missing here" and puts it back. Caret re-indexes what SIGNAL can do, so every system that opens is a
// capability it found again, and each raid mechanic gets one line from it the first time it matters. Wren stays the
// story voice; Caret only explains rules, with the same facts as the plain card. A line that restates a card's or the
// rules' text keeps that text beside it (`was`/`src`), and if the text has changed since, Caret says the new text as it
// stands, so it never states an old fact. The device's missing (old default) preference now reads as Adaptive.
// Only an explicit selection writes sns_caret, and each saved selection keeps its meaning.
// Action keys (beta.19 items 10 and 11): the building action row answers to Q W E R T Y ('grid', the default) or 1 to 6
// ('numbers'). A device preference like the text size, kept in localStorage, not in the save. With numbers chosen, W A S D
// also pan the camera; the arrow keys always do.
const KEYMODE_PREF = 'sns_keys';
let keyMode = 'grid';
try { keyMode = localStorage.getItem(KEYMODE_PREF) === 'numbers' ? 'numbers' : 'grid'; } catch (_) { /* this session only */ }
const GRID_KEYS = 'QWERTY';
const hkLabel = hk => keyMode === 'numbers' && GRID_KEYS.indexOf(hk) >= 0 ? String(GRID_KEYS.indexOf(hk) + 1) : hk;
const heldPan = new Set();
const PAN_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, PAN_WASD = { a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
function panKeyDir(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (PAN_KEYS[e.key]) return PAN_KEYS[e.key];
  return keyMode === 'numbers' && PAN_WASD[String(e.key).toLowerCase()] || null;
}
function setKeyMode(m) {
  keyMode = m === 'numbers' ? 'numbers' : 'grid';
  try { localStorage.setItem(KEYMODE_PREF, keyMode); } catch (_) { /* this session only */ }
}
const CARET_PREF = 'sns_caret';
let caretMode = SNS.caretHintMode();
try { caretMode = SNS.caretHintMode(localStorage.getItem(CARET_PREF)); } catch (_) { /* this session only */ }
function setCaretMode(m) {
  caretMode = SNS.caretHintMode(m);
  try { localStorage.setItem(CARET_PREF, caretMode); } catch (_) { /* this session only */ }
  caretDockHide(true);
  caretDock.R = null;
}
const caretOn = () => caretMode !== 'off';
const caretLegacy = () => caretMode === 'full' || caretMode === 'brief';
const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// The seen list. A save without one comes from before Caret, so what it has already met counts as heard: anyone who
// has raided has met the stages, the turret, melee slots, jamming and the orders; two wins (or a Rollback) the purge
// pulse; each base already online its bay puzzle. Rollback rebuilds the state without the list, and this rebuilds it
// from what Rollback keeps (the lifetime stats), so Caret does not start over after one.
const CARET_RAID_BASICS = ['scout', 'turret', 'firewall', 'uplink', 'melee', 'jam', 'orders', 'ord:hold', 'ord:retreat', 'ord:auto', 'standing'];
function caretState(fresh) {
  if (!S) return { seen: {} };
  if (S.caret && typeof S.caret === 'object' && S.caret.seen && typeof S.caret.seen === 'object') return S.caret;
  const seen = {};
  if (!fresh) {
    const st = S.stats || {}, life = S.life || {}, rb = (S.rollbacks || 0) > 0;
    if (S.splashSeen || (S.t || 0) > 30 || (S.stage || 0) > 0 || rb) seen.hello = 1;
    if ((st.raidsWon || 0) > 0 || (S.firstRaidLosses || 0) > 0 || (life.bcast || 0) > 0 || (life.overwrites || 0) > 0 || rb) for (const k of CARET_RAID_BASICS) seen[k] = 1;
    if ((st.raidsWon || 0) >= 2 || rb) seen.pulse = 1;
    if ((st.raidsWon || 0) > 0 || SNS.liberationCount(S) > 0 || rb) seen.node = 1;
    const BV = SNS.BASE_BAY_VARIANT || {};
    for (const k in BV) if (rb || (S.liberated || {})[k] || (S.worldBases || []).some(b => b.key === k && b.cleared)) seen['bay:' + BV[k]] = 1;
  }
  S.caret = { ...S.caret, seen };
  return S.caret;
}
const caretHeard = k => !!caretState().seen[k];
function caretMark(k) { caretState().seen[k] = 1; }
// *word* is bold; everything else is plain text
const caretSegs = line => String(line).split('*').map((t, i) => ({ t, b: i % 2 === 1 })).filter(s => s.t);
const caretPlain = line => String(line).replace(/\*/g, '');
const caretInline = line => caretSegs(line).map(s => s.b ? `<b>${esc(s.t)}</b>` : esc(s.t)).join('');
// the first n characters shown and the rest laid out but hidden, so a bubble never changes size while it types
function caretHtml(segs, n) {
  let on = '', off = '', k = 0;
  for (const s of segs) {
    const a = Math.max(0, Math.min(s.t.length, n - k)), v = s.t.slice(0, a), h = s.t.slice(a);
    if (v) on += s.b ? `<b>${esc(v)}</b>` : esc(v);
    if (h) off += s.b ? `<b>${esc(h)}</b>` : esc(h);
    k += s.t.length;
  }
  return `<span class="ct-on">${on}</span><i class="ct-cur"></i><span class="ct-off">${off}</span>`;
}
// The portrait: a hologram text field in the player's team colour, with the console's corner brackets, two caret eyes
// (^ ^) that blink, and a mouth of five bars that becomes a waveform while it talks; a projector pad and beam below.
// CSS animates it (an idle bob, a blink, a rare glitch); Reduced Motion keeps it still.
function caretFace(cls) {
  const bars = [20.5, 25.5, 30.5, 35.5, 40.5].map(x => `<rect x="${x}" y="31" width="3" height="8" rx="1.5"/>`).join('');
  return `<span class="caret-face${cls ? ' ' + cls : ''}" aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false">`
    + '<path class="cf-beam" d="M21 62l6-14h10l6 14z"/><ellipse class="cf-pad" cx="32" cy="61.5" rx="12" ry="2.3"/>'
    + '<g class="cf-holo"><rect class="cf-plate" x="7" y="6" width="50" height="40" rx="8"/><path class="cf-brk" d="M7 18v-6a6 6 0 0 1 6-6h7M57 34v6a6 6 0 0 1-6 6h-7"/>'
    + `<g class="cf-eyes"><path d="M15 25.5l6-7 6 7"/><path d="M37 25.5l6-7 6 7"/></g><g class="cf-mouth">${bars}</g></g></svg></span>`;
}
// Its voice: one soft synthesized blip per phrase (sfx.js 'talk', on the Effects volume), never two within 110 ms
let caretVoiceAt = 0;
function caretVoice(i) {
  const now = performance.now();
  if (!caretOn() || now - caretVoiceAt < 110) return;
  caretVoiceAt = now;
  SFX.play('talk', i);
}
// Types lines into a Caret bubble: a blip at the start of each phrase, the mouth moving while it types. A tap shows the
// whole line at once; the next tap moves to the next line, and after the last one closes the card when it may.
function caretType(root, lines, o = {}) {
  const txt = root.querySelector('.cs-txt'), face = root.querySelector('.caret-face'), step = root.querySelector('.cs-step');
  const T = { root, lines, li: 0, n: 0, total: 0, segs: [], text: '', timer: 0, done: true, ph: 0 };
  let rendered = false;
  const noteRendered = () => {
    if (!rendered && T.n > 0 && root.isConnected) { rendered = true; if (o.onRender) o.onRender(T); }
  };
  const talk = on => { if (face) face.classList.toggle('talking', on); root.classList.toggle('typing', on); };
  const paint = () => { if (txt) txt.innerHTML = caretHtml(T.segs, T.n); noteRendered(); };
  const finish = () => {
    clearTimeout(T.timer); T.n = T.total; paint(); talk(false); T.done = true; root.classList.add('done');
    if (o.onDone) o.onDone(T);
    // the next line follows by itself once this one has had time to be read (a tap moves on sooner)
    if (T.li < lines.length - 1) T.timer = setTimeout(() => { if (root.isConnected && T.done) T.show(T.li + 1); }, Math.min(9500, Math.max(3400, 1400 + 55 * T.total)));
  };
  const tick = () => {
    if (!root.isConnected) { T.stop(); return; }
    // a phrase opens the line and follows . : ; ? ! and a space
    if (T.n === 0 || /[.:;?!]\s$/.test(T.text.slice(Math.max(0, T.n - 2), T.n))) caretVoice(T.ph++);
    T.n++;
    paint();
    if (T.n >= T.total) { finish(); return; }
    const c = T.text[T.n - 1];
    T.timer = setTimeout(tick, /[.?!]/.test(c) ? 220 : /[:;]/.test(c) ? 140 : c === ',' ? 70 : 16);
  };
  T.show = li => {
    clearTimeout(T.timer);
    T.li = li; T.segs = caretSegs(lines[li]); T.text = T.segs.map(s => s.t).join(''); T.total = T.text.length; T.ph = 0; T.done = false;
    root.classList.remove('done');
    root.classList.toggle('more', li < lines.length - 1);
    if (step) step.textContent = `${li + 1}/${lines.length}`;
    if (caretMode !== 'brief' && !calmMotion()) { T.n = 0; paint(); T.timer = setTimeout(() => { talk(true); tick(); }, li ? 0 : o.delay || 0); }
    else { caretVoice(0); finish(); }
  };
  T.tap = () => {
    if (!T.done) { finish(); return; }
    if (T.li < lines.length - 1) { T.show(T.li + 1); return; }
    if (o.dismiss && root.closest('#modal')) act('closemodal', {});
  };
  T.stop = () => { clearTimeout(T.timer); talk(false); };
  T.show(0);
  return T;
}
// ---- on cards: the portrait and its name beside a speech bubble that types; the card's table keeps the numbers
let caretCardT = null;   // the open card's typer (a system or broadcast card, the welcome, the defeat card)
function caretSayHtml(lines, o = {}) {
  const L0 = (lines || []).filter(Boolean);
  if (!L0.length || !caretOn()) return '';
  // Reduced Motion: every line at once, as one paragraph
  const L = calmMotion() && L0.length > 1 ? [L0.join(' ')] : L0, typed = caretMode !== 'brief' && !calmMotion();
  // each line is laid out unseen in the same grid cell, so the bubble is as tall as its longest line from the start
  const sizers = L.length > 1 ? L.map(l => `<span class="cs-sizer" aria-hidden="true">${caretInline(l)}</span>`).join('') : '';
  return `<div class="caret-say${o.cls ? ' ' + o.cls : ''}${L.length > 1 ? ' more' : ''}" data-act="caret_tap" role="button" tabindex="0" data-lines="${esc(JSON.stringify(L))}"${o.dismiss ? ' data-dismiss="1"' : ''}${o.intro && caretMode !== 'brief' ? ' data-intro="1"' : ''}${o.delay ? ` data-delay="${o.delay}"` : ''} aria-label="${esc('Caret: ' + L.map(caretPlain).join(' '))}">`
    + `<div class="cs-who">${caretFace()}<b>CARET</b></div>`
    + `<div class="cs-bub"><div class="cs-lines">${sizers}<span class="cs-txt">${caretHtml(caretSegs(L[0]), typed ? 0 : Infinity)}</span></div>${L.length > 1 ? `<span class="cs-step">1/${L.length}</span>` : ''}</div></div>`;
}
// start the card's bubble typing (call right after modal() puts the card up)
function caretPlayIn(scope) {
  if (caretCardT) { caretCardT.stop(); caretCardT = null; }
  const el = scope && scope.querySelector('.caret-say[data-lines]');
  if (!el) return;
  let lines = null;
  try { lines = JSON.parse(el.dataset.lines); } catch (_) { return; }
  if (!Array.isArray(lines) || !lines.length) return;
  // Codex R2 Medium #6: mark `met` ONLY AFTER the intro text actually renders (never on blank pre-typing insert, never when !caretOn())
  const wantIntro = el.dataset.intro === '1' && caretOn() && caretMode !== 'brief';
  let marked = false;
  caretCardT = caretType(el, lines, {
    dismiss: el.dataset.dismiss === '1',
    delay: +el.dataset.delay || 0,
    onRender: () => {
      if (wantIntro && !marked && caretOn() && caretMode !== 'brief') {
        marked = true;
        caretMark('met');
        save();
      }
    },
  });
}
// a save that started before Caret meets it on its first card
const CARET_MEET = "I'm *Caret*, your insertion process: I mark what's missing and put it back. From here on, I'll introduce what you recover.";
const caretCardLines = lines => SNS.caretIntroDue(caretState().seen, caretMode === 'brief') ? [CARET_MEET, ...lines] : lines;   // once: the opening card (showWelcome) counts as the introduction
// What Caret says when a system opens: the same facts as SYSTEM_INTRO's `what` (kept here as `was`)
const CARET_SYS = {
  pipeline: () => {
    const n = Object.keys(SNS.BASE_ENGINES).length, N = NUM_WORD[n] || n, L = (NUM_WORD[Object.keys(SNS.PIPE_LANES || {}).length] || '3').toLowerCase();
    // the card pops as soon as the Hub stands (7 Dec 2026), when the guide's next step is the Haulers that feed it
    const st = SNS.STAGES[S.stage], sip = st && st.id === GSTEP.haulers ? st.title.replace(/^Step \d+ · /, '') : '';
    return { was: `${N} engines in ${L} lanes turn raw income into multipliers. They fill and level on their own, online and offline; fuel speeds them up, and every 10th level is a big jump.`,
      full: [`Found it: the *Pipeline*. ${N} engines in ${L} lanes turn raw income into multipliers, and they fill and level on their own, online and offline. Fuel speeds them up; every 10th level is a big jump.`]
        .concat(sip ? [`Your next step feeds it: *${sip}*.`] : []),
      brief: `The *Pipeline*: ${String(N).toLowerCase()} engines in ${L} lanes that turn raw income into multipliers, online and offline.` };
  },
  world: () => ({ was: SYSTEM_INTRO.world.what,
    full: [SYSTEM_INTRO.world.what], brief: SYSTEM_INTRO.world.what }),
  workshop: () => {
    const pct = Math.round((SNS.wsTierMul(SNS.WS_TIER) - 1) * 100), T = SNS.WS_TIER;
    return { was: `Spend Salvage on refits with no level cap (+${pct}% to a refit every ${T} levels) and on automation that plays parts of the game for you.`,
      full: [`Wren says the *Workshop* is where the fun stuff is. It's where the Salvage goes: refits with no level cap (+${pct}% to a refit every ${T} levels), and automation that plays parts of the game for you.`],
      brief: 'Salvage buys refits with no level cap, and automation that plays parts of the game for you.' };
  },
  research: () => ({ was: 'Data is scarce: spend it on new units, rule changes and capped boosts. Projects take real time and keep running offline.',
    full: ['*Research* runs on Data, and Data is scarce. Spend it on new units, rule changes and capped boosts. Projects take real time and keep running offline.'],
    brief: 'Data buys new units, rule changes and capped boosts. Projects keep running offline.' }),
  intercepts: () => ({ was: 'Ledger transmissions recovered from raids. Copies give a bonus now; decoding burns copies for a permanent level that survives Rollback.',
    full: ['*Intercepts*: Ledger transmissions recovered from raids. Copies give a bonus now. Decoding burns copies for a permanent level that survives Rollback, which I find very reassuring.'],
    brief: 'Copies give a bonus now; decoding burns them for a permanent level that survives Rollback.' }),
  record: () => ({ was: 'Lifetime milestones that pay Commendations, spent in the Locker on upgrades that are never reset.',
    full: ['Your *Service Record*: lifetime milestones that pay Commendations. Spend them in the Locker on upgrades that are never reset. I keep count either way.'],
    brief: 'Lifetime milestones pay Commendations, for upgrades that are never reset.' }),
  dome: () => ({ was: 'Grow Kerros flora in beds. Each strain levels up and boosts one stat; Compost resets the beds for a permanent Genome bonus.',
    full: ['The *Reclamation Dome* grows Kerros flora in beds. Each strain levels up and boosts one stat; Compost resets the beds for a permanent Genome bonus.'],
    brief: 'Each strain levels up and boosts one stat; Compost pays a permanent Genome bonus.' }),
  galaxy: () => SNS.kerrosDone(S) ? ({ was: SYSTEM_INTRO.galaxy.what,
    full: ['Kerros is yours, and now you can hear past it. Three civilisations share the Meridian Cluster with you, and every system you hold adds to every income.'],
    brief: 'Three civilisations share the Cluster. Every system you hold adds to every income.' }) : ({ was: SYSTEM_INTRO.galaxy.what,
    full: ['You can hear past Kerros now, though STATIC still holds bases on it. Three civilisations share the Meridian Cluster with you, and every system you hold adds to every income.'],
    brief: 'Three civilisations share the Cluster. Every system you hold adds to every income.' }),
  command: () => {
    const n = (NUM_WORD[SNS.ROLLBACK_MIN] || String(SNS.ROLLBACK_MIN)).toLowerCase();
    return { was: `Rollback restarts the campaign for permanent bonuses once ${n} Signal Nodes are online. Kerros holds ${SNS.KERROS_BASES}; each Star Chart system you take is one more. Overclock spends Beryl to jump ahead in time. Recovered memories are kept here.`,
      full: [`*Rollback* restarts the campaign for permanent bonuses once ${n} Signal Nodes are online. Kerros holds ${SNS.KERROS_BASES}; each Star Chart system you take is one more. Overclock spends Beryl to jump ahead in time. Recovered memories are kept here; I file them.`],
      brief: `*Rollback* restarts the campaign for permanent bonuses once ${n} Signal Nodes are online: ${SNS.KERROS_BASES} on Kerros, the rest on the Star Chart.` };
  },
};
function caretSysLines(id) {
  const I = SYSTEM_INTRO[id], C = CARET_SYS[id] ? CARET_SYS[id]() : null;
  if (!I) return [];
  if (C && C.was === I.what) return caretMode === 'brief' ? [C.brief] : C.full.slice();
  return [`Found it: the *${I.name}*. ${I.what}`];
}
// A broadcast that opens: the same facts as its rules description (`src`)
const BC_CORE_TAIL = SNS.BROADCAST_TUNE ? ` Cores take only ${Math.round(SNS.BROADCAST_TUNE.core * 100)}% of it.` : '';   // sim BROADCAST_TUNE.core (7 Dec 2026)
const CARET_BC = {
  spike: { src: 'A precision energy spike. Heavy damage where it lands, then it arcs to the nearest structure on clear ground for half.' + BC_CORE_TAIL,
    full: 'Recovered: *Signal Spike*. A precision energy spike: heavy damage where it lands, then it arcs to the nearest structure on clear ground for half.' + BC_CORE_TAIL,
    brief: 'Heavy damage where it lands, then it arcs to the nearest structure on clear ground for half.' + BC_CORE_TAIL },
  beacon: { src: 'Plants a relay on clear ground. Its bubble cancels static, slowly heals troops, speeds up Signal, and dropships can land inside it. STATIC will shoot it. Up to 3 at once.',
    full: 'The *Relay Beacon* plants a relay on clear ground. Its bubble cancels static, slowly heals troops and speeds up Signal, and dropships can land inside it. STATIC will shoot it; up to 3 at once.',
    brief: 'A relay whose bubble cancels static, heals and speeds up Signal; dropships can land in it. Up to 3 at once.' },
  blackout: { src: 'Stuns defences and conscripts for 5s and punches an 8s hole in static. The one broadcast that works inside a jamming field.',
    full: '*Blackout* stuns defences and conscripts for 5 s and punches an 8 s hole in static. It is the one broadcast that works inside a jamming field.',
    brief: 'Stuns for 5 s and punches an 8 s hole in static; it works inside a jamming field.' },
  overclock: { src: 'For 7s, troops inside the field fire 45% faster and move 25% faster.',
    full: '*Surge*: for 7 s, troops inside the field fire 45% faster and move 25% faster. Put it where the fighting is.',
    brief: 'For 7 s, troops inside the field fire 45% faster and move 25% faster.' },
  hijack: { src: 'Takes over one STATIC defence for 9s. It turns on its own base and hits 50% harder.',
    full: '*Hijack* takes over one STATIC defence for 9 s. It turns on its own base and hits 50% harder. It never sees it coming.',
    brief: 'One STATIC defence fights for you for 9 s and hits 50% harder.' },
  wave: { src: 'A beam from the Lantern through your aim point and on across the base. Hits everything on the line until it meets static.' + BC_CORE_TAIL,
    full: '*Carrier Wave*: a beam from the Lantern through your aim point and on across the base. It hits everything on the line until it meets static.' + BC_CORE_TAIL,
    brief: 'A beam across the base that hits everything on the line until it meets static.' + BC_CORE_TAIL },
};
function caretBcLines(id) {
  const ab = SNS.BROADCASTS[id], C = CARET_BC[id];
  if (!ab) return [];
  if (C && ab.desc === C.src) return [caretMode === 'brief' ? C.brief : C.full];
  return [`Recovered: *${ab.name}*. ${ab.desc}`];
}
// The defeat card's lesson. Each entry restates a rules lesson (SNS.RAID_LESSONS and the timeout line) and is used only
// while that text is unchanged; any other lesson (the response team's, or a changed one) is said word for word. The
// timeout line names the base's own core (Quota Core, or an alien capital's heart), so its entry is a pattern.
const CARET_LESSON = [
  ['Land away from the Compliance Turret, Spike it while it stands outside the jamming field and kill it first: it covers the uplink ring.',
    'The Compliance Turret covers the uplink ring. Land away from it, Spike it while it stands outside the jamming field, and kill it first.'],
  ['Exposed bay: land beside the Reprint Bay and break it before it prints (a Spike from orbit does only half), then take the twin Compliance Turrets one at a time.',
    'Exposed bay. Land beside the Reprint Bay and break it before it prints: a Spike from orbit does only half. Then the twin Compliance Turrets, one at a time.'],
  ["Jammed bay: the Lantern can't touch it in static. Plant a Relay Beacon at the field's edge or Blackout it, then Spike it, or land beside it.",
    "Jammed bay: the Lantern can't touch it in static. Plant a Relay Beacon at the field's edge or Blackout it, then Spike it. Or land beside it."],
  ['Plated bay: a Spike only chips the Reprint Bay. Land beside it and focus it with every squad: Breach Charges and Rocket Salvos hit it in full.',
    'Plated bay: a Spike only chips the Reprint Bay. Land beside it and focus it with every squad; Breach Charges and Rocket Salvos hit it in full.'],
  ['Twin bays on opposite flanks: split your squads, a dropship at each, or pick a side and break that one. Blackout the field that covers one.',
    'Twin bays, on opposite flanks. Split your squads, a dropship at each, or pick a side and break that one. Blackout the field that covers one.'],
  ['Guarded bay: a Static Mast wards one Reprint Bay. Topple that mast or Blackout it first, then break the bay. Take the outer ring one side at a time.',
    'Guarded bay: a Static Mast wards one Reprint Bay. Topple that mast or Blackout it first, then break the bay, and take the outer ring one side at a time.'],
  [/^Out of time: break the (.+) firewall sooner and keep troops inside the uplink ring until it completes\.$/,
    m => `Out of time. Break the ${m[1]}'s firewall sooner, and keep troops inside the uplink ring until it completes.`],
];
function caretLessonLine(lesson) {
  for (const [src, say] of CARET_LESSON) {
    if (typeof src === 'string') { if (src === lesson) return say; continue; }
    const m = src.exec(lesson || '');
    if (m) return say(m);
  }
  return `Noted for next time: ${lesson}`;
}
// ---- in raids: a corner presence. The portrait and a one-line bubble sit at the field's lower left, just above the
// squad deck, and never take a tap (pointer-events: none). One line at a time, each heard once per save, the most urgent
// first; a line whose moment has passed (the turret fell, the bay printed) is dropped unheard and can come back later.
const caretDock = { el: null, R: null, q: [], cur: null, T: null, until: 0, shownAt: 0, nextAt: 0, t0: 0, landAt: 0, jamLast: -1e9, waitAt: 0, waitLast: -1e9, hideT: 0 };
function caretDockEl() {
  const D = caretDock;
  if (D.el && D.el.isConnected) return D.el;
  const el = document.createElement('div');
  el.id = 'caretdock'; el.className = 'caret-dock'; el.hidden = true;
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `${caretFace('sm')}<div class="cd-bub"><b class="cd-name">CARET</b><span class="cs-txt cd-txt"></span></div>`;
  $('view').appendChild(el);
  return (D.el = el);
}
function caretDockHide(instant) {
  const D = caretDock, el = D.el;
  if (D.T) { D.T.stop(); D.T = null; }
  D.cur = null;
  setInsetVar('--caret-h', 0);   // the raid feed and phone toasts take their room back
  if (!el || el.hidden) return;
  el.classList.remove('in');
  clearTimeout(D.hideT);
  if (instant || calmMotion()) el.hidden = true;
  else D.hideT = setTimeout(() => { if (!D.cur) el.hidden = true; }, 320);
}
// queue a raid line: its key (heard once per save), priority, the line in full and brief, and whether it still applies
function caretRaidLine(key, prio, full, brief, still) {
  const D = caretDock;
  const heard = key === 'retry' ? D.R?.caretRetryShown : caretHeard(key);
  if (!caretOn() || heard || (D.cur && D.cur.key === key) || D.q.some(x => x.key === key)) return;
  D.q.push({ key, prio, full, brief, still: still || (() => true), at: performance.now() });
}
function caretDockShow(item, now) {
  const D = caretDock, el = caretDockEl();
  if (item.key === 'retry') D.R.caretRetryShown = true;
  else caretMark(item.key);
  const line = caretMode === 'brief' ? item.brief || item.full : item.full;
  clearTimeout(D.hideT);
  el.hidden = false;
  el.classList.toggle('cd-low', (item.prio || 0) <= 3);   // building notes and the like: not shown over a running raid on a phone (Ruling 254)
  void el.offsetWidth;
  el.classList.add('in');
  D.cur = item; D.shownAt = now; D.until = Infinity;
  const read = Math.min(8000, Math.max(2600, 1400 + caretPlain(line).length * 42));
  // while the player scouts on a wide screen, Caret speaks from the top right, off the outer ring where ships land
  // (7 Dec 2026, playtests: the bubble sat over the lower-left landing zone on the plan screen)
  const scout = !!D.R && !D.R.clockOn && !phoneLayout();
  el.classList.toggle('cd-scout', scout);
  D.T = caretType(el, [line], { onDone: () => { D.until = performance.now() + read; } });
  setInsetVar('--caret-h', scout ? 0 : el.offsetHeight + 8);   // the raid feed and phone toasts make room while it speaks
  caretDockPlace();
}
// 22 Dec 2026 (FC visual QA): the dock stands just above the squad deck, measured now, not from the published inset (a stale
// inset left the bubble at the screen's bottom edge, under the Squads panel). Scouting keeps its top-right corner.
function caretDockPlace() {
  const el = caretDock.el;
  if (!el || el.hidden || el.classList.contains('cd-scout')) { if (el) el.style.bottom = ''; return; }
  const vr = $('view').getBoundingClientRect();
  let top = Infinity;
  for (const id of ['opsdeck', 'centerconsole', 'rightconsole']) { const r = shownBox(id); if (r && r.bottom - vr.top > vr.height * 0.5) top = Math.min(top, r.top); }
  el.style.bottom = Number.isFinite(top) ? Math.max(6, Math.round(vr.bottom - top + 8)) + 'px' : '';
}
// every raid HUD render (about 8 a second); null when there is no raid
function caretRaidTick(R) {
  const D = caretDock, now = performance.now();
  if (!R || !caretOn()) { if (D.cur || (D.el && !D.el.hidden)) caretDockHide(true); if (!R) D.R = null; return; }
  if (D.R !== R) { caretDockHide(true); Object.assign(D, { R, q: [], retryChecked: false, t0: now, nextAt: now + 2900, landAt: 0, jamLast: -1e9, waitAt: 0, waitLast: -1e9 }); }
  // a card or the result screen is up (the fight is paused under it): step away
  if (R.status !== 'active' || $('modal').innerHTML || (coachEl && !coachEl.hidden && coachCur && coachCur.kind === 'rb')) { if (D.cur || (D.el && !D.el.hidden)) caretDockHide(true); D.nextAt = Math.max(D.nextAt, now + 800); return; }
  caretRaidLessons(R, now);
  if (D.cur) {
    caretDockPlace();   // the deck can change height while the line is up
    // an urgent line (the bay, the purge pulse) cuts a calmer one short once it has been up 1.5 s
    const urgent = D.q.some(x => x.prio >= D.cur.prio + 2 && x.still());
    if (now < D.until && !(urgent && now - D.shownAt > 1500)) return;
    caretDockHide(); D.nextAt = now + (urgent ? 350 : 1100);
    return;
  }
  if (now < D.nextAt) return;
  D.q = D.q.filter(x => x.still());
  if (!D.q.length) return;
  D.q.sort((a, b) => b.prio - a.prio || a.at - b.at);
  caretDockShow(D.q.shift(), now);
}
// the first Hold, Retreat or Auto: the order's own line (ORDERS[o].told, kept here as `was`), said by Caret in the corner
const CARET_ORD = {
  hold: { was: 'Holding: the squad stays put and fights only what comes into range.', say: 'Holding. They stay put and fight only what comes into range.' },
  retreat: { was: 'Retreating to the nearest Relay Beacon or the landing point, without stopping to fight.', say: 'Retreating to the nearest Relay Beacon or the landing point, without stopping to fight.' },
  auto: { was: 'Auto: the squad picks its own targets again.', say: 'Auto. They pick their own targets again.' },
};
const caretOrdLine = (o, told) => { const C = CARET_ORD[o]; return C && C.was === told ? C.say : told; };
// The raid lessons, each from what the fight shows right now. Facts as Help › Incursions and the raid HUD state them.
function caretRaidLessons(R, now) {
  const D = caretDock, B = R.buildings || [], adaptive = caretMode === 'adaptive';
  if (adaptive && !R.test && !D.retryChecked && now >= D.nextAt) {
    D.retryChecked = true;
    const help = SNS.struggleOf(S, R.baseId);
    if (help.struggling && help.canWin && help.tip) caretRaidLine('retry', 7, help.tip);
  }
  const I = typeof SNS.raidStageInfo === 'function' ? SNS.raidStageInfo(R) : null;
  const core = B.find(b => b.isCore), coreN = R.reclaimId ? 'Outpost Relay' : (core && core.name) || 'Quota Core', coreW = coreN.split(' ').pop().toLowerCase();
  const mast1 = B.find(b => b.type === 'mast'), mastsN = `${(mast1 && mast1.name) || 'Static Mast'}s`, mastsW = mastsN.split(' ').pop().toLowerCase();
  const live = R.squads.filter(q => q.state === 'deployed' && q.members.some(m => m.hp > 0));
  if (live.length && !D.landAt) D.landAt = now;
  // the Quota response: a Reprint Bay that will print, named with its puzzle (heard once per bay puzzle)
  const bayLive = () => !!R.resp && !R.resp.done && !R.resp.printed && (R.buildings || []).some(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent);
  if (bayLive()) {
    const V = bayVariantInfo(R.bayVariant), two = B.filter(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent).length > 1;
    if (adaptive) {
      const traits = {
        exposed: 'Broadcasts hit it harder once a squad has landed.',
        jammed: 'The bay sits in static, which blocks most broadcasts.',
        plated: 'Its plating absorbs most broadcast damage.',
        twin: 'Each bay can print a team of its own.',
        guarded: 'A Static Mast shields the bay while it stands.',
      };
      caretRaidLine('bay:' + (R.bayVariant || 'exposed'), 6, 'A Reprint Bay prints a response team sized to your fleet. ' + (traits[R.bayVariant] || traits.exposed), '', bayLive);
    } else caretRaidLine('bay:' + (R.bayVariant || 'exposed'), 6,
      `${two ? 'Those Reprint Bays print' : 'That Reprint Bay prints'} a response team sized to your fleet ${R.resp.delay} s after your first drop or broadcast. ${V ? `${V.name} · ${V.hint}.` : `Break ${two ? 'them' : 'it'} first.`}`,
      `Break the Reprint Bay before it prints, ${R.resp.delay} s after your first drop or broadcast.`, bayLive);
  }
  // scouting: the order of the stages, and when the clock starts
  if (!R.clockOn && now - D.t0 > 2800 && adaptive)
    caretRaidLine('scout', 5, 'Select a defence while scouting to see how far its guns reach.', '', () => !R.clockOn);
  else if (!R.clockOn && now - D.t0 > 2800) {
    const obj = raidObjective(R), say = { Masts: `topple the ${mastsN}`, Firewall: `break the ${coreN}'s firewall`, Uplink: 'hold the uplink ring', Heart: `break the ${coreN}`, 'Last stand': 'destroy it in its last stand' };
    const steps = obj.steps.map((n, i) => obj.skip.includes(i) ? '' : say[n] || '').filter(Boolean).join(', ');
    const pt = !(R.teams && R.teams.purge && R.teams.purge.n) ? '' : R.raze ? ` At ${razeStandPct()}% the ${coreW} makes its last stand: ${R.teams.purge.n} defenders rush in. Keep your squads together.` : ` When the ${coreW} breaks, a purge team of ${R.teams.purge.n} rushes the ring: have every squad there.`;
    caretRaidLine('scout', 5, `${steps ? steps[0].toUpperCase() + steps.slice(1) + '. ' : ''}The clock waits for your first launch or broadcast.${pt}`,
      'The clock waits for your first launch or broadcast.', () => !R.clockOn);
  }
  // beta.21 item 4: while scouting, the first time each enemy structure type shows up, one plain line about what it punishes (bldgtext.js), once ever
  if (!R.clockOn && now - D.t0 > 3600) {
    const GTb = window.SNS_GUIDE_TEXT || {}, BT = GTb.bldg || {}, seenT = {};
    for (const bb of R.buildings) if (!bb.destroyed && !bb.converted && BT[bb.type] && bb.type !== 'mast' && bb.type !== 'reprint' && !seenT[bb.type]) { seenT[bb.type] = 1; caretRaidLine('bt:' + bb.type, 3, BT[bb.type].first, BT[bb.type].first, () => !R.clockOn); }
    const bn = (GTb.baseNote || {})[R.key]; if (bn) caretRaidLine('bn:' + R.key, 4, bn, bn, () => !R.clockOn);
  }
  // the first raid's turret (as the defeat card and the Lantern cue put it)
  const rw = !R.test && (S.worldBases || []).find(x => x.id === R.baseId);
  const rwT = rw && rw.key === 'rustwall' && (rw.wave || 1) === 1 ? B.find(b => b.type === 'turret' && !b.destroyed && !b.converted) : null;
  const spiked = () => (((R.lantern && R.lantern.uses) || {}).spike || 0) > 0;
  if (rwT && (!adaptive || rwT.plated) && bcOpen('spike') && !spiked() && (R.clockOn || caretHeard('scout')))
    caretRaidLine('turret', 4, adaptive ? 'The turret is plated. Signal Spike can crack its armour.' : `That *${rwT.name}* covers the uplink ring. Spike it from the Lantern before you break the firewall.`,
      'Spike the turret first: it covers the uplink ring.', () => !rwT.destroyed && !rwT.converted && !spiked());
  if (R.clockOn && I && I.id === 'firewall')
    caretRaidLine('firewall', 4, adaptive ? (R.raze ? 'On a living world, the heart has to fall before colony ships can land.' : 'Once the upload finishes, the rest of the base changes sides.') : `${I.masts ? `The ${mastsW} are down, so nothing seals the ${coreN} now.` : `Nothing seals the ${coreN} here.`} ${R.raze ? `Shoot it down: at ${razeStandPct()}% it makes its last stand.` : 'Shoot it down to 0%.'}`,
      R.raze ? `Shoot the ${coreW} down.` : `Shoot the ${coreW} down to 0%.`, () => { const J = SNS.raidStageInfo(R); return !!J && J.id === 'firewall'; });
  if (I && I.pulse && (I.pulse.charging || I.pulse.next < 6))
    caretRaidLine('pulse', 5, adaptive ? "The purge pulse hits friendly troops inside the red ring. A stunned core can't fire it." : `That red ring is the purge pulse: it hits every trooper at the ${coreW}'s foot. Move them out, then Hold: they keep shooting from outside it.`,
      'Red ring: Move out, then Hold.', () => { const J = SNS.raidStageInfo(R); return !!(J && J.pulse); });
  // the purge team (sim R.purgeWarn, 7 Dec 2026): said before the core breaks, while there is time to gather
  if (R.clockOn && R.purgeWarn && !R.uplink && R.raze)
    caretRaidLine('purge', 6, adaptive ? 'The last-stand defenders come in from the far side of the heart.' : `The ${coreN} is about to make its last stand: ${R.purgeWarn.n} defenders rush in from the far side. Keep your squads together${bcOpen('blackout') ? ', and keep a Blackout for them: it stuns them for 5 s' : ''}.`,
      'Last stand next: regroup.', () => !!R.purgeWarn && !R.stagePurged && R.status === 'active');
  else if (R.clockOn && R.purgeWarn && !R.uplink)
    caretRaidLine('purge', 6, adaptive ? 'The purge team rushes the ring as soon as the firewall falls.' : `The ${coreN} is about to break. Then a purge team of ${R.purgeWarn.n} rushes into the uplink ring, and nothing uploads while they stand in it. Get every squad to the ring${bcOpen('blackout') ? ', and keep a Blackout for the team: it stuns them for 5 s' : ''}.`,
      'Purge team next: gather at the ring.', () => !!R.purgeWarn && !R.uplink && R.status === 'active');
  // a living world's heart in its last stand (sim R.raze, 7 Dec 2026): no uplink, the base dies with it
  if (!adaptive && R.clockOn && R.raze && I && I.id === 'stand')
    caretRaidLine('stand', 5, `Its last stand. Kill the ${coreN} and the whole base withers with it. A living world takes no overwrite: SIGNAL's colony ships land after the battle.`,
      `Kill the ${coreW}: the base withers.`, () => R.status === 'active' && !!R.stagePurged);
  if (R.clockOn && R.uplink)
    caretRaidLine('uplink', 4, adaptive ? 'Leave the ring empty and the upload drains. If progress reaches zero, the firewall can reboot.' : 'The firewall is down. Hold the cyan ring for about 10 seconds. STATIC troops inside it stall the uplink, so clear them out first. More troops, faster.',
      'Hold the ring about 10 s. Clear it first.', () => !!R.uplink && !R.overwritten);
  // melee slots: a Breaker queued at a full ring (m.waiting) for over a second
  if (live.some(q => q.members.some(m => m.hp > 0 && m.melee && m.waiting))) { D.waitLast = now; if (!D.waitAt) D.waitAt = now; } else D.waitAt = 0;
  if (D.waitAt && now - D.waitAt > 1200)
    caretRaidLine('melee', 3, adaptive ? 'Only Breakers with room to reach a structure can hit it. The others wait for a slot.' : 'Full ring. Breakers fight from slots round a structure, and the spares wait at the edge, dealing nothing. Give them another target.',
      'Spare Breakers wait for a free slot.', () => performance.now() - D.waitLast < 8000);
  // static: troops in a jamming field
  if (live.some(q => q.members.some(m => m.hp > 0 && m.jammed))) D.jamLast = now;
  if (R.clockOn && now - D.jamLast < 200)
    caretRaidLine('jam', 3, adaptive ? 'Static slows squad fire and blocks most Lantern broadcasts.' : `Jammed: troops in that field fire 25% slower, and the Lantern can't broadcast into it.${bcOpen('blackout') ? ' Blackout is the one broadcast that works inside it.' : bcOpen('beacon') ? " A Relay Beacon's bubble cancels static." : ''}`,
      'Jammed: troops fire 25% slower in the field.', () => performance.now() - D.jamLast < 6000);
  // orders, once the squads have been down a few seconds
  if (!adaptive && ordersOn() && live.length && D.landAt && now - D.landAt > 7000)
    caretRaidLine('orders', 2, `Squads pick their own fights. ${raidUsesTouch ? 'Tap' : 'Right-click'} a structure to focus it, or use Move, Hold and Retreat above the squad cards.`,
      `${raidUsesTouch ? 'Tap' : 'Right-click'} a structure to focus fire.`, () => R.squads.some(q => q.state === 'deployed'));
}
// ---- an aside on a screen (Standing Orders): the portrait and one line, kept for the rest of the session it first shows
const caretAsideNow = {};
function caretAside(key, full, brief) {
  if (!caretOn() || !S) return '';
  if (caretHeard(key) && !caretAsideNow[key]) return '';
  caretAsideNow[key] = 1; caretMark(key);
  return `<div class="caret-aside">${caretFace('xs')}<span><b class="ca-name">Caret</b> ${caretInline(caretMode === 'brief' ? brief || full : full)}</span></div>`;
}
// The first raid win: what a Signal Node is, on the result card (the owner asked where to build them, 7 Dec 2026). The
// node counts on Return to Base (finishRaid), so the line points at the top bar's count back at base; a phone hides that
// crest, so there it points at the World Map only. Caret says it; with Caret off the card says it plainly.
function caretNodeHtml(sum) {
  if (!sum || !sum.won || sum.active || sum.test || sum.reclaimId || caretHeard('node')) return '';
  const R = S.raid, base = R && (S.worldBases || []).find(b => b.id === R.baseId);
  if (!base) return '';
  caretMark('node');
  const nb = SNS.NODE_BONUS && SNS.NODE_BONUS[base.key], bonus = nb && nb.text;
  const wide = !window.matchMedia('(max-width:520px)').matches;
  if (!caretOn()) return `<div class="rs-sect s-cyan rs-node"><div class="small"><b>Signal Node:</b> you don't build them. Every STATIC base you overwrite comes online as one${bonus ? `; this one pays <b>${esc(bonus)}</b> for good` : ''}. New systems and broadcasts open as nodes add up${wide ? '; back at base the count sits top left' : ''}.</div></div>`;
  const lines = caretMode === 'brief'
    ? [`*Signal Node* online${bonus ? `: ${bonus} for good` : ''}. Every base you overwrite becomes one; new systems open as they add up.`]
    : ["That base is yours now: a *Signal Node*. You don't build nodes; every STATIC base you overwrite in a raid comes online as one.",
      `${bonus ? `This one pays *${bonus}* for good. ` : ''}New systems and broadcasts open as nodes add up. ${wide ? 'Back at base the count sits top left, and the' : 'The'} World Map has the next base.`];
  return `<div class="rs-sect s-cyan rs-node">${caretSayHtml(lines, { cls: 'cs-sm', delay: 900 })}</div>`;
}
// Standing Orders, the first time the card shows (Command or the away digest); its own note says when an order takes hold
const caretStandingAside = () => caretAside('standing', "Pick one *Standing Order* for long absences: it changes what runs while you're away. Only one at a time.",
  'One *Standing Order* at a time, for long absences.');
// One card at a time. NEW SYSTEM cards wait in a queue: never over a fight or another card; shown on the first
// visit to that tab, or once the player has gone about a second without a touch. Help > Intro cards replays them.
const introQ = [];
let lastInputAt = 0, modalShownAt = 0, modalClosedAt = 0, modalWasOpen = false, bcIntroAt = 0;
let loreBuf = [], loreAt = 0;   // recovered memories, merged into one toast once things are calm
function maybeIntroSystem(shownIds) {
  if (!S.seenSys) { S.seenSys = {}; for (const id of shownIds) S.seenSys[id] = 1; return; }
  for (const id of shownIds) if (SYSTEM_INTRO[id] && !S.seenSys[id] && !introQ.includes(id)) introQ.push(id);
}
// a fight the player is in: an incursion (scouting too), a base assault or its warning, or scouts at the gate
function liveFight() {
  const sk = S.skirmish;
  return !!(S.raid || (sk && (sk.warnT > 0 || sk.sweepActive || (sk.probing && (sk.raiders || []).some(r => !r.leaving)))));
}
function cardBlocked() {
  return liveFight() || !!$('modal').innerHTML || !!buildMode || !!moveMode || !!moveId || $('console').classList.contains('camp-view');
}
// a broadcast's card waits in the same queue as 'bc:<id>'
const introSeen = id => id.startsWith('bc:') ? !!(S.bcSeen && S.bcSeen[id.slice(3)]) : !!S.seenSys[id];
function maybeIntroBroadcasts() {
  bcFlags();
  if (!S || !S.bcSeen) return;
  for (const id of bcInfo().unlocked) if (!S.bcSeen[id] && !introQ.includes('bc:' + id)) introQ.push('bc:' + id);
}
// Ruling 249-A: Prominent framed 54px icon medallion for unlock splash pop-ups (matches deck/toolbar icon & color)
const SYS_MEDALLION = {
  pipeline:   { icon: 'pipe',    color: '#2ad4ff' },
  world:      { icon: 'compass', color: '#ff5c7a' },
  workshop:   { icon: 'salvage', color: '#a3e635' },
  research:   { icon: 'data',    color: '#c084fc' },
  intercepts: { icon: 'sub',     color: '#c084fc' },
  record:     { icon: 'medal',   color: '#ffd23a' },
  dome:       { icon: 'leaf',    color: '#4ade80' },
  galaxy:     { icon: 'route',   color: '#38bdf8' },
  command:    { icon: 'dp',      color: '#ffd23a' },
};
function bcMedallionColor(ab) {
  if (!ab) return '#2ad4ff';
  return ab.kind === 'good' ? '#4ade80' : ab.kind === 'emp' ? '#c084fc' : ab.kind === 'threat' ? '#ff5c7a' : '#2ad4ff';
}
function unlockMedallionHtml(iconName, color) {
  return `<div class="unlock-medallion" style="--med-c:${color || '#2ad4ff'}" aria-hidden="true">${ico(iconName || 'cyan')}</div>`;
}
const UNIT_UNLOCK_MAP = {
  unlock_sniper: { unit: 'sniper',   preset: 'recon',   color: '#38bdf8' },
  unlock_rocket: { unit: 'rocket',   preset: 'demolition', color: '#fb923c' },
  unlock_bul:    { unit: 'bulwark',  preset: 'phalanx', color: '#4ade80' },
  unlock_how:    { unit: 'howitzer', preset: 'siege',   color: '#f59e0b' },
  unlock_wisp:   { unit: 'wisp',     preset: 'swarm',   color: '#c084fc' },
};
function unitUnlockCard(resId) {
  const m = UNIT_UNLOCK_MAP[resId];
  const U = m && SNS.UNITS && SNS.UNITS[m.unit];
  if (!U) return;
  const abId = SNS.PRESET_ABILITY && SNS.PRESET_ABILITY[m.preset];
  const ab = abId && SNS.SQUAD_ABILITIES && SNS.SQUAD_ABILITIES[abId];
  if (typeof SFX !== 'undefined') SFX.play('unlock');
  modal(`<div class="kicker" style="color:${m.color};font-weight:700;letter-spacing:.12em;font-size:calc(11px*var(--ts,1))">NEW UNIT &amp; SQUAD ABILITY UNLOCKED</div>
    <div class="unlock-splash-head">
      ${unlockMedallionHtml(ab ? ab.icon : m.unit, m.color)}
      <div class="unlock-splash-ttl"><h2>${esc(U.name)}</h2><div class="us-sub unit-tag">${esc(U.tag || U.role || 'Combat unit online at the Barracks')}</div></div>
    </div>
    ${ab ? `<div class="kv"><span>Squad ability</span><b>${ico(ab.icon)} ${esc(ab.name)}</b></div><p class="small mute" style="margin:6px 0 10px">${esc(ab.desc)}</p>` : ''}
    <div class="kv"><span>Seats</span><b>${SNS.unitSeats(m.unit)} per trooper</b></div>
    <div class="kv"><span>Equip in</span><b>Barracks · Squad type picker</b></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn primary" data-act="unlock_equip" data-u="${resId}">Add to Squad</button><button class="btn" data-act="closemodal">Later</button></div>`, 'intro-box');
}
function bcIntroCard(id, here) {
  const ab = SNS.BROADCASTS[id];
  if (!ab) return;
  bcFlags(); S.bcSeen[id] = 1;
  const qi = introQ.indexOf('bc:' + id);
  if (qi >= 0) introQ.splice(qi, 1);
  const nx = bcInfo().next;
  if (here !== 'replay' && typeof SFX !== 'undefined') SFX.play('unlock');
  const medCol = bcMedallionColor(ab);
  modal(`<div class="kicker" style="color:${medCol};font-weight:700;letter-spacing:.12em;font-size:calc(11px*var(--ts,1))">${here === 'replay' ? 'INTRO CARD' : 'NEW BROADCAST · THE LANTERN'}</div>
    <div class="unlock-splash-head">
      ${unlockMedallionHtml(ab.icon, medCol)}
      <div class="unlock-splash-ttl"><h2 class="bc-intro-h"><span>${esc(ab.name)}</span>${raidUsesTouch ? '' : `<kbd>${ab.hk}</kbd>`}</h2><div class="us-sub">${ab.cost} Signal · ${ab.cd}s recharge</div></div>
    </div>
    ${caretOn() ? caretSayHtml(caretCardLines(caretBcLines(id)), { dismiss: true, intro: SNS.caretIntroDue(caretState().seen, caretMode === 'brief') }) : `<p style="margin:0 0 10px">${esc(ab.desc)}</p>`}
    <div class="small" style="margin:2px 0 6px">${esc(window.SNS_GUIDE_TEXT.lantern.card)}</div>
    <div class="kv"><span>Fire it</span><b>${raidUsesTouch ? 'Tap it on the Lantern deck, then tap the field' : `Press ${ab.hk} or click it on the Lantern deck, then click the field`}</b></div>
    <div class="kv"><span>Next to open</span><b>${nx ? `${esc(SNS.BROADCASTS[nx.id].name)} at ${gateNote(nx.at)}${nodeSrc()} (${nx.have}/${nx.at})` : 'Every broadcast is open'}</b></div>
    ${here === 'replay' || (S.bcUsed || {})[id] ? '' : '<div class="small" style="margin-top:8px;color:var(--keys)">It is marked NEW on the Lantern deck in your next raid until you fire it.</div>'}
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn primary" data-act="intro_ok">${here === 'replay' ? 'Close' : 'Got it'}</button></div>
    <div class="small mute" style="margin-top:8px">Read it again any time: Help › Intro cards.</div>`, 'intro-box');
  caretPlayIn($('modal'));
}
// Wave 5 (Ruling 265): the Inspector's "Fed by / Feeds" strip from the closed-loop graph; empty when the bridge or the system is absent
const W5_SYS = { pipeline: 'pipeline', intercepts: 'intercepts', workshop: 'workshop', research: 'research', record: 'records', dome: 'dome', galaxy: 'galaxy' };
function w5LinkStrip(id) {
  const B = window.SNS_WAVE5_BRIDGE, k = W5_SYS[id];
  if (!B || !k) return '';
  try { const m = B.getInspectorLinkMeta(k); return m && m.html ? `<div class="w5-links">${m.html}</div>` : ''; } catch (_) { return ''; }
}
function introCard(id, here) {
  if (id.startsWith('bc:')) { bcIntroCard(id.slice(3), here); return; }
  if (id.startsWith('unit:')) { unitUnlockCard(id.slice(5)); return; }
  const I = SYSTEM_INTRO[id];
  if (!I) return;
  // r3: a card offered with "Later" is only seen once it is opened; until then it waits for the first visit to its tab
  // (its NEW badge stays), so "Later" really defers instead of coming straight back
  S.seenSys = S.seenSys || {};
  if (here !== false) S.seenSys[id] = 1;
  const qi = introQ.indexOf(id);
  if (qi >= 0) introQ.splice(qi, 1);
  if (here !== 'replay' && typeof SFX !== 'undefined') SFX.play('unlock');
  const med = SYS_MEDALLION[id] || { icon: 'cyan', color: '#2ad4ff' };
  modal(`<div class="kicker" style="color:${med.color};font-weight:700;letter-spacing:.12em;font-size:calc(11px*var(--ts,1))">${here === 'replay' ? 'INTRO CARD' : 'NEW SYSTEM ONLINE'}</div>
    <div class="unlock-splash-head">
      ${unlockMedallionHtml(med.icon, med.color)}
      <div class="unlock-splash-ttl"><h2>${esc(I.name)}</h2></div>
    </div>
    ${caretOn() ? caretSayHtml(caretCardLines(caretSysLines(id)), { dismiss: true, intro: SNS.caretIntroDue(caretState().seen, caretMode === 'brief') }) : `<p style="margin:0 0 10px">${esc(I.what)}</p>`}
    ${I.lines ? `<ul class="intro-lines">${I.lines.map(([k, t]) => `<li><b>${esc(k)}:</b> ${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="kv"><span>Fed by</span><b>${esc(I.fed)}</b></div>
    <div class="kv"><span>Feeds</span><b>${esc(I.feeds)}</b></div>
    ${w5LinkStrip(id)}
    <div class="row" style="gap:8px;margin-top:12px">${here === true
      ? '<button class="btn primary" data-act="intro_ok">Got it</button>'
      : `<button class="btn primary" data-act="intro_open" data-s="${id}">Open ${esc(I.name)}</button><button class="btn" data-act="closemodal">${here === 'replay' ? 'Close' : 'Later'}</button>`}</div>
    <div class="small mute" style="margin-top:8px">Read it again any time: Help › Intro cards.</div>`, 'intro-box');
  caretPlayIn($('modal'));
}
// Every frame: show the next queued card when the moment is right.
// r3 (6 Dec 2026): eight cards in the first 20 minutes, each eating a click, so: at most one card pops by itself per
// return to the base view (load, a raid's end, back from another screen), and only a broadcast's card, the one the next
// raid needs. A system's card waits for the first visit to its tab, which wears a NEW badge until then.
let baseVisit = { shown: false }, wasBaseView = false, introForce = null;
const sysUnseen = id => !!(S && S.seenSys && SYSTEM_INTRO[id] && !S.seenSys[id]);
function pumpCards(now) {
  const open = !!$('modal').innerHTML;
  if (modalWasOpen && !open) modalClosedAt = now;
  modalWasOpen = open;
  if (S && S.seenSys && now - bcIntroAt > 1000) { bcIntroAt = now; maybeIntroBroadcasts(); }
  const baseView = !!S && !S.raid && screen === 'base';
  if (baseView && !wasBaseView) baseVisit = { shown: false };
  wasBaseView = baseView;
  // the first siege a save meets explains itself, on whatever screen the player is on, ahead of any system card
  if (siegeCardDue(now)) { siegeNoticeCard(false); return; }
  if (!introQ.length || !S || !S.seenSys) return;
  for (let i = introQ.length - 1; i >= 0; i--) if (introSeen(introQ[i])) introQ.splice(i, 1);
  if (!introQ.length || cardBlocked()) return;
  const here = introQ.find(id => id === screen);
  if (here) { introCard(here, true); return; }            // first visit to that tab
  if (introForce && introQ.includes(introForce)) { const f = introForce; introForce = null; introCard(f, false); return; }   // the #intro= dev hook
  if (!baseView || baseVisit.shown) return;
  if (now - modalClosedAt < 2500 || now - lastInputAt < 1000) return;   // a breath after another card; wait for a still moment
  const bc = introQ.find(id => id.startsWith('bc:'));
  if (!bc) return;
  baseVisit.shown = true;
  introCard(bc, false);
}

// ---------------------------------------------------------------- GUIDE POINTER (16 Dec 2026, beta.19, items 2 and 14)
// One bubble and one ring at a time (item 19): the ring pulses on the control the current guide step names, the rest of
// the screen is lightly dimmed, the bubble carries "n of 6", the one-line step in 16 px+ type with the action in bold, and
// a small Skip guide link. Nothing blocks input: the layer ignores the pointer, so the player's press reaches the control.
// It holds until the step is done (S.stage moves on). All text comes from guidetext.js.
const COACH_SEL = {
  0: ['[data-act="build_start"][data-id="refinery"]'],
  1: ['[data-act="rig"][data-k="harv"]', '[data-act="focus_base"][data-id="hq"]'],
  2: () => { const e = n => SNS.homeBuildingEntry && SNS.homeBuildingEntry(S, n); return [e('barracks') ? '[data-act="build_start"][data-id="hangar"]' : '[data-act="build_start"][data-id="barracks"]']; },
  3: ['[data-act="refit_fleet"]', '[data-act="focus_base"][data-id="barracks"]'],
  4: ['[data-act="raid_launch"]', '[data-act="jump_unlock"][data-s="world"]'],
  5: () => [SNS.isHomeBuilt(S, 'lab') ? '[data-act="research"]' : '[data-act="build_start"][data-id="lab"]', SNS.isHomeBuilt(S, 'lab') ? '.ctx-tab[data-bt="lab"]' : '[data-act="focus_base"][data-id="hq"]'],
};
COACH_SEL.p0 = ['[data-act="pick_pipe"][data-id="workers"]', '[data-act="pick_pipe"]'];
COACH_SEL.p1 = ['[data-act="boost_eng"]', '[data-act="fuel_all"]', '[data-act="pick_pipe"]'];
COACH_SEL.p2 = ['[data-act="pick_pipe"][data-id="drill"]', '[data-act="pick_pipe"]'];
let pipeBeat = 0, menuBeat = 0, menuBeatId = '';
// beta.20 item 7: a coach for every menu, in the new tree. `due` says where it belongs; `sel` is the control each beat points at.
// All of them wait for the end of the guide, show one card at a time (never over a modal, a raid or the guide's own bubble),
// once per menu, and one tap on Skip marks a menu done. A finished coach counts toward its chapter (sim CHAPTERS, menu_<id>).
const upIs = id => screen === 'upgrades' && upTabNow() === id;
const MENU_COACH = {
  base: { due: () => screen === 'base' && !!document.querySelector('.ctx-tabs'), sel: [['.ctx-tabs'], ['.act-row'], ['#dock-tabs']] },
  world: { due: () => screen === 'world', sel: [['.wp-list'], ['.wp-rec .btn', '.wp-rec'], ['.wp-fleet']] },
  proving: { due: () => screen === 'world' && !!wpDetOpen.__proving, sel: [['.wp-prov .wp-list', '.wp-prov summary'], ['.wp-prov summary'], ['[data-act="sim_gen"]']] },
  galaxy: { due: () => screen === 'galaxy', sel: [['.gal-bar'], ['.gal-bar .fchips'], ['.gal-bar']] },
  workshop: { due: () => screen === 'workshop', sel: [['.bench .brow', '.bench'], ['.buy-mul-bar'], ['#armory-sec']] },
  research: { due: () => screen === 'research', sel: [['.res-idle', '.res-main'], ['.res-row.pin [data-act="research"]', '.res-row.pin'], ['.res-branches']] },
  crew: { due: () => screen === 'crew', sel: [['.slot-grid'], ['.subrow'], ['#crew-exped']] },
  intercepts: { due: () => screen === 'intercepts', sel: [['.int-rows'], ['[data-act="int_decode"]'], ['.scr-bar .chip']] },
  dome: { due: () => screen === 'dome', sel: [['.bed-seg'], ['.bed-seg'], ['[data-act="dome_compost"]', '.scr-side']] },
  command: { due: () => screen === 'command', sel: [['[data-act="rollback"]'], ['[data-act="rollback"]'], ['.scr-body']] },
  record: { due: () => screen === 'record', sel: [['.rec'], ['.gs-tab[data-tab="locker"]'], ['.rec.gold', '.rec']] },
  doctrine: { due: () => upIs('doctrine'), sel: [['.up-head'], ['.brow'], ['.up-head']] },
  locker: { due: () => upIs('locker'), sel: [['.up-head'], ['.brow'], ['.up-head']] },
  seedbank: { due: () => upIs('seed'), sel: [['.up-head'], ['.up-head'], ['.up-head']] },
  exchange: { due: () => upIs('exchange'), sel: [['.up-head'], ['.brow'], ['.b-auto', '.brow']] },
  settings: { due: () => !!document.getElementById('settings-title'), sel: [['[data-act="sound"]'], ['[data-act="export_save"]', '#modal .box'], ['[data-act="stats_toggle"]', '#modal .box']] },
};
const COACH_MENU_ORDER = ['settings', 'proving', 'base', 'world', 'galaxy', 'workshop', 'research', 'crew', 'intercepts', 'dome', 'command', 'record', 'doctrine', 'locker', 'seedbank', 'exchange'];
// the one menu coach due right now, with its beat; null while the guide runs, a raid, a card or a modal is up (Settings is the modal that may host its own)
function menuCoachCur() {
  if (!S || S.raid || buildMode || moveMode || screen === 'help' || (S.stage != null && S.stage < SNS.STAGES.length) || !window.SNS_GUIDE_TEXT || !window.SNS_GUIDE_TEXT.coach) return null;
  const modalOpen = !!$('modal').innerHTML.trim(), seen = S.coachSeen || {};
  for (const id of COACH_MENU_ORDER) {
    if (seen[id]) continue;
    if (modalOpen && id !== 'settings') continue;
    if (!modalOpen && id === 'settings') continue;
    let due = false; try { due = !!MENU_COACH[id].due(); } catch (_) {}
    if (!due) continue;
    if (menuBeatId !== id) { menuBeatId = id; menuBeat = 0; }
    return { id, beat: menuBeat, total: window.SNS_GUIDE_TEXT.coach[id].length };
  }
  return null;
}
function menuCoachDone(id) { S.coachSeen = S.coachSeen || {}; S.coachSeen[id] = 1; menuBeat = 0; menuBeatId = ''; coachKey = ''; if (SNS.checkChapters) SNS.checkChapters(S); drainStageToasts(); save(); }
// the Pipeline coach is due on the Pipeline screen until this save has seen it (S.coachSeen.pipeline, additive)
COACH_SEL.r0 = ['[data-act="res_info"]', '[data-act="research"]'];
// which screen coach is due: the Pipeline, or Research on a save that never started a project (items 3 and 5)
function coachDueKey() {
  if (!S || S.raid) return '';
  const seen = S.coachSeen || {};
  if (screen === 'pipeline' && !seen.pipeline) return 'pipeline';
  if (screen === 'research' && !seen.research && !(S.stage != null && S.stage < SNS.STAGES.length) && SNS.researchOpen && SNS.researchOpen(S) && !Object.values(S.research || {}).some(v => v > 0)) return 'research';
  return '';
}
const coachLines = k => k === 'research' ? window.SNS_GUIDE_TEXT.research : window.SNS_GUIDE_TEXT.pipe;
function pipeCoachDone() { S.coachSeen = S.coachSeen || {}; S.coachSeen[coachDueKey() || 'pipeline'] = 1; pipeBeat = 0; coachKey = ''; }
const COACH_TIP = { 0: 'build', 1: 'earn', 3: 'raid', 4: 'lantern' };

// ---------------------------------------------------------------- beta.23 (ruling 105, wave B): reveal, win-every-step, raid beats, raiders' warning
// Item 16: a new save reveals each part at the step that brings it; the part glows and one line says what is new.
let rvBooted = false, rvNote = null;
function revealTick(now) {
  if (!S || !S.reveal) return;
  const R = S.reveal, GT = window.SNS_GUIDE_TEXT;
  R.seen = R.seen || {};
  const fresh = [];
  for (const k of Object.keys(SNS.REVEAL_AT)) if (!R.seen[k] && SNS.revealed(S, k)) { R.seen[k] = 1; fresh.push(k); }
  if (rvNote && now > rvNote.until) { rvNote = null; delete document.documentElement.dataset.rvg; }
  if (!fresh.length || !rvBooted) { rvBooted = true; return; }
  const L = (GT && GT.reveal && GT.reveal.line) || {}, keys = fresh.filter(k => k !== 'refinery');
  const at = k => SNS.REVEAL_AT[k], lineKey = keys.map(at).find(a => L[a]);
  if (!keys.length) return;
  document.documentElement.dataset.rvg = keys.join(' ');
  rvNote = { text: lineKey != null ? L[lineKey] : '', until: now + 4800, toastAt: now + 700, shown: false, keys };
  if (SNS.revealOn(S) || keys.includes('turret')) { window.__rvLog = window.__rvLog || []; window.__rvLog.push({ t: S.t, stage: S.stage, keys, text: rvNote.text }); }
}
// Item 17: the step's pay flies from the card into each counter, with a sound; the counter pops as it lands
function flyReward(gives, sid) {
  if (!gives || typeof document === 'undefined') return;
  setTimeout(() => flyRewardNow(gives, sid), 220);   // a counter this step reveals is drawn on the next frames: aim at it once it is there
}
function flyRewardNow(gives, sid) {
  const keys = Object.keys(gives).filter(k => gives[k] > 0), W = innerWidth, H = innerHeight;
  const cb = coachEl && !coachEl.hidden ? coachEl.querySelector('.co-bubble') : null, cr = cb && cb.getBoundingClientRect();
  const sx = cr && cr.width ? cr.left + cr.width / 2 : W / 2, sy = cr && cr.width ? cr.top + cr.height / 2 : H * 0.42;
  window.__rvFly = window.__rvFly || [];
  try { SFX.play('milestone'); } catch (_) {}
  keys.forEach((k, i) => {
    const chip = document.querySelector(`.top-rail [data-hudv="${k}"]`), rd = chip && chip.closest('.rd'), tr = rd && rd.getBoundingClientRect();
    const hit = !!(tr && tr.width), tx = hit ? tr.left + tr.width / 2 : W / 2, ty = hit ? tr.top + tr.height / 2 : 26;
    const el = document.createElement('div');
    el.className = 'rv-fly ' + k; el.textContent = `+${fmt(gives[k])} ${RES_NAME[k] || k}`;
    el.style.left = sx + 'px'; el.style.top = (sy + i * 22) + 'px';
    document.body.appendChild(el);
    window.__rvFly.push({ sid, k, v: gives[k], from: [Math.round(sx), Math.round(sy + i * 22)], to: [Math.round(tx), Math.round(ty)], hit });
    const dx = tx - sx, dy = ty - (sy + i * 22);
    const done = () => { el.remove(); if (rd) { rd.classList.add('rv-pop'); setTimeout(() => rd.classList.remove('rv-pop'), 520); } };
    if (el.animate) { const a = el.animate([{ transform: 'translate(-50%,-50%) scale(1.2)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.6)`, opacity: 0.2 }], { duration: 950, delay: i * 130, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' }); a.onfinish = done; setTimeout(done, 950 + i * 130 + 600); }
    else setTimeout(done, 1000 + i * 130);
  });
}
// Item 25: commanding units in the first raid. One beat at a time, each waiting for the player to do it.
const rbSeen = () => { S.coachSeen = S.coachSeen || {}; return (S.coachSeen.rb = S.coachSeen.rb || {}); };
let rbLate = null, rbFocusAt = 0;
let rbRet = null, rbBack = null;   // ruling 316: the fading Retreat tip and the how-to-send-them-back cue (this raid only)
function rbDone(beat) {
  if (!S || !S.raid) return;
  const seen = rbSeen();
  if (seen[beat]) return;
  seen[beat] = 1; coachKey = ''; rbLate = rbLate && rbLate.beat === beat ? null : rbLate;
  try { SNST.design('coach:raid:' + beat); } catch (_) {}
  if (SNS.checkChapters) SNS.checkChapters(S);
  window.__rbLog = window.__rbLog || []; window.__rbLog.push({ beat, t: S.raid.t });
}
function worldRect(x, y, z, w, h) {
  const g = window.World && World.projectGround ? World.projectGround(x, z, y) : null;
  if (!g || !g.front || !(g.x > 4 && g.x < innerWidth - 4 && g.y > 4 && g.y < innerHeight - 4)) return null;
  return { el: null, r: { left: g.x - w / 2, top: g.y - h / 2, right: g.x + w / 2, bottom: g.y + h / 2, width: w, height: h } };
}
function sqFrac(q) { let hp = 0, mx = 0; for (const m of q.members || []) { hp += Math.max(0, m.hp); mx += m.maxHp; } return mx > 0 ? hp / mx : 0; }
const sqInCover = q => !!(q.retreating && q.movePos && Math.hypot(q.movePos.x - q.x, q.movePos.y - q.y) < 1.8);
function raidBeatCur() {
  const GT = window.SNS_GUIDE_TEXT, R = S && S.raid;
  if (!GT || !GT.raidBeat || !R || R.status !== 'active' || R.test || R.reclaimId || $('modal').innerHTML.trim()) { rbLate = null; return null; }
  const B = GT.raidBeat, T = raidUsesTouch ? 'touch' : 'mouse', seen = rbSeen(), first = !!R.firstRaid;
  const live = R.squads.filter(q => q.state === 'deployed' && (q.members || []).some(m => m.hp > 0));
  const turret = () => R.buildings.find(b => b.dmg > 0 && !b.isCore && !b.destroyed && !b.converted) || R.buildings.find(b => b.isCore && !b.destroyed);
  const mk = (beat, n, sels, point, more) => ({ beat, n, g: Object.assign({ kind: 'rb', beat, line: B[beat][T], bold: B[beat].bold, tip: raidUsesTouch ? '' : (B[beat].key || ''), sels, point }, more || {}) });
  const orders = ordersOn();
  // ruling 316: after a Retreat, one fading cue says how to send the squad back in (also while the clock runs)
  if (rbBack && rbBack.raid === R && !seen.auto) {
    if (performance.now() - rbBack.at < 6000 && live.some(q => q.retreating)) return mk('auto', 0, ['[data-act="raid_order"][data-o="auto"]'], null, { late: true, line: B.autoBack[T], bold: B.autoBack.bold, tip: '' });
    seen.auto = 1; rbBack = null;
  }
  // ruling 316: the Retreat tip needs a second squad to carry the fight. It never rings Retreat while that would pull a
  // healthy squad, and it fades after 8 s whether or not it was used
  if (orders && !seen.retreat) {
    const hurt = live.filter(q => !q.retreating && sqFrac(q) < 0.5);
    if (rbRet && rbRet.raid === R && performance.now() - rbRet.at >= 8000) { seen.retreat = 1; rbRet = null; }
    else if (live.length >= 2 && hurt.length && live.some(q => sqFrac(q) >= 0.55)) {
      if (!rbRet || rbRet.raid !== R) rbRet = { raid: R, at: performance.now() };
      const only = !R.selAll && hurt.find(q => q.id === R.selectedSquadId);
      return only ? mk('retreat', 0, ['[data-act="raid_order"][data-o="retreat"]'], null, { late: true })
        : mk('retreat', 0, [`.sqcard[data-act="raid_squad"][data-id="${hurt[0].id}"] .sqh`, `.sqcard[data-act="raid_squad"][data-id="${hurt[0].id}"]`], null, { late: true, pick: true, line: B.retreatPick[T], bold: B.retreatPick.bold, tip: '' });
    }
  }
  if (first) {
    if (!R.squads.some(q => q.state !== 'orbit')) return mk('launch', 0, ['[data-act="raid_launch"]'], null);
    if (!live.length) return null;
    const q = live[0], t = turret(), nDone = ['select', 'move', 'attack', 'all'].filter(k => seen[k]).length;
    if (!seen.select) return mk('select', nDone + 1, ['.sqcard[data-act="raid_squad"] .sqh', '.sqcard[data-act="raid_squad"]'], null);   // the name row: the card's middle is the Breach Charge button
    // a spot the camera is not showing: bring it into view (once a second and a half), then ring it
    const spotRect = (x, y, h, sz) => { const r = worldRect(x, h, y, sz, sz); if (!r && window.World && World.focusPoint && performance.now() - rbFocusAt > 1500) { rbFocusAt = performance.now(); World.focusPoint(x, y, 34); } return r; };
    if (!seen.move) return mk('move', nDone + 1, [], () => t ? spotRect(q.x + (t.x - q.x) * 0.42, q.y + (t.y - q.y) * 0.42, 0, 74) : null);
    if (!seen.attack) return mk('attack', nDone + 1, [], () => t ? spotRect(t.x, t.y, 1.3, 82) : null);
    if (!seen.all) return mk('all', nDone + 1, ['[data-act="raid_all"]'], null);
    return null;
  }
  // hold and auto: one line each, the first time they matter, never in the first raid; each fades after a few seconds.
  // 22 Dec 2026 (FC visual QA, Ruling 254): not while the clock runs. These are tips, and a tip card over a live fight is prose on the arena.
  if (R.clockOn) { rbLate = null; return null; }
  const now = performance.now();
  if (orders && !seen.hold && live.length >= 2 && (S.stats.raidsWon || 0) >= 1 && R.t > 6 && !(rbLate && rbLate.beat !== 'hold')) { if (!rbLate) rbLate = { beat: 'hold', at: now }; }
  else if (orders && !seen.auto && live.some(q => q.targetId || q.movePos) && (S.stats.raidsWon || 0) >= 1 && !(rbLate && rbLate.beat !== 'auto')) { if (!rbLate) rbLate = { beat: 'auto', at: now }; }
  if (rbLate && now - rbLate.at > 9000) { seen[rbLate.beat] = 1; rbLate = null; }
  return rbLate ? mk(rbLate.beat, 0, [`[data-act="raid_order"][data-o="${rbLate.beat}"]`], null, { late: true }) : null;
}
// Item 18: the first raiders' warning, with the Turret pointed at
function scoutCard() {
  const GT = window.SNS_GUIDE_TEXT, f = SNS.firstScoutInfo(S);
  if (!GT || !GT.scout || !f || f.state !== 'warn' || (S.firstScout && S.firstScout.hide) || S.raid || screen !== 'base' || SNS.activeOutpost(S)) return null;
  const ents = SNS.turretEntries(S), built = ents.some(t => t.status === 'built'), have = ents.length > 0;
  const line = (built ? GT.scout.ready : have ? GT.scout.built : GT.scout.warn).replace('{t}', Math.max(0, Math.ceil(f.left)));
  const cmdTab = '[data-act="focus_base"][data-id="hq"]';
  const sels = have ? [] : ['[data-act="build_start"][data-id="turret"]'];
  if (!have && selBase !== 'hq' && !coachFind(sels) && coachFind([cmdTab])) return { g: { kind: 'scout', line: GT.state.cmdTab, sels: [cmdTab], bold: '', tip: '' } };
  return { g: { kind: 'scout', line, sels, bold: GT.scout.bold, tip: '', wait: have ? 1 : 0 } };
}

let coachEl = null, coachAt = 0, coachKey = '';
let coachMovedAt = -1e9, coachBx = -1e4, coachBy = -1e4;   // when the guide card last jumped, and where it stands (coachFollow)
// The control must be on screen: not scrolled out of its panel, not under a card or the placing bar (beta.19 fix, D2).
function coachVisible(el) {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none') return null;
  // a scrolling or clipping parent: ring a control only while at least half of it shows
  let l = Math.max(0, r.left), t = Math.max(0, r.top), rt = Math.min(innerWidth, r.right), b = Math.min(innerHeight, r.bottom);
  let cl = 0, ct = 0, cr = innerWidth, cb = innerHeight;   // the box its parents let through
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const ps = getComputedStyle(p);
    if (ps.overflowX === 'visible' && ps.overflowY === 'visible') continue;
    const pr = p.getBoundingClientRect();
    l = Math.max(l, pr.left); t = Math.max(t, pr.top); rt = Math.min(rt, pr.right); b = Math.min(b, pr.bottom);
    cl = Math.max(cl, pr.left); ct = Math.max(ct, pr.top); cr = Math.min(cr, pr.right); cb = Math.min(cb, pr.bottom);
  }
  if (rt <= l || b <= t) return null;
  // 20 Dec 2026: a control taller than the box it scrolls in can never show half of itself (the World Map's base list on
  // a sideways phone: 771 px of list in a 304 px panel, so the first beat of the map's coach had no ring). It also
  // counts when it fills at least half of that box and a finger-sized part of it shows.
  const seen = (rt - l) * (b - t);
  if (seen < 0.5 * r.width * r.height && !(seen >= 0.5 * Math.max(0, cr - cl) * Math.max(0, cb - ct) && rt - l >= 44 && b - t >= 44)) return null;
  // something else on top of its centre (a card, the placing bar, a modal): no ring in the wrong place
  const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, (l + rt) / 2)), Math.min(innerHeight - 1, Math.max(0, (t + b) / 2)));
  if (top && !el.contains(top) && !top.contains(el) && !top.closest('#coach')) return null;   // the card moves off its own ring, so it never counts as cover
  // 20 Dec 2026: a control that runs on past the part of it that shows (the World Map's base list, which scrolls inside
  // its panel) is ringed round the part on screen. Before, its ring ran down through the panel's edge and the dock.
  return rt - l < r.width - 1 || b - t < r.height - 1 ? { left: l, top: t, right: rt, bottom: b, width: rt - l, height: b - t } : r;
}
function coachFind(sels) {
  if (typeof sels === 'function') sels = sels();
  for (const q of sels || []) for (const el of document.querySelectorAll(q)) { if (el.closest('#coach')) continue; const r = coachVisible(el); if (r) return { el, r }; }
  return null;
}
// a menu coach target that is only below the fold: bring it into view once (beta.20 item 7); the next tick aims at it
function coachScrollTo(sels) {
  if (!sels || !sels.length || coachFind(sels)) return;
  for (const q of sels) { const el = document.querySelector(q); if (el && !el.closest('#coach') && el.getBoundingClientRect().width > 3 && el.offsetParent) { try { el.scrollIntoView({ block: 'nearest' }); } catch (_) {} break; } }
}
// Seconds until the training queue is empty: each troop's work left, the slower rate of a replacement, the foundry's speed.
function guideTrainSecs() {
  const c = SNS.ctx(S), LT = SNS.LOSS_TUNE || { time: 1 }, rate = Math.max(0.01, c.P('build') * Math.max(1, Math.round(c.A('lines'))) * SNS.guideTrainBoost(S));
  return Math.ceil((S.queue || []).reduce((a, j) => a + Math.max(0, +j.left || 0) * (j.rep ? LT.time : 1), 0) / rate);
}
// What the card says and rings now, from the save and the screen, never from the last tap (beta.19 fix, D3, D4, D5):
// { line, sels (the controls to ring, first one on screen wins), bold (the button named), tip (a second line), wait }.
function guideState(id) {
  const GT = window.SNS_GUIDE_TEXT, G = GT.state, H = (GT.hint || {})[id] || '', st = SNS.STAGES[id];
  const T = (s, secs, n) => s.replace('{t}', secs == null ? '' : fmtSecs(secs)).replace('{n}', n == null ? '' : n);
  const left = k => { const e = SNS.homeBuildingEntry(S, k); return e && e.status === 'building' ? SNS.buildSecsLeft(e) : -1; };
  const tile = k => `.build-card.building[data-id="${k}"]`, buy = k => `[data-act="build_start"][data-id="${k}"]`;
  const berylB = k => { const q = SNS.finishNowQuote && SNS.finishNowQuote(S, k); return q && q.ok ? T(G.berylBuild, null, q.price) : ''; };
  const cmdTab = '[data-act="focus_base"][data-id="hq"]', onBase = screen === 'base' && (S.activeBase || 'hq') === 'hq';
  const act = (line, sels, bold, tip) => ({ line, sels, bold, tip: tip || '' });
  // R221 F6: while the tip offers Beryl, the ring goes to the "Finish ... Beryl" button that works, not the inert building tile
  const wait = (k, extra) => ({ line: T(G.build[k], left(k)), sels: [`[data-act="finish_now"][data-id="${k}"]:not([disabled])`, tile(k)], tip: extra || berylB(k), wait: 1 });
  const tipFor = () => (SNS.revealOn(S) && (id === 0 || id === 1)) ? '' : id === 4 ? GT.lantern.tip : (GT.tips && GT.tips[raidUsesTouch && COACH_TIP[id] === 'build' ? 'buildTouch' : COACH_TIP[id]]) || '';
  // a control that lives on the Command tab: when another tab hides it, the card points at the tab
  const viaCmd = (line, sels, bold, tip) => {
    if (onBase && selBase !== 'hq' && !coachFind(sels) && coachFind([cmdTab])) return act(GT.state.cmdTab, [cmdTab], null, '');
    return act(line, sels, bold, tip);
  };
  if (id === 0) {
    if (left('refinery') >= 0) return wait('refinery');
    return viaCmd(H || st.hint, [buy('refinery')], GT.do[0], tipFor());
  }
  if (id === 1) return viaCmd(H || st.hint, COACH_SEL[1], GT.do[1], tipFor());
  if (id === 2) {
    if (left('hangar') >= 0) return wait('hangar');
    if (left('barracks') >= 0) return wait('barracks', G.barracksNext);
    if (SNS.isHomeBuilt(S, 'barracks')) return viaCmd(G.hangar, [buy('hangar')], 'Dropships');
    return viaCmd(H || st.hint, [buy('barracks')], GT.do[2], tipFor());
  }
  // Fill, and the Map step after a raid that left no ship ready: the same squad wait
  if (id === 3 || (id === 4 && !S.dropships.some(d => d.status === 'ready'))) {
    const dk = id === 3 ? GT.do[3] : 'Fill all ships';
    if (S.queue.length) return { line: T(G.fillWait, guideTrainSecs()), sels: ['[data-guide="train"]'], tip: (q => q && q.ok ? T(G.beryl, null, q.price) : '')(SNS.troopFinishQuote(S)), wait: 1 };
    if (onBase && selBase === 'barracks') {
      const btn = document.querySelector('[data-act="refit_fleet"]');
      if (btn && btn.disabled) return act(G.fillShort, [], null, '');
      return act(G.fillGo, ['[data-act="refit_fleet"]:not([disabled])'], dk, id === 3 ? tipFor() : '');
    }
    return act(G.fillTab, ['[data-act="focus_base"][data-id="barracks"]'], 'Barracks', '');
  }
  if (id === 4) {
    if (screen === 'world') {
      if (document.querySelector('[data-act="raid_start"]')) return act(G.mapPlan, ['[data-act="raid_start"]'], 'Raid', '');
      return act(G.mapPick, ['[data-world-pin="rustwall_w1"]', '[data-act="pick_world"][data-id="rustwall_w1"]'], 'Rustwall Outpost', '');
    }
    return act(H || st.hint, ['[data-act="jump_unlock"][data-s="world"]', '[data-act="screen"][data-s="world"]', '[data-act="group"][data-g="raid"]'], GT.do[4], tipFor());
  }
  // step 6: the Spire, then one upgrade
  if (!SNS.isHomeBuilt(S, 'lab')) {
    if (left('lab') >= 0) return wait('lab');
    return viaCmd(H || st.hint, [buy('lab')], GT.do[5], '');
  }
  if ((S.lab || []).length) return { line: T(G.decrypting, Math.ceil(S.lab[0].left)), sels: [], tip: '', wait: 1 };
  if (screen === 'research') return act(GT.research[0], ['[data-act="research"]:not([disabled])', '[data-act="res_info"]'], null, '');
  if (onBase && selBase === 'lab') return act(G.spireUpgrade, ['[data-act="research"]:not([disabled])'], null, '');
  return act(G.spireBuilt, ['.ctx-tab[data-bt="lab"]'], 'Research', '');   // beta.20: the Spire tab is a link to Grow > Research
}
let coachCur = null, coachLine = '', coachTipTxt = null, coachAimKey = '', coachRaf = 0;
// Android timer notifications (ruling 318, notify.js). The settings rows and the one-time card exist only in the app.
function notifyRowsHtml() {
  const N = window.SNS_NOTIFY; if (!N || !N.available()) return '';
  const p = N.prefs(), on = p.on && N.granted();
  const row = (k, label, v, tip) => `<div class="row sp" style="margin:${k === 'on' ? 12 : 6}px 0;${k === 'on' ? '' : 'padding-left:14px;'}" title="${tip}"><span>${label}</span><button class="btn" data-act="notify" data-v="${k}" aria-pressed="${v}">${v ? 'On' : 'Off'}</button></div>`;
  return row('on', 'Notifications', on, 'A reminder when your timers finish while the game is closed. At most 3 a day.')
    + (on ? row('build', 'Research and builds', p.build, 'Research, buildings, dropship builds and refits of 5 minutes or more.')
      + row('squad', 'Expeditions and squads', p.squad, 'Expedition returns and squad training of 5 minutes or more.')
      + row('storage', 'Offline storage full', p.storage, 'When time away stops adding to your stores.')
      : p.on ? '<div class="small mute" style="margin:-6px 0 8px">Blocked by Android. Allow notifications for Signal and Static in your phone settings.</div>' : '');
}
async function notifySet(k) {
  const N = window.SNS_NOTIFY, p = N.prefs();
  if (k !== 'on') N.set(k, !p[k]);
  else if (p.on && N.granted()) N.set('on', false);
  else if (!await N.enable()) toast('Notifications are blocked. Allow them for Signal and Static in your phone settings.');
  if ($('modal').querySelector('#settings-title')) { showSettingsMenu(); $('modal').querySelector(`[data-act="notify"][data-v="${k}"]`)?.focus(); }
}
let notifyAt = 0;
function notifyTick(now) {
  if (now - notifyAt < 2000) return;
  notifyAt = now;
  const N = window.SNS_NOTIFY; if (!N || !N.available() || !S) return;
  const inRaid = !!S.raid, modalUp = !!$('modal').innerHTML.trim(), coachUp = !!((coachEl && !coachEl.hidden) || ($('meet') && !$('meet').hidden));
  let el = $('notify-offer');
  if (el && (inRaid || modalUp || coachUp || N.prefs().asked)) { el.remove(); return; }
  if (el || inRaid || modalUp || coachUp) return;
  const p = N.prefs();
  if (p.asked || p.on) return;
  const longJob = N.gather(S, SNS, guideTrainSecs()).some(i => i.left >= N.MIN_SECS && i.name !== 'Construction');
  if (!N.shouldOffer({ native: true, asked: p.asked, on: p.on, stage: S.stage || 0, raidsWon: S.stats?.raidsWon || 0, longJob, inRaid, modal: modalUp, coach: coachUp, sessionSecs: N.sessionSecs() })) return;
  el = document.createElement('div');
  el.id = 'notify-offer';
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Notifications');
  el.innerHTML = '<span>Want a ping when Research or Dropships finish?</span><button type="button" class="btn primary" data-act="notify_yes">Enable</button><button type="button" class="btn" data-act="notify_no">Not now</button>';
  document.body.appendChild(el);
}
// the card sits outside the game's own roots, so it listens for itself
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#notify-offer [data-act]'); if (!b) return;
  e.stopPropagation();
  $('notify-offer').remove();
  if (b.dataset.act === 'notify_no') window.SNS_NOTIFY.set('asked', true);
  else window.SNS_NOTIFY.enable().then(ok => toast(ok ? 'Notifications on. You can change them in Settings.' : 'Notifications stay off. You can turn them on in Settings.'));
}, true);
function coachTick(now) {
  notifyTick(now);
  if (S && S.raid && S.raid.beatHold) { const bh = S.raid.beatHold, bq = S.raid.squads.find(x => x.id === bh.sq); if (!bq || bq.moveMode !== 'hold' || (S.raid.t || 0) - bh.t0 > SNS.GUIDE_TUNE.holdSecs) { if (bq && bq.moveMode === 'hold') SNS.orderSquadAuto(S, bq.id); S.raid.beatHold = null; } }
  if (now - coachAt < 130) return;
  coachAt = now;
  nextLineTick();
  meetTick();
  fitToasts();
  jobTick();
  revealTick(now);
  const GT = window.SNS_GUIDE_TEXT, st0 = S && SNS.STAGES[S.stage];
  window.__lanternTag = S && S.raid && GT && GT.lantern && ((S.life && S.life.bcast) || 0) < 3 ? GT.lantern.tag : '';   // item 13: the Lantern's model tag, until three broadcasts
  // beta.23 item 19: one card at a time. The raid beats and the raiders' warning come ahead of the guide card; a first-meeting panel that is up holds the guide back.
  const rb = GT && S ? raidBeatCur() : null, sc = !rb && GT && S ? scoutCard() : null;
  if (rb && (caretDock.cur || (caretDock.el && !caretDock.el.hidden))) caretDockHide(true);   // item 19: one card at a time: Caret's corner line steps aside the frame a beat card appears
  const dk = GT && !rb && !sc ? coachDueKey() : '', pc = !!dk && !$('modal').innerHTML.trim();
  // one coach per menu: the Pipeline and Research coaches of beta.19 (shared S.coachSeen keys) come first; a menu coach (beta.20) never doubles them
  const mc = !pc && !rb && !sc && GT ? menuCoachCur() : null;
  const st = rb ? { id: 'rb_' + rb.beat } : sc ? { id: 'sc' } : pc ? { id: dk[0] + pipeBeat, hint: coachLines(dk)[pipeBeat] } : mc ? { id: 'm_' + mc.id + mc.beat, hint: GT.coach[mc.id][mc.beat] } : st0;
  const splashUp = !!($('splash') && !$('splash').hidden);
  const off = !st || !GT || !caretOn() || splashUp || (S.raid && !rb) || ($('modal').innerHTML.trim() && !(mc && mc.id === 'settings')) || buildMode || moveMode || screen === 'help' || (meetEl && !meetEl.hidden && !sc);
  if (off) { if (coachEl) coachEl.hidden = true; coachCur = null; document.body.classList.remove('coach-raid'); if (rvNote && !rvNote.shown && now > rvNote.toastAt && rvNote.text && !S.raid && !$('modal').innerHTML.trim()) { rvNote.shown = true; toast(rvNote.text); } return; }
  if (!coachEl) {
    coachEl = document.createElement('div');
    coachEl.id = 'coach';
    document.body.appendChild(coachEl);
    coachEl.addEventListener('click', e => {
      // 20 Dec 2026 (playtest): Skip guide is one tap with no way back, and this card follows its ring, so it can jump
      // under a finger that is tapping a build card: a sideways-phone run lost the whole guide to one stray tap at step
      // 3. A tap that lands on Skip within 0.9 s of such a jump was not meant for it. Real taps only: a scripted click
      // still skips at once, and a card that has only just appeared (no jump) takes the tap as before.
      if (e.isTrusted && e.target.closest('.co-skip[data-act="skip_tut"]') && performance.now() - coachMovedAt < 900) { e.stopPropagation(); e.preventDefault(); return; }
      const b = e.target.closest('[data-coach]'); if (!b) return;
      const cc = coachCur;
      if (cc && cc.kind === 'rb') { if (b.dataset.coach === 'skip') { const sn = rbSeen(); if (cc.late) { sn[cc.beat] = 1; rbRet = rbBack = null; } else for (const k of ['launch', 'select', 'move', 'attack', 'all']) sn[k] = sn[k] || 1; if (rbLate) { sn[rbLate.beat] = 1; rbLate = null; } coachKey = ''; } return; }
      if (cc && cc.kind === 'scout') { if (b.dataset.coach === 'skip' && S.firstScout) { S.firstScout.hide = 1; coachKey = ''; } return; }
      if (cc && cc.kind === 'menu') { if (b.dataset.coach === 'skip' || cc.beat >= cc.total - 1) menuCoachDone(cc.id); else { menuBeat++; coachKey = ''; } return; }
      if (b.dataset.coach === 'skip' || pipeBeat >= coachLines(coachDueKey() || 'pipeline').length - 1) pipeCoachDone(); else { pipeBeat++; coachKey = ''; }
    });
  }
  const co = pc || !!mc || !!rb || !!sc;   // a coach (Pipeline, Research, a menu, the raid beats, the raiders' warning), not a guide step
  const total = pc ? coachLines(dk).length : mc ? mc.total : SNS.STAGES.length, id = st.id;
  let g = rb ? rb.g : sc ? sc.g : pc ? { line: st.hint, sels: COACH_SEL[id], bold: '', tip: '' } : mc ? { line: st.hint, sels: MENU_COACH[mc.id].sel[mc.beat] || [], bold: '', tip: '', kind: 'menu', id: mc.id, beat: mc.beat, total: mc.total } : guideState(id);
  // item 16: the "New: ..." line of a reveal rides in the card's second line (a reveal is never a second card)
  if (rvNote && rvNote.text && !g.wait && !rb && !sc && !pc && !mc && !g.tip) { g = Object.assign({}, g, { tip: rvNote.text }); rvNote.shown = true; }
  // a hidden console takes the controls with it: the card points at its Show Console button first
  if (!co && !g.wait && screen === 'base' && $('console').classList.contains('drawer-collapsed') && !coachFind(g.sels) && coachFind(['#drawertoggle'])) g = { line: GT.state.showConsole, sels: ['#drawertoggle'], bold: 'Show Console', tip: '' };
  coachCur = g;
  if (mc) coachScrollTo(g.sels);   // a menu coach target below the fold is brought into view once per tick
  const key = id + '|' + ts_() + '|' + (pc ? pipeBeat : '') + (g.pick ? '|pick' : '');
  if (key !== coachKey) {
    coachKey = key; coachLine = ''; coachTipTxt = null;
    coachEl.innerHTML = `<div class="co-ring"></div><div class="co-bubble" role="status"><div class="co-top"><span class="co-n">${mc ? esc((GT.coachName || {})[mc.id] || '') + ' · ' : ''}${rb ? esc(rb.n ? GT.raidBeat.n.replace('{n}', rb.n) : (GT.raidBeat[rb.beat] && rb.g.late ? 'Tip' : 'Launch')) : sc ? esc(GT.scout.tag || 'Raiders') : esc(GT.step.replace('{n}', (pc ? pipeBeat + 1 : mc ? mc.beat + 1 : id + 1)).replace('{total}', total))}</span>${co ? `<button type="button" class="co-skip" data-coach="skip">${esc(GT.pipeSkip)}</button>` : `<button type="button" class="co-skip" data-act="skip_tut">${esc(GT.skip)}</button>`}</div><div class="co-line"></div><div class="co-tip" hidden></div>${co && !rb && !sc ? `<button type="button" class="btn primary co-next" data-coach="next">${esc(pc || (mc && mc.beat >= mc.total - 1) ? GT.pipeNext : GT.coachNext)}</button>` : ''}</div>`;
  }
  // the words change in place (a countdown ticks every second), so the ring does not restart its pulse
  const lineKey = g.line + '|' + (g.bold || '');
  if (lineKey !== coachLine) {
    coachLine = lineKey;
    let html = esc(g.line);
    if (g.bold) html = html.replace(esc(g.bold), m => '<b>' + m + '</b>');
    coachEl.querySelector('.co-line').innerHTML = html;
  }
  if (g.tip !== coachTipTxt) {
    coachTipTxt = g.tip;
    const te = coachEl.querySelector('.co-tip'); te.textContent = g.tip || ''; te.hidden = !g.tip;
  }
  coachEl.classList.toggle('co-wait', !!g.wait);
  if (coachEl.hidden) coachBx = -1e4;   // shown again: where it lands is not a jump
  coachEl.hidden = false;
  { const oc = $('offercard'); if (oc) oc.hidden = true; }   // R268 follow-up: the optional offer yields to any coach card that opens after it, and comes back (still due) once the card is gone
  if (rvNote && !rvNote.shown && now > rvNote.toastAt && rvNote.text) { rvNote.shown = true; toast(rvNote.text); }
  coachFollow();
  if (!coachRaf) coachRaf = requestAnimationFrame(coachLoop);
}
// the ring and the card follow the real control every frame, so a reflow, a scroll or a slide never leaves them behind
function coachLoop() {
  coachRaf = 0;
  if (!coachEl || coachEl.hidden || !coachCur) return;
  coachFollow();
  coachRaf = requestAnimationFrame(coachLoop);
}
function coachFollow() {
  if (!coachEl || coachEl.hidden || !coachCur) return;
  const ring = coachEl.querySelector('.co-ring'), bub = coachEl.querySelector('.co-bubble');
  if (!ring || !bub) return;
  const W = innerWidth, H = innerHeight, pad = 6;
  const tgt = coachFind(coachCur.sels) || (coachCur.point ? coachCur.point() : null);
  coachEl.classList.toggle('co-aim', !!tgt);
  const ctl = tgt ? (tgt.el ? (tgt.el.dataset.act || tgt.el.className || tgt.el.tagName) + (tgt.el.dataset.id ? ':' + tgt.el.dataset.id : '') : 'point:' + coachCur.beat) : '';
  if (coachEl.dataset.ctl !== ctl) coachEl.dataset.ctl = ctl;
  let rr = null;
  if (tgt) {
    const r = tgt.r;
    rr = { l: r.left - pad, t: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    const css = `left:${rr.l}px;top:${rr.t}px;width:${rr.w}px;height:${rr.h}px`;
    if (ring.style.cssText !== css) ring.style.cssText = css;
  }
  // R221 F8: on a short landscape screen a raid card narrows to 40% of the width and sits top right, and the goal line steps
  // aside (body.coach-raid), so a card never takes the middle of the arena
  const rbShort = H < 440 && W > H && !!S.raid && coachCur.kind === 'rb';
  document.body.classList.toggle('coach-raid', !!S.raid && coachCur.kind === 'rb');
  const bw = rbShort ? Math.min(W - 16, 380, Math.max(250, Math.round(W * 0.4))) : Math.min(W - 16, 380);
  if (bub.style.width !== bw + 'px') bub.style.width = bw + 'px';
  const bh = bub.offsetHeight;
  // keep clear of the goal line, the placing bar, the World Map's bar and the top rail, and never sit on the ring
  const avoid = [];
  let topY = 8;
  for (const q of ['#nextline', '#buildbanner', '.world-bar', '.world-panel', '.top-rail', '#raidhud', '#raidtip', '#console.in-raid']) { const e = document.querySelector(q); if (e && !e.hidden) { const r = e.getBoundingClientRect(); if (r.width && r.height) { avoid.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: q === '#nextline' ? 40 : 1 }); if (r.bottom + 8 < H * 0.45) topY = Math.max(topY, r.bottom + 8); } } }
  if (rr) avoid.push({ left: rr.l, top: rr.t, right: rr.l + rr.w, bottom: rr.t + rr.h });
  // the Beryl buttons a waiting card talks about stay visible, too
  for (const e of document.querySelectorAll('[data-act="finish_now"],[data-act="finish_training"]')) { if (e.closest('#coach')) continue; const r = e.getBoundingClientRect(); if (r.width && r.height && r.bottom > 0 && r.top < H) avoid.push(r); }
  // the Build button the card talks about stays visible and tappable (beta.19 polish 2, D6)
  { const bs = typeof coachCur.sels === 'function' ? coachCur.sels() : coachCur.sels; for (const q of bs || []) { if (q.indexOf('build_start') < 0) continue; for (const e of document.querySelectorAll(q)) { if (e.closest('#coach')) continue; const r = coachVisible(e); if (r) avoid.push(r); } } }
  // the base tabs (Command, Barracks, ...) stay tappable under a card that waits
  { let l = 1e9, tp = 1e9, rt = -1, bt = -1; for (const e of document.querySelectorAll('[data-act="focus_base"], .ctx-tab')) { if (e.closest('#coach')) continue; const r = e.getBoundingClientRect(); if (r.width && r.height && r.bottom > 0 && r.top < H) { l = Math.min(l, r.left); tp = Math.min(tp, r.top); rt = Math.max(rt, r.right); bt = Math.max(bt, r.bottom); } } if (rt > 0) avoid.push({ left: l, top: tp - 2, right: rt, bottom: bt + 2 }); }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const cands = [];
  if (rr && !coachCur.wait) {
    const cx = clamp(rr.l + rr.w / 2 - bw / 2, 8, W - bw - 8), cy = clamp(rr.t + rr.h / 2 - bh / 2, 8, H - bh - 8);
    cands.push([cx, rr.t - bh - 8], [cx, rr.t + rr.h + 8], [rr.l - bw - 8, cy], [rr.l + rr.w + 8, cy]);
  }
  if (rbShort) cands.unshift([W - bw - 8, topY]);
  cands.push([(W - bw) / 2, topY]);
  for (let y = topY + 36; y < H - bh; y += 36) cands.push([(W - bw) / 2, y]);
  if (rr) { const cx = clamp(rr.l + rr.w / 2 - bw / 2, 8, W - bw - 8); cands.push([cx, rr.t - bh - 8], [cx, rr.t + rr.h + 8]); }
  let best = null, bestScore = 1e12;
  for (const [x, y] of cands) {
    const box = { left: x, top: y, right: x + bw, bottom: y + bh };
    let score = 0;
    if (box.left < 7 || box.top < 7 || box.right > W - 7 || box.bottom > H - 7) score += 1e8;
    for (const a of avoid) { const ox = Math.min(box.right, a.right) - Math.max(box.left, a.left), oy = Math.min(box.bottom, a.bottom) - Math.max(box.top, a.top); if (ox > 0 && oy > 0) score += ox * oy * (a.w || 1); }
    if (score < bestScore) { bestScore = score; best = [x, y]; }
    if (score === 0) break;
  }
  const lx = Math.round(clamp(best[0], 8, Math.max(8, W - bw - 8))) + 'px', ly = Math.round(clamp(best[1], 8, Math.max(8, H - bh - 8))) + 'px';
  if (bub.style.left !== lx) bub.style.left = lx;
  if (bub.style.top !== ly) bub.style.top = ly;
  // a jump of the card while it shows (not its first appearance) holds its Skip guide link for a moment: see the click handler
  const nx = parseInt(lx, 10), ny = parseInt(ly, 10);
  if (coachBx > -1e3 && Math.abs(nx - coachBx) + Math.abs(ny - coachBy) >= 24) coachMovedAt = performance.now();
  coachBx = nx; coachBy = ny;
}

// ONE GOAL ALWAYS ON SCREEN (item 23): a single "Next:" line, fixed under the top rail, on the base, World Map and raid
// screens. At most 8 words. While the guide runs it follows the guide; after it, the open goal (nextGoal's label). A tap
// takes the player to the control, like the goal bar's Go button. It is the goal line, never a second card.
let nextEl = null, nextKey = '';
const words8 = t => String(t || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 8).join(' ');
function nextLineTick() {
  const GT = window.SNS_GUIDE_TEXT;
  if (!S || !GT) return;
  let txt = '';
  const st = SNS.STAGES[S.stage];
  try {
    if (S.raid) txt = S.raid.status === 'active' ? GT.nextRaid : '';
    else if (S.stripNote && S.t - S.stripNote.t < 90 && S.t >= S.stripNote.t) txt = S.stripNote.text;   // Dropship ready / Refit done (beta.20 items 15, 16)
    else if (st) txt = (GT.next || {})[st.id] || '';
    else { const g = nextGoal(); txt = g ? words8(g.label) : ''; }
  } catch (_) { txt = ''; }
  // the placing bar says what to do while a building is being placed, so the goal line steps aside (beta.19 fix, D1)
  // An assault warning or a live assault owns the strip under the rail too: the goal line sat on the banner's first
  // line there, so it waits until the fight is settled (20 Dec 2026). One thing at a time.
  // #780/#785/#802: hide redundant #nextline during active raids and whenever the top bar (#missionpill) already displays the same goal.
  const sb = $('sweepbanner'), sk = S.skirmish, fight = !!(sb && !sb.hidden && sk && (sk.sweepActive || sk.warnT > 0));
  const mp = $('missionpill'), hasStripNote = !!(S.stripNote && S.t - S.stripNote.t < 90 && S.t >= S.stripNote.t);
  const topShowsGoal = !!(mp && !mp.hidden && !hasStripNote);
  const hide = !txt || !!S.raid || topShowsGoal || !!$('modal').innerHTML.trim() || !['base', 'world'].includes(screen) || buildMode || moveMode || fight;
  if (!nextEl) {
    nextEl = document.createElement('button');
    nextEl.id = 'nextline'; nextEl.type = 'button';
    nextEl.addEventListener('click', () => { const b = $('missionpill') && $('missionpill').querySelector('.btn.primary, .btn'); if (b && !b.disabled) b.click(); });
    document.body.appendChild(nextEl);
  }
  nextEl.hidden = !!hide;
  // just under whatever sits at the top: the rail (it wraps on a phone), and the World Map's own bar
  const rail = document.querySelector('.top-rail'), rrect = rail && rail.getBoundingClientRect();
  const wb = screen === 'world' && !S.raid ? document.querySelector('.world-bar') : null, wr = wb && wb.getBoundingClientRect();
  // in a raid the top rail is hidden and the raid HUD (title, clock, Pull Out) holds the top: the line sits under it (beta.19 polish 2, D2)
  const rh = S.raid ? $('raidhud') : null, hr = rh && !rh.hidden ? rh.getBoundingClientRect() : null;
  const topPx = Math.round(Math.max(rrect && rrect.height ? rrect.bottom : 0, wr && wr.height ? wr.bottom : 0, hr && hr.height ? hr.bottom : 0) + 4) + 'px';
  if (nextEl.style.top !== topPx) nextEl.style.top = topPx;
  const key = hide ? '' : GT.nextLabel + ' ' + words8(txt);
  if (key !== nextKey) { nextKey = key; nextEl.innerHTML = key ? `<span>${esc(GT.nextLabel)}</span> ${esc(words8(txt))}` : ''; }
  // the quieter notes that share the strip (scouts at the fence, how the last assault ended) sit just under the goal
  // line, and on the World Map the banner sits under the map's own bar, which is two rows tall on an upright phone
  if (sb) {
    let bt = '';
    if (!sb.hidden) {
      const under = Math.max(hide ? 0 : nextEl.getBoundingClientRect().bottom, wr && wr.height ? wr.bottom : 0);
      if (under) { const par = sb.offsetParent, pt = par ? par.getBoundingClientRect().top : 0; bt = Math.round(under - pt + 6) + 'px'; }
    }
    if (sb.style.top !== bt) sb.style.top = bt;
  }
}

// FIRST-MEETING PANEL (item 4, beta.19): the first time a player selects a building or an engine, a small panel anchored
// to its tile says what it does, what it costs and what it gives, in three short lines at 16 px+. After that the hover
// tip stays as it was. A "?" opens the same card again. Seen marks: S.coachSeen.meet[<kind>:<id>] (additive save field).
// It waits for the guide pointer and for any modal or fight (item 19: one thing at a time).
let meetEl = null, meetQEl = null, meetOpen = '', meetKey = '', ventMeet = false;   // ventMeet: the Power Vent's tag was tapped (beta.22)
const firstSentence = t => { const m = String(t || '').match(/^.*?[.!?](\s|$)/); return (m ? m[0] : String(t || '')).trim(); };
function meetCard(kind, id) {
  const GT = window.SNS_GUIDE_TEXT.meet, fmtCost = c => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => fmt(v) + ' ' + k).join(', ') || GT.free;
  if (kind === 'v') {
    const V = window.SNS_GUIDE_TEXT.vent;
    return V ? { name: V.name, lines: [V.line, `${GT.cost}: ${V.free}`, `${GT.gives}: ${V.gives}`], sel: '[data-act="rig"][data-k="tap"], [data-act="outpost_rig"][data-k="tap"]' } : null;
  }
  if (kind === 'b') {
    const b = SNS.BASE_BUILDINGS[id], pl = SNS.BUILDING_PLANS && SNS.BUILDING_PLANS[id];
    if (!b || !pl) return null;
    return { name: b.name, lines: [firstSentence(b.desc), `${GT.cost}: ${fmtCost(pl.cost)}`, `${GT.gives}: ${pl.unlocks}`], sel: `[data-act="focus_base"][data-id="${id}"], [data-act="build_start"][data-id="${id}"]` };
  }
  const e = SNS.BASE_ENGINES[id];
  if (!e) return null;
  return { name: e.name, lines: [`${e.name}: ${firstSentence(e.feeds)}`, `${GT.fuel}: ${e.fuelName || '-'}`, `${GT.gives}: ${e.feeds}`], sel: `[data-act="pick_pipe"][data-id="${id}"]` };
}
function meetCurrent() {
  if (!S || S.raid) return null;
  if (ventMeet && screen !== 'base') ventMeet = false;
  if (ventMeet) return 'v:vent';
  if (screen === 'base' && selBase && selBase !== 'hq' && SNS.BUILDING_PLANS && SNS.BUILDING_PLANS[selBase]) return 'b:' + selBase;
  if (screen === 'pipeline' && selPipe && SNS.BASE_ENGINES[selPipe]) return 'e:' + selPipe;
  return null;
}
function meetTick() {
  const GT = window.SNS_GUIDE_TEXT;
  if (!GT || !GT.meet) return;
  if (!meetEl) {
    meetEl = document.createElement('div'); meetEl.id = 'meet'; meetEl.hidden = true;
    meetQEl = document.createElement('button'); meetQEl.id = 'meetq'; meetQEl.type = 'button'; meetQEl.hidden = true; meetQEl.textContent = GT.meet.q; meetQEl.title = GT.meet.qtip;
    document.body.append(meetEl, meetQEl);
    meetEl.addEventListener('click', e => { if (e.target.closest('[data-meet="ok"]')) { meetOpen = ''; meetKey = ''; ventMeet = false; } });
    meetQEl.addEventListener('click', () => { meetOpen = meetCurrent() || ''; meetKey = ''; });
  }
  const cur = meetCurrent(), busy = !!$('modal').innerHTML.trim() || (coachEl && !coachEl.hidden) || buildMode || moveMode || liveFight();
  // #795 #5: on Pipeline the ? coach button lives inside the Pipeline card header so it never overlaps the CREW sub-tab
  meetQEl.hidden = !cur || busy || !!meetOpen || screen === 'pipeline';
  if (!cur || busy) { meetEl.hidden = true; return; }
  S.coachSeen = S.coachSeen || {}; S.coachSeen.meet = S.coachSeen.meet || {};
  if (!meetOpen && !S.coachSeen.meet[cur] && !S.coachSeen.meetOff) meetOpen = cur;
  if (meetOpen && meetOpen !== cur) meetOpen = '';
  if (!meetOpen) { meetEl.hidden = true; return; }
  const card = meetCard(cur[0], cur.slice(2));
  if (!card) { meetEl.hidden = true; return; }
  S.coachSeen.meet[cur] = 1;
  const key = cur + '|' + ts_();
  if (key !== meetKey) {
    meetKey = key;
    meetEl.innerHTML = `<div class="mt-h"><b>${esc(card.name)}</b></div>${card.lines.map(l => `<div class="mt-l">${esc(l)}</div>`).join('')}<button type="button" class="btn primary mt-ok" data-meet="ok">${esc(GT.meet.got)}</button>`;
  }
  meetEl.hidden = false;
  const W = innerWidth, H = innerHeight, bw = Math.min(W - 16, 340), bh = meetEl.offsetHeight;
  meetEl.style.width = bw + 'px';
  let tr = null; for (const el of document.querySelectorAll(card.sel)) { const r = coachVisible(el); if (r) { tr = r; break; } }
  let top = tr ? (tr.top - bh - 10 >= 8 ? tr.top - bh - 10 : tr.bottom + 10) : Math.round((H - bh) / 2), left = tr ? tr.left + tr.width / 2 - bw / 2 : (W - bw) / 2;
  meetEl.style.left = Math.max(8, Math.min(W - bw - 8, left)) + 'px'; meetEl.style.top = Math.max(8, Math.min(H - bh - 8, top)) + 'px';
}
const ts_ = () => document.documentElement.getAttribute('data-textsize') + 'x' + innerWidth + 'x' + innerHeight;
function showSplash(replay) {
  let el = $('splash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'splash';
    document.body.appendChild(el);
  }
  el.classList.remove('out');
  el.innerHTML = `<div class="sp-card" role="dialog" aria-modal="true" aria-labelledby="sp-title">
    <div class="sp-emblem" aria-hidden="true">
      <svg viewBox="0 0 64 64" width="42" height="42"><circle cx="32" cy="32" r="22" fill="none" stroke="#2ad4ff" stroke-width="2.5" opacity=".45"/><circle cx="32" cy="32" r="13" fill="none" stroke="#2dd4bf" stroke-width="3.2"/><circle cx="32" cy="32" r="5" fill="#2ad4ff"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8" stroke="#2ad4ff" stroke-width="2.8" stroke-linecap="round"/></svg>
    </div>
    <div class="sp-kicker">Kerros Relay Network // Online</div>
    <h1 class="sp-title" id="sp-title">SIGNAL AND STATIC</h1>
    <p class="sp-sub">Rebuild Forward Command, break STATIC's jamming grid, and unite the Cluster.</p>
    <button class="btn primary sp-go" data-act="begin_splash" data-replay="${replay ? '1' : ''}">${replay ? 'Return to Command' : 'Begin Transmission'}</button>
    ${splashConsentHtml()}
    <div class="sp-meta">PLAYS OFFLINE · ZERO FORCED ADS</div>
  </div>
  <div class="sp-ver" id="sp-ver">${esc(VERSION_TAG)}</div>`;
  const btn = el.querySelector('.sp-go');
  if (btn) btn.focus();
}
// The title screen asks once about anonymous play stats (release builds with GameAnalytics keys only); never blocks Begin
function splashConsentHtml() {
  if (!SNST.available()) return '';
  const c = SNST.consent();
  const priv = PRIVACY_URL ? ` <a href="${esc(PRIVACY_URL)}" target="_blank" rel="noopener">Privacy policy</a>` : '';
  if (c != null) return `<div class="sp-consent" id="sp-consent">${c ? 'Thanks! Anonymous play stats are on.' : 'Anonymous play stats are off.'} You can change this any time in Settings.${priv}</div>`;
  return `<div class="sp-consent" id="sp-consent"><b>Help balance the beta?</b> Share anonymous play stats: raid wins and losses, which screens you open, where you stop playing, and error reports. No names, emails or ads. Nothing is sent unless you say yes.${priv}
      <div class="sp-cbtns"><button class="btn" data-act="stats_splash" data-v="on">Share stats</button><button class="btn" data-act="stats_splash" data-v="off">No thanks</button></div></div>`;
}
function welcomeNeeded() {
  if (!S || S.raid) return false;
  return !caretHeard('hello');
}
function dismissSplash(replay) {
  if (typeof SFX !== 'undefined' && SFX.unlock) SFX.unlock();
  if (typeof SFX !== 'undefined' && SFX.play) SFX.play('begin');   // Begin Transmission (in the base theme's key)
  const el = $('splash');
  if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 380); }
  // Codex #799 #3: check the same persisted hello flag on both startup and title-dismiss paths,
  // and persist splashSeen + hello + met atomically so a <1s reload never replays and a >1s interruption never skips.
  if (S) {
    if (!replay && !S.splashSeen) SNST.funnel(1, 'begin');
    S.splashSeen = true;
    if (!replay && welcomeNeeded()) showWelcome();
    else save();
  }
}
function showAbout() {
  modal(`
    <div class="row sp"><h2 id="about-title">About Signal and Static</h2><button class="btn" data-act="settings">Back</button></div>
    <div class="small mute" style="margin:6px 0 10px"><b>Version ${esc(VERSION_TAG)}</b> · Sci-fi idle/RTS hybrid built with Three.js &amp; Web Audio (100% self-hosted, runs offline).${RELEASE && PRIVACY_URL ? ` <a class="priv-link" href="${esc(PRIVACY_URL)}" target="_blank" rel="noopener">Privacy policy</a>` : ''}</div>
    <div class="card s-cyan" style="margin:8px 0">
      <div class="small"><b>Launch Highlights</b></div>
      <div class="small mute" style="margin-top:4px">• Three-stage tactical incursions (Masts → Firewall → Uplink) with Move / Hold / Retreat / Auto squad orders</div>
      <div class="small mute" style="margin-top:3px">• Faction-specific Alien Capital responses (Spore Bloom, Prism Reflash, Carrier Bleed) &amp; Star Chart diplomacy</div>
      <div class="small mute" style="margin-top:3px">• Full display refresh-rate rendering (60–240 Hz), adaptive resolution scaling, and synthesized soundtrack &amp; SFX</div>
      <div class="small mute" style="margin-top:3px">• Launch-tuned progression curve with queued Echo Reclaims and Standing Orders for offline play</div>
    </div>
    <div class="row" style="gap:8px;margin-top:12px">
      <button class="btn" data-act="replay_splash" style="flex:1">Title Screen</button>
      <button class="btn primary" data-act="settings" style="flex:1">Done</button>
    </div>`, 'debug-box');
}
// The first-load opening card: Caret's one introduction (SNS.caretWelcomed); Help > Intro cards replays it without marking anything
function showWelcome() {
  // beta.19 (16 Dec 2026): one sentence and one button; the three paragraphs it used to carry come back one at a time
  // as guide tips (guideTip), each when its system first appears. All text is in guidetext.js.
  // Codex R3 Medium #3: never mark `met` when Caret is Off or Brief, and persist only after inserting the modal.
  if (!caretOn()) {
    caretState().seen.hello = 1;
    save();
    return;
  }
  const GT = window.SNS_GUIDE_TEXT;
  modal(`
      <div class="big" style="margin:4px 0 14px;font-size:calc(18px*var(--ts,1));line-height:1.35">${esc(GT.welcome.line)}</div>
      <button class="btn primary" data-act="closemodal" style="width:100%;font-size:calc(16px*var(--ts,1))">${esc(GT.welcome.button)}</button>
      <button class="btn ghost" data-act="hints_off" style="width:100%;margin-top:8px">${esc(GT.welcome.off)}</button>
      <div class="small mute" style="margin-top:6px;text-align:center">${esc(GT.welcome.offNote)}</div>`);
  if (caretMode === 'brief') caretState().seen.hello = 1;
  else SNS.caretWelcomed(caretState().seen);   // the opening card is Caret's introduction: it must not be repeated on the first system card
  save();
}
// Input that lands on a card in its first 400 ms is dropped: it was meant for whatever was under the finger
for (const type of ['pointerdown', 'pointerup', 'click']) {
  document.addEventListener(type, e => {
    if (type === 'pointerdown') lastInputAt = performance.now();
    if (performance.now() - modalShownAt < 400 && e.target.closest && e.target.closest('#modal')) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}
for (const type of ['keydown', 'wheel']) document.addEventListener(type, () => { lastInputAt = performance.now(); }, { capture: true, passive: true });
// ---------------------------------------------------------------- tap-to-explain (touch)
// Hover tooltips cannot open on a phone. Holding any control that has one, tapping a plain label that has one, or
// tapping a panel's ⓘ opens a sheet with the text. The sheet is not a modal, so a fight keeps running under it.
const HELP_FOR = { base: 'start', pipeline: 'economy', world: 'world', research: 'research', crew: 'research', subs: 'research', exped: 'exped', workshop: 'workshop',
  intercepts: 'intercepts', dome: 'dome', record: 'record', command: 'command', galaxy: 'galaxy', help: 'controls' };
const PI_BTN = '<button class="pi" type="button" aria-label="What is this?" title="">i</button>';
let lpHold = null, lpSwallowUntil = 0, lastPiScan = 0;
function tipOf(el) { const t = el.getAttribute('title') || ''; return (raidUsesTouch ? stripKeys(t) : t).replace(/\s+/g, ' ').trim(); }
// the words a person reads on a control: no hotkey letters, ⓘ buttons, cost chips or badge counts
const SKIP_TXT = '.pi, .hk, kbd, .sqkey, .cmini, .cost, .rc, .rd-n';
const trimSep = t => String(t).replace(/\s+/g, ' ').replace(/^[\s·|:,]+|[\s·|:,]+$/g, '').trim();   // a skipped chip can leave a dangling "·"
function textOf(el, skip = SKIP_TXT) {
  const parts = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => { const c = n.parentElement && n.parentElement.closest(skip); return c && c !== el && el.contains(c) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
  for (let n; (n = w.nextNode());) { const s = n.nodeValue.trim(); if (s) parts.push(s); }
  return parts;
}
// What a held control explains: its own tooltip, else its titled row, else its list row's name and effect
function holdTarget(t) {
  const ctl = t.closest('button, [data-act]'), el = t.closest('[title]');
  if (ctl && el && el !== ctl && ctl.contains(el)) {   // a cost chip or icon inside the control never speaks for it
    if (tipOf(ctl)) return { el: ctl };
    const up = ctl.parentElement && ctl.parentElement.closest('[title]');
    return up && tipOf(up) ? { el: up } : rowTip(ctl);
  }
  if (el && tipOf(el)) return { el };
  return ctl ? rowTip(ctl) : null;
}
function rowTip(ctl) {
  const row = ctl.closest('.brow, .gear, .xrun');
  if (!row) return null;
  const nameEl = row.querySelector('.b-top b'), name = nameEl ? textOf(nameEl).join(' ').trim() : '';
  const main = row.querySelector('.b-main, .g-main');
  const body = main ? textOf(main, SKIP_TXT + ', button, .b-top, .b-tier').join(' ').replace(/\s+/g, ' ').trim() : '';
  return name && body ? { title: name, text: body } : null;
}
function labelOf(el) {
  let t = el.getAttribute('aria-label');
  if (!t) {   // join the text pieces with spaces, leaving out hotkeys, chips, badge counts and bare cost numbers
    const parts = textOf(el);
    const words = parts.filter(s => !/^[\d.,]+[KMBT]?$/.test(s));
    t = (words.length ? words : parts).join(' ');
  }
  t = trimSep(t);
  return t.length > 44 ? t.slice(0, 42) + '…' : t;
}
function showTipSheet(title, rows, helpK) {
  let sh = $('tipsheet');
  if (!sh) { sh = document.createElement('div'); sh.id = 'tipsheet'; sh.className = 'tipsheet'; document.body.appendChild(sh); }
  sh.innerHTML = `<div class="ts-box" role="dialog" aria-label="${esc(title)}">
    <div class="ts-h"><b>${esc(title)}</b><button class="btn" data-tip-close="1">Close</button></div>
    <div class="ts-body">${rows.map(([k, v]) => k ? `<div class="ts-row"><b>${esc(k)}</b><span>${esc(v)}</span></div>` : `<p>${esc(v)}</p>`).join('')}</div>
    ${helpK && !S?.raid ? `<button class="btn" data-tip-help="${helpK}" style="width:100%;margin-top:8px">${ico('help')} More in Help</button>` : ''}
  </div>`;
  sh.hidden = false;
}
function hideTipSheet() { const sh = $('tipsheet'); if (sh && !sh.hidden) { sh.hidden = true; return true; } return false; }
function explainControl(el) {
  const tip = tipOf(el);
  if (!tip) return;
  const lab = labelOf(el);
  showTipSheet(lab && lab !== tip ? lab : 'What this does', [['', tip]], null);
}
// The ⓘ explains its whole panel: the screen's own summary, then every control in it that carries a tooltip
function explainPanel(btn) {
  const panel = btn.closest('.scr-bar, .card, .center-console, .lantern-deck, .cmd-grid-box, .fleet-card, .world-panel, .box') || document.body;
  const scope = panel.classList.contains('scr-bar') ? ($('overlay') || panel) : panel.classList.contains('center-console') ? ($('opsdeck') || panel) : panel;
  const hEl = panel.querySelector('h2, h3, .cc-title, .rd-ttl');
  const title = trimSep(hEl ? textOf(hEl).join(' ') : '') || 'This panel';
  const rows = [], seen = new Set();
  if (panel.classList.contains('scr-bar') && SYSTEM_INTRO[screen]) rows.push(['', SYSTEM_INTRO[screen].what]);
  const ttl = panel.querySelector('.cc-title[title]');
  if (ttl && tipOf(ttl)) { rows.push(['', tipOf(ttl)]); seen.add(tipOf(ttl)); }
  for (const el of scope.querySelectorAll('[title]')) {
    if (el.classList.contains('pi') || !el.getClientRects().length) continue;
    const tip = tipOf(el), lab = labelOf(el);
    if (!tip || seen.has(tip) || tip === lab) continue;
    seen.add(tip); rows.push([lab, tip]);
    if (rows.length >= 16) break;
  }
  if (!rows.length) rows.push(['', 'Nothing on this panel needs a note. Help has the full picture.']);
  showTipSheet(title, rows, S?.raid ? null : HELP_FOR[screen] || 'start');
}
// Put an ⓘ on every panel title (touch screens only; cheap enough to run a few times a second)
function addInfoButtons() {
  if (!raidUsesTouch) return;
  for (const h of document.querySelectorAll('#overlay .scr-bar > h2, #overlay .hd > h3, #centerconsole .cc-title, #centerconsole .rd-ttl, #rightconsole .rd-ttl, #worldpanel .hd > h3'))
    if (!h.querySelector('.pi')) h.insertAdjacentHTML('beforeend', PI_BTN);
}
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  if (lpHold) { clearTimeout(lpHold.timer); lpHold = null; }
  const sh = $('tipsheet');
  if (sh && !sh.hidden && !e.target.closest('#tipsheet')) { hideTipSheet(); lpSwallowUntil = performance.now() + 500; e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (e.target.closest('.pi, #tipsheet')) return;
  const hit = holdTarget(e.target);
  if (!hit) return;
  lpHold = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(() => { lpHold = null; lpSwallowUntil = performance.now() + 700; if (hit.el) explainControl(hit.el); else showTipSheet(hit.title, [['', hit.text]], null); }, 460) };
}, true);
document.addEventListener('pointermove', e => {
  if (lpHold && lpHold.id === e.pointerId && Math.hypot(e.clientX - lpHold.x, e.clientY - lpHold.y) > 12) { clearTimeout(lpHold.timer); lpHold = null; }
}, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, e => { if (lpHold && lpHold.id === e.pointerId) { clearTimeout(lpHold.timer); lpHold = null; } }, true);
document.addEventListener('contextmenu', e => { if (raidUsesTouch && (lpHold || performance.now() < lpSwallowUntil)) e.preventDefault(); }, true);
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-tip-close]')) { hideTipSheet(); return; }
  const hk = t.closest('[data-tip-help]');
  if (hk) { hideTipSheet(); if (S && !S.raid) { exitBuildMode(); helpTopic = hk.dataset.tipHelp; screen = 'help'; renderAll(); } return; }
  if (t.closest('#tipsheet')) return;
  if (performance.now() < lpSwallowUntil) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  const pi = t.closest('.pi');
  if (pi) { e.stopImmediatePropagation(); e.preventDefault(); explainPanel(pi); return; }
  // a tap on a plain label that has a tooltip explains it (buttons keep their action; hold them instead)
  if (raidUsesTouch && e.detail > 0) {
    const el = t.closest('[title]');
    if (el && tipOf(el) && !t.closest('[data-act], button, a, input, select, label, summary, [data-raid-building], [data-world-pin]')) explainControl(el);   // t, not el: a button inside a titled bar keeps its action only
  }
}, true);
// ---------------------------------------------------------------- toasts & modal
// Raw numbers in messages (many come from the rules as "2382225 Alloy" or "1869.8 Data") go through fmt
function fmtNums(t) {
  return String(t).replace(/(^|[^\w.:#\/×-])(\d{4,}(?:\.\d+)?|\d{1,3}\.\d{3,})(?![\w%×.:\/-])/g, (m, pre, num) => pre + fmt(Number(num)));
}
// Keyboard hints mean nothing on a touch screen: "(W)", "(M)", "(Esc)"
function stripKeys(t) {
  return String(t).replace(/\s*\((?:[A-Z]|\d|Esc|[A-Z]–[A-Z]|\d–\d)\)/g, '').replace(/\s*·\s*\d–\d select · A all · F skill/g, '');
}
const phoneLayout = () => window.matchMedia('(max-width: 760px), (max-height: 500px)').matches;
// Toasts: up to three stacked on a desktop; on a phone one at a time, the rest queued
const toastQ = [];
let toastNextAt = 0;
function toast(text) {
  text = fmtNums(text);
  if (raidUsesTouch) text = stripKeys(text);
  if (S?.raid) {
    const blocked = text === 'Drop inside the green highlighted zone';
    if (blocked && raidUsesTouch) text = 'Tap inside the green Drop Zone';
    SNS.raidEvent(S.raid, 'notice', text);
    if (blocked) { window.World?.flashDropZones?.(); if (raidUsesTouch) window.World?.showDropZone?.(); }   // a phone has no hover: bring the zone to the player
    return;
  }
  if (phoneLayout()) {
    if (!toastQ.includes(text)) toastQ.push(text);
    if (toastQ.length > 5) toastQ.splice(0, toastQ.length - 5);   // a long backlog keeps the newest
    pumpToasts();
    return;
  }
  showToast(text, 3800);
  while ($('toast').children.length > 3) $('toast').firstChild.remove();
  fitToasts();
}
// the toast column on a wide screen stays above the base console: the oldest line goes first (beta.19 fix, D13)
function fitToasts() {
  const t = $('toast'), c = $('centerconsole');
  // a phone toast sits on top of the console, which at 150% text climbs up the screen: it never rides over the rail or the goal line (beta.19 polish 2, D4)
  if (t && phoneLayout()) {
    if (!t.children.length) return;
    t.style.top = ''; t.style.bottom = '';
    let floor = 0;
    for (const q of ['.top-rail', '#nextline', '#raidhud']) { const e = document.querySelector(q); if (e && !e.hidden) { const r = e.getBoundingClientRect(); if (r.width && r.height) floor = Math.max(floor, r.bottom); } }
    if (t.getBoundingClientRect().top < floor + 4) { t.style.bottom = 'auto'; t.style.top = Math.round(floor + 4) + 'px'; }
    return;
  }
  if (!t || !c || !t.children.length || phoneLayout() || screen !== 'base' || (S && S.raid)) return;
  const cr = c.getBoundingClientRect();
  if (!cr.height) return;
  t.style.top = ''; t.style.left = '';
  while (t.children.length > 1 && t.getBoundingClientRect().bottom > cr.top - 6) t.firstChild.remove();
  // one line is still too low (150% text, a tall console): lift the column to sit just above the console
  const tr = t.getBoundingClientRect(), rail = document.querySelector('.top-rail'), railB = rail ? rail.getBoundingClientRect().bottom : 0;
  if (tr.bottom > cr.top - 6) t.style.top = Math.max(railB + 4, cr.top - 6 - tr.height) + 'px';
  // still on the panel: the column moves to the free ground beside it
  const t2 = t.getBoundingClientRect();
  if (t2.bottom > cr.top - 6 && cr.right + 12 + 220 < innerWidth) t.style.left = Math.round(cr.right + 12) + 'px';
  // the goal line is wider at 150% and can run under the column: the column drops below it when there is room (beta.19 polish 2, D4)
  const nl = document.getElementById('nextline');
  if (nl && !nl.hidden) {
    const n = nl.getBoundingClientRect(), t3 = t.getBoundingClientRect();
    if (n.width && t3.left < n.right && t3.right > n.left && t3.top < n.bottom + 4 && t3.bottom > n.top) {
      const y = Math.round(n.bottom + 4);
      if (t.style.left || y + t3.height <= cr.top - 6) t.style.top = y + 'px';
    }
  }
}
function showToast(text, ms) {
  if (typeof SFX !== 'undefined') SFX.play('toast');
  const d = document.createElement('div'); d.textContent = text; $('toast').appendChild(d);
  setTimeout(() => d.remove(), ms);
  if (phoneLayout()) fitToasts();
  return d;
}
function pumpToasts() {
  if (phoneLayout() && $('modal').innerHTML) {   // on a phone, toasts wait while a dialog is open
    const t = $('toast');
    if (t.firstChild) { toastQ.unshift(t.firstChild.textContent); t.textContent = ''; toastNextAt = 0; }
    return;
  }
  if (!toastQ.length || performance.now() < toastNextAt) return;
  if (!phoneLayout()) { while (toastQ.length) showToast(toastQ.shift(), 3800); return; }
  $('toast').textContent = '';
  const ms = toastQ.length > 1 ? 2600 : 3400;   // a backlog moves a little faster
  showToast(toastQ.shift(), ms);
  toastNextAt = performance.now() + ms + 200;
}
// A tap on the dimmed backdrop closes the report-style dialogs: the away digest, the resources list, a ledger
document.addEventListener('click', e => {
  const m = e.target;
  if (!m || !m.classList || !m.classList.contains('modal') || !m.closest('#modal')) return;
  if (m.querySelector(':scope > .box.away-box, :scope > .box.res-box, :scope > .box.ledger-box, :scope > .box.fill-box')) act('closemodal', {});
});
function modal(html, cls) {
  const root = $('modal');
  const prevBox = root.querySelector('.box');
  if (html && (!prevBox || prevBox.className !== 'box' + (cls ? ' ' + cls : ''))) modalShownAt = performance.now();
  root.innerHTML = html ? `<div class="modal"><div class="box${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>` : '';
  if (!html) return;
  const dialog = root.querySelector('.box');
  const title = dialog.querySelector('h1, h2, h3');
  if (title) {
    if (!title.id) title.id = 'modal-heading';
    dialog.setAttribute('aria-labelledby', title.id);
  }
  dialog.focus();
}
function isDebugEnabled() {
  if (RELEASE) return false;   // the beta build has no Developer Tools, whatever the address says
  return new URLSearchParams(location.search).get('debug') === '1' || /^#debug(?:$|&)/i.test(location.hash);
}
// One line under Graphics quality: the frame rate now, the render resolution, and what holds it back, if anything.
// It refreshes twice a second while Settings is open.
function qualLine(qi) {
  if (!qi) return '';
  const tier = ({ high: 'High', medium: 'Medium', low: 'Low' })[qi.tier] || qi.tier;
  const head = qi.pref === 'low' ? 'Battery Saver' : qi.auto ? `Auto (${tier})` : tier;
  const res = qi.dprScale < 0.99 ? ` at ${+qi.dprScale.toFixed(2)}× resolution` : '';
  let why = '';
  if (qi.capFps) why = qi.pref === 'low' ? `, capped at ${qi.capFps}` : `, capped at ${qi.capFps}: ${qi.capReason}`;
  else if (qi.limit === 'display') why = ': the browser or display is holding the rate';
  else if (qi.limit === 'device') why = ` on a ${qi.refreshHz} Hz display: as fast as this device goes`;
  else if (qi.fps > 0 && qi.fps < qi.refreshHz * 0.9) why = ` on a ${qi.refreshHz} Hz display`;
  return `${head}: ${qi.fps > 0 ? qi.fps + ' fps' : 'measuring'}${res}${why}.${qi.msaaOnReload ? ' Edge smoothing changes after a reload.' : ''}`;
}
let lastQline = 0;
function showSettingsMenu() {
  const qi = (window.World && World.getQualityInfo) ? World.getQualityInfo() : null;
  const qual = qi ? qi.pref : ((window.World && World.getQuality) ? World.getQuality() : 'high');
  const amb = (window.World && World.getAmbient) ? World.getAmbient() : 'full';
  const tod = (window.World && World.getTimeOfDay) ? World.getTimeOfDay() : 'local';
  const musicOn = typeof SFX !== 'undefined' && !!SFX.musicEnabled;
  modal(`
    <div class="row sp"><div class="set-head"><h2 id="settings-title">Settings</h2><span class="set-ver" id="set-ver" title="Signal and Static ${esc(VERSION_TAG)}">${esc(VERSION_TAG)}</span></div><button class="btn" data-act="closemodal">Close</button></div>
    <div class="row sp" style="margin:12px 0"><span>Sound</span><button class="btn" data-act="sound" aria-pressed="${SFX.enabled}">${SFX.enabled ? 'On' : 'Off'}</button></div>
    <div class="row sp" style="margin:12px 0"><span>Music</span><button class="btn" data-act="music" aria-pressed="${musicOn}">${musicOn ? 'On' : 'Off'}</button></div>
    <div class="row sp" style="margin:10px 0"><span>Master volume (${Math.round((SFX.volume || 0) * 100)}%)</span><input type="range" min="0" max="100" value="${Math.round((SFX.volume || 0) * 100)}" oninput="SFX.setVolume(this.value/100);this.previousElementSibling.textContent='Master volume ('+this.value+'%)'" style="width:140px;accent-color:var(--cyan)"></div>
    ${SFX.setFxVolume ? `<div class="row sp" style="margin:10px 0"><span>Effects volume (${Math.round((SFX.fxVolume != null ? SFX.fxVolume : 0.8) * 100)}%)</span><input type="range" min="0" max="100" value="${Math.round((SFX.fxVolume != null ? SFX.fxVolume : 0.8) * 100)}" oninput="SFX.setFxVolume(this.value/100);this.previousElementSibling.textContent='Effects volume ('+this.value+'%)'" style="width:140px;accent-color:var(--cyan)"></div>` : ''}
    ${SFX.setMusicVolume ? `<div class="row sp" style="margin:10px 0"><span>Music volume (${Math.round((SFX.musicVolume != null ? SFX.musicVolume : 0.4) * 100)}%)</span><input type="range" min="0" max="100" value="${Math.round((SFX.musicVolume != null ? SFX.musicVolume : 0.4) * 100)}" oninput="SFX.setMusicVolume(this.value/100);this.previousElementSibling.textContent='Music volume ('+this.value+'%)'" style="width:140px;accent-color:var(--cyan)"></div>` : ''}
    <div class="row sp" style="margin:12px 0;flex-wrap:wrap;gap:6px" title="How the game sits on a phone or tablet. Landscape is the default; on a computer this changes nothing."><span>Screen on phones</span>${seg('orient', orientPref, [['landscape', 'Landscape'], ['portrait', 'Portrait']])}</div>
    <div class="row sp" style="margin:12px 0;flex-wrap:wrap;gap:6px" title="Show full comma-separated numbers like 53,000 or compact abbreviations like 53K."><span>Number format</span>${seg('numfmt', numFmtMode, [['full', 'Full (53,000)'], ['compact', 'Compact (53K)']])}</div>
    <div class="row sp set-text" style="margin:12px 0;flex-wrap:wrap;gap:6px" title="Makes the text in the menus, panels, buttons and raid HUD bigger or smaller. The 3D world stays the same. Kept on this device."><span>Text size</span>${seg('textsize', window.SNSTextSize ? window.SNSTextSize.get() : 100, (window.SNSTextSize ? window.SNSTextSize.STEPS : [100]).map(p => [p, p + '%']))}</div>
    <div class="row sp set-qual" style="margin:12px 0;flex-wrap:wrap;gap:6px"><span>Graphics quality</span>${seg('quality', qual, [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Battery Saver']])}</div>
    ${qi ? `<div class="small" id="qline" style="margin:-6px 0 10px;opacity:.72;text-align:right">${qualLine(qi)}</div>` : ''}
    <div class="row sp" style="margin:12px 0" title="Idle motion around your bases and in raids: workers, wildlife, smoke, sprinklers, scanning turrets, blinking beacons. Reduced or Off saves battery."><span>Ambient life</span>${seg('ambient', amb, [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']])}</div>
    <div class="row sp" style="margin:12px 0;flex-wrap:wrap;gap:6px" title="Cosmetic day and night lighting. Local time matches your clock; Always day keeps noon light; Session picks a random start and cycles in about 40 minutes."><span>Time of day</span>${seg('tod', tod, [['local', 'Local time'], ['day', 'Always day'], ['session', 'Session']])}</div>
    <div class="row sp" style="margin:12px 0;flex-wrap:wrap;gap:6px" title="Adaptive gives first-time introductions and helps when losses pile up. Full gives all tips with voice. Brief gives shorter tips. Off uses plain unlock cards and silences coaching, the guide cards and the first-raid tips."><span class="set-caret">${caretFace('xs')}Caret hints</span>${seg('caret', caretMode, [['adaptive', 'Adaptive'], ['full', 'Full'], ['brief', 'Brief'], ['off', 'Off']])}</div>
    ${notifyRowsHtml()}
    <div style="margin:12px 0"><span>Paint</span>${paintRowHtml()}</div>${berylStoreHtml()}
    <div class="row" style="gap:8px;margin:14px 0 8px">
      <button class="btn" data-act="export_save" style="flex:1">Export Save</button>
      <button class="btn" data-act="import_save" style="flex:1">Import Save</button>
    </div>
    ${statsRowHtml()}
    <div class="row" style="gap:8px;margin-bottom:8px">
      <button class="btn" data-act="feedback" style="flex:1">Send feedback</button>
      <button class="btn" data-act="about" style="flex:1">About &amp; Credits</button>
    </div>
    ${raidUsesTouch ? '' : `<div class="row sp" style="margin:10px 0"><span>${esc(window.SNS_GUIDE_TEXT.keys.label)}</span><button class="btn" data-act="keymode" aria-pressed="${keyMode === 'numbers'}">${esc(window.SNS_GUIDE_TEXT.keys[keyMode])}</button></div><div class="small mute" style="margin:-6px 0 8px">${esc(window.SNS_GUIDE_TEXT.keys.note)}</div>`}
    <button class="btn" data-act="guide_replay" style="width:100%">${esc(window.SNS_GUIDE_TEXT.replayTips.label)}</button><div class="small mute" style="margin:4px 0 8px">${esc(window.SNS_GUIDE_TEXT.replayTips.note)}</div>
    ${isDebugEnabled() ? '<button class="btn" data-act="debug" style="width:100%;margin-bottom:8px">Developer Tools…</button>' : ''}
    <button class="btn danger" data-act="reset" style="width:100%;margin-top:22px">Reset all progress</button>`, 'debug-box');
  const dialog = $('modal').querySelector('.debug-box');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'settings-title');
  if (!billingState.checked && !billingState.loading) refreshBillingProducts();
}
// ---------------------------------------------------------------- closed beta: stats question, feedback, save codes
const FEEDBACK_URL = String(window.SNS_FEEDBACK_URL || '');
const PRIVACY_URL = String(window.SNS_PRIVACY_URL || '');
// Anonymous play stats (telemetry.js): only in a release build with GameAnalytics keys; off until the player says yes
function statsRowHtml() {
  if (!SNST.available()) return '';
  const on = SNST.consent() === true;
  return `<div class="set-stats">
      <div class="row sp"><span>Anonymous play stats</span>${seg('stats', on ? 'on' : 'off', [['on', 'On'], ['off', 'Off']])}</div>
      <div class="small mute">Raid wins and losses, which screens you open, the screen and guide step where you stop playing, how many bases you hold then, and error reports, sent to GameAnalytics to balance the beta. No names, emails or ads.${PRIVACY_URL ? ` <a href="${esc(PRIVACY_URL)}" target="_blank" rel="noopener">Privacy policy</a>` : ''}</div>
    </div>`;
}
// One line that tells the developer which build and where in the game a comment comes from (no personal details)
function feedbackInfo() {
  const touch = raidUsesTouch;
  const st = S ? (S.stage != null ? S.stage : 0) : 0, steps = SNS.STAGES ? SNS.STAGES.length : 6;
  const parts = [`Signal and Static ${VERSION}${RELEASE ? '' : ' dev'}`, `${touch ? 'phone/tablet' : 'PC'} browser ${innerWidth}×${innerHeight}`];
  if (S) {
    parts.push(st < steps ? `guide step ${st + 1}/${steps}` : 'guide done');
    parts.push(`${S.stats?.raidsWon || 0} raids won`);
    if (S.rollbacks) parts.push(`Rollback ${S.rollbacks}`);
    parts.push(S.raid ? `in a raid on ${S.raid.name || 'a base'}` : `on ${screen === 'base' ? 'the base' : screen}`);
  }
  return `[${parts.join(' · ')}]`;
}
function showFeedback(from) {
  const info = feedbackInfo();
  const back = from === 'help' ? '<button class="btn" data-act="closemodal">Close</button>' : '<button class="btn" data-act="settings">Back</button>';
  modal(`
    <div class="row sp"><h2 id="fb-title">Send feedback</h2>${back}</div>
    <div class="small mute fb-note">Thanks for testing! Feedback goes in the comments on the game's itch.io page (sign in to itch.io to post). Tell me what confused you, what felt slow or unfair, and anything that broke.</div>
    <div class="small mute fb-note">Paste this line into your comment so I know your version and where you were:</div>
    <textarea class="save-ta" id="fb-info" readonly onclick="this.select()" style="min-height:58px">${esc(info)}</textarea>
    <div class="row" style="gap:8px">
      <button class="btn" data-act="feedback_copy" style="flex:1">Copy details</button>
      ${FEEDBACK_URL ? `<a class="btn primary" data-act="feedback_copy" data-open="1" href="${esc(FEEDBACK_URL)}" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none">Open the comments page</a>` : ''}
    </div>
    <div class="small mute" id="fb-status" style="margin-top:8px" aria-live="polite"></div>`, 'debug-box');
}
// Stats names (telemetry.js): the base a raid is on (its key, capital_<planet> or <key>_reclaim); the guide's watcher
// sends one funnel step per guide step finished in the first run (funnel:01_begin is the title screen's Begin)
// beta.21 item 5: the army make-up at raid start, as opt-in design events (a no-op without consent): one event per troop type with its
// head count, and one for the class: 'infantry' (Breakers and Gunners over 85%), 'mixed', or 'support' (Medics, Spotters, shields and guns over 40%).
function raidArmyStats(R) {
  const n = {}; let all = 0;
  for (const q of R.squads || []) for (const m of q.members || []) { n[m.type] = (n[m.type] || 0) + 1; all++; }
  if (!all) return;
  const base = raidStatTag(R);
  for (const t in n) SNST.design('raid_army:' + base + ':' + t, n[t]);
  const inf = (n.scrapper || 0) + (n.lancer || 0), sup = all - inf - (n.rocket || 0) - (n.howitzer || 0);
  SNST.design('raid_army_class:' + base + ':' + (inf / all >= 0.85 ? 'infantry' : sup / all >= 0.4 ? 'support' : 'mixed'), all);
}
function raidStatTag(R) { return R.planetId ? 'capital_' + R.planetId : (R.key || 'base') + (R.reclaimId ? '_reclaim' : ''); }
let statStage = null, statScreen = null;
// Where players stop (16 Dec 2026): the first opening of each system screen, and the session start/end events (telemetry.js)
function watchScreenStats() {
  if (!S) return;
  if (statScreen == null) {
    SNST.setContext(() => ({ screen, step: S && S.stage != null ? S.stage : 0, bases: S ? kerrosLine().on : 0 }));
    SNST.sessionStart();
  }
  if (screen !== statScreen) { statScreen = screen; SNST.screenOpened(screen); }
}
function watchGuideStats() {
  if (!S) return;
  const st = S.stage != null ? S.stage : 0;
  if (statStage == null || st < statStage || S.rollbacks) { statStage = st; return; }   // a load, a reset or a later run: no events
  const names = Object.keys(SNS.GUIDE || {}).sort((a, b) => SNS.GUIDE[a] - SNS.GUIDE[b]);
  for (let i = statStage; i < st; i++) SNST.funnel(i + 2, names[i] || 'step' + (i + 1));
  statStage = st;
}
// Copy within the click itself: select the text box and copy synchronously (works in an embedded itch.io frame, and
// before a link opens a new tab), then the async clipboard API, then ask the player to copy it by hand
function copyText(text, ta, statusEl, okMsg) {
  const say = msg => { if (statusEl) statusEl.textContent = msg; };
  const byHand = () => say('Select the text above and copy it (Ctrl+C, or press and hold on a phone).');
  if (ta) {
    try {
      ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
      if (document.execCommand && document.execCommand('copy')) { say(okMsg); return; }
    } catch (_) { /* refused: try the clipboard API */ }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(() => say(okMsg), byHand); return; }
  } catch (_) { /* no clipboard */ }
  byHand();
}
// Save codes (savecode.js): "SNS1:" + base64 of the save JSON. Import checks a code through the normal load path
// (SNS.decodeCampaignSave and a one-second dry run) and asks before it replaces anything; the replaced campaign is kept
// under SAVE_BACKUP_KEY, so Import Save can put it back.
function currentSaveCode() {
  save();
  const raw = SNS.encodeCampaignSave(S, saveStamp);
  return window.SNSSaveCode ? window.SNSSaveCode.encode(raw) : btoa(unescape(encodeURIComponent(raw)));
}
function showSaveExport() {
  const code = currentSaveCode();
  modal(`
    <div class="row sp"><h2 id="export-title">Export Save</h2><button class="btn" data-act="settings">Back</button></div>
    <div class="small mute" id="export-status" style="margin-top:6px" aria-live="polite">Your whole campaign as one code (${Math.max(1, Math.round(code.length / 1024))} KB of text). Keep it somewhere safe, or paste it into Import Save on another device or browser.</div>
    <textarea class="save-ta" id="export-ta" readonly onclick="this.select()" spellcheck="false">${esc(code)}</textarea>
    <div class="row" style="gap:8px">
      <button class="btn" data-act="export_copy" style="flex:1">Copy code</button>
      <button class="btn primary" data-act="settings" style="flex:1">Done</button>
    </div>`, 'debug-box');
  // copy straight away when the browser allows it; otherwise the code stays selectable and Copy code tries again
  try {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(() => { const st = $('export-status'); if (st) st.textContent = 'Copied. Keep this code to back up your campaign or move it to another device.'; }, () => {});
  } catch (_) { /* clipboard refused: the box still holds the code */ }
}
function describeSave(s) {
  if (!s) return 'nothing saved';
  const a = window.SNSSaveCode ? window.SNSSaveCode.summary(s) : { raidsWon: s.stats?.raidsWon || 0, nodes: 0, rollbacks: s.rollbacks || 0, stage: s.stage || 0, alloy: s.res?.alloy || 0, savedAt: s.last, inRaid: !!s.raid };
  const steps = SNS.STAGES ? SNS.STAGES.length : 6;
  const bits = [a.stage < steps ? `guide step ${a.stage + 1} of ${steps}` : `${a.raidsWon} raid${a.raidsWon === 1 ? '' : 's'} won`];
  if (a.nodes) bits.push(`${a.nodes} Signal Node${a.nodes === 1 ? '' : 's'}`);
  if (a.rollbacks) bits.push(`Rollback ${a.rollbacks}`);
  bits.push(`${fmt(a.alloy)} Alloy`);
  if (a.inRaid) bits.push('in the middle of a raid');
  if (a.savedAt) { try { bits.push('saved ' + new Date(a.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })); } catch (_) { /* no date */ } }
  return bits.join(' · ');
}
// The campaign the last import replaced, if this browser still has it: { raw, text } or null
function importBackup() {
  try {
    const raw = localStorage.getItem(SAVE_BACKUP_KEY);
    if (!raw) return null;
    return { raw, text: describeSave(SNS.decodeCampaignSave(raw)) };
  } catch (_) { return null; }
}
let pendingImport = null;   // { state } between Check code and Replace
function showSaveImport() {
  pendingImport = null;
  const bak = importBackup();
  modal(`
    <div class="row sp"><h2 id="import-title">Import Save</h2><button class="btn" data-act="settings">Back</button></div>
    <div class="small mute" style="margin-top:6px">Paste a code from Export Save (it starts with SNS1:). The code is checked first, and nothing changes until you confirm.</div>
    <textarea class="save-ta" id="import-ta" placeholder="SNS1:…" spellcheck="false" autocomplete="off"></textarea>
    <div class="small" id="import-status" style="margin:0 0 8px;color:#fca5a5" role="alert"></div>
    <div class="row" style="gap:8px">
      <button class="btn" data-act="settings" style="flex:1">Cancel</button>
      <button class="btn primary" data-act="import_check" style="flex:1">Check code</button>
    </div>
    ${bak ? `<div class="small mute" style="margin-top:14px">Your last import replaced this campaign, and this browser kept a copy: ${esc(bak.text)}.</div>
    <button class="btn" data-act="import_undo" style="width:100%;margin-top:6px">Put that campaign back</button>` : ''}`, 'debug-box');
  const ta = $('import-ta'); if (ta) ta.focus();
}
function showImportConfirm() {
  modal(`
    <div class="row sp"><h2 id="import-title">Replace your campaign?</h2></div>
    <div class="small" style="margin:10px 0 6px"><b>The code holds:</b> ${esc(describeSave(pendingImport.state))}</div>
    <div class="small mute" style="margin-bottom:10px"><b>This browser has:</b> ${esc(describeSave(S))}</div>
    <div class="small mute" style="margin-bottom:12px">Importing replaces the campaign in this browser and reloads the game. A copy of the current campaign is kept, and Import Save can put it back.</div>
    <div class="row" style="gap:8px">
      <button class="btn" data-act="import_save" style="flex:1">Back</button>
      <button class="btn danger" data-act="import_confirm" style="flex:1">Replace and reload</button>
    </div>`, 'debug-box');
}
// Write a decoded campaign as the save (a fresh reset stamp makes other open tabs reload) and restart through loadSaved()
function replaceCampaign(state, keepBackup) {
  try {
    if (keepBackup) {
      save();
      const cur = localStorage.getItem(KEY);
      if (cur) localStorage.setItem(SAVE_BACKUP_KEY, cur);
    }
    localStorage.setItem(KEY, SNS.encodeCampaignSave(state, `${state.seed}:${Date.now()}:${Math.random()}`));
  } catch (_) {
    toast('The browser could not store the save (storage full or blocked). Nothing was changed.');
    return false;
  }
  reloadAfterReset();
  return true;
}
function showDebugMenu() {
  modal(`
    <div class="row sp"><h2 id="debug-title">Developer Tools</h2><button class="btn" data-act="settings">Back</button></div>
    <div class="row sp" style="margin:12px 0"><span>Simulation speed</span>${seg('speed', S.devSpeed, TIME_LAPSE_SPEEDS.map(speed => [speed, `${speed}×`]))}</div>
    <button class="btn buy-keys" data-act="devkeys" style="width:100%;margin-bottom:8px">${ico('keys')} +50 Beryl</button>
    <button class="btn danger" data-act="reset" style="width:100%">Reset all progress</button>`, 'debug-box');
  const dialog = $('modal').querySelector('.debug-box');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'debug-title');
}

function confirmProgressReset() {
  modal(`
    <h2 id="reset-title">Reset all progress?</h2>
    <p id="reset-description">This permanently erases your local campaign, including resources, unlocks, and progress kept through Rollback.</p>
    <div class="row">
      <button class="btn primary" data-act="settings">Cancel</button>
      <button class="btn danger" data-act="reset_confirm">Reset all progress</button>
    </div>`, 'debug-box');
  const dialog = $('modal').querySelector('.debug-box');
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'reset-title');
  dialog.setAttribute('aria-describedby', 'reset-description');
  dialog.querySelector('[data-act="settings"]').focus();
}

function reloadAfterReset() {
  // Prevent the pagehide handler from writing the old state back during reload.
  S = null;
  if (location.hash) history.replaceState(history.state, '', location.href.split('#')[0]);
  location.reload();
}

function resetProgress() {
  cancelPendingReview();
  const fresh = SNS.newGame();
  fresh.resetStamp = `${fresh.seed}:${Date.now()}`;
  try {
    localStorage.setItem(KEY, JSON.stringify(fresh));
  } catch (error) {
    toast('The browser could not erase the local save.');
    return;
  }
  reloadAfterReset();
}

// ---------------------------------------------------------------- the away digest
// What each system did while the player was gone, read from a few counters before and after the offline run
function awaySnap() {
  const lvls = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, (v && v.lvl) || 0]));
  return {
    life: Object.assign({}, S.life || {}),
    research: Object.values(S.research || {}).reduce((a, b) => a + (Number(b) || 0), 0),
    subs: lvls(S.subs?.owned), chambers: lvls(S.chambers),
    ranks: SNS.domeOpen(S) && SNS.totalRanks ? SNS.totalRanks(S) : 0,
    rel: S.galaxy?.empires ? Object.fromEntries(SNS.DIPLO_FIDS.map(f => [f, Math.round(S.galaxy.empires[f]?.rel || 0)])) : null,
    record: S.record || 0,
  };
}
// The first uncleared base the squads now beat, by the rules' power band (Below you or Even)
// Echo reclaims (sim ?v=84): a base SIGNAL held in an earlier run can be retaken unattended after a Rollback
const hasEcho = () => typeof SNS.canEcho === 'function';
function echoNow() { try { return typeof SNS.echoState === 'function' ? SNS.echoState(S) : null; } catch (_) { return null; } }
function wasHeld(b) { return !!(b && (b.held || (typeof SNS.echoKey === 'function' && (S.echoes || {})[SNS.echoKey(b)]))); }
function canEchoBase(b) { if (!hasEcho() || !b || b.cleared || b.test || !wasHeld(b)) return false; try { return !!SNS.canEcho(S, b); } catch (_) { return false; } }
function echoBase() { return (S.worldBases || []).find(canEchoBase) || null; }
function echoSecs(b) { return typeof SNS.echoDuration === 'function' ? SNS.echoDuration(b) : 60; }
function echoLootPct() { return Math.round(((SNS.ECHO_TUNE && SNS.ECHO_TUNE.loot) || 0.45) * 100); }
function echoBar(E) { return `<div class="echo-run small"><span>${ico('bandwidth')} Echo reclaim under way · <b class="er-left">${Math.ceil(E.left)} s left</b></span><div class="rh-bar"><i class="er-bar" style="width:${(100 * E.pct).toFixed(1)}%"></i></div></div>`; }
// the echo's clock moves without a full re-render (structKey changes only when one starts or ends)
function tickEchoUi() {
  const E = echoNow();
  if (!E) return;
  for (const el of document.querySelectorAll('.er-left')) { const t = `${Math.ceil(E.left)} s left`; if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('.er-bar')) el.style.width = (100 * E.pct).toFixed(1) + '%';
  for (const el of document.querySelectorAll('.echo-tag.er-tag')) { const t = `Echo ${Math.ceil(E.left)}s`; if (el.textContent !== t) el.textContent = t; }
}
function bandOf(b) { if (!b || typeof SNS.raidBand !== 'function') return null; try { const r = SNS.raidBand(S, b); return r ? r.band : null; } catch (_) { return null; } }
// with skills and broadcasts when the rules report it (abilityBand), else the autopilot band
function playBandOf(b) { if (!b || typeof SNS.raidBand !== 'function') return null; try { const r = SNS.raidBand(S, b); return r ? (r.abilityBand || r.band) : null; } catch (_) { return null; } }
const playBandKnown = b => { try { return !!(SNS.raidBand(S, b) || {}).abilityBand; } catch (_) { return false; } };
const costSum = c => Object.values(c || {}).reduce((a, v) => a + (v || 0), 0);
function costFrac(c) { let f = 1; for (const [k, v] of Object.entries(c || {})) if (v > 0) f = Math.min(f, (S.res[k] || 0) / v); return f; }
const costPlain = c => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => `${fmt(v)} ${RES_NAME[k] || k}`).join(' · ');
// in the order the tester's fixes went: a seat, the next Dropship, a combat refit, then research
function raidLevers() {
  const out = [];
  let sh = null, shc = null;
  for (const ds of S.dropships || []) { const c = SNS.shipRefitBlock(S, ds) ? null : SNS.dropshipUpgradeCost(ds); if (c && (!shc || costSum(c) < costSum(shc))) { sh = ds; shc = c; } }
  if (sh) out.push({ k: 'seat', name: `${seatUpTxt(sh)} on ${shortShip(sh)}`, verb: seatUpTxt(sh), cost: shc, buy: `data-act="ship_upgrade" data-id="${esc(sh.id)}"`, go: 'data-act="jump_unlock" data-b="hangar"',
    sub: `${sh.name} Lv.${sh.lvl || 1} → ${(sh.lvl || 1) + 1}: ${SNS.shipCap(sh)} → ${SNS.SHIP_SEATS[(sh.lvl || 1) + 1]} seats.` });
  const nc = SNS.newDropshipCost(S);
  if (nc) out.push({ k: 'ship', name: `Build Dropship ${(S.dropships || []).length + 1}`, verb: 'Build', cost: nc, buy: 'data-act="buy_dropship"', go: 'data-act="jump_unlock" data-b="hangar"', sub: 'One more squad in every raid.' });
  const wsOk = typeof SNS.systemOpen === 'function' ? !!SNS.systemOpen(S, 'workshop') : SNS.isHomeBuilt(S, 'hangar');
  if (wsOk && SNS.WORKSHOP_BY_ID && SNS.WORKSHOP_BY_ID.rifling) {
    const id = SNS.workshopCost(S, 'rifling', 1) <= SNS.workshopCost(S, 'lamina', 1) ? 'rifling' : 'lamina', w = SNS.WORKSHOP_BY_ID[id];
    out.push({ k: 'refit', name: `${w.name} +1`, verb: 'Refit', cost: { salvage: SNS.workshopCost(S, id, 1) }, buy: `data-act="lever_refit" data-id="${id}"`, go: 'data-act="screen" data-s="workshop"', sub: `+${Math.round(w.per * 100)}% ${w.text} for every squad.` });
  }
  if (SNS.isHomeBuilt(S, 'lab') && labIdle()) {
    const r = SNS.RESEARCH.filter(x => canResearch(x.id)).sort((a, b) => SNS.researchCost(S, a.id) - SNS.researchCost(S, b.id))[0];
    if (r) out.push({ k: 'research', name: `Research ${r.name}`, verb: 'Research', cost: { data: SNS.researchCost(S, r.id) }, buy: 'data-act="screen" data-s="research"', go: 'data-act="screen" data-s="research"', sub: 'The lab is idle.' });
  }
  return out;
}
// first affordable lever in that order, else the one nearest to affordable
function bestLever(skip) {
  const L = raidLevers().filter(l => !(skip || []).includes(l.k));
  return L.find(l => SNS.canAfford(S, l.cost)) || L.slice().sort((a, b) => costFrac(b.cost) - costFrac(a.cost))[0] || null;
}
function beatableBase() {
  if (typeof SNS.raidBand !== 'function') return null;
  for (const x of S.worldBases || []) {
    if (x.cleared) continue;
    let r = null; try { r = SNS.raidBand(S, x); } catch (_) {}
    const band = r && (r.abilityBand || r.band);
    if (band === 'below' || band === 'even') return x;
  }
  return null;
}
// The automation that spends while you are away (the report does not yet say how much each spent)
function autoSpenders() {
  const W = S.workshop || {}, out = [];
  if (W.autofeed) out.push('Auto-Feeder fuel');
  if (Object.keys(W).some(k => /sched/i.test(k) && W[k] > 0)) out.push('Lab Scheduler research');
  if (S.autoRefit) out.push('Auto-Refit troops');
  if (W.servos) out.push('Workshop servos');
  return out.length ? out.join(', ') : 'Pipeline fuel, research, troops and refits';
}
// Early Alloy (RIG_TUNE.harv, rules 6 Dec 2026): past the first `from` Haulers the next one costs at least `floor` seconds
// of Alloy income. Said only while that floor is what sets the price (the old curve can still be higher).
function haulerPriceNote() {
  const T = SNS.RIG_TUNE && SNS.RIG_TUNE.harv, have = (S.rigs && S.rigs.harv) || 0;
  if (!T || !(T.floor > 0) || have < (T.from || 0)) return '';
  return SNS.rigCost(S, 'harv', 1).alloy > Math.ceil(T.base * Math.pow(T.g, have)) ? `Priced at ${T.floor} s of your Alloy income (past the first ${T.from} Haulers).` : '';
}
// ---------------------------------------------------------------- Standing Orders (rules, 6 Dec 2026)
// One decision for a long absence, set from Command or the away digest. It takes hold only after ORDER_TUNE.after (1 h)
// away; while you play nothing changes. Locked orders still show, with what opens them.
const ORDER_ICO = { none: 'base', research: 'data', expedition: 'route', fortify: 'garrison', stockpile: 'supply' };
function orderLockWhy(id) {
  if (id === 'research') return 'build the Research Spire first';
  if (id === 'expedition') return `needs Expeditions, which ${gateText('exped', 'open')}`;
  if (id === 'fortify') return 'opens once STATIC has you on its radar (after your first raid win)';
  return '';
}
function standingOrderHtml(mode) {
  if (!SNS.STANDING_ORDERS || typeof SNS.setStandingOrder !== 'function') return '';
  const cur = SNS.STANDING_ORDERS[S.standingOrder] ? S.standingOrder : 'none', T = SNS.ORDER_TUNE || {};
  const ids = SNS.STANDING_ORDER_IDS || Object.keys(SNS.STANDING_ORDERS), isOpen = id => typeof SNS.standingOrderOpen !== 'function' || SNS.standingOrderOpen(S, id);
  const opts = ids.map(id => {
    const O = SNS.STANDING_ORDERS[id], open = isOpen(id);
    return `<button class="so-opt${cur === id ? ' on' : ''}" data-act="set_order" data-id="${id}" aria-pressed="${cur === id}" ${open ? '' : 'disabled'} title="${esc(open ? O.text : `${O.name}: ${orderLockWhy(id)}.`)}">${ico(open ? ORDER_ICO[id] || 'cyan' : 'lock')}<span>${esc(id === 'none' ? 'None' : O.name)}</span></button>`;
  }).join('');
  const O = SNS.STANDING_ORDERS[cur], hrs = Math.round((T.after || 3600) / 3600);
  const locked = ids.filter(id => !isOpen(id)).map(id => `${SNS.STANDING_ORDERS[id].name}: ${orderLockWhy(id)}`);
  return `<div class="so-pick" data-mode="${mode}">
    <div class="so-opts">${opts}</div>
    <div class="small so-desc"><b>${esc(O.name)}.</b> ${esc(O.text)}</div>
    <div class="small mute so-note">An order takes hold only after the first ${hrs} h away: a shorter absence, and everything while you play, runs as usual.</div>
    ${locked.length ? `<div class="small mute so-lock">${locked.map(t => `<span>${ico('lock')}${esc(t)}</span>`).join('')}</div>` : ''}
  </div>`;
}
// What the order did on this absence (rep.order), for the away digest's highlights
function orderAwayLine(O) {
  if (!O || !O.id || O.id === 'none') return null;
  const h = sec => sec >= 3600 ? `${+(sec / 3600).toFixed(sec < 36000 ? 1 : 0)} h` : sec >= 60 ? `${Math.round(sec / 60)} min` : `${Math.max(1, Math.round(sec))} s`, first = h(O.after || 3600);
  if (!O.active) return `Set, but you were back within the first ${first}, so it never took hold.`;
  const held = `Held for ${h(O.heldSecs || 0)} after the first ${first}`;
  const pl = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
  if (O.id === 'research') return `${held}: research ran 25% faster${O.started ? ` and the lab started ${pl(O.started, 'project')} on its own` : ''}.`;
  if (O.id === 'expedition') return `${held}: ${O.longRuns ? `${pl(O.longRuns, 'run')} went long (8 h)` : 'no crew was out to go long'}${O.longHome ? ` · ${pl(O.longHome, 'long run')} came home` : ''}.`;
  if (O.id === 'fortify') {
    const hh = O.heatHeld || 0, heat = hh >= 1 ? ` (${hh >= 100 ? `${+(hh / 100).toFixed(1)} sieges'` : `${Math.round(hh)}% of a siege's`} worth of heat held back)` : '';
    return `${held}: STATIC's ledger filled half as fast${heat}${O.fortified ? ` · ${pl(O.fortified, 'siege')} met turrets dealing +25% damage` : ''}.`;
  }
  if (O.id === 'stockpile') return `${held}: from then on nothing was spent${O.tailBonusSecs > 0 ? `, and the long tail counted at ${Math.round(((SNS.ORDER_TUNE && SNS.ORDER_TUNE.stockpile && SNS.ORDER_TUNE.stockpile.tail) || 0.4) * 100)}% (+${h(O.tailBonusSecs)} credited)` : ''}.`;
  return `${held}.`;
}
// Static Residue merged into Salvage (rules, 6 Dec 2026): an old save's banked Residue became chamber fill on load
// (S.residueMoved = { units, fill, chamber }). Said once: in the away digest when one opens, else on its own card.
function residueMovedText() {
  const m = S.residueMoved || {}, C = SNS.CHAMBERS && SNS.CHAMBERS[m.chamber];
  return `Your ${fmt(m.units || 0)} Static Residue became ${fmt(m.fill || 0)} fill in the ${C ? C.name : 'focused chamber'}. Raid wreckage now fills the focused chamber by itself, scrapped hardware pays Salvage, and the Calibration Still sells fill for Salvage.`;
}
function residueMovedNotice() {
  if (!S || !S.residueMoved) return;
  const txt = residueMovedText();
  delete S.residueMoved; save();
  if ($('modal').innerHTML.trim()) { toast(txt); return; }   // the welcome card or another dialog is up
  modal(`<h2>${ico('chamber')} Static Residue retired</h2><p class="small" style="margin:6px 0 10px">${esc(txt)}</p>
    <div class="row" style="gap:8px;justify-content:flex-end">${SNS.chambersOpen(S) ? '<button class="btn" data-act="screen" data-s="pipeline" data-ptab="calib" data-keep="1" data-close="1">Open the Chambers</button>' : ''}<button class="btn primary" data-act="closemodal">Got it</button></div>`, 'notice-box');
}
function awayReport(rep, title, extra = {}) {
  const b = rep.before, a = rep.after, gross = extra.gross || {}, s0 = extra.snap || {}, s1 = awaySnap();
  const hours = rep.seconds / 3600;
  const d = k => (a.res[k] || 0) - (b.res[k] || 0);
  const life = k => s0.life ? ((S.life || {})[k] || 0) - (s0.life[k] || 0) : 0;
  // earned vs spent per currency: gross flows tallied during the offline run (net alone hides what automation spent)
  const RES = ['alloy', 'power', 'data', 'salvage', 'isotopes', 'keys'];   // Static Residue merged into Salvage (6 Dec 2026)
  const rows = RES.map(k => ({ k, g: gross[k] || { in: Math.max(0, d(k)), out: Math.max(0, -d(k)) } }))
    .filter(r => r.g.in >= 0.5 || r.g.out >= 0.5 || r.k === 'alloy' || r.k === 'power');
  const flow = `<div class="card s-alloy away-flow">${head('alloy', 'Earned and spent', hours >= 1 ? `${hours < 100 ? +hours.toFixed(hours < 10 ? 1 : 0) : fmt(hours)} h` : fmtT(rep.seconds))}
    <div class="af-row af-h"><span></span><span>Earned</span><span>Spent</span><span>Net</span></div>
    ${rows.map(({ k, g }) => { const net = g.in - g.out; return `<div class="af-row"><span>${rc(k, RES_NAME[k])}</span><b class="good">+${fmt(g.in)}</b><b class="${g.out >= 0.5 ? 'warn' : 'mute'}">${g.out >= 0.5 ? '−' + fmt(g.out) : '·'}</b><b class="${net < 0 ? 'warn' : ''}">${net < 0 ? '−' : '+'}${fmt(Math.abs(net))}</b></div>`; }).join('')}
    ${rows.some(({ g }) => g.out >= 0.5) ? `<div class="small mute af-note">Spent by your automation while you were away: ${autoSpenders()}.</div>` : ''}
  </div>`;
  // highlights from every system that moved
  const hl = [];
  const ups = b.engines ? Object.keys(a.engines).filter(id => a.engines[id] > (b.engines[id] || 0)) : [];
  if (ups.length) hl.push(['pipe', 'Pipeline', ups.map(id => `${SNS.BASE_ENGINES[id].name} Lv.${b.engines[id]}→${a.engines[id]}`).join(' · ')]);
  if (life('trained') > 0) {
    const paid = costStr({ alloy: Math.max(0, life('trainAlloy')), power: Math.max(0, life('trainPower')) });
    hl.push(['scrapper', 'Barracks', `${fmt(life('trained'))} troop${life('trained') === 1 ? '' : 's'} trained${S.autoRefit ? ' by Auto-Refit' : ''}${paid ? ` · paid ${paid}` : ''}`]);
  }
  if (s0.life && s1.research > (s0.research || 0)) hl.push(['data', 'Research', `${fmt(s1.research - s0.research)} project level${s1.research - s0.research === 1 ? '' : 's'} finished`]);
  if (life('refits') > 0) hl.push(['salvage', 'Workshop', `${fmt(life('refits'))} refit level${life('refits') === 1 ? '' : 's'} bought by automation`]);
  if (life('recon') > 0) hl.push(['recon', 'Recon', `${fmt(life('recon'))} flight${life('recon') === 1 ? '' : 's'} came back`]);
  const so = rep.sorties || {};
  // 6 Dec 2026: a sortie is a fight now. A lost one falls back with scrap (some Salvage), so the loot is the trip's total
  // and the odds read as the autopilot's win rate there.
  if (so.won || so.lost) {
    const where = esc(so.region || 'Kerros'), loot = Object.entries(so.loot || {}).filter(([, v]) => v > 0).map(([k, v]) => `+${fmt(v)} ${RES_NAME[k] || k}`).join(', ');
    hl.push(['strike', 'Sorties', [
      so.won ? `${so.won} STATIC convoy${so.won === 1 ? '' : 's'} hit near ${where}` : '',
      so.lost ? `${so.lost} sortie${so.lost === 1 ? '' : 's'}${so.won ? '' : ` near ${where}`} fell back with scrap${so.won ? '' : ' only'}` : '',
      loot,
      so.lost && so.odds != null && isFinite(so.odds) ? (so.odds < 0.05 ? 'your squads almost never win there on autopilot yet' : `your squads win about ${Math.round(so.odds * 100)}% there on autopilot`) : ''].filter(Boolean).join(' · ')]);
  }
  const subUps = s0.subs ? Object.keys(s1.subs).filter(k => s1.subs[k] > (s0.subs[k] || 0)) : [];
  if (subUps.length) hl.push(['sub', 'Subroutines', subUps.map(k => `${SNS.SUBS[k]?.name || k} Lv.${s1.subs[k]}`).join(' · ')]);
  const chUps = s0.chambers ? Object.keys(s1.chambers).filter(k => s1.chambers[k] > (s0.chambers[k] || 0)) : [];
  if (chUps.length) hl.push(['chamber', 'Calibration', `${chUps.length} chamber${chUps.length === 1 ? '' : 's'} levelled up`]);
  if (s0.life && s1.ranks > (s0.ranks || 0)) hl.push(['leaf', 'Dome', `${fmt(s1.ranks - s0.ranks)} strain level${s1.ranks - s0.ranks === 1 ? '' : 's'}${life('harvests') ? ` from ${fmt(life('harvests'))} harvest${life('harvests') === 1 ? '' : 's'}` : ''}`]);
  if (life('expeditions') > 0) hl.push(['route', 'Expeditions', `${fmt(life('expeditions'))} crew${life('expeditions') === 1 ? '' : 's'} back from the relay roads`]);
  if (s1.rel && s0.rel) {
    const moved = SNS.DIPLO_FIDS.filter(f => s1.rel[f] !== s0.rel[f]).map(f => `${SNS.FACTION_SHORT?.[f] || f} ${s1.rel[f] - s0.rel[f] > 0 ? '+' : ''}${s1.rel[f] - s0.rel[f]}`);
    if (moved.length) hl.push(['route', 'Star Chart', `Relation ${moved.join(' · ')}`]);
  }
  if (extra.lore?.length) hl.push(['help', 'Memories', `Recovered: ${extra.lore.map(esc).join(', ')}`]);
  if (S.residueMoved) { hl.unshift(['chamber', 'Static Residue retired', esc(residueMovedText())]); delete S.residueMoved; }
  // Standing Order: what it did this time (a real absence only; Overclock runs no order)
  const realAway = extra.away != null, ordLine = realAway ? orderAwayLine(rep.order) : null;
  if (realAway && SNS.onStaticRadar(S) && (rep.seconds || 0) >= 120) {
    hl.push(['turret', 'Perimeter Defence', 'Automated turrets kept STATIC scouts off the apron (offline defence trickle pays about a third less Salvage than defending live).']);
  }
  if (ordLine) hl.unshift(['time', `Standing Order · ${rep.order.name}`, esc(ordLine)]);
  const hlCard = `<div class="card s-good away-hl">${head('good', 'While you were gone', `${hl.length} system${hl.length === 1 ? '' : 's'}`)}
    ${hl.length ? hl.map(([ic, n, t]) => `<div class="ah-row">${tok(ic, 'sm')}<div><b>${esc(n)}</b><span>${t}</span></div></div>`).join('') : '<div class="small mute">Only the base kept earning: every other system was waiting on you.</div>'}</div>`;
  // what stalled, and why
  const st = [], next = [];
  const c = SNS.ctx(S);
  // a siege is an ongoing cost, not a pending attack: say so, and what it has taken (the rules' running count)
  if (S.siege && S.siege.postedT >= S.t - rep.seconds - 1) st.push(`<b>Under siege:</b> STATIC camped outside <b>${esc(S.siege.name)}</b> and is jamming a quarter of its output. It stays until you act.`);
  else if (S.siege && S.siege.surfaced) st.push(`<b>Still under siege:</b> <b>${esc(S.siege.name)}</b> runs at 75% until you act. Lost so far: ${esc(siegeAmounts(siegeLost()))}.`);
  if (extra.capped) st.push(`Progress stopped after ${extra.capHours} h: that is the offline limit.`);
  if (rep.tailSecs > 0) st.push(`Only the first ${fmtT(rep.fullSecs || 0)} counted in full: ${offlineRuleText()}`);
  if (SNS.isHomeBuilt(S, 'lab') && labIdle() && SNS.RESEARCH.some(r => canResearch(r.id))) st.push(s1.research > (s0.research || 0) ? 'The research queue ran dry: a thread is idle now.' : 'Research sat idle the whole time: nothing was queued.');
  const fl = SNS.fleetRefitCost(S, c);
  // r3: the real block. The rules may say (fl.reason / rep.refitReason: 'bandwidth' | 'cost'); otherwise a full
  // Bandwidth cap is the block before cost is ("could not afford" with 139M Alloy banked misled a tester)
  if (fl.missing > 0 && !S.queue.length) {
    const seats = `${fl.missing} troop seat${fl.missing === 1 ? '' : 's'}`, bw = fl.bandwidth || bandwidthInfo();
    const why = 'reason' in fl ? fl.reason : (bw && bw.free < 1 ? 'bandwidth' : missingResources(fl.cost).length ? 'cost' : '');
    if (!S.autoRefit) st.push(`${seats} empty: Auto-Refit is off.`);
    else if (why === 'bandwidth') st.push(`${seats} still empty: Bandwidth is full${bw ? ` (${fmt(bw.used)}/${fmt(bw.cap)})` : ''}. Research Command Bandwidth to crew them.`);
    else if (why === 'cost') st.push(`${seats} still empty: Auto-Refit could not afford ${missingResources(fl.cost).join(' and ') || 'them'}.`);
    // reason null: nothing blocks them, Auto-Refit fills them next
  }
  // 1-3 next steps, decisions first: a siege, a raid the squads now win, then the long tasks left idle
  if (S.siege) next.push(['Deal with the siege', 'data-act="siege_review"']);
  const eb = echoNow() ? null : echoBase(), win = eb ? null : beatableBase();
  if (eb) next.push([`Echo reclaim ${eb.name} · ${echoSecs(eb)} s`, `data-act="echo_start" data-id="${esc(eb.id)}"`]);
  else if (win) next.push([`Raid ${win.name} · Mk.${win.tier}`, `data-act="goal_base" data-id="${esc(win.id)}"`]);
  const E = S.exped;
  if (SNS.expedOpen(S) && E && typeof SNS.expedSlots === 'function' && E.runs.length < SNS.expedSlots(S)) next.push([life('expeditions') > 0 ? 'Relaunch expedition' : 'Send an expedition', 'data-act="screen" data-s="exped"']);
  if (SNS.isHomeBuilt(S, 'lab') && labIdle() && SNS.RESEARCH.some(r => canResearch(r.id) && S.res.data >= SNS.researchCost(S, r.id))) next.push(['Queue research', 'data-act="screen" data-s="research"']);
  if (domeAlert()) next.push(['Spend Biomass in the Dome', 'data-act="screen" data-s="dome"']);
  if (fl.missing > 0 && !S.queue.length) next.push([S.autoRefit ? 'Refill the squads' : 'Turn on Auto-Refit', S.autoRefit || !SNS.autoRefitUnlocked(S) ? 'data-act="jump_unlock" data-b="barracks"' : 'data-act="auto_refit"']);
  const g = !SNS.STAGES[S.stage] ? nextGoal() : null;
  if (g && !g.siege && !win && !eb) { const m = /data-act="[^"]+"(?: data-[a-z]+="[^"]*")*/.exec(g.btn); if (m && !/collect_pod/.test(m[0])) next.push([g.label, m[0]]); }
  // every Next up button closes the report first, then lands on its target
  const nextHtml = next.slice(0, 3).map(([l, at], i) => `<button class="btn ${i === 0 ? 'primary' : ''}" ${at} data-close="1">${esc(l)}</button>`).join('');
  const pods = podsWaiting();
  const podChip = pods ? `<button class="away-pod" data-act="away_pod">${ico('drone')} ${pods} Supply Pod${pods === 1 ? '' : 's'} waiting · Claim</button>` : '';
  // a long absence reads bigger than a short one
  const tier = hours >= 6 ? 3 : hours >= 2 ? 2 : 1;
  const nextTop = true;   // Next up sits under the heading on every size, where the eye and the thumb start
  const away = extra.away || rep.seconds, capS = SNS.offlineCapHours(S) * 3600;
  const fullS = (typeof SNS.offlineFullHours === 'function' ? SNS.offlineFullHours(S) : SNS.offlineCapHours(S)) * 3600;
  const hh = sec => { const h = sec / 3600; return h >= 1 ? `${+h.toFixed(h < 10 ? 1 : 0)} h` : fmtT(sec); };
  const tailPct = Math.round((rep.tailRate != null ? rep.tailRate : SNS.OFFLINE_TUNE?.tail ?? 0.25) * 100);
  const credLine = rep.tailSecs > 0 || away > capS
    ? `${hh(away)} away · ${hh(rep.credited != null ? rep.credited : rep.seconds)} credited (${hh(rep.fullSecs || 0)} full + ${hh(rep.tailSecs || 0)} at ${tailPct}%)`
    : `${esc(title)} · all of it credited`;
  const fullMark = fullS < capS ? (fullS / capS * 100).toFixed(1) : null;
  modal(`
    <div class="away-hero t${tier}">
      <button class="ah-x" data-act="closemodal" aria-label="Close the report" title="Close (Esc)">×</button>
      <div class="ah-kick">${tier === 3 ? 'LONG ABSENCE' : tier === 2 ? 'SIGNAL HELD THE LINE' : 'WELCOME BACK'}</div>
      <div class="ah-time">${away >= 3600 ? `${Math.floor(away / 3600)}h ${String(Math.floor(away % 3600 / 60)).padStart(2, '0')}m` : fmtT(away)}</div>
      <div class="ah-sub">${credLine}</div>
      <div class="ah-bar" role="img" aria-label="Offline time: full rate to ${hh(fullS)}${fullMark ? `, ${tailPct}% to ${hh(capS)}` : ''}"><i style="width:${Math.min(100, away / capS * 100).toFixed(1)}%"></i>${fullMark ? `<b class="ah-tick" style="left:${fullMark}%"></b>` : ''}</div>
      <div class="ah-scale"><span>Full rate to ${hh(fullS)}</span>${fullMark ? `<span>${tailPct}% to ${hh(capS)}</span>` : ''}</div>
      ${podChip}
    </div>
    ${nextTop && nextHtml ? `<div class="away-next an-top"><span class="small mute">Next up</span><div class="an-btns">${nextHtml}</div></div>` : ''}
    <div class="away-grid">${flow}${hlCard}</div>
    ${st.length ? `<div class="card s-threat away-stall">${head('threat', 'Stalled', `${st.length}`)}${st.map(x => `<div class="small" style="margin:3px 0">${x}</div>`).join('')}</div>` : ''}
    ${realAway && standingOrderHtml('away') ? `<div class="card s-cyan away-order">${head('time', 'Standing Order', 'for your next absence')}${caretStandingAside()}${standingOrderHtml('away')}</div>` : ''}
    <div class="away-next">${nextHtml && !nextTop ? `<span class="small mute">Next up</span><div class="an-btns">${nextHtml}</div>` : ''}
      <button class="btn${nextHtml ? '' : ' primary'}" data-act="closemodal" style="width:100%">Back to the console</button></div>`, 'away-box');
  if (S.siege) lastSiegePosted = S.siege.postedT;
}
function triggerFxFlash() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = $('fxflash');
  if (!el) return;
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
}
// r4 (7 Dec 2026): every win gets a letter, so a costly win reads differently from a clean one (r3 veteran: "a 50/56-lost
// Frostbite win looks the same as a 0-lost Smelter win apart from one number"). Losses set it: the rules' clean-win line
// (VET_TUNE.clean, the +15% loot and a star) is A, up to 35% is B, more is C. S is a clean win that also stopped the
// Quota response (or met none) and finished inside 1:15, the latest STATIC's reinforcements start (REINFORCE_TUNE.after).
// A rules objective the summary lists (sum.objectives: [{ name, done }]) joins S's checks. Read only, no rule changes.
const GRADE_TUNE = { b: 0.35, fast: 75 };
const GRADE_WORD = { S: 'Flawless', A: 'Clean win', B: 'Solid win', C: 'Costly win' };
function raidGrade(sum, R) {
  if (!sum || !sum.won || sum.active) return null;
  const tl = squadTally(R), cl = sum.clean && sum.clean.landed ? sum.clean : null;
  const landed = cl ? cl.landed : tl.home + tl.lost, lost = cl ? cl.lost : tl.lost;
  if (!landed) return null;
  const pct = lost / landed, cleanMax = (cl && cl.max) || (SNS.VET_TUNE && SNS.VET_TUNE.clean) || 0.15;
  const fastS = (SNS.REINFORCE_TUNE && SNS.REINFORCE_TUNE.after) || GRADE_TUNE.fast, el = sum.elapsed || 0, fast = el <= fastS;
  const rsp = sum.response, respOk = !rsp || !!rsp.stopped || !rsp.printed;
  const objs = Array.isArray(sum.objectives) ? sum.objectives.filter(o => o && o.name && !o.required) : [];
  const objOk = objs.every(o => o.done);
  const clean = pct <= cleanMax + 1e-9;
  const letter = clean ? (fast && respOk && objOk ? 'S' : 'A') : pct <= GRADE_TUNE.b + 1e-9 ? 'B' : 'C';
  const mm = t => `${Math.floor(t / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`, P = v => Math.round(v * 100) + '%';
  const fewer = share => Math.max(1, Math.ceil(lost - share * landed - 1e-9));
  const checks = [{ ok: clean, text: `${lost} of ${landed} lost (${P(pct)})`, tip: `A clean win loses ${P(cleanMax)} or fewer of the troopers who landed` }];
  if (rsp) checks.push({ ok: respOk, text: rsp.stopped ? 'Response stopped' : rsp.printed ? 'Response printed' : 'Response held', tip: 'The Reprint Bay broken before its response team printed' });
  for (const o of objs) checks.push({ ok: !!o.done, text: o.name, tip: o.tip || o.name });
  checks.push({ ok: fast, text: `${mm(el)}${fast ? '' : ` (S: ${mm(fastS)})`}`, tip: `A win inside ${mm(fastS)}, before STATIC's reinforcements come at the latest` });
  const cleanPay = SNS.VET_TUNE && !sum.reclaimId ? ` It pays +${Math.round((SNS.VET_TUNE.loot || 0.15) * 100)}% loot and a veteran star.` : '';
  const sMiss = [!respOk && 'stop the response team before it prints', ...objs.filter(o => !o.done).map(o => o.name.toLowerCase()), !fast && `win inside ${mm(fastS)}`].filter(Boolean);
  const up = letter === 'C' ? `B needs ${P(GRADE_TUNE.b)} or fewer lost: ${fewer(GRADE_TUNE.b)} fewer trooper${fewer(GRADE_TUNE.b) === 1 ? '' : 's'}.`
    : letter === 'B' ? `A is a clean win, ${P(cleanMax)} or fewer lost: ${fewer(cleanMax)} fewer trooper${fewer(cleanMax) === 1 ? '' : 's'}.${cleanPay}`
    : letter === 'A' ? `S also needs you to ${sMiss.join(' and ')}.` : 'Top grade: clean, fast and nothing printed.';
  return { letter, word: GRADE_WORD[letter], checks, up };
}
function gradeHtml(G) {
  if (!G) return '';
  return `<div class="rs-grade g-${G.letter}">
    <div class="rg-letter" role="img" aria-label="Grade ${G.letter}">${G.letter}</div>
    <div class="rg-main"><b class="rg-word">${esc(G.word)}</b>
      <div class="rg-checks">${G.checks.map(c => `<span class="${c.ok ? 'ok' : 'no'}" title="${esc(c.tip)}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</span>`).join('')}</div>
      <div class="rg-up">${esc(G.up)}</div>
    </div>
  </div>`;
}
// The rules' shares as the screens say them (sim RAID_LOOT_TUNE and BROADCAST_TUNE, 7 Dec 2026): lootPct('pullOut') -> '35%'
function lootPct(k) { const T = SNS.RAID_LOOT_TUNE; return `${Math.round(((T && T[k] != null) ? T[k] : 1) * 100)}%`; }
function lootMins() { const T = SNS.RAID_LOOT_TUNE; return Math.round(((T && T.recentSecs) || 600) / 60); }
function bcPct(k) { const T = SNS.BROADCAST_TUNE; return `${Math.round(((T && T[k] != null) ? T[k] : 1) * 100)}%`; }
// The raid loot rules on the result card and the pull-out card (sim RAID_LOOT_TUNE, 7 Dec 2026), each line only where it
// applies: a pull-out keeps a share and no Beryl (and what it leaves behind), structures broken before any squad
// landed pay a share, and a base raided in the last few minutes pays a share. Feature-detected: an older sim says nothing.
function lootRulesHtml(sum) {
  const T = SNS.RAID_LOOT_TUNE, out = [], pct = v => `${Math.round(v * 100)}%`;
  if (!T || !sum || sum.test || sum.lost) return '';
  const C = sum.cuts || {}, PO = sum.pullOut, past = !sum.active;
  const resList = o => ['alloy', 'power', 'data', 'salvage', 'keys'].filter(k => (o[k] || 0) > 0).map(k => `${fmt(o[k])} ${RES_NAME[k]}`).join(' · ');
  if (PO) {
    const left = resList(PO.left || {});
    out.push(`<div class="small rs-cut left">${ico('threat')}<span>${!past ? `<b>Pull out now and you keep ${pct(PO.keep)} of the loot</b> and no Beryl${left ? `: ${left} stay behind` : ''}. Win the raid to keep it all.`
      : `<b>${sum.timeout ? 'Out of time' : 'Pulled out'} · kept ${pct(PO.keep)} of the loot</b> and no Beryl${left ? `. Left behind: ${left}` : ''}. Win the raid to keep it all.`}</span></div>`);
  }
  if (C.orbit && C.orbit.n) out.push(`<div class="small rs-cut">${ico('strike')}<span>${C.orbit.n} structure${C.orbit.n === 1 ? '' : 's'} broken before any squad landed ${past ? 'paid' : 'pay'} ${pct(C.orbit.share)} of ${C.orbit.n === 1 ? 'its' : 'their'} loot.</span></div>`);
  if (C.recent) out.push(`<div class="small rs-cut">${ico('time')}<span>Raided ${(C.recent.ago || 0) < 60 ? 'under a minute' : `${Math.round(C.recent.ago / 60)} min`} before: this raid ${past ? 'paid' : 'pays'} ${pct(C.recent.share)} of its loot. A base raided in the last ${Math.round(T.recentSecs / 60)} minutes pays ${pct(T.recent)}.</span></div>`);
  return out.join('');
}
// After a pull-out (sim RAID_LOOT_TUNE.pullOut): the toast that says what came home and what stayed behind
function pullOutText(fin) {
  const PO = fin.pullOut, keys = (PO.left && PO.left.keys) || 0;
  const got = ['alloy', 'power', 'data', 'salvage'].filter(k => (fin.gained[k] || 0) > 0).map(k => `+${fmt(fin.gained[k])} ${RES_NAME[k]}`).join(' · ');
  return `Pulled out of ${fin.name} · kept ${Math.round(PO.keep * 100)}% of the loot${got ? `: ${got}` : ''}${keys ? ` · ${keys} Beryl${keys === 1 ? '' : 's'} left behind` : ''}.`;
}
function showRaidResultModal(sum) {
  if (!sum.active && sum.won) triggerFxFlash();
  if (!sum.active && typeof SFX !== 'undefined') SFX.play(sum.won ? 'result_win' : 'result_lose');   // skipped inside 4 s of the victory/defeat motif
  // Score screen shown while still at the STATIC base. "Return to Base" is what actually heads home.
  // the core that fell by its own name (7 Dec 2026, playtests: "QUOTA CORE OVERWRITTEN" at the Null Terminus)
  const coreNm = String((((S.raid && S.raid.buildings) || []).find(b => b.isCore) || {}).name || 'Quota Core');
  const title = sum.active ? 'PULL OUT NOW?' : sum.won ? (sum.reclaimId ? 'OUTPOST RECLAIMED' : sum.razed ? `${esc(coreNm.toUpperCase())} DESTROYED` : `${esc(coreNm.toUpperCase())} OVERWRITTEN`) : sum.timeout ? 'THE CLOCK RAN OUT' : sum.extracted ? 'SQUADS PULLED OUT' : 'SQUADS WIPED OUT';
  const kind = sum.won ? 'good' : sum.extracted ? 'cyan' : 'threat';
  const lootRows = Object.entries(sum.gained).filter(([, v]) => v > 0);
  const ints = Object.entries(sum.intercepts || {}).filter(([, v]) => v > 0);
  const big = sum.won
    ? (sum.reclaimId ? `${esc(sum.name)} is returning to SIGNAL control`
      : sum.razed ? `${esc(sum.name)} withers · ${sum.witheredCount || 0} structure${sum.witheredCount === 1 ? '' : 's'} died with its heart`
      : sum.planetId ? `${esc(sum.name)} runs SIGNAL's code now · ${sum.convertedCount} structure${sum.convertedCount === 1 ? '' : 's'} changed sides`
      : `${esc(sum.name)} is online as a Signal Node · ${sum.convertedCount} structure${sum.convertedCount === 1 ? '' : 's'} changed sides`)
    : `${sum.destroyedCount} / ${sum.totalBuildings} structures destroyed`;
  const tone = sum.won ? 'won' : sum.extracted ? 'out' : 'lost';
  const el = sum.elapsed || 0, mmss = `${Math.floor(el / 60)}:${String(el % 60).padStart(2, '0')}`;
  const instant = !!sum.active || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stat = (v, l, c, still) => `<div class="rs-stat"><b class="num"${instant || still ? '' : ` data-count="${v}"`} ${c ? `style="color:${c}"` : ''}>${instant || still ? fmt(v) : '0'}</b><span>${l}</span></div>`;
  const sim = !!sum.test;
  const intsHtml = ints.length ? ints.map(([k, v]) => `<span class="chip">${ico('sub')} ${esc(SNS.INTERCEPTS[k] ? SNS.INTERCEPTS[k].name : k)} ×${v}</span>`).join('') : '';
  const tl = squadTally(S.raid);
  const tallyTxt = `${tl.home} ${sum.active ? 'on the ground' : 'came home'} · ${tl.lost} lost${tl.idleShips ? ` · ${tl.idle} never launched` : ''}`;
  // a lost raid's card leads with why it went wrong, right under the four numbers (20 Dec 2026): it stood last, under
  // Loot and the squad tally, which on a sideways phone is two screens down, behind the Return to Base bar
  const why = !sum.won && !sum.active && !sim && S.raid && (sum.lost || sum.timeout || tl.lost > 0) ? defeatHtml(S.raid, sum) : '';
  // the Quota response, as it went (sum.response = { f, printed, stopped, pending })
  const rsp = !sim && sum.response;
  const respTxt = !rsp ? '' : rsp.stopped ? 'Quota response stopped: the Reprint Bay fell before it printed.'
    : rsp.printed ? `Quota response: ${rsp.printed} response team${rsp.printed === 1 ? '' : 's'} printed, sized to your fleet.`
    : rsp.pending ? 'Quota response: a response team was about to print.' : '';
  // the rules' batch 4 (6 Dec 2026), feature-detected: the clean-win bonus (sum.clean, null unless won), the stars this
  // raid moves (sum.vetChanges), and the first raid's catch-up (sum.lessonEase) when no defeat card says it
  const VT = SNS.VET_TUNE || {}, cl = !sim && sum.clean, clPct = Math.round((VT.loot || 0.15) * 100);
  const clLoss = cl && cl.landed ? `${cl.lost} of ${cl.landed} trooper${cl.landed === 1 ? '' : 's'} lost` : '';
  // r4: the grade card says what a clean win needs; the loot keeps the line only when the bonus was paid
  const cleanTxt = !clLoss || !cl.ok ? '' : `<div class="small rs-clean ok">${ico('good')}<span><b>Clean win${sum.reclaimId ? '' : ` +${clPct}% loot`}</b> · ${clLoss}</span></div>`;
  const grade = gradeHtml(raidGrade(sum, S.raid));
  // beta.20: the raid rating card: the three marks, the score, which are new on this base, what the first-time marks pay and the loot step
  const rt = !sim && sum.rating, rtAll = rt && rt.n === 3;
  const ratingTxt = !rt ? '' : `<div class="rs-rating${rtAll ? ' all' : ''}">
    <div class="rr-head"><b>Raid rating</b>${markPips(rt.marks, null)}<span class="mute">${Math.round(rt.pct * 100)}% destroyed · ${fmt(rt.score)} pts</span></div>
    <ul class="rr-marks">${MARK_NAMES.map((n, i) => `<li class="${rt.marks[i] ? 'on' : ''}">${rt.marks[i] ? '✔' : '○'} ${esc(n)}${rt.marks[i] && rt.isNew && rt.isNew[i] ? ' <b class="gd">new</b>' : ''}</li>`).join('')}</ul>
    ${sum.active ? '' : `<div class="small">${rt.lootMul > 1 ? `Loot ×${rt.lootMul} for ${rt.n} marks. ` : ''}${rt.newMarks ? `First time on ${esc(sum.name)}: <b>+${fmt(rt.bonus.alloy)} Alloy · +${fmt(rt.bonus.data)} Data</b>. ` : ''}${sum.baseMarks != null ? `Held on this base: ${sum.baseMarks} of 3.` : ''}</div>`}
  </div>`;
  const vch = !sim && Array.isArray(sum.vetChanges) ? sum.vetChanges.filter(v => v && v.to !== v.from) : [];
  const vetTxt = vch.length && typeof SNS.shipVet === 'function' ? `<div class="rs-vet">${vch.map(v => {
    const nm = String(v.name || 'Dropship'), up = v.to > v.from;
    return `<span class="chip ${up ? 'gd' : 'red'}" title="${esc(up ? `${nm} won clean: a veteran star, +${Math.round((VT.per || 0.04) * 100)}% health and damage each` : `${nm}'s squad was wiped: it loses a star`)}">${esc(nm.replace('Dropship ', ''))} ${vetHtml(v.to, true)} ${up ? '+1 star' : '−1 star'}</span>`;
  }).join('')}</div>` : '';
  const easeTxt = caretLegacy() && !why && !sim && !sum.active && sum.lessonEase && sum.lessonEase.text ? `<div class="small rs-ease">${esc(sum.lessonEase.text)}</div>` : '';
  // wreckage (6 Dec 2026, replaces Static Residue in the loot): fill for the focused Calibration Chamber, paid on return
  const wk = !sim && sum.wreckage, wkC = wk && SNS.CHAMBERS && SNS.CHAMBERS[wk.chamber];
  const wkTxt = wk && wk.fill > 0 ? `<div class="small rs-wreck">${ico('chamber')}<span>Wreckage → <b>+${fmt(wk.fill)} fill</b> to the ${esc(wkC ? wkC.name : 'focused chamber')}${SNS.chambersOpen(S) ? '' : ' · waiting for the Chambers'}</span></div>` : '';
  const cutTxt = sim ? '' : lootRulesHtml(sum);   // the raid loot rules (sim RAID_LOOT_TUNE): pull-out share, orbit cut, 10-minute rule
  modal(`
    <div class="rs-banner rs-${sum.active ? 'pause' : tone}">
      <div class="rs-kicker">${sim ? 'Proving Grounds simulation' : esc(sum.name)}</div>
      <div class="rs-title">${title}</div>
      <div class="rs-big">${sim ? `${esc(sum.name)} · ${sum.destroyedCount} / ${sum.totalBuildings} razed` : big}</div>
    </div>
    <div class="rs-stats">
      <div class="rs-stat"><b class="num">${mmss}</b><span>Time</span></div>
      ${stat(sum.destroyedCount || 0, 'Razed', '#ffb020')}
      ${sum.raze ? stat(sum.witheredCount || 0, 'Withered', '#a3e635') : stat(sum.convertedCount || 0, 'Converted', '#2ad4ff')}
      ${stat(sum.lostTotal || 0, sim ? 'Sim losses' : 'Troops lost', sum.lostTotal ? '#ff6b6b' : '', true)}
    </div>
    ${why}${sim ? '' : caretNodeHtml(sum)}
    ${grade}
    ${sim ? `<div class="rs-sect"><div class="small mute">A simulation pays no loot and costs nothing: every trooper is back aboard their dropship, exactly as they left.</div></div>` : `
    <div class="rs-sect s-alloy">
      <div class="rs-h"><b>${ico('alloy')} ${sum.active ? (sum.pullOut ? 'Kept if you pull out now' : 'Loot so far') : sum.lost ? 'Loot' : sum.pullOut ? 'Loot kept' : 'Loot secured'}</b><span>${sum.lost ? (lootRows.length ? `Wiped out: only ${Math.round(SNS.RAID_DEFEAT_SALVAGE * 100)}% of the Salvage made it home` : 'Wiped out: nothing came home') : sum.won ? (sum.razed ? 'Withered structures pay +25%' : 'Converted structures pay +25%') : sum.pullOut ? `${sum.active ? 'A pull-out keeps' : sum.timeout ? 'Out of time · kept' : 'Pulled out · kept'} ${Math.round(sum.pullOut.keep * 100)}% of the loot` : sum.active ? `A wipe-out keeps only ${Math.round(SNS.RAID_DEFEAT_SALVAGE * 100)}% of the Salvage` : 'Hauled home on return'}</span></div>
      ${lootRows.length ? `<div class="chips">${lootRows.map(([k, v]) => `<span class="chip gd">${rc(k, `+${instant ? fmt(v) : `<span data-count="${v}">0</span>`} ${RES_NAME[k]}`)}</span>`).join('')}</div>` : `<div class="small mute">${sum.lost ? `The squads fell before they carried anything out. A wipe-out keeps ${Math.round(SNS.RAID_DEFEAT_SALVAGE * 100)}% of any Salvage taken, and these squads had taken none.` : sum.active ? 'Nothing taken yet.' : 'Nothing taken.'}</div>`}
      ${ratingTxt}${cleanTxt}${wkTxt}${cutTxt}
      ${sum.launchPower ? `<div class="small mute" style="margin-top:4px">Launch Power burned · ${fmt(sum.launchPower)}</div>` : ''}
    </div>
    ${ints.length || sum.won ? `<div class="rs-sect s-data">
      <div class="rs-h"><b>${ico('sub')} Intercepts</b><span>${sum.won ? '+1 Decode Charge on return' : 'Ledger traffic you captured'}</span></div>
      ${intsHtml ? `<div class="chips">${intsHtml}</div>` : '<div class="small mute">No intercepts this time.</div>'}
    </div>` : ''}
    <div class="rs-sect s-cyan">
      <div class="rs-h"><b>${ico('drone')} Dropship squads</b><span>${tallyTxt}</span></div>
      <div class="small mute">Survivors fly home with their dropships.${tl.idleShips ? ` ${tl.idleShips} ship${tl.idleShips === 1 ? '' : 's'} stayed aboard the Lantern.` : ''}${tl.lost ? ` ${refitBillTxt(sum)}` : ''}</div>
      ${respTxt ? `<div class="small rs-resp ${rsp.stopped ? 'ok' : ''}">${ico(rsp.stopped ? 'good' : 'threat')} ${esc(respTxt)}</div>` : ''}
      ${vetTxt}${easeTxt}
    </div>`}
    ${!sim && !sum.active && sum.won && sum.planetId ? galResultHtml(sum) : ''}
    <div class="row" style="gap:8px">
      ${sum.active ? '<button class="btn" data-act="closemodal" style="flex:1">Keep Fighting</button>' : ''}
      ${!sim && !sum.active ? '<button class="btn" data-act="share_result" style="flex:none" title="Copy a short result card to paste anywhere">Copy result</button>' : ''}<button class="btn primary" data-act="raid_finish" style="flex:1">${ico('drone')} Return to Base</button>${!sim && !sum.active && sum.won && sum.planetId ? `<button class="btn" data-act="raid_finish" data-gal="1" style="flex:1">${ico('route')} ${sum.razed ? 'Watch the landing' : 'Open the Star Chart'}</button>` : ''}
    </div>`, 'rs-box');
  if (!instant) countUp($('modal'));
  caretPlayIn($('modal'));   // Caret's lesson on a defeat card (defeatHtml), or what a Signal Node is after the first win
}
// A Star Chart win on the result card: what happens to the world now, and what it does to the rest of the Cluster
// (7 Dec 2026, Star Chart overhaul)
function galResultHtml(sum) {
  const G = S.galaxy, w = G && G.worlds && (G.worlds[sum.planetId] || (typeof SNS.galaxyWorld === 'function' ? SNS.galaxyWorld(S, sum.planetId) : null));
  if (!w) return '';
  const GT = SNS.GALAXY_TAKE || {}, col = (SNS.COLONY_WORLDS || []).includes(w.id) || ((SNS.CAPITAL_COLONIES || []).includes(w.id) && !w.fed) || (w.kind === 'lien' && !!w.hab);
  const now = galMk(), next = galMkNext();
  const txt = sum.razed
    ? `SIGNAL's colony ships land on ${esc(w.name)} ${GT.landSecs || 20} s after you head home, watched or not. Then it is SIGNAL's${col ? ', with a colony you can visit' : ''}.`
    : `${esc(w.name)} is SIGNAL's the moment you head home${col ? ', with a colony you can visit' : ''}.`;
  return `<div class="rs-sect s-cyan rs-gal"><div class="rs-h"><b>${ico('route')} Star Chart</b><span>${sum.razed ? 'Colony landing next' : 'Taken'}</span></div><div class="small">${txt}${next > now ? ` Every target still standing goes on alert: Mk ${now} now, Mk ${next} once it is yours.` : ''}</div></div>`;
}
// Numbers on the result screen tick up from zero instead of just appearing
function countUp(root) {
  const els = [...root.querySelectorAll('[data-count]')];
  if (!els.length) return;
  const t0 = performance.now(), dur = 900;
  const step = now => {
    const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
    for (const el of els) { const v = +el.dataset.count; el.textContent = fmt(Math.round(v * e)); }
    if (k < 1 && els[0].isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // land on the real numbers even if animation frames are throttled (background tab)
  setTimeout(() => { for (const el of els) el.textContent = fmt(+el.dataset.count); }, dur + 150);
}

// ---------------------------------------------------------------- TOP RAIL: identity · guide · resource readouts
// Supply Pods: the rules may keep one (S.supplyPod) or several (S.supplyPods); both read the same here
// What is idle and waiting for the player (beta.20 item 0, Part A): feeds the tab badges, the in-row chips and two Next candidates
function enginesToFuel() {
  if (!S.engines || !SNS.isHomeBuilt(S, 'refinery')) return 0;
  return Object.keys(SNS.BASE_ENGINES).filter(id => S.engines[id] && engOn(id) && SNS.canAfford(S, SNS.engineFuelCost(S, id))).length;
}
function researchStartable() {
  if (!SNS.isHomeBuilt(S, 'lab') || S.trial === 'blind' || !labIdle() || (S.lab || []).length >= SNS.labQueueCap(S)) return null;
  const id = SNS.researchNext(S), r = id && SNS.RESEARCH_BY_ID[id];
  return r && canResearch(id) && S.res.data >= SNS.researchCost(S, id) ? { id, name: r.name, cost: SNS.researchCost(S, id) } : null;
}
function podsWaiting() { return Array.isArray(S.supplyPods) ? S.supplyPods.length : S.supplyPod ? 1 : 0; }
// The goal bar points at the next decision, in this order: an open siege, the next base the squads can beat,
// something buildable that matters, Rollback when it pays, then the Pipeline milestones.
function nextGoal() {
  const go = (lbl, attrs) => `<button class="btn primary" ${attrs}>${lbl}</button>`;
  if (S.siege) {
    // 7 Dec 2026 (owner: "I didn't know I was actively being sieged"): a state, not a goal. The bar says it is happening,
    // what it costs and what it has cost so far (renderMission keeps that count live), and points at the decision
    const mins = Math.max(1, Math.round(SNS.ASSAULT_REWARD_SECS / 60 * (S.siege.pay || 1)));
    return { label: `Under siege · ${S.siege.name}`, sub: `STATIC's camp is jamming a quarter of ${S.siege.name}'s output right now, and it stays until you act: break the siege (a fight, about ${mins} minutes of income if you hold) or leave it to the turrets (no fight).`,
      pct: 100, status: '−25% output', btn: go('Deal with it', 'data-act="siege_review"'), siege: true };
  }
  // a repossession notice (sim REPO_TUNE, 7 Dec 2026): urgent like a siege, with its clock live in the readout
  const RN = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
  if (RN) return { label: `Repossession notice · ${RN.name}`, sub: `The Receivership's Bailiffs seize ${RN.name}${RN.colony ? ' and occupy its colony' : ''} when the clock runs out (play time only). Break the claim, settle it, or hold ${RN.need} systems next to it (${RN.sup} of ${RN.need} now).`,
    pct: 100 * Math.max(0, Math.min(1, 1 - RN.left / (RN.of || 1))), status: fmtT(RN.left), btn: go('Deal with it', 'data-act="repo_review"'), repo: true };
  const EC = echoNow();
  if (EC) return { label: `Echo reclaim: ${EC.name}`, sub: `Your fleet is retaking it unattended with SIGNAL's old relay codes: ${echoLootPct()}% of the loot, no Beryl.`,
    pct: 100 * EC.pct, status: `${Math.ceil(EC.left)}s`, btn: go(`${ico('compass')} Map`, `data-act="goal_base" data-id="${esc(EC.baseId)}"`) };
  // idle research with a project you can afford (beta.20 item 0, Part A; the badges carry every other idle thing)
  const RS = researchStartable();
  if (RS) return { label: `Start ${RS.name}`, sub: 'A research thread is idle and you have the Data for the recommended project. Research keeps running while you raid and while the game is closed.',
    pct: 100, status: `${fmt(RS.cost)} Data`, btn: go('Start', `data-act="research" data-id="${esc(RS.id)}"`) };
  const ships = S.dropships || [], ready = SNS.readyDropships(S).length;
  const bases = (S.worldBases || []).filter(b => !b.cleared && !b.test).sort((a, b) => (a.tier || 1) - (b.tier || 1));
  const best = SNS.bestTierWon ? SNS.bestTierWon(S) : 0;
  let target = bases.find(b => (b.tier || 1) <= best + 1);
  const shipCost = SNS.newDropshipCost(S);
  const cleared = (S.worldBases || []).filter(b => b.cleared && !b.test).length, total = (S.worldBases || []).filter(b => !b.test).length || 1;
  if (target) {
    // Helios and up want two squads: point at Dropship 2 before the raid, not after the loss
    if (ships.length < 2 && shipCost && (target.tier || 1) >= 2) {
      const miss = missingResources(shipCost);
      return { label: `Build Dropship ${ships.length + 1} for ${target.name}`, sub: `${target.name} (Mk.${target.tier}) needs 2 squads. ${miss.length ? 'Need ' + miss.join(' and ') : 'You can afford it now'}.`,
        pct: 100 * Math.min(1, ...Object.entries(shipCost).map(([k, v]) => (S.res[k] || 0) / v)), status: 'Fleet', btn: go('Go', 'data-act="jump_unlock" data-b="hangar"'), cue: 'buy_dropship' };
    }
    if (!ready) return { label: `Fill your dropships for ${target.name}`, sub: 'Every ship needs its squad aboard before it can launch.', pct: 100 * cleared / total, status: `Mk.${target.tier}`, btn: go('Go', 'data-act="jump_unlock" data-b="barracks"') };
    // obey the band chip: point at a base only when it reads Even or Below, or an echo can retake one
    const tb = playBandOf(target);
    if (tb === 'above' || tb === 'out') {
      const eb = echoBase(), win = beatableBase();
      if (eb) return { label: `Echo reclaim ${eb.name} · Mk.${eb.tier}`, sub: `SIGNAL held it in an earlier run: your fleet can retake it unattended in ${echoSecs(eb)} s for ${echoLootPct()}% of the loot.`,
        pct: 100 * cleared / total, status: 'Echo', btn: go(`${ico('compass')} Map`, `data-act="goal_base" data-id="${esc(eb.id)}"`) };
      if (win) target = win;
      else {
        // 20 Dec 2026: a ship on the strip, or squads still in training, is the step already under way: the bar says so
        // and counts it down. Before, a new player who had just built Dropship 2 read "Helios Relay Camp needs about
        // 4.3× your fleet. More ships, seats and refits close it" while that ship was being built and its squad trained
        // by itself, with a Go that led back to the strip. The advice below is measured on the fleet as it stands, so
        // it waits until the fleet is whole (and the words promise no more than that: the base is measured again then).
        // The label holds still; the clock is in the status.
        const onStrip = ships.find(d => d.job && d.job.kind === 'build');
        const far = tb === 'out' ? 'out of reach' : 'above your fleet';
        if (onStrip) {
          return { label: `Dropship ${ships.indexOf(onStrip) + 1} is being built`, sub: `${target.name} (Mk.${target.tier}) is ${far} for now. The Barracks trains the new ship's squad by itself; the bar measures the base again once it is aboard.`,
            pct: 100 * SNS.jobFrac(onStrip), status: fmtSecs(Math.ceil(SNS.jobSecsLeft(onStrip))), btn: go('Go', 'data-act="jump_unlock" data-b="hangar"') };
        }
        if ((S.queue || []).length) {
          const n = S.queue.length;
          let seats = 0, aboard = 0;
          for (const d of ships) { seats += SNS.dropCap(S, d); for (const u in d.units || {}) aboard += (d.units[u] || 0) * SNS.unitSeats(u); }
          return { label: `Training squads for ${target.name}`, sub: `${n} troop${n === 1 ? ' is' : 's are'} still in training at the Barracks and board${n === 1 ? 's' : ''} by ${n === 1 ? 'itself' : 'themselves'}. ${target.name} (Mk.${target.tier}) is ${far} for now; the bar measures it again once ${n === 1 ? 'it is' : 'they are'} aboard.`,
            pct: seats ? 100 * Math.min(1, aboard / seats) : 0, status: fmtSecs(Math.ceil(guideTrainSecs())), btn: go('Go', 'data-act="jump_unlock" data-b="barracks"') };
        }
        // r3: the main path, not the cheapest refit. The rules' biggest measured step for this base (usually the next
        // dropship), with its time to save and, when Salvage blocks it, where Salvage comes from
        const LO = topLever(target);
        const LA = LO && LO.kind === 'ship' ? LO : null;
        if (LA) {
          const cost = LA.cost || {}, ok = SNS.canAfford(S, cost), f = costFill(cost), rt = S.rate || {};
          let left = 0;
          for (const k of ['alloy', 'power']) if (cost[k] > (S.res[k] || 0) && rt[k] > 0) left = Math.max(left, (cost[k] - (S.res[k] || 0)) / rt[k]);
          const salvShort = (S.res.salvage || 0) < (cost.salvage || 0), dataShort = (S.res.data || 0) < (cost.data || 0);
          const after = LA.bandAfter && BAND_SHORT[LA.bandAfter] ? ` It reads ${BAND_SHORT[LA.bandAfter]} after.` : '';
          const bw = bandwidthNote();
          return { label: `Dropship ${(S.dropships || []).length + 1}${ok ? ' · ready' : left > 0 ? ` · ${minTxt(left / 60)}` : ''}`,
            sub: `${target.name} is ${tb === 'out' ? 'out of reach' : 'above your fleet'}: one more ship is the biggest step.${after}${salvShort ? ' Short on Salvage: re-raid an online node, or press Alloy into Salvage at the Scrap Compactor (tap Salvage up top).' : dataShort ? ' Short on Data: research and raids pay it.' : left > 0 ? ` Its price is about ${minTxt(priceMinutes(cost))} of income.` : ''}${bw ? ' ' + bw : ''}`,
            pct: 100 * f, status: ok ? 'Ready' : `${Math.floor(100 * f)}%`,
            btn: ok ? go('Build', 'data-act="buy_dropship"') : salvShort ? go(`${ico('salvage')} Salvage`, 'data-act="ledger" data-k="salvage"') : go('Go', 'data-act="jump_unlock" data-b="hangar"'), cue: 'buy_dropship' };
        }
        // no single step turns it (the rules hand over the gap): say how far, and Bandwidth when that is the wall
        const gap = !LO && leverCache.arr && leverCache.arr.gap;
        if (gap && gap.text) return { label: `${target.name} needs ${gap.needAbout || `about ${gap.needText || gap.need}×`} your fleet`, sub: `${gap.bandwidthFull ? bandwidthNote(true) : 'More ships, seats and refits close it; the Pipeline grows them while you wait.'}`,
          pct: 100 * cleared / total, status: `${gap.needText || gap.need}×`, btn: gap.bandwidthFull ? go('Research', 'data-act="screen" data-s="research"') : go('Go', 'data-act="jump_unlock" data-b="hangar"') };
        const L = bestLever(), ok = L && SNS.canAfford(S, L.cost);
        if (L) return { label: `${L.name} · ${costPlain(L.cost)}`, sub: `${target.name} is ${tb === 'out' ? 'out of reach' : 'above your fleet'} ${playBandKnown(target) ? 'even with skills and broadcasts' : 'on autopilot'}. ${L.sub}`,
          pct: 100 * Math.min(1, costFrac(L.cost)), status: ok ? 'Ready' : `${Math.floor(100 * Math.min(1, costFrac(L.cost)))}%`, btn: go(ok ? L.verb : 'Go', ok ? L.buy : L.go) };
      }
    }
    return { label: `Raid ${target.name} · Mk.${target.tier}`, sub: `${ready} ship${ready === 1 ? '' : 's'} ready · your squads have beaten Mk.${Math.max(1, best)} · ${cleared}/${total} bases online on Kerros`,
      pct: 100 * cleared / total, status: `${cleared}/${total}`, btn: go(`${ico('compass')} Map`, `data-act="goal_base" data-id="${esc(target.id)}"`) };
  }
  // Kerros is beaten (7 Dec 2026: it no longer reprints): until the Rollback opens, point at the Star Chart, where each
  // system taken is one more Signal Node
  const KL = kerrosLine();
  if (!bases.length && KL.done && SNS.galaxyOpen(S) && SNS.dpGain(S) <= 0) {
    const more = Math.max(1, KL.need - KL.nodes);
    return { label: `Kerros is SIGNAL's · take the Star Chart`, sub: `Every base on Kerros is online for good. Each Star Chart system you take is one more Signal Node: ${more} more open${more === 1 ? 's' : ''} the Rollback.`,
      pct: 100 * Math.min(1, KL.nodes / KL.need), status: `${KL.nodes}/${KL.need}`, btn: go(`${ico('route')} Star Chart`, 'data-act="screen" data-s="galaxy"') };
  }
  // engines you can fuel now, once no raid is waiting to be launched (beta.20 item 0, Part A)
  const FN = enginesToFuel();
  if (FN >= 3) return { label: `Fuel ${S.doctrine.quartermaster ? 'all ' : ''}${FN} engines`, sub: 'Fuel is a permanent boost to what each engine gives.', pct: 100, status: `${FN} ready`, btn: S.doctrine.quartermaster ? go('Fuel all', 'data-act="fuel_all"') : go('Pipeline', 'data-act="screen" data-s="pipeline"') };
  // something buildable that matters: another dropship, the next core building, missing troops
  if (shipCost && ships.length < 3 && SNS.canAfford(S, shipCost)) {
    return { label: `Build Dropship ${ships.length + 1}`, sub: 'One more squad in every raid. You can afford it now.', pct: 100, status: 'Fleet', btn: go('Go', 'data-act="jump_unlock" data-b="hangar"'), cue: 'buy_dropship' };
  }
  const view = Object.assign(Object.create(S), { supplyPod: null, supplyPods: [] });   // the rules' own list, minus the pod
  const nu = SNS.nextUnlock(view);
  if (nu && /^Next Build/.test(nu.label)) return { label: nu.label, sub: nu.sub, pct: nu.pct, status: `${Math.floor(nu.pct)}%`, btn: go('Go', `data-act="jump_unlock" data-b="${nu.targetBase || 'hq'}"`) };
  const fl = SNS.fleetRefitCost ? SNS.fleetRefitCost(S, SNS.ctx(S)) : null;
  if (fl && fl.missing > 0 && !S.autoRefit && !S.queue.length) {
    return { label: `Refill ${fl.missing} missing troop${fl.missing === 1 ? '' : 's'}`, sub: `Squads lost in the last raid wait for a refit at the Barracks${costPlain(fl.cost) ? `: ${costPlain(fl.cost)}${incomeTxt(fl.cost) ? ` (${incomeTxt(fl.cost)})` : ''}` : ''}.`, pct: 0, status: 'Barracks', btn: go('Go', 'data-act="jump_unlock" data-b="barracks"') };
  }
  const gain = SNS.dpGain(S);
  if (gain > 0) return { label: `Rollback pays ${gain} Doctrine Point${gain === 1 ? '' : 's'}`, sub: `${bases.length ? 'The bases left are beyond your squads.' : 'Kerros is SIGNAL\'s.'} A Rollback restarts the campaign with permanent upgrades${SNS.galaxyOpen(S) ? '; every Star Chart system you take first adds to it' : ''}.`, pct: 100, status: 'Ready', btn: go('Go', 'data-act="screen" data-s="command"') };
  if (bases.length) {
    const b = bases[0];
    return { label: `${b.name} · Mk.${b.tier} is a step up`, sub: `Your squads have beaten Mk.${Math.max(1, best)}. Refits, research and the Pipeline close the gap; or try it anyway.`, pct: 100 * cleared / total, status: `${cleared}/${total}`,
      btn: go(`${ico('compass')} Map`, `data-act="goal_base" data-id="${esc(b.id)}"`), alt: nu };
  }
  if (nu) return { label: nu.label, sub: nu.sub, pct: nu.pct, status: `${Math.floor(nu.pct)}%`, btn: go('Go', `data-act="jump_unlock" data-s="${nu.targetScreen}" data-b="${nu.targetBase || ''}" data-engine="${nu.targetEngine || ''}"`) };
  return null;
}
function renderMission() {
  const mp = $('missionpill');
  const stage = SNS.STAGES[S.stage];
  const next = stage ? null : nextGoal();
  // 20 Dec 2026: the card the goal names takes the console's pulse (a queued ship already answers "Build Dropship")
  goalCue = next && next.cue && !(next.cue === 'buy_dropship' && SNS.stripPendingBuilds(S) > 0) ? next.cue : '';
  const pods = podsWaiting();
  mp.hidden = (!stage && !next && !pods) || SNS.revealOn(S);   // beta.23 item 16: a new save shows the guide card and the Next line only
  const besieged = !!(next && next.siege), repoNote = !!(next && next.repo);
  mp.classList.toggle('urgent', besieged || repoNote);
  mp.classList.toggle('repo', repoNote);   // a repossession notice: red like a siege, its clock in the readout
  mp.classList.toggle('siege', besieged);   // red, with the running cost under the title (siegeLive fills it)
  if (mp.hidden) return;
  const podBtn = pods ? `<button class="btn buy-keys g-pod" data-act="collect_pod" title="A Supply Pod landed at Forward Command: resources and 2× Pipeline speed for ${SNS.POD_OVERCLOCK || 45} s">${ico('drone')} Pod${pods > 1 ? ' ×' + pods : ''}</button>` : '';

  const title = next ? next.label : stage ? stage.title : 'Supply Pod waiting';
  const hint = next ? next.sub : stage ? ((window.SNS_GUIDE_TEXT.hint || {})[stage.id] || stage.hint) : `Claim it for resources and 2× Pipeline speed for ${SNS.POD_OVERCLOCK || 45} s.`;
  const progress = next ? next.pct : stage ? Math.min(1, stage.frac(S)) * 100 : 100;
  const status = next ? next.status : stage ? stage.goalText(S) : '';
  const onWorld = screen === 'world', onGalaxy = screen === 'galaxy';
  const dimNavBtn = html => {
    if (onWorld && /data-s="world"|data-act="goal_base"/.test(html)) {
      return html.replace(/<button([^>]*)class="([^"]*)"/, '<button$1class="$2 on-map" disabled aria-current="page"');
    }
    if (onGalaxy && /data-s="galaxy"/.test(html)) {
      return html.replace(/<button([^>]*)class="([^"]*)"/, '<button$1class="$2 on-map" disabled aria-current="page"');
    }
    return html;
  };
  const action = next ? podBtn + dimNavBtn(next.btn)
    : stage
      ? `${podBtn}${stage.id === GSTEP.raid
          ? dimNavBtn(`<button class="btn buy-keys" data-act="jump_unlock" data-s="world">${ico('compass')} Map</button>`)
          : `<button class="btn primary" data-act="jump_unlock" data-b="${stage.id === GSTEP.lab && SNS.isHomeBuilt(S, 'lab') ? 'lab' : stage.focus}">Go</button>`}
        <button class="g-skip" data-act="skip_tut" title="Build the Hub, Barracks and Dropship Strip and crew Dropship Alpha now. Other systems still open with Signal Nodes.">Skip guide</button>`
      : podBtn;
  setHtml('missionpill', `<div class="g-main">
      <div class="g-title"><span>${besieged || repoNote ? ico('threat') : ''}${esc(title)}</span><b></b></div>
      <div class="g-hint"></div>${besieged ? '\n      <div class="g-loss" data-siegelost="bar"></div>' : ''}
      <div class="g-bar"><i></i></div>
    </div>${action}`);
  if (besieged) siegeLive(mp);
  const readout = mp.querySelector('.g-title b'), description = mp.querySelector('.g-hint');
  if (readout.textContent !== status) readout.textContent = status;
  if (description.textContent !== hint) {
    description.textContent = hint;
    description.title = hint;
    mp.title = hint;
  }
  mp.querySelector('.g-bar i').style.width = Math.max(0, Math.min(100, progress || 0)).toFixed(1) + '%';
}

// Every currency the player can hold, as [kind, amount, income per second or null]
function allRes() {
  const r = S.res, rt = S.rate || {};
  return [['alloy', r.alloy, rt.alloy], ['power', r.power, rt.power], ['data', r.data, rt.data], ['salvage', r.salvage, null], ['keys', r.keys, null],
    ['isotopes', r.isotopes || 0, rt.isotopes || (typeof SNS.isotopeRate === 'function' ? SNS.isotopeRate(S) || null : null)], ['dp', S.dp || 0, null], ['medal', S.comm || 0, null],
    ['credits', S.exped?.credits || 0, null], ['biomass', S.dome?.biomass || 0, null], ['genome', S.dome?.genome || 0, null]];
}
function showAllRes() {
  const rows = allRes().filter(([k, v]) => v > 0 || k === 'alloy' || k === 'power');
  modal(`<div class="row sp"><h2>Resources</h2><button class="btn" data-act="closemodal">Close</button></div>
    <div class="small mute" style="margin:2px 0 8px">Everything you hold, with its income. Rows with a ledger list every source.</div>
    <div class="res-all">${rows.map(([k, v, rate]) => {
      const tag = CURRENCY_INFO[k] ? `button data-act="ledger" data-k="${k}"` : 'div';
      return `<${tag} class="ra-row ${k}">${ico(k)}<span>${esc(RES_NAME[k] || k)}</span><b class="num">${fmt(v)}</b><small>${rate ? '+' + fmt(rate) + '/s' : ''}</small></${tag.split(' ')[0]}>`;
    }).join('')}</div>`, 'res-box');
}
// #780/#785/#802: Keep core top-bar currency slots consistent across every screen (Alloy, Power, Data, Salvage, Beryl)
// instead of swapping currencies unpredictably. Screen-specific special currencies append cleanly after the core row.
const SCREEN_EXTRA_RES = { command: ['dp'], record: ['medal'], dome: ['biomass', 'genome'], crew: ['credits'], exped: ['credits'], galaxy: ['isotopes'] };
function berylHintActive() {
  if (!S) return false;
  const L = SNS.activeLayout ? SNS.activeLayout(S) : null;
  if (L && Object.values(L).some(e => e && e.status === 'building')) return true;
  if ((S.queue || []).length > 0) return true;
  if (coachTipTxt && /Beryl/i.test(coachTipTxt)) return true;
  return false;
}
function railItems(st) {
  const r = S.res, rt = S.rate || {}, T = tapWord();
  const berylNeed = berylHintActive();
  const ledger = (kind, name, val, rate, tier, open) => ({ kind, name, val, rate, open, tip: `${RES_NAME[kind]} · ${tier} · ${T} for its ledger` });
  const spend = (kind, name, val, open, where, attrs) => ({ kind, name, val, rate: null, open, tip: `${RES_NAME[kind]} · ${where} · ${T} to open it`, go: ` ${attrs}` });
  const up = tab => `data-act="screen" data-s="upgrades" data-tab="${tab}" data-keep="1"`;
  const all = {
    alloy: ledger('alloy', 'Alloy', r.alloy, rt.alloy, 'bulk', true),
    power: ledger('power', 'Power', r.power, rt.power, 'bulk', rv('power')),
    data: ledger('data', 'Data', r.data, rt.data, 'scarce', (st >= GSTEP.fill || r.data > 2) && rv('data')),
    salvage: ledger('salvage', 'Salvage', r.salvage, null, 'refined', (st >= GSTEP.fill || r.salvage > 0) && rv('salvage')),
    isotopes: ledger('isotopes', 'Isotopes', r.isotopes || 0, null, 'exotic', SNS.galaxyOpen(S) && (r.isotopes || 0) > 0),
    // #795 #7: always reveal the Beryl chip whenever a Beryl action or Caret/guide Beryl hint is active
    keys: ledger('keys', 'Beryl', r.keys, null, 'rare', berylNeed || ((st >= GSTEP.lab || r.keys > 0) && rv('keys'))),
    dp: spend('dp', 'DP', S.dp || 0, upOpen('doctrine'), 'spent on Doctrine', up('doctrine')),
    medal: spend('medal', 'Commend.', S.comm || 0, upOpen('locker'), 'spent in the Commendation Locker', up('locker')),
    genome: spend('genome', 'Genome', S.dome?.genome || 0, upOpen('seed') && ((S.dome?.genome || 0) > 0 || (S.dome?.genomeTotal || 0) > 0), 'spent in the Seedbank', up('seed')),
    credits: spend('credits', 'Credits', S.exped?.credits || 0, upOpen('exchange'), 'spent at the Relay Exchange', up('exchange')),
    biomass: spend('biomass', 'Biomass', S.dome?.biomass || 0, SNS.domeOpen(S), 'grown in the Dome beds', 'data-act="screen" data-s="dome" data-keep="1"'),
  };
  const extra = screen === 'upgrades' ? [(UP_TABS.find(t => t.id === upTabNow()) || {}).kind].filter(Boolean) : (SCREEN_EXTRA_RES[screen] || []);
  const order = ['alloy', 'power', 'data', 'salvage', 'keys', ...extra];
  const seen = new Set();
  return order.filter(k => { if (!k || seen.has(k) || !all[k] || !all[k].open) return false; seen.add(k); return true; }).map(k => all[k]);
}
function renderTopBar() {
  const st = S.stage != null ? S.stage : 4;
  const inRaid = !!S.raid;
  $('topbar').hidden = inRaid;
  $('raidhud').hidden = !inRaid;
  $('raidtip').hidden = !inRaid;
  $('raidfeed').hidden = !inRaid;
  // Ruling 254: while the raid clock runs the prose (tip line, feed, cues, role chips) steps aside; body.clock-on drives the CSS
  document.body.classList.toggle('clock-on', !!(S.raid && S.raid.clockOn && S.raid.status === 'active'));
  if (!inRaid && raidFx.R) clearRaidFeed();
  if (!inRaid && (caretDock.R || caretDock.cur)) caretRaidTick(null);

  if (inRaid) {
    const br = $('baseres'); if (br) br.hidden = true;
    renderRaidHud();
    return;
  }

  const nodes = SNS.runNodes(S), readyN = SNS.readyDropships(S).length;   // Kerros nodes plus Star Chart systems (the Rollback count)
  const streakTag = (S.snipeStreak || 0) >= 2 ? ` · 🔥 ${S.snipeStreak}× Snipe Streak` : '';
  setHtml('cmdcrest', `<span class="tr-mark">${ico('mast')}SIGNAL</span>
    <span class="tr-sub">Kerros${nodes ? ` · ${nodes} Node${nodes === 1 ? '' : 's'}` : ''}${S.rollbacks ? ` · Rollback ${S.rollbacks}` : ''}<span id="overclock-status"></span>${streakTag}</span>`);

  renderMission();
  renderSiteChip();
  const camp = S.siege;
  const notice = $('siegenotice');
  const reviewing = screen === 'base' && (S.activeBase || 'hq') === camp?.target && (SNS.activeOutpost(S) || selBase === 'hq')
    && !$('console').classList.contains('drawer-collapsed');
  notice.hidden = !camp || !!reviewing || !SNS.STAGES[S.stage];   // after the guide the goal bar carries the siege
  $('topbar').classList.toggle('has-siege-notice', !notice.hidden);
  if (!notice.hidden) {
    setHtml('siegenotice', `<span>${ico('threat')}<b>Under siege · ${esc(camp.name)}</b> · −25% output · lost so far <i data-siegelost="total"></i></span>
    <button class="btn sm" data-act="siege_review">Deal with it</button>`);
    siegeLive(notice);
  }

  // Resource readouts sit in the top rail on every screen and at every size, so they never move. Each chip carries its
  // name (shown under the number where there is no room for the rate) and opens that currency's ledger.
  // r4 (7 Dec 2026): Alloy and Power, then only what this screen spends (r3 counted about 11 currencies on screen by
  // minute 30); everything else held waits behind the ▾ chip with a count
  const resItems = railItems(st);

  const useLedger = false;
  const br = $('baseres');
  if (br) {
    br.hidden = !useLedger;
    if (useLedger) {
      const rows = resItems.map(it => {
        const actAttr = ` data-act="ledger" data-k="${it.kind}"`;
        return `<button class="rl-row ${it.kind}"${actAttr} title="${esc(it.tip)}">${ico(it.kind)}<div class="rl-txt"><b data-hudv="${it.kind}">${fmt(it.val)}</b><small${it.rate == null ? '' : ` data-hudr="${it.kind}"`}>${it.rate == null ? it.name : '+' + fmt(it.rate) + '/s'}</small></div></button>`;
      }).join('');
      setHtml('baseres', rows);
    }
  }
  $('hud').hidden = useLedger;
  if (!useLedger) {
    // HUD by screen (W6, r4): chips for what this screen spends (four at most on a phone). The "▾" chip lists every
    // currency held, with rates, so nothing in stock is ever out of reach. Help and Settings sit at the end of the rail.
    const maxChips = phoneLayout() ? (berylHintActive() ? 5 : 4) : 5;
    let shownRes = resItems.slice(0, maxChips);
    if (berylHintActive() && !shownRes.some(it => it.kind === 'keys')) {
      const kIt = resItems.find(it => it.kind === 'keys');
      if (kIt) shownRes = shownRes.slice(0, Math.max(1, maxChips - 1)).concat(kIt);
    }
    const shownK = new Set(shownRes.map(it => it.kind));
    const extra = allRes().filter(([k, v]) => v > 0 && !shownK.has(k)).length;
    const html = shownRes.map(it => {
      const actAttr = it.go || ` data-act="ledger" data-k="${it.kind}"`;
      return `<button class="rd ${it.kind}" data-rv="${it.kind}"${actAttr} title="${esc(it.tip)}" aria-label="${esc(it.name)}">${ico(it.kind)}<div><b data-hudv="${it.kind}">${fmt(it.val)}</b><small class="rd-rt"${it.rate == null ? '' : ` data-hudr="${it.kind}"`}>${it.rate == null ? it.name : '+' + fmt(it.rate) + '/s'}</small><small class="rd-nm">${it.name}</small></div></button>`;
    }).join('') + (rv('more') ? `<button class="rd rd-more" data-act="res_all" title="Every resource you hold, with its income" aria-label="All resources${extra ? `, ${extra} more held` : ''}">▾${extra ? `<i class="rd-n">${extra}</i>` : ''}</button>` : '')
      + (rv('help') ? `<button class="rd-ico" data-rv="help" data-act="screen" data-s="help" title="Help: how Signal and Static works" aria-label="Help">${ico('help')}</button>` : '')
      + `<button class="rd-ico" data-act="settings" title="Settings" aria-label="Settings" aria-haspopup="dialog"><span class="rd-gear" aria-hidden="true">⚙</span></button>`;
    setHtml('hud', html);
  }
  cacheHudCounters();
  tickHudCounters(0);   // a rebuild writes true values; put the displayed ones straight back
  const tb = $('topbar');
  if (tb && tb.offsetHeight) {
    const h = Math.max(46, tb.offsetHeight) + 'px';
    if (document.documentElement.style.getPropertyValue('--rail-h') !== h) {
      document.documentElement.style.setProperty('--rail-h', h);
    }
  }
}

// ---------------------------------------------------------------- LAYOUT INSETS
// Measures the free band between the top HUD and the bottom console so floating notices (toasts, raid tips, callouts,
// the raid feed) sit in empty space instead of on top of panels, and publishes the panel boxes so the 3D view can hide
// building labels that would land underneath a panel. Mostly matters on phones, where panels fill most of the screen.
const INSET_TOP_HUD = ['topbar', 'raidhud'];
const INSET_TOP_EXTRA = ['nextline', 'sweepbanner', 'buildbanner', 'outpostbanner', 'raidtip', 'worldbar', 'transit'];
const INSET_BOTTOM = ['opsdeck', 'centerconsole', 'rightconsole', 'baseres', 'dock', 'drawertoggle'];
const INSET_BLOCKERS = ['topbar', 'nextline', 'raidhud', 'raidtip', 'raidfeed', 'raidcallout', 'sweepbanner', 'buildbanner', 'outpostbanner', 'worldbar', 'worldpanel',
  'overlay', 'transit', 'centerconsole', 'rightconsole', 'baseres', 'dock', 'drawertoggle', 'toast', 'caretdock'];
const _insetVals = {};
let insetRaid = null;   // the raid the insets were last published for (renderAll re-measures when it changes)
function shownBox(id) {
  const el = $(id);
  if (!el || el.hidden || el.closest('[hidden]')) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 3 || r.height < 3) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  return r;
}
function setInsetVar(name, px) {
  const v = Math.round(px) + 'px';
  if (_insetVals[name] !== v) { _insetVals[name] = v; document.documentElement.style.setProperty(name, v); }
}
function updateLayoutInsets() {
  const view = $('view');
  if (!view) return;
  // the guide bar re-renders between full renders and can grow (44 px touch buttons): keep the rail height current
  const tb = $('topbar');
  if (tb && tb.offsetHeight) { const h = Math.max(46, tb.offsetHeight) + 'px'; if (document.documentElement.style.getPropertyValue('--rail-h') !== h) document.documentElement.style.setProperty('--rail-h', h); }
  const vr = view.getBoundingClientRect();
  let hud = 0, top = 0, bot = vr.height;
  for (const id of INSET_TOP_HUD) { const r = shownBox(id); if (r && r.top - vr.top < vr.height * 0.4) hud = Math.max(hud, r.bottom - vr.top); }
  // in a raid the goal line sits under the HUD: the notices start below it (beta.19 polish 2, D2)
  if (S && S.raid) { const nl = shownBox('nextline'); if (nl && nl.top - vr.top < vr.height * 0.4) hud = Math.max(hud, nl.bottom - vr.top); }
  top = hud;
  for (const id of INSET_TOP_EXTRA) { const r = shownBox(id); if (r && r.top - vr.top < vr.height * 0.45) top = Math.max(top, r.bottom - vr.top); }
  // a sideways phone's base console is a column on the right: it takes width, not height
  const side = !(S && S.raid) && SIDE_MQ.matches;
  for (const id of INSET_BOTTOM) { if (side && id !== 'dock') continue; const r = shownBox(id); if (r && r.bottom - vr.top > vr.height * 0.5) bot = Math.min(bot, r.top - vr.top); }
  const col = side ? shownBox('centerconsole') : null;   // null when the player has hidden the column
  setInsetVar('--side-inset', col ? Math.max(0, vr.right - col.left) : 0);
  // what the strip under the rail (goal line, assault banner, placing bar) must keep clear of on the right: that
  // column, or the World Map's list wherever it stands as a column on the right (desktop and sideways phones; an
  // upright phone has it along the bottom) (20 Dec 2026)
  let wcol = !col && screen === 'world' && !(S && S.raid) ? shownBox('worldpanel') : null;
  if (wcol && !(wcol.left - vr.left > vr.width * 0.5 && wcol.top - vr.top < vr.height * 0.4)) wcol = null;
  setInsetVar('--strip-r', col ? Math.max(0, vr.right - col.left) : wcol ? Math.max(0, vr.right - wcol.left) : 0);
  setInsetVar('--hud-b', hud);
  setInsetVar('--top-inset', top);
  setInsetVar('--bot-inset', Math.max(0, vr.height - bot));
  // a phone toast sits just above whatever fills the bottom: the console, the world panel or the tab bar
  let toastB = Math.max(0, vr.height - bot);
  const wpB = shownBox('worldpanel');
  if (wpB && !SIDE_MQ.matches && wpB.bottom - vr.top > vr.height * 0.5) toastB = Math.max(toastB, vr.bottom - wpB.top);
  setInsetVar('--toast-b', toastB);
  // Height the ops deck may use: everything between the top HUD (plus banners) and the tab bar / drawer toggle.
  let below = 0;
  for (const id of ['dock', 'drawertoggle']) { const r = shownBox(id); if (r) below += r.height + 6; }
  const camp = document.querySelector('#console .camp-close'); if (camp && camp.offsetHeight) below += camp.offsetHeight + 6;
  // The deck cap only counts the persistent top HUD and banners (not raid tips or callouts that come and go), and
  // moves in 24px steps, so the console does not bob up and down as notices change height.
  let capTop = hud;
  for (const id of ['sweepbanner', 'buildbanner', 'outpostbanner']) { const r = shownBox(id); if (r && r.top - vr.top < vr.height * 0.45) capTop = Math.max(capTop, r.bottom - vr.top); }
  setInsetVar('--deck-max', Math.max(120, Math.floor((vr.height - capTop - below - 14) / 24) * 24));
  const blocks = [];
  for (const id of INSET_BLOCKERS) {
    const r = shownBox(id);
    if (r) blocks.push({ l: r.left - vr.left, t: r.top - vr.top, r: r.right - vr.left, b: r.bottom - vr.top });
  }
  window.__uiBlocks = blocks;
}

// ---------------------------------------------------------------- SCREEN ORIENTATION
// 9 Dec 2026, owner: landscape is the default; portrait is a choice in Settings. A web page can only force the screen
// round in full screen on some phones (never on iPhone), so a touch device held the wrong way for landscape gets a
// "turn your phone" screen with a one-tap way into portrait. The choice is kept per device, not in the save.
const SIDE_MQ = matchMedia('(max-height: 500px) and (min-width: 561px)');   // the same query as the side-column CSS
const ORIENT_KEY = 'sns_orient';
let orientPref = (() => { try { return localStorage.getItem(ORIENT_KEY) === 'portrait' ? 'portrait' : 'landscape'; } catch (_) { return 'landscape'; } })();
let turnGate = false;   // the turn-your-phone screen is up; a live raid waits under it
const TOUCH_MQ = matchMedia('(pointer: coarse)'), UPRIGHT_MQ = matchMedia('(orientation: portrait)');
const canLockOrient = () => !!(document.documentElement.requestFullscreen && window.screen.orientation && window.screen.orientation.lock);
function lockOrient() {   // takes effect only in full screen; elsewhere it rejects quietly
  try { const p = window.screen.orientation && window.screen.orientation.lock && window.screen.orientation.lock(orientPref); if (p && p.catch) p.catch(() => {}); } catch (_) {}
}
function goFullScreen() {
  try { const p = document.documentElement.requestFullscreen(); if (p && p.then) p.then(lockOrient, () => {}); } catch (_) {}
}
function setOrientPref(v) {
  orientPref = v === 'portrait' ? 'portrait' : 'landscape';
  try { localStorage.setItem(ORIENT_KEY, orientPref); } catch (_) {}
  if (document.fullscreenElement) lockOrient();
  updateTurnGate();
}
function updateTurnGate() {
  const el = $('rotategate');
  if (!el) return;
  const show = orientPref === 'landscape' && TOUCH_MQ.matches && UPRIGHT_MQ.matches;
  if (show === turnGate && !el.hidden === show) return;
  turnGate = show;
  el.hidden = !show;
  if (!show) return;
  el.innerHTML = `<div class="rg-phone" aria-hidden="true"></div>
    <h2 id="rg-title">Turn your phone sideways</h2>
    <p>Signal and Static plays in landscape. A live raid waits until you do.</p>
    ${canLockOrient() ? '<button class="btn primary" type="button" id="rg-full">Full screen, sideways</button>' : ''}
    <button class="btn" type="button" id="rg-portrait">Play in portrait</button>
    <p>You can change this any time in Settings.</p>`;
  const full = $('rg-full');
  if (full) full.onclick = goFullScreen;
  $('rg-portrait').onclick = () => setOrientPref('portrait');
}
for (const mq of [TOUCH_MQ, UPRIGHT_MQ]) mq.addEventListener?.('change', updateTurnGate);
addEventListener('resize', updateTurnGate);
updateTurnGate();

// ---------------------------------------------------------------- BOTTOM: context panel + fleet card / incursion decks
let lastMusicMood = '';
// Ruling 305-C: while the same deck stays up, its buttons keep their nodes (prices and bars are written in place), so a card
// under the pointer never re-mounts. Another building, site or screen still draws fresh.
function setDeck(id, html) {
  const el = $(id);
  if (!el) return;
  const key = `${screen}|${selBase}|${S.activeBase || 'hq'}|${moveMode ? 1 : 0}`;
  const same = el._deck === key && !!el._deckHead && el._deckHead === el.firstElementChild;
  setHtml(id, html, false, false, same);
  el._deck = key; el._deckHead = el.firstElementChild;
}
function renderBottomConsole() {
  const inRaid = !!S.raid;
  const deck = $('opsdeck');
  const dtog = $('drawertoggle');
  const ob = $('outpostbanner');
  const activeOp = (!inRaid && screen === 'base' && SNS.activeOutpost) ? SNS.activeOutpost(S) : null;
  if (ob) ob.hidden = true;   // retired: the site chip's list has the way home (beta.20 item 0, Part A)
  // The deck shows over the 3D base and during incursions; a system screen covers it
  $('console').classList.toggle('in-raid', inRaid);
  deck.hidden = !inRaid && screen !== 'base';
  if (dtog) dtog.hidden = deck.hidden || inRaid || !!buildMode || !!moveMode;
  if (!deck.hidden) {
    if (inRaid) {
      renderRaidBottomDeck();
    } else {
      renderBaseBottomDeck();
    }
  }
  const wantMood = inRaid ? 'raid' : screen === 'galaxy' ? 'galaxy' : 'base';
  if (wantMood !== lastMusicMood) {
    lastMusicMood = wantMood;
    if (typeof SFX !== 'undefined' && SFX.setMood) SFX.setMood(wantMood);
  }
  renderTabBar();
}

// Building tabs along the top of the context panel (replaces clicking around for buildings)
const CTX_TABS = [
  { id: 'hq',       icon: 'keys',    name: 'Command',    sub: () => { const n = SNS.BUILD_ORDER.filter(id => SNS.buildingAvailable(S, id)).length; return n ? `${n} to build` : 'Forward Command'; }, badge: () => SNS.BUILD_ORDER.filter(id => SNS.buildingAvailable(S, id)).length },
  { id: 'refinery', icon: 'alloy',   name: 'Extraction', link: 'pipeline', sub: () => `${Math.floor(S.rigs.harv)} Haulers · ${Math.floor(S.rigs.tap)} kites` },
  { id: 'barracks', icon: 'foundry', name: 'Barracks',   sub: () => S.queue.length ? `Training ${S.queue.length}` : `Drill Lv.${S.engines.drill.lvl}`, badge: () => S.queue.length },
  { id: 'hangar',   icon: 'drone',   name: 'Dropships',  sub: () => `${SNS.readyDropships(S).length}/${S.dropships.length} ready` },
  { id: 'lab',      icon: 'data',    name: 'Research',   link: 'research', sub: () => `Decoder Lv.${S.engines.decoder.lvl}` },
  { id: 'dome',     icon: 'leaf',    name: 'Dome',       link: 'dome', sub: () => { const D = SNS.ensureDome(S); return `${D.beds.length} bed${D.beds.length === 1 ? '' : 's'} · ${fmt(D.biomass)} Biomass`; } },
];
// One sentence per console tab, for hover and for the long-press sheet on phones
const CTX_TIP = {
  hq: 'Forward Command: build new structures, set how loud SIGNAL is, and move turrets.',
  refinery: 'Extraction Hub: opens Grow > Pipeline. The Hub smelts ore hauled from the Alloy Lodes into Alloy and runs Ion Kites for Power; every engine and its fuel live in the Pipeline.',
  barracks: 'Barracks: train troops into dropship squads and refit the losses after a raid. Troops cost Alloy and Power, and a replacement for one lost in a raid costs more.',
  hangar: 'Dropship Strip: pick a ship, set its squad and launch it at a STATIC base.',
  lab: 'Research Spire: opens Grow > Research. Spend Data on new units and rule changes; projects keep running offline.',
  dome: 'Reclamation Dome: opens Grow > Dome. Grow strains in beds for Biomass and stat bonuses.',
};
function ctxTabsHtml() {
  const st = S.stage != null ? S.stage : 4;
  const questFocus = st < SNS.STAGES.length ? SNS.STAGES[st].focus : null;
  const CHIP = {
    refinery: () => { const n = enginesToFuel(); return n ? { txt: String(n), tip: `${n} engine${n === 1 ? '' : 's'} ready to fuel` } : null; },
    lab: () => researchStartable() ? { txt: 'idle', tip: 'Research idle' } : null,
    dome: () => domeAlert() ? { txt: '●', tip: 'Dome upgrade ready' } : null,
  };
  return `<div class="ctx-tabs">${CTX_TABS.filter(t => bldgUnlocked(t.id)).map(t => {
    const bd = t.badge ? t.badge() : 0, chip = CHIP[t.id] ? CHIP[t.id]() : null;
    const dest = t.link ? SYS_LABEL[t.link][0] : '';
    const act = t.link ? `data-act="screen" data-s="${t.link}"` : `data-act="focus_base" data-id="${t.id}"`;
    return `<button class="ctx-tab${t.link ? ' link' : ''}${selBase === t.id ? ' on' : ''}${questFocus === t.id && selBase !== t.id ? ' quest' : ''}" ${act} data-bt="${t.id}" title="${esc((CTX_TIP[t.id] ? CTX_TIP[t.id] + ' ' : '') + t.sub() + '.')}">
    ${art(t.id, t.icon)}<b>${t.name}${t.link ? '<i class="lnk" aria-hidden="true"> ↗</i>' : ''}</b>${bd ? `<em>${bd}</em>` : ''}${chip ? `<em class="idle" title="${esc(chip.tip)}">${chip.txt}</em>` : ''}${t.link ? `<span class="sr-only">opens Grow, ${dest}</span>` : ''}</button>`; }).join('')}
    <button class="ctx-recenter" data-act="recenter_cam" title="Recenter the camera">⌖</button></div>`;
}

// The site switcher (beta.20 item 0, Part A): one chip in the top bar, a list under it, number keys 1 to 9 on a desktop.
// It replaces the pill row that sat on top of the building tabs and the "Return to Home Base" banner.
let sitePopOpen = false;
function siteState(o) {
  if (o.id === 'hq') return { word: S.siege && S.siege.target === 'hq' ? 'Home · under siege' : 'Home', bad: !!(S.siege && S.siege.target === 'hq') };
  if (S.siege && S.siege.target === o.id) return { word: 'Under siege', bad: true };
  if (o.offline) return { word: 'Occupied', bad: true };
  return { word: 'Online', bad: false };
}
function renderSiteChip() {
  const el = $('sitechip'), pop = $('sitepop');
  if (!el || !pop) return;
  if (pop.parentElement !== document.body) document.body.appendChild(pop);   // above the Next line and the toasts
  const list = !S.raid && SNS.outpostList ? SNS.outpostList(S) : [];
  if (list.length <= 1) { el.hidden = true; pop.hidden = true; sitePopOpen = false; return; }
  const cur = S.activeBase || 'hq', here = list.find(o => o.id === cur) || list[0];
  const sieged = !!S.siege && list.some(o => o.id === S.siege.target);
  el.hidden = false;
  setHtml('sitechip', `<button class="site-chip${cur !== 'hq' ? ' away' : ''}${sieged ? ' sieged' : ''}" data-act="site_menu" aria-haspopup="listbox" aria-expanded="${sitePopOpen ? 'true' : 'false'}" aria-label="Switch site: ${esc(here.name)}" title="Switch site (keys 1 to ${Math.min(9, list.length)})">${sieged ? ico('threat') : ico('base')}<b>${esc(here.name)}</b><span class="sc-caret" aria-hidden="true">▾</span></button>`);
  pop.hidden = !sitePopOpen;
  if (!sitePopOpen) return;
  setHtml('sitepop', list.slice(0, 9).map((o, i) => {
    const st = siteState(o);
    return `<button class="site-row${o.id === cur ? ' on' : ''}" role="option" aria-selected="${o.id === cur}" data-act="visit_base" data-id="${esc(o.id)}"><span class="sr-n"><kbd>${i + 1}</kbd>${esc(o.name)}</span><span class="sr-k${st.bad ? ' bad' : ''}">${esc(st.word)}</span></button>`;
  }).join(''));
  const r = el.getBoundingClientRect();
  pop.style.top = Math.round(r.bottom + 4) + 'px';
  pop.style.left = Math.max(6, Math.min(Math.round(r.left), innerWidth - pop.offsetWidth - 6)) + 'px';
}
function outpostBarHtml() {
  return '';   // retired: the site chip in the top bar (renderSiteChip) replaces the pill row
  const list = SNS.outpostList ? SNS.outpostList(S) : [];
  if (list.length <= 1) return '';
  const cur = S.activeBase || 'hq';
  return `<div class="outpost-bar" aria-label="Base and Outpost switcher">${list.map(o =>
    `<button class="op-pill${cur === o.id ? ' on' : ''}${o.kind === 'planet' ? ' planet' : ''}${S.siege && S.siege.target === o.id ? ' sieged' : ''}" data-act="visit_base" data-id="${esc(o.id)}" ${S.siege && S.siege.target === o.id ? 'title="Under siege: STATIC is jamming a quarter of its output until you act"' : ''}>${ico(S.siege && S.siege.target === o.id ? 'threat' : o.kind === 'planet' ? 'compass' : o.kind === 'home' ? 'keys' : 'mast')}${esc(o.name)}</button>`
  ).join('')}</div>`;
}

// Base console engine bars: the engine, its level and what it gives. Progress shows in the bar itself.
const ENGINE_GIVES = { smelter: 'Alloy', grid: 'Power', drill: 'HP & DMG', decoder: 'Loot & Data' };
function engineBarText(id, eng) { return `${SNS.BASE_ENGINES[id].name} Lv.${eng.lvl} · +${Math.round(SNS.enginePer(S, id) * eng.lvl * 100)}% ${ENGINE_GIVES[id] || ''}`; }
const SHORT_NAME = { refinery: 'Hub', barracks: 'Barracks', hangar: 'Dropships', lab: 'Spire', dome: 'Dome' };
function renderBaseBottomDeck() {
  const c = SNS.ctx(S);
  const st = S.stage != null ? S.stage : 4;
  const op = SNS.activeOutpost ? SNS.activeOutpost(S) : null;
  // Action buttons: model art (or a glyph tile), a short label and the cost. One of them is the highlighted next step.
  const cmds = [];
  const mkCmd = (hk, icon, lbl, costObj, actName, dataObj, enabled, cls, tip, artKey, extra, open, eff) => {
    cmds.push({ hk, actName, dataObj, enabled, open: !!open });
    const dataAttrs = Object.entries(dataObj || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
    const cHtml = costObj ? `<span class="cmini">${enabled ? costStr(costObj) : costNeed(costObj)}</span>` : '';
    const eHtml = eff ? `<span class="ae">${esc(eff)}</span>` : '';
    const tAttr = tip ? ` title="${esc(tip)}"` : '';
    const rvKey = actName === 'rig' || actName === 'outpost_rig' ? (dataObj && dataObj.k === 'tap' ? 'kite' : 'hauler') : '';
    return `<button class="act-btn ${enabled ? (cls || '') : ''}%%F${hk}%%" ${rvKey ? `data-rv="${rvKey}" ` : ''}data-act="${actName}" ${dataAttrs}${tAttr} ${enabled || open ? '' : 'disabled'}><kbd>${hkLabel(hk)}</kbd>${art(artKey, icon)}<span class="al">${lbl}</span>${eHtml}${cHtml}${extra || ''}</button>`;
  };
  const NAV = new Set(['focus_base', 'armory', 'squad_custom', 'auto_refit', 'visit_base']);
  const finishRow = html => {
    // 20 Dec 2026: when the goal bar asks for an action this row holds ("Build Dropship 2"), that card pulses. Before,
    // the pulse always went to the row's first action, so Go on that goal landed on a console pulsing "World Map"
    const f = (goalCue && cmds.find(x => x.enabled && x.actName === goalCue)) || cmds.find(x => x.enabled && !NAV.has(x.actName) && (x.actName !== 'screen' || x.dataObj.s === 'world'));
    currentCmds = cmds;
    return html.replace(/%%F(\w)%%/g, (m, hk) => (f && f.hk === hk ? ' focus' : ''));
  };
  const BUILD_EFF = { refinery: '+30% Alloy · Kites', barracks: 'Trains raid squads', hangar: 'Launches squads', lab: 'Unlocks Research', dome: 'Grows stat flora', turret: 'Base defense gun' };
  const buildCard = (id, artKey, glyph, name, costHtml, opts = {}) => `<button class="build-card${opts.building ? ' building' : ''}${buildMode === id ? ' active' : ''}${opts.focus ? ' focus' : ''}${opts.move ? ' move' : ''}" data-rv="${id}" data-act="${opts.move ? 'move_start' : 'build_start'}"${opts.move ? '' : ` data-id="${id}"`} ${opts.disabled ? 'disabled' : ''} title="${esc(opts.tip || name)}">
      ${opts.badge ? `<em>${opts.badge}</em>` : ''}${art(artKey, glyph)}<span class="bc-n">${esc(name)}</span>${opts.eff ? `<span class="bc-eff">${esc(opts.eff)}</span>` : ''}<span class="bc-c">${costHtml}</span></button>`;
  const moveCard = () => buildCard('move', null, 'base', 'Move', '<span class="mute">Free</span>', { move: true, tip: 'Pick up a building or turret and set it down somewhere else. Free. (V)' });
  const head = (artKey, glyph, title, tip, stat, extra) => `<div class="cc-head">${art(artKey, glyph, 'lg')}<div class="cc-ttl"><div class="cc-title" title="${esc(tip || '')}">${esc(title)}</div>${stat ? `<div class="cc-stat">${stat}</div>` : ''}</div>${extra || ''}</div>`;

  if (op?.offline) {
    const ready = SNS.readyDropships(S).length;
    currentCmds = [];
    setDeck('centerconsole', `${outpostBarHtml()}${head(null, 'threat', `${op.name} · Occupied`, '', `<span class="mute">${ready ? 'Land a squad to take it back' : 'Load a squad at Forward Command'}</span>`,
      `<button class="btn primary focus" data-act="raid_start" data-id="reclaim:${esc(op.id)}" ${ready ? '' : 'disabled'}>Reclaim</button>`)}`);
    setHtml('rightconsole', '');
    return;
  }
  if (op) {
    // Outpost: local Haulers, Ion Kites, Extraction Hub and turrets
    const tCost = SNS.turretCost(S), tCount = SNS.turretCount(S);
    const refBuilt = SNS.isBuilt(S, 'refinery'), refBuilding = SNS.isBuilding(S, 'refinery');
    const refPlan = SNS.BUILDING_PLANS.refinery;
    const hvV = rigView('harv', op), tpV = rigView('tap', op);
    const cards = [];
    if (!refBuilt) cards.push(buildCard('refinery', 'refinery', 'alloy', 'Extraction Hub', refBuilding ? '<span class="cy">Building…</span>' : costStr(refPlan.cost),
      { building: refBuilding, disabled: refBuilding || !SNS.canAfford(S, refPlan.cost), tip: '+30% local outpost yield' }));
    if (tCost) cards.push(buildCard('turret', 'turret', 'strike', 'Turret', costStr(tCost), { disabled: !SNS.canAfford(S, tCost), badge: `${tCount}/${SNS.MAX_BASE_TURRETS}`, tip: `Guards ${op.name} against STATIC assaults` }));
    cards.push(moveCard());
    const opHq = (op.haulerQueue || 0) > 0 ? ` (+${op.haulerQueue} building)` : '';
    const rowHtml = [
      mkCmd('Q', 'alloy', hvV.full ? `Haulers ${hvV.have}/${hvV.cap}` : `+${hvV.n} Hauler`, hvV.cost, 'outpost_rig', { k: 'harv', n: hvV.n }, hvV.can, 'hi', hvV.full ? `Site Saturated (${hvV.cap}/${hvV.cap}) — Upgrade Workshop or expand to a new Outpost` : 'Queue a local Hauler for this outpost’s Alloy Lodes (short build time)', 'hauler', '', false, (op.haulerQueue || 0) > 0 ? `${op.haulerQueue} queued · ${Math.max(1, Math.ceil(op.haulerBuildT || 0))}s` : `${Math.round(SNS.haulerBuildSecs ? SNS.haulerBuildSecs(S, c) : 3)}s build` || (hvV.full ? 'Saturated' : `${hvV.have + hvV.queued}/${hvV.cap}`)),
      mkCmd('W', 'power', tpV.full ? `Ion Kites ${tpV.have}/${tpV.cap}` : `+${tpV.n} Ion Kite`, tpV.cost, 'outpost_rig', { k: 'tap', n: tpV.n }, tpV.can, 'hi', tpV.full ? `Site Saturated (${tpV.cap}/${tpV.cap}) — Upgrade Workshop or expand to a new Outpost` : 'Fly a local Ion Kite over this outpost’s Updraft Vents', 'kite', '', false, tpV.full ? 'Saturated' : `${tpV.have}/${tpV.cap}`),
      mkCmd('E', 'strike', tCost ? 'Turret' : 'Turrets max', tCost, 'build_start', { id: 'turret' }, !!(tCost && SNS.canAfford(S, tCost)), 'hi-blue', 'Place a Defense Turret', 'turret'),
    ].join('');
    const stat = `<span>${art('hauler', 'alloy', 'xs')}${hvV.have}/${hvV.cap}${opHq}</span><span>${art('kite', 'power', 'xs')}${tpV.have}/${tpV.cap}</span>${refBuilt ? '<span class="good">+30% Hub</span>' : ''}`;
    setDeck('centerconsole', `${outpostBarHtml()}${head(null, 'mast', op.name, 'Local expansion feeding your global stockpile', stat, buyMulBar())}<div class="build-tray">${cards.join('')}</div>${S.siege && S.siege.target === op.id ? siegeCardHtml() : ''}<div class="act-row">${finishRow(rowHtml)}</div>${saturatedNote(hvV, tpV)}`);
    setHtml('rightconsole', '');
    return;
  }
  if (!SNS.BASE_BUILDINGS[selBase] || !bldgUnlocked(selBase)) selBase = 'hq';
  const B = SNS.BASE_BUILDINGS[selBase];
  const loadDs = SNS.loadingDropship(S);
  const ready = SNS.readyDropships(S);

  // --- body: the selected building's live state, kept short ---
  let body = '', stat = '', rowHtml = '', showBuyMul = false;
  if (B.id === 'refinery') {
    stat = `<span>${art('hauler', 'alloy', 'xs')}${Math.floor(S.rigs.harv)}/${SNS.rigCap(false, 'harv')} Haulers</span><span>${art('kite', 'power', 'xs')}${Math.floor(S.rigs.tap)}/${SNS.rigCap(false, 'tap')} Kites</span>`;
    body = `<div class="cc-link small">Engines &amp; fuel live in <b>Grow ↗ Pipeline</b>.</div>`;
    const fn = enginesToFuel();
    rowHtml = [
      mkCmd('Q', 'pipe', fn ? `Pipeline · ${fn} to fuel` : 'Open Pipeline', null, 'screen', { s: 'pipeline' }, SNS.systemOpen ? !!SNS.systemOpen(S, 'pipeline') : true, 'hi-gold', 'Opens Grow > Pipeline: every engine, its fuel and Fuel all'),
      mkCmd('W', 'alloy', 'Command', null, 'focus_base', { id: 'hq' }, true, '', 'Back to Forward Command: build, Haulers and Ion Kites'),
    ].join('');
  } else if (B.id === 'barracks') {
    const dr = S.engines.drill, dn = SNS.engineNeed('drill', dr.lvl);
    const ship = barracksShip();
    const synHtml = synergyBadgesHtml({ squads: S.dropships }, true);
    body = `${synHtml}${fleetCardsHtml(true, ship)}${squadTypeHtml(ship)}
      <div class="cc-meters">${trainingBarHtml(c, true)}
        ${meter('good', dr.xp / dn, engineBarText('drill', S.engines.drill), 'eng_drill', true)}
        <div class="cc-link small"><button class="lnkbtn" data-act="screen" data-s="pipeline">Fuel Drill in Pipeline ↗</button></div></div>`;
    showBuyMul = true;
    const fl = SNS.fleetRefitCost(S, c);
    const gcost = SNS.gridCost(S);   // Grid Relay (+2 Bandwidth) lives here now: Bandwidth is what limits troops
    const arOk = SNS.autoRefitUnlocked(S);
    const fillLbl = fl.missing ? `Fill ships (${fl.missing})` : (S.queue.length ? 'All queued' : 'Ships full');
    // troop prices (rules TRAIN_TUNE / LOSS_TUNE): what a seat costs now, what is owed, and why seats stay empty
    const tp = troopPriceInfo(c), LT = SNS.LOSS_TUNE || { price: 1.5 }, TT = SNS.TRAIN_TUNE || { alloySecs: 2 };
    const billTxt = costPlain(fl.cost) ? `${costPlain(fl.cost)}${incomeTxt(fl.cost) ? ` (${incomeTxt(fl.cost)})` : ''}` : 'free, from the reserve';
    const whyTxt = fl.reason === 'bandwidth' ? ` ${bandwidthNote(true)}` : fl.reason === 'cost' ? ` The bank needs ${missingResources(fl.cost).join(' and ')}.` : '';
    const fillTip = fl.missing ? `Queue every missing troop across all Dropships: ${billTxt}.${fl.replacements ? ` ${fl.replacements} of them replace troopers lost in raids, at ${LT.price}x a fresh trooper's price.` : ''}${whyTxt}` : 'Every seat is filled or in training.';
    const arTip = !arOk ? 'Unlocks after your first incursion win' : `Automatically refill Dropship squads when you can afford it (offline too), at the same prices as Fill ships${fl.missing ? `: ${billTxt} for the ${fl.missing} empty seat${fl.missing === 1 ? '' : 's'} now` : ''}.${whyTxt}`;
    if (tp) stat = `<span title="${esc(`The cheapest trooper (a Breaker) costs ${costPlain(tp.fresh)}${incomeTxt(tp.fresh) ? ` (${incomeTxt(tp.fresh)})` : ''}.${tp.floor ? ` From your first Signal Node on, a trooper's Alloy price is at least ${TT.alloySecs} s of your Alloy income for each seat, so troops never become free.` : ''} A replacement for one lost in a raid costs ${costPlain(tp.rep)}.`)}">${ico('scrapper')} Trooper from ${costStr(tp.fresh)}</span>${tp.owed ? `<span class="warn" title="${esc(`${tp.owed} trooper${tp.owed === 1 ? '' : 's'} lost in raids still to replace, at ${LT.price}x the price (Fill ships pays them first)`)}">${tp.owed} to replace · ×${LT.price}</span>` : ''}`;
    rowHtml = [
      mkCmd('Q', 'scrapper', fillLbl, fl.missing ? fl.cost : null, 'refit_fleet', {}, fl.missing > 0, 'hi-blue', fillTip, 'unit:lancer', '', false, fl.missing ? 'Crews empty seats' : 'Ready for raids'),
      mkCmd('W', 'foundry', !arOk ? 'Auto-Refit' : S.autoRefit ? 'Auto-Refit on' : 'Auto-Refit off', null, 'auto_refit', {}, arOk, S.autoRefit ? 'hi' : '', arTip, null, '', false, arOk ? 'Auto-trains losses' : 'Win 1 raid'),
      mkCmd('E', 'grid', 'Grid Relay', gcost, 'grid', {}, SNS.canAfford(S, gcost), 'hi-blue', 'Upgrade the Grid Relay: +2 Bandwidth (troop capacity) and faster power distribution', null, '', false, '+2 Bandwidth'),
      mkCmd('R', 'grid', squadCustom ? 'Done' : 'Customize', null, 'squad_custom', {}, true, '', 'Set your own mix of troops for this ship'),
    ].join('');
  } else if (B.id === 'hangar') {
    // 7 Dec 2026 redesign: one list of ships (shipListHtml), each with its seats now, what the next level gives and one
    // Upgrade button; the command row holds what acts on the whole fleet: Build, Upgrade all, and the squads (Barracks)
    const count = S.dropships.length;
    const stripI = SNS.stripInfo(S), pendB = SNS.stripPendingBuilds(S), stripFull = stripI.busy && stripI.room <= 0;
    const cost = count + pendB >= SNS.MAX_DROPSHIPS ? null : SNS.newDropshipCost(S);
    const missing = cost ? missingResources(cost) : [];
    stat = `<span>${art('dropship', 'drone', 'xs')}${count}/${SNS.MAX_DROPSHIPS}</span><span class="good">${ready.length} ready</span>`;
    const plan = shipUpPlan();
    body = `${shipListHtml()}${reconHtml(c)}`;
    rowHtml = [
      mkCmd('Q', 'compass', 'World Map', null, 'screen', { s: 'world' }, st >= GSTEP.fill, 'hi-gold', st >= GSTEP.fill ? 'Open the Kerros World Map to launch incursions' : 'Fill your first Dropship to unlock the World Map'),
      mkCmd('W', 'drone', cost ? `${stripI.busy ? 'Queue' : 'Build'} Dropship ${count + pendB + 1}` : 'All pads full', cost, 'buy_dropship', {}, !!cost && (stripI.busy ? !stripFull : !missing.length), 'hi', cost ? dropshipTip(cost, missing) + ` It takes ${SNS.fmtSecs(SNS.stripBuildSecs(S))} on the strip${stripI.busy ? ', after the job there now; it is paid when it starts' : ''}.` : `All ${SNS.MAX_DROPSHIPS} landing pads have a ship`, 'dropship', cost ? dropshipTimeHtml(cost) : '', !!cost, cost ? '+1 Raid squad' : ''),
      // one level on each ship, cheapest first, while the money lasts: the label and price say how many that buys now
      plan.all > 1 ? mkCmd('E', 'drone', plan.n && plan.n < plan.all ? `Upgrade ${plan.n} of ${plan.all}` : `Upgrade all ${plan.all}`, plan.n ? plan.cost : plan.total, 'ship_upgrade_all', {}, plan.n > 0, 'hi-gold',
        `One level on each ship that can take one, cheapest first, while the money lasts: ${plan.n ? `${plan.n} of ${plan.all} now` : 'none yet'}. Each level adds seats.`, 'dropship', '', false, '+Seats per ship') : '',
      mkCmd('R', 'scrapper', 'Squads', null, 'focus_base', { id: 'barracks' }, true, '', 'Pick each ship\'s squad and train it at the Barracks', 'unit:lancer'),
    ].join('');
  } else if (B.id === 'lab') {
    const dc = S.engines.decoder, dcn = SNS.engineNeed('decoder', dc.lvl);
    stat = `${rc('data', fmt(S.res.data))}`;
    const RS = researchStartable();
    body = `<div class="cc-meters">${meter('data', dc.xp / dcn, engineBarText('decoder', S.engines.decoder), 'eng_decoder', true)}</div>
      <div class="cc-link small">${RS ? `<b>Idle · Next: ${esc(RS.name)}</b>` : 'Projects &amp; Crew in <b>Grow ↗ Research</b>.'}</div>`;
    rowHtml = [
      mkCmd('Q', 'data', RS ? `Start ${RS.name}` : 'Open Research', RS ? { data: RS.cost } : null, RS ? 'research' : 'screen', RS ? { id: RS.id } : { s: 'research' }, true, 'hi-purp', RS ? 'Start the recommended project' : 'Opens Grow > Research: every project'),
      RS ? mkCmd('W', 'data', 'Open Research', null, 'screen', { s: 'research' }, true, 'hi-purp', 'Opens Grow > Research') : '',
    ].join('');
  } else if (B.id === 'dome') {
    const D = SNS.ensureDome(S);
    stat = `${rc('biomass', fmt(D.biomass))}${D.genomeTotal ? rc('genome', String(D.genome)) : ''}<span class="mute">${SNS.totalRanks(S)} strain levels</span>`;
    body = `<div class="cc-meters">${D.beds.slice(0, 3).map((b, i) => { const St = SNS.STRAINS[b.strain]; return meter('salvage', b.t / St.time, `${esc(St.name)} · Lv.${D.ranks[b.strain].rank}`, 'bed_' + i, true); }).join('')}</div>
      <div class="cc-link small">Manage beds in <b>Grow ↗ Dome</b>.</div>`;
    rowHtml = [mkCmd('Q', 'leaf', domeAlert() ? 'Dome · upgrade ready' : 'Open Dome', null, 'screen', { s: 'dome' }, true, 'hi', 'Opens Grow > Dome: tend beds, splice strains, Lamps and Feed')].join('');
  } else {
    // Forward Command: what to build next, plus the STATIC watch
    const unbuilt = SNS.BUILD_ORDER.filter(id => !SNS.isBuilt(S, id) && rv(id));
    const tCost = SNS.turretCost(S), tCount = SNS.turretCount(S);
    const nextB = SNS.BUILD_ORDER.find(id => SNS.buildingAvailable(S, id) && rv(id));
    const cards = unbuilt.map(id => {
      const plan = SNS.BUILDING_PLANS[id], bMeta = SNS.BASE_BUILDINGS[id];
      const entry = SNS.buildingEntry(S, id);
      const constructing = entry && entry.status === 'building';
      const avail = SNS.buildingAvailable(S, id);
      const afford = avail && (SNS.canAfford(S, plan.cost) || SNS.shortfallQuote(S, plan.cost).ok);   // a shortfall Beryl covers is still buildable
      const reqName = planReqName(plan);
      return buildCard(id, id, bMeta.kind, SHORT_NAME[id] || bMeta.name,
        constructing ? `<span class="cy">${fmtSecs(SNS.buildSecsLeft(entry))} left</span>` : !avail ? `${ico('lock')}<span class="mute">Locked</span>` : `${costStr(plan.cost)}<span class="bt">${fmtSecs(SNS.guideBuildSecs(S, id, plan.time))}${SNS.canAfford(S, plan.cost) ? '' : ` · ${ico('keys')}${SNS.shortfallQuote(S, plan.cost).beryl} fills`}</span>`,
        { building: constructing, disabled: constructing || !afford, focus: id === nextB && afford,
          eff: BUILD_EFF[id] || '',
          tip: constructing ? 'A Rigger drone is building this' : !avail ? `Needs ${reqName}` : plan.line ? `${bMeta.name} · ${plan.line}` : `${bMeta.name} · unlocks ${plan.unlocks}` });
    });
    if (tCost && rv('turret')) cards.push(buildCard('turret', 'turret', 'strike', 'Turret', `${costStr(tCost)}<span class="bt">${fmtSecs(SNS.turretBuildSecs(S) < 60 ? SNS.turretBuildSecs(S) : 120)}</span>`, { disabled: !(SNS.canAfford(S, tCost) || SNS.shortfallQuote(S, tCost).ok), badge: `${tCount}/${SNS.MAX_BASE_TURRETS}`, eff: BUILD_EFF.turret, tip: 'A perimeter Defense Turret against STATIC assaults' }));
    // buildings carry their own Move button in their tabs; turrets have no tab, so they keep a card here
    if (tCount > 0 && rv('turret')) cards.push(buildCard('move', null, 'strike', 'Move Turret', '<span class="mute">Free</span>', { move: true, tip: 'Pick up a turret and set it down somewhere else. Free. (V)' }));
    body = `<div class="build-tray">${cards.join('')}</div>${finishRowHtml()}${staticWatchHtml()}`;
    const hvV = rigView('harv'), tpV = rigView('tap'), hvN = hvV.n, tpN = tpV.n;
    showBuyMul = true;
    const hvQueue = (S.haulerQueue || 0) > 0;
    const hvAt = `${hvV.have + hvV.queued}/${hvV.cap}`;
    const hvGain = hvV.full ? (hvQueue ? `${S.haulerQueue} building` : 'Saturated') : hvQueue ? `${hvAt} · ${S.haulerQueue} building` : `${hvAt} · +${fmt(hvN * 1.0 * c.P('alloy'))}/s`;
    const tpGain = `+${fmt(tpN * 0.4 * c.P('power'))} Power/s`;
    const hvCmd = k => mkCmd(k, 'alloy', hvV.full ? `Haulers ${hvV.have}/${hvV.cap}` : `+${hvN} Hauler`, hvV.cost, 'rig', { k: 'harv', n: hvN }, hvV.can, 'hi', hvV.full ? `Site Saturated (${hvV.cap}/${hvV.cap}) — Upgrade Workshop or expand to a new Outpost` : `Queue Haulers (${Math.round(SNS.haulerBuildSecs ? SNS.haulerBuildSecs(S, c) : 3)}s each, unlimited queue) to bring Alloy in from the Alloy Lodes.${haulerPriceNote() ? ' ' + haulerPriceNote() : ''}`, 'hauler', '', false, hvGain);
    const kiteCmd = k => SNS.isHomeBuilt(S, 'refinery') ? mkCmd(k, 'power', tpV.full ? `Ion Kites ${tpV.have}/${tpV.cap}` : `+${tpN} Ion Kite`, tpV.cost, 'rig', { k: 'tap', n: tpN }, tpV.can, 'hi', tpV.full ? `Site Saturated (${tpV.cap}/${tpV.cap}) — Upgrade Workshop or expand to a new Outpost` : 'Fly Ion Kites over the Updraft Vents to draw Power', 'kite', '', false, tpV.full ? 'Saturated' : `${tpV.have}/${tpV.cap} · ${tpGain}`) : '';
    const hvC = k => rv('hauler') ? hvCmd(k) : '', kiteC = k => rv('kite') ? kiteCmd(k) : '';   // beta.23 item 16
    // #795 #10: Keep Forward Command bottom row strictly economy units (+Hauler / +Ion Kite) — no duplicate Build Hub / Build Dome button!
    rowHtml = [hvC('Q'), kiteC('W')].filter(Boolean).join('');
    body += saturatedNote(hvV, tpV);
  }

  // every building but Forward Command carries its own Move button (the HQ is anchored to the relay)
  const mvChk = B.id !== 'hq' ? SNS.canMoveBuilding(S, B.id) : null;
  const moveBtn = mvChk ? `<button class="btn mv-btn${moveId === B.id ? ' active' : ''}" data-act="move_building" data-id="${B.id}" ${mvChk.ok ? '' : 'disabled'} title="${esc(mvChk.ok ? `Pick up the ${B.name} and set it down somewhere else. Free.` : mvChk.reason)}">${ico('base')} Move</button>` : '';
  const center = `${outpostBarHtml()}${ctxTabsHtml()}${head(B.id, B.kind, B.name, B.desc, stat, (showBuyMul && rv('mult') ? buyMulBar() : '') + moveBtn)}${B.id === 'hq' && defenseAlertUp() ? defenseCardHtml() : ''}${body}${B.id === 'hq' && !defenseAlertUp() ? defenseCardHtml() : ''}${rowHtml ? `<div class="act-row">${finishRow(rowHtml)}</div>` : ''}`;
  setDeck('centerconsole', center);

  // Fleet card: ships, readiness and the way to the World Map
  // Owner (9 Dec 2026): a Beryl button right above the Fleet card finishes every queued troop at once
  const tq = SNS.troopFinishQuote(S);
  const trainBtn = tq ? `<button class="btn finish-btn ${tq.ok ? 'buy' : ''}" data-act="finish_training" ${tq.ok ? '' : 'disabled'} title="Finish all ${tq.count} troop${tq.count === 1 ? '' : 's'} in training now for ${tq.price} Beryl, or let the barracks finish them free.">Finish all training · ${ico('keys')}${tq.price} Beryl <span class="mute">(${fmtSecs(guideTrainSecs())} left)</span></button>` : '';
  const fleet = (SNS.isHomeBuilt(S, 'hangar') ? `<div class="fleet-card">
      <div class="fc-top">${art('dropship', 'drone', 'md')}<div><b>Fleet</b><span>${ready.length}/${S.dropships.length} ready</span></div></div>
      <div class="fc-ships">${S.dropships.map(d => { const n = SNS.seatsOf(d.units), capN = SNS.shipCap(d); return `<i class="${d.status === 'ready' ? 'rdy' : n ? 'part' : ''}" title="${esc(d.name)}: ${n}/${capN} aboard"></i>`; }).join('')}</div>
      <button class="btn ${ready.length ? 'primary' : ''}" data-act="screen" data-s="world">${ico('compass')} World Map <kbd>M</kbd></button>
    </div>` : '');
  setDeck('rightconsole', (trainBtn ? `<div class="train-wrap">${trainBtn}</div>` : '') + fleet);
}

// ---------------------------------------------------------------- INCURSION HUD, SQUAD DECK & LANTERN DECK
function raidClock(R) {
  const t = Math.max(0, Math.ceil(R.timeLeft != null ? R.timeLeft : 180));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
// The steps of an incursion. With the rules' stages (SNS.raidStageInfo, 6 Dec 2026): topple the Static Masts (they seal
// the Quota Core), break the firewall, hold the uplink ring. Without them: firewall, uplink, node online. `short` is the
// phone's one-line hint (its header has no room for the title and sub line).
const crackPct = () => Math.round(((SNS.STAGE_TUNE && SNS.STAGE_TUNE.crack) || 0.15) * 100);
const razeStandPct = () => Math.round(((SNS.GALAXY_TAKE && SNS.GALAXY_TAKE.stand) || 0.3) * 100);
function multiCoreInfo(R) {
  if (!R) return null;
  const cores = (R.buildings || []).filter(b => b.isCore);
  const total = Math.max(R.coresTotal || 0, cores.length);
  if (total <= 1) return null;
  const alive = cores.filter(b => !b.destroyed && !b.converted).length;
  const down = R.coresDown != null ? R.coresDown : Math.max(0, total - alive);
  const c0 = cores[0], cname = String((c0 && c0.name) || '');
  const label = R.faction === 'abyssal' || /conch/i.test(cname) ? 'Conches'
    : R.faction === 'vex' || /hatcher|hive|nest/i.test(cname) ? 'Hatcheries'
    : R.faction === 'archon' || /spire/i.test(cname) ? 'Spires'
    : 'Cores';
  let hpNow = 0, hpMax = 0;
  for (const c of cores) {
    hpNow += (c.destroyed || c.converted) ? 0 : Math.max(0, c.hp || 0);
    hpMax += Math.max(1, c.maxHp || 1);
  }
  const frac = hpMax > 0 ? Math.max(0, Math.min(1, hpNow / hpMax)) : (total ? Math.max(0, (total - down) / total) : 0);
  return { total, down, alive, label, frac, cores };
}
function multiCoreChip(R) {
  const mc = multiCoreInfo(R);
  if (!mc || R.status !== 'active') return '';
  return `<div class="rh-resp rr-cores" title="${esc(`${mc.down} of ${mc.total} ${mc.label} destroyed (${mc.alive} remaining)`)}">${ico('threat')}<span>${esc(mc.label)} ${mc.down}/${mc.total}</span></div>`;
}
function dropZoneActive(R) {
  if (!R || R.status !== 'active' || !R.dropZones) return false;
  return Array.isArray(R.dropZones) ? R.dropZones.length > 0 : !!R.dropZones;
}
function dropZoneChip(R) {
  if (!dropZoneActive(R)) return '';
  const scouting = !R.clockOn || R.squads.some(q => q.state === 'orbit');
  if (!scouting) return '';
  return `<div class="rh-resp rr-dropzone" title="Restricted landing: drop inside the green zone">${ico('compass')}<span class="rr-long">Restricted landing: drop inside the green zone</span><span class="rr-short">Drop inside highlighted zone</span></div>`;
}
function phaseShiftChip(R) {
  if (!R || R.status !== 'active' || !R.phaseAnchors) return '';
  if (Array.isArray(R.phaseAnchors) && !R.phaseAnchors.length) return '';
  const left = typeof R.phaseTimer === 'number' ? R.phaseTimer
    : typeof R.phaseShiftIn === 'number' ? R.phaseShiftIn
    : typeof R.phaseNext === 'number' ? Math.max(0, R.phaseNext - (R.t || 0))
    : (R.phaseAnchors && typeof R.phaseAnchors.nextIn === 'number') ? R.phaseAnchors.nextIn
    : (R.phaseAnchors && typeof R.phaseAnchors.timer === 'number') ? R.phaseAnchors.timer : null;
  const s = left != null && isFinite(left) ? Math.max(0, Math.ceil(left)) : null;
  const soon = s != null && s <= 5;
  const txt = s != null ? `Phase-shift in ${s}s` : 'Phase-shift active';
  return `<div class="rh-resp rr-phase${soon ? ' soon' : ''}" title="Target core shifts between phase anchors on a timer">${ico('sub')}<span class="rr-long">${txt}</span><span class="rr-short">${s != null ? `Shift ${s}s` : 'Phase-shift'}</span></div>`;
}
const COALITION_FIDS = ['archon', 'synod', 'mycelia', 'brood', 'abyssal'];
function coalitionAllyInfo(R) {
  if (!R || R.status !== 'active' || R.coalitionUsed) return null;
  if (typeof SNS.coalitionAlly === 'function') {
    const a = SNS.coalitionAlly(S, R);
    if (a) return typeof a === 'string' ? { fid: a, name: galShortName(a), color: galFacColor(a) } : a;
  }
  const emps = S && S.galaxy && S.galaxy.empires;
  if (!emps) return null;
  for (const f of COALITION_FIDS) {
    const E = emps[f];
    if (!E || E.broken || f === R.faction) continue;
    if (E.treaty >= 2 || (typeof E.rel === 'number' && E.rel >= 90)) {
      return { fid: f, name: galShortName(f), color: galFacColor(f) };
    }
  }
  return null;
}
function raidObjective(R) {
  const mc = multiCoreInfo(R);
  const core = mc ? (mc.cores.find(b => !b.destroyed && !b.converted) || mc.cores[0]) : R.buildings.find(b => b.isCore);
  const fw = mc ? mc.frac : (core ? Math.max(0, core.hp / core.maxHp) : 0);
  // an alien target's masts and core carry its faction's names (Spore Spires round the Mycelia Heart, and so on)
  const target = R.reclaimId ? 'Outpost Relay' : mc ? mc.label : (core && core.name) || 'Quota Core', coreW = target.split(' ').pop().toLowerCase();
  const mast1 = R.buildings.find(b => b.type === 'mast'), mastsN = `${(mast1 && mast1.name) || 'Static Mast'}s`, mastsW = mastsN.split(' ').pop().toLowerCase();
  const I = typeof SNS.raidStageInfo === 'function' ? SNS.raidStageInfo(R) : null;
  const steps = I && I.steps && I.steps.length ? I.steps : ['Firewall', 'Uplink', 'Online'];
  const base = { steps, skip: I && !I.masts ? [0] : [] };   // a base with no Static Mast starts at the firewall
  // a living world (sim R.raze, 7 Dec 2026): its heart dies, the rest withers, and SIGNAL's colony ships land after the battle
  if (R.razed) return Object.assign(base, { step: steps.length + 1, title: `${target} destroyed`, sub: `${R.witheredCount || 0} structures withered · SIGNAL's colony ships land after the battle`, frac: 1, cls: 'won', short: `${galCap1(coreW)} destroyed` });
  if (R.overwritten || R.status === 'victory') return Object.assign(base, { step: I ? steps.length + 1 : 3, title: R.reclaimId ? 'Outpost reclaimed' : 'Signal Node online', sub: `${R.convertedCount || 0} structures changed sides`, frac: 1, cls: 'won', short: I ? (R.reclaimId ? 'Outpost reclaimed' : 'Node online') : '' });
  if (R.uplink) {
    const U = R.uplink, f = Math.min(1, U.progress / U.need);
    // contested (sim UPLINK_TUNE.contest, 7 Dec 2026): awake STATIC troops in the ring stall the uplink, so the line says how
    // many and what clears them; otherwise the seconds left at this speed (the hold is about 10 s)
    const foes = U.holders ? (U.foes || 0) : 0, rate = U.rate || SNS.uplinkRate(U.holders), left = Math.max(1, Math.ceil((U.need - U.progress) / Math.max(0.05, rate)));
    if (foes) return Object.assign(base, {
      step: I ? 3 : 2, title: `Uplink contested · ${Math.round(f * 100)}%`, frac: f, cls: 'contest', contest: true,
      sub: `${foes} STATIC troop${foes === 1 ? '' : 's'} in the ring stall${foes === 1 ? 's' : ''} the uplink${caretLegacy() ? ' · clear them out' + (bcOpen('blackout') ? ' or Blackout them' : '') : ''}`,
      short: I ? `Contested${caretLegacy() ? ' · clear the ring' : ''} · ${Math.round(f * 100)}%` : '',
    });
    return Object.assign(base, {
      step: I ? 3 : 2, title: `Hold the uplink ring · ${Math.round(f * 100)}%`, frac: f, cls: U.holders ? 'up' : 'decay',
      sub: U.holders ? `${U.holders} unit${U.holders === 1 ? '' : 's'} in the ring · about ${left} s left${U.holders < 16 ? ' · more troops, faster' : ''}` : U.progress > 0 ? 'Nobody in the ring: the uplink is slipping' : `Get troops into the ring around the ${target}`,
      short: I ? `${Math.round(f * 100)}% · ${U.holders ? `Hold the ring · ${left} s left` : U.progress > 0 ? 'Uplink slipping · ring empty' : 'Get troops into the ring!'}` : '',
    });
  }
  const pulseWarning = caretLegacy() ? 'Purge pulse charging · Move out of the red ring, then Hold' : 'Purge pulse charging · squads in the red ring are in range';
  const pulseShort = caretLegacy() ? 'Pulse! Move out, then Hold' : 'Purge pulse charging';
  const masts = R.totalMasts || 0;
  if (I && I.id === 'masts') {
    const up = Math.max(0, masts - (I.mastsDown || 0));
    return Object.assign(base, { step: 1, title: `Topple the ${mastsN} · ${I.mastsDown || 0}/${masts} down`, frac: masts ? up / masts : 0, cls: 'fw',
      sub: `The ${mastsW} seal the ${target} · each one down cracks its ${R.raze ? 'shell' : 'firewall'} ${crackPct()}%`,
      short: `Topple the ${mastsW} · ${up} left · ${mc ? `${mc.label} sealed` : `the ${coreW} is sealed`}` });
  }
  if (mc) {
    const P = I && I.pulse, PW = R.purgeWarn, fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[R.faction];
    const team = PW ? (fr && fr.unitLabel ? `${PW.n} ${fr.unitLabel}` : `${PW.n} defenders`) : '';
    return Object.assign(base, {
      step: (I && I.step) || 2, title: `Destroy ${mc.label} · ${mc.down}/${mc.total}`, frac: fw, cls: 'fw', pulse: P, purge: !!PW,
      sub: P && P.charging ? pulseWarning : PW ? `${team} rush in next` : `${mc.alive} of ${mc.total} ${mc.label} remaining · destroy every core to collapse the base`,
      short: P && P.charging ? pulseShort : `${mc.label} ${mc.down}/${mc.total}`,
    });
  }
  if (I && R.raze) {
    const P = I.pulse, PW = R.purgeWarn, fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[R.faction], sp = razeStandPct(), pct = Math.round(fw * 100);
    const team = PW ? (fr && fr.unitLabel ? `${PW.n} ${fr.unitLabel}` : `${PW.n} defenders`) : '';
    if (I.id === 'stand') return Object.assign(base, { step: I.step || 3, title: `Destroy the ${target} · ${pct}% left`, frac: fw, cls: 'fw',
      sub: `Its last stand · kill the ${coreW} and the whole base withers`, short: `Last stand · kill the ${coreW} · ${pct}%` });
    return Object.assign(base, { step: I.step || 2, title: `Break the ${target} · ${pct}% left`, frac: fw, cls: 'fw', pulse: P, purge: !!PW,
      sub: P && P.charging ? pulseWarning : PW ? `${team} rush in next${caretLegacy() ? ' · keep your squads together' : ''}` : P && !P.held ? `Purge pulse in ${Math.ceil(P.next)} s · at ${sp}% the ${coreW} makes its last stand` : `At ${sp}% the ${coreW} makes its last stand${R.teams && R.teams.purge && R.teams.purge.n ? `: ${R.teams.purge.n} defenders rush in` : ''}`,
      short: P && P.charging ? pulseShort : PW ? 'Last stand next · regroup' : `Shoot the ${coreW} · ${pct}% left` });
  }
  if (I) {
    const P = I.pulse, PW = R.purgeWarn, fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[R.faction];
    // the purge team's warning (sim R.purgeWarn, 7 Dec 2026): from a few seconds before the break, the line says what's next
    const team = PW ? (fr && fr.unitLabel ? `${PW.n} ${fr.unitLabel}` : `Purge team of ${PW.n}`) : '';
    // the phone line fits one row of the HUD (about 34 characters): no count, "Purge team next · to the ring"
    const teamS = fr && fr.unitLabel ? fr.unitLabel.charAt(0).toUpperCase() + fr.unitLabel.slice(1) : 'Purge team';
    return Object.assign(base, { step: 2, title: `Break the firewall · ${Math.round(fw * 100)}% left`, frac: fw, cls: 'fw', pulse: P, purge: !!PW,
      sub: P && P.charging ? pulseWarning : PW ? `${team} next${caretLegacy() ? ' · gather your squads at the ring' : ''}` : !P ? `Shoot the ${target} down to 0%` : P.held ? `Purge pulse held while the ${coreW} is stunned` : `Purge pulse in ${Math.ceil(P.next)} s · it hits every trooper at the ${coreW}'s foot`,
      short: P && P.charging ? pulseShort : PW ? `${teamS} next${caretLegacy() ? ' · to the ring' : ''}` : !P ? `Shoot the ${coreW} down · ${Math.round(fw * 100)}% left` : P.held ? `Shoot the ${coreW} · pulse held` : `Shoot the ${coreW} · pulse in ${Math.ceil(P.next)} s` });
  }
  return Object.assign(base, {
    step: 1, title: `Break the firewall · ${Math.round(fw * 100)}%`, frac: fw, cls: 'fw',
    sub: masts ? `${mastsN} down ${R.mastsDown || 0}/${masts} · each one cracks the firewall 15%` : `Shoot the ${target} down to 0%`,
  });
}
// beta.20 items 8-14: the raid rating. Three pips (half the base down, the core overwritten, every structure down before it fell).
const MARK_NAMES = ['Half the base destroyed', 'Core overwritten', 'Everything destroyed before the core fell'];
function markPips(marks, held) {
  return `<span class="pips" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${marks[i] ? 'on' : ''}${held != null && (held >> i & 1) && !marks[i] ? ' had' : ''}"></i>`).join('')}</span>`;
}
// the marks a base holds (sim baseHeld bit mask) as pips; tests nav task 12 reads the 'n of 3' text
function heldMarks(b) { const m = SNS.baseHeld ? SNS.baseHeld(b) : 0; return [!!(m & 1), !!(m & 2), !!(m & 4)]; }
function heldPips(b) {
  if (!b || b.test || !SNS.baseHeld) return '';
  const mk = heldMarks(b), n = mk.filter(Boolean).length;
  return `<span class="mk-held" title="Marks held on ${esc(b.name)}: ${n} of 3 (${MARK_NAMES.join(' · ')})" data-marks="${n}">${markPips(mk, null)}<span class="sr-only">${n} of 3</span></span>`;
}
function ratingLine(R) {
  if (!SNS.ratingApplies || !SNS.ratingApplies(S, R)) return '';
  const r = SNS.raidRating(R), pct = Math.round(r.pct * 100);
  const need = !r.marks[0] ? `${MARK_NAMES[0]} (50%)` : !r.marks[1] ? MARK_NAMES[1] : !r.marks[2] ? `${MARK_NAMES[2]} (100%)` : 'All three marks';
  return `<div class="rh-rate" title="Raid rating: ${esc(MARK_NAMES.join(' · '))}. Next: ${esc(need)}. Each mark raises this raid's loot, and the first time you earn one on a base it pays a bonus.">${markPips(r.marks)}<span>${pct}% down</span><span class="mute">${fmt(r.score)} pts</span></div>`;
}
// score popups: +10 per unit, +25 per structure ... float up from where it happened, once each
function scorePops(R) {
  if (!R || !R.fx || !window.World || !World.projectGround) return;
  const host = $('raidpops') || (() => { const e = document.createElement('div'); e.id = 'raidpops'; e.className = 'raidpops'; ($('view') || document.body).appendChild(e); return e; })();
  for (const fx of R.fx) {
    if (fx.kind !== 'score' || fx.shown) continue;
    fx.shown = true;
    const p = World.projectGround(fx.x, fx.y, 1);
    if (!p || !p.front) continue;
    const el = document.createElement('span');
    el.className = 'scorepop'; el.textContent = fx.text;
    const r = host.getBoundingClientRect();
    el.style.left = Math.round(p.x - r.left) + 'px'; el.style.top = Math.round(p.y - r.top) + 'px';
    host.appendChild(el);
    setTimeout(() => el.remove(), 1400);
    if (host.children.length > 24) host.firstChild.remove();
  }
}
function renderRaidHud() {
  const R = S.raid;
  if (!R) return;
  caretRaidTick(R);   // Caret's corner line, when a lesson applies
  const activeSq = R.squads.find(q => q.id === R.selectedSquadId);
  const lootPills = ['alloy', 'power', 'data', 'salvage', 'keys']
    .filter(k => (R.loot[k] || 0) > 0)
    .map(k => rc(k, '+' + fmt(R.loot[k]))).join(' ');
  const ints = Object.values(R.intercepts || {}).reduce((a, b) => a + b, 0);
  const obj = raidObjective(R);
  const low = R.clockOn && R.timeLeft < 30;
  const steps = obj.steps.map((n, i) => obj.skip.includes(i) ? `<span class="ob-step skip" title="No Static Masts at this base">${i + 1} ${n}</span>`
    : `<span class="ob-step ${obj.step === i + 1 ? 'on' : obj.step > i + 1 ? 'done' : ''}">${i + 1} ${n}</span>`).join('<i class="ob-sep">›</i>');
  const nextShip = R.squads.find(q => q.state === 'orbit');
  const fee = nextShip ? SNS.launchCost(S, R, nextShip) : 0;
  const group = R.selAll ? R.squads.filter(q => q.state === 'deployed') : [];
  let survivors = 0, totalHp = 0, maxHp = 0;
  if (group.length > 1) {
    for (const squad of group) {
      for (const member of squad.members) {
        if (member.hp > 0) survivors++;
        totalHp += Math.max(0, member.hp);
        maxHp += member.maxHp;
      }
    }
  }
  const groupHealth = maxHp ? Math.round(100 * Math.min(1, totalHp / maxHp)) : 0;
  // #795 #4: Hide empty "none yet" Loot group until loot > 0; #16: "Back to Map (free)" while scouting before any launch
  const scoutingFree = R.status === 'active' && !R.clockOn && !R.squads.some(q => q.state !== 'orbit');
  const lootGroupHtml = R.test
    ? `<div class="rh-group"><span class="small mute" title="A Proving Grounds simulation pays no loot">Sim</span></div>`
    : (lootPills || ints)
      ? `<div class="rh-group"><span class="rh-lbl">Loot</span>${lootPills}${ints ? `<span class="chip" title="Intercepts captured">${ico('sub')}${ints}</span>` : ''}</div>`
      : '';
  const exitBtnHtml = R.status === 'victory'
    ? `<button class="btn primary" data-act="raid_extract">${ico('drone')} Head Home</button>`
    : scoutingFree
      ? `<button class="btn" data-act="raid_back_free" title="No squads launched yet — return to the Map for free">${ico('compass')} Back to Map (free)</button>`
      : `<button class="btn warn" data-act="raid_extract"${R.status === 'active' && SNS.RAID_LOOT_TUNE ? ` title="${esc(`Pull out now: you keep ${lootPct('pullOut')} of the loot so far and no Beryl. Win the raid to keep it all.`)}"` : ''}>${ico('drone')} Pull Out${R.status === 'active' && SNS.RAID_LOOT_TUNE ? `<span class="po-keep">keep ${lootPct('pullOut')}</span>` : ''}</button>`;
  const slowOn = (R.speedScale != null ? R.speedScale : 1) < 0.99;
  const speedBtnHtml = R.status === 'active'
    ? `<button class="raid-speed-btn${slowOn ? ' on' : ''}" data-act="raid_speed" aria-pressed="${slowOn}" title="${slowOn ? 'Tactical Slow active (0.5×) — tap to return to 1×' : 'Switch to 0.5× Tactical Slow for precise micro-control'}">${slowOn ? '0.5×' : '1×'}</button>`
    : '';
  const synHudHtml = synergyBadgesHtml(R, true);
  setHtml('raidhud', `
    <div class="rh-side">
      ${tok('threat', 'sm')}
      <div class="rh-title">
        <b class="num">${esc(R.name)} <span class="mute rh-mk" style="font-size:calc(11px*var(--ts,1))">Mk.${R.tier || 1}</span></b>
        <div class="ob-steps">${steps}</div>
        <div class="rh-sub">${esc(obj.title)} · ${esc(obj.sub)}</div>
        <div class="rh-bar ob-${obj.cls}"><i style="width:${Math.round(obj.frac * 100)}%"></i></div>
        ${obj.short ? `<div class="rh-hint${(obj.pulse && obj.pulse.charging) || obj.purge || obj.contest ? ' warn' : ''}">${esc(obj.short)}</div>` : ''}
      </div>
    </div>
    <div class="rh-center">
      <div class="raidclock ${R.clockOn ? '' : 'scout'} ${low ? 'low' : ''}">${R.clockOn ? raidClock(R) : 'SCOUTING'}</div>
      <div class="rh-prog">${R.convertedCount ? `${R.convertedCount} converted · ` : ''}${R.destroyedCount}/${R.totalBuildings} destroyed</div>
      ${ratingLine(R)}
      ${multiCoreChip(R)}${dropZoneChip(R)}${phaseShiftChip(R)}${respChip(R)}${wardChip(R)}${synHudHtml}
      ${group.length > 1 ? `<div class="rh-prog rh-group-health" title="Combined remaining HP as a share of maximum HP for the selected deployed squads">${survivors} surviving ${survivors === 1 ? 'unit' : 'units'} · ${groupHealth}% health</div>` : ''}
    </div>
    <div class="rh-side rh-right">
      <div class="rh-group" title="${fee ? `Your Power. Launching the next dropship burns ${fee}.` : 'Your Power'}"><span class="rh-lbl">Power</span>${rc('power', fmt(S.res.power))}${fee ? `<span class="small rh-fee" style="color:${S.res.power >= fee ? '#a7f3d0' : '#fecaca'}">launch ${fee}</span>` : ''}</div>
      ${lootGroupHtml}
      ${speedBtnHtml}
      ${exitBtnHtml}
    </div>`, true);
  const tipEl = $('raidtip');

  const orbitLeft = R.squads.filter(q => q.state === 'orbit').length;
  const activeAb = R.activeAbility && SNS.BROADCASTS[R.activeAbility];
  const tip = R.status !== 'active' ? (R.overwritten ? 'Node online · Keep raiding for 3 marks, or tap Head Home' : R.razed ? 'Heart destroyed · Tap Head Home (colony ships inbound)' : 'Incursion over')
    : activeAb ? (R.lantern && R.lantern.signal < bcCost(R, activeAb.id)
      ? `${activeAb.name} armed · charging ${Math.floor(R.lantern.signal)}/${bcCost(R, activeAb.id)} Signal · ${raidUsesTouch ? 'tap' : 'click'} to fire once it fills · ${raidUsesTouch ? 'tap it again' : 'right-click'} to cancel`
      : `${activeAb.name} armed · ${raidUsesTouch ? 'tap' : 'click'} to fire · ${raidUsesTouch ? 'tap it again' : 'right-click'} to cancel`)
    : raidMoveArm && ordSquads(R).length ? `Move armed · ${raidUsesTouch ? 'tap' : 'click'} ground to move directly · ${raidUsesTouch ? 'tap Move again' : 'right-click or Esc'} to cancel`
    : R.selAll || activeSq?.state === 'deployed'
      ? `${R.selAll ? 'All deployed squads' : activeSq.name} selected · Tap/right-click ground to move · tap/click a building to focus fire${ordersOn() && !raidUsesTouch ? ' · H hold · X retreat' : ''}`
    : activeSq?.state === 'orbit' ? (dropZoneActive(R) ? 'Restricted landing: drop inside the green zone' : phoneLayout() ? `Press Launch on a squad card, or tap the outer ring` : `Press Launch on a squad card, or ${raidUsesTouch ? 'tap' : 'click'} the outer ring${R.beacons && R.beacons.some(b => b.hp > 0) ? ' or a Relay Beacon bubble' : ''} to land ${activeSq.name} yourself (${orbitLeft} ship${orbitLeft === 1 ? '' : 's'} ready)`)
    : activeSq?.state === 'dropping' ? `${activeSq.name} inbound…`
    : 'Select a squad below';
  const cameraControls = raidUsesTouch ? 'Drag to pan · Pinch to zoom' : 'Drag to pan · Scroll to zoom';
  const controls = raidUsesTouch ? cameraControls
    : `${activeAb ? '' : 'Left click to select or inspect · '}A selects all deployed squads · ${cameraControls}`;
  const phone = phoneLayout();
  const scout = !R.clockOn ? (phone ? ' · the clock starts on launch' : ' · The clock starts on your first launch or broadcast') : '';
  // camera and hotkey help only while scouting, before the clock starts (it is all in Help too); a phone keeps one short line
  const tipTxt = R.status === 'active' ? `${phone && !R.clockOn ? 'Scouting · ' : ''}${tip}${scout}${R.clockOn || phone ? '' : ' · ' + controls}` : tip;
  // on a phone the line steps aside once the fight is under way, unless a broadcast is armed
  tipEl.classList.toggle('quiet', phone && R.clockOn && !activeAb && !raidMoveArm && R.status === 'active');
  if (tipEl.textContent !== tipTxt) { tipEl.textContent = tipTxt; raidFx.tipAt = performance.now(); }
  renderRaidFeed(R);
  scorePops(R);
  // the hint steps back once it has been read; any change brings it forward again
  tipEl.classList.toggle('dim', performance.now() - (raidFx.tipAt || 0) > 7000 && R.clockOn);
}

// The warded heart in the raid header (7 Dec 2026): a chip under the clock while the ward holds (the feed says when it breaks)
function wardChip(R) {
  if (!R.ward || R.status !== 'active') return '';
  const core = R.buildings.find(b => b.isCore && b.ward && !b.destroyed && !b.converted);
  return core ? `<div class="rh-resp rr-ward" title="${esc(wardTip(core.name))}">${ico('garrison')}<span class="rr-long">Warded heart · ${WARD_LINE}</span><span class="rr-short">Warded · Spike, Wave or Blackout</span></div>` : '';
}
// The Quota response in the raid header (6 Dec 2026): before the first drop, the fuse, a print held by Blackout, the team
// on the field, then a few seconds of "stopped". The sim keeps R.resp = { f, per, delay, at, done, printed, stopped }.
function respChip(R) {
  const P = R.resp;
  if (!P || R.status !== 'active') return '';
  const now = R.t || 0;
  const bays = R.buildings.filter(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent);
  const two = bays.length > 1, bay = two ? 'the Reprint Bays' : 'the Reprint Bay';
  const chip = (cls, long, short, tip) => `<div class="rh-resp rr-${cls}" title="${esc(tip)}" style="${pulsePhase()}">${ico('threat')}<span class="rr-long">${esc(long)}</span><span class="rr-short">${esc(short)}</span></div>`;
  const legacy = caretLegacy();
  const why = `Your fleet out-guns this base, so ${bay} print${two ? '' : 's'} a response team sized to your fleet ${P.delay} s after your first drop or broadcast.`;
  const what = legacy ? `${why} Break ${two ? 'them' : 'it'} first${bcOpen('blackout') ? '. Blackout holds the print for 5 s, so fire it late in the countdown' : ''}.` : why;
  // while scouting, the bay puzzle leads the chip: its name and short counter (the full counter in the tooltip)
  const V = bayVariantInfo(R.bayVariant);
  if (!P.done && bays.length) {
    if (P.at == null) return V && legacy ? chip('warn', `${V.name} · ${V.short} · response ${P.delay} s after your first drop or broadcast`, `${V.name} · ${V.short}`, `${V.name}: ${V.counter} ${what}`)
      : chip('warn', `Response team ${P.delay} s after your first drop or broadcast`, `Response ${P.delay}s after drop`, what);
    if (bays.every(b => b.stunT > 0)) return chip('held', 'Blackout is holding the print', 'Print held', what);
    const left = Math.max(0, Math.ceil(P.at - now));
    // Blackout stuns a bay for 5 s, so it only covers the print once the fuse is that short; before then, break it
    const advice = legacy ? ` · break ${bcOpen('blackout') && P.at - now <= 5 ? 'or Blackout ' : ''}${two ? 'the bays' : 'the bay'}` : '';
    return chip('live', `Response team in ${left} s${advice}`, `Response in ${left}s`, what);
  }
  const team = (R.defenders || []).filter(d => d.resp && d.hp > 0).length;
  if (team) return chip('team', `Response team · ${team} left`, `Response · ${team} left`, 'Heavies printed by the Reprint Bay, sized to your fleet.');
  const stop = P.stopped && (R.events || []).find(e => e.resp && e.kind === 'milestone');
  if (stop && now - stop.t < 10) return chip('stop', 'Response team stopped', 'Response stopped', 'The Reprint Bay fell before it printed.');
  return '';
}

// ---------------------------------------------------------------- Incursion feed + callouts: what just happened, in words
const RAID_EV_ICO = { alert: '!', razed: '✕', loot: '+', mast: '⚡', convert: '⇄', milestone: '◆', stage: '▲', victory: '★', warn: '⚠', notice: 'i', loss: '☠', defeat: '■' };
const raidFx = { R: null, lastEvent: 0, queue: [], showing: null, timer: 0, uplink: 0, tipAt: 0, ghost: {}, hp: {}, hurtAt: {}, hpHist: {} };
function clearRaidFeed() {
  clearTimeout(raidFx.timer);
  raidFx.R = null;
  raidFx.queue = [];
  raidFx.showing = null;
  $('raidcallout').hidden = true;
  $('view').classList.remove('raid-banner');
}
function renderRaidFeed(R) {
  if (raidFx.R !== R) {
    clearRaidFeed();
    raidFx.R = R; raidFx.lastEvent = 0; raidFx.uplink = 0; raidFx.ghost = {}; raidFx.hp = {}; raidFx.hurtAt = {}; raidFx.hpHist = {};
    $('toast').replaceChildren();
    if (R.status === 'active') raidCallout({ kind: 'intro', text: R.name, kicker: R.reclaimId ? 'Reclaim Incursion' : R.planetId ? `Star Chart · Mk.${R.tier || 1}${R.raze ? ' · a living world' : ''}` : `${R.test ? 'Simulation' : 'Kerros'} · Mk.${R.tier || 1}`, sub: R.clockOn ? (R.stage === 'masts' ? raidObjective(R).sub.split(' · ')[0] : `${R.raze ? 'Destroy the' : 'Break the firewall at the'} ${R.reclaimId ? 'Outpost Relay' : ((R.buildings.find(b => b.isCore) || {}).name || 'Quota Core')}`) : 'Scout the base, then launch a dropship to start the clock' });
  }
  const evs = R.events || [];
  const feedText = e => caretLegacy() ? e.text : e.statusText || e.text;
  for (const e of evs) {
    if (e.id <= raidFx.lastEvent) continue;
    raidFx.lastEvent = e.id;
    if (e.resp && (e.kind === 'milestone' || /deployed/i.test(e.text))) {
      // the Quota response: the print and the stop each get a callout (the queue shows one at a time)
      const [head, ...rest] = String(e.text).split(' · ');
      raidCallout({ kind: e.kind === 'milestone' ? 'milestone' : 'resp', kicker: 'Quota response', text: head, sub: rest.join(' · ') });
      SFX.play(e.kind === 'milestone' ? 'milestone' : 'sweep_warn');
    } else if (e.purge) {
      // the purge team's warning (7 Dec 2026, playtests: it wiped squads nobody had told about it)
      const [head, ...rest] = String(feedText(e)).split(' · ');
      raidCallout({ kind: 'resp', kicker: R.raze ? 'Last stand next' : 'Purge team next', text: head, sub: rest.join(' · ') });
      SFX.play('sweep_warn');
    } else if (e.kind === 'milestone' || e.kind === 'victory' || e.kind === 'defeat' || e.kind === 'loss') {
      raidCallout(e);
      SFX.play(e.kind);
    } else if (e.kind === 'stage') {
      const RS = (R.raze && SNS.RAZE_STAGES) || SNS.RAID_STAGES || [], st = RS.findIndex(x => x.id === e.stage);
      raidCallout({ kind: 'milestone', kicker: st >= 0 ? `Stage ${st + 1} · ${RS[st].name}` : 'Next stage', text: e.text, sub: e.sub });
    }
  }
  const step = R.uplink ? Math.floor(4 * R.uplink.progress / R.uplink.need) : 0;
  if (step > raidFx.uplink && step < 4 && R.status === 'active') SFX.play('uplink', step);
  raidFx.uplink = step;
  const now = R.t || 0;
  const recent = evs.filter(e => now - e.t < 9 && e.kind !== 'loot' && !(R.clockOn && e.kind === 'notice' && /Scouting/i.test(e.text))).slice(-5);
  setHtml('raidfeed', recent.map(e =>
    `<div class="rf-row rf-${e.kind}"><i>${RAID_EV_ICO[e.kind] || '•'}</i><span>${esc(fmtNums(feedText(e)))}</span></div>`).join(''));
  recent.forEach((e, i) => {
    const age = now - e.t;
    $('raidfeed').children[i].style.opacity = Math.min(1, (9 - age) / 3).toFixed(2);
  });
}
function raidCallout(e) {
  // the end of the battle cuts the queue: a stage banner still up must not tell a won (or lost) fight to keep going
  if (e.kind === 'victory' || e.kind === 'defeat') { raidFx.queue = []; if (raidFx.showing) { clearTimeout(raidFx.timer); raidFx.showing = null; } }
  raidFx.queue.push(e);
  if (!raidFx.showing) nextCallout();
}
function nextCallout() {
  const el = $('raidcallout');
  const e = raidFx.queue.shift();
  if (!e) {
    raidFx.showing = null;
    el.hidden = true;
    $('view').classList.remove('raid-banner');
    return;
  }
  raidFx.showing = e;
  $('view').classList.add('raid-banner');
  el.hidden = false;
  el.className = `raidcallout rc-${e.kind}`;
  el.innerHTML = `${e.kicker ? `<i class="rc-kick">${esc(e.kicker)}</i>` : ''}<div class="rc-line"></div><b>${esc(fmtNums(e.text))}</b>${e.sub ? `<span>${esc(fmtNums(e.sub))}</span>` : ''}<div class="rc-line"></div>`;
  void el.offsetWidth; el.classList.add('go');
  raidFx.timer = setTimeout(nextCallout, e.kind === 'loss' ? 1700 : e.kind === 'intro' ? 2600 : 2400);
}

// ---------------------------------------------------------------- Launch buttons, damage blame and the defeat card
// "Launch" lands a squad on the stretch of the outer ring with the least defence pointed at it.
const DEF_NAME = { conscript: 'Conscripts', warden: 'Wardens', assessor: 'Assessors', adjuster: 'Adjusters', bailiff: 'Bailiffs', collector: 'Collectors' };
// an alien garrison's troops go by their own names (A1, 7 Dec 2026: SNS.defName); the role, and so the advice, is STATIC's
const defNameOf = (R, kind) => (SNS.rosterOf && SNS.rosterOf(R) ? SNS.defName(R, kind, true) : DEF_NAME[kind]) || 'Garrison troops';
// the squad types a posture's own counter text names (SNS.POSTURES[k].counter), first unlocked wins
const POSTURE_PRESET = { burners: ['fireteam', 'overwatch', 'breacher'], flak: ['assault', 'fireteam'] };
const presetMemo = {};   // baseId -> the squad type the defeat card first advised there (this session)
function landingThreat(R, x, z) {
  let t = 0;
  const near = (d, reach) => d <= reach ? 1 : d < reach + 4 ? (reach + 4 - d) / 4 : 0;
  for (const b of R.buildings) {
    if (b.destroyed || b.converted) continue;
    const d = Math.hypot(b.x - x, b.y - z);
    if (b.dmg > 0) t += (b.dmg / (b.cd || 1)) * near(d, (b.range || 6) + 2);
    if (b.field && d <= b.field + 1) t += 4;   // a jamming field slows every trooper landing in it
  }
  for (const df of R.defenders || []) {
    if (!(df.hp > 0)) continue;
    t += ((df.dmg || 6) / (df.fireCd || 1)) * near(Math.hypot(df.x - x, df.y - z), (df.range || 7) + 3);
  }
  return t;
}
function sideName(x, z) {
  const a = Math.atan2(x, z), k = Math.round(a / (Math.PI / 4));   // 0 = near (+z, the Lantern side), ±4 = far
  return ['near side', 'near-right', 'right flank', 'far-right', 'far side', 'far-left', 'left flank', 'near-left'][((k % 8) + 8) % 8];
}
const landPick = new WeakMap();
let retryLand = null;
// Squads the Launch buttons set down (raid -> Set of squad ids): the defeat card never blames a landing it chose itself
const btnLanded = new WeakMap();
function markBtnLanding(R, id) { let s = btnLanded.get(R); if (!s) btnLanded.set(R, s = new Set()); s.add(String(id)); }
// "Launch by the bay" (7 Dec 2026, playtests): a squad the Launch button sets down beside a Reprint Bay that will still
// print goes for that bay first (the rules take the order while it drops); a bay its Static Mast wards waits for the mast
function focusLandBay(R, sq, spot) {
  if (!spot || !spot.bay || typeof SNS.orderSquadTarget !== 'function') return;
  const open = b => !(typeof SNS.bayGuard === 'function' && SNS.bayGuard(R, b));
  const bay = respBaysLive(R).filter(open).sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.z) - Math.hypot(b.x - spot.x, b.y - spot.z))[0];
  if (bay) SNS.orderSquadTarget(S, sq.id, bay.id);
}
function landingFor(R) {
  let p = landPick.get(R);
  // the bay a "by the bay" landing was for has fallen or printed: pick again (7 Dec 2026, playtests: the cards still
  // said "Launch by the bay" with the bay in rubble)
  if (p && p.bay && !respBaysLive(R).length) { p = null; landPick.delete(R); }
  if (!p) {
    if (retryLand && retryLand.baseId === R.baseId) { p = { x: retryLand.x, z: retryLand.z, side: retryLand.side, bay: !!retryLand.bay, t: landingThreat(R, retryLand.x, retryLand.z) }; retryLand = null; }
    else p = bestLanding(R);
    landPick.set(R, p);
    window.__raidLanding = { baseId: R.baseId, x: p.x, z: p.z, side: p.side, bay: !!p.bay }; // world3d marks it on the ring while scouting
  }
  return p;
}
// The Reprint Bays that will still print a response team (R.resp): the landing advice and the bay advice are one story
function respBaysLive(R) {
  const P = R && R.resp;
  if (!P || P.done) return [];
  return (R.buildings || []).filter(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent);
}
// A landing's words: "by the bay" on a squad card, "beside the Reprint Bay (far-left)" in a sentence
const landShort = p => p ? (p.bay ? 'by the bay' : p.side) : '';
const landLong = p => p ? (p.bay ? `beside the Reprint Bay (${p.side})` : `the ${p.side}`) : '';
function bestLanding(R) {
  const r = (R.arenaR || 14) + 1.0;
  let best = null;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const t = landingThreat(R, x, z) + 0.02 * Math.min(i, 24 - i);   // ties go to the Lantern side
    if (!best || t < best.t) best = { x, z, t, side: sideName(x, z) };
  }
  // The Quota response (r3 fix, 6 Dec 2026): when a bay will print, the quiet landing is beside it, not across the base.
  // The ring point nearest a bay, nudged a step either way to the quieter spot; two bays close together share the gap.
  const bays = respBaysLive(R);
  if (bays.length) {
    const ang = b => Math.atan2(b.x, b.y);
    let aims = bays.map(ang);
    if (bays.length > 1) {
      const d = Math.abs(Math.atan2(Math.sin(aims[0] - aims[1]), Math.cos(aims[0] - aims[1])));
      if (d < 1.25) aims = [aims[1] + Math.atan2(Math.sin(aims[0] - aims[1]), Math.cos(aims[0] - aims[1])) / 2];
    }
    let pick = null;
    for (const a0 of aims) for (const s of [0, -1, 1, -2, 2]) {
      const a = a0 + s * 0.12, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const t = landingThreat(R, x, z) + Math.abs(s) * 0.5;
      if (!pick || t < pick.t) pick = { x, z, t, side: sideName(x, z), bay: true };
    }
    if (pick) return pick;
  }
  return best;
}
// Did that broadcast reach the bay? (r3 fix, 6 Dec 2026) While a Reprint Bay still carries a response team, a broadcast
// fired at the field is followed for a moment: "Bay broken", "Print held 5 s", "Bay hit · 42% left" or "missed". The
// words go to the raid feed and onto the bay's own tag (window.__bayNote, read by world3d).
let bayWatch = null;
const BAY_WATCH_S = { spike: 2.6, blackout: 0.9, wave: 1.8 };   // the broadcasts that break or hold a bay (world3d rings the bay for these)
// the bays as they stood just before the broadcast (Blackout stuns inside useBroadcast, so the snapshot comes first)
const bayPre = R => respBaysLive(R).map(b => ({ id: b.id, hp: b.hp, last: b.hp, stun: b.stunT || 0 }));
function watchBays(R, abId, snap) {
  bayWatch = snap && snap.length && BAY_WATCH_S[abId] ? { R, abId, t0: R.t || 0, until: (R.t || 0) + BAY_WATCH_S[abId], snap } : null;
  if (bayWatch) checkBayWatch(R);   // an instant effect (Blackout) is confirmed at once
}
function bayNote(R, b, text, cls, kind, tag) {
  window.__bayNote = { id: b.id, tag: tag || text, cls, until: performance.now() + 2800 };
  // a bay that fell takes its tag with it, and the rules announce "Response team stopped" once the last one falls
  if (cls !== 'ok' || respBaysLive(R).length) SNS.raidEvent(R, kind || 'notice', text, { x: b.x, y: b.y, resp: true });
}
function checkBayWatch(R) {
  const W = bayWatch;
  if (!W || W.R !== R) return;
  const name = (SNS.BROADCASTS[W.abId] || {}).name || 'Broadcast';
  for (const s of W.snap) {
    const b = R.buildings.find(x => x.id === s.id);
    if (!b) continue;
    if (b.destroyed || b.converted) { bayWatch = null; bayNote(R, b, `${name} broke a Reprint Bay · its team won't print`, 'ok', 'milestone', 'BROKEN'); return; }
    if ((b.stunT || 0) > s.stun + 0.3) { bayWatch = null; bayNote(R, b, `${name} hit the bay · print held ${Math.ceil(b.stunT)} s`, 'held', 'milestone', `PRINT HELD ${Math.ceil(b.stunT)}s`); return; }
    const drop = s.last - b.hp; s.last = b.hp;
    if (drop > (b.maxHp || 1) * 0.06) { const pct = Math.max(1, Math.round(b.hp / (b.maxHp || 1) * 100)); bayWatch = null; bayNote(R, b, `${name} hit the bay · ${pct}% left`, 'hit', 'notice', `HIT · ${pct}% LEFT`); return; }
  }
  if ((R.t || 0) >= W.until || R.status !== 'active') {
    bayWatch = null;
    const b = respBaysLive(R)[0];
    if (b && R.status === 'active') bayNote(R, b, `${name} missed the Reprint Bay${raidUsesTouch ? ' · tap the bay itself' : ' · aim at the bay itself'}`, 'miss', 'warn', 'MISSED');
  }
}
// Who hurt the squads: each hit is matched to the red shot that landed next to the trooper, else the nearest hostile in reach
const raidBlame = { R: null, hp: {}, by: {}, seen: new WeakSet(), shells: new Map(), landed: {} };
function trackRaidDamage(R) {
  const B = raidBlame;
  if (B.R !== R) { B.R = R; B.hp = {}; B.by = {}; B.seen = new WeakSet(); B.shells = new Map(); B.landed = {}; }
  const fresh = [];
  for (const sh of R.shots || []) if (sh.red && sh.src && !B.seen.has(sh)) { B.seen.add(sh); fresh.push({ src: sh.src, x: sh.x2, y: sh.y2, r: 1.4 }); }
  const live = new Set(R.shells || []);
  for (const sh of R.shells || []) if (sh.side === 'red' && sh.src && !B.shells.has(sh)) B.shells.set(sh, { src: sh.src, x: sh.x2, y: sh.y2, r: (sh.radius || 2) + 0.6 });
  for (const [sh, info] of B.shells) if (!live.has(sh)) { fresh.push(info); B.shells.delete(sh); }
  for (const q of R.squads) {
    if (q.state === 'dropping' && q.dropX != null && !B.landed[q.id]) B.landed[q.id] = { x: q.dropX, z: q.dropY, t: landingThreat(R, q.dropX, q.dropY) };
    if (q.state !== 'deployed') continue;
    for (const m of q.members) {
      const prev = B.hp[m.id];
      B.hp[m.id] = m.hp;
      if (prev == null || !(m.hp < prev)) continue;
      const who = blameFor(R, m, fresh);
      B.by[who] = (B.by[who] || 0) + (prev - m.hp);
    }
  }
}
function blameFor(R, m, fresh) {
  let src = null, bd = Infinity;
  for (const f of fresh) { const d = Math.hypot(f.x - m.x, f.y - m.y); if (d <= f.r && d < bd) { bd = d; src = f.src; } }
  if (!src) {
    for (const df of R.defenders || []) { if (!(df.hp > 0)) continue; const d = Math.hypot(df.x - m.x, df.y - m.y); if (d <= (df.range || 7) + 1.5 && d < bd) { bd = d; src = df.id; } }
    for (const b of R.buildings) { if (b.destroyed || b.converted || !(b.dmg > 0)) continue; const d = Math.hypot(b.x - m.x, b.y - m.y); if (d <= (b.range || 6) + 1.5 && d < bd) { bd = d; src = b.id; } }
  }
  if (!src) return 'Unknown';
  const b = R.buildings.find(x => x.id === src);
  if (b) return b.name;
  const df = (R.defenders || []).find(x => x.id === src);
  return df ? (df.resp ? 'Response team' : defNameOf(R, df.kind)) : 'Garrison troops';
}
// The squad counts a result screen can trust: a ship that never launched neither survived nor died
function squadTally(R) {
  const t = { home: 0, lost: 0, idle: 0, idleShips: 0, launched: 0 };
  for (const q of R?.squads || []) {
    if (q.state === 'orbit') { t.idle += q.initialCount; t.idleShips++; continue; }
    const live = q.members.filter(m => m.hp > 0).length;
    t.home += live; t.lost += q.initialCount - live; t.launched++;
  }
  return t;
}
// A loss explains itself: what did the damage, where the squads landed, and one-tap counters
// A cause in the rules' damage tally (R.hurtBy, 7 Dec 2026) by the name the player saw: the core's purge pulse, the purge
// and lockdown teams (an alien base's by their own name), the response team, a garrison kind, or a structure
function hurtName(R, k) {
  const core = (R.buildings || []).find(b => b.isCore), cn = (core && core.name) || 'Quota Core';
  const fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[R.faction];
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  if (k === 'pulse') return `${cn}'s purge pulse`;
  if (k === 'core') return cn;
  if (k === 'purge' || k === 'lock') return fr && fr.unitLabel ? cap(fr.unitLabel) : k === 'purge' ? 'Purge team' : 'Lockdown team';
  if (k === 'resp') return 'Response team';
  if (k.startsWith('g_')) return defNameOf(R, k.slice(2));
  const b = (R.buildings || []).find(x => x.type === k);
  return b ? b.name : 'Garrison troops';
}
function defeatHtml(R, sum) {
  if (!caretOn()) return '';
  if (caretMode === 'adaptive') {
    const help = SNS.struggleOf(S, R.baseId);
    if (help.outcome !== 'loss' || (!help.firstLoss && !help.struggling) || help.canWin == null) return '';
    const line = help.canWin ? help.tip : help.beyond ? 'Without that tactic, this base is beyond your squads for now.' : 'This base is beyond your squads for now. Grow your economy or try another target.';
    return '<div class="rs-sect s-threat defeat-why">' + caretSayHtml([line], { cls: 'cs-sm', delay: 700 }) + '</div>';
  }
  const B = raidBlame.R === R ? raidBlame : { by: {}, landed: {} };
  // what hurt the squads: the rules' own tally when the raid has one (unattended fights too), else the screen's guess
  const HB = (sum && sum.hurtBy && Object.keys(sum.hurtBy).length ? sum.hurtBy : null) || (R.hurtBy && Object.keys(R.hurtBy).length ? R.hurtBy : null);
  const byName = {};
  if (HB) for (const k in HB) { const n = hurtName(R, k); byName[n] = (byName[n] || 0) + HB[k]; }
  const blame = Object.entries(HB ? byName : B.by).sort((a, b) => b[1] - a[1]);
  // a stage team, the pulse or the response team did the most: the answer is the Lantern and where the squads stand,
  // not another squad type (7 Dec 2026, playtests: the card said Assault after a purge team wipe)
  const leadKey = HB && typeof SNS.raidHurtTop === 'function' ? ((SNS.raidHurtTop({ hurtBy: HB })[0]) || {}).key : null;
  const teamLed = ['purge', 'lock', 'pulse', 'resp'].includes(leadKey);
  const tot = blame.reduce((a, [, v]) => a + v, 0) || 1;
  const top = blame.filter(([, v]) => v / tot >= 0.12).slice(0, 3);
  const tl = squadTally(R), ships = S.dropships.length, tier = R.tier || 1;
  const lines = [], btns = [];
  if (top.length) lines.push(`<b>What hit your squads:</b> ${top.map(([k, v]) => `${esc(k)} ${Math.round(v / tot * 100)}%`).join(' · ')}.`);
  // the first raid's lesson: Rustwall's lone turret covers the uplink ring, and Signal Spike is the Lantern's answer to it
  const rwBase = (S.worldBases || []).find(x => x.id === R.baseId);
  const rwTurret = !R.test && rwBase && rwBase.key === 'rustwall' && (rwBase.wave || 1) === 1 && R.buildings.find(b => b.type === 'turret' && !b.destroyed && !b.converted);
  // with Caret on, the lesson (this one, or the sim's below) is its bubble at the top of the section, same facts
  let cLesson = '';
  if (rwTurret && bcOpen('spike') && !(sum && sum.lesson))
    cLesson = `That *${rwTurret.name || 'turret'}* covers the uplink ring. Kill it with the Lantern's *${SNS.BROADCASTS.spike.name}* before you break the firewall.`;
  // judged against the side the Launch button used, never against a side it did not offer, and never against a landing
  // the Launch buttons made themselves (r3 fix: the card blamed its own "near-right" button)
  const best = landingFor(R), byBtn = btnLanded.get(R) || new Set();
  const landed = Object.entries(B.landed).filter(([id]) => !byBtn.has(id)).map(([, v]) => v);
  const worst = landed.sort((a, b) => b.t - a.t)[0];
  const printed = !!(R.resp && R.resp.printed);
  const farFromBay = best && best.bay && worst && Math.hypot(worst.x - best.x, worst.z - best.z) > 6;
  const sideBetter = worst && best && sideName(worst.x, worst.z) !== best.side
    && ((best.bay && printed && farFromBay) || (Math.hypot(worst.x - best.x, worst.z - best.z) > 3 && worst.t > best.t * 1.5 + 3));
  if (sideBetter) lines.push(best.bay
    ? `You landed on the <b>${sideName(worst.x, worst.z)}</b>, away from the Reprint Bay. Land <b>beside it</b> (the ${esc(best.side)}): the Launch buttons on the squad cards land there.`
    : `You landed on the <b>${sideName(worst.x, worst.z)}</b>, under heavy fire. The <b>${best.side}</b> is the quietest landing: the Launch button on each squad card lands there.`);
  if (tl.idleShips) lines.push(`${tl.idleShips} ship${tl.idleShips === 1 ? '' : 's'} never launched. Send every squad: they fight better together.`);
  const shipCost = SNS.newDropshipCost(S);
  if (ships < 2 && tier >= 2) lines.push(`<b>${esc(R.name)} needs 2 ships.</b> One squad cannot hold a Mk.${tier} base alone.`);
  // the rules' measured levers, best first (SNS.leverOptions): the top one leads and "+1 seat" only shows when it is the top one.
  // 6 Dec 2026: when the top one costs more than the player holds, the best lever they can pay for now (+5% or more) leads the buttons
  const lvBase = (S.worldBases || []).find(x => x.id === R.baseId) || null;
  let LO = null, LA = null, GAP = null;
  if (!R.test && lvBase && typeof SNS.leverOptions === 'function') {
    try {
      const arr = SNS.leverOptions(S, lvBase);
      if (Array.isArray(arr) && arr.length && arr[0] && arr[0].label) LO = arr[0];
      const payable = o => !o.cost || !Object.keys(o.cost).length || SNS.canAfford(S, o.cost);
      if (LO && !payable(LO)) LA = arr.find(o => o && o !== LO && o.label && o.kind !== 'research' && !o.blocked && o.gain >= 0.05 && payable(o)) || null;
      GAP = arr && arr.gap && arr.gap.text ? arr.gap : null;   // round 3: a base that reads Out gets the gap, not +3% levers
    } catch (_) {}
  }
  if (GAP && !LO) {
    lines.push(`<b>The gap:</b> ${esc(GAP.text)}${GAP.bandwidthFull ? ` ${esc(bandwidthNote(true))}` : ' More ships, seats and the Pipeline close it over time.'}`);
    if (GAP.bandwidthFull) btns.push(`<button class="btn buy" data-act="defeat_lever" data-l="screen" data-s="research">${ico('data')} Research Command Bandwidth</button>`);
  }
  const isLever = k => (LO && LO.kind === k) || (LA && LA.kind === k);
  if (shipCost && ships < 2 && !isLever('ship')) btns.push(`<button class="btn buy" data-act="defeat_ship">${ico('drone')} <span class="lv-lbl">Build Dropship ${ships + 1}</span><span class="lv-cost">${costStr(shipCost)}</span></button>`);
  if (sideBetter && !R.test) btns.push(`<button class="btn" data-act="defeat_retry" data-id="${esc(R.baseId || '')}">${ico('strike')} Try again ${best.bay ? 'beside the Reprint Bay' : `from the ${esc(best.side)}`}</button>`);
  // Squad-type advice is one answer per base (r3 fix: Voltaic said Assault, then Field Team): the base's posture first,
  // else the first answer given for this base this session. A response team's damage never picks it (its answer is the bay).
  const killer = (top.find(([k]) => k !== 'Response team') || [])[0];
  const killKind = killer && Object.keys(DEF_NAME).find(k => defNameOf(R, k) === killer);   // an alien troop's role
  const byBuilding = killer && R.buildings.some(b => b.name === killer);
  const pkList = ((lvBase && lvBase.postures) || R.postures || []);
  const fromPosture = pkList.flatMap(k => POSTURE_PRESET[k] || []).find(p => SNS.presetUnlocked(S, p));
  // the base's own description names its counter, "(Fire Team)" (7 Dec 2026: Smelter's said Fire Team, the card Assault)
  const descTxt = String((lvBase && lvBase.desc) || '');
  const fromDesc = Object.keys(SNS.LOADOUT_PRESETS || {}).find(id => descTxt.includes(`(${SNS.LOADOUT_PRESETS[id].name})`) && SNS.presetUnlocked(S, id));
  const want = teamLed ? null : fromDesc || fromPosture || (R.baseId && presetMemo[R.baseId]) || (byBuilding
    ? ['breacher', 'overwatch', 'assault'].find(p => SNS.presetUnlocked(S, p))
    : killKind === 'collector' ? 'fireteam' : killKind === 'assessor' ? (SNS.presetUnlocked(S, 'armored') ? 'armored' : 'assault') : killer ? 'field' : null);
  if (want && R.baseId && !R.test) presetMemo[R.baseId] = want;
  const notYet = want && !isLever('preset') && S.dropships.some(d => (d.loadout?.preset || 'assault') !== want);
  if (notYet) {
    const P = SNS.LOADOUT_PRESETS[want];
    lines.push(`<b>${esc(P.name)}</b> squads suit this: ${esc(P.desc)}`);
    btns.push(`<button class="btn" data-act="defeat_preset" data-p="${want}">${ico('scrapper')} Switch squads to ${esc(P.name)}</button>`);
  }
  if (LO) {
    const after = LO.bandAfter && BAND_SHORT[LO.bandAfter] ? ` It reads <b>${BAND_SHORT[LO.bandAfter]}</b> after.` : '';
    const gainOf = L => typeof L.gain === 'number' && L.gain > 0 && L.gain <= 1 ? ` (+${Math.round(L.gain * 100)}% win odds)` : '';
    const leverBtn = (L, cls) => {
      const cost = L.cost && Object.keys(L.cost).length ? `<span class="lv-cost">${costStr(L.cost)}</span>` : '';
      return L.kind === 'preset' ? `<button class="${cls}" data-act="defeat_preset" data-p="${esc(L.id)}">${ico('scrapper')} ${esc(L.label)}</button>`
        : L.kind === 'seat' ? `<button class="${cls}" data-act="defeat_lever" data-l="ship_upgrade" data-id="${esc(L.id || '')}" data-any="1">${ico('drone')} <span class="lv-lbl">${esc(L.label)}</span>${cost}</button>`
        : L.kind === 'ship' ? `<button class="${cls}" data-act="defeat_ship">${ico('drone')} <span class="lv-lbl">${esc(L.label)}</span>${cost}</button>`
        : L.kind === 'refit' ? `<button class="${cls}" data-act="defeat_lever" data-l="ws_row" data-id="${esc(L.id || '')}">${ico('salvage')} <span class="lv-lbl">${esc(L.label)}</span>${cost}</button>`
        : L.kind === 'research' ? `<button class="btn" data-act="defeat_lever" data-l="screen" data-s="research">${ico('data')} ${esc(L.label)}</button>` : '';
    };
    if (LA) lines.unshift(`<b>Affordable now:</b> ${esc(LA.label)}${gainOf(LA)}.`);
    lines.unshift(`<b>Biggest measured step:</b> ${esc(LO.label)}${gainOf(LO)}.${after}`);
    const b = leverBtn(LO, LA ? 'btn' : 'btn buy');
    if (b) btns.unshift(b);
    if (LA) { const a = leverBtn(LA, 'btn buy'); if (a) btns.unshift(a); }
  }
  // r3: a ship or seat the Bandwidth cap cannot crew is no step up (the rules may flag it: reason 'bandwidth')
  const bwNow = bandwidthInfo();
  const bwBlock = !R.test && LO && (LO.reason === 'bandwidth' || ((LO.kind === 'ship' || LO.kind === 'seat') && bwNow && bwNow.free < (LO.kind === 'ship' ? 6 : 1)));
  if (bwBlock) {
    lines.push(`<b>Bandwidth first:</b> ${esc(bandwidthNote(true))} A new ${LO.kind === 'ship' ? 'ship' : 'seat'} would sit empty until then.`);
    btns.unshift(`<button class="btn buy" data-act="defeat_lever" data-l="screen" data-s="research">${ico('data')} Research Command Bandwidth</button>`);
  }
  // the losses' replacement bill (the rules' raidRefitBill) rides on the Refit buttons
  const refitCost = sum && sum.refitBill && costPlain(sum.refitBill.cost) ? `<span class="lv-cost">${costStr(sum.refitBill.cost)}</span>` : '';
  if (!R.test && LO && !btns.length) btns.push(`<button class="btn" data-act="defeat_lever" data-l="jump_unlock" data-b="barracks">${ico('scrapper')} <span class="lv-lbl">Refit at the Barracks</span>${refitCost}</button>`);
  if (!R.test && !LO && !GAP) {
    // the cheapest real lever, then the base's own posture counter, then the Barracks
    const skip = ['research'].concat(shipCost && ships < 2 ? ['ship'] : []);
    const L = bestLever(skip), ok = L && SNS.canAfford(S, L.cost);
    const base = (S.worldBases || []).find(x => x.id === R.baseId);
    const pk = ((base && base.postures) || R.postures || []).find(k => SNS.POSTURES && SNS.POSTURES[k]);
    if (L && ok) {
      lines.push(`<b>Cheapest step up:</b> ${esc(L.name)}. ${esc(L.sub)}`);
      btns.push(`<button class="btn buy" data-act="defeat_lever" data-l="${/data-act="([^"]+)"/.exec(L.buy)[1]}" ${L.buy.replace(/data-act="[^"]+"\s*/, '')}>${ico('drone')} <span class="lv-lbl">${esc(L.verb)}</span><span class="lv-cost">${costStr(L.cost)}</span></button>`);
    } else if (pk) {
      const P = SNS.POSTURES[pk];
      lines.push(`<b>${esc(P.name)}:</b> ${esc(bcCounterNote(P.counter))}.`);
    } else if (L) {
      lines.push(`<b>Next step up:</b> ${esc(L.name)} (${costStr(L.cost)}). ${esc(L.sub)}`);
      btns.push(`<button class="btn" data-act="defeat_lever" data-l="${/data-act="([^"]+)"/.exec(L.go)[1]}" ${L.go.replace(/data-act="[^"]+"\s*/, '')}>${ico('drone')} Open</button>`);
    }
    if (!btns.length) {
      lines.push('Refit at the Barracks and go again: refits, research and the Pipeline all make the next attempt stronger.');
      btns.push(`<button class="btn" data-act="defeat_lever" data-l="jump_unlock" data-b="barracks">${ico('scrapper')} <span class="lv-lbl">Refit at the Barracks</span>${refitCost}</button>`);
    }
  }
  // the sim's one-line lesson for this base (or the Quota response, or the clock) leads the card
  if (sum && sum.lesson) cLesson = caretLessonLine(sum.lesson);
  // the rules' catch-up after a lost first raid (raidSummary().lessonEase, when they carry it), right under the lesson
  if (sum && sum.lessonEase && sum.lessonEase.text) lines.unshift(`<span class="rs-ease">${esc(sum.lessonEase.text)}</span>`);
  if (!lines.length && !cLesson) lines.push('Refit at the Barracks and go again. Refits, research and the Pipeline all make the next attempt stronger.');
  return `<div class="rs-sect s-threat defeat-why">
      <div class="rs-h"><b>${ico('threat')} Why it went wrong</b><span>and what to try</span></div>
      ${cLesson ? caretSayHtml([cLesson], { cls: 'cs-sm', delay: 700 }) : ''}
      ${lines.map(l => `<div class="small" style="margin:3px 0">${l}</div>`).join('')}
      ${btns.length ? `<div class="defeat-acts">${btns.join('')}</div>` : ''}
    </div>`;
}
function launchAllHtml(R) {
  const aboard = R.squads.filter(q => q.state === 'orbit');
  if (R.status !== 'active' || aboard.length < 2) return '';
  const p = landingFor(R);
  return `<button class="btn sq-launch-all" data-act="raid_launch_all" title="Lands all ${aboard.length} squads still aboard together ${p.bay ? `beside the Reprint Bay (${esc(p.side)}), so they can break it before it prints` : `on the ${esc(p.side)}, the quietest landing`}. Each launch burns its usual Power.">${ico('drone')} Launch all ${aboard.length} · ${esc(landShort(p))}</button>`;
}
// Raid orders (rules 6 Dec 2026: orderSquadMove 'rush', orderSquadHold, orderSquadRetreat, orderSquadAuto). One strip in the
// squads header acts on the selected squads on the ground; it hides when the rules don't offer the orders.
let raidMoveArm = false;
const retreatIds = new Set(), ordTold = {};
const ordersOn = () => typeof SNS.orderSquadHold === 'function' && typeof SNS.orderSquadRetreat === 'function' && typeof SNS.orderSquadAuto === 'function';
function ordSquads(R) {
  const sel = R.squads.find(q => q.id === R.selectedSquadId);
  // a squad still dropping takes orders too (the rules queue them for its landing, 7 Dec 2026)
  return (R.selAll ? R.squads : [sel]).filter(q => q && (q.state === 'deployed' || q.state === 'dropping') && q.members.some(m => m.hp > 0));
}
const ORDERS = {
  move: { key: 'V', icon: 'drone', label: 'Move', tip: 'Direct Move: tap or right-click ground to move immediately without stopping to fight.' },
  hold: { key: 'H', icon: 'hp', label: 'Hold', tip: 'Hold: the squad stays where it stands and fights only what comes into range, until its next order.', told: 'Holding: the squad stays put and fights only what comes into range.' },
  retreat: { key: 'X', icon: 'base', label: 'Retreat', tip: 'Retreat: the squad runs back to the nearest Relay Beacon or its landing point without stopping to fight.', told: 'Retreating to the nearest Relay Beacon or the landing point, without stopping to fight.' },
  auto: { key: '', icon: 'strike', label: 'Auto', tip: 'Auto: drop the order. The squad picks its own targets again.', told: 'Auto: the squad picks its own targets again.' },
};
// the first Hold, Retreat or Auto of a session says what it does in one line (Move's own hint line does that)
function ordTell(o) {
  if (!caretLegacy() || ordTold[o] || !ORDERS[o].told) return;
  ordTold[o] = 1;
  // the first time on this save Caret says it in the raid corner; after that, the toast once a session as before
  if (caretOn() && S.raid && S.raid.status === 'active' && !caretHeard('ord:' + o)) {
    const at = performance.now();
    caretRaidLine('ord:' + o, 7, caretOrdLine(o, ORDERS[o].told), '', () => performance.now() - at < 6000);
    return;
  }
  toast(ORDERS[o].told);
}
function raidOrdersHtml(R) {
  if (!ordersOn() || R.status !== 'active') { raidMoveArm = false; return ''; }
  const list = ordSquads(R);
  if (!list.length) { raidMoveArm = false; return ''; }
  const busy = list.some(q => q.moveMode || q.targetId || q.retreating);
  const btn = (o, on, cls) => `<button class="ord-btn${on ? ' on' : ''}${cls || ''}" data-act="raid_order" data-o="${o}" title="${esc(ORDERS[o].tip)}">${ico(ORDERS[o].icon)}<span>${ORDERS[o].label}</span>${ORDERS[o].key && !raidUsesTouch ? `<kbd>${ORDERS[o].key}</kbd>` : ''}</button>`;
  // Ruling 249-D: ground tap/right-click is already Direct Move ('rush'), so de-bloat ord-strip to Hold / Retreat / Auto
  return `<div class="ord-strip" role="group" aria-label="Orders for the selected squads">${btn('hold', list.every(q => q.moveMode === 'hold'))}${btn('retreat', list.every(q => q.retreating || (q.moveMode === 'rush' && retreatIds.has(q.id))))}${busy ? btn('auto', false, list.some(q => q.retreating) ? ' cue' : '') : ''}</div>`;
}
function renderRaidBottomDeck() {
  const R = S.raid;
  if (!R) return;
  currentCmds = [];
  const deployed = R.squads.filter(q => q.state === 'deployed').length;
  const allCard = `<div class="sqcard allcard ${R.selAll ? 'on' : ''} ${deployed ? '' : 'wiped'}" data-act="raid_all">
      <div class="sqh"><span class="row" style="gap:5px"><span class="sqkey">A</span><span>ALL</span></span></div>
      <div class="sqtgt">${deployed} landed</div>
    </div>`;
  const cards = R.squads.map(sq => {
    const isSel = !R.selAll && sq.id === R.selectedSquadId;
    const inAll = R.selAll && sq.state === 'deployed';
    const liveList = sq.state === 'orbit' ? [] : sq.members.filter(m => m.hp > 0);
    const liveM = sq.state === 'orbit' ? sq.initialCount : liveList.length;
    let hpNow = 0, hpMax = 0;
    if (sq.state === 'orbit') { hpNow = 1; hpMax = 1; }
    else { for (const m of sq.members) { hpNow += Math.max(0, m.hp); hpMax += m.maxHp; } }
    const hpFrac = hpMax ? hpNow / hpMax : 0;
    // a pale "ghost" bar trails the real one so a big hit reads as a chunk falling away
    const nowMs = performance.now();
    const prevHp = raidFx.hp[sq.id];
    if (prevHp != null && hpFrac < prevHp - 0.001) raidFx.hurtAt[sq.id] = nowMs;
    raidFx.hp[sq.id] = hpFrac;
    // Ruling 253: track 2-second HP history to flash unselected squads losing > 25% HP in 2s
    const hist = raidFx.hpHist[sq.id] || (raidFx.hpHist[sq.id] = []);
    if (sq.state === 'deployed') {
      hist.push([nowMs, hpFrac]);
      while (hist.length > 1 && nowMs - hist[0][0] > 2000) hist.shift();
    } else {
      hist.length = 0;
    }
    let peak2s = hpFrac;
    for (let hi = 0; hi < hist.length; hi++) if (hist[hi][1] > peak2s) peak2s = hist[hi][1];
    const underFire = sq.state === 'deployed' && R.status === 'active' && !isSel && !inAll && (peak2s - hpFrac) > 0.25;
    const g0 = raidFx.ghost[sq.id] != null ? raidFx.ghost[sq.id] : hpFrac;
    const ghost = nowMs - (raidFx.hurtAt[sq.id] || 0) < 450 ? g0 : Math.max(hpFrac, g0 - 0.025);
    raidFx.ghost[sq.id] = ghost;
    const hurt = nowMs - (raidFx.hurtAt[sq.id] || 0) < 350;
    const pips = sq.state === 'orbit' ? Array.from({ length: sq.initialCount }, () => '<i class="on"></i>').join('')
      : sq.members.map(m => `<i class="${m.hp > 0 ? (m.hp / m.maxHp < 0.35 ? 'on low' : 'on') : 'dead'}"></i>`).join('');
    const hpCol = hpFrac > 0.6 ? 'var(--good)' : hpFrac > 0.3 ? '#fbbf24' : 'var(--threat)';
    const jammed = R.status === 'active' && liveList.some(m => m.jammed);
    const tgtB = sq.targetId && R.buildings.find(b => b.id === sq.targetId && !b.destroyed && !b.converted);
    const launch = sq.state === 'orbit' ? SNS.launchCost(S, R, sq) : 0;
    const statusTxt = sq.state === 'orbit' ? 'In Orbit'
      : sq.state === 'dropping' ? 'Landing…'
      : sq.state === 'wiped' ? 'Wiped Out'
      : sq.dashT > 0 ? 'Dashing'
      : `${sqInCover(sq) ? `In cover · ${raidUsesTouch ? 'tap Auto or a target' : 'click Auto or right-click target'}` : sq.retreating ? 'Retreating' : R.uplink && !sq.movePos && (!tgtB || tgtB.isCore) ? 'Secured' : tgtB ? `Focus: ${tgtB.name}` : sq.moveMode === 'hold' ? 'Holding' : sq.moveMode === 'rush' && sq.movePos ? (retreatIds.has(sq.id) ? 'Retreating' : 'Moving') : sq.movePos ? 'Advancing' : 'Engaging'}${jammed ? ' · jammed' : ''}`;
    if (!sq.retreating && sq.moveMode !== 'rush') retreatIds.delete(sq.id);
    const ab = SNS.SQUAD_ABILITIES[sq.ability];
    const cdLeft = Math.max(0, sq.abCd || 0);
    const skillOk = ab && sq.state === 'deployed' && liveM > 0 && cdLeft <= 0 && R.status === 'active';
    const skill = ab && sq.state !== 'wiped' ? `<button class="sq-skill ${skillOk ? 'ready' : ''}" data-act="squad_skill" data-id="${sq.id}" ${skillOk ? '' : 'disabled'} title="${esc(ab.name + ': ' + ab.desc)}" style="--cd:${ab.cd ? (cdLeft / ab.cd).toFixed(3) : 0};${pulsePhase()}">
        ${ico(ab.icon)}<span>${esc(ab.name)}</span><b>${sq.state !== 'deployed' ? '' : cdLeft > 0 ? Math.ceil(cdLeft) + 's' : (isSel && !raidUsesTouch ? 'F' : 'READY')}</b>
      </button>` : '';
    // the squad's own auto-skill switch (7 Dec 2026, playtests: Breach Charges went on a turret and a mast before the core)
    const autoOn = sq.autoSkill !== false;
    const autoBtn = ab && sq.state !== 'wiped' && sq.state !== 'orbit' && R.status === 'active' && typeof SNS.setSquadAutoSkill === 'function' && R.autoSkills !== false
      ? `<button class="sq-auto${autoOn ? ' on' : ''}" data-act="squad_autoskill" data-id="${sq.id}" aria-pressed="${autoOn}" title="${esc(autoOn ? `Auto skill on: when nobody steers it, this squad casts ${ab.name} itself a few seconds after it is ready. Click to keep it for your own call.` : `Auto skill off: this squad casts ${ab.name} only when you press it. Click to let it cast on its own again.`)}">AUTO</button>` : '';
    // aboard the Lantern: one tap lands the squad where the least defence points at the outer ring
    const land = sq.state === 'orbit' && R.status === 'active' ? landingFor(R) : null;
    const canPay = !launch || (S.res.power || 0) >= launch;
    // veteran stars as the squad launched (sq.vet); a phone's narrow card shows them in its health bar's label instead
    const sv = typeof SNS.shipVet !== 'function' ? 0 : typeof sq.vet === 'number' ? Math.min(3, Math.floor(sq.vet)) : shipVetOf(S.dropships.find(d => d.id === sq.id));
    // beta.21 item 28: a tiny pip when the squad's Breakers can dash again (the dash is automatic: it fires at a foe 4 to 14 m off)
    const dashPip = sq.state === 'deployed' && R.status === 'active' && !(sq.dashT > 0) && !(sq.dashCd > 0) && sq.members.some(m => m.hp > 0 && m.melee) ? '<i class="dashpip" title="Dash ready: the Breakers of this squad burst toward the next foe 4 to 14 m away, and the first hit lands harder">»</i>' : '';
    const launchBtn = land ? `<button class="sq-launch" data-act="raid_launch" data-id="${sq.id}" ${canPay ? '' : 'disabled'} title="Lands ${esc(sq.name)} ${land.bay ? `beside the Reprint Bay (${esc(land.side)}), so the squad can break it before it prints` : `on the ${esc(land.side)}, where the least defence reaches the outer ring`}${launch ? ` · burns ${fmt(launch)} Power` : ''}">${ico('drone')}<span>Launch</span><small>${raidUsesTouch ? 'Tap' : 'Click'} ${dropZoneActive(R) ? 'green zone' : 'ring'} or Launch${launch ? ` · ${fmt(launch)}⚡` : ''}</small></button>` : '';
    return `<div class="sqcard ${sq.state === 'orbit' ? 'orbit' : ''} ${sq.state === 'wiped' ? 'wiped' : ''} ${jammed ? 'jammed' : ''} ${hurt ? 'hurt' : ''} ${underFire ? 'under-fire' : ''} ${isSel || inAll ? 'on' : ''}" data-act="raid_squad" data-id="${sq.id}">
      <div class="sqh"><span class="row" style="gap:5px"><span class="sqkey">${sq.num}</span><span>${esc(sq.name.replace('Dropship ', ''))}${vetHtml(sv)}</span>${dashPip}</span><span class="num" style="color:${liveM ? 'var(--good)' : 'var(--threat)'}">${liveM}/${sq.initialCount}</span></div>
      <div class="sq-pips">${pips}</div>
      <div class="sq-hp"><i class="gh" style="width:${(ghost * 100).toFixed(1)}%"></i><i class="fl" style="width:${(hpFrac * 100).toFixed(1)}%;background:${hpCol}"></i><span${sv > 0 ? ` data-vet="${'★'.repeat(sv)}"` : ''}>${sq.state === 'orbit' ? 'READY' : Math.round(hpFrac * 100) + '%'}</span></div>
      <div class="sqtgt${sq.state === 'deployed' && sqInCover(sq) ? ' cover' : ''}" title="${esc(statusTxt + (jammed ? ' · Fire −25%' : ''))}">${esc(statusTxt)}</div>
      ${autoBtn ? `<div class="sq-skillrow">${launchBtn || skill}${autoBtn}</div>` : launchBtn || skill}
    </div>`;
  }).join('');

  const ordHtml = raidOrdersHtml(R);
  setHtml('centerconsole', `
    <div class="row sp small sq-headrow${ordHtml ? ' has-ord' : ''}" style="margin-bottom:4px"><b class="rd-ttl" title="${raidUsesTouch ? 'Tap a card to select its squad; Launch lands it on the quietest side' : `1–${R.squads.length} select · A all · F skill · Launch lands a squad on the quietest side`}">Squads</b>${ordHtml}${launchAllHtml(R) || (ordHtml ? '' : `<span class="mute">${R.convertedCount ? `${R.convertedCount} converted · ` : ''}${R.destroyedCount}/${R.totalBuildings} destroyed</span>`)}</div>
    <div class="squad-row${R.squads.length >= 4 ? ` many${R.squads.length >= 5 ? ' many5' : ''}${R.squads.length >= 7 ? ' many7' : ''}` : ''}">${allCard}${cards}</div>`);

  const activeSq = R.squads.find(q => q.id === R.selectedSquadId);
  const nextOrbit = R.squads.find(q => q.state === 'orbit');
  // The Lantern's console (6 Dec 2026): beside the squads, named, with the ship's silhouette. Only the open broadcasts are
  // buttons, plus one slot for the next to open. The Signal meter glows while something is affordable, and one short
  // cue names the moment: the launch, a counter that's ready, Signal full, a broadcast ready mid-fight.
  const L = R.lantern || { signal: 0, maxSignal: 24 };
  const sig = L.signal || 0, maxSig = L.maxSignal || 24;
  const regen = SNS.signalRegen(R);
  const now = performance.now();
  const info = bcInfo();
  bcFlags();
  for (const id in (L.uses || {})) if (L.uses[id] > 0 && !S.bcUsed[id]) S.bcUsed[id] = 1;
  const cells = Array.from({ length: maxSig }, (_, i) => {
    const f = Math.floor(Math.max(0, Math.min(1, sig - i)) * 10) / 10;   // tenths: fewer redraws while it fills
    return `<i class="${f >= 1 ? 'on' : ''}"${f > 0 && f < 1 ? ` style="--f:${f.toFixed(1)}"` : ''}></i>`;
  }).join('');
  const readyIds = info.unlocked.filter(id => SNS.broadcastCooldown(R, id) <= 0 && sig >= bcCost(R, id) && R.status === 'active');
  let cue = lanternCue(R, info, readyIds, sig, maxSig, now);
  // the armed broadcast's name stays in the cue line until it is fired or cancelled (r3: a phone misfire went unnoticed)
  const armedAb = R.status === 'active' && R.activeAbility && SNS.BROADCASTS[R.activeAbility];
  if (armedAb) {
    if (lnCue.armedId !== armedAb.id) { lnCue.armedId = armedAb.id; lnCue.armedAt = now; }
    const atBay = BAY_WATCH_S[armedAb.id] && respBaysLive(R).length;
    const aCost = bcCost(R, armedAb.id);
    cue = sig < aCost
      ? { id: armedAb.id, kind: 'charge', at: lnCue.armedAt, text: `${armedAb.name} armed · charging ${Math.floor(sig)}/${aCost} Signal` }
      : { id: armedAb.id, kind: 'full', at: lnCue.armedAt, text: `${armedAb.name} armed · ${raidUsesTouch ? 'tap' : 'click'} ${atBay ? 'the Reprint Bay' : 'the field'}` };
  } else lnCue.armedId = '';
  // ruling 75 (16 Dec 2026): armed and short of Signal pulses red; the moment Signal reaches the cost it goes steady gold with a short chime
  const chargingNow = armedAb && sig < bcCost(R, armedAb.id) ? armedAb.id : '';
  if (bcChargeWas && !chargingNow && R.activeAbility === bcChargeWas && R.status === 'active' && typeof SFX !== 'undefined') SFX.play('milestone');
  bcChargeWas = chargingNow;
  const bcBtns = info.unlocked.map(id => {
    const ab = SNS.BROADCASTS[id];
    const cd = SNS.broadcastCooldown(R, id);
    const cost = bcCost(R, id);
    const ready = readyIds.includes(id);
    const armed = R.activeAbility === id;
    const fresh = !S.bcUsed[id] && !R.test;
    const cls = armed ? 'hi-gold' : ready ? (ab.kind === 'good' ? 'hi' : ab.kind === 'emp' ? 'hi-purp' : 'hi-blue') : '';
    const charging = armed && sig < cost;   // armed with Signal short: the card dims and fills toward the cost (16 Dec 2026)
    const note = charging ? `<span class="nl">ARMED · ${Math.floor(sig)}/${cost} Signal</span><span class="ns">${Math.floor(sig)}/${cost}</span>` : armed ? 'ARMED' : cd > 0 ? `${Math.ceil(cd)}s` : `${cost} Signal${cost > ab.cost ? ' ▲' : ''}`;
    return `<button class="cmd-btn bc-btn ${cls}${ready && !armed ? ' bc-ready' : ''}${armed ? ' bc-armed' : ''}${charging ? ' bc-charging' : ''}${now - (bcDenyAt[id] || -1e9) < 450 ? ' bc-deny' : ''}${fresh ? ' bc-new' : ''}${cue && cue.id === id ? ' bc-cue' : ''}" data-act="bc_arm" data-id="${id}" ${ready || armed ? '' : 'disabled'} title="${esc(ab.name + ': ' + ab.desc + (cost > ab.cost ? ` Costs ${cost} Signal in this raid (normally ${ab.cost}).` : '') + (fresh ? ' New: fire it once to clear the mark.' : ''))}" style="--cd:${cd > 0 ? (cd / ab.cd).toFixed(2) : 0};${charging ? `animation-delay:-${((performance.now() % 1000) / 1000).toFixed(2)}s` : pulsePhase()}">
      <span class="hk">${ab.hk}</span>${fresh ? '<span class="bc-newtag">NEW</span>' : ''}${ico(ab.icon)}<span class="lbl">${esc(ab.name)}</span><span class="lbl-s">${esc(BC_SHORT[id] || ab.name)}</span>
      <span class="cmini" style="color:${ready ? '#a7f3d0' : charging ? '#fde68a' : '#94a3b8'}">${note}</span>${charging ? `<i class="bc-fill" style="--chg:${(Math.floor(Math.max(0, Math.min(1, sig / cost)) * 20) / 20).toFixed(2)}"></i>` : ''}
    </button>`;
  }).join('');
  const nx = info.next && SNS.BROADCASTS[info.next.id];
  const nextSlot = nx ? `<div class="bc-next" title="${esc(`${nx.name}: ${nx.desc} Opens at ${gateNote(info.next.at)}${nodeSrc()} (${info.next.have}/${info.next.at}). Broadcasts open one at a time.`)}">
      <span class="hk">${nx.hk}</span><span class="bn-top">${ico('lock')}<b>${esc(nx.name)}</b></span>
      <span class="bn-sub"><span class="bn-long">opens at ${gateNote(info.next.at)}${nodeSrc(true)}</span><span class="bn-short">${info.next.have}/${info.next.at} nodes</span></span>
      <span class="bn-bar"><i style="width:${info.next.at ? Math.round(100 * info.next.have / info.next.at) : 0}%"></i></span>
    </div>` : '';
  const nextCost = nextOrbit ? SNS.launchCost(S, R, nextOrbit) : 0;
  const full = sig >= maxSig - 0.05 && readyIds.length > 0;
  const slots = info.unlocked.length + (nx ? 1 : 0);
  const deckCls = `${slots <= 4 ? ' ln-roomy' : ''}${readyIds.length ? ' ln-ready' : ''}${full ? ' ln-full' : ''}${now - lnCue.t0 < 2600 ? ' ln-intro' : ''}${cue ? ' has-cue' : ''}`;
  window.__lanternCue = { ready: readyIds.length > 0, full, armed: !!R.activeAbility, intro: now - lnCue.t0 < 2600, cue: !!cue };
  const ago = ms => `animation-delay:-${(Math.max(0, ms) / 1000).toFixed(2)}s`;   // in s, so setHtml's PHASE_RE ignores it (in ms it rebuilt the deck on every render while a cue showed)
  const coalitionAlly = coalitionAllyInfo(R);
  const coalitionBtn = coalitionAlly
    ? `<button class="btn coalition-btn" data-act="coalition_strike" style="--cc:${coalitionAlly.color}" title="${esc(`Call ${coalitionAlly.name} Allied Coalition Support (1× per raid)`)}">${ico('strike')}<span>Allied Strike (1×)</span><small>${esc(coalitionAlly.name)}</small></button>`
    : '';
  setHtml('rightconsole', `<div class="cmd-grid-box lantern-deck${deckCls}" style="--n:${slots}">
    ${coalitionBtn}
    ${nextOrbit && (R.selAll || !activeSq || activeSq.state !== 'orbit') ? `<button class="btn buy-keys next-ship" data-act="raid_squad" data-id="${nextOrbit.id}">${ico('drone')} Next Dropship (${R.squads.filter(q => q.state === 'orbit').length} ship${R.squads.filter(q => q.state === 'orbit').length === 1 ? '' : 's'} ready${nextCost ? ` · ${nextCost} Power` : ''})</button>` : ''}
    <div class="ln-head" title="The Lantern: SIGNAL's capital ship, holding station off the battlefield. Its broadcasts spend Signal.">
      <span class="ln-ship" aria-hidden="true"></span><b class="ln-name">${esc(window.SNS_GUIDE_TEXT.lantern.header)}</b>
      <span class="ln-sig"><b>${Math.floor(sig)}</b>/${maxSig}<small> Signal</small></span>
      <span class="ln-right">${cue ? `<span class="ln-cue k-${cue.kind}" style="${ago(now - cue.at)}">${esc(cue.text)}</span>` : `<span class="ln-regen">+${regen.toFixed(2)}/s</span>`}</span>
    </div>
    <div class="sigmeter" title="Signal refills over time: faster for every Static Mast down${bcOpen('beacon') ? ' and every Relay Beacon standing' : ''}. It glows while a broadcast is affordable." style="${pulsePhase()}">${cells}${armedAb && bcCost(R, armedAb.id) <= maxSig ? `<b class="sig-cost${sig < bcCost(R, armedAb.id) ? ' short' : ''}" style="left:${(100 * bcCost(R, armedAb.id) / maxSig).toFixed(2)}%${sig < bcCost(R, armedAb.id) ? `;animation-delay:-${((performance.now() % 1000) / 1000).toFixed(2)}s` : ''}" title="${esc(`${armedAb.name} costs ${bcCost(R, armedAb.id)} Signal`)}"></b>` : ''}</div>
    <div class="bc-grid">${bcBtns}${nextSlot}</div>
    ${now - lnCue.t0 < 2600 ? `<i class="ln-flash" style="${ago(now - lnCue.t0)}"></i>` : ''}
  </div>`);
}
// a phone's crowded deck names each broadcast in one short word (r3: icon-only buttons caused a misfire)
let bcChargeWas = '';   // the broadcast that was armed and charging at the last deck render
const bcDenyAt = {};    // when a click on the field was refused for want of Signal (a quicker red flash on that card)
const BC_SHORT = { spike: 'Spike', beacon: 'Beacon', blackout: 'Blackout', overclock: 'Surge', hijack: 'Hijack', wave: 'Wave' };
// The Lantern's cue line: one short prompt at a time, for a few seconds, only when it is worth a glance
const lnCue = { R: null, t0: -1e9, id: '', key: '', text: '', kind: '', at: 0, until: 0, prio: -1, last: {}, ready: [], uses: 0, castAt: -1e9, clock: false };
function lanternCue(R, info, readyIds, sig, maxSig, now) {
  if (!caretLegacy()) return null;
  const C = lnCue, B = SNS.BROADCASTS;
  const key = id => raidUsesTouch ? '' : ` · ${B[id].hk}`;
  let uses = 0; for (const k in (R.lantern?.uses || {})) uses += R.lantern.uses[k];
  const cand = [];
  if (C.R !== R) {
    // a new raid: the deck flashes once and says the Lantern is up there
    Object.assign(C, { R, t0: now, until: 0, prio: -1, last: {}, ready: readyIds.slice(), uses, castAt: -1e9, clock: false });   // a raid that opens with the clock running gets its launch cue too
    const fresh = info.unlocked.find(id => !(S.bcUsed || {})[id]);
    if (R.status === 'active') {
      cand.push(fresh && !R.test ? { key: 'launch', id: fresh, kind: 'new', prio: 3, ms: 5200, text: `New: ${B[fresh].name}${key(fresh)}` }
        : info.unlocked.length ? { key: 'launch', kind: 'cyan', prio: 3, ms: 4500, text: raidUsesTouch ? 'On station · tap a broadcast, then the field' : `On station · ${info.unlocked.map(id => B[id].hk).join(' ')} to broadcast` }
        : info.next ? { key: 'launch', kind: 'cyan', prio: 3, ms: 4500, text: `First broadcast opens at ${gateNote(info.next.at)}${nodeSrc(true)}` } : null);
    }
  }
  // a structure in static can't be Spiked (the rules refuse it): no cue to Spike it (7 Dec 2026, playtests)
  const inStatic = b => typeof SNS.jammedAt === 'function' && !!SNS.jammedAt(R, b.x, b.y);
  const turret = R.status === 'active' && R.buildings.find(b => b.type === 'turret' && !b.destroyed && !b.converted && !inStatic(b));
  const spikeFirst = turret && info.unlocked.includes('spike') && !((R.lantern?.uses || {}).spike > 0);
  // the Quota response: a Reprint Bay will print a team (before the drop, or while its fuse runs)
  const RP = R.resp, respLive = !!RP && !RP.done && !RP.printed && R.status === 'active' && R.buildings.some(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent);
  if (R.clockOn && !C.clock && C.R === R && R.status === 'active') {
    // the first launch: the clock is running now, so say what the Lantern is for (it outranks the raid-start cue)
    // the response fuse starts with this clock: Spike the bay now (a Blackout this early wears off before the print). A
    // broadcast from orbit lights the fuse too (sim BROADCAST_TUNE.fuse), and until a squad lands the bay takes half from
    // broadcasts, so then the cue says land
    cand.push(respLive && SNS.BROADCAST_TUNE && R.squads.every(q => q.state === 'orbit') ? { key: 'go', bay: true, id: '', kind: 'counter', prio: 4, ms: 5200, text: 'Fuse lit · land beside the Reprint Bay' }
      : respLive ? { key: 'go', bay: true, id: info.unlocked.includes('spike') ? 'spike' : '', kind: 'counter', prio: 4, ms: 5200, text: info.unlocked.includes('spike') ? `Spike the Reprint Bay${key('spike')}` : 'Break the Reprint Bay first' }
      : spikeFirst ? { key: 'go', id: 'spike', kind: 'new', prio: 4, ms: 5200, text: `Spike the turret first${key('spike')}` }
      : info.unlocked.length ? { key: 'go', kind: 'cyan', prio: 4, ms: 4200, text: raidUsesTouch ? 'Lantern ready · tap a broadcast, then the field' : `Lantern ready · ${info.unlocked.map(id => B[id].hk).join(' ')} to broadcast` } : null);
  }
  C.clock = !!R.clockOn;
  // Blackout stuns a bay for 5 s and the print waits while it sleeps, so the prompt comes in the fuse's last seconds,
  // where a cast still covers the print (earlier, it wears off first)
  const bayLeft = respLive && RP.at != null ? RP.at - (R.t || 0) : null;
  if (bayLeft != null && bayLeft > 0.2 && bayLeft <= 3.5 && readyIds.includes('blackout') && now - C.t0 > 1500
    && !R.buildings.some(b => b.type === 'reprint' && b.stunT > 0 && !b.destroyed && !b.converted && !b.respSent))
    cand.push({ key: 'resp', bay: true, id: 'blackout', kind: 'counter', prio: 5, gap: 60000, ms: 4200, text: `Blackout the Reprint Bay now${key('blackout')}` });
  // a broadcast went out: a small prompt has done its job, and so has any prompt naming the broadcast just fired
  if (uses > C.uses) { C.castAt = now; if (C.prio < 3 || (C.id && ((R.lantern?.uses || {})[C.id] || 0) > (C.idUses || 0))) C.until = 0; }
  C.uses = uses;
  const fighting = R.status === 'active' && R.clockOn && R.squads.some(q => q.state === 'deployed' && q.members.some(m => m.hp > 0));
  if (fighting && now - C.t0 > 6000) {
    const rdy = id => readyIds.includes(id);
    const shielded = R.faction === 'archon' || (R.postures || []).includes('indemnified');
    const jammed = R.squads.some(q => q.state === 'deployed' && q.members.some(m => m.hp > 0 && m.jammed));
    const bayJam = respLive && R.buildings.some(b => b.type === 'reprint' && !b.destroyed && !b.converted && !b.respSent && inStatic(b));
    if (bayJam && rdy('beacon')) cand.push({ key: 'spike', bay: true, id: 'beacon', kind: 'counter', prio: 2, gap: 20000, text: `Bay in static · ${B.beacon.name} at the field's edge${key('beacon')}` });
    else if (bayJam && rdy('blackout')) cand.push({ key: 'spike', bay: true, id: 'blackout', kind: 'counter', prio: 2, gap: 20000, text: `Bay in static · ${B.blackout.name} its field${key('blackout')}` });
    else if (respLive && rdy('spike') && !bayJam) cand.push({ key: 'spike', bay: true, id: 'spike', kind: 'counter', prio: 2, gap: 20000, text: `Spike the Reprint Bay${key('spike')}` });   // finish it before it prints (or while Blackout holds it)
    else if (spikeFirst && rdy('spike')) cand.push({ key: 'spike', id: 'spike', kind: 'counter', prio: 2, gap: 20000, text: `Spike the turret${key('spike')}` });
    if (shielded && rdy('blackout')) cand.push({ key: 'shield', id: 'blackout', kind: 'counter', prio: 2, gap: 30000, text: `${B.blackout.name}${key('blackout')} · breaks the shields` });
    // the purge team: before it lands (sim R.purgeWarn), and while it rushes the ring
    const purgeUp = R.uplink && (R.defenders || []).some(d => d.team === 'purge' && d.hp > 0);
    if (R.purgeWarn && !R.uplink) cand.push({ key: 'purge', id: rdy('blackout') ? 'blackout' : '', kind: 'counter', prio: 3, gap: 60000, ms: 5200, text: `Purge team next · gather at the ring${rdy('blackout') ? ` · ${B.blackout.name} ready${key('blackout')}` : ''}` });
    else if (purgeUp && rdy('blackout')) cand.push({ key: 'purgeB', id: 'blackout', kind: 'counter', prio: 3, gap: 30000, ms: 4200, text: `${B.blackout.name} the purge team${key('blackout')} · stuns it 5 s${R.uplink.foes ? ' · unstalls the ring' : ''}` });
    if (jammed && rdy('blackout')) cand.push({ key: 'jam', id: 'blackout', kind: 'counter', prio: 2, gap: 30000, text: `Squads jammed · ${B.blackout.name}${key('blackout')} cuts through` });
    else if (jammed && rdy('beacon')) cand.push({ key: 'jam', id: 'beacon', kind: 'counter', prio: 2, gap: 30000, text: `Squads jammed · ${B.beacon.name}${key('beacon')} eats static` });
    if (sig >= maxSig - 0.05 && readyIds.length) {
      const best = readyIds.slice().sort((a, b) => bcCost(R, b) - bcCost(R, a))[0];
      cand.push({ key: 'full', id: best, kind: 'full', prio: 1, gap: 25000, text: `Signal full · fire ${B[best].name}${key(best)}` });
    }
    const fresh = readyIds.find(id => !C.ready.includes(id));
    if (fresh && now - C.castAt > 8000) cand.push({ key: 'ready', id: fresh, kind: 'ready', prio: 0, gap: 14000, text: `${B[fresh].name} ready${key(fresh)}` });
  }
  C.ready = readyIds.slice();
  if (C.until <= now) C.prio = -1;
  if (C.bay && !respLive) C.until = 0;   // the bay printed or fell: its prompt is over
  cand.sort((a, b) => (b ? b.prio : -9) - (a ? a.prio : -9));   // the most urgent moment wins
  for (const c of cand) {
    if (!c || c.prio <= C.prio || now - (C.last[c.key] || -1e9) < (c.gap || 0)) continue;
    Object.assign(C, { id: c.id || '', key: c.key, text: c.text, kind: c.kind, at: now, until: now + (c.ms || 4200), prio: c.prio, bay: !!c.bay, idUses: c.id ? (R.lantern?.uses || {})[c.id] || 0 : 0 });
    C.last[c.key] = now;
    break;
  }
  return C.until > now && R.status === 'active' ? { id: C.id, text: C.text, kind: C.kind, at: C.at } : null;
}
// Pulsing buttons get re-rendered often; a negative delay locked to the wall clock keeps their glow in phase
function pulsePhase() { return `animation-delay:-${((performance.now() % 1600) / 1000).toFixed(2)}s`; }
// Replace an element's markup only when it changed, preserving scroll positions of inner scroll containers
const SCROLL_SEL = ['.scr-body', '.crew-page', '.lattice-wrap', '.wp-content', '.ctx-tabs', '.build-tray', '.squad-row'];
const PHASE_RE = /animation-delay:-[\d.]+s/g;   // 7 Dec 2026: was [d.], which never matched the digits, so a panel with a pulsing button rebuilt on every render
// Reading scrollTop forces a layout when the page has pending changes (the raid decks rebuild every 120 ms right after the
// HUD), so setHtml only saves the scroll of a box that has scrolled: a scroll event marks it (7 Dec 2026). Any scroll,
// by the player or by code, fires one, and a box that never scrolled sits at 0, which needs no saving.
addEventListener('scroll', e => { const t = e.target; if (t && t.nodeType === 1) t.__scrolled = true; }, true);
// Live readouts that updateLiveBars keeps current (countdowns, relation bars, Isotope counts, "5m ago", stock on hand,
// a landing's progress): with `live`, a change in them alone is no reason to rebuild (7 Dec 2026, Star Chart overhaul: the
// Star Chart rebuilt under the pointer many times a minute, so a press could land on a button gone by its release)
const LIVE_TXT_RE = /(data-(?:gtimer|ago|bartxt|isotope|isorate|have)="[^"]*"[^>]*>)[^<]*/g, LIVE_BAR_RE = /(data-(?:bar|landp)="[^"]*") style="[^"]*"/g;
function setHtml(id, html, resetScroll, live, morph) {
  const el = $(id);
  if (!el) return false;
  // pulsePhase() differs on every render, but what is already on screen pulses in phase: that alone is no reason to rebuild
  let key = html.indexOf('animation-delay:-') >= 0 ? html.replace(PHASE_RE, '') : html;
  if (live) key = key.replace(LIVE_TXT_RE, '$1').replace(LIVE_BAR_RE, '$1');
  if (el._html === key) return false;
  const saved = [];
  if (!resetScroll) {
    for (const sel of SCROLL_SEL) {
      const node = el.querySelector(sel);
      if (node && node.__scrolled && (node.scrollTop || node.scrollLeft)) saved.push([sel, node.scrollTop, node.scrollLeft]);
    }
  }
  el._html = key;
  if (morph && !resetScroll && el.firstChild) morphChildren(el, htmlFragment(html));
  else el.innerHTML = html;
  for (const [sel, st, sl] of saved) {
    const node = el.querySelector(sel);
    if (node) { node.scrollTop = st; node.scrollLeft = sl; node.__scrolled = true; }
  }
  return true;
}

// 7 Dec 2026 (owner, Pipeline hitch on click): a click rebuilt the whole overlay, so every engine bar became a new <i>.
// With `morph`, the new markup is diffed onto the live tree instead: nodes keep their identity (bars, focus, hover, open
// details, scroll), and only the attributes and text that changed are written. A bar's width is never copied (the
// per-frame loop owns it), and a pulse keeps its animation-delay so it does not restart.
function htmlFragment(html) { const t = document.createElement('template'); t.innerHTML = html; return t.content; }
function morphChildren(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  for (let i = 0; i < Math.max(an.length, bn.length); i++) {
    const x = an[i], y = bn[i];
    if (!y) { x.remove(); continue; }
    if (!x) { a.appendChild(y); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { a.replaceChild(y, x); continue; }
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
    morphAttrs(x, y);
    if (!x.hasAttribute('data-bar') && !x.hasAttribute('data-landp')) morphChildren(x, y);
  }
}
function morphAttrs(x, y) {
  for (const at of [...x.attributes]) if (at.name !== 'style' && !y.hasAttribute(at.name)) x.removeAttribute(at.name);
  for (const at of [...y.attributes]) if (at.name !== 'style' && x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
  if (x.hasAttribute('style') || y.hasAttribute('style')) morphStyle(x, y.getAttribute('style') || '');
}
function morphStyle(x, ns) {
  if (x.hasAttribute('data-bar') || x.hasAttribute('data-landp')) return;   // the live width
  const os = x.getAttribute('style') || '', phase = /animation-delay:[^;]*;?/g;
  if (os.replace(phase, '').trim() === ns.replace(phase, '').trim()) return;   // only the pulse phase differs
  const od = (os.match(phase) || [])[0];
  let base = ns.replace(phase, '').trim();
  if (od && base && !base.endsWith(';')) base += ';';
  const out = od ? base + od : ns;
  if (out) x.setAttribute('style', out); else x.removeAttribute('style');
}

// ---------------------------------------------------------------- TAB BAR: the system screens
function interceptsOpen() {
  if (typeof SNS.interceptsOpen === 'function') return SNS.interceptsOpen(S);
  return unlockInfo('intercepts').have >= (unlockNeed('intercepts') || 0) || S.rollbacks > 0 || Object.values(S.intercepts?.decoded || {}).some(n => n > 0);
}
function subroutinesOpen() { return Object.keys(S.subs.owned).length > 0; }
function armoryOpen() { return S.stats.raidsWon > 0 || S.rollbacks > 0 || !!S.armory?.items.length; }

// ---------------------------------------------------------------- FOUR GROUPS (6 Dec 2026, W6)
// Base · Raid · Grow · Legacy replace the five tabs plus More. Every system keeps its own screen id, #screen= hook and
// data-act="screen"; a group only decides which tab lights up, which sub-tabs show, and where a tap on it lands.
// Proving Grounds stays a World Map tab, the Armory a Workshop tab, Subroutines and Expeditions Research tabs.
const GROUPS = [
  { id: 'base',   label: 'Base',   icon: 'base',    sys: ['base'], tip: 'Forward Command and its buildings: build, train squads and hold off STATIC.' },
  { id: 'raid',   label: 'Raid',   icon: 'world_map', sys: ['world', 'galaxy'], tip: 'The World Map of STATIC bases to raid, and later the Star Chart beyond Kerros.' },
  { id: 'grow',   label: 'Grow',   icon: 'growth',    sys: ['pipeline', 'workshop', 'research', 'crew', 'intercepts', 'dome'], tip: 'Everything that makes you stronger over time: the Pipeline, Workshop refits, Research, Crew, Intercepts and the Dome.' },
  { id: 'legacy', label: 'Legacy', icon: 'record',   sys: ['command', 'record', 'upgrades', 'patchbay', 'deepband', 'handover', 'carrier'], tip: 'Rollback, your Service Record, the shops whose buys carry over between runs (Doctrine, Locker, Seedbank, Exchange), the Patchbay chip rack and Deep-Band Sweeps.' },
];
const SCREEN_GROUP = { subs: 'grow', exped: 'grow', grow: 'grow' };   // subs, exped and grow are old names: act() turns them into 'crew' / the busiest Grow tab
for (const g of GROUPS) for (const id of g.sys) SCREEN_GROUP[id] = g.id;
const SYS_LABEL = { world: ['World Map', 'world_map'], galaxy: ['Star Chart', 'star_chart'], pipeline: ['Pipeline', 'pipeline'], workshop: ['Workshop', 'workshop'],
  research: ['Research', 'research'], crew: ['Crew', 'crew'], intercepts: ['Intercepts', 'intercepts'], dome: ['Dome', 'dome'], command: ['Rollback', 'command'], record: ['Record', 'record'], upgrades: ['Upgrades', 'upgrades'], patchbay: ['Patchbay', 'sub'], deepband: ['Deep-Band', 'route'], handover: ['Handover', 'compass'], carrier: ['Carrier', 'mast'] };
const lastInGroup = {};   // the last system used in each group (this session only, nothing saved)
let navInfo = { show: { base: true }, alert: {}, lit: null };   // filled by renderTabBar
const groupEntries = gid => (GROUPS.find(g => g.id === gid)?.sys || []).filter(id => id !== 'base' && navInfo.show[id]);
// Ruling 324-C: once every STATIC base on Kerros is SIGNAL's (and the Star Chart is open), RAID means the Star Chart
// and the planet gets its own Colonies tab. A Rollback retakes the bases, so both revert by themselves.
const kerrosHeld = () => { const B = S.worldBases || []; return B.length > 0 && B.every(b => b.cleared) && SNS.galaxyOpen(S); };
const sysOf = scr => (scr === 'subs' || scr === 'exped' ? 'crew' : scr);
const crewOpen = () => subroutinesOpen() || SNS.expedOpen(S);
// an expedition berth is free and a Subroutine could go
const crewIdle = () => { try { const E = S.exped; if (!SNS.expedOpen(S) || !E) return false; const free = SNS.expedSlots(S) - (E.runs || []).length; return free > 0 && Object.keys(S.subs.owned).some(id => !SNS.onExpedition(S, id)); } catch (_) { return false; } };
// Where a tap on a group lands: the system with something to do, else the last one used there, else the first.
// On a phone, Grow opens its hub first.
function groupTarget(gid) {
  const ids = groupEntries(gid);
  if (!ids.length) return null;
  if (gid === 'raid' && ids.includes('world')) return ids.includes('galaxy') && kerrosHeld() ? 'galaxy' : 'world';   // the planet while STATIC holds any of it
  // a system the player has not opened yet comes first: the group's NEW badge is about it (7 Dec 2026, playtests: Legacy
  // opened on an empty Seedbank instead of the new Command page)
  return ids.find(id => sysUnseen(id)) || ids.find(id => id === navInfo.lit) || ids.find(id => navInfo.alert[id]) || ids.find(id => id === lastInGroup[gid]) || ids[0];
}
// The sub-tab strip at the top of a group's screens: only the open systems, each with its own dot
function groupStrip() {
  const gid = SCREEN_GROUP[screen];
  if (!gid || gid === 'base') return '';
  const ids = groupEntries(gid), cur = sysOf(screen);
  // Legacy lists its shops as tabs of their own (Doctrine, Locker, Seedbank, Exchange), each when open; every group is two levels: bottom bar, one tab row
  const ent = [];
  for (const id of ids) {
    if (id === 'upgrades') { for (const T of UP_TABS) if (upOpen(T.id)) { const n = upAfford(T.id); ent.push({ key: 'up:' + T.id, s: 'upgrades', tab: T.id, icon: T.kind, label: T.label, on: cur === 'upgrades' && upTabNow() === T.id, dot: n > 0, chip: n ? { txt: String(n), tip: `${n} you can buy` } : null }); } }
    else ent.push({ key: id, s: id, icon: SYS_LABEL[id][1], label: SYS_LABEL[id][0], on: cur === id, dot: navInfo.lit === id, isNew: sysUnseen(id) && cur !== id, chip: (navInfo.chip || {})[id] });
  }
  if (ent.length < 2) return '';
  const tab = e => `<button class="gs-tab${e.on ? ' on' : ''}${e.dot ? ' alert' : ''}" role="tab" aria-selected="${e.on}" data-act="screen" data-s="${e.s}"${e.tab ? ` data-tab="${e.tab}"` : ''} data-keep="1">${ico(e.icon)}<span>${esc(e.label)}</span>${e.isNew ? '<em class="sys-new" title="New: its intro card shows when you open it">NEW</em>' : e.chip ? `<em class="gs-chip" title="${esc(e.chip.tip)}">${esc(e.chip.txt)}</em>` : ''}<i class="dot"></i></button>`;
  return `<div class="grp-strip" role="tablist" aria-label="${GROUPS.find(g => g.id === gid).label}">${ent.map(tab).join('')}</div>`;
}
const PRIMARY_TABS = ['base', 'world', 'research', 'pipeline', 'workshop'];
let moreOpen = false;
// Ruling 257: the screen's system colour (--sys-accent in ui_theme_v2.css) follows the open screen, on <body>
const SYS_KEY = { base: 'base', pipeline: 'pipe', research: 'res', workshop: 'ws', crew: 'crew', world: 'world', galaxy: 'star', command: 'cmd', record: 'cmd', upgrades: 'cmd', patchbay: 'cmd', deepband: 'cmd', handover: 'cmd', carrier: 'cmd', intercepts: 'archive', dome: 'base' };
function renderTabBar() {
  const dock = $('dock');
  document.body.dataset.sys = SYS_KEY[sysOf(screen)] || 'base';
  if (S.raid) { dock.hidden = true; return; }
  dock.hidden = !rv('dock');
  const st = S.stage != null ? S.stage : 4;
  const I = S.intercepts || { copies: {}, decoded: {}, charges: 0 };
  const wsAfford = SNS.WORKSHOP.some(w => ((S.workshop || {})[w.id] || 0) < w.max && S.res.salvage >= SNS.workshopCost(S, w.id) && !(w.group === 'refit' && (S.wsAuto || {})[w.id] && (S.workshop || {}).servos));
  const lockerAfford = SNS.LOCKER.some(k => ((S.locker || {})[k.id] || 0) < k.max && (S.comm || 0) >= SNS.lockerCost(S, k.id));
  const canDecode = (I.charges || 0) > 0 && SNS.INTERCEPT_ORDER.some(id => (I.copies[id] || 0) >= SNS.decodeNeed(S, id) && (I.decoded[id] || 0) < SNS.MAX_DECODE);
  // W2's one rule for which system screens are open (tabs, NEW SYSTEM cards, tests); the old checks are the fallback
  const open = (id, old) => typeof SNS.systemOpen === 'function' ? !!SNS.systemOpen(S, id) : old;
  const items = [
    { id: 'base',       icon: 'base',    label: 'Base',       show: true },
    { id: 'pipeline',   icon: 'pipe',    label: 'Pipeline',   show: open('pipeline', SNS.isHomeBuilt(S, 'refinery')), alert: SNS.isHomeBuilt(S, 'refinery') && SNS.canAfford(S, SNS.engineFuelCost(S, 'smelter')) },
    { id: 'world',      icon: 'compass', label: 'World Map',  show: open('world', SNS.isHomeBuilt(S, 'hangar')), alert: st === GSTEP.raid || SNS.readyDropships(S).length > 0 },
    { id: 'galaxy',     icon: 'route',   label: 'Star Chart', show: open('galaxy', SNS.galaxyOpen(S)), alert: galAlert() },
    { id: 'workshop',   icon: 'salvage', label: 'Workshop',   show: open('workshop', SNS.isHomeBuilt(S, 'hangar') || S.res.salvage > 0), alert: wsAfford },
    { id: 'research',   icon: 'data',    label: 'Research',   show: open('research', SNS.isHomeBuilt(S, 'lab')), alert: SNS.isHomeBuilt(S, 'lab') && labIdle() && SNS.RESEARCH.some(r => canResearch(r.id) && S.res.data >= SNS.researchCost(S, r.id)) },
    { id: 'crew',       icon: 'sub',     label: 'Crew',       show: crewOpen(), alert: crewIdle() },
    { id: 'intercepts', icon: 'sub',     label: 'Intercepts', show: open('intercepts', interceptsOpen()), alert: canDecode },
    { id: 'dome',       icon: 'leaf',    label: 'Dome',       show: open('dome', SNS.isHomeBuilt(S, 'dome')), alert: domeAlert() },
    { id: 'record',     icon: 'medal',   label: 'Record',     show: open('record', S.stats.raidsWon >= 1 || S.rollbacks > 0 || (S.comm || 0) > 0), alert: false },
    // r4: the four kept-forever shops share one screen; its dot is any buy ready there (the Locker's old dot moved here)
    { id: 'upgrades',   icon: 'good',    label: 'Upgrades',   show: UP_TABS.some(t => upOpen(t.id)), alert: (lockerAfford && upOpen('locker')) || UP_TABS.some(t => upAfford(t.id) > 0) },
    { id: 'patchbay',   icon: 'sub',     label: 'Patchbay',   show: open('patchbay', false), alert: false },
    { id: 'deepband',   icon: 'route',   label: 'Deep-Band',  show: open('deepband', false), alert: false },
    { id: 'handover',   icon: 'compass', label: 'Handover',   show: open('handover', false), alert: false },
    { id: 'carrier',    icon: 'mast',    label: 'Carrier',    show: open('carrier', false), alert: false },
    { id: 'command',    icon: 'dp',      label: 'Rollback',   show: open('command', st >= GSTEP.lab), alert: st >= GSTEP.lab && SNS.dpGain(S) > 0 && !S.rollbacks },
    { id: 'help',       icon: 'help',    label: 'Help',       show: true },
  ];
  const cur = sysOf(screen);
  // 7 Dec: the owner removed the dock's Time Lapse button; it now shows only with ?debug=1 or #debug (never in the release build)
  const hideTimeLapse = !isDebugEnabled() || new URLSearchParams(location.search).get('release') === '1';
  if (hideTimeLapse) {
    setHtml('dock-tools', '');
  } else {
    const spd = S.devSpeed || 1;
    const speeds = TIME_LAPSE_SPEEDS.map(speed => `${speed}×`).join(' · ');
    setHtml('dock-tools', `<button class="tab tl" data-act="timelapse" title="Cycle debug Time Lapse (${speeds})">${ico('power')}<span></span></button>`);
    const speedBtn = $('dock-tools').querySelector('[data-act="timelapse"]');
    const speedLabel = `${spd}×`;
    if (speedBtn.lastElementChild.textContent !== speedLabel) {
      speedBtn.lastElementChild.textContent = speedLabel;
      speedBtn.setAttribute('aria-label', `Debug Time Lapse (${speedLabel})`);
      speedBtn.classList.toggle('on', spd > 1);
    }
  }
  // One dot at a time, on the single best next action, so it means something
  const ALERT_ORDER = ['research', 'crew', 'intercepts', 'world', 'workshop', 'pipeline', 'galaxy', 'upgrades', 'dome', 'command'];
  const lit = ALERT_ORDER.find(id => { const it = items.find(x => x.id === id); return it && it.show && it.alert && cur !== id; });
  maybeIntroSystem(items.filter(it => it.show).map(it => it.id));
  navInfo = { show: {}, alert: {}, lit, chip: {}, count: {} };
  for (const it of items) { navInfo.show[it.id] = !!it.show; navInfo.alert[it.id] = !!(it.show && it.alert); }
  // what is waiting, per system and per group (beta.20 item 0, Part A): a count on each bottom tab, a chip on each strip tab
  {
    const fuelN = navInfo.show.pipeline ? enginesToFuel() : 0, wsN = navInfo.show.workshop ? SNS.WORKSHOP.filter(w => ((S.workshop || {})[w.id] || 0) < w.max && S.res.salvage >= SNS.workshopCost(S, w.id)).length : 0;
    const decN = navInfo.show.intercepts ? SNS.INTERCEPT_ORDER.filter(id => (I.charges || 0) > 0 && (I.copies[id] || 0) >= SNS.decodeNeed(S, id) && (I.decoded[id] || 0) < SNS.MAX_DECODE).length : 0;
    const resIdle = navInfo.show.research && !!researchStartable(), domeN = navInfo.show.dome && domeAlert() ? 1 : 0;
    if (fuelN) navInfo.chip.pipeline = { txt: `${fuelN} to fuel`, tip: `${fuelN} engine${fuelN === 1 ? '' : 's'} ready to fuel` };
    if (resIdle) navInfo.chip.research = { txt: 'idle', tip: 'Research idle' };
    if (wsN) navInfo.chip.workshop = { txt: String(wsN), tip: wsN === 1 ? 'Refit you can afford' : `${wsN} refits you can afford` };
    if (decN) navInfo.chip.intercepts = { txt: String(decN), tip: 'Intercept ready to decode' };
    if (domeN) navInfo.chip.dome = { txt: '●', tip: 'Dome upgrade ready' };
    // #780/#785/#802: Reserve yellow bottom-nav badges strictly for genuine unlocks/milestones (Supply Pods, active Siege, Repossession/Diplomatic request, first Rollback ready) — never permanent 1/1/9+/3 spam!
    const galReq = SNS.galaxyOpen(S) && galAlert();
    const firstRb = st >= GSTEP.lab && !S.rollbacks && SNS.dpGain(S) > 0;
    navInfo.count = {
      base: [podsWaiting() ? [podsWaiting(), podsWaiting() === 1 ? 'Supply Pod waiting' : `${podsWaiting()} Supply Pods waiting`] : null, S.siege ? [1, 'Base under siege'] : null].filter(Boolean),
      raid: [galReq ? [1, 'Star Chart alert'] : null].filter(Boolean),
      grow: [],
      legacy: [firstRb ? [1, `Rollback unlocked (+${SNS.dpGain(S)} DP)`] : null].filter(Boolean),
    };
  }
  // Four group tabs; a group appears once one of its systems is open and carries the dot of the system inside it
  const held = kerrosHeld() && !!navInfo.show.world && !!navInfo.show.galaxy;
  const curG = held && screen === 'world' ? 'colonies' : SCREEN_GROUP[screen] || (screen === 'help' ? null : 'base');
  document.body.classList.toggle('has-colonies', held);
  setHtml('dock-tabs', GROUPS.filter(g => g.id === 'base' || groupEntries(g.id).length).map(g => {
    const on = curG === g.id, dot = !!lit && g.sys.includes(lit);
    const colonies = held && g.id === 'raid' ? `<button class="tab grp${curG === 'colonies' ? ' on' : ''}" data-rv="raid" data-act="colonies" aria-label="Colonies" title="Colonies: the Kerros map, every base and outpost you hold.">${ico('colonies')}<span>Colonies</span><i class="dot"></i></button>` : '';
    const fresh = !on && g.sys.some(id => navInfo.show[id] && sysUnseen(id));   // a system opened that the player has not visited yet
    const cn = (navInfo.count[g.id] || []), cnTotal = cn.reduce((a, x) => a + x[0], 0), cnTip = cn.map(x => x[1]).join(' · ');
    return colonies + `<button class="tab grp${on ? ' on' : ''}${dot ? ' alert' : ''}" data-rv="${g.id === 'grow' ? 'pipeline' : g.id}" data-act="group" data-g="${g.id}" aria-label="${g.label}${cnTip ? ', ' + esc(cnTip) : ''}" title="${esc(g.label + ': ' + (g.tip || '') + (cnTip ? ' Waiting: ' + cnTip + '.' : ''))}">
    ${ico(g.icon)}<span>${g.label}</span>${fresh ? '<em class="sys-new">NEW</em>' : ''}${cnTotal ? `<em class="tab-n">${cnTotal > 9 ? '9+' : cnTotal}</em>` : ''}<i class="dot"></i></button>`;
  }).join(''));
  const pop = $('morepop');
  if (pop) pop.hidden = true;
}

// ---------------------------------------------------------------- SYSTEM SCREENS + KERROS GLOBE BRIEFING
let lastOverlayView = '';
function renderOverlay() {
  const ov = $('overlay');
  const wb = $('worldbar'), wp = $('worldpanel');
  if (S.raid || screen === 'base') {
    ov.hidden = true;
    lastOverlayView = '';
    if (wb) wb.hidden = true;
    if (wp) wp.hidden = true;
    return;
  }
  const c = SNS.ctx(S);
  if (screen === 'world') {
    // the globe in #view stays draggable and zoomable, so the overlay stays hidden
    ov.hidden = true;
    lastOverlayView = '';
    renderWorldPanel(c);
    return;
  }
  if (wb) wb.hidden = true;
  if (wp) wp.hidden = true;
  ov.hidden = false;
  const viewKey = `${screen}:${screen === 'upgrades' ? upTabNow() : ''}`;
  const switched = viewKey !== lastOverlayView;
  lastOverlayView = viewKey;
  let html = '';
  if (screen === 'pipeline') html = sPipeline(c);
  else if (screen === 'record') html = sRecord(c);
  else if (screen === 'research') html = sResearchGrid(c);
  else if (screen === 'crew') html = sCrew(c);
  else if (screen === 'dome') html = sDome(c);
  else if (screen === 'workshop') html = sWorkshop(c);
  else if (screen === 'intercepts') html = sIntercepts(c);
  else if (screen === 'command') html = sCommand(c);
  else if (screen === 'galaxy') html = sGalaxy(c);
  else if (screen === 'help') html = sHelp(c);
  else if (screen === 'upgrades') html = sUpgrades(c);
  else if (screen === 'patchbay' && SNS.systemOpen(S, 'patchbay')) html = sPatchbay();
  else if (screen === 'deepband' && SNS.systemOpen(S, 'deepband')) html = sDeepBand();
  else if (screen === 'handover' && SNS.systemOpen(S, 'handover')) html = sHandover();
  else if (screen === 'carrier' && SNS.systemOpen(S, 'carrier')) html = sCarrier();
  else { screen = 'base'; ov.hidden = true; lastOverlayView = ''; return; }
  // the Pipeline, the Dome, Research and the Grow hub diff in place on a click (morph); other views keep the plain rebuild
  setHtml('overlay', groupStrip() + html, switched, screen === 'galaxy', screen === 'pipeline' || screen === 'research' || screen === 'dome' || screen === 'intercepts' || screen === 'crew' || screen === 'workshop');   // 307-309: cards keep their nodes
  dbSyncTimer();
}

// Kerros globe: floating bar + STATIC base briefing
// an owned base's "Raiding it again?" fold stays as the player left it across the map's re-renders
const rrOpen = {};
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.rr) rrOpen[d.dataset.rr] = d.open; }, true);
// 8 Dec 2026 (owner): the World Map panel read as too much. Its top is the state and the raid; everything else sits in a
// Details section that stays as the player left it (wpDetOpen, closed by default).
const wpDetOpen = {};
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.wpd) wpDetOpen[d.dataset.wpd] = d.open; }, true);
// 20 Dec 2026 (playtest): a base picked on the globe or in the list shows its card. The card stands under the list, the
// list grew to 16 rows, and a pick scrolled the panel to its top: the row lit up while the card (the read, Plan raid)
// stayed out of sight below it. Now the panel moves just far enough to show the card: under the list's last rows where
// both fit, from the card's top on a phone. While a guide card is up the guide keeps the panel where its ring is.
function wpShowPicked() {
  setTimeout(() => {
    const el = document.querySelector('#worldpanel .wp-base');
    if (!el || (coachEl && !coachEl.hidden)) return;
    try { el.scrollIntoView({ block: 'nearest' }); } catch (_) {}
  }, 60);
}
// the autopilot read (the same one bandHtml reads) for the top row; null when the rules have none
function bandRead(base) {
  if (typeof SNS.raidBand !== 'function' || !base) return null;
  try { return SNS.raidBand(S, base) || null; } catch (_) { return null; }
}
// the first sentence of the read's why, in plain words: "Needs about 1.5x your fleet."
function shortWhy(r) {
  const w = String(r.why || '').split(/(?<=\.)\s/)[0].replace(/^Out of reach today:\s*/, '').replace(/^it needs/, 'Needs');
  return w.replace(/^./, ch => ch.toUpperCase());
}
// The player's own read (skills and broadcasts) when it beats autopilot's, else null. 20 Dec 2026 (playtest): the goal bar
// said "Raid Helios Relay Camp" (it follows the player's read) over a map that said only "Out of reach" (autopilot's),
// with "Steering it yourself: Even fight" folded away in the card's Details. The map's three reads now use this.
function steerBand(r) {
  const ab = r && r.abilityBand, O = SNS.BAND_ORDER || ['out', 'above', 'even', 'below'];
  return ab && BAND_TXT[ab] && O.indexOf(ab) > O.indexOf(r.band) ? ab : null;
}
// A base's Mk chip in the map's list wears a read's colour (20 Dec 2026): green Easy, cyan Even fight, orange Hard, red
// Out of reach. The list used to be red from top to bottom, so finding a base that could be won today meant opening each
// one in turn. It is the player's own read when that beats autopilot's, the read the goal bar and the Recommended card
// follow; the card under the list says both. A row the tutorial holds locked keeps the plain red chip.
function mkChip(x, held) {
  const r = held || x.test ? null : bandRead(x), ab = steerBand(r), k = r && (ab || r.band), B = k && BAND_TXT[k];
  const tip = !B ? '' : ab ? `Mk.${x.tier} · ${BAND_SHORT[ab]} steering it yourself · ${BAND_SHORT[r.band]} on autopilot` : `Mk.${x.tier} · ${BAND_SHORT[k]}`;
  return `<span class="chip ${B ? B[1] : 'red'}"${B ? ` title="${esc(tip)}"` : ''}>Mk.${x.tier}</span>`;
}
// the top row of a base card: autopilot's chip (Easy, Even fight, Hard, Out of reach) and one short line of why; under it
// the player's own read when it is the better one ("Steering it yourself: Even fight.")
function wpRead(b) {
  const r = b.test ? null : bandRead(b), B = r && BAND_TXT[r.band];
  if (!B) return '';
  const ab = steerBand(r);
  return `<div class="wp-read"><span class="chip ${B[1]}" title="${esc(BAND_AUTO[r.band])}">${BAND_SHORT[r.band]}</span><span class="small wp-why">${esc(shortWhy(r))}</span></div>${ab ? `<div class="small wp-steer">${steerLine(b, r, ab, true)}</div>` : ''}`;
}
const wsOpen = () => SNS.systemOpen(S, 'workshop');
// The Plan raid block of a base card. part 'top' is the button (and an echo in progress); part 'info' is the scouting
// cost and the echo note, which sit in the card's Details.
function raidScoutButton(base, ready, loadCount, part) {
  const cost = base.test ? 0 : SNS.raidLaunchPower(S, base.tier);
  // echo reclaims: only on bases SIGNAL held before; never-held bases just get the raid button
  const E = base.test ? null : echoNow(), mine = !!(E && E.baseId === base.id), ok = !mine && canEchoBase(base);
  let why = '';
  if (!ok && !mine && !base.cleared && !base.test && hasEcho() && wasHeld(base)) { try { why = SNS.echoBlock(S, base) || ''; } catch (_) {} }
  if (part === 'info') return `
    <div class="small mute" style="margin-bottom:5px">${base.test ? 'Simulation · free launches, nothing lost' : cost ? `Scouting is free · launching every ship burns ${cost} Power` : 'Launches are free until your first overwrite'}</div>
    ${ok ? `<div class="small mute echo-note">Echo reclaim: unattended · ${echoSecs(base)} s · ${echoLootPct()}% of the loot · no Beryl. A live raid pays it all.</div>` : why ? `<div class="small echo-why">${esc(why)}</div>` : ''}`;
  return `
    ${mine ? echoBar(E) : ''}
    <div class="raid-btns">${base.cleared && !base.test ? `<button class="btn" data-act="visit_base" data-id="${esc(base.key || base.id)}" style="width:100%;min-height:40px">
      ${ico('base')} Visit base
    </button>` : `<button class="btn ${!base.cleared && ready.length ? 'primary' : ''}" data-act="raid_start" data-id="${base.id}" style="width:100%;min-height:40px" ${ready.length ? '' : 'disabled'}>
      ${ico('strike')} ${ready.length ? `Plan raid on ${esc(base.name)} (${ready.length} ship${ready.length === 1 ? '' : 's'})` : SNS.stripLaunchNote(S) ? 'Dropships are refitting' : `Fill a Dropship first (${loadCount}/${SNS.dropCap(S)})`}
    </button>${!ready.length && SNS.stripLaunchNote(S) ? `<div class="small mute strip-why">${esc(SNS.stripLaunchNote(S))}</div>` : ''}`}${ok ? `<button class="btn echo-btn" data-act="echo_start" data-id="${base.id}" style="min-height:40px" title="SIGNAL's old relay codes retake it with no live fight: ${echoLootPct()}% of the loot, no Beryl. One echo at a time.">${ico('bandwidth')} Echo reclaim (${echoSecs(base)}s)</button>` : ''}</div>`;
}

// Recon drones fly from the Dropship Strip (moved here from the retired Sector screen)
function reconHtml(c) {
  if (!S.research.recon) return '';
  const slots = Math.round(c.A('reconSlots'));
  const active = S.recon.map(m => `<div class="small" style="display:flex;gap:6px;align-items:center"><span style="min-width:70px">${esc(SNS.RECON[m.type].name)}</span><div class="rh-bar" style="flex:1;margin:0"><i style="width:${(100 * (1 - m.left / m.dur)).toFixed(1)}%;background:linear-gradient(90deg,#38bdf8,#2ad4ff)"></i></div><span class="mute">${Math.ceil(m.left / 60)}m</span></div>`).join('');
  const free = slots - S.recon.length;
  const btns = Object.entries(SNS.RECON).map(([k, r]) => `<button class="btn" data-act="recon_launch" data-k="${k}" ${free > 0 ? '' : 'disabled'} style="min-height:24px;padding:2px 8px;font-size:calc(11px*var(--ts,1))" title="${r.data} Data, ${r.salvage} Salvage${r.keys ? `, ${Math.round(r.keyChance * 100)}% for ${r.keys} Keys` : ''}">${ico('recon')} ${esc(r.name)} · ${r.dur >= 3600 ? r.dur / 3600 + 'h' : r.dur / 60 + 'm'}</button>`).join('');
  return `<div style="margin-top:6px;border-top:1px solid rgba(255,255,255,.08);padding-top:5px">
    <div class="row sp small"><b>Recon drones ${S.recon.length}/${slots}</b><span class="mute">Drones relaunch automatically</span></div>
    ${active}
    ${free > 0 ? `<div class="row" style="gap:5px;flex-wrap:wrap;margin-top:4px">${btns}</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- squad loadouts (Barracks)
function barracksShip() {
  const ships = S.dropships;
  if (selShipSlot != null && ships[selShipSlot]) return ships[selShipSlot];
  return ships.find(d => SNS.squadMissing(S, d) && SNS.total(SNS.squadMissing(S, d)) > 0) || ships[0];
}
function shortShip(ds) { return ds.name.replace('Dropship ', ''); }
// Veterancy (rules: VET_TUNE, 6 Dec 2026): a ship earns a star (up to 3) with each clean win and loses one when its squad
// is wiped; each star is +4% health and damage. Read through SNS.shipVet, so nothing shows before the rules carry it.
function shipVetOf(ds) { let v = 0; if (ds && typeof SNS.shipVet === 'function') try { v = SNS.shipVet(ds); } catch (_) {} return Math.max(0, Math.min(3, Math.floor(v) || 0)); }
function vetHtml(n, slots) {
  const T = SNS.VET_TUNE || {}, max = T.max || 3, per = Math.round((T.per || 0.04) * 100);
  if (typeof SNS.shipVet !== 'function' || (!(n > 0) && !slots)) return '';
  return `<span class="vet" title="${n} veteran star${n === 1 ? '' : 's'}: +${n * per}% health and damage. A clean win adds a star (up to ${max}); a wiped squad loses one.">${'★'.repeat(n)}${slots ? `<i>${'★'.repeat(Math.max(0, max - n))}</i>` : ''}</span>`;
}
// Ruling 249 Part A: hide idle strip preamble completely; only render when a job or queue is active
function stripPanelHtml() {
  const I = SNS.stripInfo(S);
  if (!I.active.length && !I.queue.length) return '';
  const nm = q => q.kind === 'build' ? 'a new Dropship' : `${esc((S.dropships.find(d => d.id === q.shipId) || {}).name || 'a ship')} refit`;
  const act = I.active.map(d => `<b>${esc(shortShip(d))}</b>: <span data-jt="${esc(d.id)}" data-full="1">${esc(jobLine(d))}</span>`).join(' · ');
  const wait = I.queue.map((q, i) => `<span class="strip-q">${nm(q)}${q.wait ? ' (short of resources)' : ''} <button class="btn" data-act="strip_cancel_q" data-i="${i}" aria-label="Cancel" style="min-height:24px;padding:0 7px">✕</button></span>`).join(' ');
  return `<div class="strip-note small">${act || 'Waiting for the strip.'}${wait ? ` <span class="mute">· Queued (${I.room} free):</span> ${wait}` : ''}</div>`;
}
function seatUpTxt(ds) { const l = ds.lvl || 1, g = Math.max(1, ((SNS.SHIP_SEATS || [])[l + 1] || 0) - ((SNS.SHIP_SEATS || [])[l] || 0)); return `+${g} seat${g === 1 ? '' : 's'}`; }
// The Dropship Strip's ship list (7 Dec 2026 redesign: the old picker cut names short and hid what a level gives). One
// row a ship, for any fleet up to SNS.MAX_DROPSHIPS: its level, seats and veteran stars now, what the next level gives,
// and one Upgrade button. Two columns on a wide console, one on a phone.
function shipListHtml() {
  const on = selShipSlot != null ? S.dropships.find(d => d.slot === selShipSlot) || S.dropships[selShipSlot] : null;
  const rows = S.dropships.map(ds => {
    const lv = ds.lvl || 1, cap = SNS.shipCap(ds), filled = SNS.seatsOf(ds.units), up = SNS.dropshipUpgradeCost(ds);
    const qIdx = (SNS.stripQueue(S) || []).findIndex(q => q.kind === 'refit' && q.shipId === ds.id);
    if (ds.job) {
      const build = ds.job.kind === 'build';
      const fq = typeof SNS.stripFinishQuote === 'function' ? SNS.stripFinishQuote(S, ds.id) : null;
      return `<div class="ds-row on job">
      <div class="ds-main"><div class="ds-top"><b>${esc(shortShip(ds))}</b><span class="ds-lv">${build ? 'New' : `Lv.${lv} → ${ds.job.toLvl}`}</span></div>
        <div class="ds-eff"><b data-jt="${esc(ds.id)}" data-full="1">${esc(jobLine(ds))}</b><span class="mute"> · ${build ? jobStage(SNS.jobFrac(ds)) : `${cap} seats until it is done`}</span></div>
        <span class="jbar"><i data-jb="${esc(ds.id)}" style="width:${(SNS.jobFrac(ds) * 100).toFixed(1)}%"></i></span></div>
      <div class="ds-acts">${fq && fq.price > 0 ? `<button class="btn ${fq.ok ? 'buy' : ''} ds-buy ds-fill" data-act="strip_finish" data-id="${esc(ds.id)}" ${fq.ok ? '' : 'disabled'} title="${esc(`Finish this ${build ? 'build' : 'refit'} immediately for ${fmt(fq.price)} Beryl.`)}">Finish<span class="cost">${ico('keys')}${fmt(fq.price)}</span></button>` : ''}<button class="btn ds-buy" data-act="strip_cancel" data-id="${esc(ds.id)}" title="Stop the ${build ? 'build' : 'refit'}: the full cost comes back${build ? ' and the ship is removed' : ' and the ship stays at its old level'}.">Cancel<span class="cost">full refund</span></button></div>
    </div>`;
    }
    const next = up ? SNS.SHIP_SEATS[lv + 1] : null, ok = !!up && SNS.canAfford(S, up) && qIdx < 0;
    const gainSeats = up && next ? Math.max(1, next - cap) : 0;
    const dq = up && qIdx < 0 && typeof SNS.dropshipUpgradeQuote === 'function' ? SNS.dropshipUpgradeQuote(S, ds.id) : null;
    const fillQ = up && !ok && qIdx < 0 ? SNS.shortfallQuote(S, up) : null;
    const hasFill = !!(fillQ && Object.keys(fillQ.missing).length && fillQ.beryl > 0);
    const showDirectBeryl = !!(dq && !hasFill && dq.directBeryl > 0 && dq.canDirectBeryl);
    const crew = up && next > cap ? crewCostEst(ds, next - cap) : null;
    const tip = up ? `${ds.name}, Lv.${lv} → Lv.${lv + 1}: ${cap} → ${next} troop seats (+${gainSeats}). Breakers and Gunners take 1 seat, Bulwarks 2, Howitzer Walkers 3. Each level adds about a tenth to the Power it burns at launch.${crew ? ` Crewing the ${next - cap} new seat${next - cap === 1 ? '' : 's'} costs about ${costPlain(crew)} more at the Barracks.` : ''}`
      : `${ds.name} is at its top level: ${cap} seats.`;
    const refitSecs = up ? fmtT(SNS.stripRefitSecs(S, ds)) : '';
    return `<div class="ds-row${ds === on ? ' on' : ''}${ok ? ' afford' : ''}${up ? '' : ' maxed'}">
      <div class="ds-main"><div class="ds-top"><b>${esc(shortShip(ds))}</b>${vetHtml(shipVetOf(ds), true)}<span class="ds-lv">Lv.${lv}</span></div>
        <div class="ds-eff">${up ? `<b>${cap}</b><span class="ds-to"> → ${next} seats</span>` : `<b>${cap} seats</b> · max level`}<span class="mute"> · ${filled} aboard</span></div></div>
      ${qIdx >= 0 ? `<button class="btn ds-buy" data-act="strip_cancel_q" data-i="${qIdx}" title="Waiting on the strip. It is paid when it starts. Tap to take it off the queue.">Queued<span class="cost">tap to cancel</span></button>`
        : up ? `<div class="ds-acts"><button class="btn ${ok ? 'buy' : ''} ds-buy" data-act="ship_upgrade" data-id="${esc(ds.id)}" title="${esc(tip + ' Takes ' + SNS.fmtSecs(SNS.stripRefitSecs(S, ds)) + ' on the strip.')}">Upgrade Lv.${lv + 1}<span class="cost">${ok ? costStr(up) : costNeed(up)} · ${esc(refitSecs)}</span></button>${hasFill ? `<button class="btn ds-buy ds-fill" data-act="ship_upgrade" data-id="${esc(ds.id)}" title="${esc(`Cover missing resources with ${fmt(fillQ.beryl)} Beryl to upgrade ${ds.name} to Lv.${lv + 1} (${cap} → ${next} seats). Paid only when you confirm.`)}">Fill<span class="cost">${ico('keys')}${fmt(fillQ.beryl)}</span></button>` : showDirectBeryl ? `<button class="btn ds-buy ds-fill" data-act="ship_upgrade_beryl" data-id="${esc(ds.id)}" title="${esc(`Upgrade ${ds.name} to Lv.${lv + 1} using ${fmt(dq.directBeryl)} Beryl directly without spending Alloy or Power.`)}">Beryl<span class="cost">${ico('keys')}${fmt(dq.directBeryl)}</span></button>` : ''}</div>`
        : `<span class="chip gd ds-max" title="${esc(tip)}">✓ Max</span>`}
    </div>`;
  }).join('');
  const per = Math.round(((SNS.VET_TUNE || {}).per || 0.04) * 100);
  const note = `Upgrade ships for more troop seats${typeof SNS.shipVet === 'function' ? `. ★ adds +${per}% HP & DMG per clean win` : ''}. A build or refit takes that ship out of service until done. Pick squad loadouts in Barracks.`;
  return `<div class="ds-hd"><span>Dropships</span>${uiTipHtml('Capacity & veterancy', esc(note))}</div>${stripPanelHtml()}<div class="ds-list">${rows}</div>`;
}
// What "Upgrade all" buys with the money on hand, in the order the action buys (cheapest first, skipping what is short)
function shipUpPlan() {
  const left = Object.assign({}, S.res), cost = {}, total = {};
  let n = 0, all = 0;
  const ups = S.dropships.map(d => SNS.dropshipUpgradeCost(d)).filter(Boolean).sort((a, b) => costSum(a) - costSum(b));
  for (const c of ups) {
    all++;
    for (const [k, v] of Object.entries(c)) total[k] = (total[k] || 0) + v;
    if (Object.entries(c).some(([k, v]) => (left[k] || 0) + 1e-9 < v)) continue;
    n++;
    for (const [k, v] of Object.entries(c)) { left[k] -= v; cost[k] = (cost[k] || 0) + v; }
  }
  return { n, all, cost, total };
}
function shipsUpAll() { const cost = {}; let n = 0; for (const d of S.dropships || []) { const c = SNS.dropshipUpgradeCost(d); if (!c) continue; n++; for (const [k, v] of Object.entries(c)) cost[k] = (cost[k] || 0) + v; } return { n, cost }; }
// What a ship is doing right now, in one word
function shipState(ds) {
  const cap = SNS.shipCap(ds), aboard = SNS.seatsOf(ds.units);
  if (ds.job) return { label: ds.job.kind === 'build' ? 'BUILDING' : 'REFIT', cls: 'am', aboard, queued: 0, missing: 0, cap };
  let queued = 0; for (const j of S.queue) if (j.shipId === ds.id) queued++;
  const missing = SNS.total(SNS.squadMissing(S, ds));
  if (SNS.isFull(S, ds)) return { label: 'READY', cls: 'gd', aboard, queued, missing, cap };
  if (queued) return { label: `TRAINING ${queued}`, cls: 'cy', aboard, queued, missing, cap };
  if (missing) return { label: `NEEDS ${missing}`, cls: 'am', aboard, queued, missing, cap };
  return { label: 'BOARDING', cls: 'cy', aboard, queued, missing, cap };
}
// Seats in loadout order: solid = aboard, faint = training, outline = still to train
function seatIconsHtml(ds) {
  const mix = SNS.loadoutMix(S, ds), have = Object.assign({}, ds.units), q = {};
  for (const j of S.queue) if (j.shipId === ds.id) q[j.u] = (q[j.u] || 0) + 1;
  const out = [];
  for (const u of SNS.UNIT_ORDER) for (let i = 0; i < (mix[u] || 0); i++) {
    const st = have[u] > 0 ? (have[u]--, 'on') : q[u] > 0 ? (q[u]--, 'q') : 'off';
    out.push(`<i class="si ${st} ${u}${SNS.unitSeats(u) > 1 ? ' w' + SNS.unitSeats(u) : ''}" title="${esc(SNS.UNITS[u].name)}${st === 'on' ? ' · aboard' : st === 'q' ? ' · training' : ' · to train'}">${ico(u)}</i>`);
  }
  for (let i = SNS.seatsOf(mix); i < SNS.shipCap(ds); i++) out.push('<i class="si off"></i>');
  return out.join('');
}
function presetLabel(ds) {
  const lo = SNS.ensureLoadout(S, ds);
  if (lo.preset === 'custom') return 'Custom squad';
  const P = SNS.LOADOUT_PRESETS[lo.preset], ab = SNS.SQUAD_ABILITIES[SNS.PRESET_ABILITY[lo.preset]];
  return `${P ? P.name : lo.preset}${ab ? ' · ' + ab.name : ''}`;
}
// One card per dropship. interactive=false on the Pipeline screen (summary only).
function fleetCardsHtml(interactive, selShip) {
  const bills = (SNS.fleetRefitCost(S, SNS.ctx(S)) || {}).ships || {};
  return `<div class="fleetcards">${S.dropships.map((ds, i) => {
    const st = shipState(ds), on = interactive && selShip && selShip.id === ds.id, b = bills[ds.id];
    const bill = b && b.missing > 0 && costPlain(b.cost) ? `<div class="sc-bill" title="${esc(`Training its ${b.missing} missing troop${b.missing === 1 ? '' : 's'} costs ${costPlain(b.cost)}${b.replacements ? `: ${b.replacements} replace troopers lost in raids, at a higher price` : ''}.`)}">${b.replacements ? '<span class="warn">Refit</span>' : '<span>Crew</span>'}${costStr(b.cost)}</div>` : '';
    const tag = interactive ? 'button' : 'div';
    return `<${tag} class="shipcard${on ? ' on' : ''}"${interactive ? ` data-act="squad_ship" data-slot="${i}" title="Pick ${esc(ds.name)} to change its squad type"` : ''}>
      <div class="sc-top"><b>${esc(shortShip(ds))}${vetHtml(shipVetOf(ds))}</b><span class="chip ${st.cls}">${st.label}</span></div>
      <div class="sc-seats">${seatIconsHtml(ds)}</div>
      ${ds.job ? `<div class="sc-job"><span data-jt="${esc(ds.id)}" data-full="1">${esc(jobLine(ds))}</span><span class="jbar"><i data-jb="${esc(ds.id)}" style="width:${(SNS.jobFrac(ds) * 100).toFixed(1)}%"></i></span></div>` : `<div class="sc-type">${esc(presetLabel(ds))}</div>${bill}`}
    </${tag}>`;
  }).join('')}</div>`;
}
// Squad type picker for the selected ship (picking one trains it straight away), plus optional custom tweaks
function squadTypeHtml(ship) {
  const lo = SNS.ensureLoadout(S, ship);
  const types = SNS.LOADOUT_ORDER.map(id => {
    const P = SNS.LOADOUT_PRESETS[id], ok = SNS.presetUnlocked(S, id);
    const lead = Object.keys(P.mix).sort((a, b) => P.mix[b] - P.mix[a])[0];
    const need = !ok && P.req && SNS.RESEARCH_BY_ID[P.req] ? SNS.RESEARCH_BY_ID[P.req].name : '';
    return `<button class="sqtype${lo.preset === id ? ' on' : ''}" data-act="squad_preset" data-id="${ship.id}" data-p="${id}" ${ok ? '' : 'disabled'} title="${esc(ok ? (() => { const bill = switchBill(ship, id); return `${P.desc} Picking it trains it right away${bill ? `: ${costPlain(bill)}` : ''}.`; })() : `Research ${need} to unlock`)}">${ok ? art('unit:' + lead, lead, 'xs') : ico('lock')}${esc(P.name)}</button>`;
  }).join('');
  const P = SNS.LOADOUT_PRESETS[lo.preset];
  let custom = '';
  if (squadCustom) {
    const mix = SNS.loadoutMix(S, ship);
    custom = `<div class="row small" style="gap:5px;margin-top:4px;flex-wrap:wrap">${SNS.UNIT_ORDER.filter(u => SNS.unitUnlocked(S, u) && SNS.UNITS[u].supply < 4).map(u => {
      const w = mix[u] || 0, nm = SNS.UNITS[u].name;
      return `<span class="sq-unit ${w ? '' : 'off'}" title="${esc(nm)}">
        <button data-act="squad_adj" data-id="${ship.id}" data-u="${u}" data-d="-1" aria-label="Remove ${esc(nm)}" ${w ? '' : 'disabled'}>−</button>${ico(u)}<span class="small">${esc(nm.split(' ')[0])}</span><b>${w}</b>
        <button data-act="squad_adj" data-id="${ship.id}" data-u="${u}" data-d="1" aria-label="Add ${esc(nm)}">+</button></span>`;
    }).join('')}<span class="mute">${SNS.seatsOf(mix)}/${SNS.shipCap(ship)} seats</span></div>`;
  }
  // Ruling 301: one line per trooper aboard, saying what that unit is for
  const roles = SNS.UNIT_ORDER.filter(u => (SNS.loadoutMix(S, ship) || {})[u]).map(u => `<div class="small sq-role">${ico(u)} <b>${esc(SNS.UNITS[u].name)}</b> <span class="mute">${esc(SNS.UNITS[u].tag || '')}</span></div>`).join('');
  return `<div class="sqtypes">${types}${lo.preset === 'custom' ? '<button class="sqtype on" disabled>Custom</button>' : ''}</div>${custom}<div class="sq-roles">${roles}</div>`;
}
// The training queue in one bar, with what it is training and for which ship
function trainingBarHtml(c, small) {
  const q = S.queue[0];
  if (q) {
    const ds = S.dropships.find(d => d.id === q.shipId);
    return `<div class="row sp" style="gap:6px"><div style="flex:1" data-guide="train">${meter('cyan', 1 - q.left / SNS.UNITS[q.u].time, trainingLabel(c), 'queue_0', small)}</div><button class="btn" data-act="cancel" data-i="0" style="min-height:20px;padding:1px 7px;font-size:calc(11px*var(--ts,1))" title="Cancel this troop (refunded)">✕</button></div>`;
  }
  return meter('cyan', 0, trainingLabel(c), 'queue_0', small);
}
function trainingLabel(c) {
  const q = S.queue[0];
  if (q) {
    const ds = S.dropships.find(d => d.id === q.shipId);
    return `Training ${SNS.UNITS[q.u].name}${ds ? ' for ' + shortShip(ds) : ''} · ${Math.max(0, q.left / c.P('build')).toFixed(1)}s${S.queue.length > 1 ? ` · ${S.queue.length - 1} more queued` : ''}`;
  }
  const fl = SNS.fleetRefitCost(S, c);
  if (!fl.missing) return 'Squads full';
  const seats = `${fl.missing} seat${fl.missing === 1 ? '' : 's'} empty`;
  const why = fl.reason === 'bandwidth' ? 'Bandwidth full' : fl.reason === 'cost' ? `need ${missingResources(fl.cost).join(' and ')}` : costPlain(fl.cost) ? `refit ${costPlain(fl.cost)}` : 'reserve can fill';
  return S.autoRefit ? `Auto-Refit waits · ${seats} · ${why}` : `${seats} · ${why}`;
}

// The target card names the stages this base will run (rules 6 Dec 2026) and the one thing to know about them
function stagePlanHtml(b, P) {
  const pulseFrom = SNS.STAGE_TUNE && SNS.STAGE_TUNE.pulse ? SNS.STAGE_TUNE.pulse.from : null;
  const steps = SNS.RAID_STAGES.map((x, i) => i === 0 && !P.masts ? `<span class="ob-step skip" title="No Static Masts at this base">1 ${x.name}</span>`
    : `<span class="ob-step${i === (P.masts ? 0 : 1) ? ' on' : ''}">${i + 1} ${x.name}${i === 0 ? ` ×${P.masts}` : ''}</span>`).join('<i class="ob-sep">›</i>');
  const lines = [P.masts ? `${P.masts === 1 ? 'Its Static Mast seals' : `Its ${P.masts} Static Masts seal`} the Quota Core: topple ${P.masts === 1 ? 'it' : 'them'} first.` : 'No Static Mast: the Quota Core is open from the first shot.'];
  // a re-raid is calm (sim R.calm: noStageTeams): no purge pulse there, so the card doesn't promise one (7 Dec 2026)
  const calm = !b.test && typeof SNS.noStageTeams === 'function' && SNS.noStageTeams(b, S);
  if (pulseFrom != null && (b.tier || 1) >= pulseFrom && !calm) lines.push(`Then the core's purge pulse hits troopers at its foot${ordersOn() ? ': Move them out of the red ring, then Hold' : ': keep clear of the red ring'}.`);
  // a plated core (sim JOB_TUNE.plateFrom, as startRaid sets R.corePlate; 7 Dec 2026, playtests: Voltaic never said so)
  const JT = SNS.JOB_TUNE;
  if (JT && !b.test && !calm && (b.tier || 1) >= JT.plateFrom) lines.push(`The core is plated: ranged fire and broadcasts do ${Math.round(JT.plate * 100)}% of their damage, Breakers in melee and Breach Charges the full amount.`);
  // the stage teams this base sends, with their answer (7 Dec 2026, playtests: a purge team wiped squads nobody had told
  // about it). Sized to the fleet as it stands (sim stageTeamPlan, as at launch).
  const T = calm ? null : stageTeamsFor(b), fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[b.faction];
  const teamRow = !T || !T.purge || !T.purge.n ? '' : `<div class="small band-resp tc-purge">${ico('threat')}<span><b>${fr && fr.unitLabel ? `${T.purge.n} ${esc(fr.unitLabel)}` : `Purge team of ${T.purge.n}`}.</b> When the core breaks, ${fr ? 'they rush' : 'it rushes'} into the uplink ring from the far side, and the uplink stalls while ${fr ? 'they stand' : 'it stands'} in it: have every squad at the ring first${bcOpen('blackout') ? ', and a Blackout ready (it stuns the team for 5 s)' : ''}.${T.lock && T.lock.n && P.masts ? ` The last mast's fall sends ${T.lock.n} more from the core first.` : ''}</span></div>`;
  return `<div class="tc-stages"><div class="ob-steps">${steps}</div><div class="small mute">${lines.join(' ')}</div>${teamRow}</div>`;
}
// The stage teams a base would send now (sim stageTeamPlan over raidBandInfo, as startRaid sizes them), kept 2 s
const teamPlanMemo = { k: '', v: null };
function stageTeamsFor(b) {
  if (!b || b.test || typeof SNS.stageTeamPlan !== 'function' || typeof SNS.raidBandInfo !== 'function') return null;
  const k = b.id + '|' + Math.floor(performance.now() / 2000);
  if (teamPlanMemo.k !== k) { let v = null; try { v = SNS.stageTeamPlan(SNS.raidBandInfo(S, b), b.tier || 1, 1); } catch (_) {} teamPlanMemo.k = k; teamPlanMemo.v = v; }
  return teamPlanMemo.v;
}
function renderWorldPanel(c) {
  const wb = $('worldbar'), wp = $('worldpanel');
  if (!wb || !wp) return;
  const bases = S.worldBases || [], sims = S.testBases || [], allB = bases.concat(sims);
  if (!selWorldBase || !allB.some(b => b.id === selWorldBase)) {
    const first = bases.find(b => !b.cleared) || bases[0];
    selWorldBase = first ? first.id : null;
  }
  // tutorial hand-hold: until Rustwall is first won only it can be picked, and the globe will not turn
  const mapLock = SNS.mapTutorialLock(S), lockBase = mapLock ? bases.find(x => x.key === 'rustwall') : null;
  if (window.World && World.setWorldLock) World.setWorldLock(!!lockBase, lockBase ? lockBase.id : null);
  if (lockBase) { if (worldTab === 'proving') worldTab = 'bases'; if (selWorldBase !== lockBase.id) { selWorldBase = lockBase.id; if (window.World && World.focusWorldBase) World.focusWorldBase(lockBase.id); } }
  worldTab = sims.some(x => x.id === selWorldBase) && !lockBase ? 'proving' : 'bases';   // beta.20: no Bases/Proving/Fleet row; the selection decides
  const b = allB.find(x => x.id === selWorldBase);
  // The card recommends the base the goal bar does (20 Dec 2026). It was the first one still STATIC's whatever it read,
  // while the bar walks past a base that reads Hard or Out of reach to one that reads Easy or Even (nextGoal,
  // beatableBase), so the two could name different bases on one screen. Same rule here now, on the same read (with
  // skills). Rare in a first run: 36 campaign-bot runs never met the case. The tutorial lock keeps Rustwall.
  let rec = bases.find(x => !x.cleared) || null;
  if (rec && !lockBase) { const rb = playBandOf(rec); if (rb === 'above' || rb === 'out') rec = beatableBase() || rec; }
  const ready = SNS.readyDropships(S);
  const loadDs = SNS.loadingDropship(S), loadCnt = SNS.total(loadDs.units);

  // Kerros no longer reprints (7 Dec 2026): the bar says how much of it is SIGNAL's, with no Scan or step-down buttons
  const KL = kerrosLine();
  wb.hidden = false;
  setHtml('worldbar', `
    ${tok('mast', 'sm')}
    <b class="num" style="font-size:calc(14px*var(--ts,1))" title="${esc(KL.done ? "Every base on Kerros is online, and it stays SIGNAL's: STATIC prints no new ones. Raid them again for loot; the Star Chart is next." : "Bring every STATIC base on Kerros online. Each one stays SIGNAL's for the rest of the run.")}">Kerros · ${KL.done ? "SIGNAL's" : `${KL.on}/${KL.of} online`}</b>
    ${lockBase ? `<span class="whint"><b>Overwrite Rustwall Outpost first.</b> The rest of the map opens once it is online.</span>` : `<span class="whint"><span class="world-pointer-hint">Drag to rotate · Scroll to zoom</span><span class="world-touch-hint">Drag to rotate · Pinch to zoom</span></span>
    <div class="world-zoom" role="group" aria-label="Globe zoom">
      <button class="btn" data-act="world_zoom" data-v="out" aria-label="Zoom out" title="Zoom out">−</button>
      <button class="btn" data-act="world_zoom" data-v="in" aria-label="Zoom in" title="Zoom in">+</button>
    </div>
    <button class="btn" data-act="world_hq_focus" style="min-height:30px;padding:4px 9px;font-size:calc(11.5px*var(--ts,1))">${ico('base')} Home</button>`}`);

  wp.hidden = false;
  const prof = x => {
    const n = t => x.buildings.filter(q => q.type === t).length;
    const lv = x.buildings.map(q => q.lvl || x.tier);
    return { def: x.buildings.filter(q => q.dmg > 0).length, masts: n('mast'), bays: n('reprint'), vaults: n('vault'), lmin: Math.min(...lv), lmax: Math.max(...lv), hard: x.buildings.filter(q => q.dmg > 0 && (q.lvl || 0) > x.tier).length };
  };
  const nb = b && SNS.NODE_BONUS[b.key], times = b ? (S.liberated || {})[b.key] || 0 : 0;
  const chan = b && SNS.NODE_INTERCEPT[b.key] && SNS.INTERCEPTS[SNS.NODE_INTERCEPT[b.key]];
  const P = b ? prof(b) : null;
  const scrollTop = wp.querySelector('.wp-content')?.scrollTop || 0;
  const shownTab = wp.dataset.tab;
  setHtml('worldpanel', `${groupStrip()}
    <div class="wp-content">
    ${dailyContractCardHtml(ready.length, false)}
    ${rec ? `<div class="card s-threat wp-rec" style="margin-bottom:0"><div class="wp-rec-row"><div class="wp-rec-txt"><div class="small mute">Recommended target</div><b>${esc(rec.name)}</b> <span class="chip red">Mk.${rec.tier}</span>${(() => { const r = bandRead(rec), ab = steerBand(r), k = r && (ab || r.band), B = k && BAND_TXT[k]; return B ? ` <span class="chip ${B[1]}" title="${esc(ab ? `Steering it yourself: ${BAND_SHORT[ab]}. ${BAND_AUTO[r.band]}.` : BAND_AUTO[k])}">${BAND_SHORT[k]}${ab ? ' if you steer' : ''}</span>` : ''; })()}</div><button class="btn ${ready.length ? 'primary' : ''}" data-act="raid_start" data-id="${rec.id}" ${ready.length ? '' : 'disabled'} title="${esc(ready.length ? `Plan a raid on ${rec.name}` : 'Fill a Dropship first')}">${ico('strike')} Raid</button></div></div>` : ''}
    ${`<div class="card s-cyan" style="margin-bottom:0">
      ${head('compass', 'STATIC Bases', `${bases.filter(x => x.cleared).length}/${bases.length} online · <span title="Marks held across every Kerros base">${SNS.kerrosMarks ? SNS.kerrosMarks(S) : 0}/${3 * bases.length} marks</span>`)}
      <div class="wp-list">
        ${bases.map(x => { const p = prof(x); const held = lockBase && x.id !== lockBase.id; return `<button class="wp-item${x.id === selWorldBase ? ' sel' : ''}${x.cleared ? ' cleared' : ''}${held ? ' locked' : ''}" ${held ? 'disabled aria-disabled="true"' : `data-act="pick_world" data-id="${x.id}"`} style="min-height:40px${held ? ';opacity:.4' : ''}" title="${held ? 'Locked until Rustwall Outpost is online. ' : ''}"${esc(`${p.def} defence${p.def === 1 ? '' : 's'} · ${p.masts} mast${p.masts === 1 ? '' : 's'} · ${x.region}`)}">
          ${tok(x.cleared ? 'good' : 'threat', 'sm')}
          <div style="flex:1;min-width:0">
            <div style="font:700 calc(12px*var(--ts,1)) 'Chakra Petch',sans-serif;color:#fff;overflow-wrap:anywhere">${x.cleared ? '✓ ' : ''}${esc(x.name)}</div>
            ${(() => { const E = echoNow(), qIdx = E && E.queued ? E.queued.findIndex(q => q.baseId === x.id) : -1; const t = E && E.baseId === x.id ? `<b class="echo-tag er-tag">Echo ${Math.ceil(E.left)}s${E.queued?.length ? ` (+${E.queued.length} queued)` : ''}</b>` : qIdx >= 0 ? `<b class="echo-tag">Echo queued #${qIdx + 1}</b>` : canEchoBase(x) ? '<b class="echo-tag">Echo ready</b>' : ''; return t ? `<div class="small mute" style="font-size:calc(10.5px*var(--ts,1))">${t}</div>` : ''; })()}
          </div>
          ${heldPips(x)}
          ${x.cleared && S.siege && S.siege.target === x.key ? `<span class="chip red" title="Under siege: −25% output until you act">${ico('threat')}Siege</span>` : x.cleared ? '<span class="chip gd">Online</span>' : mkChip(x, held)}
        </button>`; }).join('')}
      </div>
    </div>`}
    ${b ? `
      <div class="card s-${b.cleared ? 'good' : 'threat'} wp-base" style="margin-bottom:0">
        ${head(b.test ? 'strike' : b.cleared ? 'good' : 'threat', esc(b.name), `${heldPips(b)}<span class="chip ${b.test ? 'or' : b.cleared ? 'gd' : 'red'}">${b.cleared ? (b.test ? 'Beaten · ' : 'Online · ') : ''}Mk.${b.tier}</span>`)}
        ${!b.test && b.cleared && S.siege && S.siege.target === b.key ? `<div class="wp-siege">${ico('threat')}<span><b>Under siege:</b> STATIC is jamming a quarter of its output right now. Lost so far: <i data-siegelost="total"></i>.</span><button class="btn sm primary" data-act="siege_review">Deal with it</button></div>` : ''}
        ${wpRead(b)}
        ${b.test || b.cleared || (b.postures || []).length ? '' : counterTipHtml()}
        ${raidScoutButton(b, ready, loadCnt, 'top')}
        ${b.test ? '' : `<div class="wp-loot" title="Inside (+25% for every structure overwritten intact)"><span class="small mute">Inside</span><div class="chips">${Object.entries(SNS.raidLootPreview(S, b)).filter(([, v]) => v > 0).map(([k, v]) => `<span class="chip">${rc(k, '+' + fmt(v))}</span>`).join('')}</div></div>`}
        ${nb ? `<div class="small wp-node" title="${esc(nb.text)}"><b style="color:#6ee7b7">Signal Node:</b> ${esc(nb.text)}</div>` : ''}
        <details class="wp-details" data-wpd="${esc(b.id)}"${wpDetOpen[b.id] ? ' open' : ''}>
          <summary>Details <span class="mute" aria-hidden="true">▾</span></summary>
          ${!b.test && !b.cleared && wasHeld(b) ? `<div class="small echo-held" title="SIGNAL brought this base online in an earlier run, so its wall stays broken: it keeps its Mk without the extra wall HP and damage.">${ico('good')} Wall broken: SIGNAL held this base before</div>` : ''}
          <p class="small mute" style="margin:0 0 8px">${esc(b.region)} · ${esc(b.desc)}</p>
          ${b.test ? '' : b.cleared ? `<details class="small rr-again" data-rr="${esc(b.id)}"${rrOpen[b.id] ? ' open' : ''}><summary>Yours now. Raiding it again? How it reads</summary>${bandHtml(b)}</details>` : bandHtml(b)}
          ${nb && times ? `<div class="small mute" style="margin:0 0 8px">Signal Node bonus active ×${SNS.liberationFrac(times).toFixed(2)} (overwritten ${times}×)</div>` : ''}
          ${nb && !times ? '<div class="small mute" style="margin:0 0 8px">Signal Node bonus: permanent once online</div>' : ''}
          <div class="small" style="font-weight:700;margin-bottom:4px">${b.cleared ? 'Threat profile if you raid it again' : 'Threat profile'}</div>
          ${!b.test && (b.key !== 'rustwall' || b.wave > 1) ? '<p class="small mute" style="margin:0 0 6px">Its defences scale partly with your fleet’s firepower. The band above already counts that: a stronger fleet still reads better.</p>' : ''}
          <div class="chips" style="margin-bottom:8px">
            <span class="chip ${b.cleared ? '' : 'red'}">${P.def} defence${P.def === 1 ? '' : 's'}</span>
            ${P.masts ? `<span class="chip ${b.cleared ? '' : 'red'}">${P.masts} Static Mast${P.masts === 1 ? '' : 's'} (jamming)</span>` : ''}
            ${P.bays ? `<span class="chip ${b.cleared ? '' : 'red'}">${P.bays} Reprint Bay${P.bays === 1 ? '' : 's'}</span>` : ''}
            <span class="chip or">${b.buildings.length} structures · Mk.${P.lmin}${P.lmax > P.lmin ? '–' + P.lmax : ''}</span>
            ${P.hard ? `<span class="chip ${b.cleared ? '' : 'red'}">${P.hard} hardened defence${P.hard === 1 ? '' : 's'}</span>` : ''}
            <span class="chip cy">Arena ${b.arenaR}m</span>
          </div>
          ${SNS.RAID_STAGES ? stagePlanHtml(b, P) : ''}
          ${postureHtml(b.postures)}
          ${b.test ? '' : `<div class="small mute" style="margin-bottom:8px">Loot is +25% for every structure overwritten intact${SNS.raidYieldMul(S).alloy > 1.01 ? ` · <span title="Loot has a floor worth minutes of your own income, so raids keep paying as your economy grows. The Citadel is worth at least ${Math.round(SNS.raidYieldSeconds() / 60 * 10) / 10} minutes of income; easier bases pay their share of that.">scaled to your economy</span>` : ''}.</div>`}
          ${chan && !b.test ? `<div class="small mute" style="margin-bottom:10px">${ico('sub')} Broadcasts on the <b style="color:#e9d5ff">${esc(chan.name)}</b> channel: overwrite it for ${esc(chan.name)} intercepts${P.vaults ? `, plus one per Ledger Archive taken` : ''}.</div>` : ''}
          ${!b.test && (b.cleared || S.outposts?.[b.key]?.offline) ? `<button class="btn buy" data-act="visit_base" data-id="${esc(b.key)}" style="width:100%;margin-bottom:8px;min-height:40px">${ico('base')} ${S.outposts?.[b.key]?.offline ? 'View Occupied Outpost' : `Visit & Build ${esc(/outpost$/i.test(b.name) ? b.name : b.name + ' Outpost')}`}</button>` : ''}
          ${raidScoutButton(b, ready, loadCnt, 'info')}
        </details>
      </div>` : ''}
    ${!lockBase ? `<details class="wp-details wp-prov" data-wpd="__proving"${wpDetOpen.__proving || (b && b.test) ? ' open' : ''}><summary>Proving Grounds <span class="mute">· test bases</span> <span class="mute" aria-hidden="true">▾</span></summary><div class="card s-alloy" style="margin-bottom:0">
      ${head('strike', 'Proving Grounds', sims.length ? `${sims.filter(x => x.cleared).length}/${sims.length} beaten` : 'Combat simulations')}
      <div class="small mute" style="margin-bottom:6px">Simulated high-Mk targets · zero launch cost, zero losses.</div>
      ${sims.length ? `<div class="wp-list">${sims.map(x => { const p = prof(x); return `<button class="wp-item${x.id === selWorldBase ? ' sel' : ''}" data-act="pick_world" data-id="${x.id}">
          ${tok('strike', 'sm')}
          <div style="flex:1;min-width:0">
            <div style="font:700 calc(12px*var(--ts,1)) 'Chakra Petch',sans-serif;color:#fff;overflow-wrap:anywhere">${x.cleared ? '✓ ' : ''}${esc(x.name)}</div>
            <div class="small mute" style="font-size:calc(10.5px*var(--ts,1))">${p.def} defences · ${p.masts} masts · ${p.bays} bays · Mk.${p.lmin}–${p.lmax}</div>
          </div>
          <span class="chip or">Mk.${x.tier}</span>
        </button>`; }).join('')}</div>` : ''}
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="btn ${sims.length ? '' : 'primary'}" data-act="sim_gen" style="flex:1;min-height:30px">${ico('strike')} ${sims.length ? 'Regenerate' : 'Generate test bases'}</button>
        ${sims.length ? '<button class="btn" data-act="sim_clear" style="min-height:30px">Clear</button>' : ''}
      </div>
    </div></details>` : ''}
    <div class="wp-fleet small"><span>Fleet <b>${ready.length}/${S.dropships.length}</b> ready</span> <button class="btn sm" data-act="focus_base" data-id="hangar" title="The Dropship Strip on the base: build, refit and upgrade ships">Manage ships ›</button><details class="small mute" style="margin-top:4px"><summary>Away sorties</summary>${S.stats.raidsWon ? `Away sorties send crewed dropships every ${SNS.sortieInterval(S) / 60} minutes for ${pct(SNS.sortieFraction(S))} of an incursion's loot per convoy.${S.stats.offlineSortiesWon ? '' : ' Your first convoy arrives after 20 minutes away.'}` : 'Overwrite a base to unlock offline sorties.'}</details></div>
    </div>`);
  const content = wp.querySelector('.wp-content');
  if (shownTab === worldTab) content.scrollTop = scrollTop;
  wp.dataset.tab = worldTab;
}

// 1. Pipeline: animated pipes from Haulers and Ion Kites into the engines
// r4 (7 Dec 2026, presentation only): each lane says what it is for and each node says in plain words what it does for
// you. The numbers (fill rates, ETAs, exact bonuses, tuning) live in the details: the side panel on a desktop, under the
// tapped node on a phone (tap it again to fold). Status chips on top say what is limiting; with the Quartermaster Dispatch
// doctrine a "Buy next" line under them names the cheapest boost for what you hold (ruling 319).
let pipeFold = true, pipeMore = false, pipeRecId = '';
// A lane needs about 790px; beside the 330px inspector that only fits from 1200px (ruling 320: it was clipped between 861 and 1150).
const pipeInline = () => window.matchMedia('(max-width: 1199px)').matches;
const PIPE_SHORT = { smelter: 'Ore Smelter', grid: 'Capacitor', drill: 'Squad Drill', decoder: 'Decoder', press: 'Scrap Press', array: 'Lantern Array' };
const PIPE_WHAT = {
  smelter: 'More Alloy, faster troop training',
  drill: 'Tougher squads: more HP and damage',
  grid: 'More Power and more Data',
  decoder: 'More raid loot and Data',
  press: 'More Salvage, a faster Lantern Array',
  array: 'Faster Signal, more max Signal',
};
const PIPE_LANE = {
  alloy: ['alloy', 'Alloy → stronger squads', 'Haulers → Smelter → Squad Drill'],
  power: ['power', 'Power → loot & Data', 'Ion Kites → Capacitor → Decoder'],
  salvage: ['salvage', 'Salvage → Lantern Signal', 'Raids → Scrap Press → Array'],
};
const fuelItem = id => SNS.BASE_ENGINES[id].fuelName.replace(/^(Add|Inject|Feed|Tune) /, '');
const fuelPer = id => Math.round(SNS.fuelPerNext(S, id) * 1000) / 10;   // what the next fuel adds
// What an engine gives right now (the numbers the nodes used to carry)
function engGives(id) {
  const l = S.engines[id].lvl, pc = Math.round(SNS.enginePer(S, id) * l * 100), amp = 1 + 0.1 * SNS.tuneLvl(S, id, 'amp');
  switch (id) {
    case 'smelter': return `+${pc}% Alloy · +${Math.round(l * 6 * amp)}% training speed`;
    case 'grid': return `+${pc}% Power · +${Math.round(l * 8 * amp)}% Data`;
    case 'drill': return `+${pc}% squad HP & damage`;
    case 'decoder': return `+${pc}% raid loot & Data`;
    case 'press': return `+${pc}% Salvage`;
    case 'array': return `+${pc}% Signal regen · +${Math.floor(l / 5)} max Signal`;
  }
  return '';
}
// Buy next: of the buys this screen offers (one fuel, one Hauler, one Kite), the one that costs the smallest share of what
// you hold. Data and Salvage count triple, because Research and the Workshop want them more. It keeps its last pick while
// that stays within 30% of the best, so the line doesn't flicker between two buys that cost about the same.
function pipeNext() {
  const st = S.stage != null ? S.stage : 4, list = [], dear = { data: 3, salvage: 3 };
  const share = cost => Math.max(0, ...Object.entries(cost).map(([k, v]) => v * (dear[k] || 1) / Math.max(1e-9, S.res[k] || 0)));
  const wait = cost => Math.max(0, ...Object.entries(cost).map(([k, v]) => {
    const lack = v - (S.res[k] || 0), r = (S.rate && S.rate[k]) || 0;
    return lack <= 0 ? 0 : r > 0 ? lack / r : Infinity;
  }));
  if (S.trial !== 'dry') for (const id in SNS.BASE_ENGINES) {
    if (!S.engines[id] || !engOn(id)) continue;
    list.push({ id, cost: SNS.engineFuelCost(S, id), name: fuelItem(id), at: `data-act="boost_eng" data-id="${id}" data-n="1"`,
      why: `+${fuelPer(id)}% ${SNS.FUEL_BONUS[id].text} for good, and the ${PIPE_SHORT[id]} levels faster.` });
  }
  if (SNS.rigRoom(S, false, 'harv')) list.push({ id: 'workers', cost: SNS.rigCost(S, 'harv', 1), name: 'a Hauler', at: 'data-act="rig" data-k="harv" data-n="1"', why: 'More Alloy every second, and the Ore Smelter fills faster.' });
  if (SNS.rigRoom(S, false, 'tap')) list.push({ id: 'taps', cost: SNS.rigCost(S, 'tap', 1), name: 'an Ion Kite', at: 'data-act="rig" data-k="tap" data-n="1"', why: 'More Power every second, and the Capacitor fills faster.' });
  for (const x of list) { x.ok = SNS.canAfford(S, x.cost); x.w = share(x.cost); }
  const ok = list.filter(x => x.ok).sort((a, b) => a.w - b.w), prev = ok.find(x => x.id === pipeRecId);
  let pick = prev && prev.w <= ok[0].w * 1.3 ? prev : ok[0];
  if (!pick) { for (const x of list) x.t = wait(x.cost); pick = list.slice().sort((a, b) => a.t - b.t)[0]; }
  if (pick) pipeRecId = pick.id;
  return pick || null;
}
// Ruling 319: the status chips. A tap shows that node in the diagram; nothing is ever bought from here.
function pipeChips(d) {
  const chips = [];
  const lagAt = { alloy: ['smelter', 'workers', 'Alloy lagging'], power: ['grid', 'taps', 'Power lagging'], data: ['decoder', 'grid', 'Data slow'] }[d.lag];
  if (lagAt) chips.push({ id: engOn(lagAt[0]) ? lagAt[0] : engOn(lagAt[1]) ? lagAt[1] : d.lag === 'alloy' ? 'workers' : 'taps', text: lagAt[2], cls: ' lag', icon: d.lag });
  if (d.fuelable.length) chips.push({ id: d.fuelable[0], text: `${d.fuelable.length} Engine${d.fuelable.length === 1 ? '' : 's'} fuelable`, cls: ' can', icon: 'pipe' });
  const open = [['workers', 'Haulers', d.haulers, 'alloy'], ['taps', 'Kites', d.kites, 'power']].filter(x => x[2].room > 0)
    .sort((a, b) => b[2].room / b[2].cap - a[2].room / a[2].cap);
  for (const [id, name, n, icon] of open) if (chips.length < 3) chips.push({ id, text: `${name} ${n.have}/${n.cap}`, cls: '', icon });
  if (!chips.length) return '<span class="pipe-calm">Every slot is filled and nothing is waiting on a resource.</span>';
  return chips.map(x => `<button type="button" class="pipe-chip${x.cls}" data-act="pipe_chip" data-id="${x.id}" title="Show it in the diagram">${ico(x.icon)} ${esc(x.text)}</button>`).join('');
}
// The dot on a node: something there can be bought right now (a fuel or a tuning step, a Hauler or a Kite)
function pipeCanBuy(id) {
  if (id === 'workers' || id === 'taps') { const k = id === 'workers' ? 'harv' : 'tap'; return SNS.rigRoom(S, false, k) > 0 && SNS.canAfford(S, SNS.rigCost(S, k, 1)); }
  if (!engOn(id)) return false;
  if (S.trial !== 'dry' && SNS.canAfford(S, SNS.engineFuelCost(S, id))) return true;
  return SNS.TUNING_ORDER.some(k => SNS.tuneUnlocked(S, id, k) && SNS.tuneLvl(S, id, k) < SNS.TUNING[k].max && SNS.canAfford(S, SNS.tuneCost(S, id, k, 1)));
}
const pipeDot = id => pipeCanBuy(id) ? '<i class="pn-dot" role="img" aria-label="You can afford something here"></i>' : '';
function sPipeline(c) {
  const st = S.stage != null ? S.stage : 4;
  const readyCnt = SNS.readyDropships(S).length;
  const inline = pipeInline();

  const pipeQBtn = `<button type="button" class="pipe-q" data-act="meet_open" title="${esc((window.SNS_GUIDE_TEXT && window.SNS_GUIDE_TEXT.meet && window.SNS_GUIDE_TEXT.meet.qtip) || 'Show engine card')}" aria-label="Show engine card">?</button>`;
  // Details for the selected node: the side panel on a desktop, under the node on a phone
  let insp = '';
  if (selPipe === 'workers') {
    const hvV = rigView('harv'), hvN = hvV.n, hv = hvV.cost;
    insp = `<div class="pi-top">${head('alloy', 'Haulers', `${hvV.have}/${hvV.cap}`)}
      <p class="pi-what">Cut ore from the Alloy Lodes and carry it to the Extraction Hub for smelting: more Alloy every second.</p></div>
      <p class="small mute">Every Hauler also feeds <b>+1.0/s</b> into the <b>Ore Smelter</b>.${haulerPriceNote() ? ` ${esc(haulerPriceNote())}` : ''}</p>
      <div class="card s-alloy"><div class="kv"><span>Alloy/s now</span><span style="color:var(--alloy)">+${fmt(S.rate.alloy)}/s</span></div><div class="kv"><span>Smelter feed</span><span>+${fmt(SNS.rigOutput(S, 'harv'))}/s</span></div></div>
      <div class="row sp" style="margin:6px 0">${buyMulBar()}</div>
      <div class="row">${hvV.full ? `<div class="small mute">Site Saturated (${hvV.cap}/${hvV.cap}) — Upgrade Workshop or expand to a new Outpost</div>` : `<button class="btn ${hvV.can ? 'buy' : ''}" style="flex:1" data-act="rig" data-k="harv" data-n="${hvN}" ${hvV.can ? '' : 'disabled'}>+${hvN} Hauler${hvN === 1 ? '' : 's'} <span class="cost">${costStr(hv)}</span></button>`}<button class="btn" data-act="rig" data-k="harv" data-n="max" ${hvV.max ? '' : 'disabled'}>Max +${hvV.max}</button></div>`;
  } else if (selPipe === 'taps') {
    const tpV = rigView('tap'), tpN = tpV.n, tp = tpV.cost;
    insp = `<div class="pi-top">${head('power', 'Ion Kites', `${tpV.have}/${tpV.cap}`)}
      <p class="pi-what">Pull Power from the Updraft Vents: more Power every second.</p></div>
      <p class="small mute">Every Ion Kite also feeds <b>+1.15/s</b> into the <b>Power Capacitor</b>.</p>
      <div class="card s-power"><div class="kv"><span>Power/s now</span><span style="color:var(--power)">+${fmt(S.rate.power)}/s</span></div><div class="kv"><span>Capacitor feed</span><span>+${fmt(SNS.rigOutput(S, 'tap') * 1.15)}/s</span></div></div>
      <div class="row sp" style="margin:6px 0">${buyMulBar()}</div>
      <div class="row">${tpV.full ? `<div class="small mute">Site Saturated (${tpV.cap}/${tpV.cap}) — Upgrade Workshop or expand to a new Outpost</div>` : `<button class="btn ${tpV.can ? 'buy' : ''}" style="flex:1" data-act="rig" data-k="tap" data-n="${tpN}" ${tpV.can ? '' : 'disabled'}>+${tpN} Ion Kite${tpN === 1 ? '' : 's'} <span class="cost">${costStr(tp)}</span></button>`}<button class="btn" data-act="rig" data-k="tap" data-n="max" ${tpV.max ? '' : 'disabled'}>Max +${tpV.max}</button></div>`;
  } else {
    const id = SNS.BASE_ENGINES[selPipe] ? selPipe : 'smelter';
    const E = SNS.BASE_ENGINES[id], eng = S.engines[id];
    const need = SNS.engineNeed(id, eng.lvl), rate = SNS.engineRate(S, id);
    const fN = pickBuyN(SNS.maxEngineFuel(S, id)), cost = SNS.engineFuelCost(S, id, fN);
    const unlocked = engOn(id), ok = unlocked && SNS.canAfford(S, cost), m10 = (Math.floor(eng.lvl / 10) + 1) * 10;
    insp = `<div class="pi-top">${head(E.kind, esc(E.name), `Lv.${eng.lvl} ${pipeQBtn}`)}
      <p class="pi-what">${esc(PIPE_WHAT[id])}.</p></div>
      <p class="small mute">Levels up on its own, even offline. Each fuel adds a bonus for good and fills the bar faster.</p>
      ${meter(E.kind, unlocked ? eng.xp / need : 0, unlocked ? `${fmt(eng.xp)} / ${fmt(need)} (+${fmt(rate)}/s)` : engineLockText(id), 'eng_' + id + '_insp')}
      <div class="card s-${E.kind}" style="margin-top:10px">
        <div class="kv"><span>Gives now</span><span style="text-align:right;color:#6ee7b7">${engGives(id)}</span></div>
        ${unlocked && rate > 1e-4 ? `<div class="kv"><span>Next level in</span><span>${fmtT(Math.max(0, (need - eng.xp) / rate))}</span></div>` : ''}
        <div class="kv"><span>Fill speed</span><span style="color:var(--good)">+${fmt(rate)}/s${(S.overclockT || 0) > 0 && S.trial !== 'dry' ? ' (⚡ 2× Overclock)' : ''}</span></div>
        <div class="kv"><span>Each ${esc(fuelItem(id))}</span><span style="text-align:right">+${fuelPer(id)}% ${esc(SNS.FUEL_BONUS[id].text)} · ${eng.fuel} added, +${Math.round(SNS.fuelBonus(S, id) * 100)}% so far</span></div>
        <div class="kv"><span>Every 10 levels</span><span style="color:var(--keys)">×${SNS.engineMilestoneMul(eng.lvl, id).toFixed(2)} now · ×${SNS.engineMilestoneMul(m10, id).toFixed(2)} at Lv.${m10}</span></div>
      </div>
      <div class="row sp" style="margin:6px 0">${buyMulBar()}</div>
      <button class="btn ${ok ? (E.kind === 'data' ? 'buy-data' : 'buy') : ''}" style="width:100%" data-act="boost_eng" data-id="${id}" data-n="${fN}" ${ok ? '' : 'disabled'}>${esc(E.fuelName)}${fN > 1 ? ` ×${fN}` : ''} <span class="cost">${costStr(cost)}</span></button>
      <div class="sec-h" style="margin-top:12px">${ico('grid')} Tuning <span class="mute" style="font-weight:600">· resets on Rollback</span></div>
      ${SNS.TUNING_ORDER.map(k => {
        const T = SNS.TUNING[k], l = SNS.tuneLvl(S, id, k), rem = T.max - l, maxed = rem <= 0, open = SNS.tuneUnlocked(S, id, k);
        const tN = maxed ? 1 : pickBuyN(SNS.maxTune(S, id, k), rem);
        const tc = maxed ? {} : SNS.tuneCost(S, id, k, tN), tok_ = open && !maxed && SNS.canAfford(S, tc);
        return `<div class="tune-row${open ? '' : ' locked'}">
          <div class="tr-txt"><b>${esc(T.name)} <span class="mute">${l}/${T.max}</span></b><span>${open ? esc(SNS.tuneDesc(id, k)) + ' per level' : `Unlocks at ${esc(E.name)} Lv.${T.req}`}</span></div>
          <button class="btn ${tok_ ? 'buy' : ''}" data-act="tune" data-id="${id}" data-k="${k}" data-n="${tN}" ${tok_ ? '' : 'disabled'}>${maxed ? 'Max' : open ? `+${tN} <span class="cost">${costStr(tc)}</span>` : ico('lock')}</button>
        </div>`;
      }).join('')}`;
  }

  const pFocus = S.pipeFocus || 'alloy';
  const fuelable = Object.keys(SNS.BASE_ENGINES).filter(id => engOn(id) && SNS.canAfford(S, SNS.engineFuelCost(S, id))).length;
  const sel = id => selPipe === id && (!inline || !pipeFold) ? ' sel' : '';
  const det = id => inline && !pipeFold && selPipe === id ? `<div class="pipe-insp">${insp}</div>` : '';
  const laneHead = (lane, on) => {
    const [k, t, l] = PIPE_LANE[lane], f = pFocus === lane;
    return `<div class="pipe-lane-h"><div class="plh-txt"><b>${ico(k)} ${esc(t)}</b><span>${esc(l)}</span></div>${on ? `<button class="pipe-focus-btn${f ? ' on' : ''}" data-act="pipe_focus" data-v="${lane}" title="Route extra flow to this lane: its engines fill 35% faster">${f ? '★ Focused · +35%' : '☆ Focus · +35%'}</button>` : lane === 'salvage' ? `<span class="plh-lock">${ico('lock')} ${esc(SALVAGE_LOCK)}</span>` : ''}</div>`;
  };
  // an engine: name and level, the bar to its next level, one plain line; the numbers sit in its tooltip and details
  const engNode = (id, kind, icon) => {
    const E = SNS.BASE_ENGINES[id], eng = S.engines[id], on = engOn(id);
    const need = SNS.engineNeed(id, eng.lvl), rate = on ? SNS.engineRate(S, id) : 0, frac = on ? eng.xp / need : 0;
    const eta = rate > 1e-4 ? fmtT(Math.max(0, (need - eng.xp) / rate)) : '';
    const tip = on ? `${E.name}: ${engGives(id)} now. Fills at +${fmt(rate)}/s${eta ? `, next level in ${eta}` : ''}.` : `${E.name}: ${engineLockText(id)}.`;
    return `<div class="pipe-node n-${kind}${sel(id)}${on ? '' : ' off'}" data-act="pick_pipe" data-id="${id}" title="${esc(tip)}">
      <div class="pn-top">${tok(icon, 'sm')}<b>${esc(PIPE_SHORT[id])} · Lv.${eng.lvl}</b>${pipeDot(id)}</div>
      ${meter(kind, frac, on ? `${pct1(frac)} to Lv.${eng.lvl + 1}` : engineLockText(id), 'eng_' + id)}
      <div class="pn-what">${esc(PIPE_WHAT[id])}</div>
      ${on && SNS.FUEL_BONUS[id] ? `<div class="pn-pay">Next fuel: +${fuelPer(id)}% ${esc(SNS.FUEL_BONUS[id].text)}</div>` : ''}
    </div>${det(id)}`;
  };
  const srcNode = (id, kind, title, what, tip) => `<div class="pipe-node n-${kind}${sel(id)}" data-act="pick_pipe" data-id="${id}" title="${esc(tip)}">
      <div class="pn-top">${tok(kind, 'sm')}<b>${title}</b>${pipeDot(id)}</div>
      <div class="pn-what">${what}</div>
      ${SNS.rigRoom(S, false, id === 'workers' ? 'harv' : 'tap') > 0 ? `<div class="pn-pay">Next: +${id === 'workers' ? `${fmt(c.P('alloy') * (SNS.isHomeBuilt(S, 'refinery') ? 1.3 : 1))} Alloy/s` : `${fmt(0.4 * c.P('power'))} Power/s`}</div>` : '<div class="pn-pay full">All slots filled</div>'}
    </div>${det(id)}`;
  // a lane's result: one number and what it is; tap for the full breakdown
  const outNode = (kind, icon, title, big, col, what, at, tip, cls) => `<div class="pipe-node n-${kind}${cls || ''}" ${at} title="${esc(tip)}">
      <div class="pn-top">${tok(icon, 'sm')}<b>${title}</b></div>
      <div class="num pn-big" style="color:${col}">${big}</div>
      <div class="pn-what">${what}</div>
    </div>`;

  const lane3 = (() => {
    const on = salvOn(), feed = on ? (S.engines.drill.lvl + S.engines.decoder.lvl) * 0.22 : 0;
    return `<div class="pipe-lane${pFocus === 'salvage' && on ? ' focused' : ''}${on ? '' : ' locked'}">
      ${laneHead('salvage', on)}
      ${outNode('salvage', 'salvage', 'Salvage', fmt(S.res.salvage), 'var(--salvage)', on ? 'fed by Drill + Decoder levels' : 'comes from raids', 'data-act="ledger" data-k="salvage"', on ? `Your Drill and Decoder levels feed +${fmt(feed)}/s into the Scrap Press. ${tapWord(1)} to see where Salvage comes from.` : `${SALVAGE_LOCK}. ${tapWord(1)} to see where Salvage comes from.`, on ? '' : ' off')}
      <div class="pipe-tube p-salvage"></div>
      ${engNode('press', 'salvage', 'salvage')}
      <div class="pipe-tube p-cyan"></div>
      ${engNode('array', 'cyan', 'mast')}
      <div class="pipe-tube p-cyan"></div>
      ${outNode('cyan', 'mast', 'The Lantern', `×${c.P('signal').toFixed(2)}`, '#7dd3fc', `Signal regen · ${SNS.SIGNAL_TUNE.max + c.A('signalCap')} max Signal`, 'data-act="screen" data-s="workshop"', 'Signal pays for Lantern broadcasts in raids.', on ? '' : ' off')}
    </div>`;
  })();

  // Optional 4th lane once the Star Chart is open
  const galLane = SNS.galaxyOpen(S) ? (() => {
    const G = SNS.ensureGalaxy(S), gb = SNS.galaxyBonus(S), go = 'data-act="screen" data-s="galaxy"';
    const ownedW = Object.values(G.worlds).filter(w => w.owned).length, trades = Object.values(G.worlds).filter(w => w.trade).length;
    return `<div class="pipe-lane gal">
      <div class="pipe-lane-h"><div class="plh-txt"><b>${ico('route')} Star Chart → empire-wide bonuses</b><span>Systems you hold make Isotopes and lift Alloy, Data and squad damage everywhere.</span></div></div>
      ${outNode('data', 'route', 'Star Chart', `${ownedW}/${Object.keys(G.worlds).length}`, '#e9d5ff', `systems held · ${trades} trade route${trades === 1 ? '' : 's'}`, go, `${tapWord(1)} to open the Star Chart.`)}
      <div class="pipe-tube p-data"></div>
      ${outNode('data', 'data', 'Isotopes', fmt(S.res.isotopes || 0), '#e9d5ff', 'in stock', go, `+${fmt(SNS.isotopeRate(S))}/s from your systems and Trade Pacts.`)}
      <div class="pipe-tube p-cyan"></div>
      ${outNode('cyan', 'mast', 'Warp Condenser', `+${Math.round((gb.alloyMul - 1) * 100)}% Alloy`, 'var(--cyan)', `and +${Math.round((gb.dataMul - 1) * 100)}% Data`, go, 'Bonus from the systems you hold.')}
      <div class="pipe-tube p-good"></div>
      ${outNode('good', 'good', 'Empire Fleet', `×${gb.dmgMul.toFixed(2)}`, 'var(--good)', 'squad damage', go, 'Interstellar Sovereignty Bonus.')}
    </div>`;
  })() : '';

  // Ruling 319: the status chips; Buy next and Fuel all only with the Quartermaster Dispatch doctrine
  const diag = SNS.pipeDiagnose(S, c), nx = diag.quickBuy ? pipeNext() : null;
  const qBtn = inline && SNS.BASE_ENGINES[selPipe] ? pipeQBtn : '';
  const quick = nx ? `<div class="pnx-quick${nx.ok ? ' ok' : ''}" title="The cheapest boost for what you hold right now">
      <div class="pnx-txt">${tok(nx.ok ? 'good' : 'time', 'sm')}<span><b>${nx.ok ? 'Buy next' : 'Saving for'}: ${esc(nx.name)}</b> · ${esc(nx.why)}</span></div>
      <div class="pnx-btns"><button class="btn ${nx.ok ? 'buy' : ''}" ${nx.at} ${nx.ok ? '' : 'disabled'}>Buy <span class="cost">${costStr(nx.cost)}</span></button><button class="btn" data-act="fuel_all" ${fuelable ? '' : 'disabled'} title="One fuel for every engine you can afford">${ico('pipe')} Fuel all (${fuelable})</button></div>
    </div>` : '';
  const nextHtml = `<div class="pipe-next"><div class="pipe-chips" role="group" aria-label="Pipeline status">${pipeChips(diag)}${qBtn}</div>${quick}</div>`;

  // Troop training and the supply network: one tap away instead of always open
  const allSites = SNS.outpostList(S);
  const more = (() => {
    const parts = [st >= 1 ? 'Troop training' : '', 'supply network'].filter(Boolean).join(' and ');
    const sum = `${st >= 1 ? `${readyCnt} ship${readyCnt === 1 ? '' : 's'} ready · ` : ''}${allSites.length} site${allSites.length === 1 ? '' : 's'}`;
    const btn = `<button class="pipe-more" data-act="pipe_more" aria-expanded="${pipeMore}">${pipeMore ? '▾' : '▸'} ${parts.charAt(0).toUpperCase() + parts.slice(1)} <span class="mute">· ${sum}</span></button>`;
    if (!pipeMore) return btn;
    const netCards = allSites.map(site => {
      const isHome = site.id === 'hq';
      const rSrc = isHome ? S.rigs : (site.rigs || { harv: 0, tap: 0 });
      const L = isHome ? SNS.ensureBaseLayout(S) : (site.layout || {});
      const tBuilt = Object.values(L).filter(v => v && v.kind === 'turret' && v.status === 'built').length;
      const hubMul = (!isHome && L.refinery && L.refinery.status === 'built') ? 1.3 : 1.0;
      const aRate = site.offline ? 0 : (rSrc.harv || 0) * 1.0 * c.P('alloy') * hubMul;
      const pRate = site.offline ? 0 : (rSrc.tap || 0) * 0.4 * c.P('power') * hubMul;
      return `<div class="op-net-card${site.offline ? ' jammed' : ''}">
        <div class="row sp"><b>${esc(site.name)}</b><span class="chip ${site.offline ? 'red' : 'gd'}">${site.offline ? 'Jammed' : 'Online'}</span></div>
        <div class="small mute">${Math.floor(rSrc.harv || 0)} Haulers · ${Math.floor(rSrc.tap || 0)} Kites · ${tBuilt}/${SNS.MAX_BASE_TURRETS} Turrets</div>
        <div class="row sp small" style="margin-top:2px"><span>${rc('alloy', '+' + fmt(aRate) + '/s')} ${rc('power', '+' + fmt(pRate) + '/s')}</span><button class="btn sm ${site.offline ? 'danger' : ''}" data-act="visit_base" data-id="${esc(site.id)}">${site.offline ? 'View Occupation' : 'Visit'}</button></div>
      </div>`;
    }).join('');
    const train = st >= 1 ? (() => { const fl = SNS.fleetRefitCost(S, c), arOk = SNS.autoRefitUnlocked(S); return `<div class="card s-team">
      ${head('drone', 'Troop training', `<span class="chip gd">${readyCnt} ship${readyCnt === 1 ? '' : 's'} ready</span>`)}
      ${fleetCardsHtml(false)}
      <div style="margin:7px 0">${trainingBarHtml(c, false)}</div>
      <div class="small mute">Bandwidth ${SNS.supplyUsed(S)}/${c.A('supply')} used · includes troops in training</div>
      ${fl.missing ? `<div class="small ${fl.reason ? 'warn' : 'mute'}" style="margin-top:3px">${fl.reason === 'bandwidth' ? esc(bandwidthNote(true)) : fl.reason === 'cost' ? `${fl.missing} seat${fl.missing === 1 ? '' : 's'} stay empty until the bank has ${esc(missingResources(fl.cost).join(' and '))}.` : costPlain(fl.cost) ? `Filling the ${fl.missing} empty seat${fl.missing === 1 ? '' : 's'} costs ${costStr(fl.cost)}${incomeTxt(fl.cost) ? ` (${incomeTxt(fl.cost)})` : ''}.` : ''}${S.autoRefit && arOk ? ' Auto-Refit pays it as the bank allows.' : ''}</div>` : ''}
      <div class="row" style="margin-top:8px;flex-wrap:wrap">
        <button class="btn primary" data-act="refit_fleet" ${fl.missing ? '' : 'disabled'}>${ico('scrapper')} ${fl.missing ? `Fill all ships (${fl.missing})` : (S.queue.length ? 'All queued' : 'All ships full')} <span class="cost">${fl.missing ? costStr(fl.cost) : ''}</span></button>
        <button class="btn" data-act="focus_base" data-id="barracks">${ico('foundry')} Squad types</button>
        <span class="chip ${S.autoRefit ? 'gd' : 'mute'}">${!arOk ? 'Auto-Refit unlocks with your first win' : S.autoRefit ? 'Auto-Refit ON' : 'Auto-Refit OFF'}</span>
        ${st >= GSTEP.fill ? `<button class="btn buy-keys" data-act="screen" data-s="world" style="margin-left:auto">${ico('compass')} World Map</button>` : ''}
      </div>
    </div>`; })() : '';
    return `${btn}${train}<div class="card s-cyan">
      ${head('mast', 'Outpost & Colony Supply Network', `${allSites.length} site${allSites.length === 1 ? '' : 's'} feeding your stockpile`)}
      <div class="op-net-grid">${netCards}</div>
    </div>`;
  })();

  const dr = S.engines.drill, dc = S.engines.decoder;
  return `${pipeBar('engines')}
  <div class="scr-body${inline ? ' one' : ''}">
    <div class="scr-main">
      ${nextHtml}
      <div class="pipe-lane${pFocus === 'alloy' ? ' focused' : ''}${diag.lag === 'alloy' ? ' lag' : ''}">
        ${laneHead('alloy', true)}
        ${srcNode('workers', 'alloy', `Haulers ×${S.rigs.harv}`, `Haul Alloy · <b style="color:var(--alloy)">+${fmt(S.rate.alloy)}/s</b>`, `${S.rigs.harv} Haulers working the Alloy Lodes, each feeding +1/s into the Ore Smelter. ${tapWord(1)} to buy more.`)}
        <div class="pipe-tube p-alloy"></div>
        ${engNode('smelter', 'alloy', 'alloy')}
        <div class="pipe-tube p-cyan"></div>
        ${engNode('drill', 'cyan', 'scrapper')}
        <div class="pipe-tube p-good"></div>
        ${outNode('good', 'hp', 'Troop Power', `×${c.P('dmg').toFixed(2)}`, 'var(--good)', 'squad damage, all sources', 'data-act="ledger" data-k="dmg"', `Squad damage from every source multiplied together. The Squad Drill's share: +${Math.round(SNS.enginePer(S, 'drill') * dr.lvl * 100)}% HP & damage.${c.P('dmg') > SNS.COMBAT_SOFT.knee ? ' Above ×3, extra damage and HP count for less (combat scaling).' : ''} ${tapWord(1)} for the breakdown.`)}
      </div>
      <div class="pipe-lane${pFocus === 'power' ? ' focused' : ''}${diag.lag === 'power' || diag.lag === 'data' ? ' lag' : ''}">
        ${laneHead('power', true)}
        ${srcNode('taps', 'power', `Ion Kites ×${S.rigs.tap}`, `Pull Power · <b style="color:var(--power)">+${fmt(S.rate.power)}/s</b>`, `${S.rigs.tap} Ion Kites over the Updraft Vents, each feeding +1.15/s into the Capacitor. ${tapWord(1)} to buy more.`)}
        <div class="pipe-tube p-power"></div>
        ${engNode('grid', 'power', 'power')}
        <div class="pipe-tube p-data"></div>
        ${engNode('decoder', 'data', 'data')}
        <div class="pipe-tube p-data"></div>
        ${outNode('data', 'keys', 'Raid Loot', `×${c.P('loot').toFixed(2)}`, 'var(--keys)', 'loot from every raid', 'data-act="ledger" data-k="loot"', `Raid loot from every source multiplied together. The Decoder's share: +${Math.round(SNS.enginePer(S, 'decoder') * dc.lvl * 100)}% loot & Data. ${tapWord(1)} for the breakdown.`)}
      </div>
      ${lane3}
      ${galLane}
      ${more}
      ${calibSection(c)}
    </div>
    ${inline ? '' : `<div class="scr-side">${insp}</div>`}
  </div>`;
}

// 2. Research (8 Dec 2026 overhaul): three branch tabs, collapsible sub-branches, one row per project. The lattice is gone.
let selResBranch = null;
// the three research branches are collapsed sections (beta.20 item 0, Part A); the recommended project's branch opens first
const resBranchOn = {};
function resBranchOpen(id, nextR) { return resBranchOn[id] !== undefined ? resBranchOn[id] : !!(nextR && nextR.branch === id); }
const resOpen = {};   // 'branch.sub' -> true/false once the player has toggled it
function resSubOpen(key, next) {
  if (resOpen[key] !== undefined) return resOpen[key];
  const [b, sid] = key.split('.'), subs = SNS.RESEARCH_SUBS[b] || [];
  const nr = next ? SNS.RESEARCH_BY_ID[next] : null;
  return (subs[0] && subs[0].id === sid) || !!(nr && nr.branch === b && nr.sub === sid);
}
function resState(r, lab, threads) {
  const l = S.research[r.id] || 0;
  if (l >= r.max) return 'done';
  const qi = lab.findIndex(p => p.id === r.id);
  if (qi >= 0) return qi < threads ? 'running' : 'queued';
  if (SNS.researchSealed(S, r.id)) return 'sealed';
  if (!SNS.researchReqMet(S, r.id)) return 'locked';
  return 'open';
}
// One line a project (beta.20 item 0, Part A): name, level, cost and time chips, one small Start button, the effect on one clipped line.
// Running, queued, locked and finished projects fold to a single short line. `pin` marks the recommended row.
function resRow(r, next, lab, threads, c, pin) {
  const st = resState(r, lab, threads), l = S.research[r.id] || 0;
  const full = lab.length >= SNS.labQueueCap(S), trial = S.trial === 'blind';
  const cost = st === 'done' ? 0 : SNS.researchCost(S, r.id), t = st === 'done' ? 0 : SNS.researchTime(S, r.id, c);
  const canStart = st === 'open' && !full && !trial && S.res.data >= cost;
  const reqs = (r.req || []).map(q => `<span class="chip ${(S.research[q] || 0) > 0 ? 'gd' : 'red'}">${esc(SNS.RESEARCH_BY_ID[q].name)}</span>`).join(' ');
  const tags = `${pin ? '<span class="chip gd">Recommended</span>' : next === r.id ? '<span class="chip gd">Next</span>' : ''}${SNS.researchIsNew(S, r.id) ? '<span class="chip cy">NEW</span>' : ''}${r.excl ? '<span class="chip">Fork</span>' : ''}`;
  const descTxt = r.id === 'bandwidth' ? `${r.desc} · lets you crew more troops & extra Dropships` : r.desc;
  const fillQ = st === 'open' && !trial && !full && !canStart && S.res.data < cost ? SNS.shortfallQuote(S, { data: cost }) : null;
  let right = '', line2 = `<div class="res-d">${esc(descTxt)}</div>`, meta = '';
  if (st === 'open') {
    meta = `<span class="res-m">${rc('data', fmt(cost))} · ${ico('time')} ${dur(t)}</span>`;
    right = fillQ && fillQ.ok ? `<button class="btn sm buy-data" data-act="research_fill" data-id="${r.id}" title="Pays the missing Data with Beryl, only when you confirm">Start · ${ico('keys')}${fillQ.beryl}</button>`
      : `<button class="btn sm ${canStart ? 'buy-data' : ''}" data-act="research" data-id="${r.id}" ${canStart ? '' : 'disabled'} title="${esc(canStart ? '' : trial ? 'Blind Run: the Spire is offline' : full ? 'The research queue is full' : `Need ${fmt(Math.ceil(cost - S.res.data))} more Data`)}">${trial ? 'Offline' : full ? 'Full' : 'Start'}</button>`;
  } else if (st === 'locked') { meta = `<span class="res-m">${rc('data', fmt(cost))} · ${ico('time')} ${dur(t)}</span>`; right = '<span class="chip">Locked</span>'; line2 = `<div class="res-d">${esc(descTxt)} · from ${reqs}</div>`; }
  else if (st === 'sealed') { right = '<span class="chip red">Sealed</span>'; line2 = `<div class="res-d">${esc(SNS.researchBlock(S, r.id) || '')}</div>`; }
  else { right = { done: '<span class="chip gd">Done</span>', running: '<span class="chip cy">Running</span>', queued: '<span class="chip">Queued</span>' }[st]; line2 = ''; }
  const pips = `<span class="pips" role="img" aria-label="Level ${l} of ${r.max}">${Array.from({ length: r.max }, (_, i) => `<i${i < l ? ' class="on"' : ''}></i>`).join('')}<em>Lv ${l}/${r.max}</em></span>`;
  const subRow = tags || meta ? `<div class="res-subrow">${tags ? `<span class="res-tags">${tags}</span>` : ''}${meta}</div>` : '';
  return `<div class="res-row cmp st-${st}${next === r.id ? ' next' : ''}${pin ? ' pin' : ''}" style="--disc:${LabArt.color(r)}">
    <div class="res-head"><span class="res-ic">${LabArt.icon(r.sub)}</span><div class="res-left"><button class="res-name" data-act="res_info" data-id="${r.id}"><b>${esc(r.name)}</b></button>${pips}</div></div>
    ${subRow}
    ${line2}
    <div class="res-right">${right}</div>
  </div>`;
}
function sResearchGrid(c) {
  const lab = S.lab || [], threads = Math.max(1, SNS.labThreads(S, c) || 1);
  const next = SNS.researchNext(S), nextR = next ? SNS.RESEARCH_BY_ID[next] : null;
  const full = lab.length >= SNS.labQueueCap(S), trial = S.trial === 'blind';
  const running = Math.min(lab.length, threads), free = Math.max(0, threads - running);
  // #795 #8: clear idle vs running header ("Research idle · 1 free thread")
  const idleLine = trial ? '<div class="res-idle card s-threat small"><b>Trial: Blind Run.</b> The Research Spire is offline for this run.</div>'
    : running === 0 ? `<div class="res-idle idle"><b>Research idle</b> · ${free} free thread${free === 1 ? '' : 's'} · ${fmt(S.res.data)} Data</div>`
    : free > 0 ? `<div class="res-idle idle"><b>Research running</b> · ${running}/${threads} (${free} free thread${free === 1 ? '' : 's'}) · ${fmt(S.res.data)} Data</div>`
    : `<div class="res-idle"><b>Research running</b> · ${running}/${threads} thread${threads === 1 ? '' : 's'} · ${fmt(S.res.data)} Data</div>`;
  let pinHtml = '<div class="res-next small mute">Nothing is open to start right now.</div>';
  if (nextR) pinHtml = resRow(nextR, next, lab, threads, c, true);
  // every project you can start now, cheapest first, across all branches (the recommended one is pinned above)
  const ready = SNS.RESEARCH.filter(r => r.id !== next && resState(r, lab, threads) === 'open' && S.res.data >= SNS.researchCost(S, r.id) && !full && !trial)
    .sort((a, b) => SNS.researchCost(S, a.id) - SNS.researchCost(S, b.id));
  const readyHtml = ready.length ? `<div class="sec-h">Ready to start <span class="mute">${ready.length}</span></div><div class="res-rows">${ready.map(r => resRow(r, next, lab, threads, c)).join('')}</div>` : '';
  // the three branches fold into sections, each holding its own folds
  const branches = Object.entries(SNS.BRANCHES).map(([id, b]) => {
    const all = SNS.RESEARCH.filter(r => r.branch === id), done = all.filter(r => (S.research[r.id] || 0) >= r.max).length;
    const open = resBranchOpen(id, nextR);
    const subs = open ? (SNS.RESEARCH_SUBS[id] || []).map(sub => {
      const key = id + '.' + sub.id, sOpen = resSubOpen(key, next);
      const nodes = SNS.RESEARCH.filter(r => r.branch === id && r.sub === sub.id).sort((a, b) => a.tier - b.tier);
      const sDone = nodes.filter(r => (S.research[r.id] || 0) >= r.max).length;
      const hasNext = !!nextR && nextR.branch === id && nextR.sub === sub.id;
      return `<section class="res-sub-s${sOpen ? ' open' : ''}">
        <button class="res-sub" data-act="res_sub" data-id="${key}" aria-expanded="${sOpen}">
          <span class="res-sub-h"><b>${esc(sub.name)}</b> <span class="mute">${sDone}/${nodes.length} done</span>${hasNext ? ' <span class="chip gd">Next is here</span>' : ''}</span>
          <span class="res-caret">${sOpen ? '▾' : '▸'}</span>
          <span class="small mute">${esc(sub.intro)}</span>
        </button>
        ${sOpen ? `<div class="res-rows">${forkGroups(nodes).map(g => g.length > 1 ? `<div class="fork-pair"><span class="fork-badge">Fork — choose 1</span>${g.map(r => resRow(r, next, lab, threads, c)).join('')}</div>` : resRow(g[0], next, lab, threads, c)).join('')}</div>` : ''}
      </section>`;
    }).join('') : '';
    return `<section class="res-branch b-${id}${open ? ' open' : ''}">
      <button class="res-br2" data-act="res_branch" data-id="${id}" aria-expanded="${open}"><span>${open ? '▾' : '▸'} <b>${esc(b.name)}</b> <span class="mute">${done}/${all.length}</span></span><span class="small mute">${esc(b.intro)}</span></button>
      ${subs}
    </section>`;
  }).join('');
  // the Lab Workbench: a bay a thread, then what waits in the queue
  const bays = Array.from({ length: threads }, (_, i) => {
    const p = i < lab.length ? lab[i] : null, r = p && SNS.RESEARCH_BY_ID[p.id];
    if (!r) return `<div class="bay idle"><div class="bay-h"><b>Bay ${i + 1}</b><span class="chip">Standby</span></div><div class="bp off"></div><div class="small mute">Pick a blueprint below to load this bay.</div></div>`;
    return `<div class="bay run" style="--disc:${LabArt.color(r)}">
      <div class="bay-h"><b>Bay ${i + 1}</b><span class="mute" data-bartxt="labt_${i}">${dur(p.left)} left</span></div>
      ${LabArt.view(r.sub)}
      <div class="bay-name"><b>${esc(r.name)}${r.max > 1 ? ' Lv.' + p.lvl : ''}</b></div>
      <div class="rh-bar"><i data-bar="lab_${i}" style="width:${(100 * researchFill(1 - p.left / p.total)).toFixed(1)}%"></i></div>
      <div class="bay-acts">
        <button class="btn buy-keys sm" data-act="lab_rush" data-i="${i}" ${S.res.keys >= SNS.rushCost(p) ? '' : 'disabled'}>Rush <span class="cost">${rc('keys', SNS.rushCost(p))}</span></button>
        <button class="btn sm" data-act="lab_cancel" data-i="${i}">Cancel (refund)</button>
      </div>
    </div>`;
  }).join('');
  const second = (S.research.thread || 0) > 0 ? '' : `<div class="bay locked"><div class="bay-h"><b>Bay ${threads + 1}</b><span class="chip">Locked</span></div><div class="bp off"></div><div class="small mute">Opens with <b>${esc(SNS.RESEARCH_BY_ID.thread.name)}</b> (Archive Relay).</div></div>`;
  const queued = lab.slice(threads).map((p, k) => {
    const i = threads + k, r = SNS.RESEARCH_BY_ID[p.id];
    return `<div class="qchip" style="--disc:${LabArt.color(r)}">${LabArt.icon(r.sub)}<span><b>${esc(r.name)}${r.max > 1 ? ' Lv.' + p.lvl : ''}</b><small data-bartxt="labt_${i}">queued</small></span><button class="btn sm" data-act="lab_cancel" data-i="${i}">Cancel</button></div>`;
  }).join('');

  return `${researchTabs('research')}
  <div class="scr-body res-scr">
    <div class="scr-main res-main">
      ${idleLine}
      <div class="sec-h">Lab Workbench <span class="mute">${Math.min(lab.length, threads)}/${threads} running</span></div>
      <div class="bays">${bays}${second}</div>
      ${queued ? `<div class="qline">${queued}</div>` : ''}
      <div class="res-pin">${pinHtml}</div>
      ${readyHtml}
      <div class="sec-h">All projects</div>
      <div class="res-branches">${branches}</div>
      ${uiTipHtml('How Research works', 'Projects run in real time, offline too. In a <b>Fork</b> pair, starting one seals the other. Tap any project name for details.')}
      ${uiTipHtml('Lab Scheduler & rushing', `${S.workshop && S.workshop.scheduler ? '<b>Lab Scheduler</b> active: auto-starts the cheapest idle project.' : 'Install Workshop <b>Lab Scheduler</b> to auto-start idle projects.'} Rushing costs 1 Beryl per 5m left.`)}
    </div>
  </div>`;
}
// a sub-branch's projects in order, each fork pair kept together
function forkGroups(nodes) {
  const out = [], seen = new Set();
  for (const r of nodes) {
    if (seen.has(r.id)) continue;
    const other = r.excl && nodes.find(x => r.excl.includes(x.id) && !seen.has(x.id));
    const g = other ? [r, other] : [r];
    g.forEach(x => seen.add(x.id)); out.push(g);
  }
  return out;
}

// the Research Spire has no bar of its own any more: the Grow tab row names it, and the bottom bar is the way back (beta.20)
function researchTabs() { return ''; }
// Crew (beta.20): Subroutines and Expeditions, one tab of Grow, two sections on one page
function sCrew(c) {
  const owned = Object.keys(S.subs.owned).length, ex = SNS.expedOpen(S), out = S.exped?.runs?.length || 0;
  return `<div class="crew-page">
    ${owned ? `<div class="sec-h crew-sec" id="crew-subs">${tok('sub', 'sm')} Subroutines (${owned})</div>${sSubs(c)}` : ''}
    ${ex ? `<div class="sec-h crew-sec" id="crew-exped">${tok('route', 'sm')} Expeditions${out ? ` (${out} out)` : ''}</div>${sExped(c)}` : ''}
  </div>`;
}

// 3. Subroutines: Ruling 249-B smooth both-ways click-to-slot UX (Pick slot -> pick Subroutine OR Pick Subroutine -> pick slot)
let selectedSubId = null, openSubSlotSys = null;
function sSubs(c) {
  const owned = Object.keys(S.subs.owned);
  if (selectedSubId && (!S.subs.owned[selectedSubId] || SNS.onExpedition(S, selectedSubId))) selectedSubId = null;
  const slotsN = Math.round(c.A('subSlots'));
  const used = Object.values(S.subs.assign).filter(Boolean).length;
  const freeSubs = owned.filter(id => !S.subs.assign[id] && !SNS.onExpedition(S, id));
  const slottedSubs = owned.filter(id => !!S.subs.assign[id] && !SNS.onExpedition(S, id));
  const armedX = selectedSubId ? SNS.SUBS[selectedSubId] : null;
  const sysCards = Object.entries(SNS.SLOTS).map(([sys, sl]) => {
    const who = Object.keys(S.subs.assign).find(id => S.subs.assign[id] === sys && S.subs.owned[id]);
    const sub = who && S.subs.owned[who];
    const home = who && SNS.SUBS[who].native === sys;
    const f = sub ? sl.per * sub.lvl * (home ? 1 : 0.5) : 0;
    const isChooserOpen = !who && !selectedSubId && openSubSlotSys === sys;
    const isArmedTarget = !!selectedSubId && who !== selectedSubId;
    const canFillEmpty = !who && (used < slotsN ? (freeSubs.length > 0 || slottedSubs.length > 0) : slottedSubs.length > 0);
    const isClickable = isArmedTarget || (!who && (freeSubs.length > 0 || slottedSubs.length > 0 || used >= slotsN));
    let chooserHtml = '';
    if (isChooserOpen) {
      const sortedFree = freeSubs.slice().sort((a, b) => ((SNS.SUBS[b].native === sys ? 1 : 0) - (SNS.SUBS[a].native === sys ? 1 : 0)) || ((S.subs.owned[b].lvl || 1) - (S.subs.owned[a].lvl || 1)));
      const sortedSwap = slottedSubs.filter(id => S.subs.assign[id] !== sys).sort((a, b) => ((SNS.SUBS[b].native === sys ? 1 : 0) - (SNS.SUBS[a].native === sys ? 1 : 0)));
      const opts = [];
      if (used < slotsN) {
        for (const id of sortedFree) {
          const X = SNS.SUBS[id], sObj = S.subs.owned[id], isH = X.native === sys;
          opts.push(`<button class="slot-opt${isH ? ' home' : ''}" data-act="sub_assign" data-id="${id}" data-sys="${sys}"><span><b>${esc(X.name)}</b> · Lv.${sObj.lvl}${isH ? ' <span class="chip gd">home ★</span>' : ''}</span><span class="small" style="color:var(--good)">+${Math.round(sl.per * sObj.lvl * (isH ? 100 : 50))}%</span></button>`);
        }
      }
      for (const id of sortedSwap) {
        const X = SNS.SUBS[id], sObj = S.subs.owned[id], isH = X.native === sys, fromSys = S.subs.assign[id];
        const fromNm = (SNS.SLOTS[fromSys] && SNS.SLOTS[fromSys].name) || fromSys;
        opts.push(`<button class="slot-opt swap${isH ? ' home' : ''}" data-act="sub_assign" data-id="${id}" data-sys="${sys}"><span><b>${esc(X.name)}</b> · Lv.${sObj.lvl}${isH ? ' ★' : ''} <span class="mute">from ${esc(fromNm)}</span></span><span class="small mute">Move</span></button>`);
      }
      chooserHtml = `<div class="slot-chooser">${opts.length ? opts.join('') : '<div class="small mute">No available Subroutines to slot.</div>'}</div>`;
    }
    const emptyBody = isArmedTarget
      ? `<div class="slot-cta">+ Tap to slot ${esc(armedX.name)}${armedX.native === sys ? ' ★' : ''}</div>`
      : used >= slotsN
        ? `<div class="slot-full-note">Slots full (${used}/${slotsN})</div>${slottedSubs.length ? '<div class="small mute">Tap to move an active Subroutine here</div>' : ''}`
        : freeSubs.length === 1
          ? `<div class="slot-cta">+ Tap to slot ${esc(SNS.SUBS[freeSubs[0]].name)}${SNS.SUBS[freeSubs[0]].native === sys ? ' ★' : ''}</div>`
          : freeSubs.length > 1
            ? `<div class="slot-cta">${isChooserOpen ? '▾ Pick Subroutine' : '+ Tap to slot'}</div>`
            : slottedSubs.length
              ? `<div class="slot-cta">${isChooserOpen ? '▾ Move Subroutine here' : '⇄ Tap to move crew here'}</div>`
              : `<div class="small mute">Recover a Subroutine to slot here.</div>`;
    return `<div class="slotcard${who ? ' on' : ''}${who && home ? ' home' : ''}${isClickable ? ' clickable' : ''}${isArmedTarget ? ' armed-target' : ''}${isChooserOpen ? ' chooser-open' : ''}"${isClickable ? ` data-act="sub_slot_card" data-sys="${sys}" role="button" tabindex="0"` : ''}>
      <div class="sc-h">${tok(SLOT_KIND[sys] || 'cyan', 'sm')}<b>${esc(sl.name)}</b><span class="mute">+${Math.round(sl.per * 100)}% ${esc(sl.text)}/lv</span></div>
      ${who ? `<div class="sc-who">${RoomArt.avatar(who)}<b>${esc(SNS.SUBS[who].name)}</b> · Lv.${sub.lvl}${home ? ' <span class="chip gd">home ★</span>' : ' <span class="chip">50% away</span>'}</div>
        <div class="kv small"><span>Bonus now</span><span style="color:var(--good)">+${Math.round(f * 100)}% ${esc(sl.text)}</span></div>
        ${isArmedTarget ? `<div class="slot-cta">⇄ Tap to swap with ${esc(armedX.name)}${armedX.native === sys ? ' ★' : ''}</div>` : `<button class="btn" data-act="sub_assign" data-id="${who}" data-sys="" style="width:100%;min-height:44px">Unslot</button>`}`
      : `${emptyBody}${chooserHtml}`}
    </div>`;
  }).join('');
  const list = owned.length ? owned.map(id => {
    const sub = S.subs.owned[id], X = SNS.SUBS[id], need = SNS.xpNeed(sub.lvl), at = S.subs.assign[id];
    const onExp = SNS.onExpedition(S, id), isArmed = selectedSubId === id;
    const opts = Object.keys(SNS.SLOTS).map(sys => `<button class="${at === sys ? 'on' : ''}" data-act="sub_assign" data-id="${id}" data-sys="${sys}" title="Slot into ${esc(SNS.SLOTS[sys].name)}${X.native === sys ? ' (home system, full rate)' : ''}">${ico(SLOT_KIND[sys] || 'cyan')}${X.native === sys ? '★' : ''}</button>`).join('');
    return `<div class="subrow${onExp ? '' : ' selectable'}${isArmed ? ' armed' : ''}"${onExp ? '' : ` data-act="sub_arm" data-id="${id}"`}>
      <div class="sr-h">${RoomArt.avatar(id)}<b>${esc(X.name)}</b><span class="chip">Lv.${sub.lvl}</span>${isArmed ? '<span class="chip or">Armed · pick slot</span>' : ''}<span class="mute small">home: ${esc(SNS.SLOTS[X.native] ? SNS.SLOTS[X.native].name : X.native)}</span></div>
      <div class="small mute" style="font-style:italic;margin-bottom:4px">"${esc(X.quote)}"</div>
      ${meter('data', sub.xp / need, `${sub.xp.toFixed(1)} / ${need} XP`, 'subxp_' + id, true)}
      <div class="row sp small" style="margin-top:5px"><span class="mute">${onExp ? '<b style="color:var(--power)">On expedition</b>' : at ? 'In ' + esc(SNS.SLOTS[at].name) : 'Idle · tap card to arm'}</span><div class="seg slot-seg">${opts}</div></div>
    </div>`;
  }).join('') : `<div class="small mute">None recovered yet. Overwrite STATIC bases or run recon flights to recover Subroutines.</div>`;
  const explainTxt = `Slot a Subroutine into a system for XP and bonuses (full rate in its <b>home system ★</b>, half rate elsewhere).${slotsN < 5 ? ' Research Subroutine Bus for more slots.' : ''}${SNS.milestoneOn(S, 3) ? ' Levels survive Rollback.' : ' Rollback trims levels until Rollback 3.'}`;
  const introBox = uiTipHtml(`Slots: <b>${used}/${slotsN}</b> · Tap any slot or Subroutine to assign`, explainTxt);
  const armedBanner = armedX ? `<div class="sub-armed-bar"><span><b>${esc(armedX.name)}</b> armed — tap any system slot on the left to drop in.</span><button class="btn sm" data-act="sub_arm" data-id="">Cancel</button></div>` : '';
  return `${researchTabs('subs')}
  <div class="scr-body">
    <div class="scr-main">
      ${introBox}${armedBanner}
      <div class="slot-grid">${sysCards}</div>
    </div>
    <div class="scr-side">${head('sub', 'Recovered', `${owned.length}/${Object.keys(SNS.SUBS).length}`)}${list}</div>
  </div>`;
}

// 4. Workshop (the Salvage Bench): instant bulk refits with no cap, +35% to the bonus every 25 levels, AUTO switches
// the refit just bought: its row flashes and says so for a moment, instead of a toast over the rows below (7 Dec 2026)
let wsBought = null;
const wsFresh = id => !!wsBought && wsBought.id === id && performance.now() - wsBought.at < 1600;
function wsBuyN(id) {
  const w = SNS.WORKSHOP_BY_ID[id];
  if (w.group !== 'refit') return 1;
  if (wsMode === 'max') return Math.max(1, SNS.workshopAffordN(S, id, 1000));
  return +wsMode;
}
function benchRow(w) {
  const W = S.workshop || {}, l = W[w.id] || 0, k = WORK_KIND[w.id] || 'salvage';
  const maxed = l >= w.max, n = maxed ? 0 : wsBuyN(w.id), cost = maxed ? 0 : SNS.workshopCost(S, w.id, n);
  const ok = !maxed && S.res.salvage >= cost;
  const auto = w.group === 'refit' && W.servos;
  const autoOn = auto && (S.wsAuto || {})[w.id];
  let mid = '';
  if (w.group === 'refit') {
    const now = SNS.wsEff(w, l), nxt = SNS.wsEff(w, l + n), tier = Math.floor(l / SNS.WS_TIER), into = l % SNS.WS_TIER;
    mid = `<div class="b-eff"><b>+${fmtPct(now)} → +${fmtPct(nxt)}</b> ${esc(w.text)}${n > 1 ? ` <span class="mute">(+${n})</span>` : ''}</div>
      <div class="b-tier"><div class="b-tbar"><i style="width:${(into / SNS.WS_TIER * 100).toFixed(1)}%"></i></div><span>${tier ? `<b class="b-star">${mulTxt(SNS.wsTierMul(l))}</b> ` : ''}${SNS.WS_TIER - into} to ${mulTxt(SNS.wsTierMul(l + SNS.WS_TIER - into))}</span></div>`;
  } else mid = `<div class="b-eff mute">${esc(w.desc)}</div>`;
  const lvTxt = w.group === 'refit' ? `Lv ${l}` : w.group === 'fit' ? `Lv ${l}/${w.max}` : (maxed ? 'Installed' : 'Automation');
  const fresh = wsFresh(w.id);
  return `<div class="brow${ok ? ' afford' : ''}${maxed ? ' maxed' : ''}${autoOn ? ' auto' : ''}${w.group !== 'refit' ? ' wrap' : ''}${fresh ? ' bought' : ''}">
    ${w.group === 'refit' ? `<span class="part">${RoomArt.part(w.id)}</span>` : `<span class="led${l > 0 || maxed ? ' on' : ''}"></span>`}
    <div class="b-main"><div class="b-top"><b>${esc(w.name)}</b><span class="b-lv">${lvTxt}</span>${fresh ? `<span class="b-got">${w.group === 'auto' ? 'Installed' : wsBought.n > 1 ? `+${wsBought.n} levels` : '+1 level'}</span>` : ''}</div>${mid}</div>
    ${auto ? `<button class="b-auto${autoOn ? ' on' : ''}" data-act="ws_auto" data-id="${w.id}" title="Bench Servos buy this refit whenever you could afford it twice over">AUTO</button>` : ''}
    ${maxed ? '<span class="chip gd">✓</span>' : `<button class="btn ${ok ? 'buy-salvage' : ''} b-buy" data-act="ws_buy" data-id="${w.id}" ${ok ? '' : 'disabled'}>${w.group === 'refit' ? (wsMode === 'max' && !ok ? 'MAX' : '+' + n) : w.group === 'auto' ? 'Install' : '+1'} <span class="cost">${rc('salvage', fmt(cost))}</span></button>`}
  </div>`;
}
function fmtPct(f) { const p = f * 100; return (p >= 100 ? fmt(p) : p.toFixed(p < 10 ? 1 : 0)) + '%'; }
function sWorkshop(c) {
  const W = S.workshop || {};
  const refits = SNS.WORKSHOP.filter(w => w.group === 'refit'), fits = SNS.WORKSHOP.filter(w => w.group === 'fit'), autos = SNS.WORKSHOP.filter(w => w.group === 'auto');
  const lv = refits.reduce((a, w) => a + (W[w.id] || 0), 0);
  const modeBtn = (v, l) => `<button class="${wsMode === v ? 'on' : ''}" data-act="ws_mode" data-v="${v}">${l}</button>`;
  return `<div class="scr-bar">
    <h2 class="ws-h"><span class="ws-t">${tok('salvage')} Workshop · the Salvage Bench</span> ${rc('salvage', fmt(S.res.salvage) + ' Salvage')}</h2>
    <div class="row">${buyMulBar()}</div>
  </div>
  <div class="scr-body ws-scr">
    <div class="scr-main">
      <div class="sec-h">Refits <span class="mute">no level cap · +35% every ${SNS.WS_TIER} levels · reset on Rollback</span></div>
      <div class="bench parts">${refits.map(benchRow).join('')}</div>
      <div class="grid2" style="margin-top:14px;align-items:start">
        <div><div class="sec-h">Fittings <span class="mute">capped · reset on Rollback</span></div><div class="bench mods">${fits.map(benchRow).join('')}</div></div>
        <div><div class="sec-h">Automation <span class="mute">kept through every Rollback</span></div><div class="bench mods">${autos.map(benchRow).join('')}</div></div>
      </div>
      ${armoryOpen() ? armorySection(c) : ''}
    </div>
    <div class="scr-side">
      ${head('salvage', 'The Salvage Bench', `${lv} refit levels`)}
      <p class="small mute" style="margin:0 0 6px">Instant uncapped refits · +35% every ${SNS.WS_TIER} levels.${(S.locker || {}).headstart ? ` Head Start: Lv ${5 * S.locker.headstart}.` : ''}</p>
      ${uiTipHtml('Bench & Salvage guide', `Every refit is instant with no cap (+35% every ${SNS.WS_TIER} levels). ${W.servos ? '<b>Bench Servos</b> active: toggle AUTO on any refit.' : 'Install <b>Bench Servos</b> for AUTO refits.'} Salvage drops from raids, recon drones, base defense, and sorties.`)}
    </div>
  </div>`;
}

// The Armory is a section under the Workshop's refits (beta.20), not a tab: no switch here
function wsTabs() { return ''; }
const GRADE_TINT = ['#8b95a5', '#86efac', '#60a5fa', '#c084fc', '#fbbf24', '#fb7185'];
function gearStatTxt(it) { return Object.entries(SNS.gearStats(it)).map(([k, v]) => `+${fmtPct(v)} ${statName(k)}`).join(' · '); }
function gearChip(it) { return `<span class="gchip" style="--g:${GRADE_TINT[it.grade]}">${esc(SNS.GRADES[it.grade].name)}</span>`; }
function gearLine(it, eqd) {
  const G = SNS.GEAR_SLOTS[it.slot], cap = SNS.GRADES[it.grade].cap, oc = SNS.overhaulCost(it), maxed = (it.lvl || 0) >= cap;
  const okO = !maxed && S.res.salvage >= oc.salvage;   // overhauls are Salvage only now (oc.residue is 0)
  const cur = eqd ? null : SNS.findGear(S, S.armory.eq[it.slot]);
  const better = !eqd && (!cur || SNS.gearScore(it) > SNS.gearScore(cur) + 1e-9);
  return `<div class="gear${eqd ? ' eq' : ''}" style="--g:${GRADE_TINT[it.grade]}">
    ${tok(G.icon, 'sm')}
    <div class="g-main"><div class="b-top"><b>${esc(it.name)}</b>${gearChip(it)}<span class="b-lv">Mk.${it.mk}${it.lvl ? ` · Lv.${it.lvl}/${cap}` : ''}</span>${better ? '<span class="g-up" title="Stronger than what is in this slot now">▲</span>' : ''}</div>
      <div class="small g-st">${G.name} · ${gearStatTxt(it)}</div></div>
    <div class="g-btns">
      ${eqd ? `<button class="btn sm" data-act="gear_uneq" data-id="${it.slot}">Remove</button>` : `<button class="btn sm ${better ? 'buy' : ''}" data-act="gear_eq" data-id="${it.uid}">Equip</button>`}
      <button class="btn sm ${okO ? 'buy-keys' : ''}" data-act="gear_oh" data-id="${it.uid}" ${okO ? '' : 'disabled'} title="${maxed ? 'Fully overhauled' : `Overhaul to Lv.${(it.lvl || 0) + 1} (+12% to every stat on it)`}">${maxed ? 'Max' : `+1 ${rc('salvage', fmt(oc.salvage))}`}</button>
      ${eqd ? '' : `<button class="btn sm" data-act="gear_scrap" data-id="${it.uid}" title="Scrap for ${fmt(SNS.scrapValue(it))} Salvage">${ico('salvage')}${fmt(SNS.scrapValue(it))}</button>`}
    </div></div>`;
}
// The Armory: hardware stripped out of STATIC bases
function armorySection(c) {
  const A = SNS.ensureArmory(S), eq = A.eq;
  const slots = SNS.GEAR_SLOT_ORDER.map(sl => {
    const it = SNS.findGear(S, eq[sl]), G = SNS.GEAR_SLOTS[sl];
    const sock = body => `<div class="sock sk-${sl}${it ? ' lit' : ''}"${it ? ` style="--g:${GRADE_TINT[it.grade]}"` : ''}>${body}</div>`;
    return sock(it ? gearLine(it, true) : `<div class="gear empty">${tok(G.icon, 'sm')}<div class="g-main"><div class="b-top"><b>${G.name}</b><span class="b-lv mute">empty</span></div><div class="small mute">Takes hardware that raises ${statName(G.prim)}.</div></div></div>`);
  }).join('');
  const eqSet = new Set(Object.values(eq));
  const spares = A.items.filter(it => !eqSet.has(it.uid) && (gearFilter === 'all' || it.slot === gearFilter)).sort((a, b) => b.grade - a.grade || SNS.gearScore(b) - SNS.gearScore(a));
  const tot = {};
  for (const sl in eq) { const it = SNS.findGear(S, eq[sl]); if (it) { const st = SNS.gearStats(it); for (const k in st) tot[k] = (tot[k] || 1) * (1 + st[k]); } }
  const totTxt = Object.keys(tot).length ? Object.entries(tot).map(([k, v]) => `<div class="kv small"><span>${statName(k)}</span><span style="color:var(--good)">+${fmtPct(v - 1)}</span></div>`).join('') : '<div class="small mute">Nothing equipped yet.</div>';
  const filt = seg('gear_filter', gearFilter, [['all', 'All'], ...SNS.GEAR_SLOT_ORDER.map(k => [k, SNS.GEAR_SLOTS[k].name])]);
  const autoSeg = seg('gear_auto', A.autoScrap || 0, [[0, 'Off'], [1, 'Scrap'], [2, 'Issued'], [3, 'Certified'], [4, 'Audited']]);
  const spareGrade = Math.max(1, A.autoScrap || 1);
  return `<div class="sec-h armory-sec" id="armory-sec">${tok('gear', 'sm')} Armory <span class="mute">${A.items.length} piece${A.items.length === 1 ? '' : 's'} · hardware stripped from STATIC bases</span></div>
      <div class="armory">
      <div class="sec-h">Equipped <span class="mute">one piece per slot · kept through Rollback</span></div>
      <div class="sockets">${slots}<div class="sk-mid">${RoomArt.chassis()}</div></div>
      <div class="sec-h" style="margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">Racks <span class="mute">${A.items.length - eqSet.size} spare · ${A.items.length}/${SNS.gearCap(S)} spaces</span>${filt}</div>
      <div class="bench">${spares.length ? spares.map(it => gearLine(it, false)).join('') : '<div class="small mute">No spare hardware here. Win incursions to strip more out of STATIC bases.</div>'}</div>
      <div class="card s-keys armory-hw">
      ${head('gear', 'Hardware', `${eqSet.size}/5 slots`)}
      ${totTxt}
      <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap">
        <button class="btn sm buy" data-act="gear_best">Equip best</button>
        <button class="btn sm" data-act="gear_spares" data-g="${spareGrade}">Scrap spare ${esc(SNS.GRADES[spareGrade - 1].name)}${spareGrade > 1 ? ' and below' : ''}</button>
      </div>
      <div class="small mute" style="margin-bottom:4px">Auto-scrap new drops up to and including:</div>
      ${autoSeg}
      ${uiTipHtml('Hardware & Overhaul guide', 'Won raids drop hardware (grade sets power & bonus lines; Mk matches the base). <b>Overhaul</b> adds +12% per level for Salvage; <b>Scrap</b> refunds spares. Relay Exchange expands racks and Scanner grade.')}
      </div>
      </div>`;
}

// Expeditions: Subroutine crews out on the old relay roads
function sExped(c) {
  const E = SNS.ensureExped(S), owned = Object.keys(S.subs.owned);
  expCrew = expCrew.filter(id => S.subs.owned[id] && !SNS.onExpedition(S, id)).slice(0, SNS.crewSize(S));
  if (!SNS.EXPEDITIONS[expZone]) expZone = 'cinder';
  const Zs = SNS.EXPEDITIONS[expZone];
  const runs = E.runs.map((r, i) => {
    const Z = SNS.EXPEDITIONS[r.zone];
    // a Long Expedition run (Standing Order): stretched to r.total (8 h) from when it set out; the bar reads against that
    const lh = Math.round(r.total / 3600), lng = r.long ? `<span class="chip am" title="Sent under the Long Expedition order: ${/^(8|11|18)$/.test(String(lh)) ? 'an' : 'a'} ${lh} h run that pays what every short run that fits would (about ${Math.round(r.total / Z.dur)}), +25%, with hardware a Mk deeper">Long run · ${lh} h</span>` : '';
    return `<div class="xrun"><span class="xr-art">${RoomArt.biome(r.zone)}<i></i></span><div class="g-main"><div class="b-top"><b>${esc(Z.name)}</b>${lng}<span class="b-lv">${Math.round(SNS.expedChance(S, r.zone, r.crew) * 100)}% odds</span></div>
      <div class="small mute">${r.crew.map(id => esc(SNS.SUBS[id] ? SNS.SUBS[id].name : id)).join(', ')}</div>
      ${meter('cyan', 1 - r.left / r.total, dur(r.left) + ' left', 'xr_' + i, true)}</div>
      <button class="btn sm" data-act="exp_recall" data-i="${i}" title="Bring them home now. Nothing is recovered.">${confirm === 'exp_recall' + i ? 'Tap again' : 'Recall'}</button></div>`;
  }).join('');
  const zones = SNS.EXPEDITION_ORDER.map(z => {
    const Z = SNS.EXPEDITIONS[z], ch = expCrew.length ? SNS.expedChance(S, z, expCrew) : 0;
    // Z.residue is wreckage units now: each is RESIDUE_XP fill for the focused Calibration Chamber
    const loot = [rc('credits', Z.credits), Z.residue ? `<span class="chip" title="Wreckage for the focused Calibration Chamber">${ico('chamber')}+${fmt(Z.residue * (SNS.RESIDUE_XP || 15))} fill</span>` : '', Z.biomass ? rc('biomass', Z.biomass) : '', `<span class="chip">${Math.round(Z.gear * 100)}% Mk.${Z.mk}+ hardware</span>`, Z.intercept ? '<span class="chip pu">Intercepts</span>' : '', Z.keys ? rc('keys', Z.keys) : '', Z.sub ? '<span class="chip pu">lost Subroutines</span>' : ''].filter(Boolean).join(' ');
    const col = ch >= 0.8 ? 'var(--good)' : ch >= 0.4 ? 'var(--keys)' : 'var(--threat)';
    return `<button class="xzone${expZone === z ? ' on' : ''}" data-act="exp_zone" data-id="${z}">
      <span class="xz-art">${RoomArt.biome(z)}</span>
      <span class="row sp"><b>${esc(Z.name)}</b><span class="chip">needs crew Lv ${Z.power} · ${dur(Z.dur)}</span></span>
      <span class="small mute">${esc(Z.desc)}</span>
      <span class="xz-loot">${loot}</span>
      ${expCrew.length ? `<span class="odds" style="--o:${col}"><span><i style="width:${Math.round(ch * 100)}%"></i></span><em>${Math.round(ch * 100)}% success with this crew</em></span>` : ''}
    </button>`;
  }).join('');
  const crewBtns = owned.map(id => {
    const sub = S.subs.owned[id], X = SNS.SUBS[id], out = SNS.onExpedition(S, id), on = expCrew.includes(id);
    return `<button class="xcrew${on ? ' on' : ''}" data-act="exp_crew" data-id="${id}" ${out ? 'disabled title="Already out"' : ''}>${ico(SLOT_KIND[X.native] || 'sub')}<b>${esc(X.name)}</b><span>Lv.${sub.lvl}${out ? ' · away' : ''}</span></button>`;
  }).join('');
  const pw = SNS.crewPower(S, expCrew), ch = expCrew.length ? SNS.expedChance(S, expZone, expCrew) : 0;
  const free = E.runs.length < SNS.expedSlots(S);
  return `${researchTabs('exped')}
  <div class="scr-body">
    <div class="scr-main">
      ${owned.length ? '' : '<div class="card s-threat small"><b>No crew yet.</b> Recover a Subroutine first: they turn up when you overwrite STATIC bases and on long recon flights.</div>'}
      <div class="sec-h">Out now <span class="mute">${E.runs.length}/${SNS.expedSlots(S)} berths</span></div>
      <div class="bench">${runs || '<div class="small mute">Nobody is out. Pick a zone and a crew below.</div>'}</div>
      <div class="sec-h" style="margin-top:14px">Zones</div>
      <div class="xzones">${zones}</div>
    </div>
    <div class="scr-side">
      ${head('route', 'Crew for ' + esc(Zs.name), `${expCrew.length}/${SNS.crewSize(S)}`)}
      <div class="xcrews">${crewBtns || '<div class="small mute">No Subroutines recovered.</div>'}</div>
      <div class="kv small" style="margin-top:6px"><span>Crew Lv</span><span><b>${pw.toFixed(1)}</b> / needs ${Zs.power}</span></div>
      ${meter(ch >= 0.8 ? 'salvage' : ch >= 0.4 ? 'keys' : 'kinetic', ch, `${Math.round(ch * 100)}% success`, null, true)}
      <button class="btn ${expCrew.length && free ? 'buy' : ''}" style="width:100%;margin-top:6px" data-act="exp_launch" ${expCrew.length && free ? '' : 'disabled'}>${free ? `Send them (${dur(Zs.dur)})` : 'Every berth is in use'}</button>
      <p class="small mute">A crew leaves its system slots while it is away, so the bonus from those slots stops until it returns. Crew Lv is the crew's levels added up, +15% for each different home system in it. Below what the zone needs, the odds fall; a failed run still brings back 30% of the credits, XP and finds. Everyone earns Subroutine XP.</p>
      ${upLink('exchange')}
      <p class="small mute">Expeditions, credits and the Exchange are kept through Rollback.</p>
    </div>
  </div>`;
}

// The Reclamation Dome: Kerros flora under glass
// Ruling 307: each bed is a lit planter with its strain growing through four stages as the harvest fills
const domeLamp = D => Math.min(1, 0.38 + 0.05 * ((D.up && D.up.lamps) || 0)).toFixed(2);
const STAGE_NAME = ['', 'Sprout', 'Young', 'Budding', 'Bloom'];
function growBed(strain, frac, i, lamp) {
  const n = DomeArt.stageOf(frac);
  return `<div class="gb" data-gb="${i}" data-stage="${n}" style="--strain:${DomeArt.color(strain)};--lamp:${lamp}"><div class="gb-cone"></div><div class="gb-lamp"></div><div class="gb-soil"></div>${DomeArt.plant(strain)}<span class="gb-stage">${STAGE_NAME[n]}</span></div>`;
}
const darkBed = () => '<div class="gb off"><div class="gb-lamp"></div><div class="gb-soil"></div></div>';
// in place, so a hovered bed keeps its nodes
function tickGrowBed(i, frac) {
  const el = document.querySelector(`[data-gb="${i}"]`); if (!el) return;
  const n = DomeArt.stageOf(frac), was = +el.dataset.stage;
  if (n === was) return;
  el.dataset.stage = n; el.querySelector('.gb-stage').textContent = STAGE_NAME[n];
  if (was === 4) { el.classList.remove('harvested'); void el.offsetWidth; el.classList.add('harvested'); }
}
function domeAlert() {
  if (!SNS.domeOpen(S)) return false;
  const D = SNS.ensureDome(S);
  return D.biomass >= SNS.bedCost(S) || D.biomass >= SNS.domeUpCost(S, 'lamps') || SNS.compostGain(S) > 0 && SNS.totalRanks(S) >= 30;   // r4: Seedbank buys light Upgrades
}
function sDome(c) {
  const D = SNS.ensureDome(S), open = SNS.domeOpen(S), g = SNS.domeGrowth(S), y = SNS.domeYield(S);
  const lamp = domeLamp(D);
  const beds = D.beds.map((b, i) => {
    const St = SNS.STRAINS[b.strain];
    const pick = SNS.STRAIN_ORDER.filter(k => SNS.strainOpen(S, k)).map(k => `<button class="${b.strain === k ? 'on' : ''}" data-act="dome_plant" data-i="${i}" data-id="${k}" title="${esc(SNS.STRAINS[k].name)}: ${esc(SNS.STRAINS[k].text)}">${esc(SNS.STRAINS[k].name.split(' ')[0])}</button>`).join('');
    const frac = b.t / St.time;
    return `<div class="bed">
      ${growBed(b.strain, frac, i, lamp)}
      <div class="row sp"><b>Bed ${i + 1} · ${esc(St.name)}</b><span class="small mute">${(St.time / g).toFixed(0)}s · +${fmt(St.yield * y)} ${ico('biomass')}</span></div>
      ${meter('salvage', b.t / St.time, `${Math.floor(b.t / St.time * 100)}%`, 'bed_' + i, true)}
      <div class="seg bed-seg">${pick}</div>
    </div>`;
  }).join('');
  const bc = SNS.bedCost(S);
  const strains = SNS.STRAIN_ORDER.map(k => {
    const St = SNS.STRAINS[k], R = D.ranks[k], need = SNS.rankNeed(R.rank), unl = SNS.strainOpen(S, k);
    return `<div class="brow wrap${unl ? '' : ' maxed'}"><span class="sbadge" style="--strain:${DomeArt.color(k)}">${DomeArt.badge(k)}</span>
      <div class="b-main"><div class="b-top"><b>${esc(St.name)}</b><span class="b-lv">Lv.${R.rank}</span></div>
      <div class="b-eff">${unl ? `<b>+${fmtPct(SNS.strainBonus(S, k))}</b> ${esc(St.text)} <span class="mute">· +${fmtPct(St.per)} per Lv</span>` : `<span class="mute">Needs ${St.beds} beds</span>`}</div>
      ${unl ? `<div class="b-tier"><div class="b-tbar"><i style="width:${(Math.min(1, R.xp / need) * 100).toFixed(1)}%"></i></div><span>${(+R.xp.toFixed(2))}/${need} harvests to Lv.${R.rank + 1}</span></div>` : ''}</div>
    </div>`;
  }).join('');
  // 7 Dec 2026 (owner): the Dome upgrades take the shared ×1…×100/MAX buy bar, like the Command panel and Workshop
  const domePlan = (u, l) => {
    const room = isFinite(u.max) ? u.max - l : Infinity, want = wsMode === 'max' ? Infinity : (+wsMode || 1);
    let n = 0, cost = 0;
    while (n < Math.min(room, want, 1000)) {
      const c = Math.ceil(u.cost(l + n));
      if (wsMode === 'max' && n > 0 && cost + c > D.biomass) break;
      cost += c; n++;
      if (wsMode === 'max' && cost > D.biomass) break;
    }
    return { n: Math.max(1, n), cost };
  };
  const ups = SNS.DOME_UP.map(u => {
    const l = D.up[u.id] || 0, max = l >= u.max, plan = max ? { n: 0, cost: 0 } : domePlan(u, l), cost = plan.cost, ok = !max && D.biomass >= cost;
    return `<div class="brow wrap${ok ? ' afford' : ''}${max ? ' maxed' : ''}">${tok(u.id === 'lamps' ? 'time' : 'leaf', 'sm')}
      <div class="b-main"><div class="b-top"><b>${esc(u.name)}</b><span class="b-lv">Lv ${l}${isFinite(u.max) ? '/' + u.max : ''}</span></div><div class="b-eff mute">${esc(u.desc)}</div></div>
      ${max ? '<span class="chip gd">✓</span>' : `<button class="btn ${ok ? 'buy-salvage' : ''} b-buy" data-act="dome_up" data-id="${u.id}" data-n="${plan.n}" ${ok ? '' : 'disabled'}>+${plan.n} <span class="cost">${rc('biomass', fmt(cost))}</span></button>`}
    </div>`;
  }).join('');
  const gain = SNS.compostGain(S), tr = SNS.totalRanks(S);
  return `<div class="scr-bar">
    <h2>${tok('leaf')} Reclamation Dome</h2>
  </div>
  <div class="scr-body dome-scr">
    <div class="scr-main">
      ${open ? '' : `<div class="card s-threat small"><b>Sealed.</b> ${esc(gateText('dome', 'The Dome opens'))}.</div>`}
      <div class="sec-h">Beds <span class="mute">growth ×${g.toFixed(2)} · Biomass ×${y.toFixed(2)}</span></div>
      <div class="beds">${beds}
        ${isFinite(bc) ? `<button class="bed add" data-act="dome_bed" ${D.biomass >= bc ? '' : 'disabled'}>${darkBed()}<b>${ico('leaf')} Build bed ${D.beds.length + 1}</b>${rc('biomass', fmt(bc))}<span class="small mute">opens ${esc((SNS.STRAIN_ORDER.map(k => SNS.STRAINS[k]).find(s2 => s2.beds === D.beds.length + 1) || {}).name || 'another bed')}</span></button>` : ''}
        ${Array.from({ length: Math.max(0, 6 - D.beds.length - (isFinite(bc) ? 1 : 0)) }, (_, k) => { const n = D.beds.length + (isFinite(bc) ? 2 : 1) + k; return `<div class="bed locked">${darkBed()}<b>Bed ${n}</b><span class="small mute">Build bed ${n - 1} first</span></div>`; }).join('')}
      </div>
      <div class="sec-h" style="margin-top:14px">Strains <span class="mute">every harvest levels up its strain · ${tr} levels total</span></div>
      <div class="bench">${strains}</div>
    </div>
    <div class="scr-side">
      ${head('leaf', 'Dome upgrades', rc('biomass', fmt(D.biomass)))}
      ${buyMulBar()}
      <div class="bench">${ups}</div>
      ${head('genome', 'Compost', `${D.composts} so far`)}
      <p class="small">Compost the Dome to bank its strains as <b>Genome</b>: strain levels, Biomass and Dome upgrades reset, beds stay. You need ${SNS.COMPOST_MIN_RANKS || 30} strain levels to start; more levels pay more.</p>
      <button class="btn ${gain > 0 ? 'buy-data' : ''}" style="width:100%" data-act="dome_compost" ${gain > 0 ? '' : 'disabled'}>${confirm === 'dome_compost' ? `Tap again: compost for ${gain} Genome` : gain > 0 ? `Compost now: +${gain} ${ico('genome')} Genome` : `Need ${Math.max(1, (SNS.COMPOST_MIN_RANKS || 30) - tr + 2 * SNS.STRAIN_ORDER.length * (D.seed.memory || 0))} more strain levels`}</button>
      <div class="kv small" style="margin-top:6px"><span>Genetic Archive (every Genome ever earned)</span><span style="color:var(--good)">+${fmtPct(SNS.GENOME_PER * D.genomeTotal)} Alloy, Power, Data</span></div>
      ${upLink('seed')}
      <p class="small mute">The Dome grows offline and is kept through Rollback. Glass Orchard expeditions bring back Biomass.</p>
    </div>
  </div>`;
}

// The Pipeline has no bar of its own any more (beta.20): the Grow tab row names it; Calibration is a section under the lanes
function pipeBar() { return ''; }

// Calibration Chambers: four paired-stat chambers, a focus, wreckage from raids, and the Calibration Still to pour Salvage in
function calibSection(c) {
  const open = SNS.chambersOpen(S);
  // the Still sells RESIDUE_XP fill a unit for Salvage (6 Dec 2026: Static Residue merged into Salvage); gate on what it sells
  const stillMax = SNS.convertMax(S, 'residue'), per = SNS.RESIDUE_XP || 15, q10 = SNS.convertQuote(S, 'residue', 10), qMax = SNS.convertQuote(S, 'residue', stillMax);
  const cards = SNS.CHAMBER_ORDER.map(id => {
    const C = SNS.CHAMBERS[id], ch = S.chambers[id] || { lvl: 0, xp: 0 }, need = SNS.chamberNeed(ch.lvl), rate = SNS.chamberRate(S, id, c);
    const foc = S.chamberFocus === id;
    const now = C.stats.map(([k, per]) => `+${fmtPct(per * ch.lvl)} ${statName(k)}`).join(' · ');
    return `<div class="card s-${C.kind} chamber${foc ? ' focus' : ''}">
      ${head(C.kind, esc(C.name), `Lv.${ch.lvl}`)}
      <div class="small mute">Per level: ${esc(C.text)}</div>
      <div class="kv small"><span>Now</span><span style="color:var(--good)">${now}</span></div>
      ${meter({ strike: 'kinetic', alloy: 'keys', data: 'data', mast: 'cyan' }[C.kind] || 'cyan', ch.xp / need, `${fmt(ch.xp)} / ${fmt(need)} (+${rate.toFixed(1)}/s)`, 'ch_' + id, true)}
      <div class="row" style="gap:6px;margin-top:7px;flex-wrap:wrap">
        <button class="btn sm ${foc ? 'buy' : ''}" data-act="ch_focus" data-id="${id}" ${open ? '' : 'disabled'}>${foc ? '★ Focused (×2)' : 'Focus here'}</button>
        <button class="btn sm" data-act="ch_pour" data-id="${id}" data-n="10" ${open && stillMax >= 10 ? '' : 'disabled'} title="${10 * per} fill through the Calibration Still for ${fmt(q10.cost)} Salvage">+${10 * per} fill <span class="cost">${costStr({ salvage: q10.cost })}</span></button>
        <button class="btn sm" data-act="ch_pour" data-id="${id}" data-n="all" ${open && stillMax >= 1 ? '' : 'disabled'} title="${stillMax >= 1 ? `All the Still can sell now: ${fmt(stillMax * per)} fill for ${fmt(qMax.cost)} Salvage` : 'Not enough Salvage for the Calibration Still'}">Pour max</button>
      </div>
    </div>`;
  }).join('');
  return `<div class="sec-h pipe-sec" id="calib-sec">${tok('chamber', 'sm')} Calibration Chambers <span class="mute">paired bonuses that fill on their own</span></div>
      ${open ? '' : `<div class="card s-threat small"><b>Sealed.</b> ${esc(gateText('chambers', 'The chambers open'))}.</div>`}
      <div class="grid2">${cards}</div>
      <details class="small calib-how"><summary>How the chambers and the Still work</summary>
      ${head('chamber', 'Calibration Still', rc('salvage', fmt(S.res.salvage || 0)))}
      <p class="small">Each chamber tunes a <b>pair</b> of bonuses and fills on its own, all the time, offline too. The <b>focused</b> chamber fills twice as fast. Every level needs 16% more than the last, so they climb fast at first and settle into a long, steady grind.</p>
      <p class="small"><b>Wreckage</b> fills the focused chamber by itself: every incursion leaves ${2 * per} fill for each structure razed and ${per} for each one converted, times the base's Mk, and expeditions bring some home.</p>
      <p class="small">To fill one right now, pour <b>Salvage</b> through the <b>Calibration Still</b>: ${per} fill costs ${rc('salvage', fmt(SNS.convertQuote(S, 'residue', 1).cost))} now. The price climbs 1% a unit and eases back over 10 minutes.</p>
      <p class="small mute">Chambers are <b>kept through Rollback</b>. Commendation "Chamber Seals" makes them fill faster.</p>
      </details>`;
}
const STAT_NAME = { dmg: 'damage', hp: 'HP', alloy: 'Alloy', power: 'Power', data: 'Data', salvage: 'Salvage', signal: 'Signal regen', build: 'training', loot: 'raid loot', residue: 'Wreckage Recovered' };
function statName(k) { return STAT_NAME[k] || k; }

// Service Record + Silent Archive Codex + Opt-In Side Leads (Ruling 252 & 252-A)
let recordTab = 'milestones';
const ARCHIVE_GROUPS = [
  { id: 'meridian', label: 'Meridian',      era: 'Act I · Collapse Era',  color: '#f87171' },
  { id: 'signal',   label: 'SIGNAL Crew',   era: 'Act I · Reboot Era',    color: '#38bdf8' },
  { id: 'mycelia',  label: 'Mycelia',       era: 'Act II · Cluster Era',  color: '#4ade80' },
  { id: 'archon',   label: 'Solari Synod',  era: 'Act II · Cluster Era',  color: '#fbbf24' },
  { id: 'null',     label: 'The Null',      era: 'Act II · Cluster Era',  color: '#c084fc' },
  { id: 'vex',      label: 'Vex Swarm',     era: 'Act II · Rift Era',     color: '#fb923c' },
  { id: 'abyssal',  label: 'Abyssal Choir', era: 'Act II · Deep Era',     color: '#22d3ee' },
];
function archiveGroupId(l) {
  if (!l) return 'meridian';
  const g = String(l.group || l.eraGroup || '').toLowerCase();
  if (g && ARCHIVE_GROUPS.some(x => x.id === g)) return g;
  const f = String(l.faction || '').toLowerCase();
  const code = String(l.code || '').toUpperCase();
  if (f === 'signal' || f === 'crew' || code.startsWith('SIG-') || /\b(wren|signal|caret)\b/i.test(l.source || '')) return 'signal';
  if (f === 'mycelia' || f === 'brood') return 'mycelia';
  if (f === 'archon' || f === 'synod' || f === 'solari') return 'archon';
  if (f === 'null') return 'null';
  if (f === 'vex') return 'vex';
  if (f === 'abyssal' || f === 'choir') return 'abyssal';
  return 'meridian';
}
function archiveUnlockedSet() {
  return new Set([
    ...(Array.isArray(S && S.archive) ? S.archive : (S && S.archive && typeof S.archive === 'object' ? Object.keys(S.archive).filter(k => S.archive[k]) : [])),
    ...(Array.isArray(S && S.lore) ? S.lore : []),
  ]);
}
function archiveReadMap() {
  if (!S) return {};
  if (Array.isArray(S.archiveRead)) return Object.fromEntries(S.archiveRead.map(id => [id, true]));
  if (S.archiveRead && typeof S.archiveRead === 'object') return S.archiveRead;
  return {};
}
function archiveUnreadCount() {
  if (!S) return 0;
  if (typeof SNS.unreadArchiveCount === 'function') return Math.max(0, Number(SNS.unreadArchiveCount(S)) || 0);
  const logs = Array.isArray(SNS.ARCHIVE_LOGS) && SNS.ARCHIVE_LOGS.length ? SNS.ARCHIVE_LOGS : (SNS.LORE || []);
  const unlocked = archiveUnlockedSet();
  const read = archiveReadMap();
  return logs.filter(l => unlocked.has(l.id) && !read[l.id]).length;
}
function markArchiveIdsRead(ids) {
  if (!S || !ids || !ids.length) return;
  if (Array.isArray(S.archiveRead)) {
    const set = new Set(S.archiveRead);
    for (const id of ids) set.add(id);
    S.archiveRead = Array.from(set);
  } else {
    S.archiveRead = (S.archiveRead && typeof S.archiveRead === 'object') ? S.archiveRead : {};
    for (const id of ids) S.archiveRead[id] = true;
  }
}
function sArchiveHtml() {
  const logs = Array.isArray(SNS.ARCHIVE_LOGS) && SNS.ARCHIVE_LOGS.length ? SNS.ARCHIVE_LOGS : (SNS.LORE || []);
  const unlockedSet = archiveUnlockedSet();
  const readMap = archiveReadMap();
  const openCount = logs.filter(l => unlockedSet.has(l.id)).length;
  const unreadCount = archiveUnreadCount();
  const groupsHtml = ARCHIVE_GROUPS.map(g => {
    const items = logs.filter(l => archiveGroupId(l) === g.id);
    if (!items.length) return '';
    const openItems = items.filter(l => unlockedSet.has(l.id));
    const groupUnread = openItems.filter(l => !readMap[l.id]).length;
    const lockedCount = items.length - openItems.length;
    const entriesHtml = openItems.map(l => {
      const isUnread = !readMap[l.id];
      const meta = [l.code, l.source, l.date].filter(Boolean).join(' · ');
      return `<div class="arch-entry${isUnread ? ' unread' : ''}"${isUnread ? ` data-act="archive_read" data-id="${esc(l.id)}" role="button" tabindex="0"` : ''}>
        <div class="row sp">
          <span class="arch-ttl">${isUnread ? '<i class="arch-dot" aria-hidden="true"></i>' : ''}<b>${esc(l.title || l.id)}</b></span>
          <span class="chip cy">${esc(l.code || l.tag || l.sector || 'Logged')}</span>
        </div>
        ${meta ? `<div class="small mute" style="margin-top:2px">${esc(meta)}</div>` : ''}
        <p>${esc(l.text || l.body || '')}</p>
      </div>`;
    }).join('');
    const emptyNote = openItems.length
      ? (lockedCount ? `<div class="small mute" style="padding:2px 2px 0">${lockedCount} encrypted ${lockedCount === 1 ? 'entry' : 'entries'} remaining in this dossier.</div>` : '')
      : `<div class="small mute">No ${esc(g.label)} records recovered yet.</div>`;
    return `<details class="arch-group${openItems.length ? '' : ' empty'}"${openItems.length ? ' open' : ''} style="--ag:${g.color}">
      <summary>
        <span class="arch-g-left">${groupUnread ? '<i class="arch-dot" aria-hidden="true"></i>' : ''}<b>${esc(g.label)}</b><span class="small mute">${esc(g.era)}</span></span>
        <span class="chip ${openItems.length ? 'cy' : ''}">${openItems.length}/${items.length}</span>
      </summary>
      <div class="arch-group-body">${entriesHtml}${emptyNote}</div>
    </details>`;
  }).filter(Boolean).join('');
  return `<div class="arch-bar">
      <div class="small mute">Archive Codex · ${openCount}/${logs.length} recovered silently during play${unreadCount ? ` · ${unreadCount} unread` : ''}.</div>
      <button class="btn sm" data-act="archive_mark_read" ${unreadCount ? '' : 'disabled'} style="min-height:36px">Mark all read</button>
    </div>
    <div class="arch-list">${groupsHtml || '<div class="small mute">No archive logs recorded yet.</div>'}</div>`;
}
function formatLeadReward(ld) {
  if (ld.rewardText) return ld.rewardText;
  const r = ld.reward;
  if (!r || typeof r !== 'object') return '';
  const parts = [];
  if (r.beryl) parts.push(`+${fmt(r.beryl)} Beryl`);
  if (r.salvage) parts.push(`+${fmt(r.salvage)} Salvage`);
  if (r.archive) parts.push('Archive log');
  return parts.join(' · ');
}
function visibleLeadsList() {
  const state = (S && S.sideLeads) || {};
  const catalog = Array.isArray(SNS.SIDE_LEADS) ? SNS.SIDE_LEADS : (SNS.SIDE_LEADS && typeof SNS.SIDE_LEADS === 'object' ? Object.values(SNS.SIDE_LEADS) : []);
  // Codex R4: the queued count is taken from every eligible lead BEFORE the 3-card display cap, and the completed list
  // comes from the full catalog and the stored claim flags (the sim's selector drops claimed leads and stops at three)
  const raw = typeof SNS.visibleSideLeads === 'function' ? (SNS.visibleSideLeads(S, { all: true }) || []) : catalog.filter(ld => !(state[ld.id || ld.key] || {}).claimed);
  const galaxyOn = typeof SNS.galaxyOpen === 'function' ? !!SNS.galaxyOpen(S) : false;
  const eligible = raw.filter(ld => {
    const id = ld.id || ld.key;
    const st = state[id] || {};
    if (st.claimed || st.done || st.active || (st.stage || 0) > 0 || (st.progress || 0) > 0) return true;
    return !ld.act || ld.act <= 1 || galaxyOn;
  });
  const claimed = catalog.filter(ld => (state[ld.id || ld.key] || {}).claimed);
  const active = eligible.filter(ld => !(state[ld.id || ld.key] || {}).claimed);   // the sim's order: ready, then started, then by act
  return { shown: active.slice(0, 3), queued: Math.max(0, active.length - 3), claimed };
}
function sSideLeadsHtml() {
  const state = (S && S.sideLeads) || {};
  const { shown, queued, claimed } = visibleLeadsList();
  if (!shown.length && !claimed.length) {
    return `<div class="small mute">No opt-in field leads posted yet. Leads appear here silently as you expand across Kerros and the Cluster.</div>`;
  }
  const renderCard = (ld, isClaimed) => {
    const id = ld.id || ld.key;
    const st = state[id] || {};
    const done = !!(st.done || st.ready || (typeof SNS.sideLeadReady === 'function' && SNS.sideLeadReady(S, id)));
    const stages = Array.isArray(ld.stages) ? ld.stages : [];
    const stIdx = Math.min(st.stage || 0, Math.max(0, stages.length - 1));
    const curStage = stages[stIdx] || null;
    const goal = curStage ? curStage.goal : (ld.need || 0);
    const prog = isClaimed ? 'Claimed'
      : done ? 'Ready'
      : curStage ? `Step ${stIdx + 1}/${stages.length} · ${fmt(st.progress || 0)}/${fmt(goal)}`
      : (st.progress != null && goal ? `${fmt(st.progress)}/${fmt(goal)}` : 'Optional');
    const lt = window.SNS_WAVE5_BRIDGE ? window.SNS_WAVE5_BRIDGE.leadText(id) : null;   // Ruling 252/265: the authored brief and closing line
    const summary = (lt && (isClaimed && lt.done ? lt.done : lt.brief)) || ld.summary || ld.desc || ld.text || '';
    const rewardLine = formatLeadReward(ld);
    return `<div class="lead-card${done || isClaimed ? ' done' : ''}">
      <div class="row sp"><b>${esc(ld.title || ld.name || id)}</b><span class="chip ${isClaimed ? 'gd' : done ? 'or' : ''}">${esc(prog)}</span></div>
      ${summary ? `<div class="small mute">${esc(summary)}</div>` : ''}
      ${!done && !isClaimed && curStage && curStage.desc ? `<div class="lead-obj">${esc(curStage.desc)}</div>` : ''}
      ${rewardLine ? `<div class="small" style="color:var(--good)">Reward: ${esc(rewardLine)}</div>` : ''}
      ${!isClaimed ? `<button class="btn sm ${done ? 'buy' : ''}" data-act="claim_side_lead" data-id="${esc(id)}" ${done ? '' : 'disabled'} style="align-self:flex-start;min-height:36px">${done ? 'Claim Lead' : 'In progress'}</button>` : ''}
    </div>`;
  };
  const cards = shown.map(ld => renderCard(ld, false)).join('');
  const queueNote = queued ? `<div class="small mute" style="margin-top:6px">${queued} additional field ${queued === 1 ? 'lead' : 'leads'} queued — finish one to rotate in the next.</div>` : '';
  const doneHtml = claimed.length
    ? `<details class="lead-completed"><summary class="small mute" style="cursor:pointer;padding:4px 0">Completed leads (${claimed.length})</summary><div class="arch-list" style="margin-top:6px">${claimed.map(ld => renderCard(ld, true)).join('')}</div></details>`
    : '';
  return `<div class="small mute" style="margin-bottom:8px">100% opt-in field leads · up to 3 active at a time, zero timers.</div>
    <div class="arch-list">${cards || '<div class="small mute">All current field leads completed.</div>'}</div>${queueNote}${doneHtml}`;
}
function sRecord(c) {
  const medals = ['bronze', 'silver', 'gold'];
  const recs = SNS.RECORDS.map(r => {
    const v = SNS.recordValue(S, r.id), t = SNS.recordTier(S, r.id);
    const next = t < 3 ? r.tiers[t] : r.tiers[2], prev = t > 0 ? r.tiers[t - 1] : 0;
    const frac = t >= 3 ? 1 : Math.max(0, Math.min(1, (v - prev) / (next - prev)));
    return `<div class="rec${t >= 3 ? ' gold' : ''}">
      ${tok(r.icon, 'sm')}
      <div class="rec-main"><div class="row sp"><b class="small">${esc(r.name)}</b><span class="rec-m">${medals.map((m, i) => `<i class="md ${m}${t > i ? ' on' : ''}" title="${m}: ${fmt(r.tiers[i])}"></i>`).join('')}</span></div>
        <div class="rh-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i></div>
        <div class="row sp small mute"><span>${fmt(v)}</span><span>${t >= 3 ? 'Gold' : `next ${fmt(next)} · +${SNS.RECORD_PAY[t]}`}</span></div>
      </div>
    </div>`;
  }).join('');
  const earned = SNS.RECORDS.reduce((a, r) => a + SNS.RECORD_PAY.slice(0, SNS.recordTier(S, r.id)).reduce((x, y) => x + y, 0), 0);
  const archUnread = archiveUnreadCount();
  const leadState = (S && S.sideLeads) || {};
  const leadReady = visibleLeadsList().shown.some(ld => {
    const id = ld.id || ld.key, st = leadState[id] || {};
    return !st.claimed && !!(st.done || st.ready || (typeof SNS.sideLeadReady === 'function' && SNS.sideLeadReady(S, id)));
  });
  const tabs = `<div class="rec-tabs" role="tablist">
    <button class="${recordTab === 'milestones' ? 'on' : ''}" data-act="rec_tab" data-v="milestones" role="tab" aria-selected="${recordTab === 'milestones'}">Milestones</button>
    <button class="${recordTab === 'archive' ? 'on' : ''}" data-act="rec_tab" data-v="archive" role="tab" aria-selected="${recordTab === 'archive'}">Archive Codex${archUnread ? '<i class="arch-dot" aria-label="Unread entries"></i>' : ''}</button>
    <button class="${recordTab === 'leads' ? 'on' : ''}" data-act="rec_tab" data-v="leads" role="tab" aria-selected="${recordTab === 'leads'}">Side Leads${leadReady ? '<i class="arch-dot" aria-label="Lead ready to claim"></i>' : ''}</button>
  </div>`;
  const mainBody = recordTab === 'archive' ? sArchiveHtml()
    : recordTab === 'leads' ? sSideLeadsHtml()
    : `<div class="small mute" style="margin-bottom:8px">Lifetime milestones · Bronze / Silver / Gold pay 1 / 2 / 4 Commendations · ${earned} earned.</div><div class="recgrid">${recs}</div>`;
  return `<div class="scr-bar"><h2>${tok('medal')} Service Record</h2></div>
  <div class="scr-body wide">
    <div class="scr-main">
      ${tabs}
      ${mainBody}
    </div>
    <div class="scr-side">
      ${head('medal', 'Commendations', rc('medal', S.comm || 0))}
      <div class="small mute" style="margin-bottom:8px">Spend Commendations on permanent upgrades in Legacy › Locker.</div>
      ${upLink('locker')}
      ${window.SNS_FLEXCARD ? `<div class="small mute" style="margin:12px 0 6px">Save a 1200×630 card of your run to share.</div><button class="btn" data-act="flex_card" style="min-height:36px">Commander Dispatch card</button>` : ''}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- UPGRADES: the four shops whose buys are kept forever
// r4 (7 Dec 2026, presentation only): Doctrine (DP), the Commendation Locker, the Dome's Seedbank (Genome) and the Relay
// Exchange (Relay Credits) were four sections on four screens, each spending its own rare currency. They share one
// screen with a tab each; Command, Record, the Dome and Expeditions keep a one-line link to their tab. Rules unchanged.
let upTab = null;
const UP_TABS = [
  { id: 'doctrine', label: 'Doctrine', name: 'Doctrine', kind: 'dp', from: 'Doctrine Points come from Firmware Rollback.', src: ['command', 'Rollback'] },
  { id: 'locker', label: 'Locker', name: 'Commendation Locker', kind: 'medal', from: 'Commendations come from Service Record marks and cleared Trials (+3 each).', src: ['record', 'Record'] },
  { id: 'seed', label: 'Seedbank', name: 'Seedbank', kind: 'genome', from: 'Genome comes from composting the Dome.', src: ['dome', 'Dome'] },
  { id: 'exchange', label: 'Exchange', name: 'Relay Exchange', kind: 'credits', from: 'Relay Credits come home with expeditions.', src: ['exped', 'Expeditions'] },
];
function upOpen(id) {
  if (!S) return false;
  if (id === 'doctrine') return (S.rollbacks || 0) > 0 || (S.dp || 0) > 0 || SNS.dpGain(S) > 0;
  if (id === 'locker') return typeof SNS.systemOpen === 'function' ? !!SNS.systemOpen(S, 'record') : (S.stats.raidsWon >= 1 || S.rollbacks > 0 || (S.comm || 0) > 0);
  if (id === 'seed') return SNS.domeOpen(S);
  if (id === 'exchange') return SNS.expedOpen(S);
  return false;
}
function upTabNow() { const open = UP_TABS.filter(t => upOpen(t.id)); return (open.find(t => t.id === upTab) || open[0] || UP_TABS[0]).id; }
function upHeld(id) { return id === 'doctrine' ? S.dp || 0 : id === 'locker' ? S.comm || 0 : id === 'seed' ? S.dome?.genome || 0 : S.exped?.credits || 0; }
// a shop's rows, read straight from the rules' tables and prices
function upItems(id) {
  if (id === 'doctrine') return SNS.DOCTRINE.map(d => { const l = S.doctrine[d.id] || 0, max = l >= d.max, cost = max ? 0 : d.cost(l);
    return { icon: DOCTRINE_KIND[d.id] || 'dp', name: d.name, lv: `Lv.${l}/${d.max}`, desc: d.desc, max, ok: !max && S.dp >= cost, act: `data-act="doctrine" data-id="${d.id}"`, cost: rc('dp', cost + ' DP'), cls: 'buy-keys' }; });
  if (id === 'locker') return SNS.LOCKER.map(k => { const l = (S.locker || {})[k.id] || 0, max = l >= k.max, cost = max ? 0 : SNS.lockerCost(S, k.id);
    return { icon: k.icon, name: k.name, lv: `${l}/${k.max}`, desc: k.desc, max, ok: !max && (S.comm || 0) >= cost, act: `data-act="locker" data-id="${k.id}"`, cost: rc('medal', cost), cls: 'buy-keys' }; });
  if (id === 'seed') { const D = SNS.ensureDome(S); return SNS.SEEDBANK.map(x => { const l = D.seed[x.id] || 0, max = l >= x.max, cost = max ? 0 : SNS.seedCost(S, x.id);
    return { icon: 'genome', name: x.name, lv: `${l}/${x.max}`, desc: x.desc, max, ok: !max && D.genome >= cost, act: `data-act="dome_seed" data-id="${x.id}"`, cost: rc('genome', cost), cls: 'buy-data' }; }); }
  if (id === 'exchange') { const E = SNS.ensureExped(S); return SNS.EXCHANGE.map(x => { const l = E.shop[x.id] || 0, max = l >= x.max, cost = max ? 0 : SNS.exchangeCost(S, x.id);
    return { icon: x.id === 'racks' || x.id === 'scanner' ? 'gear' : 'route', name: x.name, lv: x.max > 1 ? `${l}/${x.max}` : max ? 'Owned' : '', desc: x.desc, max, ok: !max && E.credits >= cost, act: `data-act="exp_buy" data-id="${x.id}"`, cost: rc('credits', fmt(cost)), cls: 'buy', route: x.id === 'route' }; }); }
  return [];
}
const upAfford = id => upOpen(id) ? upItems(id).filter(x => x.ok).length : 0;
// the one-line link each shop's old home keeps: what you hold, how many buys are ready, one tap to its tab
function upLink(id) {
  const T = UP_TABS.find(t => t.id === id), n = upAfford(id);
  return `<button class="up-link${n ? ' ok' : ''}" data-act="screen" data-s="upgrades" data-tab="${id}" data-keep="1" title="${esc(T.name)} is a tab of Legacy, with the other shops whose buys are kept forever">${tok(T.kind, 'sm')}<span><b>${esc(T.name)}</b><small>${fmt(upHeld(id))} ${esc(RES_NAME[T.kind])} · ${n ? `${n} upgrade${n === 1 ? '' : 's'} you can buy` : 'kept forever'}</small></span><em>Upgrades ›</em></button>`;
}
function sUpgrades() {
  const open = UP_TABS.filter(t => upOpen(t.id)), cur = upTabNow(), T = UP_TABS.find(t => t.id === cur);
  const tabs = open.map(t => { const n = upAfford(t.id); return `<button class="${t.id === cur ? 'on' : ''}" data-act="up_tab" data-v="${t.id}" role="tab" aria-selected="${t.id === cur}">${ico(t.kind)}<span>${esc(t.label)}</span>${n ? `<i class="up-n" title="${n} you can buy">${n}</i>` : ''}</button>`; }).join('');
  const rows = !upOpen(cur) ? `<div class="small mute">Opens with your first Rollback.</div>` : upItems(cur).map(x => `<div class="brow wrap${x.ok ? ' afford' : ''}${x.max ? ' maxed' : ''}">${tok(x.icon, 'sm')}
      <div class="b-main"><div class="b-top"><b>${esc(x.name)}</b><span class="b-lv">${x.lv}</span></div><div class="b-eff mute">${esc(x.desc)}</div></div>
      ${x.max ? (x.route ? `<button class="b-auto${S.exped.repeat ? ' on' : ''}" data-act="exp_repeat">${S.exped.repeat ? 'ON' : 'OFF'}</button>` : '<span class="chip gd">✓</span>') : `<button class="btn ${x.ok ? x.cls : ''} b-buy" ${x.act} ${x.ok ? '' : 'disabled'}>+1 <span class="cost">${x.cost}</span></button>`}
    </div>`).join('');
  return `  <div class="scr-body one up-body">
    <div class="scr-main">
      <div class="up-head">${tok(T.kind)}<div class="uh-txt"><b>${esc(T.name)} <span class="mute">· bought once, kept forever</span> · ${rc(T.kind, fmt(upHeld(cur)) + ' ' + esc(RES_NAME[T.kind]))}</b><small>${esc(T.from)} Everything here survives Rollback.</small></div><button class="btn sm" data-act="screen" data-s="${T.src[0]}" data-keep="1">${esc(T.src[1])}</button></div>
      <div class="bench">${rows}</div>
    </div>
  </div>`;
}


// ---- Wave 5 slice 2b (22 Dec 2026): the Patchbay rack and Deep-Band Sweeps (Legacy group; modules endgame.js through SNS_WAVE5_BRIDGE) ----
// Patchbay: sixteen Transponder Chips sit in sockets on two buses (Economy, Combat); each chip boosts the one after it, splitters copy across.
// Deep-Band Sweeps: three tactical encounters per band, played in the panel; a win pays Harmonic Tuning (permanent squad damage and hull).
const pbSel = { bus: 'econ', slot: 0 };
function pbView() { return SNS.w5call ? SNS.w5call('patchbayView', S) : null; }
function pbSocketHtml(v, bus) {
  const arr = bus === 'econ' ? v.econBus : v.combatBus;
  return arr.map((c, i) => `<div class="pb-sock${pbSel.bus === bus && pbSel.slot === i ? ' on' : ''}${c ? ' full' : ''}"><button class="pb-pick" data-act="pb_sel" data-bus="${bus}" data-slot="${i}" aria-pressed="${pbSel.bus === bus && pbSel.slot === i}" aria-label="${bus === 'econ' ? 'Economy' : 'Combat'} socket ${i + 1}${c ? ': ' + esc(c.name) : ', empty'}"><small>${i + 1}</small><b>${c ? esc(c.name) : 'Empty'}</b></button>${c ? `<button class="pb-x" data-act="pb_clear" data-bus="${bus}" data-slot="${i}" aria-label="Remove ${esc(c.name)}" title="Remove">✕</button>` : ''}</div>${i < arr.length - 1 ? '<span class="pb-arrow" aria-hidden="true">›</span>' : ''}`).join('');
}
function sPatchbay() {
  const v = pbView();
  if (!v) return '<div class="scr-bar"><h2>Patchbay</h2></div><div class="scr-body one"><div class="scr-main"><div class="small mute">The Patchbay is not available.</div></div></div>';
  const chips = v.chips.map(c => {
    const where = c.at ? `${c.at.bus === 'econ' ? 'Economy' : 'Combat'} ${c.at.slot + 1}` : '';
    return `<div class="brow wrap pb-chip${c.at ? ' in' : ''}"><div class="b-main"><div class="b-top"><b>${esc(c.name)}</b><span class="b-lv">Lv.${c.lvl}</span><span class="chip">${esc(c.cat)}</span>${where ? `<span class="chip gd">${esc(where)}</span>` : ''}</div>
      ${c.effect ? `<div class="b-eff" style="color:var(--good)">${esc(c.effect)}</div>` : ''}<div class="b-eff mute">${esc(c.desc)}</div></div>
      <button class="btn sm" data-act="pb_install" data-id="${esc(c.id)}" title="Put it in the highlighted socket">${c.at ? 'Move here' : 'Install'}</button>
      <button class="btn sm ${c.canTune ? 'buy-keys' : ''}" data-act="pb_tune" data-id="${esc(c.id)}" ${c.canTune ? '' : 'disabled'} title="Raise it to Lv.${c.lvl + 1}">Tune ${costNeed(c.tuneCost)}</button></div>`;
  }).join('');
  const mods = v.mods.length ? v.mods.map(m => `<span class="chip gd">${m.pct >= 0 ? '+' : ''}${m.pct}% ${esc(m.label)}</span>`).join(' ') : '<span class="mute small">Nothing installed yet: pick a socket, then a chip.</span>';
  const presets = v.presets.map(p => `<div class="pb-preset${p.active ? ' on' : ''}"><b>${esc(p.name)}</b><button class="btn sm" data-act="pb_preset" data-do="load" data-id="${p.id}">Load</button><button class="btn sm ghost" data-act="pb_preset" data-do="save" data-id="${p.id}" title="Save the rack as it is now">Save</button></div>`).join('');
  return `<div class="scr-bar"><h2>${tok('sub')} Patchbay · Signal routing rack</h2><div class="row"><span class="chip">${v.owned}/${v.total} chips</span><span class="chip">${v.sockets.econ + v.sockets.combat} of ${v.sockets.max} sockets open</span></div></div>
  <div class="scr-body one"><div class="scr-main">
    <div class="card s-data small">Each socket holds one chip. A chip works best on its own bus (off-bus chips run at 65%). An Amplifier boosts the chip right after it; a Splitter copies the chip before it onto the other bus. A chip sits in one socket at a time. More sockets come from Deep-Band Sweeps (Band 10 and 25) and Sector Handovers. New chips come from Base Defense wins${v.nextChipPct ? ` (next chip ${v.nextChipPct}% charged)` : ''}.</div>
    <h3 class="pb-h">Economy bus</h3><div class="pb-bus">${pbSocketHtml(v, 'econ')}</div>
    <h3 class="pb-h">Combat bus</h3><div class="pb-bus">${pbSocketHtml(v, 'combat')}</div>
    <div class="pb-mods"><b>Rack bonus</b> ${mods}</div>
    <h3 class="pb-h">Presets</h3><div class="pb-presets">${presets}</div>
    <h3 class="pb-h">Chips</h3><div class="bench">${chips}</div>
    <h3 class="pb-h">Relay Frequency Code</h3><div class="row"><button class="btn sm" data-act="rfc_open">Share or import a base layout</button><span class="small mute">A code for your Forward Command layout and turret roles.</span></div>
  </div></div>`;
}
// ---------------- Deep-Band
let dbCtl = { focus: 'engines', repair: false }, dbTimer = 0, dbResult = null, dbRatingKey = '', dbRatingVal = 0;
const DB_REASON = { convoy_warped_out: 'The freighter warped out.', squad_wiped: 'Your squad was pushed back.', dish_destroyed: 'The Relay Dish fell.', drone_destroyed: 'The Relay Drone was lost.', escort_timeout: 'The drone ran out of time.' };
function dbStrength() { const c = SNS.ctx(S); return { dmgMul: c.P('dmg'), hpMul: c.P('hp') }; }
function dbRating() {
  const st = dbStrength(), key = (Math.round(st.dmgMul * 100) / 100) + ':' + (Math.round(st.hpMul * 100) / 100) + ':' + S.seed;
  if (key !== dbRatingKey) { dbRatingKey = key; dbRatingVal = SNS.w5call('deepBandRating', S, st) || 0; }
  return dbRatingVal;
}
function dbBarsHtml(a) {
  return a.stats.bars.map(b => { const f = b.max > 0 ? Math.max(0, Math.min(1, b.cur / b.max)) : 0; return `<div class="db-bar ${b.tone}"><span>${esc(b.label)}</span><i><u style="width:${Math.round(f * 100)}%"></u></i><b>${b.unit ? Math.ceil(b.cur) + b.unit : Math.round(f * 100) + '%'}</b></div>`; }).join('');
}
function dbControlsHtml(a) {
  if (a.mode === 'convoy') return `<div class="db-ctl" role="group" aria-label="Squad focus"><span class="mute small">Focus fire</span>${[['engines', 'Engines'], ['cargo', 'Cargo'], ['escorts', 'Escorts']].map(([k, l]) => `<button class="btn sm${dbCtl.focus === k ? ' primary' : ''}" data-act="db_focus" data-v="${k}" aria-pressed="${dbCtl.focus === k}">${l}</button>`).join('')}</div>`;
  if (a.mode === 'last_stand') return `<div class="db-ctl"><button class="btn sm${dbCtl.repair ? ' primary' : ''}" data-act="db_repair" aria-pressed="${dbCtl.repair}">${dbCtl.repair ? 'Repairing the Dish (squad at 60%)' : 'Repair the Dish'}</button><span class="mute small">Toggle it as the Dish drops.</span></div>`;
  return '<div class="db-ctl"><span class="mute small">The squad steers around sweep lanes by itself. Hold on.</span></div>';
}
function dbLiveHtml(v) {
  const a = v.active; if (!a) return '';
  const done = a.status === 'won';
  return `<div class="db-live"><div class="db-h"><b>Encounter ${Math.min(a.total, a.idx + 1)} of ${a.total}: ${esc(a.name)}</b><span class="mute small">${esc(a.stats.note)}</span></div>${dbBarsHtml(a)}${done ? '' : dbControlsHtml(a)}<div class="small mute">${esc(a.text)}</div></div>`;
}
function dbStep() {
  if (!S || screen !== 'deepband' || S.raid) { dbStop(); return; }
  const r = SNS.w5call('deepBandTick', S, 0.1, dbCtl);
  if (!r || r.state === 'idle') { dbStop(); return; }
  if (r.state === 'band_won') {
    dbStop(); dbResult = { won: true, band: r.band, res: r.result };
    toast(`Band ${r.band} cleared. +${r.result.harmonicGained} Harmonic Tuning.`); SFX.play('sweep_win'); save(); renderAll(); return;
  }
  if (r.state === 'lost') { dbStop(); dbResult = { won: false, band: r.band, reason: DB_REASON[r.reason] || 'Your squad was pushed back.' }; SFX.play('loss'); save(); renderAll(); return; }
  if (r.state === 'encounter_won') { toast('Encounter cleared.'); save(); renderAll(); return; }
  const el = $('dbLive'); if (el) { const v = SNS.w5call('deepBandView', S, dbStrength()); if (v) el.innerHTML = dbLiveHtml(v); }
}
function dbStop() { if (dbTimer) { clearInterval(dbTimer); dbTimer = 0; } }
function dbSyncTimer() {
  const running = screen === 'deepband' && S && !S.raid && S.endgame && S.endgame.deepBand && S.endgame.deepBand.active;
  if (running && !dbTimer) dbTimer = setInterval(dbStep, 100);
  else if (!running && dbTimer) dbStop();
}
function sDeepBand() {
  const st = dbStrength(), v = SNS.w5call('deepBandView', S, st);
  if (!v) return '<div class="scr-bar"><h2>Deep-Band Sweeps</h2></div><div class="scr-body one"><div class="scr-main"><div class="small mute">Deep-Band Sweeps are not available.</div></div></div>';
  const chain = v.chain.map(c => `<div class="db-step${c.done ? ' done' : ''}${c.now ? ' now' : ''}"><b>${esc(c.name)}</b><span class="mute small">${esc(c.text)}</span></div>`).join('');
  const rw = v.rewards, rating = dbRating();
  const result = dbResult ? (dbResult.won ? `<div class="card s-good db-res"><b>Band ${dbResult.band} cleared.</b> +${dbResult.res.harmonicGained} Harmonic Tuning (squad damage and hull +${v.harmonicPct}% in all), ${rc('alloy', fmt(dbResult.res.rewards.alloy))}${rc('power', fmt(dbResult.res.rewards.power))}${rc('salvage', fmt(dbResult.res.rewards.salvage))}${rc('data', fmt(dbResult.res.rewards.data))}${dbResult.res.socketUnlocked ? ' · <b>A new Patchbay socket opened.</b>' : ''}</div>`
    : `<div class="card s-threat db-res"><b>Band ${dbResult.band}: pushed back.</b> ${esc(dbResult.reason)} Nothing was lost. Upgrade the squad or pick a different focus and try again.</div>`) : '';
  const live = v.active ? `<div id="dbLive">${dbLiveHtml(v)}</div><div class="act-row"><button class="btn sm ghost" data-act="db_abandon">Abandon this sweep</button></div>` : '';
  const begin = v.active ? '' : `<button class="btn primary focus" data-act="db_start">${v.resumed ? 'Resume' : 'Begin'} Band ${v.band} sweep</button>`;
  return `<div class="scr-bar"><h2>${tok('route')} Deep-Band Sweeps</h2><div class="row"><span class="chip">Deepest ${v.highest}</span><span class="chip gd">Harmonic ${v.harmonic} (+${v.harmonicPct}%)</span><span class="chip">${v.sockets} sockets</span></div></div>
  <div class="scr-body one"><div class="scr-main">
    <div class="card s-data small">Three tactical encounters per band, one after the other, played here. A win pays Harmonic Tuning for good (+2% squad damage and hull each), resources, and opens Patchbay sockets at Band 10 and 25. A loss costs nothing. Leaving this screen pauses the sweep.</div>
    ${result}
    <div class="db-str small">Your squad: <b>damage ×${fmt(Math.round(st.dmgMul * 100) / 100)}</b> · <b>hull ×${fmt(Math.round(st.hpMul * 100) / 100)}</b> · ${rating ? `rated for about <b>Band ${rating}</b>` : '<b>not yet rated for Band 1</b> (raise Squad damage and hull in Doctrine, Locker and the Patchbay)'}${v.socketsNext ? ` · next socket at ${v.socketsNext}` : ''}${v.boost ? `<div class="mute">Starter boost: Band ${v.band} is fought at damage ×${fmt(Math.round(v.boost.dmg * 100) / 100)} and hull ×${fmt(Math.round(v.boost.hp * 100) / 100)} at least. The boost fades out by Band 3.</div>` : ''}</div>
    <div class="card db-band"><div class="db-h"><b>Band ${v.band}</b><span class="chip">${esc(v.interference.name)}</span></div><div class="small mute">${esc(v.interference.desc)}</div>
      <div class="db-chain">${chain}</div>
      <div class="small">Pays about ${rc('alloy', fmt(rw.alloy))}${rc('power', fmt(rw.power))}${rc('salvage', fmt(rw.salvage))}${rc('data', fmt(rw.data))} and <b>${rw.harmonic} Harmonic Tuning</b>.</div>
      ${begin}${live}</div>
  </div></div>`;
}


// ---- Wave 5 slice 2c (22 Dec 2026): Sector Handover and Carrier Lock (Legacy group; endgame.js through SNS_WAVE5_BRIDGE)
let hoConfirm = false, hoDone = null;
function sHandover() {
  const v = SNS.w5call('handoverView', S);
  if (!v) return '<div class="scr-bar"><h2>Sector Handover</h2></div><div class="scr-body one"><div class="scr-main"><div class="small mute">Sector Handover is not available.</div></div></div>';
  const row = (label, a, b, fmtf) => `<div class="ho-row"><span>${label}</span><b>${fmtf(a)}</b><i aria-hidden="true">›</i><b class="${b > a ? 'up' : ''}">${fmtf(b)}</b></div>`;
  const dbf = n => (Math.round(n * 10) / 10) + ' dB', same = n => String(n);
  const done = hoDone ? `<div class="card s-good db-res"><b>Handover ${hoDone.handovers} complete.</b> ${hoDone.beaconsGained} Relay Beacons gained. Relay Dividends ${mulTxt(hoDone.relayDividendMul)} on Alloy, Power, Data and Salvage, Rollback Doctrine Points ${mulTxt(hoDone.dpRollbackMul)}.${hoDone.newlyUnlockedLaws && hoDone.newlyUnlockedLaws.length ? ' <b>A Broadcast Law unlocked: see Carrier Lock.</b>' : ''}</div>` : '';
  const warn = hoConfirm ? `<div class="card s-threat ho-warn" role="alert"><b>Hand over the Cluster?</b> Your Cluster relays go back to 0 (${v.loses.liberated} liberated systems, ${v.loses.worlds} taken worlds besides Kerros and your federated ones). Your next Rollback's Doctrine Points will count only what you take again. This cannot be undone.<div class="act-row"><button class="btn primary" data-act="ho_do">Yes, hand over</button><button class="btn ghost" data-act="ho_cancel">Not yet</button></div></div>` : '';
  const btn = v.eligible ? (hoConfirm ? '' : '<button class="btn primary focus" data-act="ho_ask">Begin Sector Handover</button>') : `<button class="btn" disabled>Begin Sector Handover</button><div class="small mute">${esc(v.reason || '')}</div>`;
  return `<div class="scr-bar"><h2>${tok('compass')} Sector Handover</h2><div class="row"><span class="chip">${v.handovers} done</span><span class="chip">${v.beacons.now} Relay Beacons</span></div></div>
  <div class="scr-body one"><div class="scr-main">
    <div class="card s-data small">Hand the stabilised Cluster to automated SIGNAL beacons and start the sector over. You keep everything permanent: Doctrine, Locker, firmware, Patchbay, Deep-Band progress, Harmonic Tuning and Beryl. The Cluster relays you held (${v.relays} now, ${v.minRelays} needed) reset, and each Handover pays Relay Beacons for good: a bigger Relay Dividend on every resource, more Doctrine Points on every Rollback, and Patchbay sockets for the first two.</div>
    ${done}
    <div class="ho-table" role="table" aria-label="What a Handover changes">
      <div class="ho-row hd"><span></span><b>Now</b><i></i><b>After</b></div>
      ${row('Relay Beacons', v.beacons.now, v.beacons.after, same)}
      ${row('Relay Dividend (all four resources)', v.dividend.before, v.dividend.after, mulTxt)}
      ${row('Doctrine Points per Rollback', v.dp.before, v.dp.after, mulTxt)}
      ${row('Patchbay sockets', v.sockets.before, v.sockets.after, same)}
      ${row('Carrier Amplitude', v.db.before, v.db.after, dbf)}
    </div>
    ${warn}${btn}
  </div></div>`;
}
function dualCoreHtml(v) {
  const d = v.dual, fwName = id => (SNS.BUILDS && SNS.BUILDS[id] && SNS.BUILDS[id].name) || id;
  return `<div class="db-ctl" role="group" aria-label="Second firmware"><span class="mute small">Second firmware (60%): your Rollback firmware is ${esc(fwName(d.primary))} at 100%.</span>
    <button class="btn sm${d.secondary ? '' : ' primary'}" data-act="cl_fw" data-id="" aria-pressed="${!d.secondary}">None</button>${d.options.map(o => `<button class="btn sm${d.secondary === o.id ? ' primary' : ''}" data-act="cl_fw" data-id="${o.id}" ${o.primary ? 'disabled title="Already your main firmware"' : ''} aria-pressed="${d.secondary === o.id}">${esc(o.name)}</button>`).join('')}</div>
    ${d.secondary && SNS.BUILDS && SNS.BUILDS[d.secondary] ? `<div class="small mute">${esc(SNS.BUILDS[d.secondary].name)}: ${esc(SNS.BUILDS[d.secondary].desc)} Every number counts at 60%.</div>` : ''}`;
}
function sCarrier() {
  const v = SNS.w5call('carrierView', S);
  if (!v) return '<div class="scr-bar"><h2>Carrier Lock</h2></div><div class="scr-body one"><div class="scr-main"><div class="small mute">Carrier Lock is not available.</div></div></div>';
  const top = v.laws[v.laws.length - 1].minDb, pct = Math.max(0, Math.min(100, Math.round(v.db / top * 100)));
  const laws = v.laws.map(L => `<div class="brow wrap law${L.unlocked ? ' on' : ''}"><div class="b-main"><div class="b-top"><b>${esc(L.name)}</b><span class="chip${L.unlocked ? ' gd' : ''}">${L.unlocked ? 'Unlocked' : L.minDb + ' dB'}</span></div><div class="b-eff mute">${esc(L.desc)}</div>${L.id === 'dual_firmware' && L.unlocked ? dualCoreHtml(v) : ''}</div>${L.id === 'auto_low_bands' && L.unlocked ? (v.autoSweep.band < 1 ? '<span class="small mute">Clear Band 2 first</span>' : `<button class="btn sm" data-act="cl_sweep" ${v.autoSweep.wait > 0 || v.autoSweep.active ? 'disabled' : ''}>${v.autoSweep.wait > 0 ? 'Recharging ' + fmtSecs(v.autoSweep.wait) : 'Auto-sweep Band ' + v.autoSweep.band}</button>`) : ''}</div>`).join('');
  const recs = v.records.map(r => `<div class="cl-rec"><span>${esc(r.label)}</span><b>${fmt(r.value)}</b></div>`).join('');
  return `<div class="scr-bar"><h2>${tok('mast')} Carrier Lock</h2><div class="row"><span class="chip gd">${(Math.round(v.db * 10) / 10)} dB</span><span class="chip">Output ${mulTxt(v.mul)}</span></div></div>
  <div class="scr-body one"><div class="scr-main">
    <div class="card s-data small">Carrier Amplitude is a lifetime record of what you have built, and it never goes down, whatever you roll back or hand over. It multiplies Alloy, Power, Data and squad damage and hull, and unlocks Broadcast Laws.${v.next ? ` Next law: <b>${esc(v.next.name)}</b> at ${v.next.minDb} dB (${v.next.toGo} to go).` : ' Every Broadcast Law is unlocked.'}</div>
    <div class="cl-meter" role="img" aria-label="Carrier Amplitude ${Math.round(v.db)} dB"><u style="width:${pct}%"></u></div>
    <h3 class="pb-h">Broadcast Laws</h3><div class="bench">${laws}</div>
    <h3 class="pb-h">Lifetime records</h3><div class="cl-recs">${recs}</div>
  </div></div>`;
}

let rfcPending = null;   // the code that Check code accepted
function showRfc(note) {
  const ex = SNS.w5call('blueprintExport', S);
  modal(`<div class="row sp"><h2 id="rfc-title">Relay Frequency Code</h2><button class="btn" data-act="rfc_close">Close</button></div>
    <div class="small rfc-status" id="rfc-status" role="alert" aria-live="polite">${note ? esc(note) : ''}</div>
    <div class="small mute" style="margin-top:6px">${ex && ex.ok ? `Your Forward Command: ${ex.stats.buildings} structure${ex.stats.buildings === 1 ? '' : 's'}, ${ex.stats.turrets} turret${ex.stats.turrets === 1 ? '' : 's'}${ex.stats.barricades ? `, ${ex.stats.barricades} barricade${ex.stats.barricades === 1 ? '' : 's'}` : ''}. Copy the code to share it.` : esc((ex && ex.msg) || 'Not available.')}</div>
    <textarea class="save-ta rfc-ta" id="rfc-out" readonly onclick="this.select()" spellcheck="false">${ex && ex.ok ? esc(ex.code) : ''}</textarea>
    <div class="row" style="gap:8px"><button class="btn" data-act="rfc_copy" style="flex:1" ${ex && ex.ok ? '' : 'disabled'}>Copy code</button></div>
    <div class="small mute" style="margin-top:12px">Got someone else's code? Paste it to see what it holds. Applying one sets the role of every turret you already have at the same place in your layout. It places nothing, moves nothing and costs nothing.</div>
    <textarea class="save-ta rfc-ta" id="rfc-in" placeholder="SNS-BASE-1:…" spellcheck="false" autocomplete="off"></textarea>
    <div class="row" style="gap:8px"><button class="btn primary" data-act="rfc_check" style="flex:1">Check code</button></div>`, 'debug-box');
}
// 5. Intercepts: Ledger transmissions. Copies help this run; Decode Charges make levels permanent.
// Ruling 309: a signal desk. One dossier a channel: its waveform clears as the permanent levels lock in.
const STAT_TINT = { alloy: '#fb923c', power: '#22d3ee', data: '#c4b5fd', dmg: '#f87171', build: '#fbbf24', salvage: '#a3e635', hp: '#34d399', signal: '#f0abfc' };
function sIntercepts(c) {
  const I = S.intercepts || { copies: {}, decoded: {}, charges: 0 };
  const pips = (n, lit, cls) => `<span class="${cls}">${Array.from({ length: n }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join('')}</span>`;
  const cards = SNS.INTERCEPT_ORDER.map(id => {
    const X = SNS.INTERCEPTS[id], cp = I.copies[id] || 0, dl = I.decoded[id] || 0, need = SNS.decodeNeed(S, id);
    const bonus = SNS.interceptBonus(S, id), maxed = dl >= SNS.MAX_DECODE;
    const can = !maxed && (I.charges || 0) >= 1 && cp >= need;
    const copies = maxed ? '' : `<div class="ir-strip"><span>Tape</span>${need <= 12 ? pips(need, cp, 'tape') : ''}<em>${Math.min(cp, need)}/${need} copies</em></div>`;
    return `<div class="irow${cp || dl ? '' : ' empty'}${can ? ' ready' : ''}" style="--st:${STAT_TINT[X.stat] || '#c4b5fd'}">
      <div class="ir-top"><b>${esc(X.name)}</b><span class="chip ${dl ? 'pu' : ''}">Decoded ${dl}/${SNS.MAX_DECODE}</span></div>
      <div class="ir-wave">${RoomArt.wave(id, dl, SNS.MAX_DECODE)}<span>${maxed ? 'LOCKED' : dl ? 'TUNING' : cp ? 'GARBLED' : 'NO SIGNAL'}</span></div>
      <div class="ir-strip"><span>Lock</span>${pips(SNS.MAX_DECODE, dl, 'lock')}<em>${dl}/${SNS.MAX_DECODE}</em></div>
      ${copies}
      <div class="ir-quote">${esc(X.flavor)}</div>
      <div class="ir-foot"><div class="ir-eff"><span style="color:var(--good)">+${(bonus * 100).toFixed(1)}% ${esc(X.text)}</span>${maxed ? '' : `<span class="mute">Decode: <b>+${Math.round(X.dec * 100)}%</b> for good</span>`}</div>
      <button class="btn sm ${can ? 'buy-data' : ''}" data-act="int_decode" data-id="${id}" ${can ? '' : 'disabled'} title="${esc(maxed ? 'Fully decoded' : can ? `Spend a Decode Charge: +${Math.round(X.dec * 100)}% ${X.text} for good` : (I.charges || 0) < 1 ? 'Needs a Decode Charge' : `Needs ${need} copies`)}">${maxed ? 'Done' : 'Decode'}</button></div>
    </div>`;
  }).join('');
  const ch = I.charges || 0;
  const desk = `<div class="rx">
    <div class="rx-cells"><b>Decode Charges</b><div>${Array.from({ length: 8 }, (_, i) => `<i${i < ch ? ' class="on"' : ''}></i>`).join('')}</div><span>${ch}${ch === 1 ? ' charge' : ' charges'} ready</span></div>
    <div class="rx-bars" aria-hidden="true">${SNS.INTERCEPT_ORDER.map(id => `<i style="--st:${STAT_TINT[SNS.INTERCEPTS[id].stat]};height:${12 + 88 * (I.decoded[id] || 0) / SNS.MAX_DECODE}%"></i>`).join('')}</div>
  </div>`;
  return `<div class="scr-bar">
    <h2>${tok('sub')} Intercepts · Ledger traffic</h2>
    <div class="row"><span class="chip pu">${ico('sub')} ${I.charges || 0} Decode Charge${I.charges === 1 ? '' : 's'}</span></div>
  </div>
  <div class="scr-body one int-scr">
    <div class="scr-main">
      ${desk}
      <div class="card s-data small">Intercepts come from Ledger Archives, from every base you overwrite (each region broadcasts on its own channel) and from long recon flights. Each copy you hold adds a little to its stat for this run, with diminishing returns. A <b>Decode Charge</b> (one per overwrite${SNS.milestoneOn(S, 5) ? ', two since Rollback 5' : ''}) burns copies to make a level <b>permanent</b>: decoded levels survive Rollback${SNS.milestoneOn(S, 8) ? ', and so do your copies since Rollback 8' : ''}.${S.workshop && S.workshop.autodecode ? ' The <b>Auto-Decoder</b> spends charges for you.' : ''}</div>
      <div class="int-rows">${cards}</div>
    </div>
  </div>`;
}

// 7. Help: how the game works
// beta.20 item 6: the chapters done and the next one (Help › Chapters); item 7 adds the menus the player has been through
function chaptersHelp() {
  const list = SNS.chapterList(S), main = list.filter(c => !c.menu), menus = list.filter(c => c.menu), done = main.filter(c => c.done).length, mDone = menus.filter(c => c.done).length;
  return `<p>Every step of the guide, and a few milestones after it, is a chapter. <b>${done} of ${main.length}</b> done.</p>
    <ul class="chap-list">${main.map(c => `<li class="${c.done ? 'done' : c.isNext ? 'next' : ''}"><span class="ck" aria-hidden="true">${c.done ? '✔' : c.isNext ? '▶' : '○'}</span> <b>${esc(c.name)}</b>${c.isNext ? ` <span class="mute">· next: ${esc(c.next)}</span>` : ''}</li>`).join('')}</ul>
    <p><b>Menus you have been through</b> <span class="mute">${mDone} of ${menus.length}. Each menu shows a short coach the first time you open it.</span></p>
    <ul class="chap-list chap-menus">${menus.map(c => `<li class="${c.done ? 'done' : ''}"><span class="ck" aria-hidden="true">${c.done ? '✔' : '○'}</span> ${esc(c.name.replace(/ tour$/, ''))}</li>`).join('')}</ul>`;
}
const HELP = [
  { k: 'chapters', icon: 'medal', t: 'Chapters', b: () => S ? chaptersHelp() : '' },
  { k: 'start', icon: 'base', t: 'Getting started', b: () => `
    <p>You are <b>SIGNAL</b>, a network AI rebooted in a relay station on Kerros. STATIC, the Ledger's enforcement network, holds the rest of the planet. The loop:</p>
    <ol><li><b>Your base earns on its own.</b> Haulers carry ore in from the Alloy Lodes and Ion Kites ride the Updraft Vents, online and offline.</li>
    <li><b>The Pipeline turns that into multipliers.</b> ${NUM_WORD[Object.keys(SNS.BASE_ENGINES).length] || Object.keys(SNS.BASE_ENGINES).length} engines fill and level up by themselves; fuel makes them faster.</li>
    <li><b>Incursions take STATIC bases.</b> Fill a dropship, open the World Map and overwrite a base. Every base you bring online as a <b>Signal Node</b> pays a permanent bonus.</li>
    <li><b>Loot feeds the long game:</b> Salvage for the Workshop, Intercepts to decode, Subroutines to level, and eventually a Firmware Rollback.</li></ol>
    <p>The guide in the top rail walks you through the first steps. The tabs on the building panel switch buildings${raidUsesTouch ? '. Touch and hold any button, or tap a panel’s ⓘ, to read what it does.' : '; every action in its row has a key (Q, W, E, R, T and Y, or 1 to 6 in Settings).'}</p>` },
  { k: 'economy', icon: 'alloy', t: 'Economy & Pipeline', b: () => `
    <p><b>Alloy</b> comes from Haulers working the Alloy Lodes and carrying ore to the Extraction Hub, which smelts it and sends ingots on to Forward Command (and the relay at outposts). <b>Power</b> comes from Ion Kites over the Updraft Vents plus a reactor trickle. The lodes and the vents never run dry.</p>
    <p><b>Currencies come in tiers</b>, so the numbers mean something: <b>Alloy</b> and <b>Power</b> are bulk (thousands), <b>Salvage</b> is refined (hundreds), <b>Data</b> is scarce (tens: 100 Data is a lot), and Decode Charges and <b>Beryl</b> are rare. Click any resource for its ledger: where it comes from, what it is for, and every multiplier behind its rate.</p>
    <p><b>Converters</b> let a common currency feed a rarer one: the <b>Scrap Compactor</b> (Alloy → Salvage), <b>Decrypt Cycles</b> (Power → Data) and the <b>Calibration Still</b> (Salvage → fill for a Calibration Chamber). A converter's price never drops below a few seconds of your own income, and each unit you buy raises it a little; that pressure halves every 10 minutes. Nothing converts into Beryl.</p>
    <p><b>Data</b> pays for research. <b>Salvage</b> pays for the Workshop and the Armory. <b>Wreckage</b> from every incursion fills the Calibration Chambers by itself. <b>Commendations</b> (from the Service Record) buy permanent Locker upgrades. <b>Beryl</b> pay for Overclock and rush research.</p>
    <p><b>Pipeline engines</b> fill on their own and level up automatically. Each level is a permanent multiplier:</p>
    <ul><li><b>Ore Smelter</b>: +15% Alloy per level, faster training.</li>
    <li><b>Power Capacitor</b>: +15% Power per level, more Data.</li>
    <li><b>Squad Drill</b>: +4.5% squad HP & damage per level.</li>
    <li><b>Signal Decoder</b>: +12% incursion loot & Data per level.</li>
    <li><b>Scrap Press</b> (fed by the Squad Drill and Decoder levels): +12% Salvage per level.</li>
    <li><b>Lantern Array</b> (fed by the Scrap Press): +4% Signal regen per level and +1 max Signal every 5 levels.</li></ul>
    <p><b>Tuning</b>: pick an engine on the Pipeline screen to upgrade it. <b>Throughput</b> (from Lv.3) fills it faster, <b>Catalysis</b> (Lv.5) strengthens every fuel boost, and <b>Amplifier</b> (Lv.10) raises the bonus each level gives. Tuning resets on Rollback.</p>
    <p><b>Fuel</b> (Catalyst, Coolant, Training Gear, Data Pack) gives an <b>instant permanent bonus</b> and fills its engine faster. The Workshop's <b>Auto-Feeder</b> adds fuel for you.</p>` },
  { k: 'squads', icon: 'scrapper', t: 'Barracks & squads', b: () => `
    <p>Every Dropship carries <b>one squad</b>. The Barracks shows a card for each ship: its seats, its squad type and whether it is <b>READY</b>, <b>TRAINING</b> or <b>NEEDS</b> troops.</p>
    <ol><li><b>Pick a squad type</b> for a ship (Assault, Fire Team, Field Team and more as you unlock units). It starts training right away. The type also decides the squad's <b>skill</b> in an incursion.</li>
    <li><b>Fill all ships</b> (Q) trains everything every ship is missing, for example after an incursion.</li>
    <li><b>Auto-Refit</b> unlocks with your first incursion win and switches itself on. From then on the Barracks refills every squad on its own whenever you can afford it, offline too (toggle with W).</li></ol>
    <p><b>Prices</b>: every trooper costs Alloy and Power. From your first Signal Node on, a trooper's Alloy price is at least ${SNS.TRAIN_TUNE ? SNS.TRAIN_TUNE.alloySecs : 2} seconds of your Alloy income for each seat it takes, so troops cost about the same share of your income all game. A replacement for a trooper lost in a raid costs ${SNS.LOSS_TUNE ? SNS.LOSS_TUNE.price : 1.5}x as much, and at least ${SNS.LOSS_TUNE ? SNS.LOSS_TUNE.floor : 5} seconds of income. Auto-Refit pays the same prices, offline too, and only spends what the bank has. Each ship card at the Barracks shows its own bill.</p>
    <p>Want your own mix? <b>Customize squad</b> (R) adds + / − per troop. Troops who no longer fit step into the <b>reserve</b> and board the next ship that needs them. <b>Bandwidth</b> caps how many troops SIGNAL can run at once.</p>` },
  { k: 'dropships', icon: 'drone', t: 'Dropships & recon', b: () => `
    <p>Build more Dropships at the <b>Dropship Strip</b> (up to 8) and upgrade each one for more seats (6 at Lv.1, up to 14 at Lv.8; Bulwarks take 2 seats and Howitzer Walkers 3). Every ship with troops aboard joins your next incursion.</p>
    <p><b>Recon drones</b> (research Recon Drones) also fly from the Strip: Sweep (5 min), Patrol (30 min) or Deep Scan (2 h). They bring back Data and Salvage, and the longer flights find Beryl, Intercepts and Subroutines. They relaunch on their own.</p>` },
  { k: 'raids', icon: 'strike', t: 'Incursions', b: () => `
    <p>Every STATIC base can be raided from the start: there are no timers on attacking, only Power, troops, Signal and difficulty. Raids on bases you already hold pay their loot again, but no Beryl.</p>
    <p>Past six bases, STATIC answers every base you take: the ones still standing grow tougher. The Pipeline and chamber bars run in <b>work cycles</b>; the thin line under each is the real progress.</p>
    <p>Open the <b>World Map</b>, pick a STATIC base and press <b>Scout</b>. Scouting is free and the clock is paused: left click structures to read their range, damage and jamming fields.</p>
    <ol>${SNS.RAID_STAGES ? `<li><b>Topple the Static Masts.</b> The <b>Quota Core</b> is sealed while any mast stands: nothing hurts it. Each mast you topple cracks its firewall ${crackPct()}% and clears its red static.</li>
    <li><b>Break the firewall.</b> Shoot the Quota Core down to 0%. The last mast's fall locks the base down: a lockdown team leaves the core${SNS.STAGE_TUNE && SNS.STAGE_TUNE.pulse ? `, and from Mk ${SNS.STAGE_TUNE.pulse.from} the core's purge pulse hits every trooper at its foot after a red warning ring (run them out with Move; Brace halves it; a Blackout on the core holds it)` : ''}. A base with no mast starts here.</li>` : '<li><b>Break the firewall.</b> Shoot the <b>Quota Core</b> down to 0%. Every <b>Static Mast</b> you topple cracks it by 15% and clears its red static.</li>'}
    <li><b>Read the garrison.</b> STATIC posts troops round its buildings: <b>Conscripts</b> (rifles; Reprint Bays print more), <b>Wardens</b> (heavy shields plugging the gaps between buildings, from Mk 3), <b>Assessors</b> (marksmen inside a Static Mast's jamming, from Mk 3) and <b>Collectors</b> (fast melee packs walking a patrol route, from Mk 2, who go for beacons and wounded troopers). Mobile guards investigate nearby attacks and then return to their posts or patrols. Assessors hold their ground and cover the approach.${SNS.FACTION_ROSTER && SNS.FACTION_SHORT ? ` An alien base posts its own troops in the same roles, just as strong: ${['mycelia', 'archon', 'null'].map(f => `the ${SNS.FACTION_SHORT[f]}'s ${['conscript', 'warden', 'assessor', 'collector'].map(k => `<b>${SNS.FACTION_ROSTER[f][k].plural}</b>`).join(', ')}`).join('; ')}, in that order.` : ''}</li>
    <li><b>Hold the uplink.</b> When the firewall drops, a cyan ring opens round the core${SNS.RAID_STAGES ? ' and a purge team lands on the far side and rushes into it' : ''}. Hold it for about ${Math.round((SNS.UPLINK_TUNE && SNS.UPLINK_TUNE.base) || 10)} seconds: 4 troops in the ring is full speed, and every extra trooper adds 5%, up to 160%. While a STATIC trooper stands in the ring the uplink stalls (the ring turns amber), so clear them out; a stunned one doesn't count, so a Blackout unstalls it. Troops spread round the ring facing out and fight anything that comes into it or close to its edge. A trooper that is shot shoots back: rifles step up to ${(SNS.UPLINK_TUNE && SNS.UPLINK_TUNE.answer) || 3} m out of the ring to reach the gun, and troops that can't reach it move to a part of the ring it can't hit. An empty ring slips back.</li>
    <li><b>Node online.</b> At 100% SIGNAL overwrites the core and every structure still standing changes sides intact (+25% loot each). The base becomes a permanent <b>Signal Node</b>.</li></ol>
    <ul><li><b>Launching:</b> press <b>Launch</b> on a squad card to land on the side with the least defence, or select the card and ${raidUsesTouch ? 'tap' : 'click'} the outer ring${bcOpen('beacon') ? " (or inside a Relay Beacon's bubble)" : ''} to pick the spot yourself. Your first launch or broadcast starts the ${Math.floor(SNS.RAID_CLOCK / 60)}:00 clock. After your first win each launch burns a little Power.</li>
    <li><b>Command:</b> squads fight on their own. Right click (or tap) ground to attack-move, or a structure to focus it. A selects every squad.${ordersOn() ? ` The orders above the squad cards: <b>Move</b>${raidUsesTouch ? '' : ' (V)'} runs a squad to a spot without stopping to fight, <b>Hold</b>${raidUsesTouch ? '' : ' (H)'} keeps it where it stands, <b>Retreat</b>${raidUsesTouch ? '' : ' (X)'} runs it back to a Relay Beacon or its landing point, and <b>Auto</b> lets it pick its own targets again.` : ''}</li>
    <li><b>Squad skills:</b> each squad has one skill from its loadout (Breach Charge, Suppressing Fire, Triage, Mark Target, Rocket Salvo, Brace, Feedback). ${raidUsesTouch ? 'Tap the skill button on its card.' : 'Press <b>F</b> or the button on its card.'}</li>
    <li><b>Static:</b> troops standing in a jamming field fire 25% slower, and the Lantern can't broadcast into it.</li>
    <li><b>Quota response:</b> when your fleet out-guns a base, each standing Reprint Bay prints a <b>response team</b> of heavies sized to your fleet a few seconds after your first drop or your first broadcast. The target card warns you, and the raid header counts it down. Break the bay first: ${bcOpen('spike') ? `land beside it and Spike it (until a squad lands it takes ${bcPct('bayOrbit')} from broadcasts)` : 'land beside it'}${bcOpen('blackout') ? '. Blackout holds the print while the bay sleeps (5 s), so fire it in the last seconds of the countdown and finish the bay' : ''}.</li>
    <li><b>Pull out</b> any time, but a pull-out keeps only ${lootPct('pullOut')} of the loot and no Beryl (so does a raid whose clock runs out). Structures broken before any squad has landed pay ${lootPct('orbit')} of their loot, and a base raided in the last ${lootMins()} minutes pays ${lootPct('recent')}. Fallen troops must be refitted at the Barracks.</li></ul>` },
  { k: 'lantern', icon: 'mast', t: 'The Lantern & broadcasts', b: () => `
    <p><b>The Lantern</b> is SIGNAL's capital ship, its broadcast ship. It holds station off the edge of the battlefield and spends <b>Signal</b>, shown as the bars on its deck. Signal refills on its own once the clock is running, faster for every Static Mast down${bcOpen('beacon') ? ' and every Relay Beacon standing' : ''}. Each broadcast has a fixed cost and its own recharge.</p>
    <ol><li><b>Click a broadcast once</b> to arm it (it glows gold).</li>
    <li><b>Left click (or tap) the battlefield</b> to send it there. It stays armed after each broadcast, so you can fire again while Signal lasts. Right click, Esc, another click on the button, or choosing a squad cancels it.</li>
    <li><b>Short of Signal?</b> You can still arm it. The card dims and fills (ARMED · 2/4 Signal) and the Signal bar marks the cost. A click on the field before it fills does nothing and does not cancel: "Need 2 more Signal" floats where you clicked. The card turns full gold when you can fire.</li></ol>
    ${lanternHelpList()}
    ${SNS.BROADCAST_TUNE && (bcOpen('spike') || bcOpen('wave')) ? `<p><b>What shrugs off broadcasts:</b> a Signal Spike or Carrier Wave does only ${bcPct('core')} damage to a core (a Quota Core, or an alien capital's heart) and ${bcPct('team')} to lockdown and purge teams, so your squads have to finish those. A Reprint Bay takes ${bcPct('bayOrbit')} from broadcasts until your first squad lands, and your first broadcast lights its response fuse, just as your first drop does.</p>` : ''}
    <p>Red static blocks every broadcast${bcOpen('blackout') ? ' except Blackout' : ''}. ${bcOpen('beacon') ? 'Plant a Relay Beacon at the edge of a field to eat into it, or topple' : 'Topple'} the mast to clear it.</p>` },
  { k: 'world', icon: 'compass', t: 'Signal Nodes & the World Map', b: () => `
    <p>Each STATIC base you overwrite comes <b>online as a Signal Node</b> and pays a <b>permanent bonus</b> (shown on its briefing card): more Alloy, cheaper troops, extra Data and Beryl, stronger squads and more.</p>
    <p>Kerros has ${SNS.KERROS_BASES} STATIC bases. Each one you bring online <b>stays SIGNAL's</b> for the rest of the run, as an outpost you can visit and build on: STATIC prints no new ones. Higher Mk. means a tougher garrison. Raid a base you hold again for its loot; it is a calmer fight than the first (no stage teams, no purge pulse).</p>
    <p>With all ${SNS.KERROS_BASES} online, Kerros is done: <b>+5 Beryl</b> (once a run) and the <b>Star Chart</b> opens. Every Star Chart system you take is one more Signal Node toward the Rollback (${SNS.ROLLBACK_MIN} in all). A Rollback resets Kerros: the next run starts with all ${SNS.KERROS_BASES} bases in STATIC's hands again.</p>
    <p>After your first overwrite, crewed dropships hit STATIC supply convoys while you are away. Each Signal Node you bring online on Kerros lets sorties run more often.</p>` },
  { k: 'research', icon: 'data', t: 'Research Lattice & Subroutines', b: () => `
    <p><b>Research</b> decides <b>what</b> you can do: new units, rule changes (Field Triage, Shaped Charges, Rangefinders, Static Dampers, Reprint Jammer...) and a few small capped boosts. Three branches: <b>Arsenal</b>, <b>Logistics</b> and <b>Spectrum</b>, each with three sub-branches you can collapse. A project opens once the projects it grows from are done. In a <b>Fork</b> pair, starting one seals the other. A <b>NEW</b> tag marks the projects added on 8 Dec 2026, until you tap them.</p>
    <p>Starting a project pays its <b>Data</b> up front, then it takes real time on a <b>research thread</b> (offline too). You get one thread; <b>Second Thread</b> adds another. Up to three more projects wait in line. <b>Rush</b> finishes a running project for 1 Beryl per 5 minutes left; <b>Cancel</b> refunds it. The Workshop's <b>Lab Scheduler</b> starts projects for you.</p>
    <p><b>Subroutines</b> (Grow › Crew) are fragments of SIGNAL's old crew. Slot one into a system (Extraction, Foundry, Strike, Recon, Research or Lantern) and it earns XP every second it stays there. Each level raises that system's stat, at full rate in its home system ★. The Subroutine Bus research adds slots.</p>` },
  { k: 'workshop', icon: 'salvage', t: 'Workshop (Salvage Bench)', b: () => `
    <p>The Workshop decides <b>how much</b>. It spends <b>Salvage</b> on instant <b>refits</b> with <b>no level cap</b>: Alloy, Power, Salvage, Data, training speed, squad damage, squad HP and Signal regen. Every <b>${SNS.WS_TIER} levels adds +${Math.round((SNS.wsTierMul(SNS.WS_TIER) - 1) * 100)}%</b> to a refit's whole effect (×${SNS.wsTierMul(SNS.WS_TIER)}, then ${mulTxt(SNS.wsTierMul(SNS.WS_TIER * 2))}, ${mulTxt(SNS.wsTierMul(SNS.WS_TIER * 3))} and so on). Buy ×1, ×10 or MAX at a time.</p>
    <p><b>Fittings</b> are small capped tools for the incursion (launch Power, Lantern Antenna, Relay armour, uplink speed, the clock). Refits and fittings reset on Rollback.</p>
    <p><b>Automation</b> is bought once and kept forever: <b>Bench Servos</b> add an AUTO switch to every refit, the <b>Auto-Feeder</b> fuels the Pipeline, the <b>Lab Scheduler</b> starts research, the <b>Auto-Decoder</b> spends Decode Charges, and <b>Standing Orders</b> make offline sorties bring back more.</p>` },
  { k: 'calib', icon: 'chamber', t: 'Calibration Chambers', b: () => `
    <p>The <b>Calibration</b> tab on the Pipeline screen holds four chambers, each tuning a <b>pair</b> of bonuses: Assault (damage + HP), Yield (Alloy + Power), Cipher (Data + Salvage) and Chorus (Signal regen + training speed). ${esc(gateText('chambers', 'They open'))}.</p>
    <p>Chambers fill on their own all the time, offline too; the <b>focused</b> chamber fills twice as fast. Every incursion's <b>wreckage</b> (from each structure razed or converted) fills the focused one by itself, and the <b>Calibration Still</b> turns Salvage into fill for any chamber right away. Chambers are kept through Rollback.</p>` },
  { k: 'record', icon: 'medal', t: 'Service Record & Trials', b: () => `
    <p>The <b>Service Record</b> tracks lifetime counters that never reset: bases overwritten, structures razed and converted, troopers trained and fallen, broadcasts, fuel, research, refits, decodes, recon flights, Salvage, wreckage, chamber levels, Rollbacks and Trials. Each has Bronze, Silver and Gold marks that pay <b>Commendations</b>.</p>
    <p>Spend Commendations in the <b>Commendation Locker</b> (Legacy › Locker) on permanent upgrades, including <b>Head Start</b> (every refit begins each run a few levels up).</p>
    <p><b>Trials</b> (Command screen, after your first Rollback) restart the campaign under a handicap. Overwrite the required number of STATIC bases to clear one: the handicap lifts and you keep a permanent reward plus 3 Commendations.</p>` },
  { k: 'armory', icon: 'gear', t: 'Armory (hardware)', b: () => `
    <p>Every incursion you win strips <b>hardware</b> out of the STATIC base: one piece plus one per two Mk. A loss still has a chance at one. Pieces go in five slots (Barrel, Plate, Optic, Servo, Core), each raising one stat, and better <b>grades</b> (Scrap, Issued, Certified, Audited, Sealed, Ledger Prime) are stronger and carry extra properties.</p>
    <p>Find it on the <b>Workshop</b> screen under <b>Armory</b>. Equip the best piece per slot, <b>overhaul</b> it with Salvage, and scrap spares back into Salvage. Auto-scrap clears low grades as they drop. The Armory is kept through Rollback.</p>` },
  { k: 'exped', icon: 'route', t: 'Expeditions', b: () => `
    <p>On the Research screen, <b>Expeditions</b> send a crew of recovered Subroutines down the old relay roads for a few minutes to an hour. While away they leave their system slots. Crew Lv is their levels added up, +15% for each different home system; below a zone's rating the odds fall, and a failed run still brings back 30%.</p>
    <p>Crews bring back Subroutine XP, <b>Relay Credits</b>, wreckage for the Calibration Chambers, hardware, Biomass for the Dome, Intercepts, Beryl and even lost Subroutines, depending on the zone. Spend credits at the <b>Relay Exchange</b> (Legacy › Exchange) on more berths and bunks, crew power, better finds, rack space and the <b>Standing Route</b> (crews go straight back out). All of it is kept through Rollback.</p>` },
  { k: 'dome', icon: 'leaf', t: 'Reclamation Dome', b: () => `
    <p>The <b>Reclamation Dome</b> is built behind Forward Command. ${esc(gateText('dome', 'It opens'))}. Its beds grow native Kerros strains on a cycle. Each harvest pays <b>Biomass</b> and levels that strain up, and every level raises one stat (Ashroot: Alloy, Voltvine: Power, Glowcap: Data, Siltbloom: Salvage, Ironmoss: squad HP, Choir Lily: Signal regen). More beds open more strains.</p>
    <p>Biomass buys Grow Lamps, Nutrient Feed and Grafting. Once you have ${SNS.COMPOST_MIN_RANKS || 30} strain levels you can <b>Compost</b>: strain levels, Biomass and upgrades reset for <b>Genome</b>, which buys permanent Seedbank upgrades (Legacy › Seedbank), and every Genome ever earned also raises Alloy, Power and Data by ${Math.round(SNS.GENOME_PER * 100)}%. The Dome grows offline and is kept through Rollback.</p>` },
  { k: 'intercepts', icon: 'sub', t: 'Intercepts', b: () => `
    <p><b>Intercepts</b> are captured Ledger transmissions. You get them from Ledger Archives, from every base you overwrite (each region broadcasts on its own channel) and from long recon flights.</p>
    <p>Every copy you hold adds a small bonus to one stat for this run, with diminishing returns. Each overwrite also earns a <b>Decode Charge</b>: spend one and a few copies to raise an intercept's decoded level, which is <b>permanent</b> and survives Rollback.</p>` },
  { k: 'galaxy', icon: 'route', t: 'Star Chart & factions', b: () => `
    <p>The <b>Star Chart</b> opens once all of Kerros is online, and only then: it is your dominion over the home system that lets SIGNAL reach other systems. Three civilisations share the Meridian Cluster with SIGNAL: the <b>${esc(SNS.FACTIONS.mycelia.name)}</b>, the <b>${esc(SNS.FACTIONS.archon.name)}</b> and <b>${esc(SNS.FACTIONS.null.name)}</b>. Every system you hold adds to every income and mines <b>Isotopes</b>.</p>
    <p>Pick a star to see it. The side panel's <b>System</b> tab puts the one thing to do there at the top (survey, claim, terraform, land a Colony Pack, raid, or visit its colony), and says what has to come first; under it, what holding the system pays and how it falls. A star out of jump range names the system to take first. The <b>Faction</b> tab is your standing with whoever owns it; the chips along the top open each faction directly.</p>
    <ul><li><b>Relation</b> runs from -100 to 100 for each faction, capped by your treaty.</li>
    <li><b>Treaties</b> go ${SNS.TREATIES.map(esc).join(' → ')}. Each step lifts the cap and pays for good; signing one can cost relation with that faction's rivals.</li>
    <li><b>Envoys</b>: post one with a faction and relation climbs about ${SNS.DIPLO_TUNE.envoyPerH} an hour on its own, offline too, up to the cap.</li>
    <li><b>Requests</b>: each faction asks for one thing at a time. Deliver it for +${SNS.DIPLO_TUNE.reqRel} relation and some income; ignoring one until it expires costs more than declining it.</li>
    <li><b>Intents</b>: what each faction plans to do next on the map, shown with a countdown. Some can be allowed, denied or delayed.</li>
    <li><b>Raiding</b> a faction's system costs ${Math.abs(SNS.DIPLO_TUNE.attackRel)} relation with them, paid at your first landing.</li>
    <li><b>Taking enemy worlds</b>: machine minds (STATIC and the Null) are <b>overwritten</b>: break the core's firewall, hold the uplink ring, and the system is yours when the raid ends. Living worlds (the Brood and the Synod) take no code: destroy their <b>heart</b> (at ${razeStandPct()}% it makes a last stand), the rest of the base withers, and SIGNAL's colony ships land ${(SNS.GALAXY_TAKE && SNS.GALAXY_TAKE.landSecs) || 20} s after the battle, offline too. A capital taken by force breaks its faction and leaves a colony you can visit.</li>
    <li><b>Mk</b>: Star Chart targets start at Mk ${SNS.GALAXY_TIER ? SNS.GALAXY_TIER.base : 6}. Every system you take by force puts every target still standing on alert, a little less each time${typeof SNS.galaxyMkAt === 'function' ? `: Mk ${SNS.galaxyMkAt(1)} after the first, Mk ${SNS.galaxyMkAt(10)} after ten, Mk ${SNS.galaxyMkAt(100)} after a hundred` : ''}. Claims, Colony Packs and treaties never raise it.</li>
    ${SNS.FRONTIER_TUNE ? `<li><b>The frontier</b>: past the Cluster's rim, in every direction, the Receivership's liens run on without end. A lien is in jump range once a system next to it is yours. How many systems out from the Cluster you hold is your <b>depth</b>; your best depth is kept through Rollback (+${+(SNS.FRONTIER_TUNE.bestPer * 100).toFixed(1)}% Alloy and Data per step of depth, up to +${Math.round(SNS.FRONTIER_TUNE.bestMax * 100)}%), and a Rollback charts a new frontier. The more systems you hold, the less each new one adds to the Cluster bonus and the Isotopes, but every one adds something.</li>` : ''}
    ${SNS.REPO_TUNE ? `<li><b>Repossession</b>: once you hold a lien, the Receivership's Bailiffs file a claim now and then on one exposed system (fewer than ${SNS.REPO_TUNE.support} of its neighbours yours), with a ${Math.round(SNS.REPO_TUNE.left / 60)}-minute clock that only runs while you play. Raid their camp to break the claim, settle it with Alloy and Power, or take a neighbour. If the clock runs out, a colony is occupied (reclaim it) and any other system goes back to the Receivership (raid it back).</li>` : ''}</ul>
    <p>Isotopes pay for claims, colonies and terraforming. A faction's <b>relic</b> unlocks with its ${esc(SNS.TREATIES[2] || 'Accord')} or when its capital falls; ${SNS.MAX_RELIC_SLOTS} can be slotted at once. Holding Kestrel-4 and the three capitals unites the Cluster.</p>` },
  { k: 'glossary', icon: 'help', t: 'Glossary', b: () => {
    const rows = [
      ['SIGNAL · STATIC · the Ledger', 'you; the machine that runs Kerros; the state it keeps.'],
      ['Mk', 'how strong an enemy base or a piece of enemy hardware is. A higher Mk means a tougher garrison or better gear.'],
      ['Lv', 'anything you upgrade: buildings, engines, refits, Subroutines, Dome strains, terraforming.'],
      ['Kerros', `SIGNAL's home world and its ${SNS.KERROS_BASES} STATIC bases. Each base you bring online stays yours for the run; then the Star Chart is next.`],
      ['Alloy · Power', 'bulk income from Haulers and Ion Kites; counted in thousands.'],
      ['Data · Salvage', 'scarce research currency; refined scrap for refits.'],
      ['Beryl · Isotopes', 'rare, never converted; mined off-world on the Star Chart.'],
      ['Raid', 'a live attack on a STATIC base (an incursion). Winning it is an overwrite.'],
      ...(SNS.FACTION_ROSTER && SNS.FACTION_SHORT ? [['Alien garrison', `an alien base's own troops in STATIC's roles, just as strong. Line troops: ${['mycelia', 'archon', 'null'].map(f => `${SNS.FACTION_ROSTER[f].conscript.plural} (${SNS.FACTION_SHORT[f]})`).join(', ')}; their shields, marksmen and hunters likewise (Incursions lists them).`]] : []),
      ['Signal Node', "a STATIC base you overwrote in a raid (you don't build them; the World Map lists the bases), or a Star Chart system you hold. Each Kerros node pays a permanent bonus, and new systems and broadcasts open as they add up."],
      ['Lantern · Signal · broadcast', `your relay in orbit; the charge it builds; an ability it fires${raidUsesTouch ? '' : bcInfo().unlocked.length ? ` (${bcInfo().unlocked.map(id => SNS.BROADCASTS[id].hk).join(' ')} on a keyboard)` : ''}. Broadcasts open one at a time.`],
      ['Squad skill', "a squad's own ability, on its card."],
      ['Power band', 'how hard a base is for your squads today: Easy, Even fight, Hard, or Out of reach. The chip is the autopilot estimate (your squads fighting on their own); the line under it is your own read, steering with squad skills and broadcasts. "Needs about N× your fleet" counts every seat crewed, so it is the same on every screen.'],
      ['Posture', "a base's stance, with the counter that beats it."],
      ['Scout · Siege · Assault', 'STATIC visitors at your base; a team camped outside one; a live attack on it.'],
      ['Profile', 'Dark, Normal or Loud: how much attention SIGNAL draws.'],
      ['Engine · Fuel', 'a Pipeline stage that levels on its own; what you add to speed it up.'],
      ['Refit · Fitting', 'an uncapped Workshop upgrade; a capped raid tool.'],
      ['Intercept · Decode', 'a captured Ledger transmission; burning copies to make its bonus permanent.'],
      ['Subroutine · slot', 'an AI companion; you slot it into a system for a bonus.'],
      ['Grade', `how good a piece of Armory hardware is, from worst to best: ${(SNS.GRADES || []).map(g => g.name).join(', ')}. Its Mk is how strong it is; its Lv is how far it has been overhauled.`],
      ['Supply Pod', `a drop at Forward Command: resources, and 2× Pipeline speed for ${SNS.POD_OVERCLOCK || 45} s.`],
      ['Overclock', 'spends Beryl to jump ahead in time (Command).'],
      ['Rollback · Doctrine', `the restart for permanent bonuses, once ${SNS.ROLLBACK_MIN} Signal Nodes are online (${SNS.KERROS_BASES} on Kerros, the rest on the Star Chart); the tree its points buy.`],
      [window.SNS_GUIDE_TEXT.lantern.term, window.SNS_GUIDE_TEXT.lantern.help],
      ['Caret', "SIGNAL's insertion process: it introduces each system and broadcast as it opens, and gives a raid lesson the first time one applies (Settings › Caret hints)."],
    ];
    return `<p>One line per word the game uses.</p><dl class="glossary">${rows.map(([k, t]) => `<dt>${esc(k)}</dt><dd>${esc(t)}</dd>`).join('')}</dl>`;
  } },
  { k: 'intros', icon: 'help', t: 'Intro cards', b: () => {
    const ids = Object.keys(SYSTEM_INTRO).filter(id => (S.seenSys || {})[id]).concat(bcInfo().unlocked.filter(id => (S.bcSeen || {})[id]).map(id => 'bc:' + id));
    return `<p>Every system, and every broadcast as it opens, shows one short card the first time. Read any of them again here.${caretOn() ? ' Caret reads them out; tap its bubble to show the whole line at once.' : ''} Settings › Caret hints offers Adaptive, Full, Brief and Off.</p>
    <div class="intro-replay">${ids.length ? ids.map(id => `<button class="btn" data-act="intro_replay" data-s="${id}">${id.startsWith('bc:') ? ico(SNS.BROADCASTS[id.slice(3)].icon) + esc(SNS.BROADCASTS[id.slice(3)].name) : esc(SYSTEM_INTRO[id].name)}</button>`).join('') : '<span class="small mute">No systems have opened yet.</span>'}
    <button class="btn" data-act="welcome_replay">Welcome briefing</button><button class="btn" data-act="guide_replay" title="${esc(window.SNS_GUIDE_TEXT.replayTips.note)}">${esc(window.SNS_GUIDE_TEXT.replayTips.label)}</button></div>`;
  } },
  { k: 'defence', icon: 'garrison', t: 'Base defence', b: () => `
    <p>STATIC only notices SIGNAL after you hit one of its bases. It does not hunt: it works a ledger, and only sends units against open entries. It never interrupts an ordinary session.</p>
    <p><b>Scouts.</b> While you are at Forward Command, one to three light units turn up every five to eight minutes, scuff a building and leave. They cannot hurt you. How they die matters, though: a scout vaporised by the <b>Precision Laser</b> (click it) sends nothing; one killed by a turret lives long enough for its transponder to ping your position; one that walks away reports everything. Each ping brings STATIC's next move a little closer. Scouts never count toward the snipe streak's Beryl.</p>
    <p><b>Sieges.</b> STATIC's ledger fills over real time, online or off: about 16 hours on Normal. When it is full, STATIC camps a team outside one of your bases. The camp is not waiting to attack: it is already jamming that base's Haulers and Ion Kites, so the base runs at 75% output from the moment you see it until you settle it, and there is no timer. The red bar at the top of every screen counts what it has cost so far. <b>Break the siege</b> yourself for about ${Math.round(SNS.ASSAULT_REWARD_SECS / 60)} minutes of income plus Salvage and Data (and a Beryl if Forward Command barely gets scratched), or <b>leave it to the turrets</b>: enough turrets win a quarter of that; too few and an outpost is occupied, or STATIC confiscates up to ${Math.round(SNS.CONFISCATE_SECS / 60)} minutes of Forward Command's output (never more than ${Math.round(SNS.CONFISCATE_MAX * 100)}% of any stockpile, never Keys). Only one siege at a time, at least 10 hours apart.</p>
    <p>In a live fight the <b>Precision Laser</b> does ${SNS.ASSAULT_SNIPE_DMG} damage a click; a Breacher takes three. Click a raider before the ${SNS.RAIDER_LOCK_TIME || 5}-second turret IFF lock finishes for <b>100% intact salvage</b> (turret kills recover <b>50% scrap</b>). If the Breach meter fills, Forward Command is never occupied: STATIC confiscates up to ${Math.round(SNS.CONFISCATE_SECS / 60)} minutes of its output (never more than ${Math.round(SNS.CONFISCATE_MAX * 100)}% of a stockpile) and leaves. An outpost that falls is occupied until a squad reclaims it. Closing the game mid-fight pauses it.</p>
    <p>The <b>broadcast dial</b> on Forward Command: <b>Dark</b> stops scouts and new sieges (an open one stays) for 25% of your Data income. <b>Loud</b> makes SIGNAL a priority: sieges about every 10 hours, one more attacker, payouts ×1.25, Data +25%. Switching takes the relay ten minutes. <b>Spoof a quota report</b> (once STATIC is Watching) calls a team now instead of later, sized to the heat built so far, so it moves a fight to when you are ready and never adds one.</p>` },
  { k: 'offline', icon: 'time', t: 'Offline progress', b: () => `
    <p>While you are away, Haulers, Ion Kites, the Pipeline, training queues, Auto-Refit, recon drones, Subroutine XP, Workshop automation and fleet sorties keep running. Scouts only come while you are online. STATIC's ledger keeps filling while you are away, so you may come back to a siege: it waits for you, with no timer.</p>
    <p>${offlineRuleText()} A report shows what happened when you return.</p>` },
  { k: 'command', icon: 'dp', t: 'Rollback & Doctrine', b: () => `
    <p><b>Firmware Rollback</b> (once ${SNS.ROLLBACK_MIN} Signal Nodes have been brought online: the ${SNS.KERROS_BASES} bases on Kerros, then Star Chart systems you take) restarts the campaign for <b>Doctrine Points</b>, which buy permanent Doctrine upgrades (Legacy › Doctrine). Each Rollback also adds <b>+${Math.round(SNS.ROLLBACK_PER * 100)}% Alloy, Power and Data</b> for good, and some Rollback counts unlock milestones (skip the guide, keep Subroutine levels, extra Decode Charges, keep Intercepts, keep unit unlocks).</p>
    <p>Before you roll back, pick the <b>Firmware</b> for the next run: a specialization such as Siege, Logistics, Swarm, Choir or SIGINT, each with a trade-off.</p>
    <p><b>Overclock</b> spends Beryl to gain hours of progress at once, limited by the daily Thermal Load. Passive Beryl payouts require elapsed time.</p>` },
  { k: 'controls', icon: 'grid', t: 'Controls', b: () => `
    <table class="help-tbl"><tr><th></th><th>Mouse & keyboard</th><th>Touch</th></tr>
    <tr><td>Camera</td><td>Drag to pan · scroll to zoom</td><td>Drag · pinch</td></tr>
    <tr><td>Select / inspect</td><td>Left click</td><td>Tap</td></tr>
    <tr><td>Launch squad</td><td>Click the outer ring or a beacon bubble</td><td>Tap the outer ring or a bubble</td></tr>
    <tr><td>Move / focus</td><td>Right click ground / structure</td><td>Tap ground / structure</td></tr>
    <tr><td>Broadcast</td><td>Q–Y (or click), then left click target</td><td>Tap broadcast, then tap target</td></tr>
    <tr><td>Cancel broadcast</td><td>Right click or Esc</td><td>Tap the broadcast again</td></tr>
    <tr><td>Squads</td><td>1–8 select · A all · F squad skill</td><td>Tap squad cards · tap the skill</td></tr>
    <tr><td>Base actions</td><td>Q, W, E, R, T, Y or 1 to 6 (the action row of the open building tab; on Extraction, Research and Dome the keys open the linked Grow page) · arrow keys pan · M World Map · 1–9 switch site (with letter keys chosen)</td><td>Tap buttons</td></tr>
    <tr><td>Tabs</td><td>Tap a tab; tap the open one to scroll it to the top. The bottom bar is the way back to Base</td><td>Same</td></tr></table>` },
  { k: 'beta', icon: 'help', t: 'Version & feedback', b: () => `
    <p>This is <b>Signal and Static ${esc(VERSION_TAG)}</b>, a test build. Thank you for playing it.</p>
    <p><b>Feedback:</b> press <b>Send feedback</b> at the top of this screen (it is in Settings too). It copies a line with your version and where you are in the game, and opens the comments on the game's itch.io page. Tell me what confused you, what felt slow or unfair, and anything that broke.</p>
    <p><b>Your save</b> lives in this browser only. Clearing the browser's site data erases it, so use <b>Settings › Export Save</b> to keep a backup code, and <b>Import Save</b> to carry the campaign to another device or browser.</p>
    <p>${SNST.available() ? '<b>Play stats:</b> if you said yes on the title screen, the game sends anonymous play stats (raid wins and losses, guide steps, which screens you open, where you stop playing, error reports) to GameAnalytics. Turn them on or off in Settings.' : RELEASE ? 'This build sends no play statistics.' : 'This is the source copy: no play statistics, and the Time Lapse button and dev hooks stay on.'}</p>` },
];
// Help prose was written for a mouse: on a touch screen the same sentences say tap
const TOUCH_COPY = [
  [/Right click, Esc or another click on the button cancels it early/g, 'Another tap on the button cancels it early'],
  [/Right click \(or tap\) ground/g, 'Tap ground'],
  [/Left click \(or tap\) the battlefield/g, 'Tap the battlefield'],
  [/left click structures/g, 'tap structures'],
  [/your next click won't/g, "your next tap won't"],
  [/\(click it\)/g, '(tap it)'],
  [/damage a click/g, 'damage a tap'],
  [/\bClick (any|a|the|it) /g, 'Tap $1 '],
  [/\bclick (any|a|the|it) /g, 'tap $1 '],
];
function touchCopy(html) {
  if (!raidUsesTouch) return html;
  return html.split(/(<table class="help-tbl">[\s\S]*?<\/table>)/).map((part, i) => i % 2 ? part : TOUCH_COPY.reduce((t, [re, to]) => t.replace(re, to), part)).join('');
}
function sHelp(c) {
  const cur = HELP.find(h => h.k === helpTopic) || HELP[0];
  return `<div class="scr-bar"><h2>${tok('help')} Help · How Signal and Static works</h2><div class="row" style="gap:8px"><button class="btn" data-act="feedback" data-from="help" title="${esc(VERSION_TAG)}">Send feedback</button><button class="btn primary" data-act="screen" data-s="base">${ico('base')} Back to Base</button></div></div>
  <div class="scr-body help-body">
    <div class="scr-side help-nav">${HELP.map(h => `<button class="help-topic ${h.k === cur.k ? 'on' : ''}" data-act="help_topic" data-k="${h.k}">${ico(h.icon)}<span>${esc(h.t)}</span></button>`).join('')}</div>
    <div class="scr-main"><div class="card help-card">${head(cur.icon, esc(cur.t))}<div class="help-text">${touchCopy(cur.b())}</div></div></div>
  </div>`;
}

// Trials: restricted restarts with permanent rewards
function trialsCard() {
  if (!SNS.trialUnlocked(S)) return '';
  const rows = SNS.TRIAL_ORDER.map(id => {
    const T = SNS.TRIALS[id], done = (S.trialsDone || {})[id], run = S.trial === id;
    const btn = done ? '<span class="chip gd">✓ Cleared</span>'
      : run ? `<span class="chip am">${S.trialWins || 0}/${T.goal} overwrites</span> <button class="btn sm" data-act="trial_abandon">${confirm === 'trial_abandon' ? 'Tap again' : 'Abandon'}</button>`
      : `<button class="btn sm ${S.trial ? '' : 'buy-keys'}" data-act="trial_start" data-id="${id}" ${S.trial ? 'disabled' : ''}>${confirm === 'trial_' + id ? 'Tap again: restart now' : 'Start (restarts the run)'}</button>`;
    return `<div class="trow${done ? ' done' : ''}${run ? ' run' : ''}">
      <div><b>${esc(T.name)}</b> <span class="small mute">· overwrite ${T.goal}</span><div class="small">${esc(T.rule_text)}</div><div class="small" style="color:var(--good)">Reward: ${esc(T.reward_text)} (+3 Commendations)</div></div>
      <div class="trow-b">${btn}</div>
    </div>`;
  }).join('');
  return `<div class="card s-keys">${head('trial', 'Trials · restricted runs, permanent rewards', `${Object.keys(S.trialsDone || {}).length}/${SNS.TRIAL_ORDER.length} cleared`)}
    <div class="small mute" style="margin-bottom:6px">Starting a trial rolls the campaign back (you still get any Doctrine Points it is worth) with the handicap active. Overwrite enough STATIC bases to clear it; the handicap lifts and the reward is yours for good.</div>${rows}</div>`;
}
// 6. Command: Firmware Rollback (with milestones and the next run's firmware), Doctrine and Overclock
function sCommand(c) {
  const th = S.thermal.day === dayKey() ? S.thermal.used : 0;
  const gain = SNS.dpGain(S);
  const next = SNS.BUILDS[S._nextBuild] ? S._nextBuild : (S.build || 'baseline');
  const rb = S.rollbacks || 0;
  const showFirmware = gain > 0 || rb > 0 || S.dp > 0;
  const fw = Object.entries(SNS.BUILDS).map(([id, B]) => `<div class="fwopt ${next === id ? 'on' : ''}" data-act="fw_pick" data-id="${id}">
      ${tok(BUILD_KIND[id] || 'cyan', 'sm')}<div><b class="small">${esc(B.name)}${S.build === id ? ' <span class="chip">this run</span>' : ''}</b><div class="small mute">${esc(B.desc)}</div></div>
    </div>`).join('');
  const ms = SNS.ROLLBACK_MILESTONES.map(m => `<div class="mstone ${rb >= m.n ? 'on' : ''}"><b>${rb >= m.n ? '✓' : ''} #${m.n}</b><span>${esc(m.text)}</span></div>`).join('');
  return `<div class="scr-bar"><h2>${tok('dp')} Rollback · Firmware, Standing Order, Trials & Overclock</h2></div>
  <div class="scr-body">
    <div class="scr-main">
      ${standingOrderHtml('cmd') ? `<div class="card s-cyan so-card">${head('time', 'Standing Order', 'for long absences')}${caretStandingAside()}${standingOrderHtml('cmd')}</div>` : ''}
      <div class="grid2">
        <div class="card s-keys">
          ${head('dp', 'Firmware Rollback', rc('dp', fmt(S.dp) + ' DP'))}
          ${meter('dp', Math.min(1, SNS.nodeRecord(S) / SNS.ROLLBACK_MIN), SNS.nodeRecord(S) < SNS.ROLLBACK_MIN ? `Signal Nodes brought online ${SNS.nodeRecord(S)}/${SNS.ROLLBACK_MIN}` : `+${gain} DP ready`)}
          <div class="small mute" style="margin:6px 0">Next run firmware: <b style="color:var(--keys)">${esc(SNS.BUILDS[next].name)}</b>.</div>
          ${uiTipHtml('What carries over', 'Kept through Rollback: Doctrine, DP, Beryl, decoded Intercepts, Decode Charges, Workshop automation, Subroutines, Service Record, Commendations, Calibration Chambers, and Archive logs.')}
          ${(() => {
            // What the next run gets, so the reset reads as a gain rather than a loss
            const now = Math.round(SNS.ROLLBACK_PER * rb * 100), next = Math.round(SNS.ROLLBACK_PER * (rb + 1) * 100);
            const nextMs = SNS.ROLLBACK_MILESTONES.find(m => m.n === rb + 1);
            const nodes = SNS.nodeRecord(S), need = SNS.ROLLBACK_MIN;   // Kerros nodes plus Star Chart systems, this run's best
            return `<div class="card s-good" style="padding:8px 10px;margin:6px 0">
              <div class="small"><b>Next run gets</b></div>
              <div class="kv"><span>Permanent Alloy, Power and Data</span><b style="color:var(--good)">+${now}% → +${next}%</b></div>
              <div class="kv"><span>Doctrine Points to spend</span><b style="color:var(--good)">${gain ? '+' + gain : `${need - nodes} more node${need - nodes === 1 ? '' : 's'} first`}</b></div>
              ${nextMs ? `<div class="kv kv-wrap"><span>Milestone #${nextMs.n}</span><b style="color:var(--good)">${esc(nextMs.text)}</b></div>` : ''}
              <div class="small mute">Kerros holds ${SNS.KERROS_BASES} Signal Nodes; each Star Chart system you take is one more. Every node past ${need} adds more DP.</div>
            </div>`;
          })()}
          <button class="btn ${gain ? 'buy-keys' : ''}" style="width:100%" data-act="rollback" ${gain ? '' : 'disabled'}>${confirm === 'rollback' ? 'Tap again to roll back' : `Roll back (+${gain} DP)`}</button>
        </div>
        ${rb ? `<div class="card s-keys">
          ${head('dp', 'Rollback milestones', `Rollback ${rb}`)}
          <div class="kv small"><span>Every Rollback</span><span style="color:var(--good)">+${Math.round(SNS.ROLLBACK_PER * 100)}% Alloy, Power, Data (now +${Math.round(SNS.ROLLBACK_PER * rb * 100)}%)</span></div>
          ${ms}
        </div>` : ''}
      </div>
      ${trialsCard()}
      ${showFirmware ? `<div class="card s-cyan">
        ${head('cyan', 'Firmware for the next run', 'one specialization per run')}
        <div class="grid2">${fw}</div>
      </div>
      ${upLink('doctrine')}
      ` : ''}
      <div class="card s-keys">
        ${head('keys', 'Overclock · jump ahead in time', rc('keys', fmt(S.res.keys) + ' Beryl'))}
        ${meter('keys', th / SNS.THERMAL_LIMIT, `Thermal Load today: ${th}/${SNS.THERMAL_LIMIT}h`)}
        <div class="small mute" style="margin-top:6px">Passive Beryl payouts require elapsed time.</div>
        <div class="row" style="margin-top:8px">${Object.entries(SNS.OVERCLOCK).map(([hrs, k]) => `<button class="btn ${S.res.keys >= k && th + +hrs <= SNS.THERMAL_LIMIT ? 'buy-keys' : ''}" data-act="overclock" data-h="${hrs}" ${S.res.keys >= k && th + +hrs <= SNS.THERMAL_LIMIT ? '' : 'disabled'}>+${hrs}h <span class="cost">${rc('keys', k)}</span></button>`).join('')}</div>
      </div>
    </div>
    <div class="scr-side">
      <div class="card s-mast">${head('mast', 'Recovered memory', `${S.lore.length}/${SNS.LORE.length}`)}${S.lore.slice(-3).reverse().map(id => { const L = SNS.LORE.find(x => x.id === id); return L ? `<div class="lore"><b>${esc(L.title)}</b><p>${esc(L.text)}</p></div>` : ''; }).join('')}</div>
    </div>
  </div>`;
}

// 8. Star Chart: the Meridian Cluster. Eleven systems on lanes and three factions, each with a relation, a treaty ladder,
// an envoy post, one request and one planned move (intent) at a time. The side panel has two tabs: System and Faction.
GLYPH.envoy = '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="M3.5 6.5h17v11h-17zM3.5 7l8.5 6.5L20.5 7"/>';
// The Star Chart's view (7 Dec 2026, endless frontier): the map spans GAL_W units of x from galVx (the Cluster's view
// starts at GAL_VX0) and pages on past the rim, as far as GAL_SCAN columns beyond the deepest lien SIGNAL holds. Only
// what is in the window is drawn, however long the frontier gets.
const GAL_W = 26, GAL_VX0 = -11, GAL_SCAN = 4, GAL_STEP = 12;
let galVx = GAL_VX0, galVz = 0;
const GAL_X = x => 8 + (x - galVx) / GAL_W * 80, GAL_Y = z => 10 + (z - galVz + 10) / 18 * 78;
const GAL_KIND = { home: 'Homeworld', frontier: 'Frontier', holdout: 'Holdout', anomaly: 'Anomaly', minor: 'Outer world', capital: 'Capital', lien: 'Lien' };
const galFrontOn = () => typeof SNS.frontierOpen === 'function' && SNS.frontierOpen(S);
const galDepth = () => typeof SNS.frontDepth === 'function' ? SNS.frontDepth(S) : 0;
const galColX = c => SNS.FRONTIER_TUNE.x0 + SNS.FRONTIER_TUNE.dx * c;
const galHorizon = () => galDepth() + GAL_SCAN;   // the last column the chart draws
const galVxMax = () => galFrontOn() ? Math.max(GAL_VX0, galColX(galHorizon()) + 2.5 - GAL_W) : GAL_VX0;
const galVxMin = () => galFrontOn() ? Math.min(GAL_VX0, galColX(-10 - galHorizon()) - 2.5) : GAL_VX0;
const galClampVx = v => Math.max(galVxMin(), Math.min(galVxMax(), v));
const galZEdge = () => galFrontOn() ? 6 * (galHorizon() + 2) : 0;
const galClampVz = v => Math.max(-galZEdge(), Math.min(galZEdge(), v));
// the Frontier button: the furthest system SIGNAL holds, a little off centre toward open space (none yet: the east edge)
function galFrontAt() {
  const W = SNS.ensureGalaxy(S).worlds;
  let far = null;
  for (const id in W) { const w = W[id]; if (w.owned && w.kind === 'lien' && (!far || w.col > far.col)) far = w; }
  return far ? { x: galClampVx(far.x - GAL_W / 2), z: galClampVz(far.z) } : { x: galClampVx(galColX(0) - 0.6 * GAL_W), z: 0 };
}
function galGo(front) { const at = front ? galFrontAt() : { x: GAL_VX0, z: 0 }; galVx = at.x; galVz = at.z; }
// Ruling 324-F: the chart pans and zooms like the globe. The view is a scale and a shift (as fractions of the map box)
// on one layer that holds the lanes, halos and worlds, so what is drawn and what is clicked can never drift apart.
const GAL_KMIN = 0.55, GAL_KMAX = 2.2;
const galFit = () => (typeof matchMedia === 'function' && matchMedia('(max-width:600px)').matches)
  ? { k: 0.86, x: 0.07, y: 0.12 } : { k: 1, x: 0, y: 0 };   // a phone opens a little smaller, below the controls
let galView = null;
const galV = () => galView || (galView = galFit());
const galXAt = sx => galVx + ((sx - galV().x) / galV().k * 100 - 8) / 80 * GAL_W;   // the world x under a screen fraction
const galZAt = sy => galVz + ((sy - galV().y) / galV().k * 100 - 10) / 78 * 18 - 10;   // and the world z
// the world rectangle on screen
const galRect = () => ({ x0: Math.min(galVx - 1.5, galXAt(0) - 2), x1: Math.max(galVx + GAL_W + 1.5, galXAt(1) + 2), z0: Math.min(galVz - 11.5, galZAt(0) - 2), z1: Math.max(galVz + 9.5, galZAt(1) + 2) });
const galShows = w => { const R = galRect(); return w.x >= R.x0 && w.x <= R.x1 && w.z >= R.z0 && w.z <= R.z1; };
// the view's centre stays between the outermost systems, so every one can be centred and the chart can't be lost
function galClampView() {
  const v = galV(), G = SNS.ensureGalaxy(S), ws = SNS.GALAXY_TEMPLATES.map(T => G.worlds[T.id]).filter(Boolean);
  const on = galFrontOn(), xs = ws.map(w => GAL_X(w.x)).concat(on ? [GAL_X(galColX(galHorizon())), GAL_X(galColX(-10 - galHorizon()))] : []);
  const ys = ws.map(w => GAL_Y(w.z)).concat(on ? [GAL_Y(galZEdge()), GAL_Y(-galZEdge())] : []);
  v.k = Math.max(GAL_KMIN, Math.min(GAL_KMAX, v.k));
  const hold = (t, lo, hi) => { const c = Math.max(lo, Math.min(hi, (0.5 - t) / v.k * 100)); return 0.5 - c / 100 * v.k; };
  v.x = hold(v.x, Math.min(50, ...xs), Math.max(50, ...xs));
  v.y = hold(v.y, Math.min(50, ...ys), Math.max(50, ...ys));
}
const galStyle = () => { const v = galV(); return `transform:translate(${(v.x * 100).toFixed(3)}%,${(v.y * 100).toFixed(3)}%) scale(${v.k.toFixed(4)});--gk:${Math.max(1, Math.min(1.35, 1 / v.k)).toFixed(3)}`; };
function galPaint() { const el = document.querySelector('.gal-world'); if (el) el.setAttribute('style', galStyle()); }
// zoom about a point given as fractions of the map box
function galZoomAt(mult, sx, sy) {
  const v = galV(), k = Math.max(GAL_KMIN, Math.min(GAL_KMAX, v.k * mult)), m = k / v.k;
  v.x = sx - (sx - v.x) * m; v.y = sy - (sy - v.y) * m; v.k = k;
  galClampView(); galPaint();
}
// bring a system into view when it is picked from somewhere else (a route button, a notice, a raid's end)
function galFocus(id) {
  const w = typeof SNS.galaxyWorld === 'function' ? SNS.galaxyWorld(S, id) : null;
  galVx = galClampVx(galVx); galVz = galClampVz(galVz);
  if (!w) return;
  const v = galV(), seen = () => { const sx = GAL_X(w.x) / 100 * v.k + v.x, sy = GAL_Y(w.z) / 100 * v.k + v.y; return sx > 0.04 && sx < 0.96 && sy > 0.04 && sy < 0.96; };
  if (seen()) return;   // already on screen: a click must not move the chart under the finger
  galView = galFit();
  if (!(w.x >= galVx + 1 && w.x <= galVx + GAL_W - 1)) galVx = galClampVx(w.x - GAL_W / 2);
  if (!(w.z >= galVz - 9 && w.z <= galVz + 7)) galVz = galClampVz(w.z);
  const f = galV(), sx = GAL_X(w.x) / 100 * f.k + f.x, sy = GAL_Y(w.z) / 100 * f.k + f.y;
  if (!(sx > 0.04 && sx < 0.96 && sy > 0.04 && sy < 0.96)) { f.x = 0.5 - GAL_X(w.x) / 100 * f.k; f.y = 0.5 - GAL_Y(w.z) / 100 * f.k; }
}
// The systems in the window: the Cluster's, then the frontier's columns (generated on the fly, never all of them)
function galVisible(G) {
  const out = [];
  galVx = galClampVx(galVx); galVz = galClampVz(galVz);
  for (const T of SNS.GALAXY_TEMPLATES) { const x = G.worlds[T.id]; if (x && galShows(x)) out.push(x); }
  if (galFrontOn()) {
    const R = galRect();
    for (const x of SNS.frontArea(S, R.x0, R.x1, R.z0, R.z1, galHorizon())) if (x && galShows(x)) out.push(x);
  }
  return out;
}
const FACTION_META_FALLBACK = {
  mycelia: { id: 'mycelia', name: 'Mycelia Brood', short: 'Brood', color: '#22c55e', philosophy: 'The colony is one body' },
  archon:  { id: 'archon',  name: 'Solari Synod',  short: 'Synod', color: '#fbbf24', philosophy: 'The colony must never change' },
  abyssal: { id: 'abyssal', name: 'Abyssal Choir', short: 'Choir', color: '#06b6d4', philosophy: 'Listen beneath the tide', relicOnly: true },
  vex:     { id: 'vex',     name: 'Vex Swarm',     short: 'Vex',   color: '#f97316', philosophy: 'Consume, molt, advance', unallyable: true },
  null:    { id: 'null',    name: 'The Null',      short: 'Null',  color: '#c084fc', philosophy: 'Only the directive remains', unallyable: true },
};
const GAL_FACTION_ORDER = ['mycelia', 'archon', 'abyssal', 'vex', 'null'];
const galFac = fid => (SNS.FACTIONS && SNS.FACTIONS[fid]) || FACTION_META_FALLBACK[fid] || { id: fid, name: String(fid || ''), color: '#94a3b8', philosophy: '' };
const galShortName = fid => (SNS.FACTION_SHORT && SNS.FACTION_SHORT[fid]) || (FACTION_META_FALLBACK[fid] && FACTION_META_FALLBACK[fid].short) || galFac(fid).name || String(fid || '');
const galFacColor = fid => galFac(fid).color || '#94a3b8';
const isUnallyable = fid => fid === 'vex' || fid === 'null' || !!(SNS.FACTIONS && SNS.FACTIONS[fid] && SNS.FACTIONS[fid].unallyable) || !!(SNS.DIPLO_TUNE && SNS.DIPLO_TUNE.unallyable && SNS.DIPLO_TUNE.unallyable[fid]);
const isRelicDiplo = fid => fid === 'abyssal' || !!(SNS.FACTIONS && SNS.FACTIONS[fid] && SNS.FACTIONS[fid].relicOnly) || !!(SNS.DIPLO_TUNE && SNS.DIPLO_TUNE.relicOnly && SNS.DIPLO_TUNE.relicOnly[fid]);
const isWorldIsolated = id => typeof SNS.isWorldIsolated === 'function' ? !!SNS.isWorldIsolated(S, id) : false;
function galAllFids(G) {
  const seen = new Set(), out = [];
  const add = f => { if (f && f !== 'static' && f !== 'signal' && f !== 'none' && !seen.has(f)) { seen.add(f); out.push(f); } };
  const emps = G && G.empires ? G.empires : {};
  const worlds = G && G.worlds ? Object.values(G.worlds) : [];
  for (const f of GAL_FACTION_ORDER) {
    if (emps[f] || (SNS.FACTIONS && SNS.FACTIONS[f]) || (SNS.DIPLO_FIDS && SNS.DIPLO_FIDS.includes(f)) || worlds.some(w => w.faction === f)) add(f);
  }
  for (const f of (SNS.ALL_FIDS || SNS.DIPLO_FIDS || [])) add(f);
  for (const f of Object.keys(emps)) add(f);
  return out;
}
function galEmpire(G, fid) {
  return (G && G.empires && G.empires[fid]) || { rel: isUnallyable(fid) ? -100 : 0, treaty: 0, pastTreaty: 0, met: true, broken: false, hist: [], req: null, intent: null };
}
const GAL_AGENDA = {
  mycelia: 'Grows: blooms into unclaimed systems next to its own.',
  archon:  'Preserves: seals unsurveyed systems next to its own.',
  abyssal: 'Resonates: answers only to Anomalies, Lore Decodes, and spared living worlds.',
  vex:     'Infests: pushes chitin border swarms across adjacent lanes until contained.',
  null:    'Silences: pushes signal bleeds across held worlds until contained.',
};
const FACTION_RIVALS_FALLBACK = {
  mycelia: { archon: 6, vex: 10 },
  archon:  { mycelia: 6, null: 12 },
  abyssal: { vex: 10, null: 12 },
  vex:     { mycelia: 10, abyssal: 10 },
  null:    { archon: 12, abyssal: 12 },
};
function galRivalsHtml(fid) {
  const raw = (SNS.DIPLO_TUNE && SNS.DIPLO_TUNE.rivals && SNS.DIPLO_TUNE.rivals[fid]) || FACTION_RIVALS_FALLBACK[fid] || {};
  const entries = Array.isArray(raw) ? raw.map(r => [r, 0]) : Object.entries(raw);
  const fids = entries.map(([r]) => r).filter(r => r && r !== fid);
  if (!fids.length) return '';
  return `<div class="rival-row"><b>Rivals:</b>${fids.map(r => `<span class="rival-chip" style="--rc:${galFacColor(r)}">${esc(galFac(r).name)}</span>`).join('')}</div>`;
}
const WORLD_SPEC_FALLBACK = [
  { id: 'bastion',     name: 'Fortress Bastion', icon: 'garrison', desc: 'Blocks Vex/Null · +15% adj. armor', color: '#f97316' },
  { id: 'observatory', name: 'Observatory',      icon: 'recon',    desc: 'Harvests Isotopes · +10% research', color: '#38bdf8' },
  { id: 'dock',        name: 'Staging Dock',     icon: 'drone',    desc: '−35% Launch Power · faster prep',   color: '#34d399' },
];
function galWorldSpecs() {
  if (SNS.WORLD_SPECS && typeof SNS.WORLD_SPECS === 'object') {
    const src = Array.isArray(SNS.WORLD_SPECS) ? SNS.WORLD_SPECS : Object.entries(SNS.WORLD_SPECS).map(([id, v]) => Object.assign({ id }, v));
    if (src.length) {
      return src.map((s, idx) => {
        const fb = WORLD_SPEC_FALLBACK.find(x => x.id === s.id || (s.id === 'fortress' && x.id === 'bastion') || (s.id === 'staging' && x.id === 'dock')) || WORLD_SPEC_FALLBACK[idx % WORLD_SPEC_FALLBACK.length];
        return { id: s.id, name: s.name || fb.name, icon: s.icon || fb.icon, desc: s.short || s.desc || fb.desc, color: s.color || fb.color };
      });
    }
  }
  return WORLD_SPEC_FALLBACK;
}
function galWorldSpecHtml(w) {
  if (!w || !w.owned || w.id === 'kerros' || w.landing) return '';
  const cur = w.spec || w.worldSpec || null;
  const specs = galWorldSpecs();
  const btns = specs.map(sp => {
    const on = cur === sp.id;
    const cost = typeof SNS.worldSpecCost === 'function' ? SNS.worldSpecCost(S, w.id, sp.id) : null;
    const need = !on && cost ? galNeed(cost) : '';
    const costHtml = !on && cost && Object.values(cost).some(v => v) ? `<span class="cost">${costStr(cost)}</span>` : '';
    return `<button class="spec-opt${on ? ' on' : ''}" data-act="world_spec" data-id="${esc(w.id)}" data-spec="${esc(sp.id)}" style="--sc:${sp.color}" aria-pressed="${on}"${need ? ' disabled' : ''}>
      <span class="spec-top">${ico(sp.icon)}<b>${esc(sp.name)}</b>${on ? '<span class="chip gd">Active</span>' : costHtml}</span>
      <small>${esc(sp.desc)}</small>
    </button>`;
  }).join('');
  return `<div class="spec-picker"><div class="spec-picker-head"><span>World Specialization</span><span>${cur ? 'Active' : 'Choose 1'}</span></div>${btns}</div>`;
}
function galIsolatedPillHtml(w, compact) {
  if (!w || !isWorldIsolated(w.id)) return '';
  return `<div class="iso-pill">${ico('threat')}<b>ISOLATED (−20% HP)</b>${compact ? '' : '<span>Supply line severed from capital</span>'}</div>`;
}
function galContainmentOps(G, fid) {
  const ops = [], seen = new Set();
  const pushOp = (worldId, kind, label, timerKey, leftSec) => {
    const k = `${worldId || ''}:${kind}`;
    if (seen.has(k)) return;
    seen.add(k);
    const w = worldId ? (G.worlds[worldId] || (typeof SNS.galaxyWorld === 'function' ? SNS.galaxyWorld(S, worldId) : null)) : null;
    ops.push({ worldId, w, kind, label, timerKey, leftSec });
  };
  if (typeof SNS.getContainmentOps === 'function') {
    for (const op of (SNS.getContainmentOps(S, fid) || [])) {
      pushOp(op.worldId || op.target || op.id, op.kind || (fid === 'vex' ? 'infest' : 'bleed'), op.label || op.title || (fid === 'vex' ? 'Vex Border Infestation' : 'Null Signal Bleed'), op.timerKey || null, op.left || null);
    }
  }
  const rawList = (G.containmentOps || []).concat(fid === 'vex' ? (G.infestations || []) : (G.bleeds || []));
  for (const op of rawList) {
    if (!op || (op.faction && op.faction !== fid)) continue;
    pushOp(op.worldId || op.target || op.id, op.kind || (fid === 'vex' ? 'infest' : 'bleed'), op.label || (fid === 'vex' ? 'Border Infestation' : 'Signal Bleed'), null, op.left || null);
  }
  for (const w of Object.values(G.worlds || {})) {
    if (fid === 'vex' && (w.infested || w.vexInfest || w.containment === 'vex')) pushOp(w.id, 'infest', `Border Infestation · ${w.name}`, null, w.infestLeft || null);
    if (fid === 'null' && (w.bleeding || w.nullBleed || w.dark > 0 || w.containment === 'null')) pushOp(w.id, 'bleed', `Signal Bleed · ${w.name}`, w.dark > 0 ? `dark:${w.id}` : null, w.dark || w.bleedLeft || null);
  }
  const E = galEmpire(G, fid);
  if (E && !E.broken && E.intent && E.intent.target) {
    const tw = G.worlds[E.intent.target];
    pushOp(E.intent.target, fid === 'vex' ? 'infest' : 'bleed', `${fid === 'vex' ? 'Vex Incursion' : 'Null Signal Bleed'} · ${tw ? tw.name : E.intent.target}`, `intent:${fid}`, galTimer('intent:' + fid));
  }
  // Fallback: reachable enemy systems held by this un-allyable faction can be targeted directly for containment
  if (!ops.length) {
    for (const w of Object.values(G.worlds || {})) {
      if (!w.owned && w.faction === fid && SNS.inJumpRange(S, w.id)) {
        pushOp(w.id, 'strike', `${w.kind === 'capital' ? 'Capital Strike' : 'Border Containment'} · ${w.name}`, null, null);
      }
    }
  }
  return ops;
}
const galShort = n => n.replace(/^The /, '').split(' ')[0];
const galCap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
const galWhy = b => b ? `<div class="why">${esc(String(b).replace(/\.$/, ''))}</div>` : '';
// A reason that ends in a countdown ("... in 12:00") keeps ticking through data-gtimer
function galWhyT(b, key) {
  const m = b && key && /^(.*\bin )(\d+:\d\d)\.?$/.exec(b);
  return m ? `<div class="why">${esc(m[1])}<span data-gtimer="${key}">${m[2]}</span></div>` : galWhy(b);
}
const galNeed = cost => cost && !SNS.canAfford(S, cost) ? 'Need ' + Object.entries(cost).filter(([k, v]) => v > (S.res[k] || 0)).map(([k, v]) => `${fmt(v)} ${RES_NAME[k] || k}`).join(' and ') : '';
function galBtn(cls, act, attrs, label, block, cost, tkey) {
  const c = cost && Object.values(cost).some(v => v) ? ` <span class="cost">${costStr(cost)}</span>` : '';
  return `<button class="btn ${cls}" data-act="${act}" ${attrs}${block ? ' disabled' : ''}>${label}${c}</button>${galWhyT(block, tkey)}`;
}
function galAgo(t) {
  const d = S.t - t;
  return !(d >= 0) ? '' : d < 60 ? 'now' : d < 3600 ? Math.floor(d / 60) + 'm ago' : Math.floor(d / 3600) + 'h ago';
}
// Seconds left on a Star Chart countdown, for the live readouts
function galTimer(key) {
  const G = S && S.galaxy;
  if (!G) return 0;
  const [k, id] = key.split(':'), E = id && G.empires ? G.empires[id] : null;
  if (k === 'intent') {
    const I = E && E.intent;
    if (!I) return 0;
    return I.left / (I.kind === 'hush' && G.worlds.hush && G.worlds.hush.owned ? SNS.DIPLO_TUNE.hushSlow : 1);
  }
  if (k === 'req') return E && E.req && E.req.until != null ? E.req.until : 0;
  if (k === 'envoy') { const e = (G.envoys || []).find(x => x.at === id); return e ? e.cd : 0; }
  if (k === 'elockf') { const e = (G.envoys || []).find(x => x.at === id); return e ? e.lock || 0 : 0; }
  if (k === 'elock') { const free = (G.envoys || []).filter(x => !x.at); return free.length ? Math.min(...free.map(x => x.lock || 0)) : 0; }
  if (k === 'gift') return E ? E.giftCd : 0;
  if (k === 'survey') return G.survey ? G.survey.left : 0;
  if (k === 'dark') return G.worlds[id] ? G.worlds[id].dark : 0;
  if (k === 'land') return G.worlds[id] && G.worlds[id].landing ? G.worlds[id].landing.left : 0;
  if (k === 'repo') return G.repo && G.repo.at ? Math.max(0, G.repo.left || 0) : 0;
  return 0;
}
// The Star Chart tab lights when a met faction is waiting on you: a request to accept, a treaty to sign, or a move on your space
function galAlert() {
  if (!SNS.galaxyOpen(S)) return false;
  const G = SNS.ensureGalaxy(S);
  if (G.repo && G.repo.at) return true;   // a repossession notice is running
  return galAllFids(G).some(f => {
    const E = galEmpire(G, f);
    if (!E || E.broken) return false;
    if (isUnallyable(f)) return galContainmentOps(G, f).some(op => op.kind === 'infest' || op.kind === 'bleed') || (E.intent && SNS.intentHitsYou(S, f));
    return E.treaty < 3 && ((E.met && E.req && !E.req.accepted) || (E.intent && SNS.intentHitsYou(S, f)) || (E.met && !SNS.treatyBlock(S, f)));
  });
}
const galRelText = (fid, E) => `${Math.floor(E.rel)} · ${SNS.relationBand(E.rel)} · cap ${SNS.relationCap(S, fid)}`;
function galRelBar(fid, E) {
  const cap = SNS.relationCap(S, fid), r = Math.floor(E.rel);
  return `<div class="meter ${r >= 25 ? 'good' : r < 0 ? 'threat' : 'cyan'} relbar"><i data-bar="rel_${fid}" style="width:${((E.rel + 100) / 2).toFixed(2)}%"></i><b class="capmk" style="left:${(cap + 100) / 2}%" title="Relation cap ${cap}"></b><div class="meter-txt" data-bartxt="rel_${fid}">${galRelText(fid, E)}</div></div>`;
}
function galTreatyNext(fid, E) {
  const T = SNS.DIPLO_TUNE, step = E.treaty + 1;
  if (step === 1) return `trade routes to their worlds, their lanes count for jump range, +${T.tradePerH} relation an hour, cap ${T.caps[1]}.`;
  if (step === 2) return `${(SNS.ACCORD_PERK && SNS.ACCORD_PERK[fid]) || 'their faction perk'}, their relic${S.galaxy.envoys.length < T.envoysAfterAccord ? ', a second envoy' : ''}, cap ${T.caps[2]}. They stop moving on systems in your range.`;
  return 'their worlds join you and count fully in the Cluster bonus.';
}
// A planned move: who, where, when, the counter, and the answers you can give (compact = on the System tab)
function galIntent(fid, E, compact) {
  const G = S.galaxy, I = E && E.intent, T = SNS.DIPLO_TUNE, sh = galShortName(fid);
  if (!I) return compact ? '' : `<div class="small mute">No move planned.${fid === 'null' && E && E.rel >= 0 ? ' The Null only move against you while relation is below 0.' : ''}</div>`;
  const w = G.worlds[I.target], IN = SNS.INTENTS[I.kind], hits = SNS.intentHitsYou(S, fid);
  const free = !!w && !w.owned && w.faction === 'none';
  let h = `<div class="gstat ${hits ? 'bad' : 'warn'}">${ico(hits ? 'threat' : 'time')}<span>The ${sh} plan to ${IN.verb} <b>${esc(w ? w.name : '?')}</b> in <b data-gtimer="intent:${fid}">${fmtT(galTimer('intent:' + fid))}</b>. ${I.kind === 'hush' ? `It would pay nothing for ${Math.round(T.hushDark / 60)} minutes.` : 'It would become their space.'}</span></div><div class="why">Counter: ${esc(IN.counter)}</div>`;
  const btns = [], whys = [];
  const add = (act, label, block) => { btns.push(`<button class="btn sm" data-act="${act}" data-f="${fid}"${block ? ' disabled' : ''}>${label}</button>`); if (block) whys.push(`${label.replace(/ \(.*$/, '')}: ${String(block).replace(/\.$/, '')}`); };
  if (free) {
    add('intent_allow', `Allow (+${T.allowRel})`, SNS.answerBlock(S, fid, 'allow'));
    add('intent_deny', `Deny (${T.denyRel})`, SNS.answerBlock(S, fid, 'deny'));
  }
  if (IN.wait) add('intent_wait', `Ask them to wait (${T.waitRel})`, SNS.waitBlock(S, fid));
  if (!compact && w) btns.push(`<button class="btn sm ghost" data-act="sel_galaxy_world" data-id="${w.id}" data-t="system">Show ${esc(galShort(w.name))}</button>`);
  if (btns.length) h += `<div class="btn-row">${btns.join('')}</div>${whys.map(galWhy).join('')}`;
  return h;
}
function galRequest(fid, E) {
  const q = E.req, T = SNS.DIPLO_TUNE;
  if (!E.met) return `<div class="small mute">Not in contact yet. Post an envoy${isRelicDiplo(fid) || isUnallyable(fid) ? '' : ' or send a gift'} to open talks; their first request follows a few minutes later.</div>`;
  if (!q) return `<div class="small mute">Nothing asked right now. ${SNS.envoyRate(S, fid) > 0 ? 'With your envoy there they ask twice as often.' : 'An envoy makes them ask more often.'}</div>`;
  const deliver = SNS.REQ_DELIVER.filter(k => k in q.need && (q.prog[k] || 0) < q.need[k]);
  const canGive = deliver.some(k => SNS.diploStock(S, k) >= 1);
  const rows = Object.keys(q.need).map(k => {
    const n = q.need[k], p = Math.min(n, q.prog[k] || 0), give = SNS.REQ_DELIVER.includes(k) && p < n;
    return `<div class="kv"><span>${esc(galCap1(RES_NAME[k] || SNS.REQ_UNIT[k] || k))}${give ? ` <span class="mute" data-have="${k}">(have ${fmt(SNS.diploStock(S, k))})</span>` : ''}</span><b>${fmt(p)} / ${fmt(n)}</b></div>`;
  }).join(q.any ? '<div class="small mute" style="text-align:center;line-height:1">or</div>' : '');
  const deeds = ['raids', 'rust', 'quiet', 'archive'].some(k => k in q.need);
  const cnt = [];
  if (deeds) cnt.push(`raid wins against Mk ${'archive' in q.need ? q.mk || SNS.archiveMk(S) : SNS.countingTier(S)} or higher, launched after you accept. Proving Grounds never count.`);
  // 6 Dec 2026 asks: Dome harvests (every bed's harvest, offline too) and Data spent starting research
  if ('harvest' in q.need) {
    const hr = typeof SNS.domeHarvestRate === 'function' ? SNS.domeHarvestRate(S) : 0, left = q.need.harvest - (q.prog.harvest || 0);
    const eta = hr > 0 ? left / hr : 0, etaTxt = eta >= 3600 ? `${+(eta / 3600).toFixed(1)} h` : `${Math.max(1, Math.round(eta / 60))} min`;
    cnt.push(`every Dome harvest after you accept, offline too.${left > 0 ? hr > 0 ? ` At your beds' pace that is about ${etaTxt}.` : ' Plant a bed to start.' : ''}`);
  }
  if ('study' in q.need) cnt.push('Data you spend starting research after you accept. Rushing does not count.');
  const counts = cnt.map(t => `<div class="why">Counts: ${t}</div>`).join('');
  const kind = q.renew ? 'Renewal' : q.bond ? 'Bond' : 'Request';
  const reward = `+${T.reqRel} relation${q.reward ? ' · ' + costStr(q.reward) : ''}${q.bond ? ' · opens the Accord' : ''}${q.renew ? ' · restores the treaty' : ''}`;
  const btns = [];
  if (!q.accepted) btns.push(`<button class="btn sm primary" data-act="req_accept" data-f="${fid}">Accept</button>`);
  if (deliver.length) btns.push(`<button class="btn sm buy" data-act="req_give" data-f="${fid}"${canGive ? '' : ' disabled'}>Give</button>`);
  btns.push(`<button class="btn sm ghost" data-act="req_decline" data-f="${fid}">Decline (${T.declineRel})</button>`);
  return `<div class="row sp"><b>${esc(q.title)}</b><span class="chip ${q.bond || q.renew ? 'am' : 'cy'}">${kind}</span></div>
    <div class="small" style="margin:2px 0 4px">${esc(q.text)}</div>${rows}
    <div class="kv"><span>Reward</span><b>${reward}</b></div>
    <div class="small mute">${q.accepted ? 'Accepted' : 'Not accepted yet'}${q.until != null ? ` · <span data-gtimer="req:${fid}">${fmtT(q.until)}</span> left · if it runs out: ${T.expireRel} relation` : ' · no time limit'}</div>${counts}
    <div class="btn-row">${btns.join('')}</div>${deliver.length && !canGive ? galWhy(`Give: you have no ${deliver.map(k => RES_NAME[k] || k).join(' or ')} yet`) : ''}`;
}
function galFactionTab(fid) {
  const G = S.galaxy, E = galEmpire(G, fid), F = galFac(fid), T = SNS.DIPLO_TUNE, sh = galShortName(fid);
  const unally = isUnallyable(fid), relicOnly = isRelicDiplo(fid);
  const band = E.broken ? 'Broken' : unally ? 'UN-ALLYABLE' : E.treaty >= 3 ? 'Federated' : !E.met ? 'Not met' : SNS.relationBand(E.rel);
  const badgeCls = unally ? (fid === 'vex' ? 'unally-vex' : 'unally-null') : '';
  const sec = (title, body) => `<div class="gsub"><h4>${title}</h4>${body}</div>`;
  let h = `<div class="gfac" style="--fc:${F.color}">${head('sub', `<span style="color:${F.color}">${esc(F.name)}</span>`, `<span class="chip ${badgeCls}">${band}</span>`)}
    <div class="small mute" style="margin:-2px 0 4px"><b>${esc(F.philosophy)}.</b> ${esc(GAL_AGENDA[fid] || '')}</div>${galRivalsHtml(fid)}${factionIntelCardHtml(fid)}`;
  const hist = (E.hist || []).slice(0, 4).map(x => `<div><b class="${x.d >= 0 ? 'up' : 'dn'}">${x.d >= 0 ? '+' : ''}${x.d}</b>${esc(x.why)}</div>`).join('') || '<div class="mute">No changes yet.</div>';
  if (E.broken) return h + `<div class="gstat">${ico('lock')}<span>Broken. Nobody is left to talk to, and nobody ever will be. Their relic is yours.</span></div>${sec('Last changes', `<div class="ghist">${hist}</div>`)}</div>`;
  // Ruling 251-2: Un-Allyable Species (Vex Swarm & The Null) — ZERO gift/treaty/alliance buttons, Containment Ops panel instead
  if (unally) {
    const ops = galContainmentOps(G, fid);
    const kindLabel = fid === 'vex' ? 'Vex Border Infestations' : 'Null Signal Bleeds';
    const emptyMsg = fid === 'vex'
      ? 'No active Vex border infestations right now. Specialize border worlds as Fortress Bastions to block adjacent pressure.'
      : 'No active Null signal bleeds right now. Specialize border worlds as Fortress Bastions to shield adjacent worlds.';
    const opRows = ops.length ? ops.map(op => {
      const canLaunch = op.worldId ? !SNS.raidSystemBlock(S, op.worldId) : true;
      const blockMsg = op.worldId ? SNS.raidSystemBlock(S, op.worldId) : '';
      const timerTxt = op.timerKey ? `<span class="small mute" data-gtimer="${esc(op.timerKey)}">${fmtT(galTimer(op.timerKey))}</span>`
        : op.leftSec > 0 ? `<span class="small mute">${fmtT(op.leftSec)}</span>` : '';
      return `<div class="containment-op">
        <div class="containment-op-top"><span>${esc(op.label)}</span>${timerTxt}</div>
        <button class="btn sm danger" data-act="containment_raid" data-id="${esc(op.worldId || '')}" data-f="${esc(fid)}"${canLaunch ? '' : ' disabled'}>${ico('strike')} Launch Containment</button>
        ${blockMsg ? galWhy(blockMsg) : ''}
      </div>`;
    }).join('') : `<div class="small mute">${emptyMsg}</div>`;
    h += `<div class="containment-card" style="--fc:${F.color}">
      <div class="row sp"><b>${ico('threat')} Containment Ops · ${kindLabel}</b><span class="chip ${badgeCls}">${ops.length ? `${ops.length} Active` : 'Clear'}</span></div>
      ${opRows}
    </div>`;
    return h + sec('Last changes', `<div class="ghist">${hist}</div>`) + '</div>';
  }
  const ladder = `<div class="tladder">${SNS.TREATIES.map((n, i) => `<span class="${i <= E.treaty ? 'on' : i <= (E.pastTreaty || 0) ? 'dormant' : ''}">${i === 2 ? ((SNS.ACCORD_NAME && SNS.ACCORD_NAME[fid]) || sh) + ' Accord' : n}</span>`).join('<i>›</i>')}</div>`;
  h += galRelBar(fid, E) + ladder;
  if (E.treaty >= 3) return h + `<div class="small">Federated: their worlds are yours, and their envoy post is closed.</div>${sec('Last changes', `<div class="ghist">${hist}</div>`)}</div>`;
  // Treaty: the next step, what it gives, why it is not signable yet, and what it costs with their rivals
  const nm = E.treaty === 1 ? `${(SNS.ACCORD_NAME && SNS.ACCORD_NAME[fid]) || sh} Accord` : SNS.TREATIES[E.treaty + 1];
  const riv = Object.entries((T.rivals && T.rivals[fid]) || {}).filter(([r]) => G.empires[r] && !G.empires[r].broken && G.empires[r].treaty < 3).map(([r, n]) => `${galShortName(r)} −${n}`).join(', ');
  let treaty = SNS.renewDue(E) ? `<div class="gstat warn">${ico('time')}<span>Your ${E.pastTreaty === 3 ? 'Federation' : E.pastTreaty === 2 ? ((SNS.ACCORD_NAME && SNS.ACCORD_NAME[fid]) || sh) + ' Accord' : 'Trade Pact'} has been dormant since the Rollback. Do their Renewal request to restore it.</span></div>` : '';
  treaty += `<div class="small"><b>${esc(nm)}:</b> ${esc(galTreatyNext(fid, E))}</div>` + galBtn(E.treaty === 2 ? 'buy-keys' : 'buy', 'sign_treaty', `data-f="${fid}"`, `Sign the ${esc(nm)}`, SNS.treatyBlock(S, fid)) + (riv ? `<div class="why">Signing costs relation with their rivals: ${riv}</div>` : '');
  h += treaty;
  // Envoy
  const env = G.envoys.find(e => e.at === fid), free = G.envoys.filter(e => !e.at).length;
  let envoy;
  if (env) {
    // 6 Dec 2026: the rules say why an envoy adds nothing (envoyStatus.reason), so an idle one never reads as working
    const es = typeof SNS.envoyStatus === 'function' ? SNS.envoyStatus(S, fid) : null;
    envoy = env.cd > 0 ? `<div class="small">On the way: starts work in <b data-gtimer="envoy:${fid}">${fmtT(env.cd)}</b>.</div>`
      : es && es.reason ? `<div class="small env-idle">${ico('time')}<span>Idle · <b>${esc(es.reason)}</b>.${es.atCap ? ` Relation is at the cap (${fmt(es.cap)}), so the envoy adds nothing until the cap rises.` : ''} They still ask for things more often.</span></div>`
      : `<div class="small">At work: <b>+${es ? es.rate : SNS.envoyRate(S, fid)}</b> relation an hour up to the cap${es ? ` (${Math.floor(es.rel)} of ${fmt(es.cap)})` : ''}, offline too, and they ask for things more often.</div>`;
    envoy += `<button class="btn sm ghost" data-act="envoy_recall" data-f="${fid}">Recall envoy</button>${env.lock > 0 ? `<div class="why">A recalled envoy can take a new post in <span data-gtimer="elockf:${fid}">${fmtT(env.lock)}</span></div>` : ''}`;
  } else {
    envoy = `<div class="small">${free} of ${G.envoys.length} envoy${G.envoys.length === 1 ? '' : 's'} free. One here raises relation by ${T.envoyPerH * ((T.envoyMul && T.envoyMul[fid]) || 1)} an hour, offline too.</div>`
      + galBtn('primary', 'envoy_assign', `data-f="${fid}"`, `${ico('envoy')} Post an envoy here`, SNS.envoyBlock(S, fid), null, 'elock');
  }
  // Ruling 251-2: Enigmatic Relic Diplomacy (Abyssal Choir) — hide Alloy/Power gifts, show Relic / Anomaly Standing
  const gift = relicOnly
    ? `<div class="diplo-relic-note"><span class="chip cy">Relic / Anomaly Standing</span><div class="small mute">Responds only to Anomalies, Lore Decodes &amp; sparing living worlds.</div></div>`
    : galBtn('', 'diplo_gift', `data-f="${fid}"`, `Send a gift (+${(T.gift && T.gift[fid]) || 10})`, SNS.giftBlock(S, fid), SNS.giftCost(S, fid), 'gift:' + fid);
  h += sec(relicOnly ? 'Envoy & Standing' : 'Envoy and gifts', envoy + gift);
  h += sec(E.req && E.req.renew ? 'Renewal' : E.req && E.req.bond ? 'Bond request' : 'Request', galRequest(fid, E));
  h += sec('Next move', galIntent(fid, E));
  h += sec('Last changes', `<div class="ghist">${hist}</div>`);
  return h + '</div>';
}
// ---- The System tab (7 Dec 2026, Star Chart overhaul; owner: "unintuitive and unresponsive, like having to click certain
// things before they actually work"). Top to bottom: who holds the system, the one thing to do next (galPrimary; a phone
// also shows it right under the map), what holding it pays, how it falls and the fight, its faction, then the rest. A step
// that has to come first is named on the button's own line.
const GAL_HOW = { home: 'SIGNAL', claim: 'Claimed', colony: 'Colony', overwrite: 'Overwritten', raze: 'Colonised' };
const GAL_HOW_TXT = { home: "SIGNAL's homeworld.", claim: 'Claimed by SIGNAL.', colony: 'A SIGNAL colony, landed with a Colony Pack.', overwrite: "Overwritten: its works run SIGNAL's code now.", raze: 'Colonised by SIGNAL after its heart fell.' };
const galFid = w => !w.owned && w.faction !== 'signal' && w.faction !== 'none' && ((SNS.FACTIONS && SNS.FACTIONS[w.faction]) || FACTION_META_FALLBACK[w.faction]) ? w.faction : null;
const galFacName = f => galFac(f).name.replace(/^The /, '');
const galMk = () => typeof SNS.galaxyMk === 'function' ? SNS.galaxyMk(S) : 6;
// every target's Mk after one more system taken by force (the gentle endless climb: SNS.galaxyMkAt)
const galMkNext = () => typeof SNS.galaxyMkAt === 'function' && typeof SNS.forcedTakes === 'function' ? Math.max(galMk(), SNS.galaxyMkAt(SNS.forcedTakes(S) + 1)) : galMk();
// a lien's squatters (a repossessed lien is STATIC's again)
const galSplinter = w => w && w.kind === 'lien' && w.splinter && !w.repo && ((SNS.FACTIONS && SNS.FACTIONS[w.splinter]) || FACTION_META_FALLBACK[w.splinter]) ? w.splinter : null;
const galChip = w => `${w.kind === 'lien' ? `Lien · depth ${w.col + 1}` : GAL_KIND[w.kind] || w.kind} · ${galFid(w) ? 'Mk ' + galMk() : 'Lv.' + (w.tScore || 0)}`;
const galChipCls = w => w.owned ? 'gd' : galFid(w) ? 'red' : 'pu';
function galTakenTxt(w) {
  if (!w.owned) return '';
  if (w.fed) return `Joined SIGNAL with the ${SNS.FACTION_SHORT[w.fed] || w.fed} Federation.`;
  return GAL_HOW_TXT[w.taken] || 'Held by SIGNAL.';
}
function galWho(w) {
  const fid = galFid(w), E = fid && S.galaxy.empires[fid];
  if (w.landing) return `${SNS.FACTIONS[w.landing.from] ? `The ${galFacName(w.landing.from)} lost it` : 'Its heart fell'}: SIGNAL's colony ships are coming down.`;
  if (w.owned) return galTakenTxt(w);
  if (w.kind === 'lien') {
    const sp = galSplinter(w);
    return sp ? `A Receivership lien. A ${galFacName(sp)} splinter group squats on it.` : w.repo ? 'Repossessed: STATIC enforcers hold it for the Receivership again.' : 'A Receivership lien: STATIC enforcers hold it for the Receivership.';
  }
  if (fid === 'static') return 'Held by STATIC: a holdout of the machine that runs Kerros.';
  if (fid) return `Held by the ${galFacName(fid)}${E && E.broken ? ', leaderless since their capital fell' : E && E.treaty ? ` · ${SNS.TREATIES[E.treaty]}` : ''}.`;
  return w.surveyed ? 'Nobody holds it.' : 'Nobody holds it. Not surveyed yet.';
}
// An out-of-range system: the nearest system in jump range on the lanes towards it, then the route on from there
// (every route from the nearest such systems, when more than one is as near: [[step, ..., w], ...])
function galRoute(w) {
  const G = S.galaxy, prev = { [w.id]: '' }, dist = { [w.id]: 0 }, q = [w.id], found = [], at = id => SNS.galaxyWorld(S, id);
  let best = Infinity, seen = 0;
  while (q.length && seen++ < 800) {   // the frontier has no end: a route search stops after 800 systems
    const id = q.shift();
    if (dist[id] > best) break;
    if (id !== w.id && SNS.inJumpRange(S, id)) { found.push(id); best = dist[id]; continue; }
    for (const n of SNS.lanesOf(G, id)) { const x = at(n); if (!(n in prev) && x && !x.owned) { prev[n] = id; dist[n] = dist[id] + 1; q.push(n); } }
  }
  return found.map(id => { const r = []; for (let x = id; x; x = prev[x]) r.push(at(x)); return r; });
}
function galStepHow(x) {
  const f = galFid(x), E = f && S.galaxy.empires[f];
  if (x.kind === 'lien') return 'raid it';
  if (!f) return x.kind === 'frontier' ? 'land a Colony Pack' : 'claim it';
  if (f === 'static' || isUnallyable(f)) return f === 'static' ? 'raid the holdout' : 'raid it';
  return E && !E.broken && E.treaty < 1 ? `raid it, or sign a Trade Pact with the ${galShortName(f)}` : 'raid it';
}
// Autopilot's read and the player's, on one line (the full band, with its reasons, is under How it falls)
function galBandShort(pv) {
  if (typeof SNS.raidBand !== 'function' || !pv) return '';
  let r = null;
  try { r = SNS.raidBand(S, pv); } catch (_) { return ''; }
  const B = r && BAND_TXT[r.band];
  if (!B) return '';
  const ab = r.abilityBand && BAND_SHORT[r.abilityBand];
  return `<div class="small gband"><span class="chip ${B[1]}">${BAND_SHORT[r.band]}</span><span>on autopilot${ab && r.abilityBand !== r.band ? ` · <b>${ab}</b> steering it yourself` : ''}</span></div>`;
}
// The one thing to do next on a system, with what has to come first
function galPrimary(w, compact) {
  const G = S.galaxy, T = SNS.DIPLO_TUNE, fid = galFid(w);
  if (compact) {   // a phone: a claim on this system is its one action under the map; its answers sit below it (8 Dec 2026)
    const RN = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
    if (RN && RN.id === w.id) return `<div class="gstat bad">${ico('threat')}<span>Repossession claim: <b data-gtimer="repo">${fmtT(RN.left)}</b> of play left.</span></div>${galBtn('danger', 'gal_details', '', `${ico('threat')} Answer the claim ↓`)}`;
  }
  if (w.landing) {
    const L = w.landing, p = Math.max(0, Math.min(1, 1 - L.left / (L.of || 1)));
    return `<div class="gstat gland">${ico('drone')}<span>Colony ships landing: <b data-gtimer="land:${w.id}">${fmtT(L.left)}</b> left. Nothing can stop them now.</span></div><div class="meter sm good"><i data-bar="land_${w.id}" style="width:${(p * 100).toFixed(2)}%"></i></div>`;
  }
  if (w.owned) {
    if (w.id === 'kerros') return `<div class="small mute">Home. Every system one lane out is in jump range.</div>`;
    const visitBtn = S.outposts && S.outposts[w.id] ? `<button class="btn primary" data-act="visit_base" data-id="${w.id}">${ico('base')} Visit the ${esc(w.name)} colony</button>` : '';
    const specHtml = compact ? (visitBtn || `<div class="small mute">${(w.spec || w.worldSpec) ? `Specialized: ${esc((galWorldSpecs().find(x => x.id === (w.spec || w.worldSpec)) || {}).name || (w.spec || w.worldSpec))}` : 'Held · open Details to pick a World Specialization.'}</div>`) : visitBtn + galWorldSpecHtml(w);
    return specHtml;
  }
  if (!SNS.inJumpRange(S, w.id)) {
    const rs = galRoute(w).slice(0, 2);
    if (!rs.length) return `<div class="gstat gfar">${ico('lock')}<span>${esc(SNS.RANGE_MSG)}</span></div>`;
    const near = rs[0].length === 2, via = rs.length === 1 ? rs[0].slice(1, -1).map(x => esc(x.name)).join(', then ') : '';
    const take = rs.map(r => `<b>${esc(r[0].name)}</b> (${esc(galStepHow(r[0]))})`).join(' or ');
    return `<div class="gstat gfar">${ico('lock')}<span><b>Out of jump range.</b> Take ${take} first${via ? `, then ${via}` : ''}: ${near ? `${rs.length > 1 ? 'their' : 'its'} lanes reach` : 'that opens the way to'} ${esc(w.name)}.</span></div><div class="btn-row">${rs.map(r => `<button class="btn sm ghost" data-act="sel_galaxy_world" data-id="${r[0].id}">${ico('compass')} Show ${esc(galShort(r[0].name))}</button>`).join('')}</div>`;
  }
  if (fid) {
    const pv = capitalPreview(w), betray = betrayalInfo(pv, w), nf = galSplinter(w) || fid;
    return galBandShort(pv) + galBtn('danger', 'capital_raid', `data-id="${w.id}"${betray ? ' data-betray="1"' : ''}`, `${ico('strike')} Raid ${w.kind === 'capital' ? 'the capital' : esc(w.name)}`, SNS.raidSystemBlock(S, w.id))
      + (compact ? '' : `<div class="why">${isBio(nf) ? `Destroy its ${esc(galCoreName(pv))}: SIGNAL's colony ships land after the battle.` : 'Overwrite it: it is SIGNAL\'s the moment the raid ends.'}</div>`);
  }
  // empty systems: survey, then the one-time choice (Wreckline), terraform and land a Colony Pack (frontier), or claim
  const then = w.kind === 'frontier' ? 'terraform it and land a Colony Pack' : w.kind === 'anomaly' ? 'make its one-time choice and claim it' : 'claim it';
  if (!w.surveyed) {
    if (G.survey && G.survey.target === w.id) return `<div class="gstat">${ico('recon')}<span>Survey under way: <b data-gtimer="survey">${fmtT(G.survey.left)}</b> left. Then you can ${then}.</span></div>`;
    const cost = SNS.surveyCost(S), free = !cost.power;
    return galBtn('primary', 'gal_survey', `data-id="${w.id}"`, `${ico('recon')} Survey · ${dur(SNS.surveyTime(S))}${free ? ' · free' : ''}`, SNS.surveyBlock(S, w.id) || galNeed(cost), free ? null : cost) + (compact ? '' : `<div class="why">Step 1: a survey shows its trait. Then you can ${then}.</div>`);
  }
  if (w.kind === 'anomaly' && !w.anomalyChoice) return `<div class="small"><b>One-time choice</b>, then claim it:</div><div class="btn-row"><button class="btn buy-salvage" data-act="gal_anomaly" data-id="${w.id}" data-v="strip">Strip: +${fmt(SNS.salvageWorth(S, T.stripSecs))} Salvage</button><button class="btn buy-data" data-act="gal_anomaly" data-id="${w.id}" data-v="relight">Relight: +${Math.round(T.relightData * 100)}% Data</button></div>`;
  if (w.kind === 'frontier') {
    if ((w.tScore || 0) < 1) {
      const cost = SNS.terraformCost(w, S);
      return galBtn('primary', 'terraform', `data-id="${w.id}"`, `${ico('leaf')} Terraform to Lv.1`, SNS.terraformBlock(S, w) || galNeed(cost), cost) + (compact ? '' : '<div class="why">Step 2: a Colony Pack lands on a world at Lv.1 or more.</div>');
    }
    const cost = SNS.colonizeCost(S, w.id);
    return galBtn('primary', 'colonize', `data-id="${w.id}"`, `${ico('drone')} Land a Colony Pack`, SNS.colonizeBlock(S, w.id) || galNeed(cost), cost);
  }
  const cost = SNS.claimCost(w);
  return galBtn('primary', 'gal_claim', `data-id="${w.id}"`, `${ico('anchor')} Claim ${esc(w.name)}`, SNS.claimBlock(S, w.id) || galNeed(cost), cost);
}
const isBio = f => typeof SNS.isBioFaction === 'function' && SNS.isBioFaction(f);
const galCoreName = pv => { const c = pv && (pv.buildings || []).find(b => b.isCore); return c && c.name ? c.name : 'heart'; };
// What holding it pays (the rules' heldYield: its share of the Cluster bonus, its Isotopes, its perks)
function galGives(w) {
  const Y = typeof SNS.heldYield === 'function' ? SNS.heldYield(S, w.id) : null;
  if (!Y) return '';
  const trTxt = typeof SNS.worldTrait === 'function' ? SNS.worldTrait(w) : ((SNS.GALAXY_TEMPLATES.find(t => t.id === w.id) || {}).trait || '');
  const pc = v => { const p = v * 100; return p >= 9.95 ? Math.round(p) : Math.round(p * 10) / 10; }, mine = w.owned && !w.landing;
  const op = S.outposts && S.outposts[w.id], idle = mine && (w.dark > 0 || (op && op.offline));
  const li = (ic, t) => `<li>${ico(ic)}<span>${t}</span></li>`;
  const rows = [li('alloy', `<b>+${pc(Y.alloy)}% Alloy · +${pc(Y.data)}% Data · +${pc(Y.dmg)}% squad damage</b> in the Cluster bonus${Y.half ? ' (an outer world counts half)' : ''}`)];
  if (Y.iso > 0) rows.push(li('isotopes', `<b>+${fmt(Y.iso)} Isotopes/s</b> · ${esc(Y.isoName)}`));
  const heldTrait = t => t.split(/(?<=\.)\s+/).filter(x => !/^(Take it|Raid it|Terraform|Then claim|Federate|Gets a colony|Contested)/.test(x)).join(' ');
  const trait = w.owned || w.landing ? heldTrait(trTxt) : w.surveyed ? trTxt : null;
  if (trait == null) rows.push(li('leaf', 'Its trait: survey it to find out.'));
  else if (trait) rows.push(li('leaf', esc(trait)));
  // diminishing returns (sim GALAXY_DR): past the knee each new system adds less to the Cluster bonus
  if (Y.dr != null && Y.dr < 0.995) rows.push(li('grid', `${mine ? 'It pays' : 'It would pay'} ${Math.round(Y.dr * 100)}% of its full weight: past ${fmt(Math.round(SNS.GALAXY_DR.alloy / 0.2))} or so systems, each new one adds less`));
  if (Y.colony) rows.push(li('base', op ? 'A colony base: visit it and build it up' : 'A colony base you can visit and build up'));
  if (Y.goal) {
    const n = (SNS.CLUSTER_GOAL || []).filter(id => S.galaxy.worlds[id] && S.galaxy.worlds[id].owned).length;
    rows.push(li('route', `One of the four worlds that unite the Cluster: ${n} of 4 held`));
  }
  return `<div class="gsub ggives"><h4>${mine ? 'What it gives you' : w.landing ? 'Once the colony is down' : 'Hold it and get'}</h4><ul>${rows.join('')}</ul>${idle ? `<div class="why">${w.dark > 0 ? 'Hushed by the Null' : 'Occupied by STATIC'}: it pays nothing until that ends.</div>` : ''}</div>`;
}
// How an enemy world falls (machine minds are overwritten, living worlds razed and colonised: the rules' FACTION_NATURE)
function galTakeHow(w, fid, E) {
  const T = SNS.DIPLO_TUNE, GT = SNS.GALAXY_TAKE || {}, pv = capitalPreview(w), cn = esc(galCoreName(pv));
  const mk = galMk(), k = SNS.alienStrength(w) * (T.alienEdge || 1), nx = galMkNext(), nf = galSplinter(w) || fid;
  const rows = [isBio(nf)
    ? `<b>A living world.</b> Nothing there takes SIGNAL's code. Destroy the ${cn}: at ${Math.round((GT.stand || 0.3) * 100)}% it makes a last stand, and when it dies the rest of the base withers (+25% loot). SIGNAL's colony ships land ${GT.landSecs || 20} s after the battle, even if you are not watching.`
    : `<b>A machine mind.</b> Break the ${cn}'s firewall, hold the uplink ring, and its structures change sides (+25% loot). It is SIGNAL's the moment the raid ends.`];
  if (w.kind === 'capital' && E && !E.broken) rows.push(`Its fall breaks the ${SNS.FACTION_SHORT[fid]} for good${(SNS.CAPITAL_COLONIES || []).includes(w.id) ? ', and SIGNAL gets a colony there to visit' : ''}.`);
  if (E && !E.broken && E.treaty < 3) rows.push(`First deploy: ${T.attackRel} relation${E.treaty > 0 || E.pastTreaty > 0 ? ', and the treaty falls to Contact' : ''}.`);
  rows.push(`Defences: Mk ${mk}, ${+k.toFixed(2)}× the HP and damage of a Mk ${mk} STATIC base. Each system you take by force puts every target still standing on alert${nx > mk ? `: Mk ${nx} after your next` : ''}.`);
  if (w.kind === 'lien' && SNS.REPO_TUNE) rows.push(`Once it is SIGNAL's, the Receivership can file a repossession claim on it while fewer than ${SNS.REPO_TUNE.support} systems next to it are SIGNAL's.`);
  const band = bandHtml(pv);
  return `<div class="gsub"><h4>How it falls</h4>${rows.map(r => `<div class="small gline">${r}</div>`).join('')}${band ? `<div class="gband-full">${band}</div>` : ''}</div>`;
}
// Ruling 250 & 251: Star Chart Threat Warning + Faction Doctrine + Tactical Counter Card (all 5 alien factions)
const FACTION_INTEL_FALLBACK = {
  mycelia: {
    threat: 'Bio-Spore Regeneration & Swarm Spawns',
    doctrine: 'Structures mend rapidly when spires fall and flood lanes with acid-spitting brood.',
    counter: 'Focus spires fast, bring splash (Rocketeers/Howitzers) or Beacon burst, and raze the heart cleanly.',
  },
  archon: {
    threat: 'Reflashing Aegis Shields & Anti-Armor Lances',
    doctrine: 'High-output prism shields cut damage by 60% and reflash when monoliths drop.',
    counter: 'Hold Blackout for the Prism Reflash to shatter shields, and screen heavy armor with Gunners/Wisps.',
  },
  null: {
    threat: 'Carrier Signal Drain, Phase-Shifts & Overcharged Guns',
    doctrine: 'Monoliths tax Lantern broadcasts while Null cores phase-shift between anchors and supercharge turrets.',
    counter: 'Spend Signal early before monoliths fall, track phase-shift timers, and push inside Shutter domes.',
  },
  vex: {
    threat: 'Burrowing Chitin Swarms & Multi-Hatchery Regrowth',
    doctrine: 'Tunneling skitter packs bypass chokepoints and reinforce until every Vex Hatchery core falls.',
    counter: 'Hold Bulwarks on flank arcs, burn Hatcheries in sequence with splash/Spike, and drop inside safe zones.',
  },
  abyssal: {
    threat: 'Harmonic Conches, Tidal Surges & Pelagic Sonar',
    doctrine: 'Resonant Conches shield aquatic batteries while pressure vents punish stationary formations.',
    counter: 'Break every Harmonic Conch to drop reef resonance, stun depth beams with Blackout, and relocate out of surge rings.',
  },
};
function factionIntelCardHtml(fid) {
  if (!fid || fid === 'none' || fid === 'static') return '';
  const F = galFac(fid);
  const intel = (SNS.FACTION_INTEL && SNS.FACTION_INTEL[fid]) || FACTION_INTEL_FALLBACK[fid];
  if (!intel) return '';
  const col = F.color || '#ff5c7a';
  const name = F.name || fid;
  const threatTxt = intel.threat || intel.threatWarning || intel.warning || '';
  const docTxt = intel.doctrine || intel.style || '';
  const cntTxt = intel.counter || intel.tactic || (intel.counterCard && Array.isArray(intel.counterCard.counters) ? intel.counterCard.counters[0] : '');
  const badge = intel.threatLevel || 'Threat Brief';
  return `<div class="fac-intel-card" style="--fc:${col}">
    <div class="fic-head"><span>${ico('threat')} ${esc(name)} · Tactical Intel</span><span class="chip red">${esc(badge)}</span></div>
    <div class="fic-row"><b>Threat:</b> ${esc(threatTxt)}</div>
    <div class="fic-row"><b>Doctrine:</b> ${esc(docTxt)}</div>
    <div class="fic-row cnt"><b>Counter:</b> ${esc(cntTxt)}</div>
  </div>`;
}
function galFight(w, fid) {
  const pv = capitalPreview(w), betray = betrayalInfo(pv, w);
  const pks = (pv?.postures?.length ? pv.postures : w.postures?.length ? w.postures : [FACTION_POSTURE[fid]]).filter(Boolean);
  const intelCard = factionIntelCardHtml(galSplinter(w) || fid);
  const body = intelCard + postureHtml(pks) + factionAnswerHtml(fid, pv) + (betray ? `<div class="small band-resp">${ico('threat')}<span><b>Betrayal.</b> ${esc(betray.text)}</span></div>` : '');
  return body ? `<div class="gsub"><h4>The fight</h4>${body}</div>` : '';
}
// Its faction in one line, and the way to the Faction tab (diplomacy is the other way to take a world)
function galFacStrip(fid, E) {
  const F = galFac(fid), unally = isUnallyable(fid);
  const st = E.broken ? 'Broken' : unally ? 'UN-ALLYABLE' : E.treaty >= 3 ? 'Federated' : !E.met ? 'Not met yet' : `${SNS.relationBand(E.rel)} · ${SNS.TREATIES[E.treaty]}`;
  const peace = E.broken || E.treaty >= 3 ? ''
    : unally ? `<div class="why">Un-allyable threat: only military containment or destroying their capital stops them.</div>`
    : `<div class="why">Or without a fight: a Federation with the ${galShortName(fid)} brings their worlds to SIGNAL.</div>`;
  return `<div class="gfstrip" style="--fc:${F.color}"><span><b>${esc(F.name)}</b> · ${esc(st)}</span><button class="btn sm ghost" data-act="sel_galaxy_faction" data-f="${fid}">${unally ? 'Containment ›' : 'Diplomacy ›'}</button></div>${peace}`;
}
// On a phone the side panel sits below the map: the picked system's name and its one action sit right under the map
function galPick(w) {
  return `<div class="gal-pick"><div class="gp-top"><b>${esc(w.name)}</b><span class="chip ${galChipCls(w)}">${esc(galChip(w))}</span><button class="btn sm ghost gal-more" data-act="gal_details">Details ↓</button></div>${galIsolatedPillHtml(w, true)}<div class="small mute gwho">${esc(galWho(w))}</div><div class="gprim">${galPrimary(w, true)}</div></div>`;
}
function galSystemTab(w) {
  const G = S.galaxy, T = SNS.DIPLO_TUNE, fid = galFid(w), E = fid ? galEmpire(G, fid) : null;
  const iso = SNS.isotopeRate(S, w.id), op = S.outposts && S.outposts[w.id];
  let h = head(w.owned ? 'good' : fid ? 'threat' : 'compass', esc(w.name), `<span class="chip ${galChipCls(w)}">${esc(galChip(w))}</span>`);
  h += galIsolatedPillHtml(w, false);
  h += `<div class="gwho">${esc(galWho(w))}</div><div class="gprim">${galPrimary(w)}</div>`;
  h += galRepoBlock(w);
  if (w.dark > 0) h += `<div class="gstat bad">${ico('threat')}<span>Hushed by the Null: pays nothing for <b data-gtimer="dark:${w.id}">${fmtT(w.dark)}</b>.</span></div>`;
  for (const f of galAllFids(G)) { const E2 = galEmpire(G, f); if (E2 && !E2.broken && E2.intent && E2.intent.target === w.id) h += galIntent(f, E2, true); }
  h += galGives(w);
  if (fid && !w.landing) h += galTakeHow(w, fid, E) + galFight(w, fid);
  if (E && !w.landing) h += galFacStrip(fid, E);
  // the rest: a survey of an enemy world (it shows the trait), unclaimed frontier Lv.1 terraform, the one-time choice
  const more = [];
  if (fid && !w.surveyed && SNS.inJumpRange(S, w.id)) {
    const cost = SNS.surveyCost(S), free = !cost.power;
    more.push(G.survey && G.survey.target === w.id ? `<div class="gstat">${ico('recon')}<span>Survey under way: <b data-gtimer="survey">${fmtT(G.survey.left)}</b> left.</span></div>`
      : galBtn('', 'gal_survey', `data-id="${w.id}"`, `${ico('recon')} Survey it · ${dur(SNS.surveyTime(S))}${free ? ' · free' : ''}`, SNS.surveyBlock(S, w.id) || galNeed(cost), free ? null : cost) + '<div class="why">Optional: shows its trait before you raid.</div>');
  }
  const tf = SNS.terraformCost(w, S);
  if (!w.landing && tf && !w.owned && w.faction === 'none' && w.kind === 'frontier' && w.surveyed && (w.tScore || 0) >= 1)
    more.push(galBtn('buy', 'terraform', `data-id="${w.id}"`, `${ico('leaf')} Terraform to Lv.${w.tScore + 1}`, SNS.terraformBlock(S, w) || galNeed(tf), tf));
  if (w.kind === 'anomaly' && w.anomalyChoice) more.push(`<div class="kv"><span>One-time choice</span><b>${w.anomalyChoice === 'strip' ? 'Wrecks stripped' : w.anomalyChoice === 'relight' ? `Beacon relit (+${Math.round(T.relightData * 100)}% Data)` : 'Sealed by the Synod'}</b></div>`);
  if (more.length) h += `<div class="gsub"><h4>Also here</h4>${more.join('')}</div>`;
  const cat = w.kind === 'lien' ? `<div class="kv"><span>Receivership file</span><b>${esc(w.cat || '')} · depth ${w.col + 1}</b></div>` : '';
  h += `<div class="gsub gdet"><h4>About ${esc(w.name)}</h4><p class="small mute" style="margin:0 0 4px">${esc(w.desc)}</p>${cat}<div class="kv"><span>Isotopes</span><b style="color:${w.isotope.color}">${esc(w.isotope.name)}${iso > 0 ? ` · +${fmt(iso)}/s` : ''}</b></div></div>`;
  return h;
}
// A repossession notice on this system (sim REPO_TUNE): the clock, and the three answers (break the claim, settle it,
// or hold enough systems next to it)
const campPreview = new Map();
function galRepoBlock(w) {
  const N = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
  if (!N || N.id !== w.id) return '';
  const key = `${w.id}|${galMk()}|${S.worldWave || 1}`;
  if (!campPreview.has(key)) { let b = null; try { b = SNS.genCapitalBase(S, w.id, { camp: true }); } catch (_) {} campPreview.clear(); campPreview.set(key, b); }
  const pv = campPreview.get(key), cost = SNS.repoSettleCost(S);
  const nb = SNS.lanesOf(S.galaxy, w.id).map(id => SNS.galaxyWorld(S, id)).filter(x => x && !x.owned).slice(0, 2);
  return `<div class="gsub grepo"><h4>${ico('threat')} Repossession notice</h4>
    <div class="small">The Receivership's Bailiffs seize ${esc(w.name)} in <b data-gtimer="repo">${fmtT(N.left)}</b> of play${N.colony ? ' and occupy its colony' : ': it goes back to being a lien'}. The clock waits while the game is closed.</div>
    ${galBandShort(pv)}${galBtn('danger', 'repo_raid', '', `${ico('strike')} Break the claim: raid their camp`, SNS.repoRaidBlock(S))}
    ${galBtn('buy', 'repo_settle', '', `${ico('alloy')} Settle the claim`, galNeed(cost), cost)}
    <div class="why">Or hold ${N.need} systems next to it (${N.sup} of ${N.need} now): the claim lapses at once.</div>${nb.length ? `<div class="btn-row">${nb.map(x => `<button class="btn sm ghost" data-act="sel_galaxy_world" data-id="${x.id}">${ico('compass')} Show ${esc(galShort(x.name))}</button>`).join('')}</div>` : ''}
  </div>`;
}
// The rules' power band for a target (SNS.raidBand, which may land after this): a chip, with the reason beneath it
// 7 Dec 2026 (playtests): plain words, "Below you" read as bad news. Easy / Even fight / Hard / Out of reach
const BAND_TXT = { below: ['Easy', 'gd'], even: ['Even fight', 'cy'], above: ['Hard', 'or'], out: ['Out of reach today', 'red'] };
// The band is fitted to autopilot (squads fighting on their own); players who use skills and broadcasts do better
const BAND_AUTO = { below: 'Autopilot estimate: Easy', even: 'Autopilot estimate: Even fight', above: 'Autopilot estimate: Hard', out: 'Autopilot estimate: Out of reach' };
const BAND_SHORT = { below: 'Easy', even: 'Even fight', above: 'Hard', out: 'Out of reach' };
// Bay puzzles (rules: BAY_VARIANTS, 6 Dec 2026): { name, hint, counter } for a variant key, plus `short`, the hint's last
// clause ("focus it with your squads") for tight spots. null until the rules carry them.
function bayVariantInfo(key) {
  const V = key && SNS.BAY_VARIANTS && SNS.BAY_VARIANTS[key];
  if (!V || !V.name) return null;
  const hint = String(V.hint || '');
  return { key, name: V.name, hint, short: hint.split(':').pop().trim() || hint, counter: String(V.counter || hint) };
}
// The warded heart (sim WARD_TUNE, 7 Dec 2026): an alien capital's heart takes no damage until a Lantern broadcast reaches
// it (crackWard: a Signal Spike or Carrier Wave that hits it, or a Blackout over it). A row on the Star Chart card, a chip
// under the raid clock.
const WARD_LINE = 'break it with Spike, Carrier Wave or Blackout';
const wardTip = name => `The ${name || 'heart'} takes no damage until a Lantern broadcast reaches it: a Signal Spike or Carrier Wave that hits it, or a Blackout over it. That breaks the ward for good.`;
function wardRowHtml(base) {
  const core = (base.buildings || []).find(b => b.isCore);
  return `<div class="small band-ward" title="${esc(wardTip(core && core.name))}">${ico('garrison')}<span><b>Warded heart</b> · ${WARD_LINE}</span></div>`;
}
function bandHtml(base) {
  if (typeof SNS.raidBand !== 'function' || !base) return '';
  let r = null;
  try { r = SNS.raidBand(S, base); } catch (_) { return ''; }
  const B = r && BAND_TXT[r.band];
  if (!B) return '';
  // the bay puzzle gets its own row (name and counter) under the response row; its short "Name: hint." leaves the why
  const BV = r.response ? bayVariantInfo(r.bayVariant !== undefined ? r.bayVariant : base.bayVariant) : null;
  let why = String(r.why || '').replace(/^Out of reach today:\s*/, '').replace(/^./, ch => ch.toUpperCase());
  if (BV) why = why.replace(` ${BV.name}: ${BV.hint}.`, '');
  const ab = r.abilityBand && BAND_TXT[r.abilityBand] ? r.abilityBand : null;
  // 7 Dec 2026 (playtests: "Out of reach" sat beside "With skills and broadcasts: Below you" with nothing between them):
  // the chip is autopilot's estimate, this line is the player's own, and when they differ it says what makes the gap
  const play = steerLine(base, r, ab) || (r.band === 'below' ? '' : 'Squad skills and broadcasts usually make it one step easier.');
  // The Quota response (6 Dec 2026): said once, up top. When the sim's why already is the response sentence it moves
  // into the red row instead of repeating under the chip; a 'below' read keeps its own why and gets the generic row.
  const respWhy = !!r.response && /Reprint Bay/i.test(why);
  const nBays = r.response && typeof SNS.responseBays === 'function' ? SNS.responseBays(base) || 1 : 1;
  const dl = r.response && typeof SNS.responseDelay === 'function' ? SNS.responseDelay(nBays) : null;
  const resp = !r.response ? '' : `<div class="small band-resp">${ico('threat')}<span><b>Quota response.</b> ${respWhy
    ? esc(why).replace('response team', '<b>response team</b>')
    : `Answers with a <b>response team</b> sized to your fleet${dl != null ? ` ${dl} s after your first drop or broadcast` : ''} unless its Reprint Bay${nBays > 1 ? 's fall' : ' falls'} first.`}${bcOpen('blackout') ? ' Blackout holds the print.' : ''}</span></div>`;
  const bay = BV ? `<div class="small band-bay"><b>${esc(BV.name)}</b><span>${esc(BV.counter)}</span></div>` : '';
  // the warded heart (sim WARD_TUNE, 7 Dec 2026): a row of its own, so the chip's reason only says what it means for autopilot
  const ward = r.ward ? wardRowHtml(base) : '';
  if (r.ward) why = 'Autopilot casts no broadcasts, so it never breaks the ward.';
  return resp + bay + ward + `<div class="band-row"><span class="chip ${B[1]} band-chip" title="${esc(`The autopilot read: how it goes if your squads fight on their own. ${why}`)}">${BAND_AUTO[r.band]}</span>${why && !respWhy ? `<span class="small mute band-why">${esc(why)}</span>` : ''}</div>${play ? `<div class="small band-play">${play}</div>` : ''}`;
}
// The player's own read under autopilot's chip (7 Dec 2026, playtests): "Steering it yourself: Even fight", and why it
// beats autopilot when it does. A response base gives both of the player's reads round the bay (abilityBandIfBroken /
// abilityBandIfPrinted): "Easy if you break the bay before it prints · Hard if it prints". '' when the rules carry none.
function steerLine(base, r, ab, brief) {   // brief: the read alone, for the card's top row (the reason stays in Details)
  if (!r || !ab) return '';
  const tag = k => `<b class="band-ab band-${k}">${BAND_SHORT[k]}</b>`;
  const O = SNS.BAND_ORDER || ['out', 'above', 'even', 'below'], easier = (a, b) => O.indexOf(a) > O.indexOf(b);
  const nb = typeof SNS.responseBays === 'function' && SNS.responseBays(base) > 1 ? 'bays' : 'bay';
  const bb = r.response ? r.abilityBandIfBroken : null, bp = r.response ? r.abilityBandIfPrinted : null;
  if (BAND_TXT[bb] && BAND_TXT[bp] && bb !== bp)
    return `Steering it yourself: ${tag(bb)} if you break the ${nb} before it prints · ${tag(bp)} if it prints.${!brief && easier(bb, r.band) ? ` Autopilot never breaks the ${nb} in time; you can.` : ''}`;
  const why = brief || !easier(ab, r.band) ? '' : r.ward ? ' Only your broadcasts crack the ward.' : r.response ? ` Break the ${nb} before it prints: autopilot doesn't.` : ' Your squad skills and the Lantern\'s broadcasts make the difference.';
  return `Steering it yourself: ${tag(ab)}.${why}`;
}
// r3 hook: raiding a treaty partner (SNS.raidBetrayal(s, base), when the rules have it) warns first and asks once
function betrayalInfo(base, w) {
  if (typeof SNS.raidBetrayal !== 'function') return null;
  let r = null;
  try { r = SNS.raidBetrayal(S, base || w); if (!r && base && w) r = SNS.raidBetrayal(S, w); } catch (_) { return null; }
  if (!r) return null;
  if (typeof r === 'string') return { text: r };
  // { faction, treaty, relicLost, relicGone, relicSlotted, relationHit, capital }: only a treaty or a relic makes it a betrayal
  if (!r.treaty && !r.relicLost) return null;
  const who = (SNS.FACTION_SHORT && SNS.FACTION_SHORT[r.faction]) || 'them';
  const relic = r.relicLost ? ` ${r.relicGone ? 'You lose' : 'They take back'} ${r.relicLost}${r.relicSlotted ? ', slotted now,' : ''} ${r.relicGone ? 'for good' : 'until you mend it'}.` : '';
  return { text: `Raiding ${who} breaks your ${r.treaty || 'treaty'}${r.relationHit ? ` (relation ${r.relationHit > 0 ? '+' : ''}${r.relationHit})` : ''}.${relic}${r.capital ? ' Taking their capital breaks them for good.' : ''}` };
}
// A Star Chart target has no base until the raid starts; the sim's own generator (deterministic) previews it
const capPreview = new Map();
function capitalPreview(w) {
  if (typeof SNS.genCapitalBase !== 'function' || !w) return null;
  const key = `${w.id}|${w.tScore}|${w.faction}|${S.worldWave || 1}|${galMk()}`;
  if (!capPreview.has(key)) { let b = null; try { b = SNS.genCapitalBase(S, w.id); } catch (_) {} capPreview.set(key, b); }
  return capPreview.get(key);
}
// Posture lines, as on the World Map card; alien targets carry one each
const FACTION_POSTURE = { mycelia: 'brood_spires', archon: 'synod_aegis', null: 'null_tax', vex: 'vex_swarm', abyssal: 'abyssal_tide' };
// An alien target's answer when its aura masts fall (sim FACTION_RESPONSE, shown once the rules export it)
function factionAnswerHtml(fid, pv) {
  const fr = SNS.FACTION_RESPONSE && SNS.FACTION_RESPONSE[fid];
  if (!fr) return '';
  const m = pv && (pv.buildings || []).find(b => b.type === 'mast'), what = m && m.name ? `${m.name}s` : 'masts';
  const bits = [];
  if (fr.healPct) bits.push(`its structures mend ${Math.round(fr.healPct * 100)}%`);
  if (fr.shieldDur) bits.push(`its guns raise ${fr.shieldDur} s shields (a Blackout breaks them)`);
  if (fr.drainMax) bits.push(`it drains up to ${fr.drainMax} Signal and overcharges its guns${fr.overT ? ` for ${fr.overT} s` : ''}`);
  if (fr.unitLabel) bits.push(`${fr.unitLabel} pour out`);
  return bits.length ? `<div class="small band-resp">${ico('threat')}<span><b>${esc(fr.name)}.</b> When its ${esc(what)} fall, ${esc(bits.join(', '))}.</span></div>` : '';
}
// Ruling 301: a base with no posture of its own still gets one line saying which unlocked unit shines there
function counterTipHtml() {
  const tip = [['sniper', 'Turrets guard it: Spotters (Overwatch) outrange them.'], ['rocket', 'Armoured structures: Rocketeers (Breacher) hit them 30% harder.'],
    ['lancer', 'Gunners (Fire Team) are strong against light targets and shields.']].find(([u]) => SNS.unitUnlocked(S, u));
  return tip ? `<div class="small wp-counter">${ico(tip[0])} <b>Counter:</b> ${esc(tip[1])}</div>` : '';
}
function postureHtml(keys) {
  const list = (keys || []).map(k => SNS.POSTURES && SNS.POSTURES[k]).filter(Boolean);
  return list.length ? `<div class="posture-box">${list.map(p => `<div class="posture"><b>${esc(p.name)}</b><span>${esc(p.chip)}</span><em>${esc(bcCounterNote(p.counter))}</em></div>`).join('')}</div>` : '';
}
// The frontier's lanes in the window, and the rim's out of the Cluster, each drawn once; none runs past the horizon
function galFrontLanes(G, worlds) {
  const hz = galHorizon(), seen = new Set(), f2 = v => v.toFixed(2);
  let out = '';
  for (const A of worlds) {
    for (const n of SNS.lanesOf(G, A.id)) {
      if (A.kind !== 'lien' && !SNS.isFrontId(n)) continue;   // a rim world's Cluster lanes are drawn with the Cluster's
      const key = A.id < n ? A.id + '|' + n : n + '|' + A.id;
      if (seen.has(key)) continue;
      seen.add(key);
      const B = SNS.galaxyWorld(S, n);
      if (!B || (B.kind === 'lien' && B.col > hz) || (A.kind === 'lien' && A.col > hz)) continue;
      const both = A.owned && B.owned, near = A.owned || B.owned;
      const severed = isWorldIsolated(A.id) || isWorldIsolated(B.id);
      const stroke = both ? '#38bdf8' : severed ? 'rgba(251,191,36,.78)' : near ? 'rgba(52,211,153,.7)' : 'rgba(148,163,184,.3)';
      const dash = both ? '' : severed ? ' class="hl-severed" stroke-dasharray="4 6"' : near ? '' : ' stroke-dasharray="5 5"';
      out += `<path d="M${f2(GAL_X(A.x))} ${f2(GAL_Y(A.z))}L${f2(GAL_X(B.x))} ${f2(GAL_Y(B.z))}" fill="none" vector-effect="non-scaling-stroke" stroke="${stroke}" stroke-width="${both ? 2.6 : severed ? 2 : near ? 2 : 1.4}"${dash}/>`;
    }
  }
  return out;
}
const galLienTag = x => galSplinter(x) ? `${SNS.FACTION_SHORT[galSplinter(x)] || galSplinter(x)} splinter` : x.repo ? 'Repossessed' : x.hab && x.surveyed ? 'Habitable lien' : 'Receivership';
// Paging: back toward Kerros, the Cluster, the frontier's edge, on toward the horizon
function galPager(fo) {
  if (!fo) return '';
  const F = galFrontAt(), atC = Math.abs(galVx - GAL_VX0) < 0.01 && !galVz, atF = Math.abs(galVx - F.x) < 0.5 && Math.abs(galVz - F.z) < 0.5, atW = galVx <= galVxMin() + 0.01, atEnd = galVx >= galVxMax() - 0.01;
  return `<div class="gal-pager"><button class="btn sm ghost" data-act="gal_page" data-d="-1"${atW ? ' disabled' : ''} title="Page west" aria-label="Page west">◀</button><button class="btn sm ${atC ? 'on' : 'ghost'}" data-act="gal_view" data-v="cluster">Cluster</button><button class="btn sm ${atF ? 'on' : 'ghost'}" data-act="gal_view" data-v="front">Frontier</button><button class="btn sm ghost" data-act="gal_page" data-d="1"${atEnd ? ' disabled' : ''} title="Page east" aria-label="Page east">▶</button></div>`;
}
function sGalaxy(c) {
  const G = SNS.ensureGalaxy(S), gb = SNS.galaxyBonus(S), done = SNS.galaxyComplete(S);
  const worlds = galVisible(G), fo = galFrontOn();
  const w = SNS.galaxyWorld(S, selGalaxyWorld) || G.worlds.kestrel4 || worlds[0];
  const allFids = galAllFids(G);
  const alien = allFids.includes(w.faction) && !w.owned;
  const fid = galFaction || (alien ? w.faction : null) || allFids.find(f => { const e = galEmpire(G, f); return e.met && !e.broken && (isUnallyable(f) || e.treaty < 3); }) || 'mycelia';
  const tab = galTab || (galFaction ? 'faction' : 'system');
  // Faction chips: all active alien factions (Brood, Synod, Abyssal Choir, Vex Swarm, The Null)
  const chips = allFids.map(f => {
    const E = galEmpire(G, f), F = galFac(f), unally = isUnallyable(f);
    const st = E.broken ? 'Broken' : unally ? 'UN-ALLYABLE' : E.treaty >= 3 ? 'Federated' : !E.met ? 'Not met' : SNS.relationBand(E.rel);
    const req = !unally && E.met && !E.broken && E.req && !E.req.accepted;
    const warn = !E.broken && ((E.intent && SNS.intentHitsYou(S, f)) || (unally && galContainmentOps(G, f).some(op => op.kind === 'infest' || op.kind === 'bleed')));
    return `<button class="fchip${tab === 'faction' && f === fid ? ' on' : ''}" data-act="sel_galaxy_faction" data-f="${f}" style="--fc:${F.color}" title="${esc(F.name)}: ${st}${req ? ' · a request is waiting' : ''}${warn ? (unally ? ' · active containment threat' : ' · their next move targets you') : ''}"><b>${esc(galShortName(f))}</b><span>${st}</span>${req ? '<i class="freq"></i>' : ''}${warn ? `<em class="fwarn">${ico('threat')}</em>` : ''}</button>`;
  }).join('');
  const holderCol = x => x.owned ? '#38bdf8' : galSplinter(x) ? galFacColor(galSplinter(x)) : x.faction !== 'none' && x.faction !== 'signal' ? galFacColor(x.faction) : null;
  const tint = worlds.filter(holderCol).map(x => `<circle cx="${GAL_X(x.x).toFixed(1)}%" cy="${GAL_Y(x.z).toFixed(1)}%" r="${x.kind === 'capital' || x.kind === 'home' ? 8 : x.kind === 'lien' ? 4.5 : 5.5}%" fill="${holderCol(x)}" opacity=".2"/>`).join('');
  // Lanes live in a 0-100 viewBox stretched over the map; one that passes close to a third system bows away from it
  const ASP = 0.5625, f2 = v => v.toFixed(2);
  const lanes = SNS.GALAXY_LANES.map(([a, b]) => {
    const A = G.worlds[a], B = G.worlds[b];
    if (!A || !B || (!galShows(A.x) && !galShows(B.x))) return '';
    const both = A.owned && B.owned, near = A.owned || A.trade || B.owned || B.trade;
    const aIso = isWorldIsolated(A.id), bIso = isWorldIsolated(B.id);
    const sameEnemy = !A.owned && !B.owned && A.faction && A.faction !== 'none' && A.faction === B.faction;
    const severed = aIso || bIso || ((A.owned && !B.owned && B.faction !== 'none' && !B.trade) || (B.owned && !A.owned && A.faction !== 'none' && !A.trade));
    const x1 = GAL_X(A.x), y1 = GAL_Y(A.z), x2 = GAL_X(B.x), y2 = GAL_Y(B.z), dx = x2 - x1, dy = (y2 - y1) * ASP, len = Math.hypot(dx, dy) || 1;
    let bend = 0;
    for (const C of worlds) {
      if (C === A || C === B) continue;
      const cx = GAL_X(C.x) - x1, cy = (GAL_Y(C.z) - y1) * ASP, t = (cx * dx + cy * dy) / (len * len), side = (dx * cy - dy * cx) / len;
      if (t > 0.05 && t < 0.95 && Math.abs(side) < 4) bend = side > 0 ? -1 : 1;
    }
    const d = bend ? `M${f2(x1)} ${f2(y1)}Q${f2((x1 + x2) / 2 - bend * dy / len * 9)} ${f2((y1 + y2) / 2 + bend * dx / len * 9 / ASP)} ${f2(x2)} ${f2(y2)}` : `M${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}`;
    const stroke = both ? '#38bdf8' : (aIso || bIso) ? 'rgba(251,191,36,.82)' : sameEnemy ? galFacColor(A.faction) : severed ? 'rgba(248,113,113,.55)' : near ? 'rgba(52,211,153,.72)' : 'rgba(148,163,184,.3)';
    const cls = (aIso || bIso) ? ' class="hl-severed"' : sameEnemy ? ' class="hl-enemy"' : '';
    const op = sameEnemy ? ' stroke-opacity=".55"' : '';
    const dash = both ? '' : (aIso || bIso) ? ' stroke-dasharray="4 6"' : sameEnemy ? ' stroke-dasharray="6 4"' : severed ? ' stroke-dasharray="3 5"' : near ? '' : ' stroke-dasharray="5 5"';
    const sw = both ? 2.6 : (aIso || bIso) ? 2.2 : near || sameEnemy ? 2 : 1.4;
    return `<path${cls} d="${d}" fill="none" vector-effect="non-scaling-stroke" stroke="${stroke}"${op} stroke-width="${sw}"${dash}/>`;
  }).join('') + galFrontLanes(G, worlds);
  // a landing: the colony ships' lane, from the nearest world SIGNAL holds (7 Dec 2026)
  const landLanes = worlds.filter(x => x.landing).map(x => {
    const nb = SNS.lanesOf(G, x.id).map(i => G.worlds[i]).find(n => n && n.owned) || G.worlds.kerros;
    return nb ? `<path class="lland" d="M${f2(GAL_X(nb.x))} ${f2(GAL_Y(nb.z))}L${f2(GAL_X(x.x))} ${f2(GAL_Y(x.z))}" fill="none" vector-effect="non-scaling-stroke" stroke="#4ade80" stroke-width="2.6" stroke-dasharray="4 6"/>` : '';
  }).join('');
  const intentOn = {}, envoyCap = {};
  for (const f of allFids) {
    const E = galEmpire(G, f);
    if (E.intent && !E.broken) intentOn[E.intent.target] = f;
    const cap = SNS.GALAXY_TEMPLATES.find(t => t.kind === 'capital' && t.faction === f);
    if (cap && G.envoys.some(e => e.at === f)) envoyCap[cap.id] = f;
  }
  const RN = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
  const specById = Object.fromEntries(galWorldSpecs().map(s => [s.id, s.name.split(' ')[0]]));
  const nodes = worlds.map(x => {
    const far = !x.owned && !SNS.inJumpRange(S, x.id), L = x.landing, f = L ? null : intentOn[x.id], sv = G.survey && G.survey.target === x.id, rp = !!RN && RN.id === x.id, isolated = isWorldIsolated(x.id);
    const spKey = x.owned && (x.spec || x.worldSpec);
    const spTag = spKey ? (specById[spKey] || spKey) : '';
    const tag = L ? 'Colony ships landing' : x.kind === 'lien' && !x.owned ? galLienTag(x) : x.owned ? (spTag ? `${spTag} · SIGNAL` : x.fed ? `Federated · Lv.${x.tScore}` : `${x.id === 'kerros' ? 'SIGNAL' : GAL_HOW[x.taken] || 'SIGNAL'}`) : x.faction === 'none' ? (x.surveyed ? `Unclaimed · Lv.${x.tScore}` : 'Unsurveyed') : `${galShortName(x.faction)}${x.kind === 'capital' ? ' capital' : x.kind === 'holdout' ? ' holdout' : ' world'}`;
    const fresh = x.owned && x.id !== 'kerros' && x.takenT != null && S.t - x.takenT < 8;
    const ic = f ? galFacColor(f) : '', lp = L ? Math.max(0, Math.min(1, 1 - L.left / (L.of || 1))) : 0;
    const held = x.owned && x.id !== 'kerros' ? `<i class="gheld" title="${esc(galTakenTxt(x))}">${ico(S.outposts && S.outposts[x.id] ? 'base' : 'good')}</i>` : '';
    return `<button class="star-node${x.id === w.id ? ' sel' : ''}${far ? ' far' : ''}${x.kind === 'lien' ? ' lien' : ''}${rp ? ' repo' : ''}${x.dark > 0 ? ' dark' : ''}${L ? ' landing' : ''}${fresh ? ' taken-now' : ''}${isolated ? ' isolated' : ''}" data-act="sel_galaxy_world" data-id="${x.id}" style="left:${GAL_X(x.x).toFixed(1)}%;top:${GAL_Y(x.z).toFixed(1)}%" title="${esc(x.name)}${isolated ? ' · ISOLATED (−20% HP)' : ''}${far ? ' · out of jump range' : ''}${rp ? ' · repossession notice' : ''}${L ? " · SIGNAL's colony ships are landing" : ''}${f ? ` · the ${galShortName(f)} plan to ${SNS.INTENTS[galEmpire(G, f).intent.kind].verb} it` : ''}">
      <span class="so" style="--wc:${L ? '#4ade80' : holderCol(x) || '#64748b'}"><i class="star-orb" style="background:radial-gradient(circle at 35% 30%,#fff,${x.color} 55%,#0b1426 100%)"></i>${isolated ? `<em class="gcd iso-badge">ISOLATED (−20% HP)</em>` : ''}${L ? `<i class="ring lring" data-landp="${x.id}" style="--p:${(lp * 100).toFixed(1)}"></i><em class="gcd" style="--ic:#4ade80" data-gtimer="land:${x.id}">${fmtT(L.left)}</em>` : ''}${f ? `<i class="ring" style="--ic:${ic}"></i><em class="gcd${isolated ? ' side' : ''}" style="--ic:${ic}" data-gtimer="intent:${f}">${fmtT(galTimer('intent:' + f))}</em>` : ''}${sv ? `<i class="ring sv"></i><em class="gcd side" data-gtimer="survey">${fmtT(G.survey.left)}</em>` : x.dark > 0 ? `<em class="gcd side dk" data-gtimer="dark:${x.id}">${fmtT(x.dark)}</em>` : ''}${rp ? `<i class="ring rp" style="--ic:#f87171"></i><em class="gcd${f || L || isolated ? ' side' : ''}" style="--ic:#f87171" data-gtimer="repo">${fmtT(RN.left)}</em>` : ''}${envoyCap[x.id] ? `<i class="genv" title="Your envoy is here">${ico('envoy')}</i>` : ''}${held}</span>
      <b><span class="ln">${esc(x.name)}</span><span class="sn">${esc(galShort(x.name))}</span></b><small>${esc(tag)}</small></button>`;
  }).join('');
  const K = G.worlds.kerros;
  const kx = K ? GAL_X(K.x) : 22, ky = K ? GAL_Y(K.z) : 50;
  // #795 #18: Astronomical cartography layer — orbital range rings, declination crosshairs & deterministic starfield specks
  const cartoRings = [14, 28, 44, 62, 82].map((r, idx) => `<circle class="${idx % 2 === 1 ? 'gal-ring-maj' : ''}" cx="${f2(kx)}" cy="${f2(ky)}" r="${r}"/>`).join('');
  const cartoAxes = `<line class="gal-axis" x1="0" y1="${f2(ky)}" x2="100" y2="${f2(ky)}"/><line class="gal-axis" x1="${f2(kx)}" y1="0" x2="${f2(kx)}" y2="100"/>`;
  const cartoStars = Array.from({ length: 34 }, (_, i) => {
    const sx = ((i * 29 + 11) % 97) + 1.5, sy = ((i * 43 + 7) % 95) + 2.5, sr = (i % 5 === 0) ? 0.36 : 0.22, op = (i % 3 === 0) ? 0.55 : 0.28;
    return `<circle class="gal-star" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${sr}" opacity="${op}"/>`;
  }).join('');
  const prime = `<div class="star-node prime${done ? ' lit' : ''}" style="left:${GAL_X(9).toFixed(1)}%;top:${GAL_Y(-3).toFixed(1)}%" title="${done ? 'Meridian Prime: the Relief Authority is still transmitting. Act III, coming later.' : 'Beyond jump range'}">
      <span class="so"><i class="star-orb" style="background:radial-gradient(circle at 35% 30%,#fff,#e61922 55%,#0b1426 100%)"></i></span>
      <b><span class="ln">${done ? 'Meridian Prime' : '???'}</span><span class="sn">${done ? 'Prime' : '???'}</span></b><small>${done ? 'Relief Authority · out of range' : 'signal source'}</small></div>`;
  galClampView();
  const ctl = `<div class="gal-ctl"><span class="whint"><span class="world-pointer-hint">Drag to pan · Scroll to zoom</span><span class="world-touch-hint">Drag to pan · Pinch to zoom</span></span><span class="gal-zoom"><button class="btn" data-act="gal_zoom" data-v="out" aria-label="Zoom out" title="Zoom out">−</button><button class="btn" data-act="gal_zoom" data-v="in" aria-label="Zoom in" title="Zoom in">+</button><button class="btn" data-act="gal_zoom" data-v="fit" aria-label="Fit the Cluster" title="Fit the Cluster">Fit</button></span></div>`;
  const map = `<div class="star-map gal-map"><div class="gal-world" style="${galStyle()}"><svg><defs><filter id="galTint" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="16"/></filter></defs><g filter="url(#galTint)">${tint}</g></svg><svg viewBox="0 0 100 100" preserveAspectRatio="none"><g class="gal-grid">${cartoStars}${cartoAxes}${cartoRings}</g>${lanes}${landLanes}${done && K && galVx <= GAL_VX0 + 0.01 ? `<path d="M${f2(GAL_X(K.x))} ${f2(GAL_Y(K.z))}L${f2(GAL_X(9))} ${f2(GAL_Y(-3))}" fill="none" vector-effect="non-scaling-stroke" stroke="#e61922" stroke-width="1.5" stroke-dasharray="2 6"/>` : ''}</svg>${nodes}${prime}
    </div>${galPager(fo)}${ctl}
    <div class="gal-key">Dim: out of jump range · Ring + timer: faction move / claim / landing · ${ico('good')} held · ${ico('base')} colony · ${ico('envoy')} envoy</div></div>`;
  const news = G.news.slice(-5).reverse().map(n => `<div class="gnews"><i style="background:${n.fid ? galFacColor(n.fid) : '#38bdf8'}"></i><span>${esc(fmtNums(n.text))}</span><small data-ago="${n.t}">${galAgo(n.t)}</small></div>`).join('');
  const isoRate = SNS.isotopeRate(S);
  // every system that mines them, not only the ones in the window; the frontier's liens share one chip
  let lienIso = 0, lienN = 0;
  const isoR = typeof SNS.isotopeRaw === 'function' ? SNS.isotopeRaw(S) : 0, isoK = isoR > 0 ? SNS.isotopeRate(S) / isoR : 0;
  const isoOf = x => typeof SNS.isoRawOf === 'function' ? SNS.isoRawOf(S, x) * isoK : SNS.isotopeRate(S, x.id);   // one pass, however many systems
  const isoChips = Object.values(G.worlds).map(x => [x, isoOf(x)]).filter(([x, r]) => { if (r > 0 && x.kind === 'lien') { lienIso += r; lienN++; return false; } return r > 0; })
    .map(([x, r]) => `<span class="chip" style="border-color:${x.isotope.color}">${esc(x.name)} +${fmt(r)}/s${x.owned ? '' : ' · trade'}</span>`).join('')
    + (lienN ? `<span class="chip">${lienN} lien${lienN === 1 ? '' : 's'} +${fmt(lienIso)}/s</span>` : '');
  const relics = (() => {
    const rel = SNS.ensureRelics(S);
    const relicFids = Object.keys(SNS.FACTION_RELICS || {});
    const cards = relicFids.map(f => {
      const R = SNS.FACTION_RELICS[f], unl = !!rel.unlocked[f], on = unl && rel.slotted.includes(f);
      const lockTxt = isUnallyable(f) ? 'Destroy their capital to claim' : `Sign the ${(SNS.ACCORD_NAME && SNS.ACCORD_NAME[f]) || galShortName(f)} Accord or take the capital`;
      return `<div class="relic-card${on ? ' on' : ''}${unl ? '' : ' locked'}">
        <div class="row sp"><b style="color:${R.color}">${esc(R.name)}</b><span class="chip ${on ? 'gd' : ''}">${on ? 'Slotted' : unl ? 'Unlocked' : 'Locked'}</span></div>
        <div class="small mute">${esc(R.desc)}</div>
        <button class="btn sm ${on ? 'primary' : unl ? 'buy' : ''}" data-act="toggle_relic" data-id="${f}" ${unl ? '' : 'disabled'}>${on ? 'Unslot Relic' : unl ? 'Slot Relic' : lockTxt}</button>
      </div>`;
    }).join('');
    return `<div class="card s-cyan">${head('medal', 'Faction Relics', `${rel.slotted.length}/${SNS.MAX_RELIC_SLOTS} slotted · kept through Rollback`)}<div class="relic-grid">${cards}</div></div>`;
  })();
  return `<div class="scr-bar gal-bar">
    <h2>${tok('route')} ${Math.abs(galVx - GAL_VX0) > GAL_W / 2 || Math.abs(galVz) > 9 ? 'Receivership Frontier' : 'Meridian Cluster'} · Star Chart</h2>
    <div class="fchips">${chips}</div>
    <div class="row">${fo ? `<span class="chip cy gdepth" title="How many systems out from the Cluster SIGNAL holds the frontier, and the deepest it ever held. Best depth is kept through Rollback: +${+(SNS.FRONTIER_TUNE.bestPer * 100).toFixed(1)}% Alloy and Data per step of depth, up to +${Math.round(SNS.FRONTIER_TUNE.bestMax * 100)}% (now +${+(SNS.frontBestBonus(S) * 100).toFixed(1)}%).">${ico('depth')} Depth ${galDepth()} · best ${Math.max(S.frontBest || 0, galDepth())}</span>` : ''}<span class="chip gd gb-chip" title="The Cluster bonus: every system you hold or trade with">+${Math.round((gb.alloyMul - 1) * 100)}% Alloy · +${Math.round((gb.dataMul - 1) * 100)}% Data · +${Math.round((gb.dmgMul - 1) * 100)}% DMG</span></div>
  </div>
  <div class="scr-body wide">
    <div class="scr-main">${dailyContractCardHtml(SNS.readyDropships(S).length, true)}${map}${galPick(w)}</div>
    <div class="scr-side gal-side"><div class="gal-tabs">${seg('gal_tab', tab, [['system', 'System'], ['faction', 'Faction · ' + galShortName(fid)]])}</div>${tab === 'faction' ? galFactionTab(fid) : galSystemTab(w)}</div>
    <div class="scr-main gal-cards">
      ${done ? `<div class="card s-keys">${head('route', 'The Cluster is yours', 'every capital and the ice world held')}
        <p class="small" style="margin:0">The carrier wave over Kerros has stopped for the first time in ninety years. In the quiet, one transmitter is left: the <b>Meridian Relief Authority</b> on Meridian Prime, still logging which of its minds is winning. The <i>Second Opinion</i> cannot make that jump yet.</p></div>` : ''}
      <div class="card s-cyan">${head('route', 'Cluster News', 'the last five moves')}${news || '<div class="small mute">Quiet so far. Post an envoy to open talks.</div>'}</div>
      <div class="card s-data">${head('isotopes', 'Isotopes', `<b data-isotope="all">${fmt(S.res.isotopes || 0)}</b> · <b data-isorate="1">+${fmt(isoRate)}/s</b>`)}
        <div class="chips">${isoChips || '<span class="small mute">Hold a system or sign a Trade Pact to mine Isotopes.</span>'}</div>
        ${uiTipHtml('Cluster bonus & Isotopes', `Held systems mine Isotopes; Trade Pacts yield half. Spent on claims, terraforming, and Colony Packs. Bonus now: +${Math.round((gb.alloyMul - 1) * 100)}% Alloy, +${Math.round((gb.dataMul - 1) * 100)}% Data, +${Math.round((gb.dmgMul - 1) * 100)}% DMG.`)}</div>
      ${relics}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- live meters and readouts (no innerHTML churn)
function setLiveBar(id, frac, txt) {
  const w = Math.max(0, Math.min(100, (Number(frac) || 0) * 100));
  document.querySelectorAll(`[data-bar="${id}"]`).forEach(el => { if (el.dataset.cyc !== '1') el.style.width = w.toFixed(2) + '%'; });
  if (txt != null) {
    document.querySelectorAll(`[data-bartxt="${id}"]`).forEach(el => { if (el.textContent !== txt) el.textContent = txt; });
  }
}

// research is a long timer: its bar runs ahead early and eases in at the end. The text beside it is the true time left.
function researchFill(f) { const k = Math.max(0, Math.min(1, f)); return 1 - Math.pow(1 - k, 1.5); }
// 7 Dec 2026 (owner): progress fills move every frame; their text still updates on the ~18 Hz tick below.
// Elements are re-found every 250 ms or when one leaves the page, so a frame only writes widths.
let fastBarEls = null, fastBarAt = 0;
// Ruling 305: the rail counters, every frame. Display only (S is never written): steady income shows as it lands, a jump
// (drop, spend) eases out over about a quarter second. Loading, restoring and Rollback snap.
const HUD_WHOLE = new Set(['keys', 'medal', 'dp', 'genome']);   // slow whole-number currencies are never eased
let hudEls = [], hudRateEls = [], hudDisp = {}, hudS = null, hudRb = 0;
function cacheHudCounters() {
  hudEls = [...document.querySelectorAll('#hud [data-hudv], #baseres [data-hudv]')];
  hudRateEls = [...document.querySelectorAll('#hud [data-hudr], #baseres [data-hudr]')];
}
function hudTrue(k) {
  return k === 'dp' ? S.dp : k === 'medal' ? S.comm : k === 'credits' ? S.exped?.credits : k === 'biomass' ? S.dome?.biomass : k === 'genome' ? S.dome?.genome : S.res[k];
}
// Chakra Petch has no tabular figures, so each digit gets its own fixed cell and a ticking number never changes width
function setHudNum(el, text) {
  if (el.textContent !== text || !el.firstElementChild) el.innerHTML = text.replace(/\d/g, '<i class="dg">$&</i>');
}
function tickHudCounters(fdt) {
  if (!S) return;
  if (S !== hudS || (S.rollbacks || 0) !== hudRb) { hudDisp = {}; hudS = S; hudRb = S.rollbacks || 0; }
  const calm = calmMotion(), keep = Math.exp(-fdt / 0.09);
  for (const el of hudEls) {
    const k = el.dataset.hudv, v = hudTrue(k) || 0;
    const d = hudDisp[k] || (hudDisp[k] = { last: v, err: 0 });
    const jump = v - d.last, flow = Math.abs(S.rate?.[k] || 0) * fdt * (S.devSpeed || 1);
    d.last = v;
    if (calm || HUD_WHOLE.has(k)) d.err = 0;
    else {
      if (Math.abs(jump) > flow * 3 + 0.5) d.err += jump;
      d.err *= keep;
      if (Math.abs(d.err) < Math.max(0.5, Math.abs(v) * 2e-4)) d.err = 0;
    }
    const shown = v - d.err, text = fmt(Math.abs(shown) < 1000 ? Math.floor(shown + 1e-6) : shown);   // no fractions flickering
    setHudNum(el, text);
  }
}
function updateFastBars() {
  const now = performance.now();
  if (!fastBarEls || now - fastBarAt > 250 || fastBarEls.some(e => !e.isConnected)) {
    fastBarAt = now;
    fastBarEls = [...document.querySelectorAll('[data-bar^="eng_"],[data-bar^="ch_"],[data-bar^="lab_"],[data-bar="queue_0"],[data-bar="lock"]')];
  }
  for (const el of fastBarEls) {
    const key = cycleKey(el.dataset.bar);
    if (key) {
      const W = cycleWork(key);
      if (!W) continue;
      const real = W.need ? Math.max(0, Math.min(1, W.have / W.need)) : 0;
      const ph = cycleStep(key, W, now);
      el.style.width = ((ph == null ? real : ph) * 100).toFixed(2) + '%';
      el.dataset.cyc = ph == null ? '0' : '1';
      if (ph != null && cycles[key].popTxt) cyclePop(el, cycles[key].popTxt);
      continue;
    }
    const id = el.dataset.bar;
    let f;
    if (id.startsWith('lab_')) {
      const p = S.lab && S.lab[+id.slice(4)];
      if (!p) continue;
      f = researchFill(1 - p.left / p.total);
    } else {
      const q = S.queue[0];
      f = q ? 1 - q.left / SNS.UNITS[q.u].time : 0;
    }
    const w = Math.max(0, Math.min(100, (Number(f) || 0) * 100)).toFixed(2) + '%';
    if (el.style.width !== w) el.style.width = w;
  }
}

// 8 Dec 2026 (owner): a Beryl task pays once and used to pay silently, so the Research Spire read as a glitch. sim.js queues
// each payout (SNS.takeBerylPayouts); this shows them one at a time, about 3.5 s each, below the top bar. It never blocks a
// click (pointer-events:none). Reduced motion keeps the text and drops the shine, the pulse and the spin (CSS), and runs 2.2 s.
const BERYL_BANNER = { q: [], cur: null, until: 0, el: null, outAt: 0 };
function berylBannerEl() {
  if (BERYL_BANNER.el) return BERYL_BANNER.el;
  const el = document.createElement('div');
  el.id = 'beryl-banner';
  el.className = 'beryl-banner';
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="bb-card"><span class="bb-shine" aria-hidden="true"></span><span class="bb-gem" aria-hidden="true">${ico('keys')}</span><div class="bb-txt"><div class="bb-task"></div><div class="bb-amt"></div></div></div>`;
  document.body.appendChild(el);
  BERYL_BANNER.el = el;
  return el;
}
// the Beryl counter: its chip when the top bar shows one here, else the ▾ that lists every resource. The top bar redraws when
// the balance changes, which drops a class, so the flash is re-applied on each tick until its window ends.
function berylChipFlash(restart) {
  const chip = document.querySelector('#hud .rd.keys') || document.querySelector('#hud .rd-more');
  if (!chip) return;
  if (restart) { chip.classList.remove('bb-flash'); void chip.offsetWidth; }
  if (!chip.classList.contains('bb-flash')) chip.classList.add('bb-flash');
}
// below the top bar: its bottom edge now (the bar changes height with the layout), plus a gap. Re-read while the banner shows.
function berylBannerPlace() {
  const el = BERYL_BANNER.el, tb = $('topbar'), r = tb ? tb.getBoundingClientRect() : null;
  let top = r && r.bottom > 0 ? r.bottom + 8 : 72;
  // It lands under whatever already holds the strip below the bar, not on it (20 Dec 2026): the goal line came after
  // this banner and stands in the same place, so every payout covered "Next: ..." for 3.5 s, and an assault warning's
  // first lines when the two met. Top to bottom, so each one found pushes it past the next. x0..x1 is where the banner
  // will stand (the CSS centres it on the ground left of a sideways phone's column, --strip-r).
  const vw = window.innerWidth, sr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--strip-r')) || 0;
  const bw = Math.min(440, vw - sr - 32), x0 = (vw - sr - bw) / 2, x1 = x0 + bw;
  for (const id of ['coach', 'worldbar', 'nextline', 'sweepbanner', 'buildbanner']) {
    const e = $(id), b = e && !e.hidden ? e.getBoundingClientRect() : null;
    if (b && b.width > 2 && b.height > 2 && b.right > x0 && b.left < x1 && b.bottom > top - 8 && b.top < top + 70) top = b.bottom + 6;
  }
  if (el) el.style.setProperty('--bb-top', `${Math.round(top)}px`);
  BERYL_BANNER.placedAt = performance.now();
}
function berylBannerShow(p) {
  const el = berylBannerEl();
  el.querySelector('.bb-task').textContent = p.name;
  el.querySelector('.bb-amt').textContent = `+${fmt(p.reward)} Beryl`;
  berylBannerPlace();
  el.classList.remove('out');
  el.hidden = false;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');   // restart the entrance
  const calm = calmMotion();
  const now = performance.now();
  BERYL_BANNER.until = now + (calm ? 2200 : 3500);
  BERYL_BANNER.outAt = BERYL_BANNER.until - 400;
  BERYL_BANNER.flashUntil = now + 1200;
  berylChipFlash(true);
  SFX.play('milestone');
}
// Queue every payout the sim reports; show the next when the current banner is done. A burst of many (an offline catch-up)
// folds into one banner, so the notice never runs for a minute.
function berylBannerTick() {
  if (!S || !SNS.takeBerylPayouts) return;
  const now = performance.now();
  for (const p of SNS.takeBerylPayouts()) BERYL_BANNER.q.push(p);
  if (BERYL_BANNER.q.length > 3) {
    const all = BERYL_BANNER.q.splice(0);
    BERYL_BANNER.q.push({ name: `${all.length} tasks done`, reward: all.reduce((a, p) => a + p.reward, 0) });
  }
  // R301: the banner draws above dialogs, so while one is open it waits (one on screen goes back in the queue)
  if ($('modal').firstElementChild) {
    if (BERYL_BANNER.cur) { BERYL_BANNER.q.unshift(BERYL_BANNER.cur); BERYL_BANNER.cur = null; BERYL_BANNER.el.hidden = true; BERYL_BANNER.el.classList.remove('out', 'show'); }
    return;
  }
  if (now < (BERYL_BANNER.flashUntil || 0)) berylChipFlash(false);
  if (BERYL_BANNER.cur && now - (BERYL_BANNER.placedAt || 0) > 200) berylBannerPlace();
  if (BERYL_BANNER.cur) {
    if (now >= BERYL_BANNER.outAt && BERYL_BANNER.el && !BERYL_BANNER.el.classList.contains('out')) BERYL_BANNER.el.classList.add('out');
    if (now < BERYL_BANNER.until) return;
    BERYL_BANNER.cur = null;
    if (BERYL_BANNER.el) { BERYL_BANNER.el.hidden = true; BERYL_BANNER.el.classList.remove('out', 'show'); }
  }
  // R221 F5: a payout that lands mid-raid waits for the result card, so it never sits on the raid coach or the fight itself
  if (S.raid && S.raid.status === 'active') return;
  if (BERYL_BANNER.q.length) { BERYL_BANNER.cur = BERYL_BANNER.q.shift(); berylBannerShow(BERYL_BANNER.cur); }
}

function updateLiveBars() {
  if (!S) return;
  berylBannerTick();
  const c = SNS.ctx(S);
  const now = performance.now();

  if (!S.raid && now - lastHudText > 85) {
    lastHudText = now;
    renderMission();
    if (S.siege) siegeLive();   // the siege's running cost, wherever it shows (goal bar, strip, card, its explainer)
    const clock = $('overclock-status');
    const remaining = Math.ceil(S.overclockT || 0);
    const clockText = remaining ? ` · ⚡ 2× Pipeline speed · ${remaining} s` : '';
    if (clock && clock.textContent !== clockText) clock.textContent = clockText;
    if (screen === 'galaxy') {
      const ov = $('overlay'), amount = fmt(S.res.isotopes || 0), rate = '+' + fmt(SNS.isotopeRate(S)) + '/s';
      for (const el of ov.querySelectorAll('[data-isotope]')) if (el.textContent !== amount) el.textContent = amount;
      for (const el of ov.querySelectorAll('[data-isorate]')) if (el.textContent !== rate) el.textContent = rate;
      for (const el of ov.querySelectorAll('[data-gtimer]')) { const t = fmtT(galTimer(el.dataset.gtimer)); if (el.textContent !== t) el.textContent = t; }
      for (const el of ov.querySelectorAll('[data-ago]')) { const t = galAgo(+el.dataset.ago); if (el.textContent !== t) el.textContent = t; }
      for (const el of ov.querySelectorAll('[data-have]')) { const t = `(have ${fmt(SNS.diploStock(S, el.dataset.have))})`; if (el.textContent !== t) el.textContent = t; }
      if (S.galaxy && S.galaxy.worlds) for (const id in S.galaxy.worlds) {
        const L = S.galaxy.worlds[id].landing;
        if (!L) continue;
        const p = Math.max(0, Math.min(1, 1 - L.left / (L.of || 1)));
        setLiveBar('land_' + id, p);
        for (const el of ov.querySelectorAll(`[data-landp="${id}"]`)) el.style.setProperty('--p', (p * 100).toFixed(1));
      }
      if (S.galaxy && S.galaxy.empires) for (const f of galAllFids(S.galaxy)) { const E = S.galaxy.empires[f]; if (E && !isUnallyable(f)) setLiveBar('rel_' + f, (E.rel + 100) / 200, galRelText(f, E)); }
    }
    for (const er of hudRateEls) {
      const k = er.dataset.hudr;
      if (S.rate[k] == null) continue;
      setHudNum(er, '+' + fmt(S.rate[k]) + '/s');
    }
  }

  // Pipeline engine meters (context panel and Pipeline screen)
  for (const id in SNS.BASE_ENGINES) {
    if (!engOn(id)) continue;
    const eng = S.engines[id];
    const need = SNS.engineNeed(id, eng.lvl);
    const rate = SNS.engineRate(S, id);
    const frac = need ? eng.xp / need : 0;
    setLiveBar('eng_' + id, frac, screen === 'pipeline' ? `${pct1(frac)} to Lv.${eng.lvl + 1}` : engineBarText(id, eng));   // r4: the fill rate sits in the node's tooltip and details
    setLiveBar('eng_' + id + '_insp', frac, `${fmt(eng.xp)} / ${fmt(need)} (+${fmt(rate)}/s)`);
  }

  // Training meter (Barracks panel and Pipeline screen)
  if (S.queue.length) {
    const q = S.queue[0], U = SNS.UNITS[q.u];
    const done = 1 - q.left / U.time;
    const leftSec = Math.max(0, q.left / c.P('build'));
    setLiveBar('queue_0', done, trainingLabel(c));
  } else {
    setLiveBar('queue_0', 0, trainingLabel(c));
  }

  // Research threads and the running node rings
  if (S.lab && S.lab.length) {
    const th = SNS.labThreads(S, c);
    S.lab.forEach((p, i) => {
      const f = 1 - p.left / p.total;
      setLiveBar('lab_' + i, researchFill(f), i < th ? dur(p.left) + ' left' : 'queued');
      document.querySelectorAll(`[data-bartxt="labt_${i}"]`).forEach(el => { const t = i < th ? dur(p.left) + ' left' : 'queued'; if (el.textContent !== t) el.textContent = t; });
      if (i < th) document.querySelectorAll(`[data-labring="${p.id}"]`).forEach(el => el.style.setProperty('--p', f.toFixed(3)));
    });
  }
  // Calibration Chambers fill continuously
  if (screen === 'pipeline' && SNS.chambersOpen(S) && S.chambers) for (const id of SNS.CHAMBER_ORDER) {
    const ch = S.chambers[id], need = SNS.chamberNeed(ch.lvl);
    setLiveBar('ch_' + id, ch.xp / need, `${fmt(ch.xp)} / ${fmt(need)} (+${SNS.chamberRate(S, id, c).toFixed(1)}/s)`);
  }
  // Dome beds grow and expeditions count down
  if (S.dome && (screen === 'dome' || (screen === 'base' && selBase === 'dome'))) S.dome.beds.forEach((b, i) => {
    const St = SNS.STRAINS[b.strain]; if (!St) return;
    if (screen === 'dome') tickGrowBed(i, b.t / St.time);
    setLiveBar('bed_' + i, b.t / St.time, screen === 'dome' ? `${Math.floor(b.t / St.time * 100)}%` : `Bed ${i + 1} · ${St.name} · Lv.${S.dome.ranks[b.strain].rank}`);
  });
  if (screen === 'crew' && S.exped) S.exped.runs.forEach((r, i) => setLiveBar('xr_' + i, 1 - r.left / r.total, dur(r.left) + ' left'));
  // Subroutine XP creeps up while they sit in a slot
  if (screen === 'crew') for (const id in S.subs.owned) {
    const sub = S.subs.owned[id], need = SNS.xpNeed(sub.lvl);
    setLiveBar('subxp_' + id, sub.xp / need, `${sub.xp.toFixed(1)} / ${need} XP`);
  }
}

function structKey() {
  const c = SNS.ctx(S);
  const eLvls = Object.values(S.engines).map(e => `${e.lvl}:${e.fuel}`).join(',');
  const op = screen === 'base' ? SNS.activeOutpost(S) : null;
  const rigAff = screen === 'base' || screen === 'pipeline' ? ['harv', 'tap'].map(kind => {
    const v = rigView(kind, op);
    return `${v.have}+${v.queued}:${v.n}:${Number(v.can)}`;
  }).join(',') : '';
  const fuelAff = screen === 'base' || screen === 'pipeline' ? Object.keys(SNS.BASE_ENGINES).map(id => {
    const n = pickBuyN(wsMode === 'max' ? SNS.maxEngineFuel(S, id) : 0);
    return `${n}:${Number(SNS.canAfford(S, SNS.engineFuelCost(S, id, n)))}`;
  }).join(',') : '';
  const turretCost = screen === 'base' ? SNS.turretCost(S) : null;
  const aff = [
    S.res.data > 15, S.res.salvage > 0, S.res.keys > 0,
    ...SNS.BUILD_ORDER.map(id => screen === 'base' && SNS.canAfford(S, SNS.BUILDING_PLANS[id].cost)),
    turretCost && SNS.canAfford(S, turretCost),
    SNS.canAfford(S, SNS.gridCost(S)),
    SNS.canAfford(S, SNS.engineFuelCost(S, 'smelter')),
    SNS.canAfford(S, SNS.engineFuelCost(S, 'grid')),
    SNS.canAfford(S, SNS.engineFuelCost(S, 'drill')),
    SNS.canAfford(S, SNS.engineFuelCost(S, 'decoder')),
    SNS.canAfford(S, SNS.unitCost(S, c, 'scrapper')),
    SNS.canAfford(S, SNS.unitCost(S, c, 'lancer')),
    ...SNS.RESEARCH.map(r => canResearch(r.id) && S.res.data >= SNS.researchCost(S, r.id)),
  ].map(b => b ? '1' : '0').join('');
  const qSig = S.queue.length + ':' + (S.queue[0] ? S.queue[0].u : '');
  const dsSig = SNS.stripQueue(S).map(q => q.kind[0] + (q.shipId || '') + (q.wait ? 'w' : '')).join('') + S.dropships.map(d => d.status[0] + d.lvl + (d.job ? 'j' + d.job.kind[0] + d.job.toLvl : '') + JSON.stringify(d.units) + (d.loadout ? d.loadout.preset + JSON.stringify(d.loadout.mix) : '')).join(',') + `|${selShipSlot}|${S.autoRefit ? 1 : 0}|${squadCustom ? 1 : 0}|${SNS.canAfford(S, SNS.fleetRefitCost(S, c).cost) ? 1 : 0}|${JSON.stringify(S.army)}`;
  const shipCost = screen === 'base' && selBase === 'hangar' ? SNS.newDropshipCost(S) : null;
  const shipShortage = shipCost ? missingResources(shipCost).join(',') : '';
  const shipUpSig = screen === 'base' && selBase === 'hangar' ? S.dropships.map(d => { const up = SNS.dropshipUpgradeCost(d); return Number(!!up && SNS.canAfford(S, up)); }).join('') : '';
  const supplySig = screen === 'pipeline' ? `${SNS.supplyUsed(S)}/${c.A('supply')}` : '';
  const rSig = S.raid ? `${S.raid.status}:${S.raid.destroyedCount}:${S.raid.selectedSquadId}:${S.raid.selAll}:${S.raid.coalitionUsed ? 1 : 0}` : '0';
  const I = S.intercepts || {};
  const sysSig = [
    JSON.stringify(S.workshop || {}), selWork, wsMode, pipeTab, JSON.stringify(S.wsAuto || {}), wsBought && wsFresh(wsBought.id) ? 'wb' : '',
    screen === 'workshop' ? SNS.WORKSHOP.map(w => S.res.salvage >= SNS.workshopCost(S, w.id, wsBuyN(w.id)) ? 1 : 0).join('') + (wsMode === 'max' ? SNS.WORKSHOP.map(w => wsBuyN(w.id)).join(',') : '') : '',
    (S.lab || []).map(p => p.id + p.lvl).join(','), JSON.stringify(S.research), JSON.stringify(S.researchSeen || {}), JSON.stringify(resBranchOn) + JSON.stringify(resOpen), S.res.keys >= 1 ? Math.min(99, Math.floor(S.res.keys)) : 0,
    screen === 'research' ? SNS.RESEARCH.map(r => S.res.data >= SNS.researchCost(S, r.id) ? 1 : 0).join('') : '',
    S.comm || 0, JSON.stringify(S.locker || {}), JSON.stringify(S.lifeTier || {}), screen === 'record' ? SNS.RECORDS.map(r => Math.floor(Math.log2(1 + SNS.recordValue(S, r.id)))).join(',') : '',
    S.chambers ? SNS.CHAMBER_ORDER.map(id => (S.chambers[id] || {}).lvl).join(',') : '', S.chamberFocus, screen === 'pipeline' ? Math.min(10, SNS.convertMax(S, 'residue')) : '',
    S.trial || '', S.trialWins || 0, JSON.stringify(S.trialsDone || {}), confirm || '', S.standingOrder || '', S.siege && S.siege.fortified ? 'F' : '',
    JSON.stringify(I.copies || {}), JSON.stringify(I.decoded || {}), I.charges || 0, defenseSig(),
    JSON.stringify(S.subs.assign), Object.entries(S.subs.owned).map(([k, v]) => k + v.lvl).join(','),
    S.build, S._nextBuild, S.rollbacks, S.dp, S.record, S.lore.length,
    JSON.stringify(S.tuning || {}),
    wsTab, gearFilter, expZone, expCrew.join(','),
    S.armory ? Object.values(S.armory.eq).join(',') + ':' + S.armory.items.map(x => x.uid + (x.lvl || 0)).join(',') + ':' + S.armory.autoScrap : '',
    S.exped ? S.exped.runs.map(r => r.zone + r.crew.join('+')).join(',') + ':' + Math.floor(S.exped.credits) + JSON.stringify(S.exped.shop) + S.exped.repeat : '',
    S.dome && SNS.domeOpen(S) ? S.dome.beds.map(b => b.strain).join(',') + ':' + SNS.STRAIN_ORDER.map(k => S.dome.ranks[k].rank).join(',') + JSON.stringify(S.dome.up) + JSON.stringify(S.dome.seed) + S.dome.genome + ':' + (screen === 'dome' || selBase === 'dome' ? Math.floor(S.dome.biomass) : Math.floor(Math.log2(1 + S.dome.biomass))) : '',
    screen === 'pipeline' && SNS.BASE_ENGINES[selPipe] ? SNS.TUNING_ORDER.map(k => SNS.canAfford(S, SNS.tuneCost(S, selPipe, k)) ? 1 : 0).join('') + Math.floor(S.res.salvage) : '',
  ].join('/');
  const layoutSig = Object.entries(SNS.activeLayout(S)).map(([k, v]) => `${k}:${v.status[0]}:${v.status === 'building' ? Math.floor((v.progress || 0) * 10) : 1}${v.move ? 'm' : ''}`).join(',');
  let galSig = '';
  if (screen === 'galaxy') {
    const G = SNS.ensureGalaxy(S), gw = SNS.galaxyWorld(S, selGalaxyWorld);
    // only the systems in the window (the frontier has no end), plus what the header and the Isotopes card count
    let held = 0;
    for (const id in G.worlds) if (G.worlds[id].owned) held++;
    const RN = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
    const front = [galVx.toFixed(1), galVz.toFixed(1), +galFrontOn(), galDepth(), S.frontBest || 0, held, RN ? `${RN.id}:${RN.sup}:${RN.id === selGalaxyWorld && SNS.canAfford(S, SNS.repoSettleCost(S)) ? 1 : 0}` : ''].join('/');
    const worlds = galVisible(G).map(w => `${w.id}${w.faction}${+w.owned}${+w.trade}${w.tScore}${+w.surveyed}${w.anomalyChoice || ''}${w.dark > 0 ? 'd' : ''}${SNS.isotopeRate(S, w.id) > 0 ? 'i' : ''}${w.landing ? 'L' : ''}${w.taken || ''}${w.repo ? 'r' + w.repo : ''}${w.spec || w.worldSpec || ''}${isWorldIsolated(w.id) ? 'X' : ''}${w.takenT != null && S.t - w.takenT < 8 ? 'n' : ''}`).join(',');
    const emp = galAllFids(G).map(f => {
      const E = galEmpire(G, f), q = E.req, I = E.intent;
      const qs = q ? q.id + (q.accepted ? 'a' : '') + Object.values(q.prog).map(v => Math.floor(v)).join('.') + (SNS.REQ_DELIVER.some(k => k in q.need && SNS.diploStock(S, k) >= 1) ? 'g' : '') : '';
      return [Math.floor(E.rel), E.treaty, E.pastTreaty, +E.met, +E.broken, +E.bondDone, qs, I ? I.kind + I.target : '', !isUnallyable(f) && !SNS.giftBlock(S, f) ? 1 : 0, E.hist && E.hist[0] ? E.hist[0].t : 0].join(':');
    }).join('|');
    const env = G.envoys.map(e => `${e.at || '-'}${e.cd > 0 ? 1 : 0}${e.lock > 0 ? 1 : 0}`).join(',');
    const aff = gw ? [SNS.terraformCost(gw, S), SNS.colonizeCost(S, gw.id), SNS.claimCost(gw), SNS.surveyCost(S)].map(x => x && SNS.canAfford(S, x) ? 1 : 0).join('') : '';
    const last = G.news[G.news.length - 1];
    galSig = JSON.stringify([selGalaxyWorld, galTab, galFaction, worlds, emp, env, G.survey ? G.survey.target : '', last ? last.t + ':' + last.text.length : 0, SNS.ensureRelics(S), aff, galMk(), front]);
  }
  const homeSig = SNS.BUILD_ORDER.map(id => Number(SNS.isHomeBuilt(S, id))).join('');
  const occupationSig = Object.values(S.outposts || {}).filter(site => site.offline).map(site => site.id).join(',');
  return `${S.stage}|${screen}|${S.activeBase || 'hq'}|${S.pipeFocus || 'alloy'}|${selBase}|${buildMode || ''}${moveMode ? 'M' : ''}|${layoutSig}|${homeSig}|${occupationSig}|${galSig}|${selPipe}${screen === 'pipeline' && pipeInline() ? 'i' : ''}|${selResearch}|${selWorldBase}|${S.rigs.harv},${S.rigs.tap},${S.grid}|${eLvls}|${qSig}|${dsSig}|${rSig}|${aff}|${rigAff}|${fuelAff}|${shipShortage}|${shipUpSig}|${supplySig}|${sysSig}|${S.siege ? S.siege.target + (SNS.siegePreview(S).holds ? 'h' : 'f') : ''}${SNS.staticAttention(S).key}${SNS.broadcastMode(S)}${SNS.spoofCheck(S).ok ? 1 : 0}${Math.ceil(SNS.radioSilenceWait(S) / 60)}${SNS.homeTurretCount(S)}|${S.echo ? S.echo.baseId : ''}`;
}

// Forward Command's read on STATIC: how close an assault is (in words, not numbers), how many turrets would hold
// without you, and the Radio Silence switch that takes SIGNAL off the air
// A standing job: STATIC's camped team, what it costs, and both ways to settle it with the outcome stated up front
let lastSiegePosted = null;
// ---- Under siege (7 Dec 2026). Owner: "I didn't know I was actively being sieged, I thought they were waiting to
// attack." Every place a siege shows now says that it is happening (STATIC's camp is jamming a quarter of the base's
// output), what that costs a minute and has cost so far (the rules' running count, S.siege.lost, written live into any
// [data-siegelost] element by siegeLive), that it stays until you act, and both ways out in plain words. Rules unchanged.
function siegeLost() { const L = S && S.siege && S.siege.lost; return { alloy: +(L && L.alloy) || 0, power: +(L && L.power) || 0 }; }
function siegeAmounts(o, perMin) {
  const a = [`${fmt(o.alloy)} Alloy`];
  if (o.power >= 0.005) a.push(`${fmt(o.power)} Power`);
  return a.join(perMin ? ' and ' : ' · ') + (perMin ? ' a minute' : '');
}
const SIEGE_LIVE = {
  bar: () => `Lost so far: ${siegeAmounts(siegeLost())}, and counting`,
  total: () => siegeAmounts(siegeLost()),
  rate: () => { const r = SNS.siegeLossRates ? SNS.siegeLossRates(S) : { alloy: 0, power: 0 }; return siegeAmounts({ alloy: r.alloy * 60, power: r.power * 60 }, true); },
};
function siegeLive(root) {
  if (!S || !S.siege) return;
  for (const el of (root || document).querySelectorAll('[data-siegelost]')) {
    const f = SIEGE_LIVE[el.dataset.siegelost], v = f ? f() : '';
    if (el.textContent !== v) el.textContent = v;
  }
}
// what the camp is jamming at that base, by name: its Haulers (Alloy) and Ion Kites (Power)
function siegeRigWords(target) {
  const rg = target === 'hq' ? S.rigs : ((S.outposts || {})[target] || {}).rigs || {};
  const w = [(rg.harv || 0) > 0 ? 'Haulers' : '', (rg.tap || 0) > 0 ? 'Ion Kites' : ''].filter(Boolean);
  return w.length ? w.join(' and ') : 'output';
}
// "Leave to turrets", said plainly: what the turrets there would do, and what that means (was "0 turrets · 0% to hold")
function siegeTurretWords(pre) {
  const n = `${pre.have} turret${pre.have === 1 ? '' : 's'}`, k = Math.round((pre.odds || 0) * (SNS.DEFENCE_MODEL_TRIALS || 5));
  const odds = pre.odds > 0 && pre.odds < 1 ? ` (${k} of ${SNS.DEFENCE_MODEL_TRIALS || 5} test fights)` : '';
  if (pre.holds) return `No fight. Your ${n} would hold${odds}: you get a quarter of that pay.`;
  const more = pre.have < pre.need ? ` (about ${pre.need} would hold)` : '';
  const lose = pre.have > 0 ? `your ${n} would lose${odds || more}` : `with no turrets there it is lost${more}`;
  return pre.outpost
    ? `No fight, but ${lose}: STATIC occupies ${pre.name} until you retake it.`
    : `No fight, but ${lose}: STATIC confiscates up to ${Math.round(SNS.CONFISCATE_SECS / 60)} min of Forward Command's output.`;
}
function siegeCardHtml() {
  const pre = SNS.siegePreview(S);
  if (!pre) return '';
  lastSiegePosted = S.siege.postedT;
  const atTarget = (S.activeBase || 'hq') === pre.target;
  const sk = S.skirmish, busy = sk && (sk.warnT > 0 || sk.sweepActive);
  const mins = Math.max(1, Math.round(SNS.ASSAULT_REWARD_SECS / 60 * pre.pay));
  const tip = `${sweepTeamText(pre.plan)}, camped to the ${(S.siege.dir || 'north').toLowerCase()}. Breaking it yourself pays about ${mins} minutes of income plus Salvage and Data (and a Beryl if ${pre.outpost ? 'its relay' : 'Forward Command'} barely gets scratched); if your line breaks, you still get whatever the turrets alone would have. There is no timer.`;
  return `<div class="siege-card" title="${esc(tip)}">
    <div class="sg-h">${ico('threat')}<b>Under siege · ${esc(pre.name)}</b>${S.siege.fortified ? `<em class="sg-fort" title="Posted while your Fortify order held: turrets deal +${Math.round(((SNS.ORDER_TUNE && SNS.ORDER_TUNE.fortify && SNS.ORDER_TUNE.fortify.def) || 0.25) * 100)}% damage to this team, whether you fight it or leave it to them.">${ico('garrison')}Fortified</em>` : ''}<span>−25% output</span>
      ${atTarget ? '<button class="btn sm ghost sg-cam" data-act="siege_camp">View camp</button>' : ''}<button class="sg-q" data-act="siege_explain" title="What is a siege?" aria-label="What is a siege?">?</button></div>
    <div class="sg-live">STATIC's camp is jamming ${esc(pre.name)}'s ${siegeRigWords(pre.target)} right now, costing you <b data-siegelost="rate"></b>. Lost so far: <b data-siegelost="total"></b>. No timer: it stays until you act.</div>
    <div class="sg-opt"><button class="btn sm primary focus" data-act="siege_break" ${busy ? 'disabled' : ''}>${atTarget ? 'Break it' : 'Break it there'}</button>
      <span>${atTarget ? 'Fight them here' : `Go to ${esc(pre.name)} and fight them`} after a ${SNS.START_WARN || 12} s warning. Hold, and it pays about ${mins} min of income plus Salvage and Data.</span></div>
    <div class="sg-opt"><button class="btn sm" data-act="siege_turrets" ${busy ? 'disabled' : ''}>Leave to turrets</button>
      <span class="${pre.holds ? 'sw-ok' : 'sw-bad'}" title="About ${pre.need} turrets usually hold a team like this">${esc(siegeTurretWords(pre))}</span></div>
  </div>`;
}
// The siege card: what a siege is, once per save when the first one shows (pumpCards), and again from the ? on the
// siege card. Caret says it (Off: the same facts plainly); the rows below keep the live numbers and both choices.
function siegeNoticeCard(replay) {
  const pre = S.siege && SNS.siegePreview(S);
  if (!pre) return;
  caretMark('siege');
  const name = pre.name, rigs = siegeRigWords(pre.target), warn = SNS.START_WARN || 12;
  const mins = Math.max(1, Math.round(SNS.ASSAULT_REWARD_SECS / 60 * pre.pay));
  const lines = caretMode === 'brief'
    ? [`A *siege*: STATIC is jamming a quarter of ${name}'s output right now, and it stays until you break it or leave it to the turrets.`]
    : [`That red squad outside ${name} isn't waiting to attack. It's a *siege*: STATIC has camped there and is jamming its ${rigs} *right now*.`,
      `While they stay, ${name} makes *25% less* Alloy and Power. There's no timer: they stay until you deal with them.`,
      `*Break it* and they come in after a ${warn} s warning: hold, and it pays about ${mins} minutes of income. Or *leave it to the turrets*: no fight, a quarter of that if they hold.`];
  const plain = `STATIC has camped a team outside ${name}. It is not waiting to attack: it is jamming ${name}'s ${rigs} right now, so the base makes 25% less Alloy and Power until you deal with it. There is no timer.`;
  modal(`<div class="kicker siege-kicker">${ico('threat')} ${replay ? 'SIEGE' : 'SIEGE UNDER WAY'} · ${esc(name.toUpperCase())}</div>
    <h2 style="margin:2px 0 6px">STATIC is jamming ${esc(name)}</h2>
    ${caretOn() ? caretSayHtml(caretCardLines(lines), { dismiss: true, intro: SNS.caretIntroDue(caretState().seen, caretMode === 'brief') }) : `<p style="margin:0 0 10px">${esc(plain)}</p>`}
    <div class="kv kv-wrap"><span>Costing you</span><b data-siegelost="rate"></b></div>
    <div class="kv kv-wrap"><span>Lost so far</span><b data-siegelost="total"></b></div>
    <div class="kv kv-wrap"><span>Break it</span><b>A fight at ${esc(name)} after a ${warn} s warning. Hold: about ${mins} min of income plus Salvage and Data.</b></div>
    <div class="kv kv-wrap"><span>Leave to turrets</span><b class="${pre.holds ? 'sw-ok' : 'sw-bad'}">${esc(siegeTurretWords(pre))}</b></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn primary" data-act="siege_show">Show me</button><button class="btn" data-act="closemodal">Got it</button></div>
    <div class="small mute" style="margin-top:8px">The red bar at the top keeps count on every screen until the siege ends. The ? on the siege card opens this again.</div>`, 'intro-box siege-box');
  caretPlayIn($('modal'));
  siegeLive($('modal'));
}
// Once per save, when the player can read it: never over a fight, another card, build or move mode, or the camp view
function siegeCardDue(now) {
  if (!S || !S.siege || S.raid || !S.siege.surfaced || caretHeard('siege') || cardBlocked()) return false;
  return now - modalClosedAt > 2500 && now - lastInputAt > 1000;
}
function staticWatchHtml() {
  const att = SNS.staticAttention(S);
  if (att.key === 'unaware') return '';
  const cls = { quiet: 'gd', watching: 'am', massing: 'red', assault: 'red', siege: 'red', silent: 'pu' }[att.key] || '';
  const sk = S.skirmish, wait = SNS.radioSilenceWait(S);
  const busy = sk && (sk.warnT > 0 || sk.sweepActive);
  const mode = SNS.broadcastMode(S);
  const need = SNS.hqTurretsNeeded(SNS.planSweep(S, sk || {})), have = SNS.homeTurretCount(S);
  const lock = busy || wait > 0;
  const dial = [
    ['dark', 'Dark', 'No scouts and no new sieges: SIGNAL’s entry in STATIC’s ledger goes stale. A siege already camped stays until you settle it. Data −25%.'],
    ['normal', 'Normal', 'STATIC camps outside one of your bases roughly every 16 hours of real time, never more than one at a time and never less than 10 hours apart.'],
    ['loud', 'Loud', 'STATIC flags SIGNAL as a priority: a siege roughly every 10 hours (6 at the soonest) with one more attacker, payouts ×1.25. Data +25%.'],
  ].map(([m, lbl, tip]) => `<button class="bd-opt${mode === m ? ' on' : ''}" data-act="broadcast" data-m="${m}" ${mode === m || lock ? 'disabled' : ''} title="${esc(tip + (mode === m ? '' : ' Switching takes the relay 10 minutes to re-tune.'))}">${lbl}</button>`).join('');
  const sp = SNS.spoofCheck(S);
  const spTip = sp.ok
    ? `File a fake shortfall against Forward Command. STATIC sends a collection team now (${SNS.START_WARN} s warning) instead of camping one later, sized to the heat it has built: ${Math.round(Math.min(1, (sk.heat || 0) / 100) * 100)}% strength and payout.`
    : sp.reason;
  const holdTip = mode === 'dark' || S.siege ? '' : ` Turrets to hold a siege on their own: ${have}/${need}.`;
  // A Base Defense team on the radar (any faction) is the thing actually massing: the chip names it, not STATIC's
  // siege meter, which is a separate system with nothing on the map yet. The turret count is for STATIC sieges only.
  const radar = defenseAlertUp() && !busy ? SNS.defenseView(S).alert : null;
  const chip = radar
    ? `<span class="chip red" title="${esc(`${radar.factionName} is on the radar from the ${radar.flankLabel}. Answer it on the Base Defense card.`)}">${ico('threat')} ${esc(radar.factionName)}: Massing</span>`
    : `<span class="chip ${cls}" title="${esc(att.tip + holdTip)}">${ico('threat')} STATIC: ${esc(att.text)}${mode === 'dark' || S.siege ? '' : ` <i class="${have >= need ? 'good' : 'mute'}">${ico('strike')}${have}/${need}</i>`}</span>`;
  return `${siegeCardHtml()}<div class="sk-watch">
    ${chip}
    <span class="bdial" role="group" aria-label="Broadcast" title="How loudly SIGNAL broadcasts">${dial}</span>
    ${mode === 'dark' ? '' : `<button class="btn sm ghost" data-act="spoof" ${sp.ok ? '' : 'disabled'} title="${esc(spTip)}">Spoof</button>`}
    ${wait > 0 && !busy ? `<span class="mute" title="The relay is re-tuning">${ico('time')}${Math.ceil(wait / 60)}m</span>` : ''}
  </div>`;
}

// Counter-Sweep alert: shown on every screen (not just the base view), with the incoming team, how an unattended
// outpost will fare, a one-click jump, and a closing line once the sweep resolves anywhere
const SWEEP_ROLE_NAME = { breacher: 'Breacher', jammer: 'Jammer', lancer: 'Lancer', scrapper: 'Scrapper', sniper: 'Sniper', rocket: 'Rocketeer' };
function sweepTeamText(plan) {
  if (!plan) return '';
  const n = {};
  for (const r of plan.roles) n[r] = (n[r] || 0) + 1;
  return Object.entries(n).map(([k, v]) => `${v > 1 ? v + '× ' : ''}${SWEEP_ROLE_NAME[k] || k}`).join(' · ');
}
let lastSweepOutcome = null;
function renderSweepBanner() {
  const el = $('sweepbanner');
  if (!el) return;
  const sk = S && S.skirmish;
  const op = S && SNS.activeOutpost(S);
  const warn = sk && !sk.sweepActive && sk.warnT > 0;
  const live = sk && sk.sweepActive && !op?.offline;
  const outcome = sk && sk.outcome;
  const scouts = sk && !op && sk.probing ? sk.raiders.filter(r => r.probe && !r.leaving) : [];
  const probing = !warn && !live && scouts.length > 0 && screen === 'base';
  if (!sk || S.raid || (screen === 'base' && (buildMode || moveMode)) || (!warn && !live && !outcome && !probing)) { el.hidden = true; return; }
  el.hidden = false;
  el.classList.toggle('ov', screen !== 'base');
  const settled = !warn && !live && !probing && !!outcome;
  el.classList.toggle('done', settled);
  el.classList.toggle('good', !warn && !live && !probing && outcome && outcome.kind === 'win');
  el.classList.toggle('info', !warn && !live && !probing && outcome && outcome.kind === 'info');
  el.classList.toggle('probe', probing);
  el.classList.toggle('alarm', !!warn);
  const here = (S.activeBase || 'hq') === (sk.targetBaseId || 'hq');
  const onBase = screen === 'base';
  const tgtName = sk.targetBaseName || 'Forward Command';
  if (probing) {
    setHtml('sweepbanner', `
      <div class="sw-txt"><b>◌ STATIC scouts · ${esc(sk.probing.dir || 'perimeter')} perimeter · ${scouts.length}</b>
      <span class="sw-tip">Testing your defences. Harmless: shoot them for intact salvage, or let them go.</span></div>`);
  } else if (warn) {
    const plan = sk.plan;
    const atHq = !sk.targetBaseId || sk.targetBaseId === 'hq';
    const tgtOp = !atHq && S.outposts ? S.outposts[sk.targetBaseId] : null;
    const need = atHq ? SNS.hqTurretsNeeded(plan) : SNS.sweepTurretsNeeded(plan);
    const have = atHq ? SNS.homeTurretCount(S) : SNS.outpostTurretCount(tgtOp);
    const odds = have >= need
      ? `<i class="sw-ok">Unattended: ${have}/${need} turrets, it holds</i>`
      : `<i class="sw-bad">Unattended: ${have}/${need} turrets, ${atHq ? 'STATIC confiscates output' : 'it falls'}</i>`;
    const tCost = SNS.turretCost(S), canTurret = tCost && SNS.canAfford(S, tCost);
    const btn = !here
      ? `<button class="btn sm primary" data-act="sweep_jump" data-id="${esc(sk.targetBaseId || 'hq')}">Jump to defend</button>`
      : !onBase ? `<button class="btn sm primary" data-act="sweep_jump" data-id="${esc(sk.targetBaseId || 'hq')}">Back to the base</button>`
      : (tCost ? `<button class="btn sm buy" data-act="build_start" data-id="turret" ${canTurret ? '' : 'disabled'}>+ Defense Turret</button>` : '');
    const stakes = atHq
      ? `Hold it: about ${Math.max(1, Math.round(SNS.ASSAULT_REWARD_SECS / 60 * (sk.assaultPay || 1)))} minutes of income plus Salvage and Data. Lose: STATIC confiscates up to 10 minutes of Forward Command’s output.`
      : `Hold it: about ${Math.max(1, Math.round(SNS.ASSAULT_REWARD_SECS / 60 * (sk.assaultPay || 1)))} minutes of income. Lose the relay and the outpost is occupied.`;
    setHtml('sweepbanner', `
      <div class="sw-txt"><b>⚠ STATIC ASSAULT · ${esc(tgtName)} · from the ${esc((sk.warnDir || 'perimeter').toLowerCase())} in ${Math.ceil(sk.warnT)}s</b>
      <span>${esc(sweepTeamText(plan))} · ${odds}</span>
      <span class="sw-tip">${stakes} ${tapWord(1)} attackers to fire the Precision Laser.</span></div>${btn}`);
  } else if (live) {
    const left = sk.raiders ? sk.raiders.filter(r => !r.leaving).length : 0;
    const roles = (sk.raiders || []).map(r => r.role).filter(r => r === 'breacher' || r === 'jammer');
    const jammed = (sk.turrets || []).filter(t => t.jammed).length;
    const btn = !onBase ? `<button class="btn sm primary" data-act="sweep_jump" data-id="${esc(S.activeBase || 'hq')}">Back to the base</button>` : '';
    const pct = Math.ceil(100 * (op ? 1 - (sk.relayHp ?? 1) : (sk.breach || 0)));
    setHtml('sweepbanner', `
      <div class="sw-txt"><b>⚠ STATIC ASSAULT · ${left} attacker${left === 1 ? '' : 's'} left${roles.length ? ' · ' + roles.map(r => SWEEP_ROLE_NAME[r]).join(' + ') + ' still up' : ''}</b>
      <span>${op ? 'Relay damage' : 'Breach'} <span class="sw-meter"><i style="width:${pct}%"></i></span> ${pct}%${jammed ? ` · <i class="sw-bad">${jammed} turret${jammed === 1 ? '' : 's'} jammed</i>` : ''}</span>
      <span class="sw-tip">${tapWord(1)} attackers: ${SNS.ASSAULT_SNIPE_DMG} damage a shot, a Breacher takes three.${laserHeatTxt()}</span></div>${btn}`);
  } else {
    const mark = outcome.kind === 'win' ? '✓' : outcome.kind === 'info' ? '◌' : '✕';
    setHtml('sweepbanner', `<div class="sw-txt"><b>${mark} ${esc(fmtNums(outcome.text))}</b></div>`);
  }
}

// Beryl (8 Dec 2026, design section 15): build times, the shortfall line and the Finish row. Beryl is never spent here
// without a button press: a shortfall is shown first, and "Fill and build" is the confirm.
const fmtSecs = secs => `${Math.floor(secs / 60)}:${String(Math.round(secs) % 60).padStart(2, '0')}`;
function shortfallLine(cost) {
  const q = cost ? SNS.shortfallQuote(S, cost) : null;
  if (!q || !Object.keys(q.missing).length) return '';
  const parts = Object.keys(q.missing).map(r => `${fmt(q.missing[r])} ${RES_NAME[r] || r}`).join(' and ');
  return `<span class="short-line${q.ok ? '' : ' warn'}">Short ${esc(parts)}. ${q.ok ? `Beryl fills it for ${q.beryl}, paid only when you confirm.` : `Filling it needs ${q.beryl} Beryl; you have ${q.have}.`}</span>`;
}
function buildConfirmHtml(ok, cost) {
  const q = cost ? SNS.shortfallQuote(S, cost) : null, short = !!(q && Object.keys(q.missing).length);
  if (ok && short && q.ok) return `<button class="btn buy" data-act="build_fill" data-beryl="${q.beryl}" title="Pays the missing resources with ${fmt(q.beryl)} Beryl">✓ Fill and build · ${ico('keys')}${fmt(q.beryl)}</button>`;
  return `<button class="btn buy" data-act="build_confirm" ${ok && !short ? '' : 'disabled'}>✓ Build Here</button>`;
}
function finishRowHtml() {
  const L = SNS.activeLayout(S), ids = Object.keys(L).filter(id => L[id] && L[id].status === 'building');
  if (!ids.length) return '';
  return `<div class="finish-row">${ids.map(id => {
    const q = SNS.finishNowQuote(S, id), nm = id.startsWith('turret') ? 'Defense Turret' : SNS.BASE_BUILDINGS[id].name;
    return `<button class="btn ${q.ok ? 'buy' : ''} finish-btn" data-act="finish_now" data-id="${esc(id)}" ${q.ok ? '' : 'disabled'} title="${esc(`${nm}: ${fmtSecs(q.secs)} left. Finish it now for ${fmt(q.price)} Beryl, or let the drone finish it free.`)}">Finish ${esc(nm)} · ${ico('keys')}${fmt(q.price)} Beryl <span class="mute">(${fmtSecs(q.secs)} left)</span></button>`;
  }).join('')}</div>`;
}
// Ruling 247 (#803) & Ruling 249 Part D / Codex R2 High #1:
// Optional Google Play Billing for Beryl packs AND 5 non-consumable QoL/cosmetic SKUs (SnsBillingPlugin.java).
// Codex R5: one source of truth. The native plugin records each Play-verified Beryl pack in its grant journal (a file read back from disk)
// BEFORE it consumes the purchase. The game credits only from that journal (SNS.creditJournal): every entry whose token is not in the
// campaign's applied set (S.iap.applied) adds its Beryl and its token in one save, rolled back together if the save fails.
// Never hardcodes $ prices; displays live localized prices ONLY when SnsBilling returns them on native Android.
const BERYL_STORE_SKUS = [
  { productId: 'sns_beryl_small',    packId: 'small',    beryl: 80,   baseBeryl: 80,   bonusPct: 0,  gems: 1 },
  { productId: 'sns_beryl_standard', packId: 'standard', beryl: 550,  baseBeryl: 500,  bonusPct: 10, gems: 2 },
  { productId: 'sns_beryl_large',    packId: 'large',    beryl: 1440, baseBeryl: 1200, bonusPct: 20, gems: 3 },
  { productId: 'sns_beryl_vault',    packId: 'vault',    beryl: 3750, baseBeryl: 3000, bonusPct: 25, gems: 4 },
];
const NON_CONSUMABLE_SKUS = [
  { productId: 'sns_commanders_convenience', packId: 'commanders_convenience', aliases: ['commanders_convenience'], name: "Commander's Convenience", desc: 'Doubles your offline cap and auto-collects supply pods, and includes all 3 hull paints. Already own a paint? The price is for the offline cap and auto-collect. Zero combat stats.', paintIds: ['solar_gold', 'stealth_obsidian', 'glacier'] },
  { productId: 'sns_paint_solar_gold',       packId: 'solar_gold',             aliases: ['solar_gold', 'paint_solar_gold'], name: 'Solar Gold Paint',        desc: 'Gold hull & beacon finish for bases and dropships.', paintIds: ['solar_gold'] },
  { productId: 'sns_paint_stealth_obsidian', packId: 'stealth_obsidian',       aliases: ['stealth_obsidian', 'paint_stealth_obsidian'], name: 'Stealth Obsidian Paint',  desc: 'Matte obsidian hull finish with cyan trim.',         paintIds: ['stealth_obsidian'] },
  { productId: 'sns_paint_kestrel_frost',    packId: 'kestrel_frost',          aliases: ['kestrel_frost', 'paint_kestrel_frost'], name: 'Kestrel Frost Paint',     desc: 'Arctic hull finish for bases and dropships.',        paintIds: ['glacier'] },
  { productId: 'sns_paint_bundle',           packId: 'paint_bundle',           aliases: ['paint_bundle'], name: 'Hull Paint Bundle',       desc: 'All three premium hull finishes together.',          paintIds: ['solar_gold', 'stealth_obsidian', 'glacier'] },
];
function normalizeEntitlementPackId(rawId) {
  const s = String(rawId || '').trim();
  if (!s) return '';
  return s.replace(/^paint_(solar_gold|stealth_obsidian|kestrel_frost)$/, '$1');
}
function findEntitlementMeta(productId, packId) {
  const pid = String(productId || '').trim();
  const pk = String(packId || '').trim();
  const npid = normalizeEntitlementPackId(pid);
  const npk = normalizeEntitlementPackId(pk);
  return NON_CONSUMABLE_SKUS.find(m =>
    (pid && (m.productId === pid || m.packId === pid || m.packId === npid || (m.aliases && m.aliases.includes(pid)))) ||
    (pk && (m.productId === pk || m.packId === pk || m.packId === npk || (m.aliases && m.aliases.includes(pk))))
  ) || null;
}
function applyEntitlementPackId(rawId, extraProductId) {
  if (!S) return false;
  const id = String(rawId || '').trim();
  const pid = String(extraProductId || '').trim();
  const meta = findEntitlementMeta(pid || id, id || pid);
  if (!meta && !id && !pid) return false;
  S.entitlements = S.entitlements || {};
  let changed = false;
  const keys = new Set();
  if (id) { keys.add(id); keys.add(normalizeEntitlementPackId(id)); }
  if (pid) { keys.add(pid); keys.add(normalizeEntitlementPackId(pid)); }
  if (meta) {
    keys.add(meta.packId);
    keys.add(meta.productId);
    if (Array.isArray(meta.aliases)) meta.aliases.forEach(a => keys.add(a));
  }
  for (const k of keys) {
    if (k && !S.entitlements[k]) { S.entitlements[k] = true; changed = true; }
  }
  if (meta && meta.paintIds) unlockPaintIds(meta.paintIds);
  return changed;
}
const LEGACY_BILLING_CACHE_KEY = 'sns_billing_tokens_v1';   // the old auxiliary token cache: never read again, removed so it cannot confuse a later build
try { localStorage.removeItem(LEGACY_BILLING_CACHE_KEY); } catch (_) { /* storage unavailable */ }
const billingState = { checked: false, loading: false, restoring: false, available: false, products: [], entitlements: [], buyingId: null, listenerBound: false, queryFailed: false };
function getBillingPlugin() {
  try {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
    return (C.Plugins && C.Plugins.SnsBilling) || null;
  } catch (_) { return null; }
}
function entitlementOwned(meta) {
  if (!meta) return false;
  const ent = (S && S.entitlements) || {};
  const canon = findEntitlementMeta(meta.productId, meta.packId) || meta;
  if (ent[canon.packId] || ent[canon.productId] || ent[meta.packId] || ent[meta.productId]) return true;
  if (Array.isArray(canon.aliases) && canon.aliases.some(a => ent[a])) return true;
  if (Array.isArray(canon.paintIds) && canon.paintIds.length && canon.paintIds.every(pid => cosm.owned.includes(pid))) return true;
  return false;
}
function unlockPaintIds(paintIds) {
  if (!Array.isArray(paintIds) || !paintIds.length) return;
  let changed = false;
  for (const pid of paintIds) {
    if (PAINT_OPTS.some(p => p.id === pid) && !cosm.owned.includes(pid)) { cosm.owned.push(pid); changed = true; }
  }
  if (changed) saveCosmetics();
}
function syncNativeEntitlements(entIds) {
  if (!S || !Array.isArray(entIds) || !entIds.length) return 0;
  let added = 0;
  for (const rawId of entIds) {
    const pid = String(rawId || '').trim();
    if (!pid) continue;
    if (applyEntitlementPackId(pid)) added++;
  }
  if (added > 0) save();
  return added;
}
// Store upgrades (non-consumables) are idempotent flags that Play re-reports on every restore, so they need no journal: they are applied
// from the entitlements list, and from non-consumable grants, by syncNativeEntitlements().
function applyEntitlementGrants(grants, entIds) {
  const ids = Array.isArray(entIds) ? entIds.slice() : [];
  for (const g of Array.isArray(grants) ? grants : []) {
    if (!g) continue;
    const meta = findEntitlementMeta(g.productId ? String(g.productId) : '', g.packId);
    if (meta || g.consumable === false) ids.push(String((meta && meta.productId) || g.productId || ''));
  }
  return syncNativeEntitlements(ids);
}
// Credits every journal entry the campaign has not applied yet. Serialised, so a purchase, a restore and the boot check never overlap.
let billingReconcileChain = Promise.resolve();
function reconcileGrantJournal(plugin) {
  const run = async () => {
    const out = { ok: false, added: 0, failedSave: false, journalError: false, skipped: 0 };
    const P = plugin || getBillingPlugin();
    if (!S || !P || typeof P.getGrantJournal !== 'function') { out.journalError = true; return out; }
    let res = null;
    try { res = await P.getGrantJournal(); } catch (_) { res = null; }
    if (!res || res.ok !== true || !Array.isArray(res.entries)) { out.journalError = true; return out; }
    const credit = SNS.creditJournal(S, res.entries, () => save());
    if (credit.failedSave) {
      out.failedSave = true;
      toast('Could not save, so your purchase was not added yet. It is safe and is added on the next try.');
      updateBillingModalDom();
      return out;
    }
    out.ok = true; out.added = credit.added;
    out.skipped = Array.isArray(credit.skipped) ? credit.skipped.length : 0;   // Codex R6 #4: a rejected entry must reach the restore verdict
    if (credit.added > 0) {
      berylChipFlash(true);
      if (typeof SFX !== 'undefined' && SFX.play) SFX.play('jackpot');
      toast(`+${fmt(credit.added)} Beryl received!`);
      renderAll();
    }
    updateBillingModalDom();
    return out;
  };
  const p = billingReconcileChain.then(run, run);
  billingReconcileChain = p.catch(() => {});
  return p;
}
function updateBillingModalDom() {
  const el = $('modal') && $('modal').querySelector('.beryl-store');
  if (el) el.outerHTML = berylStoreHtml();
  const pr = $('modal') && $('modal').querySelector('.paint-row');
  if (pr) pr.outerHTML = paintRowHtml();
}
function bindBillingListener(P) {
  if (!P || billingState.listenerBound || typeof P.addListener !== 'function') return;
  billingState.listenerBound = true;
  try {
    P.addListener('purchaseUpdated', res => {
      if (!res) return;
      const unlocked = applyEntitlementGrants(res.grants, res.entitlements);
      if (unlocked > 0) { toast(`${unlocked} store upgrade${unlocked === 1 ? '' : 's'} unlocked!`); renderAll(); updateBillingModalDom(); }
      if (Array.isArray(res.recorded) && res.recorded.length) reconcileGrantJournal(P);
    });
  } catch (_) {}
}
async function restoreBillingPending(manual) {
  const P = getBillingPlugin();
  const restoreFn = P && (manual && typeof P.restorePurchases === 'function' ? P.restorePurchases : P.restorePending);
  if (!P || typeof restoreFn !== 'function') {
    if (manual) toast('Google Play Billing is not available on this device.');
    return;
  }
  bindBillingListener(P);
  if (manual) { billingState.restoring = true; updateBillingModalDom(); }
  try {
    let res = null;
    try { res = await restoreFn.call(P, { autoConsume: false }); } catch (_) { res = null; }
    const unlocked = res ? applyEntitlementGrants(res.grants, res.entitlements) : 0;
    if (unlocked > 0) { renderAll(); updateBillingModalDom(); }
    // The journal is credited even when the Play query failed (offline start): it is on this device already.
    const credit = await reconcileGrantJournal(P);
    const outcome = SNS.billingRestoreOutcome(res, credit, unlocked);
    if (manual) toast(outcome.text);
  } catch (_) {
    if (manual) toast('Could not finish, try again.');
  } finally {
    if (manual) { billingState.restoring = false; updateBillingModalDom(); }
  }
}
async function refreshBillingProducts() {
  const P = getBillingPlugin();
  if (!P) {
    billingState.checked = true; billingState.loading = false; billingState.available = false; billingState.products = []; billingState.entitlements = []; billingState.queryFailed = false;
    return;
  }
  if (billingState.loading) return;
  billingState.loading = true;
  bindBillingListener(P);
  try {
    const av = typeof P.isAvailable === 'function' ? await P.isAvailable() : { available: false };
    billingState.available = !!(av && av.available);
    billingState.products = [];
    billingState.entitlements = [];
    billingState.queryFailed = false;
    if (billingState.available && typeof P.queryProducts === 'function') {
      const allIds = Array.from(new Set([
        ...(Array.isArray(av.skus) ? av.skus : []),
        ...BERYL_STORE_SKUS.map(m => m.productId),
        ...NON_CONSUMABLE_SKUS.map(m => m.productId),
      ]));
      const q = await P.queryProducts({ productIds: allIds });
      if (q && q.ok && Array.isArray(q.products)) {
        const berylOrder = BERYL_STORE_SKUS.map(m => m.productId);
        const entOrder = NON_CONSUMABLE_SKUS.map(m => m.productId);
        const priced = q.products.filter(p => p && typeof p.price === 'string' && p.price.trim().length > 0);
        billingState.products = priced
          .filter(p => BERYL_STORE_SKUS.some(m => m.productId === p.productId || m.packId === p.packId))
          .map(p => {
            const meta = BERYL_STORE_SKUS.find(m => m.productId === p.productId || m.packId === p.packId) || {};
            return {
              productId: p.productId,
              packId: p.packId || meta.packId || '',
              beryl: Number(p.beryl) || meta.beryl || 0,
              baseBeryl: Number(p.baseBeryl) || meta.baseBeryl || Number(p.beryl) || 0,
              bonusPct: Number(p.bonusPct) || meta.bonusPct || 0,
              price: p.price.trim(),
              gems: meta.gems || 1,
            };
          })
          .filter(p => p.beryl > 0)
          .sort((a, b) => {
            const ia = berylOrder.indexOf(a.productId), ib = berylOrder.indexOf(b.productId);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
          });
        billingState.entitlements = priced
          .filter(p => !!findEntitlementMeta(p.productId, p.packId))
          .map(p => {
            const meta = findEntitlementMeta(p.productId, p.packId);
            return {
              productId: p.productId,
              packId: meta.packId,
              aliases: meta.aliases || null,
              name: meta.name,
              desc: meta.desc,
              paintIds: meta.paintIds || null,
              price: p.price.trim(),
            };
          })
          .sort((a, b) => {
            const ia = entOrder.indexOf(a.productId), ib = entOrder.indexOf(b.productId);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
          });
      } else {
        billingState.queryFailed = true;
      }
      restoreBillingPending(false);
    }
  } catch (_) {
    billingState.queryFailed = true;
  } finally {
    billingState.checked = true;
    billingState.loading = false;
    updateBillingModalDom();
  }
}
async function buyBerylPack(productId) {
  const P = getBillingPlugin();
  if (!P || !billingState.available || billingState.buyingId) return;
  const prod = billingState.products.find(p => p.productId === productId) || billingState.entitlements.find(p => p.productId === productId);
  if (!prod) return;
  billingState.buyingId = productId;
  updateBillingModalDom();
  try {
    const res = await P.purchase({ productId, autoConsume: false });
    const recorded = res && Array.isArray(res.recorded) && res.recorded.length > 0;
    const unlocked = res ? applyEntitlementGrants(res.grants, res.entitlements) : 0;
    if (unlocked > 0) { toast(`${unlocked} store upgrade${unlocked === 1 ? '' : 's'} unlocked!`); renderAll(); updateBillingModalDom(); }
    if (recorded || unlocked > 0 || (res && Array.isArray(res.errors) && res.errors.length && res.status !== 'cancelled')) {
      const credit = recorded ? await reconcileGrantJournal(P) : null;
      if (res.errors && res.errors.length) toast(recorded && credit && credit.ok ? 'Your purchase was added. Tap Restore purchases to finish it on Google Play.' : 'Could not finish your purchase. Nothing was lost: tap Restore purchases to try again.');
    } else if (res && res.status === 'pending') {
      toast('Purchase pending — it will be delivered automatically when Play clears it.');
    } else if (res && res.status === 'cancelled') {
      toast('Purchase cancelled.');
    } else if (res && (res.status === 'already_granted' || res.status === 'already_owned')) {
      toast('Already owned — restoring via Play Store.');
      await restoreBillingPending(false);
    } else if (res && !res.ok) {
      toast(res.message || 'Store purchase could not be completed.');
    }
  } catch (_) {
    toast('Store purchase could not be completed.');
  } finally {
    billingState.buyingId = null;
    updateBillingModalDom();
  }
}
function berylStoreHtml() {
  const bal = fmt(SNS.berylBalance(S));
  const liveBeryl = billingState.available && billingState.products.length > 0;
  const liveEnt = billingState.available && billingState.entitlements.length > 0;
  const busy = !!billingState.buyingId || !!billingState.restoring;
  const restoreRow = billingState.available
    ? `<div class="store-restore-row"><span class="small mute">Switched devices or reinstalled?</span><button class="btn sm" data-act="restore_purchases" ${busy ? 'disabled' : ''}>${billingState.restoring ? 'Restoring…' : 'Restore Purchases'}</button></div>`
    : '';
  if (liveBeryl || liveEnt) {
    const berylHtml = liveBeryl ? `<div class="beryl-packs">${billingState.products.map(p => {
        const isBuying = billingState.buyingId === p.productId;
        return `<button class="btn beryl-pack" data-act="buy_beryl_pack" data-sku="${esc(p.productId)}" ${busy ? 'disabled' : ''} title="${esc(`Buy ${fmt(p.beryl)} Beryl for ${p.price} via Google Play`)}"><span class="gem-stack g${p.gems}">${Array.from({ length: p.gems }, () => ico('keys')).join('')}</span><span class="bp-amt">${fmt(p.beryl)} Beryl</span>${p.bonusPct ? `<span class="bp-sub">${fmt(p.baseBeryl)} + ${p.bonusPct}% bonus</span>` : ''}<span class="bp-price">${isBuying ? 'Processing…' : esc(p.price)}</span></button>`;
      }).join('')}</div>` : '';
    const entHtml = liveEnt ? `<div class="ent-section"><div class="small" style="font-weight:700;color:#e0f2fe">One-Time QoL &amp; Hull Paints</div><div class="ent-packs">${billingState.entitlements.map(e => {
        const owned = entitlementOwned(e), isBuying = billingState.buyingId === e.productId;
        return `<button class="ent-pack${owned ? ' owned' : ''}" data-act="buy_store_sku" data-sku="${esc(e.productId)}" ${busy || owned ? 'disabled' : ''}><b>${esc(e.name)}</b><small>${esc(e.desc)}</small><span class="ep-foot"><span>${owned ? '✓ Owned' : isBuying ? 'Processing…' : esc(e.price)}</span></span></button>`;
      }).join('')}</div></div>` : '';
    return `<div class="beryl-store"><div class="beryl-head">${ico('keys')}<b>Optional Store</b><span class="small mute">You have ${bal} Beryl · via Google Play</span></div>
      <div class="small mute">Beryl is earned free by playing. Optional packs &amp; cosmetics never buy stronger troops or raid wins.</div>
      ${entHtml}${berylHtml}${restoreRow}</div>`;
  }
  const sub = billingState.available && billingState.queryFailed ? 'Store unavailable right now · Beryl is earned by playing' : 'Beryl is earned by playing';
  return `<div class="beryl-store"><div class="beryl-head">${ico('keys')}<b>Beryl</b><span class="small mute">You have ${bal} · ${sub}</span></div>
    <div class="small mute">Beryl finishes a structure early, covers a shortfall when you confirm, and comes from tasks. Never buys combat power.</div>${restoreRow}</div>`;
}
function renderBuildBanner() {
  const el = $('buildbanner');
  if (!el) return;
  // beta.19: on a phone the panel steps aside while a spot is picked, so the plateau is tappable at any text size (D1)
  document.body.classList.toggle('placing', !!((buildMode || moveMode) && !S.raid && screen === 'base'));
  if ((!buildMode && !moveMode) || S.raid || screen !== 'base') { el.hidden = true; return; }
  if (moveMode && !buildMode) {
    el.hidden = false;
    el.classList.remove('bad');
    setHtml('buildbanner', `
    <div class="bb-txt">
      <b>${ico('base')} Move buildings</b>
      <span>${raidUsesTouch ? 'Tap a building or turret to pick it up' : 'Click a building or turret to pick it up · Esc when done'}</span>
    </div>
    <button class="btn" data-act="move_done">✓ Done</button>`);
    return;
  }
  const isTurret = buildMode === 'turret';
  const bName = isTurret ? 'Defense Turret' : SNS.BASE_BUILDINGS[buildMode].name;
  const bKind = isTurret ? 'strike' : SNS.BASE_BUILDINGS[buildMode].kind;
  const cost = moveId ? null : isTurret ? SNS.turretCost(S) : SNS.BUILDING_PLANS[buildMode].cost;
  const ok = !buildHover || buildHover.ok;
  const reason = buildHover && !buildHover.ok ? buildHover.reason : '';
  if (moveId) {
    const hintM = ok
      ? (raidUsesTouch ? 'Tap ground or drag the hologram, then tap Move Here' : 'Click open ground to set it down · Right-click / Esc to leave it where it is')
      : `Blocked: ${reason}`;
    el.hidden = false;
    el.classList.toggle('bad', !ok);
    setHtml('buildbanner', `
    <div class="bb-txt">
      <b>${ico(bKind)} Moving ${esc(bName)} <span class="cost">Free</span></b>
      <span>${esc(hintM)}</span>
    </div>
    <button class="btn buy" data-act="build_confirm" ${ok ? '' : 'disabled'}>✓ Move Here</button>
    <button class="btn" data-act="build_cancel">✕ Cancel</button>`);
    return;
  }
  const PL = window.SNS_GUIDE_TEXT.place;
  const hint = ok
    ? (raidUsesTouch ? PL.touch : PL.mouse)
    : PL.blocked.replace('{reason}', reason);
  el.hidden = false;
  el.classList.toggle('bad', !ok);
  setHtml('buildbanner', `
    <div class="bb-txt">
      <b>${ico(bKind)} Placing ${esc(bName)} <span class="cost">${cost ? costStr(cost) : ''}</span></b>
      <span>${esc(hint)}</span>${shortfallLine(cost)}
    </div>
    ${buildConfirmHtml(ok, cost)}
    <button class="btn" data-act="build_cancel">✕ Cancel</button>`);
}

// 8 Dec 2026 (owner): a build or upgrade without the resources offers to buy the shortfall with Beryl. The dialog lists each
// missing resource and its Beryl, the total and the balance. Nothing is spent until its confirm: the confirm re-runs the
// action with the fill armed (buildings: the placement commit pays; dropships and upgrades: the action pays at once).
// Codex #799 #5: reconcile row rounding so displayed rows always sum to q.beryl, and re-check live price on confirm so
// production ticking while the modal is open never silently charges a different Beryl amount than displayed.
let fillPending = null, buildFillArmed = null;
function reconcileFillRows(q) {
  const keys = Object.keys(q.missing || {}), rows = Object.assign({}, q.rows || {});
  let sum = keys.reduce((a, r) => a + (rows[r] || 0), 0);
  if (keys.length && sum !== q.beryl) {
    const order = keys.slice().sort((a, b) => (rows[b] || 0) - (rows[a] || 0));
    let diff = sum - q.beryl, guard = 0;
    while (diff !== 0 && guard++ < 64) {
      const r = order[guard % order.length];
      if (diff > 0 && rows[r] > 1) { rows[r]--; diff--; }
      else if (diff < 0) { rows[r]++; diff++; }
    }
  }
  return rows;
}
function fillDialog(o) {
  const q = SNS.shortfallQuote(S, o.cost);
  const dispRows = reconcileFillRows(q);
  const rows = Object.keys(q.missing).map(r => `<div class="fill-row">${ico(r)}<span><b>${fmt(q.missing[r])} ${esc(RES_NAME[r] || r)}</b> missing</span><span class="mute">${fmt(dispRows[r])} Beryl</span></div>`).join('');
  const short = Math.max(0, q.beryl - q.have);
  fillPending = { what: o.what, cost: o.cost, onConfirm: o.onConfirm, quotedBeryl: q.beryl };
  const storeOpen = billingState.available && billingState.products.length > 0;
  const updNote = o.updatedFrom != null ? `<div class="fill-updated">Price updated while open: <b>${fmt(o.updatedFrom)} → ${fmt(q.beryl)} Beryl</b> as resources came in. Confirm the updated price below.</div>` : '';
  modal(`<h2>Buy the missing resources with Beryl?</h2>
    <p class="small mute">${esc(o.what)} costs more than you have. Beryl covers the shortfall: about 1 Beryl per ${SNS.BERYL.unitsPerBeryl} missing units (1 per ${SNS.BERYL.dataUnitsPerBeryl} for Data), cheaper per unit for big shortfalls, and never more than ${fmt(SNS.BERYL_CAP)} Beryl.</p>
    ${updNote}
    <div class="fill-rows">${rows}</div>
    <div class="fill-line"><span>Beryl cost</span><b>${ico('keys')} ${fmt(q.beryl)}</b></div>
    <div class="fill-line"><span>You have</span><b>${fmt(q.have)} Beryl</b></div>
    ${q.ok
      ? `<button class="btn buy fill-go" data-act="fill_confirm">Buy with Beryl (${fmt(q.beryl)})</button>`
      : `<div class="fill-short">Short by ${fmt(short)} Beryl</div>${storeOpen ? '<button class="btn primary fill-go" data-act="fill_store">Get Beryl in Settings</button>' : '<p class="small mute">Beryl is earned by playing: daily claims, tasks and wave drops.</p>'}`}
    <button class="btn fill-go" data-act="fill_cancel">Cancel</button>`, 'fill-box');
}
// R221 / Ruling 222 / Codex #799 #1 & #2: Google Play review prompt after a WON raid once due.
// Persists an install-local flag (sns_review_asked_v1) so Reset Progress / save import can never re-trigger it,
// enforces single-flight protection, and rechecks full UI readiness after the 1.5s delay before invoking SnsReview.
const REVIEW_ASKED_KEY = 'sns_review_asked_v1';
let reviewInFlight = false, reviewTimer = 0;
function reviewAskedLocal() { try { return localStorage.getItem(REVIEW_ASKED_KEY) === '1'; } catch (_) { return false; } }
function reviewReadyNow() {
  if (!S || S.raid || document.hidden || turnGate) return false;
  if ($('modal') && $('modal').innerHTML.trim()) return false;
  if (buildMode || moveMode || moveId || liveFight()) return false;
  if ((meetEl && !meetEl.hidden) || (coachEl && !coachEl.hidden)) return false;
  if (siegeCardDue(performance.now()) || introQ.some(id => id === screen)) return false;
  return true;
}
// ---- Wave 5 slice 2 (22 Dec 2026): Base Defense card, panel and the siege radar ----
// The radar (basedef_v2.js through SNS_WAVE5_BRIDGE) sends a home siege every 30 to 45 minutes of play once the guide is done and a turret
// stands. It never has a timer: an alert waits as long as the player likes. Auto-Defend settles it at once; nothing is ever lost, a loss
// only jams output a little for 5 minutes. The live fight has no renderer yet, so it is not offered.
let defNoticedId = '';
// what the card and panel show, at the grain the player sees (minutes), so the console is not redrawn every second
function defenseSig() {
  if (!SNS.defenseView) return '';
  const v = SNS.defenseView(S);
  return v ? [v.phase, v.alert ? v.alert.id + ':' + v.alert.defensePower : '', v.power, v.turrets.map(t => t.id + t.role).join(','), defMins(v.nextAlertIn), v.fortified ? defMins(v.fortified.remainingSecs) : 0, v.interference ? defMins(v.interference.remainingSecs) : 0, v.stats.wins, v.stats.losses].join('|') : '';
}
function defMins(secs) { return Math.max(1, Math.round((secs || 0) / 60)); }
function defBountyLine(b) { return b ? [b.alloy ? `${fmt(b.alloy)} Alloy` : '', b.power ? `${fmt(b.power)} Power` : '', b.salvage ? `${fmt(b.salvage)} Salvage` : '', b.beryl ? `${b.beryl} Beryl` : ''].filter(Boolean).join(' · ') : ''; }
function defenseAlertUp() { const v = !S.raid && !S.siege && SNS.defenseView ? SNS.defenseView(S) : null; return !!(v && v.alert && v.turrets.length); }   // an alert rides above the build cards so a phone sees it without scrolling
let defLitUntil = 0;
function defenseCardHtml() {
  if (S.raid || S.siege || !SNS.defenseView || !(S.stage == null || S.stage >= SNS.STAGES.length)) return '';
  const v = SNS.defenseView(S);
  if (!v || !v.turrets.length) return '';
  const a = v.alert, buff = v.fortified ? `<em class="df-tag ok" title="${esc(v.fortified.label)}">Fortified ${defMins(v.fortified.remainingSecs)}m</em>` : v.interference ? `<em class="df-tag bad" title="${esc(v.interference.label)}">Interference ${defMins(v.interference.remainingSecs)}m</em>` : '';
  const head = `<div class="df-h">${ico('strike')}<b>Base Defense</b><span class="df-pow" title="Your turrets, barricades and garrisoned troops, as one number">Power ${fmt(v.power)}</span>${buff}<button class="btn sm ghost" data-act="def_open">Panel</button>${a ? '<button class="btn sm primary focus" data-act="def_auto">Auto-Defend</button>' : ''}</div>`;
  if (a) {
    const who = a.roster.map(r => `${r.count} ${esc(r.name.replace(/^STATIC /, ''))}${r.count === 1 ? '' : 's'}`).join(' · ');
    return `<div class="def-card alert${performance.now() < defLitUntil ? ' flash' : ''}">${head}
      <div class="df-line"><b>Radar: ${esc(a.factionName)} from the ${esc(a.flankLabel)}</b> · ${who}</div>
      <div class="df-line mute">Their strength ${fmt(a.attackerPower)} against your ${fmt(a.defensePower)} · ${a.autoOdds >= 1 ? 'sure to hold' : `about ${Math.round(a.autoOdds * 100)}% to hold`} on Auto-Defend. ${esc(a.stakes || 'Nothing is at risk.')}</div>
      <div class="df-opt df-btns"><button class="btn sm primary" data-act="def_live">Defend live</button><button class="btn sm" data-act="def_fort">Fortify</button></div>
      <div class="df-opt"><span>Auto-Defend pays about ${esc(defBountyLine(a.bountyAuto))} and a 30 minute output boost on a win. No timer: wait as long as you like.</span></div></div>`;
  }
  const last = v.last ? `<div class="df-line mute">${v.last.result === 'win' ? 'Held' : 'Pushed back'}: ${esc(v.last.coachLine || '')}</div>` : '';
  return `<div class="def-card">${head}<div class="df-line mute">Radar quiet. The next sweep is about ${defMins(v.nextAlertIn)} min of play away. Nothing is at risk.</div>${last}</div>`;
}
function defensePanelHtml() {
  const v = SNS.defenseView(S);
  if (!v) return '<h2>Base Defense</h2><p class="small mute">Not available.</p><button class="btn" data-act="def_close">Close</button>';
  const rows = v.turrets.length ? v.turrets.map(t => `<div class="df-turret"><b>${esc(t.label)}</b><div class="df-roles" role="group" aria-label="${esc(t.label)} role">${v.roles.map(r => `<button class="btn sm${r.id === t.role ? ' primary' : ''}" data-act="def_role" data-id="${esc(t.id)}" data-role="${esc(r.id)}" aria-pressed="${r.id === t.role}" title="${esc(r.name + ': ' + r.summary)}">${esc(r.short)}</button>`).join('')}</div></div>`).join('')
    : '<p class="small mute">Build a Defense Turret at Forward Command first.</p>';
  const roleHelp = v.roles.map(r => `<li><b>${esc(r.short)}</b> ${esc(r.summary)}</li>`).join('');
  const state = v.alert ? `Alert from the ${esc(v.alert.flankLabel)}: ${esc(v.alert.factionName)}. Answer it on the Base screen.` : `Quiet. Next sweep in about ${defMins(v.nextAlertIn)} min of play.`;
  return `<h2>Base Defense</h2>
    <p class="small mute">Radar: ${state} A siege never has a timer, never destroys a building and never takes a stockpile. Win for a bounty and a 30 minute output boost; lose and output dips 15% for 5 minutes.</p>
    <div class="fill-line"><span>Defense power</span><b>${fmt(v.power)}</b></div>
    <div class="fill-line"><span>Held / pushed back</span><b>${v.stats.wins} / ${v.stats.losses}</b></div>
    <div class="fill-line"><span>Barricades</span><b>${v.barricades}</b></div>
    <h3>Turret roles</h3><div class="df-turrets">${rows}</div><ul class="df-help">${roleHelp}</ul>
    ${v.last ? `<p class="small">${esc(v.last.coachLine || '')}</p>` : ''}
    <button class="btn fill-go" data-act="def_close">Close</button>`;
}
function defenseRefreshPanel() { if ($('modal').querySelector('.def-box')) modal(defensePanelHtml(), 'def-box'); }
// A new alert tells the player once, as a toast, wherever they are
function defenseNotice() {
  if (!S || S.raid || !SNS.defenseView) return;
  const v = SNS.defenseView(S), id = v && v.alert ? v.alert.id : '';
  if (!id) { return; }
  if (id === defNoticedId) return;
  defNoticedId = id;
  toast(`Radar: ${v.alert.factionName} is sweeping in from the ${v.alert.flankLabel}. Answer it at Forward Command. No timer.`);
}

// ---- Wave 5 slice 2e (22 Dec 2026): the live defense dock. Fortify (Blast Barricades and the approach funnel), the five-second brace, the fight with its
// four buttons (HQ Precision Laser, Perimeter Overcharge, Decoy Beacon, Scramble Dropship), and the result. The 3D side is world3d.js frameDefenseLayer.
// Aims are one tap: the laser takes the attacker nearest Forward Command, the Decoy goes out where the lead attacker is heading.
let fortOpen = false, fortSel = '', defPrevPhase = '', defDockStruct = '', defHidCons = false;
const DEF_ABIL = [['laser', 'HQ Laser', 'Burns the attacker nearest Forward Command.'], ['overcharge', 'Overcharge', 'Turrets fire 40% faster and barricades take less damage for 8 s.'], ['decoy', 'Decoy Beacon', 'Pulls attackers toward a beacon for 12 s.']];
// Wide frame for the field. On a short (phone landscape) screen the dock takes a band of the view, so the base is shifted away from the flank that is
// under attack: a northern wave puts the dock at the bottom and the HQ low-middle, a southern wave keeps the dock on top and the HQ high.
function defShort() { return innerHeight <= 480; }
function defFlank() { const v = SNS.defenseView && SNS.defenseView(S); return v && v.alert ? v.alert.flank : ''; }
function defCamWide() { try { const fl = defFlank(), z = defShort() ? (fl === 'north' ? -6 : fl === 'south' ? 6 : -2) : -2; if (window.World && World.focusPoint) World.focusPoint(0, z, 62, true); } catch (_) { /* no 3D view yet */ } }
function fortifyHtml(v) {
  const f = SNS.w5call('defenseFunnel', S), bl = SNS.w5call('barricadeList', S) || { items: [], max: 6 };
  if (!fortSel || !bl.items.some(b => b.id === fortSel)) fortSel = bl.items[0] ? bl.items[0].id : '';
  const sel = bl.items.find(b => b.id === fortSel), sealed = !!(f && f.sealed);
  const chips = bl.items.map(b => `<button class="btn sm${b.id === fortSel ? ' primary' : ''}" data-act="fort_sel" data-id="${esc(b.id)}" aria-pressed="${b.id === fortSel}">Mk ${b.level} · ${b.n}</button>`).join('');
  const nud = (l, dx, dz, da, t) => `<button class="btn sm" data-act="fort_nudge" data-dx="${dx}" data-dz="${dz}" data-da="${da}" aria-label="${t}">${l}</button>`;
  const pad = sel ? `<div class="dd-row dd-pad" role="group" aria-label="Move barricade">${nud('N', 0, -0.5, 0, 'Move north')}${nud('S', 0, 0.5, 0, 'Move south')}${nud('W', -0.5, 0, 0, 'Move west')}${nud('E', 0.5, 0, 0, 'Move east')}${nud('⟲', 0, 0, -0.26, 'Rotate left')}${nud('⟳', 0, 0, 0.26, 'Rotate right')}
    <button class="btn sm" data-act="fort_up" ${sel.upgradeCost ? '' : 'disabled'}>${sel.upgradeCost ? 'Upgrade ' + costNeed(sel.upgradeCost) : 'Max'}</button><button class="btn sm ghost" data-act="fort_rm">Remove</button></div>` : '';
  return `<div class="dd-h"><b>Fortify · ${esc((f && f.routes[0] && f.routes[0].label) || '')} approach</b><span class="dd-cue${sealed ? ' amber' : ''}" data-k="cue">${sealed ? 'Sealed · enemies breach walls' : 'Open route · enemies funnel through'}</span></div>
    <div class="small mute dd-note">Place up to ${bl.max} Blast Barricades on the dotted route. Walls steer attackers; a fully sealed route makes them breach the walls instead.</div>
    <div class="dd-row">${chips}<button class="btn sm" data-act="fort_add" ${bl.items.length >= bl.max ? 'disabled' : ''}>+ Barricade (${bl.items.length}/${bl.max})</button></div>${pad}
    <div class="dd-row"><button class="btn primary" data-act="def_live">Defend live</button><button class="btn" data-act="def_auto">Auto-Defend</button><button class="btn ghost" data-act="fort_done">Done</button></div>`;
}
function liveDockHtml(v) {
  const L = v.live; if (!L) return '';
  const ships = L.ships.length ? L.ships.map(sh => `<button class="btn sm" data-act="dd_scramble" data-id="${esc(sh.id)}" data-k="ship_${esc(sh.id)}" ${sh.scrambled || !L.spawned ? 'disabled' : ''}>${sh.scrambled ? esc(sh.name) + ' out' : 'Scramble ' + esc(sh.name) + ' (' + sh.troops + ')'}</button>`).join('') : '<span class="small mute">No troops garrisoned to scramble.</span>';
  return `<div class="dd-top"><div class="dd-h"><b data-k="count">Defending</b><span class="dd-cue amber" data-k="surge" hidden>Signal Surge</span></div>
    <div class="dd-bar" title="Forward Command"><span>Forward Command</span><i><u data-k="hq"></u></i><b data-k="hqn"></b></div></div>
    <div class="dd-row" role="group" aria-label="Defense abilities">${DEF_ABIL.map(([k, name, tip]) => `<button class="btn sm" data-act="dd_cast" data-kind="${k}" data-k="cd_${k}" title="${esc(tip)}">${name}</button>`).join('')}${ships}</div>`;
}
function defDockHtml(v) {
  if (!v) return '';
  if (v.phase === 'alert' && fortOpen) return fortifyHtml(v);
  if (v.phase === 'prep') return `<div class="dd-h"><b>Brace for impact</b><span class="dd-cue" data-k="prep"></span></div><div class="small mute">The wave lands from the ${esc(v.alert ? v.alert.flankLabel : '')} when the count ends.</div>`;
  if (v.phase === 'live') return liveDockHtml(v);
  return '';
}
function defDockPatch(el, v) {
  const q = k => el.querySelector(`[data-k="${k}"]`), L = v.live;
  if (v.phase === 'prep') { const p = q('prep'); if (p) p.textContent = Math.ceil(v.prepT) + ' s'; return; }
  if (v.phase !== 'live' || !L) return;
  const c = q('count'); if (c) c.textContent = `Defending · ${L.alive}/${L.total} attackers${L.squads ? ' · ' + L.squads + ' troopers' : ''}`;
  const hq = q('hq'); if (hq && L.hq) hq.style.width = Math.round(100 * L.hq.hp / L.hq.maxHp) + '%';
  const hn = q('hqn'); if (hn && L.hq) hn.textContent = Math.ceil(L.hq.hp);
  const sg = q('surge'); if (sg) sg.hidden = !(L.surgeT > 0);
  for (const [k] of DEF_ABIL) {
    const b = q('cd_' + k); if (!b) continue;
    const cd = Math.ceil(L.cds[k]), base = DEF_ABIL.find(a => a[0] === k)[1], on = k === 'overcharge' && L.overchargeT > 0;
    const txt = on ? 'Overcharged ' + Math.ceil(L.overchargeT) + 's' : cd > 0 ? base + ' ' + cd + 's' : base;
    if (b.textContent !== txt) b.textContent = txt; b.disabled = cd > 0 || !L.spawned;
  }
}
function renderDefDock() {
  window.SNS_FORT_OPEN = fortOpen;
  let el = $('defdock');
  const v = S && !S.raid && screen === 'base' && SNS.defenseView ? SNS.defenseView(S) : null;
  if (v && defPrevPhase === 'live' && v.phase === 'idle' && v.last) {
    const o = v.last; defPrevPhase = 'idle'; fortOpen = false;
    toast(o.result === 'win' ? `Held. +${defBountyLine(o.bounty)}. Fortified for 30 minutes.` : 'Pushed back, nothing lost. Output dips a little for 5 minutes.');
    SFX.play(o.result === 'win' ? 'sweep_win' : 'loss'); save(); renderAll();
  }
  if (v) defPrevPhase = v.phase;
  if (v && v.phase !== 'alert' && fortOpen) fortOpen = false;
  // The Command console covers most of the base view: hide it while the field matters (Fortify, prep, live) and bring it back after (html.def-field).
  { const want = !!(v && (fortOpen || v.phase === 'prep' || v.phase === 'live'));
    if (want !== defHidCons) { defHidCons = want; document.documentElement.classList.toggle('def-field', want); if (want) defCamWide(); else { try { if (window.World && World.recenter) World.recenter(); } catch (_) { /* no 3D view yet */ } } } }
  const html = defDockHtml(v);
  if (!html) { if (el) { el.hidden = true; el.dataset.struct = ''; } return; }
  if (!el) { el = document.createElement('div'); el.id = 'defdock'; el.className = 'def-dock'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Base defense'); $('view').appendChild(el); }
  const struct = html.replace(/>[^<>]*</g, '><');   // markup shape only: the live numbers are patched in place so a button never moves under a finger
  if (el.dataset.struct !== struct || el.dataset.full !== (v.phase === 'alert' ? html : '')) { el.dataset.struct = struct; el.dataset.full = v.phase === 'alert' ? html : ''; el.innerHTML = html; }
  el.classList.toggle('dd-bot', defFlank() === 'north');   // a north lane runs under a top dock
  el.hidden = false; defDockPatch(el, v);
}
// R268 (22 Dec 2026): the one quiet offer. After the third WON raid, on a return that is NOT the review prompt's return, the base
// may show a single small dismissible card for Commander's Convenience, once per install. It needs a live Play price (never a
// painted one), never opens the store by itself, never shows over a modal, a card or a fight, and never on a first session.
const OFFER_DONE_KEY = 'sns_offer_done_v1';
function offerDoneLocal() { try { return localStorage.getItem(OFFER_DONE_KEY) === '1'; } catch (_) { return false; } }
function offerSku() { return billingState.available ? billingState.entitlements.find(e => e.productId === 'sns_commanders_convenience') : null; }
function offerFinish(open) {
  try { localStorage.setItem(OFFER_DONE_KEY, '1'); } catch (_) {}
  if (S) { SNS.offerDismiss(S); save(); }
  const el = $('offercard'); if (el) el.hidden = true;
  if (open) { act('settings', {}); setTimeout(() => { const t = $('modal').querySelector('.ent-pack'); if (t) t.scrollIntoView({ block: 'center' }); }, 80); }
}
function renderOfferCard() {
  let el = $('offercard');
  const due = !!(S && S.offer && S.offer.due && !S.offer.done) && !offerDoneLocal();
  if (due && !billingState.checked && !billingState.loading && getBillingPlugin()) refreshBillingProducts();
  const sku = due ? offerSku() : null;
  const show = !!sku && !entitlementOwned(sku) && !S.raid && screen === 'base' && reviewReadyNow() && !reviewInFlight && !buildMode && !moveMode && !(coachEl && !coachEl.hidden);
  if (!show) { if (el) el.hidden = true; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'offercard'; el.className = 'offer-card'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Optional offer');
    el.addEventListener('click', e => { const b = e.target.closest('[data-offer]'); if (b) offerFinish(b.dataset.offer === 'open'); });
    $('view').appendChild(el);
  }
  const html = `<div class="oc-txt"><b>Commander's Convenience</b><span>Doubles the offline cap and auto-collects supply pods. Optional · ${esc(sku.price)}</span></div><button class="btn sm" data-offer="open">See it</button><button class="oc-x" data-offer="close" aria-label="Dismiss">✕</button>`;
  if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  el.hidden = false;
}
// Codex R2 High #2: live native Play Review gate polled by SnsReviewPlugin.java right before launchReviewFlow()
window.__snsReviewCanLaunch = () => reviewReadyNow();
function cancelPendingReview() { if (reviewTimer) { clearTimeout(reviewTimer); reviewTimer = 0; } }
function askPlayReview() {
  save();
  if (reviewInFlight || reviewAskedLocal()) return;
  try {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
    const plugin = (C.Plugins && C.Plugins.SnsReview) || (C.registerPlugin && C.registerPlugin('SnsReview'));
    if (!plugin || typeof plugin.request !== 'function') return;
    cancelPendingReview();
    reviewTimer = setTimeout(() => {
      reviewTimer = 0;
      if (reviewInFlight || reviewAskedLocal() || !reviewReadyNow()) return;
      reviewInFlight = true;
      try { localStorage.setItem(REVIEW_ASKED_KEY, '1'); } catch (_) {}
      try {
        Promise.resolve(plugin.request()).catch(() => {}).finally(() => { reviewInFlight = false; });
      } catch (_) {
        reviewInFlight = false;
      }
    }, 1500);
  } catch (_) { /* optional */ }
}
function enterBuildMode(id) {
  if (SNS.activeOutpost(S)?.offline) { toast('Reclaim the outpost before building.'); return; }
  const isTurret = id === 'turret';
  const cost = isTurret ? SNS.turretCost(S) : (SNS.BUILDING_PLANS[id] && SNS.BUILDING_PLANS[id].cost);
  if (!cost) { toast(isTurret ? `All ${SNS.MAX_BASE_TURRETS} Defense Turrets are already built.` : 'Unknown building.'); return; }
  if (!isTurret && !SNS.buildingAvailable(S, id)) {
    const plan = SNS.BUILDING_PLANS[id];
    const reqName = planReqName(plan) || 'prerequisite';
    toast(`Requires ${reqName} first.`);
    return;
  }
  if (!SNS.canAfford(S, cost) && buildFillArmed !== id && Object.keys(SNS.shortfallQuote(S, cost).missing).length) {
    const bn = isTurret ? 'Defense Turret' : SNS.BASE_BUILDINGS[id].name;
    fillDialog({ what: bn, cost, onConfirm: () => { buildFillArmed = id; enterBuildMode(id); } });
    return;
  }
  if (!SNS.canAfford(S, cost) && !SNS.shortfallQuote(S, cost).ok) { toast('Not enough resources to build that yet, even with Beryl.'); return; }   // a shortfall Beryl can fill opens placement (8 Dec 2026)
  screen = 'base';
  buildMode = id;
  const spot = SNS.findOpenBuildSpot(S, id);
  buildHover = { ...spot, ...SNS.canPlaceBuilding(S, id, spot.x, spot.z) };
  if (window.World && World.setBuildPreview) World.setBuildPreview(id, spot);
  if (window.World && World.focusPoint) World.focusPoint(spot.x, spot.z);
  renderSweepBanner();
  renderBuildBanner();
}

function exitBuildMode() {
  buildFillArmed = null;
  if (!buildMode && !moveMode) return;
  buildMode = null;
  buildHover = null;
  moveMode = false; moveId = null;
  if (window.World && World.setBuildPreview) World.setBuildPreview(null);
  if (window.World && World.setMovePick) World.setMovePick(false);
  renderBuildBanner();
  renderSweepBanner();
}

// Move mode: pick a structure, a hologram follows the pointer, and on confirm the building lifts off and flies there.
function enterMoveMode() {
  if (SNS.activeOutpost(S)?.offline) { toast('Reclaim the outpost first.'); return; }
  exitBuildMode();
  screen = 'base';
  moveMode = true;
  if (window.World && World.setMovePick) World.setMovePick(true);
  renderSweepBanner();
  renderBuildBanner();
}
function pickMoveTarget(id) {
  const chk = SNS.canMoveBuilding(S, id);
  if (!chk.ok) { toast(chk.reason); return; }
  const e = SNS.buildingEntry(S, id);
  const kind = SNS.layoutKind(SNS.activeLayout(S), id);
  buildMode = kind; moveId = id;
  buildHover = { x: e.x, z: e.z, ok: false, reason: 'Pick a new spot.' };
  if (window.World && World.setMovePick) World.setMovePick(false);
  if (window.World && World.setBuildPreview) World.setBuildPreview(kind, { x: e.x, z: e.z }, { moveId: id });
  SFX.play('click');
  renderBuildBanner();
}
// Put the picked structure back down and go back to choosing one
function cancelMovePlacement() {
  buildMode = null; moveId = null; buildHover = null;
  if (window.World && World.setBuildPreview) World.setBuildPreview(null);
  if (window.World && World.setMovePick) World.setMovePick(true);
  renderBuildBanner();
}
function moveName(kind) { return kind === 'turret' ? 'Defense Turret' : SNS.BASE_BUILDINGS[kind].name; }

function commitBuild(id, x, z, opts) {
  if (moveId) {
    const r = SNS.moveBuilding(S, moveId, x, z);
    if (!r.ok) { toast(r.msg); return; }
    SFX.play('build_place');
    toast(`${moveName(r.kind)} lifting off: it lands in ${SNS.RELOCATE_TIME.toFixed(0)}s and keeps working in the air.`);
    cancelMovePlacement();
    renderAll();
    return;
  }
  const r = SNS.startBuildBuilding(S, id, x, z, opts);
  if (!r.ok) { toast(r.msg); return; }
  SFX.play('build_place');
  exitBuildMode();
  const bName = id === 'turret' ? 'Defense Turret' : SNS.BASE_BUILDINGS[id].name;
  toast(`${bName} blueprint placed. A Rigger drone is on its way to build it.`);
  if (window.World && World.focusPoint) World.focusPoint(r.x, r.z);
  renderAll();
}

// Ruling 324-F: drag to pan (past 5px, so a tap still picks a system), pinch or wheel to zoom, on the Star Chart
(function galGestures() {
  const pts = new Map(); let box = null, moved = false, swallow = 0, wheelT = 0;
  const redraw = () => { if (screen === 'galaxy') renderAll(); };   // draw the systems the move brought into range
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  document.addEventListener('pointerdown', e => {
    const map = e.target.closest && e.target.closest('.gal-map');
    if (!map || e.button > 0 || e.target.closest('.gal-ctl,.gal-pager')) return;
    if (!pts.size) moved = false;
    box = map; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  });
  document.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (e.pointerType === 'mouse' && !e.buttons) { pts.delete(e.pointerId); return; }
    const r = box.getBoundingClientRect(), was = pts.size > 1 ? spread() : null, dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!moved && pts.size < 2 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) <= 5) return;
    moved = true; p.x = e.clientX; p.y = e.clientY;
    box.classList.add('dragging');
    const v = galV();
    if (was) {
      const now = spread();
      v.x += (now.x - was.x) / r.width; v.y += (now.y - was.y) / r.height;
      galZoomAt(now.d / was.d, (now.x - r.left) / r.width, (now.y - r.top) / r.height);
    } else { v.x += dx / r.width; v.y += dy / r.height; galClampView(); galPaint(); }
  });
  const end = e => {
    if (!pts.delete(e.pointerId) || pts.size) return;
    if (box) box.classList.remove('dragging');
    if (moved) { swallow = performance.now() + 350; redraw(); }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  // the click that ends a drag picks nothing
  window.addEventListener('click', e => { if (performance.now() < swallow && e.target.closest && e.target.closest('.gal-map')) { e.stopPropagation(); e.preventDefault(); swallow = 0; } }, true);
  document.addEventListener('wheel', e => {
    const map = e.target.closest && e.target.closest('.gal-map');
    if (!map) return;
    e.preventDefault();
    const r = map.getBoundingClientRect();
    galZoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    clearTimeout(wheelT); wheelT = setTimeout(redraw, 160);
  }, { passive: false });
})();

function renderAll() {
  if (!S.siege || S.raid || screen !== 'base' || S.siege.target !== (S.activeBase || 'hq')) $('console').classList.remove('camp-view');
  if ((buildMode || moveMode) && SNS.activeOutpost(S)?.offline) exitBuildMode();
  if (moveId && !SNS.canMoveBuilding(S, moveId).ok) cancelMovePlacement();
  lastStructSig = structKey();
  renderTopBar();
  renderBottomConsole();
  renderOverlay();
  document.body.classList.toggle('ov-open', !$('overlay').hidden);   // desktop toasts drop to the bottom, clear of screen titles
  renderSweepBanner();
  renderBuildBanner();
  renderOfferCard();
  renderDefDock();
  defenseNotice();
  if (S.siege) siegeLive();   // a siege card or strip that was just drawn shows its running count at once
  // A raid that just opened (or ended) publishes its HUD and deck insets now, not on the next 150 ms poll: the 3D view
  // reads them once to open the raid already framed (waiting for the poll made scouting start with a slide)
  if ((S.raid || null) !== insetRaid) { insetRaid = S.raid || null; updateLayoutInsets(); }
}

// ---------------------------------------------------------------- building focus & actions
function focusBaseBuilding(id) {
  if (!bldgUnlocked(id)) {
    const entry = SNS.homeBuildingEntry(S, id);
    if (entry && entry.status === 'building') {
      toast(`${SNS.BASE_BUILDINGS[id].name} is still under construction (${Math.round((entry.progress || 0) * 100)}%).`);
    } else {
      toast(`Build ${SNS.BASE_BUILDINGS[id]?.name || id} from Forward Command first.`);
    }
    return;
  }
  screen = 'base';
  const shipTabs = ['barracks', 'hangar'], keepShip = shipTabs.includes(selBase) && shipTabs.includes(id);   // the picked ship follows you between the two
  selBase = id;
  if (!keepShip) selShipSlot = null;
  sel = null;
  if (window.World && World.focusBuilding) World.focusBuilding(id);
}

function act(a, d) {
  if (d && d.close === '1' && $('modal').innerHTML) { ledgerKind = null; modal(''); }
  if (a === 'site_menu') { sitePopOpen = !sitePopOpen; renderSiteChip(); return; }
  if (sitePopOpen) { sitePopOpen = false; renderSiteChip(); }
  if (a === 'more_menu') { moreOpen = !moreOpen; renderTabBar(); return; }
  if (moreOpen) { moreOpen = false; renderTabBar(); }
  const c = SNS.ctx(S);
  if (confirm && a !== confirm) confirm = null;
  switch (a) {
    case 'colonies':   // Ruling 324-C: the planet's own map, on its bases tab
      if (S.raid) return;
      worldTab = 'bases';
      return act('screen', { s: 'world', keep: '1' });
    case 'group': {   // a group tab: its busiest or last-used system, or back to the base when it is already open
      if (S.raid) return;
      if (d.g !== 'base' && SCREEN_GROUP[screen] === d.g && !(d.g === 'raid' && screen === 'world' && kerrosHeld())) {   // beta.20: a tap on the tab you are on scrolls it to the top (Base is its own tab)
        let moved = false;
        document.querySelectorAll('#view .scr-body, #view .grow-hub, #view [data-scroll-top]').forEach(n => { if (n.scrollTop > 0) { n.scrollTo({ top: 0, behavior: 'smooth' }); moved = true; } });
        if (!moved) window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const t = d.g === 'base' || (SCREEN_GROUP[screen] === d.g && !(d.g === 'raid' && screen === 'world' && kerrosHeld())) ? 'base' : groupTarget(d.g);
      if (!t) return;
      d = { s: t, keep: '1' };
    }
    // falls through
    case 'screen':
      if (S.raid) return;
      // old names: the phone's Grow hub is gone (Grow opens its busiest tab), Subroutines and Expeditions are sections of Crew
      let jump = null;
      if (d.s === 'grow') d = Object.assign({}, d, { s: groupTarget('grow') || 'pipeline' });
      if (d.s === 'subs' || d.s === 'exped') { jump = d.s === 'exped' ? 'crew-exped' : 'crew-subs'; d = Object.assign({}, d, { s: 'crew' }); }
      if ((d.s === 'crew' && !crewOpen()) || (d.s === 'intercepts' && !interceptsOpen())) return;
      exitBuildMode();
      if (d.s === 'base' && screen === 'base' && S.activeBase && S.activeBase !== 'hq') SNS.visitBase(S, 'hq');
      screen = (screen === d.s && d.s !== 'base' && !d.keep) ? 'base' : d.s;
      if (screen === 'pipeline' && d.ptab && (d.ptab !== 'calib' || SNS.chambersOpen(S))) { pipeTab = d.ptab; selPipe = selPipe || 'smelter'; if (d.ptab === 'calib') jump = 'calib-sec'; }   // e.g. the Calibration Chambers
      if (screen === 'upgrades' && d.tab) upTab = d.tab;   // r4: a shop's link or currency chip lands on its tab
      // otherwise on a shop with a buy ready, rather than an empty one (7 Dec 2026)
      else if (screen === 'upgrades' && !(upAfford(upTabNow()) > 0)) { const t = UP_TABS.find(x => upAfford(x.id) > 0); if (t) upTab = t.id; }
      if (SCREEN_GROUP[screen] && screen !== 'base') lastInGroup[SCREEN_GROUP[screen]] = sysOf(screen);
      if (jump) setTimeout(() => { const el = document.getElementById(jump); if (el) el.scrollIntoView({ block: 'start' }); }, 80);
      if (screen === 'world') {
        const bases = worldTab === 'proving' ? S.testBases || [] : S.worldBases || [];
        if (!selWorldBase || !bases.some(b => b.id === selWorldBase)) {
          const first = bases.find(b => !b.cleared) || bases[0];
          selWorldBase = first ? first.id : null;
        }
        if (selWorldBase && window.World && World.focusWorldBase) World.focusWorldBase(selWorldBase);
      }
      break;
    case 'focus_base': exitBuildMode(); focusBaseBuilding(d.id); break;
    case 'build_start': enterBuildMode(d.id); break;
    case 'fill_confirm': {
      const fp = fillPending;
      fillPending = null;
      if (!fp) { modal(''); break; }
      const liveQ = fp.cost ? SNS.shortfallQuote(S, fp.cost) : null;
      if (liveQ && liveQ.beryl > 0 && liveQ.beryl !== fp.quotedBeryl) {
        // Codex #799 #5: live production shifted the Beryl price while modal was open — refresh & reconfirm instead of silently charging a different amount
        fillDialog({ what: fp.what, cost: fp.cost, onConfirm: fp.onConfirm, updatedFrom: fp.quotedBeryl });
        break;
      }
      modal('');
      if (fp.onConfirm) fp.onConfirm();
      break;
    }
    case 'fill_cancel': fillPending = null; modal(''); break;
    case 'fill_store': { fillPending = null; modal(''); act('settings', {}); setTimeout(() => { const b = $('modal').querySelector('.beryl-store'); if (b) b.scrollIntoView({ block: 'center' }); }, 60); break; }
    case 'buy_beryl_pack':
    case 'buy_store_sku':
      if (d.sku) buyBerylPack(d.sku);
      return;
    case 'restore_purchases':
      restoreBillingPending(true);
      return;
    case 'meet_open':
      meetOpen = meetCurrent() || '';
      meetKey = '';
      meetTick();
      return;
    case 'build_confirm': {
      const p = (window.World && World.getBuildPreview && World.getBuildPreview()) || (buildMode && buildHover ? { id: buildMode, x: buildHover.x, z: buildHover.z } : null);
      if (p) commitBuild(p.id, p.x, p.z);
      break;
    }
    case 'build_fill': {   // the player confirmed a shortfall: Beryl covers the missing units (8 Dec 2026)
      const p = (window.World && World.getBuildPreview && World.getBuildPreview()) || (buildMode && buildHover ? { id: buildMode, x: buildHover.x, z: buildHover.z } : null);
      if (p) {
        const bCost = p.id === 'turret' ? SNS.turretCost(S) : (SNS.BUILDING_PLANS[p.id] && SNS.BUILDING_PLANS[p.id].cost);
        const liveQ = bCost ? SNS.shortfallQuote(S, bCost) : null;
        if (d.beryl != null && liveQ && liveQ.beryl > 0 && Number(d.beryl) !== liveQ.beryl) {
          renderBuildBanner();
          toast(`Beryl price updated (${fmt(Number(d.beryl))} → ${fmt(liveQ.beryl)}) — tap Fill and build again to confirm.`);
          break;
        }
        commitBuild(p.id, p.x, p.z, { fill: true }); buildFillArmed = null; berylChipFlash(true);
      }
      break;
    }
    case 'finish_training': {   // Finish every queued troop now for Beryl (9 Dec 2026)
      const r = SNS.troopFinishNow(S);
      toast(r.ok ? `Training finished early for ${r.price} Beryl.` : r.msg);
      renderAll();
      break;
    }
    case 'finish_now': {   // Finish a structure now for its Beryl price (8 Dec 2026)
      const r = SNS.finishNow(S, d.id);
      toast(r.ok ? `Finished early for ${r.price} Beryl.` : r.msg);
      renderAll();
      break;
    }
    case 'build_cancel': if (moveId) cancelMovePlacement(); else exitBuildMode(); break;
    case 'move_start': if (moveMode) exitBuildMode(); else enterMoveMode(); break;
    case 'move_building': if (moveId === d.id) exitBuildMode(); else { enterMoveMode(); if (moveMode) pickMoveTarget(d.id); } break;
    case 'move_done': exitBuildMode(); break;
    case 'sweep_jump': {
      exitBuildMode();
      if ((S.activeBase || 'hq') === d.id || SNS.visitBase(S, d.id)) { screen = 'base'; selBase = 'hq'; SFX.play('click'); if (window.World && World.recenter) World.recenter(); }
      break;
    }
    case 'visit_base': {
      exitBuildMode();
      if (SNS.visitBase(S, d.id)) { screen = 'base'; selBase = 'hq'; SFX.play('click'); if (window.World && World.recenter) World.recenter(); }
      break;
    }
    case 'outpost_rig': {
      const n = d.n === 'max' ? 'max' : (+d.n || 1);
      if (SNS.buyOutpostRig(S, d.k, n)) SFX.play('buy');
      else toast('Not enough Alloy.');
      break;
    }
    case 'pipe_focus': {
      if (SNS.setPipeFocus(S, d.v)) SFX.play('click');
      break;
    }
    case 'pipe_chip': {
      selPipe = d.id; pipeFold = false;
      requestAnimationFrame(() => document.querySelector(`#overlay .pipe-node[data-id="${d.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      break;
    }
    case 'fuel_all': {
      if (!S.doctrine.quartermaster) break;
      const n = SNS.fuelAllEngines(S);
      if (n) { SFX.play('buy'); toast(`Fueled ${n} Pipeline engine${n === 1 ? '' : 's'}.`); }
      else toast('Not enough resources to fuel any engine right now.');
      break;
    }
    case 'sel_galaxy_world': selGalaxyWorld = d.id; galFaction = null; galTab = d.t || null; galFocus(d.id); break;
    case 'gal_page': galVx = galClampVx(galVx + (+d.d || 0) * GAL_STEP); galView = galFit(); break;
    case 'gal_view': galGo(d.v === 'front'); galView = galFit(); break;
    case 'gal_zoom':
      if (d.v === 'fit') { galView = galFit(); galGo(false); }
      else galZoomAt(d.v === 'in' ? 1.25 : 0.8, 0.5, 0.5);
      break;
    case 'repo_review': {
      const N = typeof SNS.repoNotice === 'function' ? SNS.repoNotice(S) : null;
      if (!N) break;
      exitBuildMode();
      screen = 'galaxy'; selGalaxyWorld = N.id; galTab = null; galFaction = null; galFocus(N.id);
      break;
    }
    case 'repo_raid': {
      const r = SNS.startRepoRaid(S);
      if (!r.ok) { toast(r.msg); break; }
      screen = 'base'; raidEndedShown = false; SFX.play('launch');
      break;
    }
    case 'repo_settle': {
      const r = SNS.settleRepo(S);
      toast(r.ok ? 'Claim settled: the Bailiffs withdrew.' : r.msg);
      if (r.ok) SFX.play('buy');
      break;
    }
    case 'sel_galaxy_faction': galFaction = d.f; galTab = 'faction'; break;
    case 'gal_tab': galTab = d.v; break;
    case 'gal_details': { const el = document.querySelector('#overlay .gal-side'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
    case 'envoy_assign': {
      const r = SNS.assignEnvoy(S, d.f);
      toast(r.ok ? `Envoy on the way to the ${SNS.FACTION_SHORT[d.f]}.` : r.msg);
      if (r.ok) SFX.play('launch');
      break;
    }
    case 'envoy_recall': { const r = SNS.recallEnvoy(S, d.f); toast(r.ok ? 'Envoy recalled.' : r.msg); break; }
    case 'sign_treaty': {
      const r = SNS.signTreaty(S, d.f);
      if (!r.ok) toast(r.msg); else SFX.play('victory');
      break;
    }
    case 'req_accept': { const r = SNS.acceptRequest(S, d.f); toast(r.ok ? 'Accepted: deeds count from now on.' : r.msg); if (r.ok) SFX.play('click'); break; }
    case 'req_give': {
      const r = SNS.fulfilRequest(S, d.f);
      toast(r.ok ? (r.done ? 'Request done.' : 'Delivered what you had.') : r.msg);
      if (r.ok) SFX.play('buy');
      break;
    }
    case 'req_decline': { const r = SNS.declineRequest(S, d.f); toast(r.ok ? `Declined (${SNS.DIPLO_TUNE.declineRel} relation).` : r.msg); break; }
    case 'intent_wait': { const r = SNS.askToWait(S, d.f); toast(r.ok ? `They agreed to wait (${SNS.DIPLO_TUNE.waitRel} relation).` : r.msg); break; }
    case 'intent_allow': { const r = SNS.allowIntent(S, d.f); toast(r.ok ? `Allowed (+${SNS.DIPLO_TUNE.allowRel} relation).` : r.msg); break; }
    case 'intent_deny': { const r = SNS.denyIntent(S, d.f); toast(r.ok ? `Denied (${SNS.DIPLO_TUNE.denyRel} relation).` : r.msg); break; }
    case 'gal_survey': {
      const r = SNS.startSurvey(S, d.id);
      toast(r.ok ? `Survey under way: ${dur(SNS.surveyTime(S))}.` : r.msg);
      if (r.ok) SFX.play('click');
      break;
    }
    case 'gal_anomaly': { const r = SNS.chooseAnomaly(S, d.id, d.v); if (!r.ok) toast(r.msg); else SFX.play('milestone'); break; }
    case 'gal_claim': {
      const r = SNS.claimSystem(S, d.id);
      toast(r.ok ? 'Claimed for SIGNAL.' : r.msg);
      if (r.ok) SFX.play('victory');
      break;
    }
    case 'terraform': {
      const r = SNS.terraformPlanet(S, d.id);
      toast(r.ok ? `Terraformed to Lv.${r.tScore}.` : r.msg);
      if (r.ok) SFX.play('build_done');
      break;
    }
    case 'colonize': {
      const r = SNS.colonizePlanet(S, d.id);
      toast(r.ok ? 'Colony established! You can now visit and build on it.' : r.msg);
      if (r.ok) SFX.play('victory');
      break;
    }
    case 'world_spec': {
      const w = SNS.galaxyWorld ? SNS.galaxyWorld(S, d.id) : S.galaxy?.worlds?.[d.id];
      if (!w || !w.owned || !d.spec) break;
      let r;
      if (typeof SNS.setWorldSpec === 'function') r = SNS.setWorldSpec(S, w.id, d.spec);
      else { w.spec = d.spec; r = { ok: true }; }
      if (r && r.ok === false) { toast(r.msg || 'Cannot set world specialization.'); break; }
      const sp = galWorldSpecs().find(x => x.id === d.spec);
      SFX.play('build_done');
      toast(`${w.name}: ${sp ? sp.name : d.spec} active.`);
      break;
    }
    case 'containment_raid': {
      let r;
      if (typeof SNS.startContainmentRaid === 'function') r = SNS.startContainmentRaid(S, d.id, d.f);
      else if (d.id && typeof SNS.startCapitalRaid === 'function') r = SNS.startCapitalRaid(S, d.id);
      else r = { ok: false, msg: 'No reachable containment target.' };
      if (!r || !r.ok) { toast((r && r.msg) || 'Cannot launch containment raid.'); break; }
      screen = 'base'; raidEndedShown = false; SFX.play('launch');
      break;
    }
    case 'diplo_gift': {
      const r = SNS.giftFaction(S, d.f);
      toast(r.ok ? `Gift sent: relation ${r.d >= 0 ? '+' : ''}${Math.round(r.d)}.` : r.msg);
      if (r.ok) SFX.play('buy');
      break;
    }
    case 'capital_raid': {
      if (d.betray && !d.sure) {
        const w = SNS.galaxyWorld(S, d.id), bt = w && betrayalInfo(capitalPreview(w), w);
        modal(`<h2 style="margin:0 0 6px">Raid a treaty partner?</h2>
          <p style="margin:0 0 10px">${esc(bt ? bt.text : 'Raiding a treaty partner breaks the treaty.')}</p>
          <div class="row" style="gap:8px"><button class="btn danger" data-act="capital_raid" data-id="${esc(d.id)}" data-betray="1" data-sure="1">${ico('strike')} Raid anyway</button><button class="btn primary" data-act="closemodal">Keep the treaty</button></div>`, 'intro-box');
        break;
      }
      if (d.sure) modal('');
      const r = SNS.startCapitalRaid(S, d.id);
      if (!r.ok) { toast(r.msg); break; }
      screen = 'base'; raidEndedShown = false; SFX.play('launch');
      break;
    }
    case 'recenter_cam': selBase = null; if (window.World) World.recenter(); break;
    case 'pick_pipe': if (pipeInline() && selPipe === d.id && !pipeFold) pipeFold = true; else { selPipe = d.id; pipeFold = false; } break;   // r4: on a phone the details open under the node; tap it again to fold them
    case 'pipe_more': pipeMore = !pipeMore; break;
    case 'up_tab': upTab = d.v; break;
    case 'pick_res':
      if (selResearch === d.id && canResearch(d.id) && S.res.data >= SNS.researchCost(S, d.id)) {
        const r = SNS.startResearch(S, d.id);
        toast(r.ok ? `Research started: ${SNS.RESEARCH_BY_ID[d.id].name}.` : r.msg);
      } else selResearch = d.id;
      break;
    case 'ws_buy': {
      const w = SNS.WORKSHOP_BY_ID[d.id]; if (!w) break;
      const n = SNS.buyWorkshop(S, d.id, wsBuyN(d.id));
      if (n) { wsBought = { id: d.id, n, at: performance.now() }; SFX.play('buy'); }
      else toast(`${w.name} needs ${fmt(Math.max(0, SNS.workshopCost(S, d.id, wsBuyN(d.id)) - S.res.salvage))} more Salvage.`);
      break;
    }
    case 'int_decode': {
      const r = SNS.decodeIntercept(S, d.id);
      if (!r.ok) toast(r.msg);
      else { const X = SNS.INTERCEPTS[d.id]; toast(`${X.name} decoded: +${Math.round(X.dec * 100)}% ${X.text} for good.`); }
      break;
    }
    case 'sub_assign': {
      const X = SNS.SUBS[d.id];
      if (!X) break;
      const targetSys = d.sys || null;
      // If swapping into an occupied slot when all slots are full, unslot current occupant cleanly first
      if (targetSys) {
        const occ = Object.keys(S.subs.assign || {}).find(id => S.subs.assign[id] === targetSys && id !== d.id);
        if (occ) SNS.assignSub(S, occ, null);
      }
      if (!SNS.assignSub(S, d.id, targetSys)) toast(`Every Subroutine slot is in use (${Math.round(c.A('subSlots'))}). Unslot one first, or research the Subroutine Bus.`);
      else { selectedSubId = null; openSubSlotSys = null; }
      if ($('modal').querySelector('.sub-pick-box')) modal('');
      break;
    }
    case 'sub_arm': {
      const id = d.id || '';
      if (!id || selectedSubId === id) selectedSubId = null;
      else if (S.subs && S.subs.owned && S.subs.owned[id] && !SNS.onExpedition(S, id)) {
        selectedSubId = id;
        openSubSlotSys = null;
      }
      break;
    }
    case 'sub_slot_card': {
      const sys = d.sys, sl = SNS.SLOTS[sys];
      if (!sl) break;
      // Direction 1: Pick Subroutine -> pick slot
      if (selectedSubId && S.subs.owned[selectedSubId] && !SNS.onExpedition(S, selectedSubId)) {
        const occ = Object.keys(S.subs.assign || {}).find(id => S.subs.assign[id] === sys && id !== selectedSubId);
        if (occ) SNS.assignSub(S, occ, null);
        if (!SNS.assignSub(S, selectedSubId, sys)) toast(`Slots full (${Object.values(S.subs.assign).filter(Boolean).length}/${Math.round(c.A('subSlots'))}). Unslot one first.`);
        else { selectedSubId = null; openSubSlotSys = null; }
        break;
      }
      // Direction 2: Pick empty slot -> instant slot (if 1 idle sub) or toggle inline chooser
      const who = Object.keys(S.subs.assign || {}).find(id => S.subs.assign[id] === sys && S.subs.owned[id]);
      if (who) break;
      const owned = Object.keys(S.subs.owned || {});
      const used = Object.values(S.subs.assign || {}).filter(Boolean).length;
      const slotsN = Math.round(c.A('subSlots'));
      const freeSubs = owned.filter(id => !S.subs.assign[id] && !SNS.onExpedition(S, id));
      const slottedSubs = owned.filter(id => !!S.subs.assign[id] && !SNS.onExpedition(S, id));
      if (used < slotsN && freeSubs.length === 1 && !slottedSubs.length) {
        SNS.assignSub(S, freeSubs[0], sys);
        openSubSlotSys = null;
      } else if ((used < slotsN && freeSubs.length > 0) || slottedSubs.length > 0) {
        openSubSlotSys = openSubSlotSys === sys ? null : sys;
      } else {
        toast(used >= slotsN ? `Slots full (${used}/${slotsN}). Unslot one first.` : 'Recover a Subroutine first.');
      }
      break;
    }
    case 'flex_card': {   // Ruling 260: the shareable dispatch card (a PNG download; nothing is sent anywhere)
      const FX = window.SNS_FLEXCARD;
      if (!FX) break;
      let res = null;
      try { res = FX.downloadFlexCard(S, {}); } catch (_) { res = null; }
      toast(res && res.ok ? `Saved ${res.filename}` : 'Could not make the card on this device.');
      break;
    }
    case 'rec_tab':
      if (['milestones', 'archive', 'leads'].includes(d.v)) recordTab = d.v;
      break;
    case 'archive_mark_read': {
      if (typeof SNS.markAllArchiveRead === 'function') SNS.markAllArchiveRead(S);
      markArchiveIdsRead(Array.from(archiveUnlockedSet()));
      break;
    }
    case 'archive_read': {
      if (d.id) {
        if (typeof SNS.markArchiveRead === 'function') SNS.markArchiveRead(S, d.id);
        markArchiveIdsRead([d.id]);
      }
      break;
    }
    case 'claim_side_lead': {
      if (typeof SNS.claimSideLead === 'function') {
        const res = SNS.claimSideLead(S, d.id);
        if (res && res.ok) {
          SFX.play('jackpot');
          toast(res.msg || 'Side Lead claimed!');
        } else if (res && res.msg) toast(res.msg);
      } else {
        toast('Side Lead is not ready to claim yet.');
      }
      break;
    }
    case 'sub_slot_pick': {
      const sl = SNS.SLOTS[d.sys];
      if (!sl) break;
      const freeSubs = Object.keys(S.subs.owned || {}).filter(id => !S.subs.assign[id] && !SNS.onExpedition(S, id))
        .sort((a, b) => (SNS.SUBS[b].native === d.sys ? 1 : 0) - (SNS.SUBS[a].native === d.sys ? 1 : 0));
      if (!freeSubs.length) { toast('No free Subroutines available.'); break; }
      modal(`<div class="row sp"><h2>Slot into ${esc(sl.name)}</h2><button class="btn" data-act="closemodal">Cancel</button></div>
        <div class="small mute" style="margin:4px 0 10px">+${Math.round(sl.per * 100)}% ${esc(sl.text)} per level (full rate in home system ★, half rate elsewhere).</div>
        <div style="display:flex;flex-direction:column;gap:6px">${freeSubs.map(id => {
          const X = SNS.SUBS[id], sub = S.subs.owned[id], home = X.native === d.sys;
          return `<button class="btn ${home ? 'buy' : ''}" data-act="sub_assign" data-id="${id}" data-sys="${esc(d.sys)}" style="justify-content:space-between;min-height:42px"><span><b>${esc(X.name)}</b> · Lv.${sub.lvl}${home ? ' ★ Home' : ''}</span><span class="small mute">+${Math.round(sl.per * sub.lvl * (home ? 100 : 50))}%</span></button>`;
        }).join('')}</div>`, 'sub-pick-box');
      return;
    }
    case 'fw_pick': if (SNS.BUILDS[d.id]) S._nextBuild = d.id; break;
    case 'world_tab': {
      worldTab = d.v;
      const list = worldTab === 'proving' ? S.testBases || [] : S.worldBases;
      if (!list.some(b => b.id === selWorldBase)) selWorldBase = (list.find(b => !b.cleared) || list[0])?.id || null;
      if (worldTab === 'bases' && selWorldBase) window.World?.focusWorldBase(selWorldBase);
      renderAll();
      $('worldpanel').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    case 'pick_world':
      if (SNS.mapTutorialLock(S) && !/^rustwall_/.test(d.id)) { toast('Overwrite Rustwall Outpost first: the rest of the map opens once it is online.'); break; }
      selWorldBase = d.id;
      if (coachEl && !coachEl.hidden) $('worldpanel').querySelector('.wp-content')?.scrollTo(0, 0); else wpShowPicked();
      if (window.World && World.focusWorldBase && !/^sim_/.test(d.id)) World.focusWorldBase(d.id);
      break;
    case 'sim_gen':
      S.testBases = SNS.genTestBases(S);
      $('worldpanel').querySelector('.wp-content')?.scrollTo(0, 0);
      selWorldBase = S.testBases[0].id;
      toast(`Proving Grounds: ${S.testBases.length} simulated bases, Mk ${Math.min(...S.testBases.map(x => x.tier || 1))}–${Math.max(...S.testBases.map(x => x.tier || 1))}.`);
      break;
    case 'sim_clear':
      S.testBases = [];
      if (/^sim_/.test(selWorldBase || '')) selWorldBase = null;
      break;
    case 'world_zoom':
      if (SNS.mapTutorialLock(S)) break;
      window.World?.zoomWorld(d.v === 'in' ? 0.86 : 1 / 0.86);
      break;
    case 'world_hq_focus':
      if (SNS.mapTutorialLock(S)) break;
      if (window.World && World.focusWorldBase) World.focusWorldBase('hq');
      break;
    case 'ship_upgrade_all': {   // one level on every ship that can take one, cheapest first, while the money lasts
      if (S.raid) break;
      let n = 0;
      for (const ds of S.dropships.slice().sort((a, b) => costSum(SNS.dropshipUpgradeCost(a)) - costSum(SNS.dropshipUpgradeCost(b)))) if (SNS.dropshipUpgradeCost(ds) && !SNS.shipRefitBlock(S, ds) && SNS.upgradeDropship(S, ds.id)) n++;
      if (n) SFX.play('click');
      toast(n ? `${n} refit${n === 1 ? '' : 's'} started or queued on the strip. A ship cannot launch while it refits.` : 'Nothing could be refitted: the strip is full or the cost is short.');
      break;
    }
    case 'ship_upgrade': {
      if (S.raid) { toast('Refits wait until the raid is over.'); break; }
      const ship = S.dropships.find(x => x.id === d.id); if (!ship) { toast('That Dropship is not in the fleet any more.'); renderAll(); break; }
      const cost = SNS.dropshipUpgradeCost(ship);
      if (!cost) { toast(`${ship.name} is already at its top level.`); break; }
      if (!d.fill && !SNS.canAfford(S, cost) && Object.keys(SNS.shortfallQuote(S, cost).missing).length) { fillDialog({ what: `${ship.name} to Lv.${(ship.lvl || 1) + 1}`, cost, onConfirm: () => act('ship_upgrade', { id: ship.id, fill: '1' }) }); break; }
      { const why = SNS.shipRefitBlock(S, ship); if (why) { toast(why); break; } }
      if (SNS.stripInfo(S).busy && SNS.stripInfo(S).room <= 0) { toast('The strip queue is full. Cancel a waiting job or wait for one to finish.'); break; }
      if (!SNS.upgradeDropship(S, ship.id, d.fill ? { fill: true } : undefined)) { toast(missingResources(cost).length ? `Refit needs ${missingResources(cost).join(' and ')}.` : SNS.shipRefitBlock(S, ship) || `${ship.name} could not start its refit.`); break; }
      if (d.fill) berylChipFlash(true);
      SFX.play('click');
      toast(ship.job ? `${ship.name} is in refit to Lv.${ship.job.toLvl}: ${SNS.fmtSecs(ship.job.total)}. It cannot launch until it is done.` : `${ship.name}: refit queued on the strip. It is paid when it starts.`);
      break;
    }
    case 'ship_upgrade_beryl': {
      if (S.raid) { toast('Refits wait until the raid is over.'); break; }
      const ship = S.dropships.find(x => x.id === d.id); if (!ship) { toast('That Dropship is not in the fleet any more.'); renderAll(); break; }
      const dq = typeof SNS.dropshipUpgradeQuote === 'function' ? SNS.dropshipUpgradeQuote(S, ship.id) : null;
      if (!dq || dq.maxed) { toast(`${ship.name} is already at its top level.`); break; }
      const why = SNS.shipRefitBlock(S, ship); if (why) { toast(why); break; }
      if (SNS.stripInfo(S).busy && SNS.stripInfo(S).room <= 0) { toast('The strip queue is full. Cancel a waiting job or wait for one to finish.'); break; }
      if (!d.confirm) {
        modal(`<h2>Upgrade with Beryl</h2>
          <p class="small">Upgrade <b>${esc(ship.name)}</b> to Lv.${dq.nextLvl} (${dq.seats} → ${dq.nextSeats} seats) for <b>${ico('keys')}${fmt(dq.directBeryl)} Beryl</b> directly (keeps your Alloy and Power untouched).</p>
          <div class="row" style="gap:8px;margin-top:12px">
            <button class="btn primary" style="flex:1" data-act="ship_upgrade_beryl" data-id="${esc(ship.id)}" data-confirm="1">Spend ${fmt(dq.directBeryl)} Beryl</button>
            <button class="btn" data-act="closemodal">Cancel</button>
          </div>`);
        break;
      }
      modal('');
      if (!SNS.upgradeDropship(S, ship.id, { beryl: true })) { toast(`Needs ${fmt(dq.directBeryl)} Beryl.`); break; }
      berylChipFlash(true);
      SFX.play('click');
      toast(ship.job ? `${ship.name} is in refit to Lv.${ship.job.toLvl}: ${SNS.fmtSecs(ship.job.total)}.` : `${ship.name}: refit queued on the strip.`);
      break;
    }
    case 'strip_finish': {
      if (S.raid || typeof SNS.stripFinishNow !== 'function') break;
      const res = SNS.stripFinishNow(S, d.id);
      if (!res || !res.ok) { toast(res && res.need ? `Needs ${fmt(res.need)} Beryl to finish now.` : 'Nothing active on the strip.'); break; }
      berylChipFlash(true);
      SFX.play('buy');
      toast('Dropship job finished!');
      break;
    }
    case 'strip_cancel': {
      const ship = S.dropships.find(x => x.id === d.id);
      if (ship && ship.job && SNS.cancelStripJob(S, ship.id)) { SFX.play('click'); toast('Cancelled: the full cost is back.'); }
      break;
    }
    case 'strip_cancel_q': {
      if (SNS.cancelStripQueued(S, +d.i)) { SFX.play('click'); toast('Taken off the strip queue.'); }
      break;
    }
    case 'buy_dropship': {
      if (S.raid || !bldgUnlocked('hangar')) break;
      const cost = SNS.newDropshipCost(S);
      if (!cost || S.dropships.length + SNS.stripPendingBuilds(S) >= SNS.MAX_DROPSHIPS) { toast('All landing pads are occupied.'); break; }
      if (SNS.stripInfo(S).busy && SNS.stripInfo(S).room <= 0) { toast('The strip queue is full. Cancel a waiting job or wait for one to finish.'); break; }
      if (!d.fill && !SNS.canAfford(S, cost) && Object.keys(SNS.shortfallQuote(S, cost).missing).length) { fillDialog({ what: 'A Dropship', cost, onConfirm: () => act('buy_dropship', { fill: '1' }) }); break; }
      if (d.fill) berylChipFlash(true);
      const ship = SNS.buyDropship(S, d.fill ? { fill: true } : undefined);
      if (!ship) { toast(`Build Dropship needs ${missingResources(cost).join(' and ')}.`); break; }
      if (ship.queued) { toast('A new Dropship is queued on the strip. It is paid when it starts.'); break; }
      selShipSlot = ship.slot;
      const pad = SNS.BASE_LANDING_PADS[ship.slot], at = pad && SNS.padPoint ? SNS.padPoint(pad, -2) : pad;   // 2 m behind the pad, toward its ramp
      if (at && window.World) World.focusPoint(at.x, at.z);
      toast(`${ship.name} is being built on Pad ${ship.slot + 1}: ${SNS.fmtSecs(ship.job ? ship.job.total : 0)}.`);
      break;
    }
    case 'tune': {
      const E = SNS.BASE_ENGINES[d.id], T = SNS.TUNING[d.k];
      if (!E || !T) break;
      const n = d.n === 'max' ? 'max' : (+d.n || 1);
      if (SNS.buyTune(S, d.id, d.k, n)) toast(`${E.name} ${T.name} → ${SNS.tuneLvl(S, d.id, d.k)}/${T.max}.`);
      else if (!SNS.tuneUnlocked(S, d.id, d.k)) toast(`${T.name} unlocks at ${E.name} Lv.${T.req}.`);
      else toast(`${T.name} needs ${missingResources(SNS.tuneCost(S, d.id, d.k, n === 'max' ? 1 : n)).join(' and ')}.`);
      break;
    }
    case 'boost_eng': {
      const engine = SNS.BASE_ENGINES[d.id];
      if (!engine) break;
      const n = d.n === 'max' ? 'max' : (+d.n || 1);
      if (SNS.boostEngine(S, d.id, n)) { const fb = SNS.FUEL_BONUS[d.id]; toast(`${engine.name} fueled${n > 1 ? ` ×${n}` : ''} (total +${Math.round(SNS.fuelBonus(S, d.id) * 100)}% ${fb.text}).`); }
      else toast(`${engine.fuelName} needs ${missingResources(SNS.engineFuelCost(S, d.id, n === 'max' ? 1 : n)).join(' and ')}.`);
      break;
    }
    case 'raid_start': {
      cancelPendingReview();
      const r = SNS.startRaid(S, d.id);
      if (!r.ok) { toast(r.msg); break; }
      if (S.raid && !S.raid.test) SNST.raidStart(raidStatTag(S.raid), S.raid.wave);   // opt-in stats (Proving Grounds sims are not counted)
      if (S.raid && !S.raid.test) raidArmyStats(S.raid);   // beta.21 item 5: what army went in, to tell the answers apart (mass infantry, mixed, or Lantern-led)
      raidEndedShown = false;
      screen = 'base';
      break;
    }
    case 'squad_autoskill': {   // the squad's own auto-skill switch; its ship keeps the choice for later raids
      const R = S.raid, sq = R && R.squads.find(q => q.id === d.id);
      if (!sq || typeof SNS.setSquadAutoSkill !== 'function') break;
      const on = sq.autoSkill === false, ab = SNS.SQUAD_ABILITIES[sq.ability];
      SNS.setSquadAutoSkill(S, sq.id, on);
      toast(on ? `${sq.name} casts ${ab ? ab.name : 'its skill'} on its own again.` : `${sq.name} casts ${ab ? ab.name : 'its skill'} only when you press it.`);
      save(); renderRaidBottomDeck();
      break;
    }
    case 'raid_launch_all': {   // together, so nobody lands late and alone: all to one spot, and the sim sets each ship
      // down a hull's width from the others along the ring (SNS.spreadLanding; they used to land 0.14 rad apart, inside each other)
      const R = S.raid;
      if (!R || R.status !== 'active') break;
      const spot = landingFor(R), aboard = R.squads.filter(q => q.state === 'orbit');
      let n = 0, fail = '';
      aboard.forEach(sq => {
        if (fail) return;
        const res = SNS.deployDropship(S, sq.id, spot.x, spot.z);
        if (res.ok) { n++; markBtnLanding(R, sq.id); focusLandBay(R, sq, spot); } else fail = res.msg || 'A squad could not launch.';
      });
      if (fail) toast(n ? `${n} squad${n === 1 ? '' : 's'} launched. ${fail}` : fail);
      if (n) { R.selAll = true; R.inspectId = null; R.activeAbility = null; SFX.play('radio_order'); save(); renderRaidHud(); renderRaidBottomDeck(); }
      break;
    }
    case 'raid_launch': {
      const R = S.raid;
      const sq = R && R.status === 'active' && R.squads.find(q => q.id === d.id && q.state === 'orbit');
      if (!sq) break;
      const spot = landingFor(R);
      const res = SNS.deployDropship(S, sq.id, spot.x, spot.z);
      if (!res.ok) { toast(res.msg); break; }
      markBtnLanding(R, sq.id);
      focusLandBay(R, sq, spot);
      R.selAll = false; R.selectedSquadId = sq.id; R.inspectId = null; R.activeAbility = null;
      // beta.23 item 25: in the first raid the squad waits where it lands for the player's first order (a move or a focus replaces the hold), at most GUIDE_TUNE.holdSecs
      if (R.firstRaid && S.reveal && caretOn() && !rbSeen().move && !rbSeen().attack && SNS.orderSquadHold(S, sq.id)) R.beatHold = { sq: sq.id, t0: R.t || 0 };
      SFX.play('radio_order');
      save();
      renderRaidHud(); renderRaidBottomDeck();
      break;
    }
    case 'defeat_lever': {   // a lever button on the defeat card: close the raid, then do the lever
      if (S.raid) act('raid_finish', {});
      if (d.l === 'ship_upgrade' && d.any && !S.dropships.some(x => x.id === d.id)) {
        const c = S.dropships.filter(x => SNS.dropshipUpgradeCost(x)).sort((a, b) => costSum(SNS.dropshipUpgradeCost(a)) - costSum(SNS.dropshipUpgradeCost(b)))[0];
        if (c) d = Object.assign({}, d, { id: c.id });
      }
      if (d.l && d.l !== 'defeat_lever') act(d.l, d);
      if (d.l === 'ship_upgrade' || d.l === 'buy_dropship') { SNS.visitBase(S, 'hq'); focusBaseBuilding('hangar'); }
      break;
    }
    case 'ws_row': {   // open the Workshop on one refit's row
      exitBuildMode(); wsTab = 'bench'; screen = 'workshop';
      setTimeout(() => { const row = document.querySelector(`#overlay [data-act="ws_buy"][data-id="${d.id}"]`)?.closest('.brow'); if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash-row'); setTimeout(() => row.classList.remove('flash-row'), 1800); } }, 80);
      break;
    }
    case 'lever_refit': {   // exactly one level of a combat refit, whatever the Workshop's buy amount is
      const w = SNS.WORKSHOP_BY_ID[d.id]; if (!w) break;
      if (SNS.buyWorkshop(S, d.id, 1)) toast(`${w.name} refitted: +${Math.round(w.per * 100)}% ${w.text}.`);
      else toast(`${w.name} needs ${fmt(Math.max(0, SNS.workshopCost(S, d.id, 1) - S.res.salvage))} more Salvage.`);
      break;
    }
    case 'defeat_ship': case 'defeat_retry': case 'defeat_preset': {
      const baseId = d.id;
      if (a === 'defeat_retry' && S.raid) { const p = landPick.get(S.raid); if (p) retryLand = { baseId: S.raid.baseId, x: p.x, z: p.z, side: p.side, bay: !!p.bay }; }
      if (S.raid) act('raid_finish', {});
      if (d.act === 'defeat_ship' || a === 'defeat_ship') {
        const cost = SNS.newDropshipCost(S);
        if (cost && SNS.canAfford(S, cost)) act('buy_dropship', {});
        else { SNS.visitBase(S, 'hq'); focusBaseBuilding('hangar'); if (cost) toast(`Dropship ${S.dropships.length + 1} needs ${missingResources(cost).join(' and ')}.`); }
      } else if (a === 'defeat_preset') {
        let n = 0;
        for (const ship of S.dropships) if ((ship.loadout?.preset || 'assault') !== d.p && SNS.setLoadout(S, ship.id, d.p)) { n++; if (SNS.total(SNS.squadMissing(S, ship))) SNS.trainSquad(S, ship, SNS.ctx(S)); }
        SNS.visitBase(S, 'hq'); focusBaseBuilding('barracks');
        toast(n ? `${n} squad${n === 1 ? '' : 's'} switched to ${SNS.LOADOUT_PRESETS[d.p].name}. Training starts as soon as you can afford it.` : 'Your squads already use that type.');
      } else {
        const ready = SNS.readyDropships(S).length;
        if (ready >= Math.min(2, S.dropships.length) && baseId) act('raid_start', { id: baseId });
        else { SNS.visitBase(S, 'hq'); focusBaseBuilding('barracks'); toast('Refill the squads first: the Barracks refits them, then try again from the World Map.'); }
      }
      break;
    }
    case 'bc_arm':
      if (S.raid && S.raid.lantern) {
        const R = S.raid;
        if (R.activeAbility === d.id) { R.activeAbility = null; }
        else {
          const ab = SNS.BROADCASTS[d.id];
          if (!ab) break;
          if (!bcOpen(d.id)) { toast(bcLockedMsg(d.id)); break; }
          const cd = SNS.broadcastCooldown(R, d.id);
          if (cd > 0) { toast(`${ab.name} is recharging (${Math.ceil(cd)}s).`); break; }
          // 16 Dec 2026: short of Signal it still arms (charging): the card shows the fill, and a click on the field waits for the cost
          // One click equips it; the next left click / tap on the battlefield broadcasts it.
          R.activeAbility = d.id; raidMoveArm = false;
          R.inspectId = null;
        }
        renderRaidHud(); renderRaidBottomDeck();
      }
      break;
    case 'raid_order': {
      const R = S.raid, o = d.o;
      if (!R || R.status !== 'active' || !ordersOn() || !ORDERS[o]) break;
      const list = ordSquads(R);
      if (!list.length) { raidMoveArm = false; toast('Select a squad on the ground first.'); break; }
      if (o === 'move') { raidMoveArm = !raidMoveArm; if (raidMoveArm) R.activeAbility = null; renderRaidHud(); renderRaidBottomDeck(); break; }
      raidMoveArm = false;
      let ok = false;
      for (const q of list) {
        const r = o === 'hold' ? SNS.orderSquadHold(S, q.id) : o === 'retreat' ? SNS.orderSquadRetreat(S, q.id) : SNS.orderSquadAuto(S, q.id);
        if (r) { ok = true; if (o === 'retreat') retreatIds.add(q.id); else retreatIds.delete(q.id); }
      }
      if (ok) {
        SFX.play('radio_order'); ordTell(o); rbDone(o);
        if (o === 'retreat') { rbRet = null; if (!rbSeen().auto) rbBack = { raid: R, at: performance.now() }; coachKey = ''; }
        else if (o === 'auto') rbDone('auto');
        try { if (window.SNS_COMMS_SFX) { if (!window.__snsCommsInit) { window.__snsCommsInit = true; SNS_COMMS_SFX.init(); } SNS_COMMS_SFX.playOrder('ord_' + o); } } catch (_) { /* audio is optional */ }
      }
      renderRaidHud(); renderRaidBottomDeck();
      break;
    }
    case 'coalition_strike': {
      if (!S.raid || S.raid.status !== 'active') break;
      const r = typeof SNS.callCoalitionSupport === 'function' ? SNS.callCoalitionSupport(S) : { ok: false, msg: 'Coalition support unavailable.' };
      if (r && r.ok) {
        SFX.play('coalition_strike');
        toast(r.msg || 'Allied Strike inbound!');
        save(); renderRaidHud(); renderRaidBottomDeck();
      } else {
        toast((r && r.msg) || 'Allied Strike unavailable right now.');
      }
      break;
    }
    case 'raid_speed': {
      const R = S.raid;
      if (!R || R.status !== 'active') break;
      const cur = R.speedScale != null ? R.speedScale : 1;
      const next = cur < 0.99 ? 1 : 0.5;
      if (typeof SNS.setRaidSpeed === 'function') SNS.setRaidSpeed(R, next);
      else R.speedScale = next;
      SFX.play('click');
      renderRaidHud();
      break;
    }
    case 'squad_skill':
      if (S.raid) {
        const res = SNS.useSquadAbility(S, d.id);
        if (!res.ok) toast(res.msg);
        renderRaidBottomDeck();
      }
      break;
    case 'raid_all':
      if (S.raid) {
        const deployed = S.raid.squads.filter(q => q.state === 'deployed');
        if (!deployed.length) { toast('Drop a squad first.'); break; }
        // Ruling 253: instant ALL <-> single-squad toggle
        if (S.raid.selAll) {
          S.raid.selAll = false;
          if (!deployed.some(q => q.id === S.raid.selectedSquadId)) S.raid.selectedSquadId = deployed[0].id;
        } else {
          S.raid.selAll = true;
        }
        S.raid.activeAbility = null; S.raid.inspectId = null;
        rbDone('all');
        SFX.play('click');
        renderRaidHud(); renderRaidBottomDeck();
      }
      break;
    case 'raid_squad':
      if (S.raid) {
        const sq = S.raid.squads.find(q => q.id === d.id);
        if (sq && sq.state !== 'wiped') {
          S.raid.activeAbility = null;
          S.raid.selAll = false;
          S.raid.selectedSquadId = sq.id;
          S.raid.inspectId = null;
          if (sq.state === 'deployed') rbDone('select');
          if (sq.state === 'deployed' && window.World && World.focusPoint) World.focusPoint(sq.x, sq.y, 34);
          renderRaidHud(); renderRaidBottomDeck();
          revealRaidSquad(sq.id);
        }
      }
      break;
    case 'raid_back_free':
      if (S.raid && S.raid.status === 'active' && !S.raid.clockOn && !S.raid.squads.some(q => q.state !== 'orbit')) {
        const wasGal = !!S.raid.planetId;
        S.raid = null;
        raidEndedShown = false;
        $('modal').innerHTML = '';
        clearRaidFeed();
        if (window.World && World.clearRaidUi) World.clearRaidUi();
        screen = (wasGal && SNS.galaxyOpen(S)) || (worldTab !== 'proving' && kerrosHeld()) ? 'galaxy' : 'world';
        save(); renderAll();
      } else if (S.raid) {
        showRaidResultModal(SNS.raidSummary(S));
      }
      break;
    case 'raid_extract':
      if (S.raid) showRaidResultModal(SNS.raidSummary(S));
      break;
    case 'raid_finish':
      if (S.raid) {
        const hadIntercepts = interceptsOpen(), hadExpeditions = SNS.expedOpen(S), hadDome = SNS.domeOpen(S);
        const endR = S.raid;   // opt-in stats: victory, defeat, timeout, or extract (left while it was still on)
        if (!endR.test) SNST.raidEnd(raidStatTag(endR), endR.wave, endR.status === 'active' ? 'extract' : endR.status, endR.t);
        const fin = SNS.finishRaid(S);
        if (fin && fin.rating) { SNST.design('rating:marks:' + fin.rating.n, Math.round(fin.rating.pct * 100)); if (fin.rating.n === 3) SNST.design('rating:three_marks', fin.rating.score); }   // beta.20 item 14: marks earned and the destruction share at raid end
        screen = 'base';
        raidEndedShown = false;
        $('modal').innerHTML = '';
        clearRaidFeed();
        if (window.World && World.clearRaidUi) World.clearRaidUi();
        if (fin && fin.test) toast(`Simulation over · ${fin.destroyedCount}/${fin.totalBuildings} razed, ${fin.lostTotal} simulated losses. Every trooper is back aboard.`);
        else if (fin?.won && fin.reclaimId) toast(`${fin.name} reclaimed. Production and construction resumed.`);
        else if (fin && fin.won) {
          const n = Object.values(fin.intercepts || {}).reduce((a, b) => a + b, 0);
          const gx = fin.galaxy, got = `+${fin.charges} Decode Charge${fin.charges === 1 ? '' : 's'}${n ? ` · ${n} Intercept${n === 1 ? '' : 's'}` : ''}`;
          toast(gx && gx.how === 'landing' ? `${gx.name}: SIGNAL's colony ships land in ${gx.secs || 20} s. ${got}.` : gx ? `${gx.name} is SIGNAL's now${gx.colony ? ': visit its colony from the Star Chart' : ''}. ${got}.` : `${fin.name} is a Signal Node now. ${got}.`);
          if (gx && d.gal && SNS.galaxyOpen(S)) { screen = 'galaxy'; selGalaxyWorld = gx.id; galTab = null; galFaction = null; galFocus(gx.id); }
          if (fin.autoRefitOn) toast('Auto-Refit unlocked: the Barracks now refills your squads on its own, offline too, and pays for every trooper it trains. Toggle it in the Barracks (W).');
          if (fin.subFound) toast(`Subroutine recovered: ${SNS.SUBS[fin.subFound]?.name || fin.subFound}. Assign it to a system from the Research Spire.`);
          if (fin.gear && fin.gear.length) { const best = fin.gear.slice().sort((a, b) => b.grade - a.grade)[0]; toast(`Hardware stripped: ${fin.gear.length} piece${fin.gear.length === 1 ? '' : 's'}, best ${SNS.GRADES[best.grade].name} ${best.name} Mk ${best.mk}. See the Armory.`); }
          if (!hadIntercepts && interceptsOpen()) toast('Intercepts unlocked. Open the tab and spend Decode Charges on matching copies for permanent bonuses.');
          if (!hadDome && SNS.domeOpen(S)) toast('Dome unlocked. Plant Ashroot to earn Biomass and boost Alloy.');
          if (!hadExpeditions && SNS.expedOpen(S)) toast('Expeditions unlocked. Send a Subroutine from the Research Spire to earn Relay Credits.');
          if (fin.trialDone) toast(`Trial cleared: ${SNS.TRIALS[fin.trialDone].name}. Reward: ${SNS.TRIALS[fin.trialDone].reward_text}.`);
        } else if (fin && fin.pullOut && endR.status === 'active') toast(pullOutText(fin));   // a pull-out: what came home (RAID_LOOT_TUNE)
        // the result card showed the fill; say it again only when it moved a chamber up, or is waiting for them to open
        const wk = fin && !fin.test && fin.wreckage, wkC = wk && SNS.CHAMBERS[wk.chamber];
        if (wk && wkC && wk.waiting) toast(`Wreckage: +${fmt(wk.fill)} fill is waiting in the ${wkC.name}. It counts the moment the Calibration Chambers open.`);
        else if (wk && wkC && wk.levels > 0) toast(`Wreckage lifted the ${wkC.name} to Lv.${S.chambers[wk.chamber].lvl} (+${wk.levels}).`);
        save(); renderAll();
        if (fin && fin.review) askPlayReview();
      } else $('modal').innerHTML = '';
      break;
    case 'share_result': {
      // Ruling 222, Codex R2 Medium #5 & Codex R3 Medium #2: pass full offworld/daily outcome context (repo, landing, claim, outcome) into SNS.shareCard
      const sum = S.raid ? SNS.raidSummary(S) : null;
      if (!sum || sum.test || sum.active) break;
      const R = S.raid || {};
      const n = (S.review && S.review.n != null ? S.review.n : (S.stats.won || 0) + (S.stats.lost || 0)) + 1;
      const planetId = sum.planetId || R.planetId || null;
      const faction = sum.faction || R.faction || null;
      const repo = sum.repo != null ? sum.repo : (R.repo || null);
      const claim = !!(sum.claim || repo);
      const raze = !!(sum.raze || R.raze);
      const worldObj = planetId && S.galaxy && S.galaxy.worlds ? S.galaxy.worlds[planetId] : null;
      const landing = sum.landing != null
        ? !!sum.landing
        : !!(R.landing || (sum.galaxy && sum.galaxy.how === 'landing') || (sum.won && !repo && planetId && planetId !== 'kerros' && (raze || sum.razed || R.razed) && !(worldObj && worldObj.owned) && !(worldObj && (worldObj.infestedBy === 'vex' || worldObj.signalBleed))));
      const offworld = !!(sum.offworld || R.offworld || (planetId && planetId !== 'kerros') || repo || claim || landing || (faction && faction !== 'static' && faction !== 'signal'));
      const dailyNumber = sum.dailyNumber != null ? sum.dailyNumber
        : (R.dailyNumber != null ? R.dailyNumber
        : (sum.daily && sum.daily.number != null ? sum.daily.number
        : (R.daily && R.daily.number != null ? R.daily.number : null)));
      const outcome = sum.outcome || (sum.won ? 'won' : sum.lost ? 'lost' : sum.timeout ? 'timeout' : 'out');
      const text = SNS.shareCard({
        ...sum,
        n,
        name: sum.name,
        outcome,
        secs: sum.elapsed,
        razed: sum.destroyedCount,
        lost: sum.lostTotal,
        reclaim: !!sum.reclaimId,
        planetId,
        raze,
        repo,
        landing,
        claim,
        offworld,
        faction,
        dailyNumber,
      });
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      const said = { set textContent(m) { toast(/^Result/.test(m) ? m : 'This device would not copy it.'); } };
      copyText(text, ta, said, 'Result copied. Paste it anywhere.');
      setTimeout(() => ta.remove(), 500);
      break;
    }
    case 'share_daily': {
      const dc = dailyContractInfo();
      const text = typeof SNS.shareCard === 'function'
        ? SNS.shareCard({ n: dc.num, dailyNumber: dc.num, name: `Daily Contract ${dc.num}`, outcome: dc.cleared ? 'won' : 'out', secs: dc.bestSecs || 0, razed: dc.razed || 0, lost: dc.lost || 0, offworld: false })
        : `SIGNAL AND STATIC\nDaily Contract #${dc.num}: ${dc.cleared ? 'Cleared' : 'Active'} (${dc.modName})\nStreak ${dc.streak}d\nKelvarion Works`;
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      const said = { set textContent(m) { toast(/^Daily/.test(m) ? m : 'This device would not copy it.'); } };
      copyText(text, ta, said, `Daily Contract #${dc.num} copied.`);
      setTimeout(() => ta.remove(), 500);
      return;
    }
    case 'daily_launch': {
      cancelPendingReview();
      const ready = SNS.readyDropships(S);
      if (!ready.length) { toast('Fill a Dropship first.'); break; }
      const fn = typeof SNS.startDailyContract === 'function' ? SNS.startDailyContract : (typeof SNS.startDailyRaid === 'function' ? SNS.startDailyRaid : null);
      if (fn) {
        const res = fn(S);
        if (res && res.ok === false) { toast(res.msg || 'Daily Contract could not start.'); break; }
        raidEndedShown = false; screen = 'base';
      } else {
        const target = (S.worldBases || []).find(x => !x.cleared) || (S.worldBases || [])[0];
        if (!target) { toast('No Daily Contract sector available.'); break; }
        const res = SNS.startRaid(S, target.id);
        if (!res || !res.ok) { toast((res && res.msg) || 'Daily Contract could not start.'); break; }
        if (S.raid) S.raid.dailyNumber = dailyContractInfo().num;
        raidEndedShown = false; screen = 'base';
      }
      break;
    }
    case 'skip_tut':
      SNS.skipTutorial(S);
      toast('Guide skipped. Your first dropship is ready.');
      break;
    case 'squad_ship': {
      const n = S.dropships.length;
      if (d.slot != null) selShipSlot = +d.slot;
      else selShipSlot = ((barracksShip().slot || 0) + (+d.dir || 1) + n) % n;
      break;
    }
    case 'squad_preset': {
      if (!SNS.setLoadout(S, d.id, d.p)) { toast('That squad type is still locked.'); break; }
      // Boom Beach-simple: picking a squad type for a ship starts training it straight away
      const ship = S.dropships.find(x => x.id === d.id);
      if (ship && SNS.total(SNS.squadMissing(S, ship))) {
        const before = Object.assign({}, S.res), r = SNS.trainSquad(S, ship, c), did = r.pulled + r.queued, paid = costPlain(resPaid(before));
        if (r.blocked) toast(`${did ? `${shortShip(ship)}: ${did} on the way${paid ? ` for ${paid}` : ''}. ` : ''}${trainingShortage(r.blocked, c)}`);
        else if (did) toast(`${ship.name}: ${SNS.LOADOUT_PRESETS[d.p].name} · ${did} troop${did === 1 ? '' : 's'} on the way${paid ? ` · paid ${paid}` : ''}.`);
      }
      SNS.checkStage(S);
      break;
    }
    case 'squad_custom': squadCustom = !squadCustom; break;
    case 'squad_adj': if (!SNS.adjustLoadout(S, d.id, d.u, +d.d)) toast('Cannot change that slot.'); break;
    case 'refit_fleet': {
      const before = Object.assign({}, S.res), r = SNS.refitFleet(S, c);
      const did = r.pulled + r.queued, paid = costPlain(resPaid(before));
      if (r.blocked) toast(`${did ? `${did} on the way${paid ? ` for ${paid}` : ''}. ` : ''}${trainingShortage(r.blocked, c)}`);
      else toast(did ? `Filling the fleet: ${r.queued} training${r.pulled ? `, ${r.pulled} from reserve` : ''}${paid ? ` · paid ${paid}` : ''}.` : 'Every squad is already full.');
      SNS.checkStage(S);
      break;
    }
    case 'auto_refit': if (!SNS.autoRefitUnlocked(S)) { toast('Auto-Refit unlocks with your first incursion win.'); break; } S.autoRefit = !S.autoRefit; toast(S.autoRefit ? 'Auto-Refit ON: the Barracks keeps every squad topped up when you can afford it (offline too), at the same prices as Fill ships.' : 'Auto-Refit OFF'); break;
    case 'recon_launch': if (!SNS.launchRecon(S, d.k)) toast('No free recon drone.'); break;
    case 'rig': {
      const reqN = d.n === 'max' ? SNS.maxRigs(S, d.k) : +d.n;
      const bought = SNS.buyRig(S, d.k, reqN);
      if (bought > 0) {
        SFX.play('buy');
        if (d.k === 'harv' && (S.haulerQueue || 0) > 0) toast(`Queued +${bought} Hauler${bought === 1 ? '' : 's'} (${S.haulerQueue} building)`);
      }
      SNS.checkStage(S);
      break;
    }
    case 'grid': SNS.upgradeGrid(S); break;
    case 'build': {
      const requested = Number(d.n);
      const queued = SNS.enqueue(S, d.u, requested, c);
      if (queued < requested) toast(`${queued ? `Queued ${queued}/${requested}. ` : ''}${trainingShortage(d.u, c)}`);
      break;
    }
    case 'auto': S.auto[d.u] = d.v === '1'; break;
    case 'cancel': SNS.cancelQueue(S, +d.i); break;
    case 'research_fill': {   // confirmed: Beryl covers the Data the bank lacks (8 Dec 2026)
      const r = SNS.startResearch(S, d.id, { fill: true });
      toast(r.ok ? `Research started: ${SNS.RESEARCH_BY_ID[d.id].name}.` : r.msg);
      renderAll();
      break;
    }
    case 'research': { SNS.markResearchSeen(S, d.id); const r = SNS.startResearch(S, d.id); toast(r.ok ? `Research started: ${SNS.RESEARCH_BY_ID[d.id].name}.` : r.msg); break; }
    case 'res_branch': resBranchOn[d.id] = !resBranchOpen(d.id, SNS.researchNext(S) ? SNS.RESEARCH_BY_ID[SNS.researchNext(S)] : null); break;
    case 'res_sub': resOpen[d.id] = !resSubOpen(d.id, SNS.researchNext(S)); break;
    case 'res_info': {
      const R = SNS.RESEARCH_BY_ID[d.id]; if (!R) break;
      SNS.markResearchSeen(S, d.id);
      const why = SNS.researchBlock(S, d.id);
      toast(`${R.name}: ${R.desc}${why ? ' (' + why + ')' : ''}`);
      break;
    }
    case 'lab_rush': { const r = SNS.rushResearch(S, +d.i); toast(r.ok ? `Rushed for ${r.keys} Beryl${r.keys > 1 ? 's' : ''}.` : r.msg); SNS.checkStage(S); break; }
    case 'lab_cancel': if (SNS.cancelResearch(S, +d.i)) toast('Project cancelled. Data refunded.'); break;
    case 'ws_mode': wsMode = d.v; try { localStorage.setItem('sns_buymul', wsMode); } catch (_) {} break;
    case 'ws_tab': if (d.v === 'bench' || armoryOpen()) wsTab = d.v; break;
    case 'armory': if (armoryOpen()) { screen = 'workshop'; wsTab = 'armory'; setTimeout(() => document.getElementById('armory-sec')?.scrollIntoView({ block: 'start' }), 80); } break;
    case 'gear_filter': gearFilter = d.v; break;
    case 'gear_auto': SNS.ensureArmory(S).autoScrap = +d.v; break;
    case 'gear_eq': SNS.equipGear(S, d.id); break;
    case 'gear_uneq': SNS.unequipGear(S, d.id); break;
    case 'gear_best': { const n = SNS.equipBest(S); toast(n ? `Equipped ${n} stronger piece${n === 1 ? '' : 's'}.` : 'Your best hardware is already equipped.'); break; }
    case 'gear_oh': { const r = SNS.overhaulGear(S, d.id); if (!r.ok) toast(r.msg); break; }
    case 'gear_scrap': { const v = SNS.scrapGear(S, d.id); if (v) toast(`Scrapped for ${fmt(v)} Salvage.`); break; }
    case 'gear_spares': { const v = SNS.scrapSpares(S, +d.g); toast(v ? `Scrapped spares for ${fmt(v)} Salvage.` : 'No spares of that grade.'); break; }
    case 'exp_zone': expZone = d.id; break;
    case 'exp_crew': { const i = expCrew.indexOf(d.id); if (i >= 0) expCrew.splice(i, 1); else if (expCrew.length < SNS.crewSize(S)) expCrew.push(d.id); else toast(`Crews hold ${SNS.crewSize(S)} Subroutines. The Relay Exchange sells more bunks.`); break; }
    case 'exp_launch': { const r = SNS.launchExpedition(S, expZone, expCrew.slice()); if (!r.ok) toast(r.msg); else { toast(`Crew sent to ${SNS.EXPEDITIONS[expZone].name}.`); expCrew = []; } break; }
    case 'exp_recall':
      if (confirm !== 'exp_recall' + d.i) { confirm = 'exp_recall' + d.i; break; }
      confirm = null; SNS.recallExpedition(S, +d.i); break;
    case 'exp_buy': { const x = SNS.EXCHANGE_BY_ID[d.id]; if (SNS.buyExchange(S, d.id)) toast(`${x.name} Lv.${S.exped.shop[d.id]}.`); else toast('Not enough Relay Credits.'); break; }
    case 'exp_repeat': { const E = SNS.ensureExped(S); E.repeat = !E.repeat; break; }
    case 'dome_bed': if (SNS.buyBed(S)) toast(`Bed ${S.dome.beds.length} built.`); else toast('Not enough Biomass.'); break;
    case 'dome_plant': SNS.plantBed(S, +d.i, d.id); break;
    case 'dome_up': { const n = Math.max(1, +d.n || 1); let got = 0; while (got < n && SNS.buyDomeUp(S, d.id)) got++; if (!got) toast('Not enough Biomass.'); break; }
    case 'dome_seed': if (!SNS.buySeed(S, d.id)) toast('Not enough Genome.'); break;
    case 'dome_compost':
      if (confirm !== 'dome_compost') { confirm = 'dome_compost'; break; }
      confirm = null; { const g = SNS.compost(S); if (g) toast(`Composted: +${g} Genome.`); } break;
    case 'ws_auto': S.wsAuto = S.wsAuto || {}; S.wsAuto[d.id] = !S.wsAuto[d.id]; break;
    case 'locker': { const k = SNS.LOCKER_BY_ID[d.id]; if (SNS.buyLocker(S, d.id)) toast(`${k.name} Lv.${S.locker[d.id]}.`); else toast('Not enough Commendations.'); break; }
    case 'pipe_tab': if (d.v === 'calib' && !SNS.chambersOpen(S)) { toast(`${gateText('chambers', 'The Calibration Chambers open')}.`); break; } pipeTab = d.v; selPipe = selPipe || 'smelter'; break;
    case 'ch_focus': S.chamberFocus = d.id; toast(`${SNS.CHAMBERS[d.id].name} focused: it fills twice as fast.`); break;
    case 'ch_pour': {
      // Salvage through the Calibration Still into this chamber (pourResidue returns the units: RESIDUE_XP fill each)
      const before = S.res.salvage || 0, n = SNS.pourResidue(S, d.id, d.n === 'all' ? 'all' : +d.n);
      toast(n ? `+${fmt(n * (SNS.RESIDUE_XP || 15))} fill into the ${SNS.CHAMBERS[d.id].name} for ${fmt(before - (S.res.salvage || 0))} Salvage.` : 'Not enough Salvage for the Calibration Still.');
      if (n) SFX.play('buy');
      break;
    }
    case 'trial_start':
      if (confirm !== 'trial_' + d.id) { confirm = 'trial_' + d.id; break; }
      confirm = null;
      { const r = SNS.startTrial(S, d.id, S._nextBuild); if (!r.ok) toast(r.msg); else { sel = null; screen = 'base'; selBase = 'refinery'; toast(`Trial started: ${SNS.TRIALS[d.id].name}. Overwrite ${SNS.TRIALS[d.id].goal} STATIC bases.`); } }
      break;
    case 'trial_abandon':
      if (confirm !== 'trial_abandon') { confirm = 'trial_abandon'; break; }
      confirm = null; SNS.abandonTrial(S); toast('Trial abandoned. The handicap is lifted.');
      break;
    case 'help_topic': helpTopic = d.k; break;
    case 'overclock': { const t = tallied(() => SNS.overclock(S, +d.h, dayKey())), r = t.out; if (!r.ok) toast(r.msg); else awayReport(r.report, 'Overclock complete', Object.assign(t.extra, { lore: takeLore(t.extra.loreBefore) })); break; }
    case 'rollback':
      if (confirm === 'rollback') {
        const g = SNS.rollback(S, S._nextBuild || S.build || 'baseline');
        confirm = null; sel = null; screen = 'base'; selBase = 'refinery';
        if (g) toast(`Rollback ${S.rollbacks} complete: +${g} DP. Firmware: ${SNS.BUILDS[S.build].name}.`);
        if (g && S.rollbacks === 1) toast('Trials unlocked in Command. Overwrite bases under a handicap to earn permanent rewards.');
      } else confirm = 'rollback';
      break;
    case 'doctrine': SNS.buyDoctrine(S, d.id); break;
    case 'toggle_relic': {
      const r = SNS.toggleRelic(S, d.id);
      if (r.ok) toast(`${SNS.FACTION_RELICS[d.id].name} ${r.slotted ? 'slotted into Fleet' : 'unslotted'}.`);
      else if (r.msg) toast(r.msg);
      break;
    }
    case 'away_pod': {   // claim every waiting pod from the report and say what they paid, in place
      const before = Object.assign({}, S.res);
      let n = 0;
      while (podsWaiting() && n < 10) { const r = SNS.collectSupplyPod(S); if (!r || r.ok === false) break; n++; }
      const got = Object.keys(before).filter(k => (S.res[k] || 0) - (before[k] || 0) >= 0.5).map(k => `+${fmt(S.res[k] - before[k])} ${RES_NAME[k] || k}`);
      const el = document.querySelector('#modal .away-pod');
      if (el && n) el.outerHTML = `<div class="away-pod done">${ico('drone')} ${n} Supply Pod${n === 1 ? '' : 's'} claimed${got.length ? ': ' + got.join(', ') : ''}</div>`;
      break;
    }
    case 'collect_pod': {
      SNS.collectSupplyPod(S, d.id);
      break;
    }
    case 'echo_start': {   // an unattended reclaim of a base SIGNAL held in an earlier run; the sim writes the log lines
      const r = typeof SNS.startEcho === 'function' ? SNS.startEcho(S, d.id) : { ok: false, msg: 'Echo reclaims need a newer sim.js.' };
      if (!r || !r.ok) { toast((r && r.msg) || 'The echo could not start.'); break; }
      if (screen !== 'world') {   // from the away digest: land on the map, where the card shows the progress
        exitBuildMode(); worldTab = 'bases'; selWorldBase = d.id; screen = 'world';
        if (window.World && World.focusWorldBase) World.focusWorldBase(d.id);
      }
      break;
    }
    case 'goal_base': {
      exitBuildMode();
      worldTab = 'bases';
      // 20 Dec 2026 (playtest): on the map already, with its panel scrolled away from the base's card (the map tour ends
      // down at the Fleet row), the goal's Map button changed nothing a player could see. The base's card comes into
      // view (wpShowPicked). Arriving from another screen the panel still opens at its top, on the Recommended card.
      const onMap = screen === 'world';
      selWorldBase = d.id;
      if (screen !== 'world') screen = 'world';
      if (window.World && World.focusWorldBase) World.focusWorldBase(d.id);
      if (onMap) wpShowPicked();
      break;
    }
    case 'jump_unlock': {
      exitBuildMode();
      if (d.b) {
        SNS.visitBase(S, 'hq');
        focusBaseBuilding(d.b);
      } else if (d.s) {
        if (d.engine) { pipeTab = 'engines'; selPipe = d.engine; pipeFold = false; }
        if (screen !== d.s) return act('screen', d);
      }
      break;
    }
    case 'begin_splash':
      dismissSplash(!!d.replay);
      return;
    case 'replay_splash':
      modal('');
      showSplash(true);
      return;
    case 'about':
      showAbout();
      return;
    case 'settings':
      showSettingsMenu();
      $('modal').querySelector('[data-act="closemodal"]')?.focus();
      return;
    case 'debug':
      showDebugMenu();
      $('modal').querySelector('[data-act="settings"]')?.focus();
      return;
    case 'timelapse': {
      if (RELEASE) return;
      S.devSpeed = SNS.nextTimeLapseSpeed(S.devSpeed);
      toast(S.devSpeed > 1 ? `⏩ Time Lapse: ${S.devSpeed}× speed` : 'Time Lapse off (1× normal speed)');
      break;
    }
    case 'speed':
      if (!isDebugEnabled() || !TIME_LAPSE_SPEEDS.includes(+d.v)) return;
      S.devSpeed = +d.v;
      showDebugMenu();
      $('modal').querySelector(`[data-act="speed"][data-v="${S.devSpeed}"]`)?.focus();
      break;
    case 'devkeys':
      if (!isDebugEnabled()) return;
      S.res.keys += 50;
      toast('+50 Beryl.');
      break;
    case 'sound':
      SFX.setEnabled(!SFX.enabled);
      showSettingsMenu();
      $('modal').querySelector('[data-act="sound"]')?.focus();
      return;
    case 'music':
      if (SFX.setMusicEnabled) SFX.setMusicEnabled(!SFX.musicEnabled);
      showSettingsMenu();
      $('modal').querySelector('[data-act="music"]')?.focus();
      return;
    case 'notify': notifySet(d.v); return;
    case 'paint': {
      const p = PAINT_OPTS.find(o => o.id === d.v); if (!p) return;
      if (isPaintOwned(p)) equipPaint(p.id);
      else showPaintOffer(p.id);
      return;
    }
    case 'paint_buy': {
      const p = PAINT_OPTS.find(o => o.id === d.v); if (!p) return;
      // Alpha stub: no billing yet. A store build replaces this with Google Play Billing / Steam and a server check.
      if (!cosm.owned.includes(p.id)) cosm.owned.push(p.id);
      saveCosmetics();
      equipPaint(p.id);
      return;
    }
    case 'caret':
      setCaretMode(d.v);
      showSettingsMenu();
      $('modal').querySelector(`[data-act="caret"][data-v="${d.v}"]`)?.focus();
      return;
    case 'caret_tap':   // a tap on Caret's bubble: the whole line now, then the next line, then (on a card) close it
      if (caretCardT && caretCardT.root.isConnected) caretCardT.tap();
      return;
    case 'ambient':
      if (window.World && World.setAmbient) World.setAmbient(d.v);
      showSettingsMenu();
      $('modal').querySelector(`[data-act="ambient"][data-v="${d.v}"]`)?.focus();
      return;
    case 'tod':
      if (window.World && World.setTimeOfDay) World.setTimeOfDay(d.v);
      showSettingsMenu();
      $('modal').querySelector(`[data-act="tod"][data-v="${d.v}"]`)?.focus();
      return;
    case 'textsize':
      if (window.SNSTextSize) window.SNSTextSize.set(d.v);
      if ($('modal').querySelector('#settings-title')) { showSettingsMenu(); $('modal').querySelector(`[data-act="textsize"][data-v="${window.SNSTextSize ? window.SNSTextSize.get() : 100}"]`)?.focus(); }
      return;
    case 'orient':
      setOrientPref(d.v);
      if ($('modal').querySelector('#settings-title')) { showSettingsMenu(); $('modal').querySelector(`[data-act="orient"][data-v="${d.v}"]`)?.focus(); }
      return;
    case 'numfmt':
      setNumFmtMode(d.v);
      renderAll();
      if ($('modal').querySelector('#settings-title')) { showSettingsMenu(); $('modal').querySelector(`[data-act="numfmt"][data-v="${numFmtMode}"]`)?.focus(); }
      return;
    case 'quality':
      if (window.World && World.setQuality) World.setQuality(d.v);
      showSettingsMenu();
      $('modal').querySelector(`[data-act="quality"][data-v="${d.v}"]`)?.focus();
      return;
    case 'export_save':
      showSaveExport();
      return;
    case 'export_copy': {
      const ta = $('export-ta');
      if (ta) copyText(ta.value, ta, $('export-status'), 'Copied. Keep this code to back up your campaign or move it to another device.');
      return;
    }
    case 'import_save':
      showSaveImport();
      return;
    case 'import_apply':   // the old name of Check code
    case 'import_check': {
      // nothing is written here: a code that fails to decode, migrate or run one second is refused with the reason
      const ta = $('import-ta'), st = $('import-status');
      const res = window.SNSSaveCode ? window.SNSSaveCode.load(ta ? ta.value : '', SNS) : { ok: false, msg: 'Save codes are not available in this copy of the game.' };
      if (!res.ok) { if (st) st.textContent = res.msg; else toast(res.msg); return; }
      pendingImport = { state: res.state };
      showImportConfirm();
      return;
    }
    case 'import_confirm':
      if (!pendingImport) { showSaveImport(); return; }
      replaceCampaign(pendingImport.state, true);
      return;
    case 'import_undo': {   // swap back: the imported campaign becomes the kept copy, so this can be undone too
      const bak = importBackup();
      if (!bak) { showSaveImport(); return; }
      let state;
      try { state = SNS.decodeCampaignSave(bak.raw); } catch (_) { toast('That copy can no longer be read.'); return; }
      replaceCampaign(state, true);
      return;
    }
    case 'feedback':
      showFeedback(d.from);
      return;
    case 'feedback_copy': {   // also on the "Open the comments page" link, which opens the page itself
      const ta = $('fb-info');
      copyText(ta ? ta.value : feedbackInfo(), ta, $('fb-status'), d.open ? 'Details copied: paste them into your comment.' : 'Copied. Paste it into your comment.');
      return;
    }
    case 'stats':
      SNST.setConsent(d.v === 'on');
      if ($('modal').querySelector('#settings-title')) { showSettingsMenu(); $('modal').querySelector(`[data-act="stats"][data-v="${d.v}"]`)?.focus(); }
      return;
    case 'stats_splash':   // the title screen's question: answer, then show the answer in place
      SNST.setConsent(d.v === 'on');
      { const el = $('sp-consent'); if (el) el.outerHTML = splashConsentHtml(); }
      return;
    case 'toggle_drawer': {
      const dockEl = $('console');
      const btn = $('drawertoggle');
      if (dockEl && btn) {
        const collapsed = dockEl.classList.toggle('drawer-collapsed');
        btn.setAttribute('aria-expanded', String(!collapsed));
        btn.textContent = collapsed ? '▴ Show Console' : '▾ Hide Console';
        renderTopBar();
      }
      return;
    }
    case 'reset': confirmProgressReset(); return;
    case 'reset_confirm': resetProgress(); return;
    case 'ledger': showLedger(d.k); break;
    case 'res_all': showAllRes(); break;
    case 'broadcast': {
      const r = SNS.setBroadcast(S, d.m);
      if (!r.ok) toast(r.reason);
      else { SFX.play('click'); toast({ dark: 'Dark: STATIC’s ledger lets SIGNAL’s entry go stale. Data −25%.', normal: 'Broadcasting normally.', loud: 'Loud: SIGNAL is a priority entry now. Assaults sooner and bigger, payouts ×1.25, Data +25%.' }[d.m]); }
      break;
    }
    case 'siege_break': {
      const sg = S.siege;
      if (!sg) break;
      if ((S.activeBase || 'hq') !== sg.target) {
        if (!SNS.visitBase(S, sg.target)) { toast(`Cannot reach ${sg.name}.`); break; }
        if (window.World && World.recenter) World.recenter();
      }
      screen = 'base'; selBase = 'hq';
      const r = SNS.breakSiege(S);
      if (!r.ok) toast(r.reason);
      break;
    }
    case 'siege_review': {
      const sg = S.siege;
      if (!sg) break;
      exitBuildMode();
      if (!SNS.visitBase(S, sg.target)) { toast(`Cannot reach ${sg.name}.`); break; }
      screen = 'base'; selBase = 'hq';
      if ($('console').classList.contains('drawer-collapsed')) act('toggle_drawer', {});
      if (window.World && World.recenter) World.recenter();
      break;
    }
    case 'siege_camp': {
      if (!S.siege || (S.activeBase || 'hq') !== S.siege.target) break;
      const camp = SNS.siegeCampSpot(S, SNS.siegeApproach(S.siege));   // past the treeline, where world3d draws it
      $('console').classList.add('camp-view');
      // 7 Dec 2026: framed wide enough to take in the camp and the drain it runs from the base's Haulers and Kites
      const ci = World.getCameraInfo ? World.getCameraInfo() : null, far = phoneLayout() ? 52 : 50;
      World.focusPoint(camp.x * 0.6, camp.z * 0.6, Math.max((ci && ci.dist) || 33, far));
      break;
    }
    case 'siege_explain': siegeNoticeCard(true); break;
    case 'siege_show': {
      ledgerKind = null; modal('');
      act('siege_review', {});
      if (S.siege && (S.activeBase || 'hq') === S.siege.target) act('siege_camp', {});
      break;
    }
    case 'siege_camp_close':
      $('console').classList.remove('camp-view');
      World.recenter();
      break;
    case 'pb_sel': pbSel.bus = d.bus === 'combat' ? 'combat' : 'econ'; pbSel.slot = Math.max(0, parseInt(d.slot, 10) || 0); break;
    case 'pb_clear': { const r = SNS.w5call('patchbayInstall', S, d.bus, parseInt(d.slot, 10) || 0, null); if (r && r.ok) save(); else toast((r && r.msg) || 'Could not change the rack.'); break; }
    case 'pb_install': { const r = SNS.w5call('patchbayInstall', S, pbSel.bus, pbSel.slot, d.id); if (r && r.ok) { save(); SFX.play('click'); } else toast((r && r.msg) || 'Could not install it.'); break; }
    case 'pb_tune': { const r = SNS.w5call('patchbayTune', S, d.id); if (r && r.ok) { save(); toast(`Tuned to Lv.${r.lvl}.`); } else toast((r && r.msg) || 'Could not tune it.'); break; }
    case 'pb_preset': { const r = SNS.w5call('patchbayPreset', S, d.do, d.id); if (r && r.ok) { save(); toast(d.do === 'save' ? 'Rack saved.' : `Loaded ${r.name}${r.skipped && r.skipped.length ? ' (a chip you do not own was left out)' : ''}.`); } else toast((r && r.msg) || 'Could not use the preset.'); break; }
    case 'cl_fw': { const r = SNS.w5call('carrierSetSecondary', S, d.id || null); if (r && r.ok) { save(); toast(d.id ? 'Second firmware set.' : 'Second firmware cleared.'); } else toast((r && r.msg) || 'Could not change it.'); break; }
    case 'rfc_open': rfcPending = null; showRfc(); return;
    case 'rfc_close': rfcPending = null; modal(''); return;
    case 'rfc_copy': { const ta = $('rfc-out'); if (ta) copyText(ta.value, ta, $('rfc-status'), 'Copied. Share it anywhere.'); return; }
    case 'rfc_check': {
      const ta = $('rfc-in'), st = $('rfc-status'), code = ta ? ta.value.trim() : '';
      const r = SNS.w5call('blueprintCheck', S, code);
      if (!r || !r.ok) { rfcPending = null; if (st) { st.style.color = '#fca5a5'; st.textContent = (r && r.msg) || 'Could not read that code.'; } return; }
      rfcPending = code;
      if (st) { st.style.color = ''; st.innerHTML = `This code holds ${r.stats.buildings} structures, ${r.stats.turrets} turrets and ${r.stats.barricades} barricades${r.meta && r.meta.band ? ` (from a player at Band ${esc(r.meta.band)})` : ''}. ${r.turretsMatched} of its turrets match yours, ${r.rolesToChange} would change role. <button class="btn sm primary" data-act="rfc_apply" ${r.rolesToChange ? '' : 'disabled'}>Apply turret roles</button>`; }
      return;
    }
    case 'rfc_apply': { const r = rfcPending ? SNS.w5call('blueprintApply', S, rfcPending) : null; if (r && r.ok) { save(); rfcPending = null; showRfc(`Done: ${r.rolesSet} turret role${r.rolesSet === 1 ? '' : 's'} changed.`); } else { toast((r && r.msg) || 'Check a code first.'); } return; }
    case 'ho_ask': hoConfirm = true; hoDone = null; break;
    case 'ho_cancel': hoConfirm = false; break;
    case 'ho_do': { hoConfirm = false; const r = SNS.w5call('handoverPerform', S); if (r && r.ok) { hoDone = r; save(); SFX.play('milestone'); toast(`Sector Handover ${r.handovers} complete.`); } else toast((r && r.msg) || 'Not ready for a Handover.'); break; }
    case 'cl_sweep': { const r = SNS.w5call('carrierAutoSweep', S); if (r && r.ok) { save(); SFX.play('sweep_win'); toast(`Auto-sweep cleared Band ${r.band}: +${r.harmonicGained} Harmonic Tuning.`); } else toast((r && r.msg) || 'Auto-Sweep failed.'); break; }
    case 'db_start': { dbResult = null; const r = SNS.w5call('deepBandStart', S, dbStrength()); if (!r || !r.ok) toast((r && r.msg) || 'Could not start the sweep.'); else save(); break; }
    case 'db_abandon': SNS.w5call('deepBandAbandon', S); dbResult = null; save(); break;
    case 'db_focus': dbCtl.focus = d.v; break;
    case 'db_repair': dbCtl.repair = !dbCtl.repair; break;
    case 'def_live': { const r = SNS.w5call('defenseLaunch', S); if (r && r.ok) { fortOpen = false; defCamWide(); SFX.play('launch'); save(); renderAll(); } else toast((r && r.reason) || 'No alert to answer.'); break; }
    case 'def_fort': fortOpen = !fortOpen; if (fortOpen) defCamWide(); renderDefDock(); break;
    case 'fort_done': fortOpen = false; renderDefDock(); break;
    case 'fort_sel': fortSel = d.id; renderDefDock(); break;
    case 'fort_add': { const r = SNS.w5call('barricadeAdd', S); if (r && r.ok) { fortSel = r.id; save(); SFX.play('build_place'); } else toast((r && r.reason) || 'Could not place it.'); renderDefDock(); break; }
    case 'fort_nudge': { const r = SNS.w5call('barricadeNudge', S, fortSel, Number(d.dx), Number(d.dz), Number(d.da)); if (r && r.ok) save(); else toast((r && r.reason) || 'Blocked.'); renderDefDock(); break; }
    case 'fort_up': { const r = SNS.w5call('barricadeUpgrade', S, fortSel); if (r && r.ok) { save(); SFX.play('buy'); } else toast((r && r.reason) || 'Could not upgrade it.'); renderDefDock(); break; }
    case 'fort_rm': { const r = SNS.w5call('barricadeRemove', S, fortSel); if (r && r.ok) save(); else toast((r && r.reason) || 'Could not remove it.'); renderDefDock(); break; }
    case 'dd_cast': { const r = SNS.w5call('defenseCast', S, d.kind); if (!r || !r.ok) toast((r && r.reason) || 'Not ready.'); else SFX.play(d.kind === 'laser' ? 'strike' : 'click'); renderDefDock(); break; }
    case 'dd_scramble': { const r = SNS.w5call('defenseScramble', S, d.id); if (!r || !r.ok) toast((r && r.reason) || 'Could not scramble.'); else { toast(`${r.spawned} troopers scrambled from the strip.`); SFX.play('launch'); } renderDefDock(); break; }
    case 'def_open': modal(defensePanelHtml(), 'def-box'); break;
    case 'def_focus': {   // Ruling 324: the Incoming pill takes the player to the Base Defense controls at Forward Command
      if (S.raid || S.siege) break;
      exitBuildMode(); screen = 'base'; selBase = 'hq';
      if ($('console').classList.contains('drawer-collapsed')) act('toggle_drawer', {});
      renderAll();
      defLitUntil = performance.now() + 1800; renderAll();   // the highlight is part of the card's markup, so a refresh cannot drop it
      setTimeout(() => { const card = document.querySelector('.def-card.alert'); if (card) card.scrollIntoView({ block: 'nearest' }); }, 60);
      break;
    }
    case 'def_close': modal(''); break;
    case 'def_role': { const r = SNS.defenseSetRole(S, d.id, d.role); if (!r.ok) toast(r.reason || 'Could not change the role.'); else { save(); renderAll(); defenseRefreshPanel(); } break; }
    case 'def_auto': {
      const r = SNS.defenseAuto(S);
      if (!r.ok) { toast(r.reason || 'Nothing to answer right now.'); break; }
      const o = r.outcome;
      toast(o.result === 'win' ? `Held. +${defBountyLine(o.bounty)}. Fortified for 30 minutes.` : 'Pushed back, nothing lost. Output dips a little for 5 minutes.');
      SFX.play(o.result === 'win' ? 'sweep_win' : 'loss');
      save(); renderAll(); defenseRefreshPanel();
      break;
    }
    case 'siege_turrets': {
      const r = SNS.resolveSiegeByTurrets(S);
      if (!r.ok) toast(r.reason);
      else SFX.play(r.held ? 'sweep_win' : 'loss');
      break;
    }
    case 'spoof': {
      const r = SNS.spoofQuota(S);
      if (!r.ok) toast(r.reason);
      break;
    }
    case 'convert': {
      const r = SNS.convertBuy(S, d.k, d.n === 'max' ? 'max' : Number(d.n));
      if (!r.ok) toast(r.msg);
      else { SFX.play('click'); toast(r.chamber && SNS.CHAMBERS[r.chamber] ? `+${fmt(r.fill)} fill into the ${SNS.CHAMBERS[r.chamber].name} for ${fmt(r.cost)} ${RES_NAME[r.from]}` : `+${fmt(r.n)} ${RES_NAME[d.k]} for ${fmt(r.cost)} ${RES_NAME[r.from]}`); }
      if (ledgerKind) showLedger(ledgerKind);
      break;
    }
    case 'set_order': {
      const r = SNS.setStandingOrder(S, d.id);
      if (!r.ok) { toast(r.msg); break; }
      const O = SNS.STANDING_ORDERS[r.id], hrs = Math.round(((SNS.ORDER_TUNE && SNS.ORDER_TUNE.after) || 3600) / 3600);
      toast(r.id === 'none' ? 'No standing order: everything runs as usual while you are away.' : `Standing Order: ${O.name}. It takes hold after your first ${hrs} h away.`);
      // the away digest is a static modal: swap its picker in place (the Command screen re-renders on its own)
      $('modal').querySelectorAll('.so-pick').forEach(el => { el.outerHTML = standingOrderHtml(el.dataset.mode || 'away'); });
      break;
    }
    case 'intro_open': modal(''); exitBuildMode(); screen = d.s; if (S.seenSys && SYSTEM_INTRO[d.s]) S.seenSys[d.s] = 1; break;
    case 'intro_replay': introCard(d.s, 'replay'); break;
    case 'welcome_replay': showWelcome(); break;
    case 'keymode': setKeyMode(keyMode === 'numbers' ? 'grid' : 'numbers'); showSettingsMenu(); renderAll(); break;
    case 'guide_replay': {
      // what it truly does: clears the tip marks (the Pipeline and Research coaches, the first-meeting panels). The six steps run once, on a new save.
      S.coachSeen = {}; coachKey = ''; meetKey = ''; meetOpen = ''; pipeBeat = 0;
      const rb = document.querySelector('[data-act="guide_replay"]');
      if (rb) { rb.textContent = window.SNS_GUIDE_TEXT.replayTips.done; rb.disabled = true; } else toast(window.SNS_GUIDE_TEXT.replayTips.done);
      break;
    }
    case 'hints_off':   // the opening card's "Turn hints off" (22 Dec 2026, owner): Caret goes quiet, the guide cards and first-raid beats stop (coachTick), then the card closes
      setCaretMode('off');
      toast(window.SNS_GUIDE_TEXT.welcome.offDone);
      // falls through
    case 'intro_ok':   // an intro card's Got it (7 Dec 2026, playtests): a press while Caret still types finishes the line first
      if (caretCardT && !caretCardT.done && caretCardT.root.isConnected) { caretCardT.tap(); return; }
      // falls through
    case 'unlock_equip': {
      // Ruling 301: one tap from the unlock card to that unit in a squad. A unit with its own squad type takes it on the
      // ship the Barracks has selected; one without (Howitzer, Wisp) opens the Barracks with the custom mix open.
      const m = UNIT_UNLOCK_MAP[d.u], ship = barracksShip();
      modal('');
      if (!m || !ship) break;
      SNS.visitBase(S, 'hq'); focusBaseBuilding('barracks');
      const pid = SNS.LOADOUT_ORDER.find(id => SNS.LOADOUT_PRESETS[id].mix[m.unit]);
      if (pid && SNS.setLoadout(S, ship.id, pid)) {
        if (SNS.total(SNS.squadMissing(S, ship))) SNS.trainSquad(S, ship, c);
        toast(`${ship.name}: ${SNS.LOADOUT_PRESETS[pid].name} squad. ${SNS.UNITS[m.unit].name} joins it.`);
      } else { squadCustom = true; toast(`Add the ${SNS.UNITS[m.unit].name} with + under the squad types.`); }
      break;
    }
    case 'closemodal': {
      const debug = $('modal').querySelector('.debug-box');
      ledgerKind = null;
      modal('');
      if (debug) $('dock').querySelector('[data-act="settings"]')?.focus();
      // the opening card hands the camera to the first building; a card closed in a raid or on another screen never moves it (Ruling 298-B)
      if (!debug && !S.raid && screen === 'base' && (S.stage || 0) === 0 && window.World && World.focusBuilding) World.focusBuilding('refinery');
      break;
    }
  }
  drainStageToasts();
  save(); renderAll();
}

function drainStageToasts() {
  if (!S) return;
  // a live raid's feed is for the fight: the base's level milestones and jackpots wait until it ends (7 Dec 2026,
  // playtests: "Squad Drill Sim Lv.10 Milestone" piled onto the phone's feed over the core)
  if (S.juiceEvents && S.juiceEvents.length && !(S.raid && S.raid.status === 'active')) {
    for (const ev of S.juiceEvents.splice(0)) {
      toast(ev.text);
      SFX.play(ev.kind === 'jackpot' ? 'jackpot' : ev.kind === 'warn' ? 'sweep_warn' : 'milestone');
      if (ev.kind !== 'warn') triggerFxFlash();
    }
  }
  // beta.20 item 6: a finished chapter banners once and sends one "chapter:<id>" statistics event (SNST keeps opt-in and never prints keys)
  if (S.newChapter && S.newChapter.length) {
    for (const cid of S.newChapter.splice(0)) {
      const ch = SNS.CHAPTERS.find(x => x.id === cid);
      if (!ch) continue;
      SNST.design('chapter:' + cid);
      if (!ch.step && !ch.menu) toast(`★ Chapter done: ${ch.name}`);   // a guide step already has its own complete banner below
    }
  }
  if (!S.newStage || !S.newStage.length) return;
  for (const sid of S.newStage.splice(0)) {
    const st = SNS.STAGES[sid];
    if (st) {
      const WT = window.SNS_GUIDE_TEXT.win, gain = Object.entries(st.gives || {}).map(([k, v]) => `+${fmt(v)} ${RES_NAME[k] || k}`).join(', ');
      toast(SNS.revealOn(S) && WT ? WT.toast.replace('{n}', sid + 1).replace('{gain}', gain) : `★ ${st.title} complete! ${st.rewardText}`);   // item 17: short on a new save, the numbers fly instead
      flyReward(st.gives, sid);
    }
    if (sid === GSTEP.base && screen === 'base' && !buildMode && !SNS.activeOutpost(S)) focusBaseBuilding('barracks');
    // the Hub stands: the Pipeline opens, and its card comes up at once (not on the first visit) to explain the lanes
    if (sid === GSTEP.hub && SYSTEM_INTRO.pipeline && !SNS.revealOn(S)) introForce = 'pipeline';   // a new save gets "New: Pipeline" instead of the full-screen card
  }
}

// A press on any control surface holds the frame loop's rebuilds until its click lands, so a refresh can never swap a
// button out from under the pointer between press and release (7 Dec 2026: Star Chart; 22 Dec 2026: the Dropship's
// Upgrade button in the deck did nothing)
const PRESS_HOLD_ZONE = '#overlay, #console, #topbar, #modal';
let uiPressAt = 0, uiPressTimer = 0;
const uiPressHeld = () => uiPressAt > 0 && performance.now() - uiPressAt < 4000;   // a lost pointerup can never freeze the screen
function uiPressEnd() { clearTimeout(uiPressTimer); uiPressAt = 0; }
document.addEventListener('pointerdown', e => { uiPressEnd(); if (e.target && e.target.closest && e.target.closest(PRESS_HOLD_ZONE)) uiPressAt = performance.now(); }, true);
document.addEventListener('pointerup', () => { uiPressTimer = setTimeout(uiPressEnd, 120); }, true);   // a touch's click can follow a task later
document.addEventListener('pointercancel', uiPressEnd, true);
document.addEventListener('click', uiPressEnd, true);
window.addEventListener('blur', uiPressEnd);
// Click, minimap click/drag and keyboard (command keys, 1-9 squads, A all, F squad skill, Q-Y broadcasts, Esc)
let raidPress = null;
const RAID_PRESS_ZONE = '#rightconsole, #centerconsole, #raidhud';
document.addEventListener('pointerdown', e => {
  SFX.unlock();
  raidPress = null;
  if (!S || !S.raid || e.button !== 0) return;
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || !b.closest(RAID_PRESS_ZONE)) return;
  // Act on press: the raid deck refreshes several times a second, so a click's target can be
  // replaced before the button is released.
  raidPress = { action: b.dataset.act, id: b.dataset.id };
  SFX.play('click', S);
  act(b.dataset.act, b.dataset);
  if (SFX.spent) SFX.spent(S);
});
document.addEventListener('click', e => {
  if (moreOpen && !e.target.closest('#morepop,.tab.more')) { moreOpen = false; renderTabBar(); }
  if (sitePopOpen && !e.target.closest('#sitepop,#sitechip')) { sitePopOpen = false; renderSiteChip(); }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || b.tagName === 'SELECT') return;
  if (e.detail > 0 && b.closest(RAID_PRESS_ZONE)
    && raidPress?.action === b.dataset.act && raidPress.id === b.dataset.id) return;
  if (b.dataset.act !== 'caret_tap') SFX.play(b.dataset.act === 'screen' || b.dataset.act === 'group' ? 'tab' : 'click', S);   // Caret's voice answers its own taps
  act(b.dataset.act, b.dataset);
  if (SFX.spent) SFX.spent(S);
});
// R221 F4: the Android Back button. MainActivity calls this and treats `true` as "handled"; `false` means the game is at
// its top level, so the app runs its own press-twice-to-exit. Order: topmost card, then the open mode, then the screen.
window.__snsBack = function () {
  try {
    if (!S) return false;
    const box = $('modal').querySelector('.box');
    if ($('modal').innerHTML) {
      // a finished raid's result card is closed only by its own buttons; the mid-raid "Pull out now?" card has Keep Fighting
      if (box && box.classList.contains('rs-box') && !(S.raid && S.raid.status === 'active')) return true;
      act('closemodal', {}); return true;
    }
    if ($('console').classList.contains('camp-view')) { act('siege_camp_close', {}); return true; }
    if (S.raid && S.raid.status === 'active') { act('raid_extract', {}); return true; }
    if (moveId) { cancelMovePlacement(); renderAll(); return true; }
    if (buildMode || moveMode) { exitBuildMode(); renderAll(); return true; }
    if (screen !== 'base') { act('screen', { s: 'base' }); return true; }
  } catch (err) { /* a failed Back must never trap the player: fall through to the app's own exit */ }
  return false;
};
document.addEventListener('keydown', e => {
  if (!S) return;
  SFX.unlock();
  const dialog = $('modal').querySelector('.box');
  if (dialog && e.key === 'Tab') {
    const controls = dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]');
    const first = controls[0], last = controls[controls.length - 1];
    const edge = e.shiftKey ? first : last;
    if (document.activeElement === edge || document.activeElement === dialog || !dialog.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && document.activeElement && document.activeElement.classList.contains('caret-say')) { e.preventDefault(); act('caret_tap', {}); return; }
  if (e.key === 'Escape') {
    // r3: Esc disarms a broadcast in a raid, so it never closes the raid's result card (only its own buttons do; the
    // mid-raid "Pull out now?" card has Keep Fighting for that)
    if ($('modal').querySelector('.box.rs-box')) { if (S.raid && S.raid.activeAbility) S.raid.activeAbility = null; return; }
    if ($('modal').innerHTML) { act('closemodal', {}); return; }
    if ($('console').classList.contains('camp-view')) { act('siege_camp_close', {}); return; }
    if (moveId) { cancelMovePlacement(); renderAll(); return; }
    if (buildMode || moveMode) { exitBuildMode(); renderAll(); return; }
    if (!S.raid && screen !== 'base') { act('screen', { s: 'base' }); return; }
  }
  if ($('modal').firstChild || $('console').classList.contains('camp-view')) return;
  { const dir = panKeyDir(e); if (dir && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && (S.raid || screen === 'base' || screen === 'world')) { heldPan.add(e.key.toLowerCase()); e.preventDefault(); return; } }
  // number keys 1 to 9 switch sites on a desktop: one keypress (beta.20 item 0, Part A). Not with "numbers" chosen: there 1 to 6 are the action keys (beta.19)
  if (!S.raid && keyMode !== 'numbers' && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !phoneLayout()
    && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) {
    const sites = SNS.outpostList ? SNS.outpostList(S) : [], to = sites[Number(e.key) - 1];
    if (sites.length > 1 && to && to.id !== (S.activeBase || 'hq')) { act('visit_base', { id: to.id }); return; }
  }
  // r3: M is the World Map (as the Hangar's button says); Move mode takes V. The M branch below used to be unreachable.
  if (!S.raid && screen === 'base' && (e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey
    && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) {
    if (moveMode) exitBuildMode(); else enterMoveMode();
    renderAll();
    return;
  }
  // M is the World Map from every screen, as its button says, not only from the base (7 Dec 2026, playtests: nothing
  // on Research or Intercepts); on the map it goes back to the base
  if (!S.raid && (e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat
    && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && SNS.isHomeBuilt(S, 'hangar')) {
    if (moveMode || buildMode) exitBuildMode();
    act('screen', { s: screen === 'world' ? 'base' : 'world' });
    return;
  }
  if (S.raid) {
    const n = Number(e.key);
    if (n >= 1 && n <= 9) {
      const sq = S.raid.squads[n - 1];
      if (sq && sq.state !== 'wiped') act('raid_squad', { id: sq.id });
    }
    const k = e.key.toUpperCase();
    if (k === 'A' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { act('raid_all', {}); return; }
    if (k === 'F') {
      const R = S.raid;
      const list = R.selAll ? R.squads.filter(q => q.state === 'deployed') : R.squads.filter(q => q.id === R.selectedSquadId);
      const ready = list.filter(q => q.state === 'deployed' && !(q.abCd > 0));
      if (!ready.length) { const q = list[0]; if (q) act('squad_skill', { id: q.id }); return; }
      for (const q of ready) SNS.useSquadAbility(S, q.id);
      renderRaidBottomDeck();
      return;
    }
    const ord = !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && ordersOn() ? { V: 'move', H: 'hold', X: 'retreat' }[k] : '';
    if (ord) { act('raid_order', { o: ord }); return; }
    const ab = Object.values(SNS.BROADCASTS).find(x => x.hk === k);
    if (ab) act('bc_arm', { id: ab.id });
    if (e.key === 'Escape' && S.raid.activeAbility) { S.raid.activeAbility = null; renderRaidHud(); renderRaidBottomDeck(); }
    if (e.key === 'Escape' && raidMoveArm) { raidMoveArm = false; renderRaidHud(); renderRaidBottomDeck(); }
    return;
  }
  if (screen === 'base' && !$('modal').innerHTML) {
    let k = e.key.toUpperCase();
    if (k === 'M' && !e.ctrlKey && !e.metaKey && !e.altKey && SNS.isHomeBuilt(S, 'hangar')) { if (moveMode || buildMode) exitBuildMode(); act('screen', { s: 'world' }); return; }
    if (keyMode === 'numbers') k = /^[1-6]$/.test(e.key) ? GRID_KEYS[+e.key - 1] : '';   // with numbers chosen, no letter fires a building action
    const cmd = k && currentCmds.find(x => x.hk === k && (x.enabled || x.open));
    if (cmd) act(cmd.actName, cmd.dataObj || {});
  }
});

document.addEventListener('keyup', e => { heldPan.delete(e.key.toLowerCase()); });
window.addEventListener('blur', () => heldPan.clear());
function applyKeyPan(dt) {
  if (!heldPan.size || !window.World || !World.keyPan) return;
  let dx = 0, dy = 0;
  for (const k of heldPan) { const d = PAN_KEYS[Object.keys(PAN_KEYS).find(n => n.toLowerCase() === k) || ''] || (keyMode === 'numbers' ? PAN_WASD[k] : null); if (d) { dx += d[0]; dy += d[1]; } }
  if (dx || dy) World.keyPan(Math.sign(dx), Math.sign(dy), 240 * dt);
}
window.__keyPanTest = (dx, dy) => World.keyPan(dx, dy, 100);   // QA hook: where the view moves for one step
// ---------------------------------------------------------------- smooth 60fps simulation & render loop
let lastFrameT = performance.now();
// Run the rules for a stretch of time while counting every rise and fall of each currency, so the digest can show
// earned vs spent (the net alone hides what automation spent) and which systems moved
function tallied(run) {
  const snap = awaySnap(), gross = {}, raw = S.res, loreBefore = (S.newLore || []).length;
  const tally = new Proxy(raw, { set(t, k, v) {
    const old = t[k];
    if (typeof v === 'number' && typeof old === 'number' && v !== old) { const g = gross[k] || (gross[k] = { in: 0, out: 0 }); if (v > old) g.in += v - old; else g.out += old - v; }
    t[k] = v; return true;
  } });
  let out;
  S.res = tally;
  try { out = run(); } finally { if (S.res === tally) S.res = raw; }
  return { out, extra: { gross, snap, loreBefore } };
}
// memories recovered during that stretch go into the digest instead of a pile of toasts
function takeLore(from) { return (S.newLore || []).splice(from || 0).map(id => SNS.LORE.find(x => x.id === id)?.title).filter(Boolean); }
// Offline rule in words, from the sim: full rate for the first hours, then a share of it up to the cap
function offlineRuleText() {
  const full = typeof SNS.offlineFullHours === 'function' ? SNS.offlineFullHours(S) : SNS.offlineCapHours(S), cap = SNS.offlineCapHours(S);
  const T = SNS.OFFLINE_TUNE || {}, tail = Math.round((T.tail != null ? T.tail : 0.25) * 100), watch = T.watchHours;
  return full >= cap ? `Offline time counts in full for ${cap} h${watch ? ` (Long Watch adds ${watch} h a level)` : ''}.`
    : `Offline time counts in full for the first ${full} h${watch ? ` (Long Watch adds ${watch} h a level)` : ''}, then at ${tail}% up to ${cap} h.`;
}
// Precision Laser heat (the rules may add it): a readout on the assault banner, and one toast per overheat
let laserToastShown = false;
function laserHeatTxt() {
  const L = typeof SNS.laserState === 'function' ? SNS.laserState(S) : null;
  if (!L) return '';
  if (L.overheated) return ' <i class="sw-bad">Laser overheated: cooling.</i>';
  return L.heat > 0.05 ? ` Laser heat ${Math.round(Math.min(1, L.heat) * 100)}%.` : '';
}
function catchUpOffline() {
  const now = Date.now();
  // 8 Dec 2026 (P7, clock bounce): time is counted from the later of the last save and the high-water mark, so a clock set back earns nothing until real time passes it
  S.lastHi = Math.max(S.lastHi || 0, S.last || 0);
  const away = (now - (S.lastHi || now)) / 1000;
  const capHours = SNS.offlineCapHours(S);
  if (away > 0) {
    const cap = capHours * 3600;
    const t = tallied(() => SNS.simulate(S, Math.min(away, cap), { offline: true })), rep = t.out;
    if (!S.raid && (away > 60 || rep.sorties.won || rep.sorties.lost)) {
      awayReport(rep, 'While you were away', Object.assign(t.extra, { lore: takeLore(t.extra.loreBefore), capped: away > cap, capHours, away }));
    }
  }
  S.last = now;
  lastFrameT = performance.now();
  save();
  return away;
}

let lastUiSync = 0;
function countBuilt(layout) {
  let n = 0;
  for (const k in layout) { const v = layout[k]; if (v && v.status === 'built') n++; }
  return n;
}
function frame(ts) {
  if (document.hidden) {
    requestAnimationFrame(frame);
    return;
  }
  const now = performance.now();
  const fdt = Math.min(0.1, Math.max(0.001, (now - lastFrameT) / 1000));
  lastFrameT = now;
  try {
    if (S) {
      const researched = S.life?.researched || 0;
      const prevUnitRes = {};
      for (const k in UNIT_UNLOCK_MAP) prevUnitRes[k] = (S.research && S.research[k]) || 0;
      let dt = window.__freeze ? 0 : fdt * (S.devSpeed || 1);
      const stepSz = Math.max(2, dt / 20);
      while (dt > 0) { const step = Math.min(dt, stepSz); SNS.tick(S, step); dt -= step; }
      if ((S.life?.researched || 0) > researched) {
        SFX.play('research_done');
        for (const k in UNIT_UNLOCK_MAP) {
          if (!prevUnitRes[k] && S.research && S.research[k] > 0 && !S.raid && !$('modal').innerHTML && !introQ.includes('unit:' + k)) {
            unitUnlockCard(k);
            break;
          }
        }
      }
      // Ruling 252: quiet non-blocking toast when an Archive Codex entry unlocks (zero forced popups)
      const pendingArc = typeof SNS.takeArchiveToasts === 'function' ? SNS.takeArchiveToasts() : [];
      if (pendingArc.length && !liveFight()) {
        const titles = pendingArc.map(x => (typeof x === 'string' ? x : (x && (x.title || x.id))) || '').filter(Boolean);
        if (titles.length) toast(titles.length === 1 ? `Archive logged: ${titles[0]}` : `Archive logged: ${titles.join(', ')}`);
      }
      if (Array.isArray(S.newArchive) && S.newArchive.length && !liveFight()) {
        const logs = Array.isArray(SNS.ARCHIVE_LOGS) ? SNS.ARCHIVE_LOGS : [];
        const titles = S.newArchive.splice(0).map(id => (logs.find(x => x.id === id) || {}).title || id).filter(Boolean);
        if (titles.length) toast(titles.length === 1 ? `Archive logged: ${titles[0]}` : `Archive logged: ${titles.join(', ')}`);
      }
      const loreT = S.newLore.splice(0).map(id => SNS.LORE.find(x => x.id === id)?.title).filter(Boolean);
      if (loreT.length) { loreBuf.push(...loreT); loreAt = loreAt || now; }
      if (loreBuf.length && now - loreAt > 900 && !liveFight() && !$('modal').innerHTML && !SNS.revealOn(S)) { toast(loreBuf.length === 1 ? 'Memory recovered: ' + loreBuf[0] : `Memories recovered: ${loreBuf.join(', ')}`); loreBuf = []; loreAt = 0; }
      applyKeyPan(fdt);
      drainStageToasts();
      watchGuideStats();
      watchScreenStats();

      if (S.raid) {
        const raidDt = typeof SNS.setRaidSpeed === 'function' ? fdt : fdt * (S.raid.speedScale != null ? S.raid.speedScale : 1);
        if (!$('modal').innerHTML && !turnGate && !window.__freeze) SNS.tickRaid(S, raidDt);
        const raid = S.raid;
        if (raid.status === 'active' || raidBlame.R !== raid) trackRaidDamage(raid);
        if (bayWatch) checkBayWatch(raid);
        if (!raid.selAll && raid.squads.find(q => q.id === raid.selectedSquadId)?.state === 'wiped') {
          const replacement = raid.squads.find(q => q.state === 'deployed');
          if (replacement) {
            raid.selectedSquadId = replacement.id;
            raid.inspectId = null;
            renderRaidHud(); renderRaidBottomDeck();
            revealRaidSquad(replacement.id);
          }
        }
        if (now - lastRaidHud > 120) { lastRaidHud = now; renderRaidHud(); renderRaidBottomDeck(); }
        if (S.raid.status !== 'active' && !raidEndedShown) {
          raidEndedShown = true;
          save();
          renderRaidHud(); renderRaidBottomDeck();
          const endedRaid = S.raid;
          const endDelay = endedRaid.status === 'victory' ? 2600 : 1200;
          setTimeout(() => {
            if (S?.raid === endedRaid) { S.raid.activeAbility = null; showRaidResultModal(SNS.raidSummary(S)); }
          }, endDelay);
        }
      } else {
        const lay = SNS.activeLayout(S);
        const prevBuilt = countBuilt(lay);
        const prevWarn = S.skirmish ? (S.skirmish.warnT || 0) : 0;
        const prevSweep = S.skirmish ? !!S.skirmish.sweepActive : false;
        SNS.tickBaseSkirmish(S, fdt);
        SNS.tickWorkers(S, fdt);
        const nowBuilt = countBuilt(lay);
        if (nowBuilt > prevBuilt) SFX.play('build_done');
        const skN = S.skirmish;
        if (skN && skN.warnT > 0 && (prevWarn <= 0 || (prevWarn > 10 && skN.warnT <= 10))) SFX.play('sweep_warn');
        if (skN && prevSweep && !skN.sweepActive) SFX.play(skN.outcome && skN.outcome.kind === 'loss' ? 'loss' : 'sweep_win');
        else if (skN && skN.outcome && skN.outcome.kind === 'loss' && skN.outcome !== lastSweepOutcome) SFX.play('loss');
        if (skN) lastSweepOutcome = skN.outcome;
        if (S.siege && S.siege.postedT !== lastSiegePosted) {
          lastSiegePosted = S.siege.postedT;
          // only for a siege posted just now while playing; one found on load is covered by the away report and the card.
          // The first one a save meets gets the siege card instead (pumpCards).
          if (S.siege.postedT > S.t - 5 && caretHeard('siege')) toast(`Siege: STATIC has camped outside ${S.siege.name} and is jamming a quarter of its output until you deal with them.`);
        }
        renderSweepBanner();
      }
      SNS.tickBoarding(S, fdt);

      if (!S.raid) { updateFastBars(); tickHudCounters(fdt); }
      if (now - lastUiSync >= 55) {
        lastUiSync = now;
        updateLiveBars();
        const sig = structKey();
        if (sig !== lastStructSig && !document.querySelector('select:focus') && !uiPressHeld()) {
          renderAll();
        }
      }
      if (S.echo) tickEchoUi();
      pumpCards(now);
      coachTick(now);
      pumpToasts();
      if (raidUsesTouch && now - lastPiScan > 250) { lastPiScan = now; addInfoButtons(); }
      if (now - lastQline > 500) { lastQline = now; const ql = document.getElementById('qline'); if (ql) { const t = qualLine(World.getQualityInfo()); if (ql.textContent !== t) ql.textContent = t; } }
      // the raid frame never reads the base modifiers, so a raid skips building them every frame (7 Dec 2026)
      World.frame(S, { base: selBase, site: sel, shipSlot: selShipSlot, mode: screen === 'world' ? 'world' : 'base', worldBase: selWorldBase }, S.raid ? null : SNS.ctx(S), ts);
    }
  } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}

function onWorldPick(pick) {
  if (!pick) { sel = null; renderAll(); return; }
  if (pick.kind === 'build_hover') {
    buildHover = { x: pick.x, z: pick.z, ok: pick.ok, reason: pick.reason || '' };
    renderBuildBanner();
    return;
  }
  if (pick.kind === 'build_place') {
    commitBuild(pick.id, pick.x, pick.z);
    return;
  }
  if (pick.kind === 'build_cancel') {
    if (moveId) cancelMovePlacement(); else exitBuildMode();
    renderAll();
    return;
  }
  if (pick.kind === 'vent') { if (screen === 'base' && !S.raid) { ventMeet = true; meetOpen = 'v:vent'; meetKey = ''; } return; }
  if (pick.kind === 'move_pick') { pickMoveTarget(pick.id); return; }
  if (pick.kind === 'base' && moveMode && !buildMode) { if (pick.id !== 'hq') pickMoveTarget(pick.id); else toast('Forward Command is anchored to the relay.'); return; }
  if (pick.kind === 'world_hq') {
    screen = 'base'; selBase = 'hq';
    if (window.World && World.focusBuilding) World.focusBuilding('hq');
    renderAll();
    return;
  }
  if (pick.kind === 'world_base') {
    if (SNS.mapTutorialLock(S) && !/^rustwall_/.test(pick.id)) { toast('Overwrite Rustwall Outpost first: the rest of the map opens once it is online.'); return; }
    worldTab = 'bases';
    if (coachEl && !coachEl.hidden) $('worldpanel').querySelector('.wp-content')?.scrollTo(0, 0); else wpShowPicked();
    selWorldBase = pick.id;
    renderAll();
    return;
  }
  if (pick.kind === 'base_turret') {
    // a defence turret: move mode relocates it; otherwise its status (the Command panel has its Move button)
    if (moveMode && !buildMode) { pickMoveTarget(pick.id); return; }
    const te = SNS.activeLayout(S)[pick.id];
    if (te) toast(`Defense Turret: ${te.status === 'built' ? 'online' : 'under construction'}. Move it from this base's Command panel.`);
    return;
  }
  if (pick.kind === 'base_raider') {
    const r = SNS.snipeBaseRaider(S, pick.id);
    if (r.ok) { laserToastShown = false; SFX.play('hq_laser'); drainStageToasts(); save(); renderAll(); }
    else if (r.overheated) { if (!laserToastShown) { laserToastShown = true; toast('Precision Laser overheated: it fires again once it cools.'); } renderSweepBanner(); }
    return;
  }
  if (pick.kind === 'supply_pod') {
    const fn = typeof SNS.claimSupplyPod === 'function' ? SNS.claimSupplyPod : SNS.collectSupplyPod;
    const hadJuice = Array.isArray(S.juice) ? S.juice.length : 0;
    const r = fn ? fn(S, pick.id) : null;
    if (r && r.ok) {
      if (typeof SFX !== 'undefined' && SFX.play) SFX.play('jackpot');
      const addedJuice = Array.isArray(S.juice) && S.juice.length > hadJuice;
      if (!addedJuice) {
        const parts = [];
        if (r.alloy > 0) parts.push(`+${fmt(r.alloy)} Alloy`);
        if (r.power > 0) parts.push(`+${fmt(r.power)} Power`);
        if (r.data > 0) parts.push(`+${fmt(r.data)} Data`);
        if (r.keys > 0 || r.beryl > 0) parts.push(`+${fmt(r.keys || r.beryl)} Beryl`);
        if (parts.length) toast(`Supply Pod: ${parts.join(' · ')}`);
      }
      drainStageToasts();
      save();
      renderAll();
    }
    return;
  }
  if (pick.kind === 'base') { focusBaseBuilding(pick.id); renderAll(); return; }
  if (pick.kind === 'dropship_slot' && bldgUnlocked('hangar')) {
    screen = 'base';
    selBase = 'hangar';
    selShipSlot = pick.slot;
    sel = null;
    renderAll();
    return;
  }
  if (pick.kind === 'site') return; // sector sites retired in v0.3
  if (pick.kind.startsWith('raid_')) onRaidPick(pick);
}

function revealRaidSquad(id) {
  const row = $('centerconsole').querySelector('.squad-row');
  const card = row?.querySelector(`[data-act="raid_squad"][data-id="${CSS.escape(id)}"]`);
  if (!card) return;
  const view = row.getBoundingClientRect(), bounds = card.getBoundingClientRect();
  if (bounds.left < view.left) row.scrollLeft += bounds.left - view.left;
  else if (bounds.right > view.right) row.scrollLeft += bounds.right - view.right;
}

function onRaidPick(pick) {
  const R = S.raid;
  if (R?.status !== 'active' || $('modal').innerHTML) return;
  raidUsesTouch = pick.intent === 'tap';
  const b = pick.kind === 'raid_building' ? R.buildings.find(x => x.id === pick.id && !x.destroyed && !x.converted) : null;
  if (pick.kind === 'raid_building' && !b) return;

  // 8 Dec 2026: a tap on a landing ring jams that drop (sim jamDrop); a ring that already landed is 'Too late'
  if (pick.kind === 'raid_drop') {
    const J = SNS.jamDrop(S, pick.id);
    toast(J.ok ? 'Drop jammed' : 'Too late');
    renderRaidHud();
    return;
  }

  if (R.activeAbility) {
    if (pick.intent === 'order') {
      R.activeAbility = null;
    } else if (pick.aim || b || (pick.x != null && pick.z != null)) {
      // #781: Blackout / no-building-lock broadcasts never snap onto a building center.
      const abId = R.activeAbility;
      const rawTx = pick.aim ? pick.aim.x : (b && !(SNS.BROADCASTS[abId] && SNS.BROADCASTS[abId].noBuildingLock)) ? b.x : pick.x;
      const rawTz = pick.aim ? pick.aim.z : (b && !(SNS.BROADCASTS[abId] && SNS.BROADCASTS[abId].noBuildingLock)) ? b.y : pick.z;
      const rawFocus = abId === 'hijack' ? (pick.aim ? SNS.raidBuildingAt(R, rawTx, rawTz, 0.6)?.id : b?.id) : null;
      const aimed = typeof SNS.broadcastAimPoint === 'function' ? SNS.broadcastAimPoint(R, abId, rawTx, rawTz, rawFocus) : { x: rawTx, y: rawTz, bldgId: rawFocus };
      const tx = aimed.x, tz = aimed.y, focusId = aimed.bldgId;
      const pre = bayPre(R);
      const res = SNS.useBroadcast(S, abId, tx, tz, focusId);
      if (!res.ok) {
        if (res.jammed) R.fx.push({ kind: 'jam', x: tx, y: tz, text: 'JAMMED', color: '#ff4d6a', t: 0.9, maxT: 0.9 });
        // 16 Dec 2026: short of Signal, nothing fires and nothing disarms: "Need 2 more Signal" floats where the player clicked
        if (res.short) {
          R.fx.push({ kind: 'jam', x: tx, y: tz, text: `Need ${res.need} more Signal`, color: '#ffd23a', t: 1.1, maxT: 1.1 }); if (typeof SFX !== 'undefined') SFX.play('toast');
          bcDenyAt[abId] = performance.now(); setTimeout(() => { if (S && S.raid) renderRaidBottomDeck(); }, 500);   // one quicker red flash on the card, then back to the slow pulse
        }
        else toast(res.msg);   // 9 Dec 2026: a refused cast keeps the broadcast selected, so the player can try again
      } else {
        // 9 Dec 2026: the broadcast stays selected after a cast until the player picks something else (no cooldown; Signal is the limit)
        watchBays(R, abId, pre);
        save();
      }
    }
    renderRaidHud(); renderRaidBottomDeck();
    return;
  }

  if (raidMoveArm) {
    raidMoveArm = false;
    const tx = pick.aim ? pick.aim.x : b ? b.x : pick.x, tz = pick.aim ? pick.aim.z : b ? b.y : pick.z;
    if (pick.intent !== 'order' && tx != null && tz != null && ordersOn()) {
      let ok = false;
      for (const q of ordSquads(R)) if (SNS.orderSquadMove(S, q.id, tx, tz, 'rush')) { ok = true; retreatIds.delete(q.id); }
      if (ok) { SFX.play('radio_order'); rbDone('move'); }
    }
    renderRaidHud(); renderRaidBottomDeck();
    return;
  }

  if (pick.kind === 'raid_squad') {
    const sq = R.squads.find(q => q.id === pick.id && q.state === 'deployed');
    if (sq) {
      R.selAll = false;
      R.selectedSquadId = sq.id;
      R.inspectId = null;
      rbDone('select');
      SFX.play('click');
      renderRaidHud(); renderRaidBottomDeck();
      revealRaidSquad(sq.id);
    }
    return;
  }

  const selected = R.squads.find(q => q.id === R.selectedSquadId);
  const squads = (R.selAll ? R.squads : [selected]).filter(q => q?.state === 'deployed' || q?.state === 'dropping');
  const orbitPick = !R.selAll && selected?.state === 'orbit';
  // Any click on open ground drops the selected hangar squad (left click included, so mouse
  // players aren't stuck); a right click on a building drops it on the nearest outer-ring flank.
  const giveOrder = pick.intent === 'order' || (!b && orbitPick) || (pick.intent === 'tap' && (!b || squads.length > 0));
  if (b && !giveOrder) {
    R.inspectId = R.inspectId === b.id ? null : b.id;
    if (R.inspectId) {
      const def = SNS.RAID_BUILDINGS[b.type] || {};
      const bRole = SNS.bldgRole ? SNS.bldgRole(b.type) : null, GHd = (window.SNS_GUIDE_TEXT || {}).bldgHard || {};
      const hardTxt = (b.plate > 0 ? ' ' + String(GHd.plate || '').replace('{n}', b.plate) : '') + (b.emHard ? ' ' + (GHd.emHard || '') : '') + (b.spikeSeal && b.plated ? ' ' + (GHd.spikeSeal || '') : '');
      const lvTxt = (b.lvl != null ? `Lv.${b.lvl} ` : '') + (bRole ? `${bRole.tag}. Punishes ${bRole.punishes}; weak to ${bRole.weak}.${hardTxt} ` : hardTxt ? hardTxt + ' ' : '');
      const RP = b.type === 'reprint' && R.resp, respLive = RP && !RP.done && !b.respSent;   // the Quota response, if this bay carries one
      const respTxt = respLive ? (RP.at == null ? ` Quota response: a response team ${RP.delay} s after your first drop or broadcast.` : b.stunT > 0 ? ' Quota response: Blackout is holding its print.' : ` Quota response: prints a response team in ${Math.max(0, Math.ceil(RP.at - (R.t || 0)))} s.`)
        : RP && b.respSent ? ' Its response team is on the field.' : '';
      const facBldgFlav = window.SNS_GUIDE_TEXT?.factionBldg?.[R.faction]?.[b.isCore ? 'core' : b.type];
      const flavTxt = facBldgFlav ? ` — ${facBldgFlav}` : bRole && bRole.flavor ? ` — ${bRole.flavor}` : '';
      toast(lvTxt + (b.dmg > 0
        ? `${b.name}: range ${b.range}${b.minRange ? ` (blind inside ${b.minRange})` : ''} · ${Math.round(b.dmg)} ${b.dt} damage every ${b.cd}s${b.splash ? ' · splash' : ''}${b.chain ? ` · arcs to ${b.chain} more` : ''}`
        : b.type === 'mast' ? `${b.name}: jamming field ${b.field.toFixed(1)} wide. ${def.desc || ''}`
        : b.type === 'reprint' ? `${b.name}: prints a ${SNS.rosterOf && SNS.rosterOf(R) ? SNS.defName(R, 'conscript') : 'conscript'} every ${b.reprint.toFixed(1)}s.${respTxt} ${def.desc || ''}`
        : `${b.name}: unarmed. ${def.desc || ''}`) + flavTxt);
    }
    return;
  }

  R.inspectId = null;
  if (!giveOrder) return;
  if (orbitPick && (!b || !squads.length)) {
    const res = SNS.deployDropship(S, selected.id, b ? b.x : pick.x, b ? b.y : pick.z);
    if (res.ok) {
      SFX.play('radio_order');
      save();
      renderAll();
    }
    else toast(res.msg);
    return;
  }
  let accepted = false;
  for (const sq of squads) {
    // Ruling 249-D: default ground tap/click = Direct Move ('rush') so squads immediately dodge out of turret fire; building click still Focus-Fires
    const ok = b ? SNS.orderSquadTarget(S, sq.id, b.id) : SNS.orderSquadMove(S, sq.id, pick.x, pick.z, 'rush');
    if (ok && !b) retreatIds.delete(sq.id);
    accepted = accepted || ok;
  }
  if (accepted) {
    SFX.play('radio_order');
    rbDone(b ? 'attack' : 'move');
    renderRaidHud(); renderRaidBottomDeck();
  }
  else if (!squads.length) toast(R.squads.some(q => q.state === 'orbit') ? 'Select a squad aboard the Lantern, then click the outer ring to launch it.' : 'No squads on the ground to command.');
}

// Dev/test only: index.html#raid=2&go=1 jumps into an incursion on world base 2 with three demo squads
// (go=1 also launches them and plants a Relay Beacon). Never touches the save unless you play on.
function debugRaidHook() {
  if (RELEASE) return;   // release builds: no dev hooks and no __dbgState (index.html also drops the #hash)
  if (/[#&](raid|skirm|screen|seed|move|front|strip)=/.test(location.hash)) window.__dbgState = () => S; // dev hooks only
  if (window.__dbgState) window.__dbgW3 = { bestLanding, landingThreat, sideName, raidBlame, nextGoal, squadTally, introQ, toastQ, kerrosLine, gateText, landingFor, defeatHtml, raidLevers, bestLever, echoBase, act };
  // #seed=1: a mid-game state for looking at the system screens (Workshop, Intercepts, Subroutines, Command)
  if (/[#&]seed=1(?!\d)/.test(location.hash)) {
    $('modal').innerHTML = '';
    SNS.skipTutorial(S);
    Object.assign(S.res, { alloy: 4200, power: 2600, data: 900, salvage: 1800, keys: 22 });
    S.rigs.harv = 9; S.rigs.tap = 5; S.record = 6; S.stats.raidsWon = 6;
    const I = SNS.ensureIntercepts(S); Object.assign(I.copies, { quota: 5, directive: 3, census: 2, pacify: 1, carrier: 4 }); I.decoded.quota = 1; I.charges = 2;
    S.workshop = { treads: 3, pumps: 2, antenna: 1, autofeed: 1 };
    for (const id of ['quartermaster', 'vanguard', 'cantor']) { S.subs.owned[id] = { lvl: id === 'vanguard' ? 3 : 2, xp: 4 }; }
    S.subs.assign = { quartermaster: 'extraction', cantor: 'lantern' };
    S.research.recon = 1;
    SNS.ensureMeta(S);
    Object.assign(S.life, { overwrites: 6, razed: 140, converted: 60, trained: 210, fallen: 48, bcast: 75, fuel: 30, researched: 4, refits: 22, recon: 6, salvage: 4200, residue: 380 });
    S.rollbacks = 1; S.comm = 4; S.locker = { contracts: 2 };   // (Static Residue is Salvage now: the seed's 1800 covers the Still)
    if (S.caret && S.caret.struggle) S.caret.struggle.hadLoss = true;   // a mid-game save has lost before (the load migration's rule): no first-loss introduction
    SNS.completeAllCoreBuildings(S);   // the Research Spire too, now that the seed has its nodes (it waits for the first one)
    Object.assign(S.chambers, { assault: { lvl: 9, xp: 40 }, yield: { lvl: 12, xp: 10 }, cipher: { lvl: 7, xp: 30 }, chorus: { lvl: 5, xp: 5 } });
    S.chamberFocus = 'yield';
    S.research.drills = 1; S.research.unlock_sniper = 1;
    S.lab = [{ id: 'drills', lvl: 2, left: 31, total: 42, cost: 66 }, { id: 'unlock_rocket', lvl: 1, left: 60, total: 60, cost: 60 }];
    let rs = 7; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    for (let i = 0; i < 14; i++) SNS.grantGear(S, SNS.rollGear(S, 2 + (i % 4), 0.6, rnd));
    SNS.equipBest(S);
    const E = SNS.ensureExped(S); E.credits = 74; E.shop = { sync: 2, kits: 1 };
    S.subs.owned.archivist = { lvl: 2, xp: 1 };
    SNS.launchExpedition(S, 'drowned', ['vanguard', 'archivist']);
    const D = SNS.ensureDome(S); D.beds = [{ strain: 'ashroot', t: 8 }, { strain: 'voltvine', t: 20 }, { strain: 'glowcap', t: 5 }];
    Object.assign(D.ranks, { ashroot: { rank: 9, xp: 3 }, voltvine: { rank: 7, xp: 1 }, glowcap: { rank: 4, xp: 2 } });
    D.biomass = 310; D.up = { lamps: 3, feed: 2 }; D.genome = 2; D.genomeTotal = 5; D.composts = 1; D.seed = { hardy: 1 };
    SNS.checkRecords(S);
  }
  // #sites=N: N Kerros outposts online (dev, for the site chip); &at=N makes the Nth the active site
  const sth0 = /[#&]sites=(\d+)/.exec(location.hash);
  if (sth0) {
    SNS.skipTutorial(S); S.liberated = S.liberated || {};
    SNS.WORLD_TEMPLATES.slice(0, Number(sth0[1])).forEach(w => { S.liberated[w.key] = 1; });
    SNS.ensureOutposts(S);
    const at = /[#&]at=(\d+)/.exec(location.hash);
    if (at) { const l = SNS.outpostList(S)[Number(at[1])]; if (l) SNS.visitBase(S, l.id); }
  }
  // #strip=build|refit [&sq=1 queues one more] [&sfrac=0-100: how far along the job is]: the Dropship Strip's timers (beta.20 items 15, 16), for looking at
  const sth = /[#&]strip=(\w+)/.exec(location.hash);
  if (sth) {
    SNS.ensureRaidState(S);
    Object.assign(S.res, { alloy: 1e7, power: 1e7, data: 1e5, salvage: 1e6 });
    if (sth[1] === 'build') SNS.buyDropship(S); else SNS.upgradeDropship(S, S.dropships[0].id);
    if (/[#&]sq=1/.test(location.hash)) SNS.buyDropship(S);
    const sf = /[#&]sfrac=(\d+)/.exec(location.hash);
    if (sf) for (const d of S.dropships) if (d.job) d.job.left = d.job.total * (1 - Number(sf[1]) / 100);
  }
  if (/[#&]coach=off/.test(location.hash)) { S.coachSeen = S.coachSeen || {}; for (const k of Object.keys(window.SNS_GUIDE_TEXT.coach || {})) S.coachSeen[k] = 1; S.coachSeen.pipeline = 1; }
  const scr = /[#&]screen=(\w+)/.exec(location.hash);
  const ptab = /[#&]ptab=(\w+)/.exec(location.hash); if (ptab) pipeTab = ptab[1];
  const wtab = /[#&]wtab=(\w+)/.exec(location.hash); if (wtab) wsTab = wtab[1];
  const utab = /[#&]utab=(\w+)/.exec(location.hash); if (utab) upTab = utab[1];   // r4: #screen=upgrades&utab=<doctrine|locker|seed|exchange>
  if (scr) { screen = scr[1] === 'subs' || scr[1] === 'exped' ? 'crew' : scr[1] === 'grow' ? 'pipeline' : scr[1]; const b = /[#&]bldg=(\w+)/.exec(location.hash); if (b) selBase = b[1]; }
  // #ledger=<alloy|power|data|salvage|keys|isotopes|dmg|loot>: open that currency's ledger · #intro=<tab id>: replay its intro card
  const ldg = /[#&]ledger=(\w+)/.exec(location.hash);
  if (ldg) setTimeout(() => showLedger(ldg[1]), 600);
  const itr = /[#&]intro=(\w+)/.exec(location.hash);
  if (itr) { S.seenSys = Object.fromEntries(Object.keys(SYSTEM_INTRO).map(k => [k, 1])); S.seenSys[itr[1]] = 0; introForce = itr[1]; }
  // #front=N: dev hook (endless frontier). The Cluster's outer worlds held, the frontier held N columns deep with a
  // two-system spearhead along the middle row, a full fleet, and the Star Chart on the next lien at the frontier's edge.
  // &repo=1 files a repossession notice (on the spearhead's tip); &fraid=1 raids the next lien with the squads deployed
  // (&skip=N plays N seconds); &screen=<id> shows another screen
  const frh = /[#&]front=(\d+)/.exec(location.hash);
  if (frh) {
    $('modal').innerHTML = '';
    SNS.skipTutorial(S);
    SNS.completeAllCoreBuildings(S);
    const N = Math.min(3000, Number(frh[1])), G = SNS.ensureGalaxy(S), old = (S.t || 0) - 7200;
    for (const id of ['kestrel4', 'cinder', 'wreck', 'bright', 'thorn', 'lattice', 'hush']) {
      const x = G.worlds[id];
      if (x) Object.assign(x, { owned: true, faction: 'signal', surveyed: true, takenT: old, taken: x.kind === 'frontier' ? 'colony' : x.faction === 'none' ? 'claim' : SNS.isBioFaction(x.faction) ? 'raze' : 'overwrite' });
    }
    const hold = id => Object.assign(SNS.touchWorld(S, id), { owned: true, faction: 'signal', surveyed: true, taken: 'overwrite', takenT: old });
    for (let c = 0; c < N; c++) for (let r = 0; r < SNS.FRONT_ROWS; r++) hold(SNS.frontId(c, r));
    if (N >= 2) { hold(SNS.frontId(N, 1)); hold(SNS.frontId(N + 1, 1)); }
    S.frontOpen = true; SNS.noteFrontDepth(S); SNS.ensureOutposts(S);
    Object.assign(S.res, { alloy: 9e6, power: 6e6, data: 2e5, salvage: 5e5, keys: 40, isotopes: 5e4 });
    SNS.ensureRaidState(S);
    const mix = { scrapper: 4, lancer: 4, medic: 1, rocket: 2, sniper: 1 };
    S.seatMigrated = true; S.research.fleet = Math.max(S.research.fleet || 0, 2);
    S.dropships = [0, 1, 2].map(i => ({ id: 'dbg' + i, name: 'Dropship ' + 'ABC'[i], units: Object.assign({}, mix), status: 'ready' }));
    const next = SNS.frontId(N >= 2 ? N + 2 : N, 1);
    selGalaxyWorld = next; galTab = null; galFaction = null; galGo(true); galView = null;
    if (/[#&]repo=1/.test(location.hash)) { const t = SNS.repoTargets(S)[0]; if (t) SNS.postRepo(S, t.id); }
    if (!scr) screen = 'galaxy';
    if (/[#&]fraid=1/.test(location.hash) && !S.raid && SNS.startCapitalRaid(S, next).ok) {
      raidEndedShown = false; screen = 'base';
      const ar = S.raid.arenaR;
      S.raid.squads.forEach((sq, i) => SNS.deployDropship(S, sq.id, Math.cos(1.25 + i * 0.3) * ar, Math.sin(1.25 + i * 0.3) * ar));
      S.raid.selAll = true;
      const sk = /[#&]skip=(\d+)/.exec(location.hash);
      if (sk) for (let i = 0; i < Number(sk[1]) * 20; i++) SNS.tickRaid(S, 0.05);
    }
    return;
  }
  // #move=pick | #move=<id>&mf=<0-100>: dev hook for relocation. "pick" opens move mode; an id starts a flight to the
  // far side of the base and freezes it mf% of the way through; &ghost=1 shows the placement hologram instead
  const mvh = /[#&]move=(\w+)/.exec(location.hash);
  if (mvh) {
    $('modal').innerHTML = '';
    setTimeout(() => {
      if (mvh[1] === 'pick') { enterMoveMode(); renderAll(); return; }
      const id = mvh[1], e = SNS.buildingEntry(S, id); if (!e) return;
      const kind = SNS.layoutKind(SNS.activeLayout(S), id);
      const spot = SNS.findOpenBuildSpot(S, kind, -e.x * 0.6 + 6, -e.z - 4);
      if (/[#&]ghost=1/.test(location.hash)) {
        moveMode = true; buildMode = kind; moveId = id;
        buildHover = { ...spot, ...SNS.canPlaceBuilding(S, kind, spot.x, spot.z, id) };
        World.setBuildPreview(kind, spot, { moveId: id, from: { x: e.x, z: e.z } });
        renderAll(); return;
      }
      const r = SNS.moveBuilding(S, id, spot.x, spot.z);
      const mf = /[#&]mf=(\d+)/.exec(location.hash);
      if (r.ok && mf) { e.move.dur = 1e6; e.move.t = Number(mf[1]) / 100 * 1e6; }
      World.focusPoint((e.x + e.move.fx) / 2, (e.z + e.move.fz) / 2);
      renderAll();
    }, 1500);
  }
  // #skirm=N: force an assault wave on the home base and play N seconds of it
  const sw = /[#&]skirm=(\d+)/.exec(location.hash);
  if (sw) {
    $('modal').innerHTML = '';
    S.onRadar = true;
    const sk = SNS.ensureSkirmish(S); sk.probeT = 0.01; sk.heat = Math.min(sk.heat || 0, 50);
    for (let i = 0; i < Number(sw[1]) * 20; i++) SNS.tickBaseSkirmish(S, 0.05);
    if (/[#&]dmg=1/.test(location.hash)) { sk.bhp.barracks = 0.4; sk.bhp.hq = 0.7; }
    const worst = Object.keys(sk.bhp).sort((a, b) => sk.bhp[a] - sk.bhp[b])[0];
    setTimeout(() => { if (window.World && World.focusBuilding) World.focusBuilding(worst); }, 1200);
    return;
  }
  // #sweep=N: dev hook. Stage a Counter-Sweep breach team at Forward Command (one Signal Node online) and play N seconds;
  // N=0 stops during the warning so the banner can be checked
  const swp = /[#&]sweep=(\d+)/.exec(location.hash);
  if (swp) {
    $('modal').innerHTML = '';
    if (!S.worldBases.some(b => b.cleared)) { S.worldBases[0].cleared = true; S.liberated = Object.assign({}, S.liberated, { [S.worldBases[0].key]: 1 }); }
    S.onRadar = true; S.siege = null;
    const sk = SNS.ensureSkirmish(S);
    SNS.postSiege(S, sk, 'hq'); lastSiegePosted = S.siege.postedT; SNS.breakSiege(S);
    sk.warnAng = 0.6; sk.warnDir = 'Southeast';
    const secs = Number(swp[1]);
    if (secs > 0) { while (sk.warnT > 0) SNS.tickBaseSkirmish(S, 0.05); for (let i = 0; i < secs * 20; i++) SNS.tickBaseSkirmish(S, 0.05); }
    return;
  }
  // #siege: post a siege at Forward Command (or #siege=<outpost id>) so the notice card can be checked
  const sgm = /[#&]siege(?:=([a-z0-9_]+))?/.exec(location.hash);
  if (sgm) {
    $('modal').innerHTML = '';
    S.onRadar = true; S.siege = null;
    SNS.postSiege(S, SNS.ensureSkirmish(S), sgm[1] || 'hq');
    lastSiegePosted = S.siege.postedT;
    return;
  }
  const m = /[#&]raid=(\d+)/.exec(location.hash);
  if (!m || S.raid) return;
  $('modal').innerHTML = '';
  SNS.ensureRaidState(S);
  const mix = { scrapper: 4, lancer: 4, medic: 1, rocket: 2, sniper: 1 };
  S.seatMigrated = true; S.research.fleet = Math.max(S.research.fleet || 0, 2);
  S.dropships = [0, 1, 2].map(i => ({ id: 'dbg' + i, name: 'Dropship ' + 'ABC'[i], units: Object.assign({}, mix), status: 'ready' }));
  S.dropships.push({ id: 'dbg_load', name: 'Dropship D', units: {}, status: 'loading' });
  const wins = /[#&]wins=(\d+)/.exec(location.hash), pow = /[#&]power=(\d+)/.exec(location.hash);
  if (wins) { S.stats.raidsWon = Number(wins[1]); S.unlockFloor = Math.max(S.unlockFloor || 0, Number(wins[1])); }   // broadcasts and systems open by node count
  if (pow) S.res.power = Number(pow[1]);
  const simM = /[#&]sim=(\d+)/.exec(location.hash);
  if (simM) S.testBases = SNS.genTestBases(S);
  const base = simM ? S.testBases[Math.min(S.testBases.length - 1, Number(simM[1]))] : S.worldBases[Math.min(S.worldBases.length - 1, Number(m[1]))];
  if (!SNS.startRaid(S, base.id).ok) return;
  raidEndedShown = false; screen = 'base';
  { const ins = /[#&]inspect=(\w+)/.exec(location.hash); const ib = ins && S.raid.buildings.find(x => x.type === ins[1]); if (ib) S.raid.inspectId = ib.id; }   // dev: open one structure's scout card
  if (/[#&]go=1/.test(location.hash)) {
    S.stats.raidsWon = Math.max(S.stats.raidsWon || 0, 6);
    const ar = S.raid.arenaR;
    S.raid.squads.forEach((sq, i) => SNS.deployDropship(S, sq.id, Math.cos(1.25 + i * 0.3) * ar, Math.sin(1.25 + i * 0.3) * ar));
    S.raid.selAll = true;
    const lead = S.raid.squads[0];
    if (bcOpen('beacon')) SNS.useBroadcast(S, 'beacon', lead.dropX * 0.82, lead.dropY * 0.82);   // at 0 nodes only Spike is open
    S.raid.activeAbility = 'spike';
    const sk = /[#&]skip=(\d+)/.exec(location.hash);
    if (sk) for (let i = 0; i < Number(sk[1]) * 20; i++) SNS.tickRaid(S, 0.05);
    const fz = /[#&]freeze=(\d+)/.exec(location.hash), fzSh = /[#&]shell=(\d+)/.exec(location.hash), lant = /[#&]lant=(\d+)/.exec(location.hash);   // dev: run on until that many shots (and shells) are in flight, then stop the sim and keep drawing (stills of busy moments); lant=N: that many Lantern casts first
    if (lant && S.raid) {
      const core = S.raid.buildings.find(b => b.isCore) || S.raid.buildings[0], ids = ['spike', 'blackout', 'surge', 'wave', 'hijack', 'beacon'];
      for (let i = 0; i < Number(lant[1]); i++) { S.raid.lantern.signal = 30; SNS.useBroadcast(S, ids[i % ids.length], core.x + (i % 3 - 1) * 4, core.y + 2); for (let k = 0; k < 6; k++) SNS.tickRaid(S, 0.05); }
    }
    if (fz) {
      let n = 0;
      const live = () => S.raid && S.raid.status === 'active', fxk = (/[#&]fxk=(\w+)/.exec(location.hash) || [])[1], dashW = /[#&]dash=1/.test(location.hash), sdt = (/[#&]shotdt=(\w+)/.exec(location.hash) || [])[1], short = () => (sdt && dashW) ? !(S.raid.squads.some(q => q.dashT > 0.2) && S.raid.shots.some(x => x.dt === sdt && x.chain)) : (sdt && !S.raid.shots.some(x => x.dt === sdt && x.chain)) || (dashW && !S.raid.squads.some(q => q.dashT > 0)) || (!dashW && S.raid.shots.length < Number(fz[1])) || (fxk && !S.raid.fx.some(f => f.kind === fxk)) || (fzSh && S.raid.shells.filter(x => !(x.delay > 0)).length < Number(fzSh[1]));
      while (n++ < 2400 && live() && short()) SNS.tickRaid(S, 0.05);
      if (dashW && !sdt) for (let i = 0; i < 6; i++) SNS.tickRaid(S, 0.05);   // a third of a second into the dash
      for (const sh of S.raid.shots) sh.t = sh.maxT * 0.5;
      for (const sh of S.raid.shells) if (!(sh.delay > 0)) sh.t = sh.maxT * 0.45;
      window.__freeze = true; window.__rs = S.raid;
    }
  }
}

function start(hotData) {
  const saved = loadSaved();
  saveStamp = saved?.resetStamp;
  const canRestoreHot = hotData?.v === 1 && hotData.sector && hotData.resetStamp === saved?.resetStamp;
  S = canRestoreHot ? SNS.ensureRaidState(hotData) : (saved || SNS.newGame());
  caretState(!saved && !canRestoreHot);   // Caret's heard list: empty for a new save, built from its history for an older one
  S.devSpeed = RELEASE ? 1 : SNS.normalizeTimeLapseSpeed(S.devSpeed);   // a dev save imported into the beta runs at 1×
  SNS.ensureOutposts(S);
  S.newLore = S.newLore || [];
  S.newStage = S.newStage || [];
  screen = 'base';
  const forceSplash = !RELEASE && /[#&]splash=1/.test(location.hash);
  const devHookActive = !RELEASE && /[#&](seed|raid|skirm|siege|sweep|screen|ledger|intro|move|front)=/.test(location.hash);
  const firstRun = !saved && !S.splashSeen && !devHookActive;
  const away = catchUpOffline();
  if (forceSplash || firstRun) {
    showSplash(forceSplash && !firstRun);
  } else if (away > 60) {
    S.newLore = [];
  } else if (welcomeNeeded()) {
    showWelcome();
  }
  if (getBillingPlugin()) refreshBillingProducts();
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => S && { ...S, resetStamp: saveStamp });
  debugRaidHook();
  renderAll();
  residueMovedNotice();   // once, for a save that still banked Static Residue (the away digest may have said it already)
  setInterval(save, 10000);
  if (window.SNS_NOTIFY) window.SNS_NOTIFY.foreground();   // drop what was pending while the app was closed
  setTimeout(() => { storageProbe(); tabChannel(); }, 0);
  updateLayoutInsets();
  setInterval(updateLayoutInsets, 150);
  // the Colonies tab follows Kerros even when a base changes hands with no screen redraw (ruling 324-C)
  setInterval(() => { try { if (S && !S.raid && document.body.classList.contains('has-colonies') !== kerrosHeld()) renderTabBar(); } catch (_) { /* never stop the game */ } }, 500);
  setInterval(() => { try { if (S && S.basedef && (S.basedef.phase === 'prep' || S.basedef.phase === 'live' || defPrevPhase === 'live')) renderDefDock(); } catch (_) { /* a dock frame must never stop the game */ } }, 200);
  addEventListener('resize', updateLayoutInsets);
  document.addEventListener('visibilitychange', () => {
    if (!S) return;
    if (document.hidden) {
      S.last = Date.now();
      S.lastHi = Math.max(S.lastHi || 0, S.last);
      save();
      if (window.SNS_NOTIFY) window.SNS_NOTIFY.background(S, SNS, guideTrainSecs());
    } else {
      if (window.SNS_NOTIFY) window.SNS_NOTIFY.foreground();
      catchUpOffline();
      restoreBillingPending();
    }
  });
  window.addEventListener('storage', e => {
    if (S && e.key === KEY && e.newValue && readResetStamp(e.newValue) !== saveStamp) reloadAfterReset();
  });
  window.addEventListener('pagehide', save);
  window.addEventListener('resize', renderTopBar);
  loadCosmetics(); applyPaint();
  World.init($('view'), onWorldPick).then(() => {
    $('loading').remove();
    if ((S.stage || 0) === 0) World.focusBuilding('refinery');
    requestAnimationFrame(frame);
  }).catch(e => { $('loading').textContent = '3D view failed to start: ' + e.message; });
}
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
else start(window.claude && window.claude.hot ? window.claude.hot.data : null);
}
