// Arithmetic for the change order and calculator pages. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // A credit line takes work off the contract, so it counts against the total.
  // Optional: markup built into each line, tax on this change, and the net of earlier change orders.
  function changeTotals(lines, original, opts = {}) {
    const factor = 1 + num(opts.markup, 1000) / 100;
    const priced = lines.map((line) => {
      // A quantity over the limit counts as nothing, and its box is marked.
      const qty = num(line.qty) > 1e5 ? 0 : num(line.qty);
      // Rounded once, after the markup: 1,000 at $0.385 is $385.00, and 1 at $0.004 plus 50% is $0.01.
      const size = Math.round(qty * num(line.price) * 100 * factor + 1e-7);
      return { ...line, amount: line.credit && size ? -size : size };
    });
    const sum = (list) => list.reduce((total, l) => total + l.amount, 0);
    const subtotal = sum(priced);
    const taxable = opts.taxOn === "materials" ? sum(priced.filter((l) => l.kind === "materials")) : subtotal;
    const tax = Math.round((taxable * num(opts.taxPct, 100)) / 100) || 0;
    const change = subtotal + tax;
    const before = toCents(original);
    // Earlier changes can add up to a credit, so a leading minus counts.
    const text = String(opts.prior ?? "").trim();
    const prior = (text.startsWith("-") ? -toCents(text.slice(1)) : toCents(text)) || 0;
    return {
      lines: priced, subtotal, tax, change, original: before, prior,
      current: before ? before + prior : 0, revised: before ? before + prior + change : 0,
    };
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

  // Typical cubic feet of mixed concrete from one bag, by bag weight in pounds.
  const BAG_YIELD = { 80: 0.6, 60: 0.45, 40: 0.3 };

  // Volume for a slab (feet, feet, inches), a footing or wall (feet, inches, inches)
  // or round holes and columns (inches, inches, count), with waste added.
  function concrete(shape, v) {
    const size = (x) => num(x, 1e5);
    let net = 0;
    if (shape === "slab") net = (size(v.length) * size(v.width) * size(v.thick)) / 12;
    else if (shape === "footing") net = (size(v.length) * size(v.width) * size(v.thick)) / 144;
    else if (shape === "round") net = (Math.PI * (size(v.diameter) / 24) ** 2 * size(v.depth) * Math.floor(size(v.count))) / 12;
    const feet = net * (1 + num(v.waste, 100) / 100);
    const up = (x) => Math.ceil(x - 1e-7);
    return {
      feet,
      yards: feet / 27,
      // Ready mix is usually ordered in quarter yards.
      orderYards: up((feet / 27) * 4) / 4,
      bags: Object.fromEntries(Object.entries(BAG_YIELD).map(([lb, each]) => [lb, up(feet / each)])),
    };
  }

  // Ready mix, other costs and labor, then markup on all of it.
  function concreteJob(orderYards, v) {
    const mix = Math.round(orderYards * toCents(v.yardPrice) + 1e-7);
    const cost = mix + toCents(v.other) + toCents(v.labor);
    const price = Math.round(cost * (1 + num(v.markup, 1000) / 100) + 1e-7);
    return { mix, cost, price, profit: price - cost };
  }

  const api = { changeTotals, markUp, markupForMargin, hourlyRate, concrete, concreteJob };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TradeMath = api;
})(globalThis);
