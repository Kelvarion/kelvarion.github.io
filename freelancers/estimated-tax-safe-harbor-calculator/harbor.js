// 2026 federal estimated tax safe harbor (IRS Publication 505, read 2026-12-10). Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num, unread, over } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // A typed 0 is a year without tax. An empty box is no figure, and the page asks why.
  const zeroTax = (v) => String(v.priorTax ?? "").trim() !== "" && !unread(v.priorTax) && !over(v.priorTax) && toCents(v.priorTax) === 0;
  const empty = (v) => String(v.priorTax ?? "").trim() === "";
  // Publication 505: no tax liability for 2025 means a total tax of zero, or no return that had to be filed.
  const noTax = (v) => zeroTax(v) || (empty(v) && v.noReturn === "1");

  function project(v) {
    const cur = toCents(v.curTax), priorTax = toCents(v.priorTax);
    const limit = num(v.mfs, 1) === 1 ? 7500000 : 15000000;
    const priorPct = toCents(v.priorAgi) > limit ? 110 : 100;
    const current = Math.ceil((cur * 90) / 100);
    // No tax for a full 2025, citizen or resident all year: nothing is required for 2026 (Publication 505).
    const exempt = noTax(v) && v.fullYear === "1";
    const prior = exempt ? 0 : priorTax ? Math.ceil((priorTax * priorPct) / 100) : null;
    const withheld = toCents(v.withheld);
    const small = cur - withheld < 100000;
    const required = small || exempt ? 0 : prior === null ? current : Math.min(current, prior);
    const installment = Math.ceil(required / 4);
    const paid = ["q1", "q2", "q3", "q4"].map((k) => toCents(v[k]));
    // Short at date k: the share of the requirement due by then, less even withholding and payments made.
    const short = (k) => Math.max(0, Math.ceil((required * k) / 4) - Math.round((withheld * k) / 4) - paid.slice(0, k).reduce((a, b) => a + b, 0));
    const all = paid.reduce((a, b) => a + b, 0);
    const next = Math.max(0, required - withheld - all);
    return {
      current, prior, priorPct, required, installment, small: small ? 1 : 0, exempt: exempt ? 1 : 0,
      short1: short(1), short2: short(2), short3: short(3), next,
      balance: Math.max(0, cur - withheld - all - next),
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.curTax)) return "Enter your expected total tax for 2026.";
    if (empty(v) && !["1", "2"].includes(v.noReturn)) return "There is no 2025 tax in the first box. Answer the question next to it: why is there no 2025 figure?";
    return noTax(v) && !["1", "2"].includes(v.fullYear) ? (zeroTax(v) ? "Your 2025 tax was zero" : "You had no 2025 tax") + ". Say under the 2025 tax whether you were a US citizen or resident all year and the tax year covered 12 months. If so, nothing is required for 2026." : "";
  }

  const api = { project, problem, zeroTax, noTax, empty };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HarborMath = api;
})(globalThis);
