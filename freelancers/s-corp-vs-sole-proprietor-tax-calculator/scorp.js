// 2026 federal self-employment tax against S corporation payroll tax (irs.gov, read 2026-12-10). Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const SS_BASE = 18450000; // Social Security wage base
  const EXTRA = 20000000; // additional Medicare threshold, single filer

  const pct = (cents, perMille) => Math.round((cents * perMille) / 1000 + 1e-7);

  function project(v) {
    const profit = toCents(v.profit), salary = toCents(v.salary), admin = toCents(v.admin), wages = toCents(v.wages);
    const ssRoom = Math.max(0, SS_BASE - wages), extraRoom = Math.max(0, EXTRA - wages);

    let base = pct(profit, 923.5);
    if (base < 40000) base = 0;
    const seTax = pct(Math.min(base, ssRoom), 124) + pct(base, 29) + pct(Math.max(0, base - extraRoom), 9);
    // Half of the 12.4% and 2.9% parts is deductible; the additional 0.9% is not.
    const half = Math.round((pct(Math.min(base, ssRoom), 124) + pct(base, 29)) / 2);

    const employer = pct(Math.min(salary, SS_BASE), 62) + pct(salary, 14.5);
    // Withholding above the base from two jobs comes back on the return.
    const employee = pct(Math.min(salary, ssRoom), 62) + pct(salary, 14.5) + pct(Math.max(0, salary - extraRoom), 9);
    const payroll = employer + employee;

    // Positive when the S corp leaves more income to be taxed.
    const incomeTax = Math.round(((half - employer - admin) * num(v.taxRate, 37)) / 100);
    const taxSaved = seTax - payroll;
    return {
      seTax, payroll, employer, distribution: profit - salary - employer - admin,
      taxSaved, admin, incomeTax, saving: taxSaved - admin - incomeTax,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.profit)) return "Enter your business profit.";
    if (!toCents(v.salary)) return "Enter a reasonable salary.";
    return project(v).distribution < 0 ? "The salary, payroll tax and extra cost are more than the profit." : "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SCorpMath = api;
})(globalThis);
