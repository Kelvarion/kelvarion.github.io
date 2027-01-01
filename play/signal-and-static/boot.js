// Signal and Static: the first seconds (24 Dec 2026, night-start). index.html shows the title picture, the name and a bar
// before any script has run (#loading); this small file runs right after them. It
//   - fills the bar with what has really arrived: every file has its packed size in data-kb (tools/boot_sizes.py writes them),
//   - fetches the building models beside the page, Forward Command first. A new game does not wait for the second file,
//   - asks again for a building model until it comes; says so and offers "Try again" when nothing arrives any more, and takes
//     that back when the line does,
//   - after two seconds says under the bar what is being waited for ("Loading 3D assets..."),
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
  var part = {};    // and how much of one is here, 0 to 1, while it comes
  // How far world3d.js's getting ready is, 0 to 1; below 0 it has not begun. In a new game it begins while the second model file is
  // still on its way, so the bar adds the two (1.1.2): before, it jumped to the end of the files and stood there for ten seconds.
  var ready = -1;
  function file(name) {
    if (files[name]) return files[name].p;
    var f = files[name] = {};
    f.p = new Promise(function (ok) { f.ok = ok; });
    fetchFile(name, 0);
    return f.p;
  }
  function fetchFile(name, turn) {
    var tag = doc.querySelector('script[data-src*="' + name + '"]');
    if (!tag) { files[name].ok(); return; }
    var url = tag.getAttribute('data-src') + (turn ? '&again=' + turn : ''), raw = (+tag.getAttribute('data-raw') || 0) * 1000;
    if (raw && window.fetch && window.Blob && !window.Capacitor && /^http/.test(location.protocol)) stream(name, url, raw, function (src) { run(name, turn, tag, url, src); });
    else run(name, turn, tag, url, '');
  }
  // The two model files are most of what a first visit waits for, and a script tag tells nothing before its last byte: the bar
  // stood still for half a minute on a slow line (1.1.2). On the web they come through fetch, so the bar counts their bytes as
  // they arrive (data-raw: the unpacked size in kB). Where that does not work the tag fetches the file itself, as in the app.
  function stream(name, url, raw, then) {
    var bits = [], n = 0;
    window.fetch(url, { priority: 'low' }).then(function (r) {
      if (!r.ok || !r.body || !r.body.getReader) throw new Error('no stream');
      var rd = r.body.getReader();
      return rd.read().then(function more(c) {
        if (c.done) return 0;
        bits.push(c.value); n += c.value.length; moved = Date.now();
        part[name] = Math.min(0.99, n / raw); back(); step();
        return rd.read().then(more);
      });
    }).then(function () { return URL.createObjectURL(new Blob(bits, { type: 'text/javascript' })); }).then(then, function () { part[name] = 0; then(''); });
  }
  function run(name, turn, tag, url, src) {
    var s = doc.createElement('script');
    s.src = src || url;
    s.async = true; s.setAttribute('fetchpriority', 'low');   // the game's own scripts first
    if (src) s.onload = function () { URL.revokeObjectURL(src); };
    s.onerror = function () {   // it never gives up: without the second file a new game would have invisible buildings
      s.remove();
      if (src) { URL.revokeObjectURL(src); run(name, turn, tag, url, ''); return; }   // a page that may not run it from memory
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
      all += kb; have += got[name] || ready >= 0 && t.hasAttribute('src') ? kb : kb * (part[name] || 0);
    });
    show(ready >= 1 ? 1 : (all ? have / all : 0) * PART + (1 - PART) * Math.max(0, ready));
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
    back(); step();
  }
  function back() {   // the line is back
    if (!dead && el && el.classList.contains('bt-broken')) { el.classList.remove('bt-broken'); again.hidden = true; shown = 0; }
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
  // a slow start says what it waits for, under the bar (index.html .bt-note: its room is always kept, nothing moves)
  setTimeout(function () { if (!over && el) el.classList.add('bt-slow'); }, 2000);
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
  // ---- the page's own paints (1.1.1)
  // The first time a browser meets a new kind of painting (a rounded box with a turning or a round gradient, a rounded picture,
  // a blur, a film), its graphics driver builds a program for it and everything stops: 50 to 110 ms each. That was most of the
  // stop at the first raid, the first landing and Begin. So one small sample of each kind the game uses is painted here, over
  // the title picture at less than one step of brightness, while the scripts are still on their way: a few a frame, so the bar
  // moves on. Some of them twice: beside a large drawn shape (P) a browser smooths edges another way and builds them again.
  function kit() {
    if (!el || over || doc.getElementById('bt-kit')) return;
    var A = 'rgba(90,150,200,.004)', B = 'rgba(10,20,30,.004)', stops = function (n) { for (var s = A, i = 1; i < n; i++) s += ',' + (i % 2 ? B : A); return s + ');'; };
    var img = 'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR42mOImnaCER9mGBkKAPhwbkFmGtypAAAAAElFTkSuQmCC)', pic = 'background:' + img + ' center/cover;';
    var film = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMlbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAnR0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAA8AAAAKAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAHsbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABl21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAVdzdGJsAAAA13N0c2QAAAAAAAAAAQAAAMdhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAA8ACgABIAAAASAAAAAAAAAABDExhdmMgbGlieDI2NAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAAOmF2Y0MBZAAf/+EAHWdkAB+s2UDwFGwFqAhoCgAAAwACAAADAAgeMGMsAQAGaOvjyyLA/fj4AAAAABNjb2xybmNseAABAA0AAQAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAGSAAAAAAAAAAYc3R0cwAAAAAAAAABAAAAAgAAIAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAgAAAAEAAAAcc3RzegAAAAAAAAAAAAAAAgAAAKkAAAAgAAAAFHN0Y28AAAAAAAAAAQAAA1UAAAA9dWR0YQAAADVtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAAhpbHN0AAAACGZyZWUAAADRbWRhdAAAAKVliIQAFP/+7Np+BTblhnmxg94mtyupp6Ymdi5vpKRwBBxnrs9YAAADAAADAAADAAAOg6b6mwhRE6Kq4AAAAwALQACPgBgABdgCTADsAIMAWIBGAC+ALgAiACIAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAAMAJmEAAAAcQZohbEEv/rUqgAAAAwAAAwAAAwAAAwAAAwBCwA==';
    var box = function (css, inner) { return '<i style="display:block;position:relative;flex:none;width:22px;height:16px;' + css + '">' + (inner || '') + '</i>'; };
    var R = 'border-radius:5px;', O = 'opacity:.5;', F = 'position:absolute;width:auto;height:auto;inset:';
    var cut = function (css, t) { return box(R + 'overflow:hidden;', box(F + '3px -4px -4px 3px;' + css, t)); };   // across the corner of a rounded frame
    var lin = function (n) { return 'background:linear-gradient(160deg,' + stops(n); }, rad = function (n) { return 'background:radial-gradient(circle at 40% 30%,' + stops(n); }, con = 'background:conic-gradient(' + stops(3), mix = 'background:radial-gradient(circle at 40% 30%,color-mix(in srgb,' + A + ' 30%,' + B + ') 0,' + B + ' 72%);';   // mix: the frame round the face of a caller
    var face = function (css) { return box(R + 'overflow:hidden;', '<img alt="" src="' + img.slice(4, -1) + '" style="position:absolute;left:3px;top:3px;width:24px;height:18px;' + R + css + '">'); };   // a picture of its own in a rounded frame
    var T = 'font:700 11px/16px Inter,sans-serif;color:' + A + ';', two = 'filter:grayscale(.7) brightness(.85);', own = 'will-change:transform,opacity;', zap = '\u26A1\uFE0F';
    var P = '<svg viewBox="0 0 400 300" width="400" height="300" style="position:absolute;left:0;top:0"><path d="M4 290L200 6l60 150L396 20 300 280 160 200z" fill="' + A + '" stroke="' + A + '" stroke-width="3"/></svg>';
    var parts = [
      box(R + lin(3)) + cut(R + lin(3)) + box(lin(3)) + cut(lin(3)) + box(R + O + lin(3)) + box(O + lin(3)),
      box(R + con) + box(R + rad(6)) + box(rad(3)) + box(R + mix) + cut(mix),
      box(R + lin(6)) + box(lin(6)) + box(lin(12)),
      box(R + pic) + cut(R + pic) + cut(pic) + box(R + 'overflow:hidden;', box(F + '0;' + O + pic)) + box(O + pic) + box(R + O + pic) + face('') + face(O) + face(two) + cut(O + pic) + box(R + pic + two) + cut(pic + two) + box(pic + 'mix-blend-mode:screen') + box(pic + '-webkit-mask-image:linear-gradient(#000 60%,rgba(0,0,0,.2));mask-image:linear-gradient(#000 60%,rgba(0,0,0,.2))') +
        ['brightness(1.2)', 'drop-shadow(0 0 3px ' + A + ')', 'drop-shadow(0 6px 18px ' + A + ')', 'blur(3px)', 'blur(36px)'].map(function (f) { return box(pic + 'filter:' + f); }).join(''),
      box(R + 'background:' + A) + cut(R + 'background:' + A) + cut('background:' + A) + box(R + 'border:1.5px solid ' + A) + cut(R + 'border:1.5px solid ' + A) + box(R + 'box-shadow:0 0 9px ' + A + ',inset 0 1px 6px ' + A) + cut(R + 'box-shadow:0 2px 14px 1px ' + A) +
        box(T, 'A7') + cut(T, 'A7') + box(T + 'text-shadow:0 0 6px ' + A, 'A7') + box(T, zap) + box(T + lin(3) + '-webkit-background-clip:text;background-clip:text;color:transparent', 'A7'),
      P + cut(R + lin(3)) + box(R + lin(3)) + cut(R + O + lin(3)) + box(R + O + lin(3)) + box(R + con),
      P + cut(lin(3)) + box(lin(3)) + cut(O + lin(3)) + box(O + lin(3)) + cut(rad(3)) + box(rad(3)) + cut(R + rad(3)) + box(R + mix) + cut(mix) + cut(R + pic) + box(R + pic) + face('') + cut(pic + two) + box(T, 'A7') + box(T, zap),
      // and what the browser lays over the page as a picture of its own (a moving or fading panel, a film)
      ['', 'opacity:.6;', 'filter:brightness(1.2);', 'filter:brightness(1.2);opacity:.6;', 'filter:blur(3px);'].map(function (c) { return box(own + pic + c) + box(own + 'overflow:hidden;' + R + c, box(F + '0;' + own + pic)); }).join('') + box(R + '-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);'),
      ['', 'opacity:.9;'].map(function (c) { return '<video muted playsinline autoplay preload="auto" style="flex:none;width:3px;height:3px;object-fit:cover;border-radius:1px;' + c + '" src="' + film + '"></video>'; }).join('')   // two specks in the colour of the corner they stand in
    ];
    var k = doc.createElement('div'); k.id = 'bt-kit'; k.setAttribute('aria-hidden', 'true');
    k.style.cssText = 'position:absolute;left:0;top:0;width:400px;max-width:100%;height:300px;pointer-events:none;contain:layout style';
    el.appendChild(k);
    (function next() {
      if (over || !parts.length) return;
      var d = doc.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:flex;flex-wrap:wrap;gap:2px;align-content:flex-start;overflow:hidden;will-change:transform';
      d.innerHTML = parts.shift(); k.appendChild(d);
      requestAnimationFrame(function () { requestAnimationFrame(next); });
    })();
  }
  (function () {   // after the title picture is up: the player sees that first
    var pic = el && el.querySelector && el.querySelector('img'), once = false, go = function () { if (once) return; once = true; requestAnimationFrame(function () { requestAnimationFrame(kit); }); };
    if (!pic) return;
    if (pic.complete) go(); else { pic.addEventListener('load', go); pic.addEventListener('error', go); setTimeout(go, 2500); }
  })();
  window.SNSBoot = {
    file: file,
    prep: function (p) { if (over || dead) return; moved = Date.now(); ready = Math.max(ready, Math.min(1, p)); step(); },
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
