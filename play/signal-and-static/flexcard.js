// Signal and Static: Ruling 260 Commander Dispatch / Flex Card (1200x630 PNG) & HUD-Off Photo/Clip Mode.
// Standalone, zero-dependency UMD/IIFE module exporting window.SNS_FLEXCARD, window.SNS_HUD_PHOTO, and module.exports.
(function (root, factory) {
  var built = factory();
  if (typeof module === 'object' && module.exports) module.exports = built;
  if (root) {
    root.SNS_FLEXCARD = built;
    root.SNS_HUD_PHOTO = built.SNS_HUD_PHOTO;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var CARD_WIDTH = 1200;
  var CARD_HEIGHT = 630;
  var FLEET_SLOTS = 8;
  var DROPSHIP_CALLSIGNS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];

  var RANKS = [
    { tier: 1, minScore: 0,    code: 'OP-1', title: 'Field Operator',     accent: '#38bdf8', chevrons: 1 },
    { tier: 2, minScore: 6,    code: 'LT-2', title: 'Relay Lieutenant',   accent: '#22d3ee', chevrons: 2 },
    { tier: 3, minScore: 18,   code: 'CM-3', title: 'Sector Commander',   accent: '#34d399', chevrons: 3 },
    { tier: 4, minScore: 40,   code: 'MR-4', title: 'Signal Marshal',     accent: '#f59e0b', chevrons: 4 },
    { tier: 5, minScore: 80,   code: 'AR-5', title: 'Meridian Architect', accent: '#fb923c', chevrons: 5 },
    { tier: 6, minScore: 150,  code: 'SV-6', title: 'Frontier Sovereign', accent: '#a78bfa', chevrons: 6 },
  ];

  // ---------------------------------------------------------------- helpers
  function safePos(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function fmtRate(n) {
    var v = safePos(n);
    if (v >= 1e12) return (v / 1e12).toFixed(2) + 'T/s';
    if (v >= 1e9)  return (v / 1e9).toFixed(2) + 'B/s';
    if (v >= 1e6)  return (v / 1e6).toFixed(2) + 'M/s';
    if (v >= 1e4)  return (v / 1e3).toFixed(1) + 'K/s';
    if (v >= 100)  return Math.round(v) + '/s';
    return v.toFixed(1) + '/s';
  }

  function utcDateKey(dateInput) {
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return dateInput;
    var d = dateInput instanceof Date ? dateInput : new Date(dateInput == null ? Date.now() : dateInput);
    return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : '2026-12-21';
  }

  function dailyContractNumber(dateInput) {
    var date = utcDateKey(dateInput);
    var t1 = Date.parse('2026-01-01T00:00:00Z');
    var t2 = Date.parse(date + 'T00:00:00Z');
    if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 1;
    return Math.max(1, Math.round((t2 - t1) / 86400000) + 1);
  }

  function hash32(str) {
    var h = 2166136261;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function countLiberated(s) {
    var lib = s && s.liberated;
    if (!lib || typeof lib !== 'object') return 0;
    var n = 0;
    for (var k in lib) {
      if (Object.prototype.hasOwnProperty.call(lib, k)) n += safePos(lib[k]);
    }
    return n;
  }

  function countDecoded(s) {
    var dec = s && s.intercepts && s.intercepts.decoded;
    if (!dec || typeof dec !== 'object') return 0;
    var n = 0;
    for (var k in dec) {
      if (Object.prototype.hasOwnProperty.call(dec, k)) n += safePos(dec[k]);
    }
    return n;
  }

  function totalCrewLevels(s) {
    var owned = s && s.subs && s.subs.owned;
    if (!owned || typeof owned !== 'object') return 0;
    var n = 0;
    for (var k in owned) {
      if (Object.prototype.hasOwnProperty.call(owned, k) && owned[k]) n += safePos(owned[k].lvl);
    }
    return n;
  }

  function computeRank(s) {
    var rollbacks = safePos(s && s.rollbacks);
    var raidsWon = safePos(s && s.stats && s.stats.raidsWon);
    var nodes = Math.max(countLiberated(s), safePos(s && s.bestRecord));
    var frontBest = safePos(s && s.frontBest);
    var crewLv = totalCrewLevels(s);
    var score = rollbacks * 14 + nodes * 3 + raidsWon * 0.8 + frontBest * 4 + crewLv * 0.6;
    var chosen = RANKS[0];
    for (var i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].minScore) chosen = RANKS[i];
    }
    return Object.assign({ score: Math.round(score) }, chosen);
  }

  function computeCarrierAmplitudeDb(s) {
    var rollbacks = safePos(s && s.rollbacks);
    var nodes = Math.max(countLiberated(s), safePos(s && s.bestRecord));
    var decoded = countDecoded(s);
    var raidsWon = safePos(s && s.stats && s.stats.raidsWon);
    var frontBest = safePos(s && s.frontBest);
    var alloyRate = safePos(s && s.rate && s.rate.alloy);
    var raw = 12.0 +
      Math.log1p(alloyRate) * 2.1 +
      nodes * 1.45 +
      decoded * 0.85 +
      rollbacks * 4.2 +
      frontBest * 1.15 +
      Math.min(10, raidsWon * 0.25);
    var clamped = Math.min(199.9, Math.max(0, raw));
    return Math.round(clamped * 10) / 10;
  }

  function buildFleetPips(s) {
    var ships = Array.isArray(s && s.dropships) ? s.dropships : [];
    var pips = [];
    for (var i = 0; i < FLEET_SLOTS; i++) {
      var ds = ships[i] || null;
      pips.push({
        slot: i,
        callsign: (ds && ds.name) ? ds.name : ('Dropship ' + DROPSHIP_CALLSIGNS[i]),
        shortCode: DROPSHIP_CALLSIGNS[i].slice(0, 3).toUpperCase(),
        active: !!ds,
        lvl: ds ? Math.max(1, Math.min(8, Math.floor(safePos(ds.lvl) || 1))) : 0,
        ready: !!(ds && ds.status !== 'destroyed'),
      });
    }
    return pips;
  }

  function buildRelayFrequencyCode(s, handoverNum, rankCode) {
    var seed = safePos(s && s.seed) || 1337;
    var h = hash32(seed + ':' + handoverNum + ':' + rankCode + ':' + safePos(s && s.bestRecord));
    var mhz = (108.0 + (h % 7900) / 10).toFixed(1);
    var hexTag = ((h >>> 12) & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
    return 'KRS-' + mhz + 'MHz · ' + rankCode + '-' + hexTag;
  }

  // ---------------------------------------------------------------- Pure Data Builder
  function buildFlexCardData(state, opts) {
    var s = (state && typeof state === 'object') ? state : {};
    opts = opts || {};

    var rank = computeRank(s);
    var rollbacks = Math.floor(safePos(s.rollbacks));
    var sectorHandover = rollbacks + 1;
    var amplitudeDb = computeCarrierAmplitudeDb(s);

    var frontBest = Math.floor(safePos(s.frontBest));
    var depth = Math.max(1, Math.floor(safePos(s.depth) || 1));
    var wave = Math.max(1, Math.floor(safePos(s.worldWave) || 1));
    var deepestBandNum = frontBest > 0 ? frontBest : Math.max(depth, wave);
    var deepestBandLabel = frontBest > 0
      ? ('Frontier Band ' + frontBest)
      : ('Kerros Band ' + deepestBandNum);

    var alloyPerSecNum = safePos(s.rate && s.rate.alloy);
    if (alloyPerSecNum <= 0 && s.rigs) {
      alloyPerSecNum = Math.round((safePos(s.rigs.harv) * 2.4 + safePos(s.rigs.tap) * 0.8) * 10) / 10;
    }

    var fleetPips = buildFleetPips(s);
    var activeShips = fleetPips.filter(function (p) { return p.active; }).length;

    var dailyState = (s.daily && typeof s.daily === 'object') ? s.daily : {};
    var contractNum = opts.dailyNumber != null
      ? Math.max(1, Math.floor(safePos(opts.dailyNumber)))
      : dailyContractNumber(opts.date || dailyState.lastWinDate || Date.now());
    var dailyStreak = Math.floor(safePos(dailyState.streak));
    var dailyWins = Math.floor(safePos(dailyState.totalWins));

    var relayFrequencyCode = buildRelayFrequencyCode(s, sectorHandover, rank.code);

    return {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      brand: 'SIGNAL AND STATIC',
      studio: 'KELVARION WORKS',
      subtitle: 'COMMANDER FIELD DISPATCH',
      rank: rank,
      sectorHandover: sectorHandover,
      sectorHandoverLabel: 'HANDOVER #' + String(sectorHandover).padStart(2, '0'),
      rollbacks: rollbacks,
      carrierAmplitudeDb: amplitudeDb,
      carrierAmplitudeLabel: '+' + amplitudeDb.toFixed(1) + ' dB',
      deepestBand: deepestBandNum,
      deepestBandLabel: deepestBandLabel,
      alloyPerSec: alloyPerSecNum,
      alloyPerSecLabel: fmtRate(alloyPerSecNum),
      fleetPips: fleetPips,
      fleetActiveCount: activeShips,
      fleetMaxCount: FLEET_SLOTS,
      dailyContract: {
        number: contractNum,
        streak: dailyStreak,
        totalWins: dailyWins,
        badge: 'DAILY CONTRACT #' + contractNum,
      },
      relayFrequencyCode: relayFrequencyCode,
    };
  }

  // ---------------------------------------------------------------- Canvas 2D Vector Helpers
  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawCornerBrackets(ctx, x, y, w, h, len, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
    // Top-right
    ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
    // Bottom-right
    ctx.moveTo(x + w, y + h - len); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - len, y + h);
    // Bottom-left
    ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
    ctx.stroke();
    ctx.restore();
  }

  function drawRankEmblem(ctx, cx, cy, radius, rank) {
    ctx.save();
    // Outer hexagon frame
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (Math.PI / 3) * i - Math.PI / 2;
      var px = cx + Math.cos(a) * radius;
      var py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = rank.accent;
    ctx.stroke();

    // Inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp rank chevrons (1..6)
    var count = Math.min(4, Math.max(1, rank.chevrons || 1));
    ctx.strokeStyle = rank.accent;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var span = count * 9;
    for (var c = 0; c < count; c++) {
      var oy = cy - span / 2 + c * 9 + 6;
      ctx.beginPath();
      ctx.moveTo(cx - 14, oy + 5);
      ctx.lineTo(cx, oy - 4);
      ctx.lineTo(cx + 14, oy + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWaveform(ctx, x, y, w, h, ampDb, accent) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    var steps = 48;
    var normAmp = Math.min(1, Math.max(0.25, ampDb / 85));
    for (var i = 0; i <= steps; i++) {
      var u = i / steps;
      var env = Math.sin(u * Math.PI);
      var wave = Math.sin(u * Math.PI * 8) * 0.65 + Math.cos(u * Math.PI * 19) * 0.35;
      var px = x + u * w;
      var py = y + h / 2 + wave * env * (h * 0.44 * normAmp);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDropshipPip(ctx, x, y, w, h, pip) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = pip.active ? 'rgba(16, 185, 129, 0.14)' : 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = pip.active ? '#34d399' : 'rgba(148, 163, 184, 0.25)';
    ctx.stroke();

    // Vector dropship silhouette
    var cx = x + w / 2;
    var cy = y + 26;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 15, cy + 4);
    ctx.lineTo(cx + 7, cy + 9);
    ctx.lineTo(cx - 7, cy + 9);
    ctx.lineTo(cx - 15, cy + 4);
    ctx.closePath();
    ctx.fillStyle = pip.active ? '#38bdf8' : 'rgba(100, 116, 139, 0.35)';
    ctx.fill();

    // Callsign & level
    ctx.fillStyle = pip.active ? '#f8fafc' : '#64748b';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pip.shortCode, cx, y + h - 22);

    ctx.fillStyle = pip.active ? '#34d399' : '#475569';
    ctx.font = '600 11px "Consolas", monospace';
    ctx.fillText(pip.active ? ('MK.' + pip.lvl) : 'PAD', cx, y + h - 7);
    ctx.restore();
  }

  function drawStatTile(ctx, x, y, w, h, label, value, accent, subtext) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.stroke();

    // Left accent bar
    roundRectPath(ctx, x + 2, y + 12, 4, h - 24, 2);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), x + 20, y + 30);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(value), x + 20, y + 72);

    if (subtext) {
      ctx.fillStyle = accent;
      ctx.font = '600 13px "Consolas", monospace';
      ctx.fillText(subtext, x + 20, y + 96);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- Offscreen 1200x630 Renderer
  function createOffscreenCanvas(width, height) {
    if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') {
      var c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
    if (typeof OffscreenCanvas === 'function') {
      return new OffscreenCanvas(width, height);
    }
    return null;
  }

  function renderFlexCard(state, canvas, opts) {
    var data = buildFlexCardData(state, opts);
    var target = canvas || createOffscreenCanvas(CARD_WIDTH, CARD_HEIGHT);
    if (!target || typeof target.getContext !== 'function') {
      return { ok: false, canvas: null, data: data, width: CARD_WIDTH, height: CARD_HEIGHT, msg: 'No 2D canvas available.' };
    }
    target.width = CARD_WIDTH;
    target.height = CARD_HEIGHT;

    var ctx = target.getContext('2d');
    if (!ctx) {
      return { ok: false, canvas: target, data: data, width: CARD_WIDTH, height: CARD_HEIGHT, msg: 'Could not acquire 2D context.' };
    }

    // 1. High-contrast dark-slate background gradient
    var bg = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
    bg.addColorStop(0, '#090e17');
    bg.addColorStop(0.55, '#111b2b');
    bg.addColorStop(1, '#080c14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    // 2. Subtle tactical grid & radar arcs
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (var gx = 40; gx < CARD_WIDTH; gx += 40) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, CARD_HEIGHT); ctx.stroke();
    }
    for (var gy = 40; gy < CARD_HEIGHT; gy += 40) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(CARD_WIDTH, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1.5;
    for (var rr = 140; rr <= 420; rr += 90) {
      ctx.beginPath();
      ctx.arc(CARD_WIDTH - 140, 120, rr, Math.PI * 0.45, Math.PI * 1.1);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Outer sci-fi dispatch frame + corner brackets
    roundRectPath(ctx, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 14);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCornerBrackets(ctx, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 28, data.rank.accent);

    // 4. Header: Rank emblem + Brand + Daily Contract #N badge
    drawRankEmblem(ctx, 98, 96, 40, data.rank);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14px "Consolas", monospace';
    ctx.fillText(data.brand + '  //  ' + data.subtitle, 156, 74);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(data.rank.title, 156, 114);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px "Consolas", monospace';
    ctx.fillText('RANK ' + data.rank.code + '  ·  ' + data.sectorHandoverLabel, 156, 136);

    // Daily Contract #N Badge (top right)
    roundRectPath(ctx, CARD_WIDTH - 344, 54, 292, 74, 10);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 15px "Consolas", monospace';
    ctx.fillText(data.dailyContract.badge, CARD_WIDTH - 324, 84);

    ctx.fillStyle = '#fde68a';
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('STREAK ' + data.dailyContract.streak + 'D  ·  CLEARS ' + data.dailyContract.totalWins, CARD_WIDTH - 324, 108);

    // 5. Four Core Telemetry Tiles
    drawStatTile(ctx, 56, 168, 256, 114, 'Sector Handover', data.sectorHandoverLabel, '#38bdf8', data.rollbacks + ' Rollbacks Completed');
    drawStatTile(ctx, 330, 168, 256, 114, 'Carrier Amplitude', data.carrierAmplitudeLabel, '#22d3ee', 'Lantern Signal Lock');
    drawStatTile(ctx, 604, 168, 256, 114, 'Deepest Band', data.deepestBandLabel, '#a78bfa', 'Verified Frontier Reach');
    drawStatTile(ctx, 878, 168, 266, 114, 'Alloy Output', data.alloyPerSecLabel, '#f59e0b', 'Steady Extraction Flow');

    // 6. Carrier Waveform Strip
    roundRectPath(ctx, 56, 300, CARD_WIDTH - 112, 68, 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px "Consolas", monospace';
    ctx.fillText('CARRIER TELEMETRY WAVEFORM', 74, 322);
    drawWaveform(ctx, 300, 308, CARD_WIDTH - 380, 52, data.carrierAmplitudeDb, data.rank.accent);

    // 7. 8-Dropship Fleet Pips Strip
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "Consolas", monospace';
    ctx.fillText('DROPSHIP FLEET MANIFEST  (' + data.fleetActiveCount + ' / ' + data.fleetMaxCount + ' ACTIVE PADS)', 56, 404);

    var pipGap = 14;
    var pipW = Math.floor((CARD_WIDTH - 112 - pipGap * (FLEET_SLOTS - 1)) / FLEET_SLOTS);
    for (var p = 0; p < data.fleetPips.length; p++) {
      drawDropshipPip(ctx, 56 + p * (pipW + pipGap), 418, pipW, 84, data.fleetPips[p]);
    }

    // 8. Footer: Relay Frequency Code & Studio Signature
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, 530);
    ctx.lineTo(CARD_WIDTH - 56, 530);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '700 12px "Consolas", monospace';
    ctx.fillText('RELAY FREQUENCY CODE', 56, 556);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 20px "Consolas", monospace';
    ctx.fillText(data.relayFrequencyCode, 56, 582);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(data.brand, CARD_WIDTH - 56, 560);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "Consolas", monospace';
    ctx.fillText(data.studio, CARD_WIDTH - 56, 582);

    return {
      ok: true,
      canvas: target,
      data: data,
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      toDataURL: function (type) {
        return typeof target.toDataURL === 'function' ? target.toDataURL(type || 'image/png') : '';
      },
    };
  }

  function downloadFlexCard(state, opts) {
    opts = opts || {};
    var res = renderFlexCard(state, opts.canvas, opts);
    var filename = opts.filename || ('signal-and-static-dispatch-h' + res.data.sectorHandover + '.png');
    if (!res.ok) return { ok: false, filename: filename, data: res.data, msg: res.msg };

    var dataUrl = res.toDataURL('image/png');
    if (typeof document !== 'undefined' && document && typeof document.createElement === 'function' && dataUrl) {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.style.display = 'none';
        if (document.body) {
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      } catch (_) {
        // Fallback: caller still receives dataUrl cleanly
      }
    }
    return { ok: true, filename: filename, dataUrl: dataUrl, data: res.data };
  }

  // ---------------------------------------------------------------- SNS_HUD_PHOTO: 1-Tap Clean HUD-Off Photo/Clip Toggle
  var HUD_PHOTO_STYLE_ID = 'sns-hud-photo-style';
  var HUD_PHOTO_CLASS = 'sns-hud-photo-mode';
  var HUD_PHOTO_CSS = [
    'html.' + HUD_PHOTO_CLASS + ' #hud,',
    'html.' + HUD_PHOTO_CLASS + ' .hud,',
    'html.' + HUD_PHOTO_CLASS + ' [data-hud],',
    'html.' + HUD_PHOTO_CLASS + ' .top-bar,',
    'html.' + HUD_PHOTO_CLASS + ' .bottom-bar,',
    'html.' + HUD_PHOTO_CLASS + ' .sidebar,',
    'html.' + HUD_PHOTO_CLASS + ' .panel,',
    'html.' + HUD_PHOTO_CLASS + ' .modal,',
    'html.' + HUD_PHOTO_CLASS + ' .toast,',
    'html.' + HUD_PHOTO_CLASS + ' .guide-card,',
    'html.' + HUD_PHOTO_CLASS + ' .hud-overlay {',
    '  opacity: 0 !important;',
    '  pointer-events: none !important;',
    '  transition: opacity 160ms ease !important;',
    '}',
    'html.' + HUD_PHOTO_CLASS + ' [data-hud-photo-exit] {',
    '  opacity: 0.72 !important;',
    '  pointer-events: auto !important;',
    '}',
  ].join('\n');

  function createHudPhotoController() {
    var active = false;
    var listeners = [];
    var keyHandler = null;
    var boundTarget = null;

    function syncDom(on) {
      if (typeof document === 'undefined' || !document || !document.documentElement) return;
      var rootEl = document.documentElement;
      if (on) {
        if (!document.getElementById(HUD_PHOTO_STYLE_ID) && document.head) {
          var style = document.createElement('style');
          style.id = HUD_PHOTO_STYLE_ID;
          style.textContent = HUD_PHOTO_CSS;
          document.head.appendChild(style);
        }
        if (rootEl.classList) rootEl.classList.add(HUD_PHOTO_CLASS);
        if (rootEl.dataset) rootEl.dataset.hudPhoto = '1';
      } else {
        if (rootEl.classList) rootEl.classList.remove(HUD_PHOTO_CLASS);
        if (rootEl.dataset) delete rootEl.dataset.hudPhoto;
      }
    }

    function emit() {
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](active); } catch (_) {}
      }
    }

    function set(next) {
      var want = !!next;
      if (want === active) return active;
      active = want;
      syncDom(active);
      emit();
      return active;
    }

    function enable() { return set(true); }
    function disable() { return set(false); }
    function toggle() { return set(!active); }
    function isActive() { return active; }

    function onChange(fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function unsubscribe() {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }

    function bindShortcut(target) {
      var t = target || (typeof window !== 'undefined' ? window : null);
      if (!t || typeof t.addEventListener !== 'function') return false;
      if (keyHandler && boundTarget && typeof boundTarget.removeEventListener === 'function') {
        boundTarget.removeEventListener('keydown', keyHandler);
      }
      boundTarget = t;
      keyHandler = function (ev) {
        if (!ev) return;
        var tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (ev.key === 'Escape' && active) {
          disable();
        } else if ((ev.key === 'p' || ev.key === 'P') && ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
          toggle();
        }
      };
      t.addEventListener('keydown', keyHandler);
      return true;
    }

    return {
      CLASS_NAME: HUD_PHOTO_CLASS,
      STYLE_ID: HUD_PHOTO_STYLE_ID,
      enable: enable,
      disable: disable,
      toggle: toggle,
      isActive: isActive,
      onChange: onChange,
      bindShortcut: bindShortcut,
    };
  }

  var SNS_HUD_PHOTO = createHudPhotoController();

  return {
    CARD_WIDTH: CARD_WIDTH,
    CARD_HEIGHT: CARD_HEIGHT,
    FLEET_SLOTS: FLEET_SLOTS,
    RANKS: RANKS,
    buildFlexCardData: buildFlexCardData,
    renderFlexCard: renderFlexCard,
    downloadFlexCard: downloadFlexCard,
    SNS_HUD_PHOTO: SNS_HUD_PHOTO,
    HUD_PHOTO: SNS_HUD_PHOTO,
    createHudPhotoController: createHudPhotoController,
  };
});
