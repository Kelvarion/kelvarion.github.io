// Session pricing and set-aside arithmetic for coaches, tutors and consultants. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function read(v) {
    return {
      sessions: num(v.sessions, 200),
      weeks: num(v.weeks, 52),
      price: Math.min(toCents(v.price), 1e7),
      discount: num(v.discount, 100) / 100,
      length: num(v.length, 1440),
      prep: num(v.prep, 1440),
      overhead: toCents(v.overhead),
      tax: num(v.tax, 100) / 100,
      goal: toCents(v.goal),
    };
  }

  function project(v) {
    const x = read(v);
    const each = Math.round(x.price * (1 - x.discount) + 1e-7);
    const annual = Math.round(x.sessions * x.weeks * each);
    const monthly = Math.round(annual / 12);
    const profit = monthly - x.overhead;
    const tax = Math.round(Math.max(profit, 0) * x.tax);
    const hours = (x.sessions * x.weeks * (x.length + x.prep)) / 60;
    // Sessions a week that leave the goal after tax and overhead; null if no number of sessions would.
    const perSession = x.weeks * each;
    const needed = x.goal && perSession && x.tax < 1 ? Math.ceil(((x.goal / (1 - x.tax) + x.overhead) * 12) / perSession - 1e-9) : null;
    return {
      each, annual, monthly, tax, needed,
      net: profit - tax,
      quarter: tax * 3,
      effective: hours ? Math.round((annual - x.overhead * 12) / hours) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    const x = read(v);
    if (!x.sessions) return "Enter the sessions you bill in a typical week.";
    if (!x.weeks) return "Enter the weeks you work in a year.";
    if (!x.price) return "Enter your session price.";
    if (!x.length) return "Enter how long a session lasts.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CoachingMath = api;
})(globalThis);
