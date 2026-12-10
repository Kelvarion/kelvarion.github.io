// Rough 2026 US federal estimate for a freelancer. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // IRS figures for tax year 2026, read 2026-12-10. Whole dollars.
  const SS_BASE = 184500; // Social Security wage base
  const STATUS = {
    // standard deduction, Additional Medicare threshold, bracket floors
    single: { deduction: 16100, extra: 200000, floors: [0, 12400, 50400, 105700, 201775, 256225, 640600] },
    joint: { deduction: 32200, extra: 250000, floors: [0, 24800, 100800, 211400, 403550, 512450, 768700] },
    head: { deduction: 24150, extra: 200000, floors: [0, 17700, 67450, 105700, 201750, 256200, 640600] },
  };
  const RATES = [10, 12, 22, 24, 32, 35, 37];
  // The four 2026 estimated tax due dates.
  const DUE = ["2026-04-15", "2026-06-15", "2026-09-15", "2027-01-15"];

  const round = (x) => Math.round(x + 1e-7);

  // Federal income tax in cents on taxable income in cents.
  function incomeTax(taxable, status) {
    const floors = STATUS[status].floors.map((f) => f * 100);
    let tax = 0;
    for (let i = 0; i < floors.length; i++) {
      const top = i + 1 < floors.length ? floors[i + 1] : Infinity;
      if (taxable > floors[i]) tax += ((Math.min(taxable, top) - floors[i]) * RATES[i]) / 100;
    }
    return round(tax);
  }

  function estimate(v, today) {
    const status = STATUS[v.status] ? v.status : "single";
    const rule = STATUS[status];
    const gross = toCents(v.gross);
    const profit = Math.max(0, gross - toCents(v.expenses));
    if (!gross) return null;
    const wages = toCents(v.wages);
    // Only a joint return counts a spouse's wages.
    const spouse = status === "joint" ? toCents(v.spouse) : 0;

    let base = round(profit * 0.9235);
    if (base < 40000) base = 0; // under $400 there is no self-employment tax
    const ss = round((Math.min(base, Math.max(0, SS_BASE * 100 - wages)) * 124) / 1000);
    const medicare = round((base * 29) / 1000);
    const se = ss + medicare;
    // The wages use up the threshold first.
    const additional = round((Math.max(0, base - Math.max(0, rule.extra * 100 - wages - spouse)) * 9) / 1000);
    const half = round(se / 2);

    // Income tax the freelance profit adds on top of any wages, whose tax is assumed withheld.
    const deduction = rule.deduction * 100;
    const withoutWork = incomeTax(Math.max(0, wages + spouse - deduction), status);
    const taxable = Math.max(0, wages + spouse + profit - half - deduction);
    const federal = incomeTax(taxable, status) - withoutWork;
    const state = round((profit * num(v.statePct, 100)) / 100);

    const total = se + additional + federal + state;
    const paid = toCents(v.paid);
    const remaining = Math.max(0, total - paid);
    const left = DUE.filter((d) => d >= today);
    return {
      gross, profit, base, ss, medicare, se, additional, half, taxable, federal, state, total, paid, remaining,
      over: Math.max(0, paid - total),
      // Of every payment received, rounded up to a tenth of a percent.
      setAsidePct: Math.ceil((total * 1000) / gross - 1e-7) / 10,
      quarter: Math.ceil(total / 4),
      due: left,
      perDate: left.length ? Math.ceil(remaining / left.length) : remaining,
    };
  }

  const api = { estimate, incomeTax, DUE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SetAsideMath = api;
})(globalThis);
