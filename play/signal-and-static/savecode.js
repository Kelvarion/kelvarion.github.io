// Signal and Static: save codes (Settings › Export Save / Import Save).
// A save code is "SNS1:" + base64 of the UTF-8 save JSON (the same JSON the game keeps in localStorage).
// Reading one never touches the live save: it decodes through SNS.decodeCampaignSave (the normal load and migration
// path), then plays one second of the copy (SNS.tick, plus a raid step if the save holds a raid) so a code that would
// crash the game is refused before anything is written. Older codes without the prefix, and raw JSON, still load.
// UMD like sim.js: the browser gets window.SNSSaveCode; node and tests/release_test.html use the same functions.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SNSSaveCode = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PREFIX = 'SNS1:';
  const MAX_CHARS = 8e6; // far above a real save (tens to hundreds of KB); a guard against pasting something huge

  function toB64(str) {
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') return Buffer.from(str, 'utf8').toString('base64');
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function fromB64(b64) {
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') return Buffer.from(b64, 'base64').toString('utf8');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  // The save JSON (SNS.encodeCampaignSave) → the code a player copies
  function encode(json) { return PREFIX + toB64(String(json)); }

  // Pasted text → the save JSON, or a reason it is not a save code. No game rules here.
  function read(text) {
    let t = String(text == null ? '' : text).trim();
    if (!t) return { ok: false, why: 'empty', msg: 'Paste a save code first.' };
    if (t.length > MAX_CHARS) return { ok: false, why: 'size', msg: 'That is far too long to be a save code.' };
    if (t[0] === '{') return { ok: true, json: t, form: 'json' };
    if (/^LS\d+:/.test(t)) return { ok: false, why: 'other_game', msg: 'That is a Last Signal save code. This box takes Signal and Static codes (they start with SNS1:).' };
    let form = 'bare';
    const pre = /^SNS(\d+):/.exec(t);
    if (pre) {
      if (pre[1] !== '1') return { ok: false, why: 'newer', msg: 'That code comes from a newer version of the game. Update the game, then import it.' };
      t = t.slice(pre[0].length); form = 'prefixed';
    }
    t = t.replace(/\s+/g, '');   // copying from chat apps and emails often wraps the code onto several lines
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(t) || t.length % 4 === 1) return { ok: false, why: 'chars', msg: 'That is not a save code: it has characters a save code never has. Copy the whole code again.' };
    let json;
    try { json = fromB64(t); } catch (_) { return { ok: false, why: 'b64', msg: 'That code is damaged. Copy the whole code again, from SNS1: to the end.' }; }
    if (json.trim()[0] !== '{') return { ok: false, why: 'b64', msg: 'That code is damaged. Copy the whole code again, from SNS1: to the end.' };
    return { ok: true, json, form };
  }

  // A short description of a save, for the import confirmation and the backup line
  function summary(s) {
    const st = s && s.stats || {};
    let nodes = 0;   // Signal Nodes, counted as the rules count them (SNS.liberationCount)
    for (const k in (s && s.liberated) || {}) nodes += Number(s.liberated[k]) || 0;
    return {
      raidsWon: Math.max(0, Math.floor(st.raidsWon || 0)),
      nodes,
      rollbacks: Math.max(0, Math.floor(s && s.rollbacks || 0)),
      stage: s && s.stage != null ? s.stage : 0,
      alloy: Math.max(0, Math.floor(s && s.res && s.res.alloy || 0)),
      savedAt: s && Number.isFinite(s.last) ? s.last : null,
      inRaid: !!(s && s.raid),
    };
  }

  // Pasted text → { ok, state, summary } through the game's own load path (SNS = the rules module, window.SNS),
  // or { ok: false, why, msg }. state is fresh from JSON.parse and safe to store; the dry run plays a separate copy.
  function load(text, SNS) {
    const r = read(text);
    if (!r.ok) return r;
    let state;
    try { state = SNS.decodeCampaignSave(r.json); } catch (e) {
      if (e instanceof SyntaxError) return { ok: false, why: 'cut', msg: 'That code is cut short or damaged. Copy the whole code again, from SNS1: to the very end.' };
      return { ok: false, why: 'shape', msg: 'That text decodes, but it is not a Signal and Static campaign (' + (e && e.message || 'unreadable') + ').' };
    }
    try {
      const copy = SNS.decodeCampaignSave(r.json);
      if (SNS.ensureOutposts) SNS.ensureOutposts(copy);
      SNS.tick(copy, 1);
      if (copy.raid && copy.raid.status === 'active' && SNS.tickRaid) SNS.tickRaid(copy, 0.05);
    } catch (e) {
      return { ok: false, why: 'run', msg: 'That save could not be started (' + (e && e.message || 'error') + '). Your current campaign was not changed.' };
    }
    return { ok: true, state, summary: summary(state), form: r.form };
  }

  return { PREFIX, encode, read, load, summary };
});
