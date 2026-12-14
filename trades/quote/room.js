// Room take-off for the painting sheet (W36-B2B-S4, experiment 56). Pure functions, no page code.
// Model: register\operation-acceleration\M-room-takeoff-reference.md, section 1. Every entered decimal is an exact base-10
// value and all arithmetic is exact (BigInt fractions), so a whole-gallon coverage multiple never becomes an extra can and a
// half cent never falls below its tie. Hours show two decimals, ties up; gallons are summed per paint type, then rounded up.
(function (root) {
  "use strict";

  // ---- exact fractions -------------------------------------------------------------------------------------------
  const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
  const frac = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return { n: n / g, d: d / g }; };
  const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
  const mul = (a, b) => frac(a.n * b.n, a.d * b.d);
  const div = (a, b) => frac(a.n * b.d, a.d * b.n);
  const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
  const cmp = (a, b) => { const x = a.n * b.d, y = b.n * a.d; return x < y ? -1 : x > y ? 1 : 0; };
  const ZERO = frac(0n);
  const isZero = (a) => a.n === 0n;
  const max0 = (a) => (a.n < 0n ? ZERO : a);
  const ceilInt = (a) => (a.n <= 0n ? 0n : (a.n + a.d - 1n) / a.d);
  const sum = (list) => list.reduce(add, ZERO);

  // A plain non-negative decimal: "12", "12.5", ".5", "12." and a decimal comma when there is no point. Anything else is null.
  function dec(text) {
    let t = String(text ?? "").trim().replace(/^\$/, "");
    if (!t.includes(".") && /^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
    t = t.replace(/(\d),(?=\d{3}(\D|$))/g, "$1");
    const m = /^(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[1] === "" && (m[2] === undefined || m[2] === ""))) return null;
    const frac10 = m[2] || "";
    return frac(BigInt((m[1] || "0") + frac10), 10n ** BigInt(frac10.length));
  }
  const whole = (text) => { const v = dec(text); return v && v.d === 1n ? v : null; };

  // Fixed decimals, ties up (values here are never negative).
  function fixed(a, k) {
    const scale = 10n ** BigInt(k);
    const q = (a.n * scale * 2n + a.d) / (2n * a.d);
    const s = q.toString().padStart(k + 1, "0");
    return k ? s.slice(0, -k) + "." + s.slice(-k) : s;
  }
  // The exact decimal text of a value whose denominator divides a power of ten (areas, lengths); otherwise six places.
  function exact(a) {
    for (let k = 0; k <= 12; k++) if ((10n ** BigInt(k)) % a.d === 0n) return trim(fixedExact(a, k));
    return trim(fixed(a, 6));
  }
  function fixedExact(a, k) {
    const q = (a.n * (10n ** BigInt(k))) / a.d;
    const s = q.toString().padStart(k + 1, "0");
    return k ? s.slice(0, -k) + "." + s.slice(-k) : s;
  }
  const trim = (s) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

  // ---- starting values (editable; model assumptions, not industry standards) -------------------------------------------
  const DEFAULTS = {
    wallCoverage: "400", ceilingCoverage: "400", primerCoverage: "400",
    wallRate: "160", ceilingRate: "125", trimRate: "50", doorHours: "0.5",
  };
  const blankRoom = () => ({
    name: "", length: "", width: "", height: "", doors: "0", windows: "0", doorArea: "21", windowArea: "15", doorWidth: "3", wallCoats: "2", ceilingOn: false, ceilingCoats: "2",
    trimOverride: "", doorsToPaint: "0", wallPrimer: "0", ceilingPrimer: "0",
  });

  // ---- one room ---------------------------------------------------------------------------------------------------------
  // Returns { errors: {field: message}, out } with out = null when any field is wrong.
  function room(r, s) {
    const errors = {};
    const pos = (key, label) => { const v = dec(r[key]); if (!v || isZero(v)) errors[key] = `${label} must be more than 0`; return v; };
    const nonneg = (obj, key, label) => { const v = dec(obj[key]); if (!v) errors[key] = `${label} must be 0 or more`; return v; };
    const count = (obj, key, label) => { const v = whole(obj[key]); if (!v) errors[key] = `${label} must be a whole number, 0 or more`; return v; };
    const L = pos("length", "Length"), W = pos("width", "Width"), H = pos("height", "Height");
    const doorArea = nonneg(r, "doorArea", "Area per door"), windowArea = nonneg(r, "windowArea", "Area per window"), doorWidth = nonneg(r, "doorWidth", "Width per door");
    const doors = count(r, "doors", "Doors"), windows = count(r, "windows", "Windows");
    const wallCoats = count(r, "wallCoats", "Wall coats");
    if (wallCoats && isZero(wallCoats)) errors.wallCoats = "Wall coats must be at least 1";
    const ceilingCoats = count(r, "ceilingCoats", "Ceiling coats");
    if (r.ceilingOn && ceilingCoats && isZero(ceilingCoats)) errors.ceilingCoats = "Ceiling coats must be at least 1";
    const doorsToPaint = count(r, "doorsToPaint", "Doors to paint");
    if (doorsToPaint && doors && cmp(doorsToPaint, doors) > 0) errors.doorsToPaint = "Doors to paint cannot be more than the doors in the room";
    const wallPrimer = count(r, "wallPrimer", "Wall primer coats"), ceilingPrimer = count(r, "ceilingPrimer", "Ceiling primer coats");
    const trimText = String(r.trimOverride ?? "").trim();
    const trimOverride = trimText === "" ? null : nonneg(r, "trimOverride", "Trim length");

    const S = {};
    for (const [key, label, positive] of [["wallCoverage", "Wall coverage", true], ["ceilingCoverage", "Ceiling coverage", true], ["primerCoverage", "Primer coverage", true],
      ["wallRate", "Wall production", true], ["ceilingRate", "Ceiling production", true], ["trimRate", "Trim production", true], ["doorHours", "Hours per door", false]]) {
      const v = dec(s[key]);
      if (!v || (positive && isZero(v))) errors["s." + key] = `${label} must be ${positive ? "more than 0" : "0 or more"}`;
      S[key] = v;
    }
    if (Object.keys(errors).length) return { errors, out: null };

    const perimeter = mul(frac(2n), add(L, W));
    const gross = mul(perimeter, H);
    const doorDed = mul(doors, doorArea), windowDed = mul(windows, windowArea);
    const totalDed = add(doorDed, windowDed);
    const net = max0(sub(gross, totalDed));
    const ceilingArea = r.ceilingOn ? mul(L, W) : ZERO;
    const trim = trimOverride || max0(sub(perimeter, mul(doors, doorWidth)));
    const ceilCoats = r.ceilingOn ? ceilingCoats : ZERO;
    const ceilPrimer = r.ceilingOn ? ceilingPrimer : ZERO;
    const wallFinish = mul(net, wallCoats), ceilFinish = mul(ceilingArea, ceilCoats);
    const wallPrimed = mul(net, wallPrimer), ceilPrimed = mul(ceilingArea, ceilPrimer);
    const hours = {
      wall: div(wallFinish, S.wallRate), ceiling: div(ceilFinish, S.ceilingRate), trim: div(trim, S.trimRate), door: mul(doorsToPaint, S.doorHours),
      wallPrimer: div(wallPrimed, S.wallRate), ceilingPrimer: div(ceilPrimed, S.ceilingRate),
    };
    hours.total = sum(Object.values(hours));
    return {
      errors,
      out: {
        perimeter, gross, doorDed, windowDed, totalDed, net, ceilingArea, trim, doors: doorsToPaint, ceilCoats, wallCoats, wallPrimer, ceilPrimer,
        gallons: { wall: div(wallFinish, S.wallCoverage), ceiling: div(ceilFinish, S.ceilingCoverage), primer: div(add(wallPrimed, ceilPrimed), S.primerCoverage) },
        hours,
      },
    };
  }

  // ---- the job: rooms summed by column, gallons rounded up per paint type ---------------------------------------------------
  function job(rooms, settings) {
    const results = rooms.map((r) => room(r, settings));
    const bad = results.some((x) => !x.out);
    if (bad || !results.length) return { results, total: null };
    const outs = results.map((x) => x.out);
    const col = (f) => sum(outs.map(f));
    const gal = { wall: col((o) => o.gallons.wall), ceiling: col((o) => o.gallons.ceiling), primer: col((o) => o.gallons.primer) };
    const hours = {};
    for (const k of ["wall", "ceiling", "trim", "door", "wallPrimer", "ceilingPrimer", "total"]) hours[k] = col((o) => o.hours[k]);
    return {
      results,
      total: {
        perimeter: col((o) => o.perimeter), gross: col((o) => o.gross), doorDed: col((o) => o.doorDed), windowDed: col((o) => o.windowDed),
        totalDed: col((o) => o.totalDed), net: col((o) => o.net), ceilingArea: col((o) => o.ceilingArea), trim: col((o) => o.trim), doors: col((o) => o.doors),
        rawGallons: gal, buyGallons: { wall: ceilInt(gal.wall), ceiling: ceilInt(gal.ceiling), primer: ceilInt(gal.primer) }, hours,
      },
    };
  }

  // ---- quote lines: quantity times the contractor's own rate, each line to cents with a half cent rounded up ---------------------
  // Rates are dollars and cents. A surface with no rate is left off and reported, never priced with a made-up number.
  function lines(rooms, results, rates) {
    const out = [];
    const skipped = new Set();
    const coat = (n) => `${n.n} coat${n.n === 1n ? "" : "s"}`;
    const rate = (key) => rateOk(rates[key]);
    results.forEach((x, i) => {
      if (!x.out) return;
      const o = x.out;
      const who = (rooms[i].name || "").trim() || `Room ${i + 1}`;
      const add1 = (key, qty, desc, unit) => {
        if (isZero(qty)) return;
        const r = rate(key);
        if (!r) { skipped.add(key); return; }
        out.push({ desc, qty: exact(qty), unit, unitCost: trim(fixedExact(r, 2)), passThrough: true, example: false, cents: cents(qty, r) });
      };
      add1("wall", o.net, `${who}: walls, ${coat(o.wallCoats)}`, "sq ft");
      add1("ceiling", o.ceilingArea, `${who}: ceiling, ${coat(o.ceilCoats)}`, "sq ft");
      add1("trim", o.trim, `${who}: baseboard`, "ft");
      add1("door", o.doors, `${who}: doors, both sides and edges`, "ea");
    });
    return { lines: out, skipped: [...skipped], subtotalCents: out.reduce((t, l) => t + l.cents, 0) };
  }
  // A rate is dollars and cents (at most two decimals) and more than 0; anything else is null.
  function rateOk(text) {
    const v = dec(text);
    return v && !isZero(v) && 100n % v.d === 0n ? v : null;
  }
  const cents = (qty, rate) => { const c = mul(mul(qty, rate), frac(100n)); return Number((c.n * 2n + c.d) / (2n * c.d)); };

  const api = { rateOk, dec, exact, fixed, hours: (a) => fixed(a, 2), DEFAULTS, blankRoom, room, job, lines, cents, frac, ceilInt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RoomTakeoff = api;
})(globalThis);
