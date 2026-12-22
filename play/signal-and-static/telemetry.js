// Signal and Static: anonymous, opt-in play statistics through GameAnalytics (the same setup as Last Signal).
// Nothing is loaded or sent unless ALL of these hold:
//   1. a release build: window.SNS_RELEASE is true (tools/build_release.py sets it in dist/; the source folder says false),
//   2. keys were baked in at build time: window.SNS_GA = { key, secret } from tools/ga_keys.json (git-ignored),
//   3. the player said yes, on the title screen or in Settings (kept on this device: localStorage 'sns_stats' = '1').
// Only then is vendor/GameAnalytics.min.js loaded and initialised (GameAnalytics starts a session when it initialises).
// Events: raid start / win / loss per base (progression), the first-run guide steps (design events "funnel:…"),
// where players stop (16 Dec 2026: "session:start:<screen>:step<N>" and "session:end:<screen>:step<N>" with the seconds played,
// "session:bases_held" with the number of Kerros bases held at the end, and "screen:first:<pipeline|research|world_map|star_chart>"
// the first time each of those screens opens on this device), and script errors (message and file:line only). No names, emails, ads or free text; GameAnalytics adds its own
// random install id, device and browser type and country. In the source folder SNST exists but every call is a no-op.
(function () {
  'use strict';
  var CONSENT_KEY = 'sns_stats';
  var SDK_SRC = 'vendor/GameAnalytics.min.js';
  var keys = window.SNS_GA;
  var GA = null, EN = null, state = 'off';   // 'off' → 'loading' → 'ready' | 'failed'
  var queue = [], errorsSent = 0, errorSeen = {};

  function available() {
    return !!(window.SNS_RELEASE && keys && typeof keys.key === 'string' && keys.key && typeof keys.secret === 'string' && keys.secret);
  }
  function consent() {   // true / false / null (not asked yet)
    try { var v = localStorage.getItem(CONSENT_KEY); return v === '1' ? true : v === '0' ? false : null; } catch (e) { return null; }
  }
  function enabled() { return available() && consent() === true; }
  // GameAnalytics event parts allow letters, digits, spaces and - _ . ( ) ! ? only (64 chars); keep ids short and lower case
  function clean(s) { return String(s == null ? 'none' : s).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 32) || 'none'; }

  function load() {
    if (state !== 'off' || !enabled()) return;
    state = 'loading';
    var el = document.createElement('script');
    el.src = SDK_SRC;
    el.async = true;
    el.onload = function () {
      if (!enabled()) { state = 'off'; queue = []; return; }   // the player said no while the SDK was still downloading
      try {
        if (window.SNS_GA_TEST_SDK) window.gameanalytics = window.SNS_GA_TEST_SDK;   // tests/release_test.html swaps in a recorder; nothing sets this in a build
        EN = window.gameanalytics; GA = EN && EN.GameAnalytics;
        if (!GA) throw new Error('GameAnalytics SDK missing');
        GA.configureBuild('web ' + (window.SNS_VERSION || 'dev'));
        GA.initialize(keys.key, keys.secret);
        state = 'ready';
        GA.setEnabledEventSubmission(enabled());
        var q = queue; queue = [];
        for (var i = 0; i < q.length; i++) { try { q[i](); } catch (e) { } }
      } catch (e) { state = 'failed'; queue = []; }
    };
    el.onerror = function () { state = 'failed'; queue = []; };
    if (window.SNS_GA_TEST_SDK) { el.onload(); return; }   // the test recorder is already here: no network, no script tag
    (document.head || document.documentElement).appendChild(el);
  }
  // Run fn(GA, EN) now, or once the SDK has loaded; drop it when stats are off
  function send(fn) {
    if (!enabled() || state === 'failed') return;
    var run = function () { fn(GA, EN); };
    if (state === 'ready') { try { run(); } catch (e) { } return; }
    if (queue.length < 60) queue.push(run);
    load();
  }

  function setConsent(on) {
    if (!available()) return;   // the source copy and key-less builds never store an answer
    try { localStorage.setItem(CONSENT_KEY, on ? '1' : '0'); } catch (e) { }
    if (!on) queue = [];
    if (state === 'ready') { try { GA.setEnabledEventSubmission(!!on && available()); } catch (e) { } }
    if (on) { load(); sessionStart(); }
  }

  // Errors: one event per distinct message per session, at most 20; URLs cut to the file name
  function scrub(s) {
    return String(s || '').replace(/(?:https?|file|blob|chrome-extension):\/\/[^\s)'"]*\/([^\/\s?#)'"]+)(?:[?#][^\s)'":]*)?/g, '$1').slice(0, 600);
  }
  function error(message, where) {
    if (!enabled()) return;
    var msg = scrub(message) + (where ? ' @ ' + scrub(where) : '');
    if (!msg || errorSeen[msg] || errorsSent >= 20) return;
    errorSeen[msg] = 1; errorsSent++;
    send(function (G, E) { G.addErrorEvent(E.EGAErrorSeverity.Error, msg); });
  }
  if (available()) {
    // a No (or a Yes) given in another tab counts here too: drop what is waiting and switch this tab's SDK to match
    window.addEventListener('storage', function (ev) {
      if (!ev || (ev.key !== CONSENT_KEY && ev.key !== null)) return;
      if (!enabled()) queue = [];
      if (state === 'ready') { try { GA.setEnabledEventSubmission(enabled()); } catch (e) { } }
    });
    window.addEventListener('error', function (ev) {
      var file = ev && ev.filename || '';
      if (/GameAnalytics/i.test(file)) return;   // never report the SDK's own trouble back through it
      error(ev && ev.message || 'error', file ? file + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0) : '');
    });
    window.addEventListener('unhandledrejection', function (ev) {
      var r = ev && ev.reason, top = r && r.stack ? String(r.stack).split('\n').filter(function (l) { return /:\d+:\d+/.test(l); })[0] : '';
      error('Unhandled rejection: ' + (r && r.message || String(r)), top ? top.trim() : '');
    });
    if (consent() === true) load();   // a returning player who said yes: start the session now
  }

  // Raids: progression "raid" › base (its key, capital_<planet>, or <key>_reclaim) › wave N
  function raidStart(base, wave) {
    send(function (G, E) { G.addProgressionEvent(E.EGAProgressionStatus.Start, 'raid', clean(base), 'wave' + (Math.max(1, Math.floor(wave || 1)))); });
  }
  // outcome: 'victory' | 'defeat' | 'timeout' | 'extract' (left early); seconds = the raid clock when it ended
  function raidEnd(base, wave, outcome, seconds) {
    var secs = Math.max(0, Math.round(seconds || 0)), w = 'wave' + (Math.max(1, Math.floor(wave || 1)));
    send(function (G, E) {
      G.addProgressionEvent(outcome === 'victory' ? E.EGAProgressionStatus.Complete : E.EGAProgressionStatus.Fail, 'raid', clean(base), w, secs);
      G.addDesignEvent('raid_end:' + clean(outcome) + ':' + clean(base), secs);
    });
  }
  // First-run funnel, in order: funnel:01_begin (title screen), then one per guide step finished (funnel:02_hub …)
  function funnel(n, name) {
    var id = 'funnel:' + (n < 10 ? '0' : '') + Math.max(0, Math.floor(n)) + '_' + clean(name);
    send(function (G) { G.addDesignEvent(id); });
  }
  function design(id, value) {
    var parts = String(id).split(':').slice(0, 5).map(clean).join(':');
    send(function (G) { if (value == null) G.addDesignEvent(parts); else G.addDesignEvent(parts, +value || 0); });
  }

  // Where players stop (16 Dec 2026). ui.js gives the game's own view of "now" through setContext; nothing here reads the save.
  var ctxFn = null, startSent = false, endSent = false, startedAt = 0;
  var FIRST_KEY = 'sns_stats_first';
  var SCREEN_NAMES = { pipeline: 'pipeline', research: 'research', world: 'world_map', galaxy: 'star_chart' };
  function setContext(fn) { ctxFn = typeof fn === 'function' ? fn : null; }
  function context() {
    var c = {};
    try { c = (ctxFn && ctxFn()) || {}; } catch (e) { }
    return { screen: clean(c.screen), step: Math.max(0, Math.floor(+c.step || 0)), bases: Math.max(0, Math.floor(+c.bases || 0)) };
  }
  function sessionStart() {   // once per page load, and only once the player has said yes
    if (!enabled() || startSent) return;
    startSent = true; endSent = false; startedAt = Date.now();
    var c = context();
    design('session:start:' + c.screen + ':step' + c.step);
  }
  function sessionEnd() {   // each time the page is left (hidden or closed); a return and a second leave sends it again
    if (!enabled() || !startSent || endSent) return;
    endSent = true;
    var c = context();
    design('session:end:' + c.screen + ':step' + c.step, Math.round((Date.now() - startedAt) / 1000));
    design('session:bases_held', c.bases);
  }
  function screenOpened(id) {   // the first opening of Pipeline, Research, the World Map, the Star Chart on this device
    var name = SCREEN_NAMES[id];
    if (!name || !enabled()) return;
    var seen = {};
    try { seen = JSON.parse(localStorage.getItem(FIRST_KEY) || '{}') || {}; } catch (e) { seen = {}; }
    if (seen[name]) return;
    seen[name] = 1;
    try { localStorage.setItem(FIRST_KEY, JSON.stringify(seen)); } catch (e) { }
    design('screen:first:' + name);
  }
  if (available()) {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') sessionEnd(); else if (startSent) endSent = false;
    });
    window.addEventListener('pagehide', sessionEnd);
  }

  window.SNST = {
    setContext: setContext, sessionStart: sessionStart, sessionEnd: sessionEnd, screenOpened: screenOpened,
    available: available, consent: consent, setConsent: setConsent, enabled: enabled,
    raidStart: raidStart, raidEnd: raidEnd, funnel: funnel, design: design, error: error,
    status: function () { return state; },
  };
})();
