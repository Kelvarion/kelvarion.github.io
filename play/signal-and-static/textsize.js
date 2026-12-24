// Text size (16 Dec 2026, 0.9.0-beta.18). One setting scales every HTML text in the interface: the top bar, panels,
// cards, tooltips, the raid HUD, Help and dialogs. It does not touch the 3D scene. index.html writes each font size as
// calc(Npx*var(--ts,1)), where --ts is --tsu (set here on <html>) unless a crowded corner caps it. The choice is a device preference kept in localStorage
// (like Screen on phones), not in the campaign save, so an old save, an imported code and a reset all leave it alone,
// and a device that never chose gets 100%. Loaded in <head> straight after the styles so the first paint is already
// at the chosen size.
(function () {
  'use strict';
  var KEY = 'sns_textsize';
  var STEPS = [100, 115, 130, 150];   // the 90% step is gone (item 39): it drew text under 12 px; a device that chose it gets 100%
  var DEFAULT = 100;
  function norm(v) {   // anything that is not one of the steps is the default
    var n = Math.round(Number(v));
    return STEPS.indexOf(n) >= 0 ? n : DEFAULT;
  }
  function get() {
    try { return norm(localStorage.getItem(KEY)); } catch (_) { return DEFAULT; }
  }
  function apply(pct) {
    var p = norm(pct);
    document.documentElement.style.setProperty('--tsu', String(p / 100));
    document.documentElement.setAttribute('data-textsize', String(p));
    return p;
  }
  function set(pct) {
    var p = apply(pct);
    try { localStorage.setItem(KEY, String(p)); } catch (_) { /* this session only */ }
    try { window.dispatchEvent(new Event('sns-textsize')); } catch (_) {}
    return p;
  }
  window.SNSTextSize = { KEY: KEY, STEPS: STEPS, DEFAULT: DEFAULT, norm: norm, get: get, set: set, apply: apply, current: function () { return get(); } };
  apply(get());
})();
