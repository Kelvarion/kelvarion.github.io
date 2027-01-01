// 1.1.1 (ruling 512): a battle left alone for more than 15 seconds is finished by the rules, and its result card is shown.
// "Alone" is wall-clock time since the fight was last on a visible screen. ui.js stamps that time on the battle itself (it
// is saved with it) and, once a second, in a tiny entry of its own, so a crash or a killed app is measured as well as a
// closed page. Scouting (nothing landed, no broadcast) never finishes by itself.
// A raid is run on with SNS.tickRaid, a live Base Defense with SNS_BASEDEF.tickHomeDefense, in short slices so the page
// keeps answering. Chance is drawn from a seed kept on the battle, so the same save always ends the same way, also when
// the page is closed half way through. Nothing is paid here: a raid pays when its card's Return to Base is tapped and a
// defense pays as it ends, both exactly as in a fight that was watched.
(function (root) {
  'use strict';
  var AWAY_MS = 15000;
  var RAID_STEP = 0.05, DEF_STEP = 0.1;
  var MAX_SECS = 1800;   // no fight runs this long: a stop for the loop, not a rule

  // The battle on the field, or null. running: not decided yet. fighting: combat has begun.
  function battle(s) {
    if (!s) return null;
    var R = s.raid;
    if (R) return { kind: 'raid', o: R, running: R.status === 'active', fighting: !!R.clockOn };
    var bd = s.basedef;
    if (bd && bd.live && (bd.phase === 'live' || bd.phase === 'prep')) return { kind: 'defense', o: bd.live, running: true, fighting: bd.phase === 'live' };
    return null;
  }

  function idFor(o, now) {
    if (!o.bid) o.bid = 'b' + Math.floor(now).toString(36) + Math.floor(Math.random() * 1e9).toString(36);
    return o.bid;
  }

  // The player has the fight in front of them now. Returns the small record for the entry beside the save.
  function stamp(s, now) {
    var b = battle(s);
    if (!b || !b.running || b.o.away) return null;
    idFor(b.o, now);
    b.o.seenAt = now;
    return { bid: b.o.bid, at: now };
  }

  function lastSeen(o, beat) {
    var at = +o.seenAt || 0;
    if (beat && o.bid && beat.bid === o.bid && +beat.at > at) at = +beat.at;
    return at;
  }

  // Must this fight be finished by itself, for a player who is back at wall time `now`?
  // A save from before 1.1.1 carries no time, and resumes as it always did.
  function due(s, now, beat) {
    var b = battle(s);
    if (!b || !b.running) return false;
    if (b.o.away) return true;   // begun and not finished: carry on
    var at = lastSeen(b.o, beat);
    return b.fighting && at > 0 && now - at > AWAY_MS;
  }

  function seedFrom(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function draw(o) {
    o.rng = (o.rng + 0x6D2B79F5) >>> 0;
    var t = o.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function seeded(o, fn) {
    var real = Math.random;
    Math.random = function () { return draw(o); };
    try { return fn(); } finally { Math.random = real; }
  }

  // Mark the fight as one that is finishing itself. Returns 'raid', 'defense' or null.
  function begin(s) {
    var b = battle(s);
    if (!b || !b.running || !b.fighting) return null;
    var o = b.o;
    if (!o.away) {
      o.away = 1;
      o.awaySecs = 0;
      o.rng = seedFrom(idFor(o, +o.seenAt || 0));
      if (b.kind === 'raid') { o.speedScale = 1; o.activeAbility = null; }
    }
    return b.kind;
  }

  // If a step throws, the fight goes back to being an ordinary one rather than failing on every start.
  function abort(s, now) {
    var b = battle(s);
    if (b) { delete b.o.away; b.o.seenAt = now; }
  }

  function clockMs() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

  // Run a begun fight on. opts.budgetMs: stop after about this long and say done: false (0: run to the end).
  // opts.onStep(raid): called after each raid step.
  function run(s, opts) {
    opts = opts || {};
    var budget = opts.budgetMs || 0, t0 = clockMs();
    var over = function () { return budget > 0 && clockMs() - t0 >= budget; };
    var R = s && s.raid;
    if (R) {
      if (!R.away) return { done: true, kind: 'raid' };
      // the conversion wave after a win runs on too
      var busy = function () { return R.status === 'active' || !!(R.chain && R.chain.length); };
      seeded(R, function () {
        while (busy()) {
          if (R.status === 'active' && R.awaySecs >= MAX_SECS) { R.status = 'timeout'; break; }
          root.SNS.tickRaid(s, RAID_STEP);
          R.awaySecs += RAID_STEP;
          if (opts.onStep) opts.onStep(R);
          if (over()) break;
        }
      });
      return { done: !busy(), kind: 'raid', secs: R.awaySecs };
    }
    var bd = s && s.basedef, live = bd && bd.live;
    if (!live || !live.away) return { done: true, kind: 'defense' };
    var BD = root.SNS_BASEDEF;
    seeded(live, function () {
      while (bd.phase === 'live' && bd.live === live) {
        // a pick between waves that nobody is there to make is taken as Repair
        if (live.choice) { if (!BD.pickChoice(s, 'repair').ok) live.choice = null; continue; }
        if (live.elapsed >= MAX_SECS) { BD.fallBackDefense(s); break; }
        BD.tickHomeDefense(s, DEF_STEP);
        if (over()) break;
      }
    });
    var done = !(bd.phase === 'live' && bd.live === live);
    if (done && bd.lastOutcome) { bd.lastOutcome.away = 1; bd.awayCard = 1; }   // awayCard: its card has not been closed yet
    return { done: done, kind: 'defense', secs: live.elapsed };
  }

  var api = { AWAY_MS: AWAY_MS, battle: battle, stamp: stamp, due: due, begin: begin, run: run, abort: abort };
  root.SNS_AWAY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
