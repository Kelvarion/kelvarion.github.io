// Signal and Static: the first seconds (24 Dec 2026, night-start). index.html shows the title picture, the name and a bar
// before any script has run (#loading); this small file runs right after them. It
//   - fills the bar with what has really arrived: every file has its packed size in data-kb (tools/boot_sizes.py writes them),
//   - fetches the building models beside the page, Forward Command first. A new game does not wait for the second file,
//   - asks again for a building model until it comes; says so and offers "Try again" when nothing arrives any more, and takes
//     that back when the line does,
//   - keeps the bar going through the second half: world3d.js then makes ready what the first clicks would stop for (prep),
//   - fades the title picture out over the first finished 3D picture (world3d.js calls done).
// Nothing here waits for effect: the picture goes as soon as the game can be played without a stop.
(function () {
  'use strict';
  var KEY = window.SNS_SAVE_KEY || 'sns_alpha_v2';   // the save, as in ui.js
  var doc = document, el = doc.getElementById('loading'), bar = doc.getElementById('bt-bar'), say = doc.getElementById('bt-say'), again = doc.getElementById('bt-again');
  var fresh = true, got = {}, over = false, dead = false, shown = 0;
  var PART = el && +el.getAttribute('data-files') || 1;   // the files' share of the bar; the rest is world3d.js's getting ready
  var CALM = 20000, moved = Date.now(), wait = CALM, why = '';   // how long nothing may arrive before the page says so
  try { fresh = !localStorage.getItem(KEY); } catch (_) { /* no storage: always a new game */ }
  var base = function (url) { return String(url).split('?')[0].split('#')[0].split('/').slice(-1)[0]; };
  var files = {};   // models: name -> { p: Promise, ok: function, next: function (asks again at once) }
  function file(name) {
    if (files[name]) return files[name].p;
    var f = files[name] = {};
    f.p = new Promise(function (ok) { f.ok = ok; });
    fetchFile(name, 0);
    return f.p;
  }
  function fetchFile(name, turn) {
    var tag = doc.querySelector('script[data-src*="' + name + '"]'), s = doc.createElement('script');
    if (!tag) { files[name].ok(); return; }
    s.src = tag.getAttribute('data-src') + (turn ? '&again=' + turn : '');
    s.async = true; s.setAttribute('fetchpriority', 'low');   // the game's own scripts first
    s.onerror = function () {   // it never gives up: without the second file a new game would have invisible buildings
      s.remove();
      var f = files[name], done = false;
      f.next = function () { if (done) return; done = true; f.next = null; fetchFile(name, turn + 1); };
      setTimeout(f.next, Math.min(15000, 700 * (turn + 1)));
      if (turn >= 3 && !(fresh && tag.hasAttribute('data-later'))) trouble();
    };
    doc.head.appendChild(s);
  }
  function step() {
    if (over || dead || doc.readyState === 'loading') return;
    var all = 0, have = 0;
    doc.querySelectorAll('script[data-kb]').forEach(function (t) {
      var name = base(t.getAttribute('src') || t.getAttribute('data-src')), kb = +t.getAttribute('data-kb') || 0;
      if (fresh && PART === 1 && t.hasAttribute('data-later')) return;
      all += kb; if (got[name]) have += kb;
    });
    show((all ? have / all : 0) * PART);
  }
  function show(k) {
    if (el && el.classList.contains('bt-broken')) return;
    if (k < shown) return;
    shown = k;
    if (bar) bar.style.transform = 'scaleX(' + k.toFixed(3) + ')';
    if (say) say.textContent = k < 1 ? 'Loading ' + Math.floor(k * 100) + '%' : 'Almost ready';
    if (el && k >= 1) el.classList.add('bt-last');
  }
  function arrived(url) {
    var n = base(url); if (got[n]) return;
    got[n] = 1; moved = Date.now();
    if (!dead && el && el.classList.contains('bt-broken')) { el.classList.remove('bt-broken'); again.hidden = true; shown = 0; }   // the line is back
    step();
  }
  function trouble(text) {   // says so and offers the button; the loading goes on
    if (over || dead || !el) return;
    el.classList.add('bt-broken');
    if (say) say.textContent = text || 'The connection broke off.';
    if (again) again.hidden = false;
  }
  function fail(text) { trouble(text); dead = true; }   // nothing can come any more
  // Nothing arrived for a while: a line that hangs gives no error. A lost script or an error in the page only shortens the
  // wait, because the game may well start without it (a blocked telemetry.js, for one).
  function soon(ms, text) { if (ms < wait) { wait = ms; why = text; moved = Date.now(); } }
  setInterval(function () { if (doc.hidden) moved = Date.now(); else if (!over && Date.now() - moved > wait) trouble(why || 'Still loading. The connection is slow.'); }, 1000);
  try {   // a file counts when its last byte is here, not when it has run
    new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.initiatorType === 'script' || e.initiatorType === 'other' || e.initiatorType === 'link') arrived(e.name); }); }).observe({ type: 'resource', buffered: true });
  } catch (_) { /* the load events below do */ }
  doc.addEventListener('load', function (e) { var t = e.target; if (t && t.tagName === 'SCRIPT' && t.src) arrived(t.src); }, true);
  doc.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'SCRIPT' && t.hasAttribute('data-kb')) { soon(6000, 'The connection broke off.'); arrived(t.src); } }, true);
  doc.addEventListener('readystatechange', step);
  window.addEventListener('error', function (e) { if (e.error && !over) soon(8000, 'The game did not start.'); });
  window.addEventListener('online', function () { for (var n in files) if (files[n].next) files[n].next(); });
  if (again) again.addEventListener('click', function () { location.reload(); });
  // the page is read, the scripts are asked for: now the models, behind them in the line
  function models() { file('base_hq.js').then(function () { if (fresh) file('base_rest.js'); }); if (!fresh) file('base_rest.js'); step(); }
  if (doc.readyState === 'loading') doc.addEventListener('readystatechange', function once() { doc.removeEventListener('readystatechange', once); models(); }); else models();
  window.SNSBoot = {
    file: file,
    prep: function (p) { if (over || dead) return; moved = Date.now(); show(PART + (1 - PART) * Math.min(1, p)); },
    models: function (name) { arrived(name); if (!files[name]) files[name] = { p: Promise.resolve(), ok: function () {} }; files[name].ok(); },   // the last line of a model file
    fail: fail,
    get fresh() { return fresh; },
    get share() { return shown; },
    get over() { return over; },
    done: function () {
      if (over) return;
      over = true;
      if (again) again.hidden = true;   // or the words would stand higher than those of the title under them
      file('base_rest.js').then(function () { if (window.SFX && SFX.fetchSounds) SFX.fetchSounds(); });   // the recorded sounds, last of all
      doc.documentElement.classList.add('boot-fade');   // the title under it stands still: same words, same place
      if (!el) { doc.documentElement.classList.remove('boot-fade'); return; }
      el.id = 'bootout'; el.classList.add('out'); el.setAttribute('aria-hidden', 'true');
      setTimeout(function () { el.remove(); doc.documentElement.classList.remove('boot-fade'); }, 480);
    },
  };
})();
