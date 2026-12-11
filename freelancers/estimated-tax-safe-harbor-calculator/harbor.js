// 2026 federal estimated tax safe harbor (IRS Publication 505, read 2026-12-10). Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const cur = toCents(v.curTax), priorTax = toCents(v.priorTax);
    const limit = num(v.mfs, 1) === 1 ? 7500000 : 15000000;
    const priorPct = toCents(v.priorAgi) > limit ? 110 : 100;
    const current = Math.ceil((cur * 90) / 100);
    const prior = priorTax ? Math.ceil((priorTax * priorPct) / 100) : null;
    const withheld = toCents(v.withheld);
    const small = cur - withheld < 100000;
    const required = small ? 0 : prior === null ? current : Math.min(current, prior);
    const installment = Math.ceil(required / 4);
    const paid = ["q1", "q2", "q3", "q4"].map((k) => toCents(v[k]));
    // Short at date k: the share of the requirement due by then, less even withholding and payments made.
    const short = (k) => Math.max(0, Math.ceil((required * k) / 4) - Math.round((withheld * k) / 4) - paid.slice(0, k).reduce((a, b) => a + b, 0));
    const all = paid.reduce((a, b) => a + b, 0);
    const next = Math.max(0, required - withheld - all);
    return {
      current, prior, priorPct, required, installment, small: small ? 1 : 0,
      short1: short(1), short2: short(2), short3: short(3), next,
      balance: Math.max(0, cur - withheld - all - next),
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    return toCents(v.curTax) ? "" : "Enter your expected total tax for 2026.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HarborMath = api;
})(globalThis);
