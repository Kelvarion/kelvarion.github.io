// Signal and Static: how much moves (Settings, Comfort, "Motion"). One answer for the page, the 3D world and the touch layer.
//   system  the default: the big movements (camera moves, shake, flashes, sweeping panels) stop when the device asks for less motion,
//           small life in the world (the Lantern at its mooring, flags, the drifting ground) goes on
//   full    everything moves, whatever the device asks
//   reduced nothing moves that does not have to
// Typed words and voices do not depend on it: letters that appear in place are no movement.
(function (root) {
  'use strict';
  var KEY = 'sns_motion', OLD = 'sns_calm', mq = null, media = null;   // sns_calm: the switch "Less movement" that this one replaces
  try { mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { mq = null; }
  function read() {
    try { var v = root.localStorage.getItem(KEY); if (v === 'full' || v === 'reduced' || v === 'system') return v; return root.localStorage.getItem(OLD) === '1' ? 'reduced' : 'system'; } catch (e) { return 'system'; }
  }
  var pref = read();
  // the style sheets ask the device themselves: the player's choice answers in its place. With "Full" their rules for less motion are
  // off; with "Reduced" they are on, also where the device asks for nothing (without them a notice that fades away is gone at once)
  var YES = '(min-width: 0px)', NO = '(max-width: 0px)';
  function answered(t) {
    if (pref === 'system') return t;
    return t.replace(/\(\s*prefers-reduced-motion\s*(?::\s*([a-z-]+)\s*)?\)/g, function (m, v) { return (v === 'no-preference') === (pref === 'full') ? YES : NO; });
  }
  function sheets() {
    if (!root.document) return;
    if (!media) {
      if (pref === 'system') return;
      media = [];
      var walk = function (rules) { for (var i = 0; rules && i < rules.length; i++) { var r = rules[i]; if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) media.push([r, r.media.mediaText]); else if (r.cssRules) walk(r.cssRules); } };
      for (var i = 0; i < root.document.styleSheets.length; i++) { try { walk(root.document.styleSheets[i].cssRules); } catch (e) { /* a sheet from elsewhere */ } }
    }
    media.forEach(function (m) { var t = answered(m[1]); if (m[0].media.mediaText !== t) m[0].media.mediaText = t; });
  }
  function apply() {
    if (root.document && root.document.documentElement) root.document.documentElement.classList.toggle('calm', pref === 'reduced');
    sheets();
  }
  root.SNSMotion = {
    get: function () { return pref; },
    set: function (v) {
      if (v !== 'system' && v !== 'full' && v !== 'reduced') return;
      pref = v;
      try { root.localStorage.setItem(KEY, v); root.localStorage.removeItem(OLD); } catch (e) { /* this session only */ }
      apply();
    },
    less: function () { return pref === 'reduced' || (pref === 'system' && !!(mq && mq.matches)); },   // big movements
    still: function () { return pref === 'reduced'; }                                                    // small life too
  };
  apply();
  if (root.document && root.document.addEventListener) root.document.addEventListener('DOMContentLoaded', sheets);
})(typeof window !== 'undefined' ? window : globalThis);
