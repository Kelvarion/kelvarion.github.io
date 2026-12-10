// Arithmetic for the change order and calculator pages. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // A credit line takes work off the contract, so it counts against the total.
  function changeTotals(lines, original) {
    const priced = lines.map((line) => {
      const size = Math.round(num(line.qty, 1e5) * toCents(line.price) + 1e-7);
      return { ...line, amount: line.credit && size ? -size : size };
    });
    const change = priced.reduce((sum, l) => sum + l.amount, 0);
    const before = toCents(original);
    return { lines: priced, change, original: before, revised: before ? before + change : 0 };
  }

  function markUp(cost, markupPct) {
    const base = toCents(cost);
    const price = Math.round(base * (1 + num(markupPct, 1000) / 100) + 1e-7);
    return { price, profit: price - base, marginPct: price ? ((price - base) / price) * 100 : 0 };
  }

  // The markup that leaves a given margin. A margin of 100% or more has no answer.
  function markupForMargin(marginPct) {
    const m = num(marginPct, 1000);
    return m < 100 ? (m / (100 - m)) * 100 : null;
  }

  // What an hour of work has to be billed at to pay the worker, the overhead and the profit.
  function hourlyRate(v) {
    const wage = toCents(v.wage);
    const billable = num(v.billableHours, 1e5);
    const paid = num(v.paidHours, 1e5);
    const margin = num(v.margin, 1000);
    if (!wage || !billable || !paid || billable > paid || margin >= 100) return null;
    const burdened = wage * (1 + (num(v.taxPct, 500) + num(v.compPct, 500)) / 100) + toCents(v.benefits);
    const labor = (burdened * paid) / billable;
    const overhead = toCents(v.overhead) / billable;
    const breakEven = labor + overhead;
    return {
      burdened: Math.round(burdened),
      labor: Math.round(labor),
      overhead: Math.round(overhead),
      breakEven: Math.round(breakEven),
      rate: Math.ceil(breakEven / (1 - margin / 100) - 1e-7),
    };
  }

  const api = { changeTotals, markUp, markupForMargin, hourlyRate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TradeMath = api;
})(globalThis);
