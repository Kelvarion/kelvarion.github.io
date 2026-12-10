// Flat rate against time and materials for one job. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // Returns { problem } until there is enough to work with.
  function flatRate(v) {
    const parts = toCents(v.parts);
    const hours = num(v.hours, 1000);
    const cost = toCents(v.techCost);
    const rate = toCents(v.rate);
    const overhead = toCents(v.overhead);
    const trip = toCents(v.trip);
    const margin = num(v.margin, 100);
    if (!hours) return { problem: "Enter the hours you expect the job to take." };
    if (!cost) return { problem: "Enter what an hour of tech time costs you." };
    if (!rate) return { problem: "Enter the hourly rate you bill on time and materials." };
    if (margin >= 100) return { problem: "Target margin must be under 100%." };

    const partsPrice = Math.round(parts * (1 + num(v.markup, 1000) / 100) + 1e-7);
    const jobCost = (h) => parts + Math.round(cost * h + 1e-7) + overhead;
    // Rounded up to the cent so that the target margin is met at the expected hours.
    const flat = Math.ceil(jobCost(hours) / (1 - margin / 100) - 1e-7);
    const outcome = (price, h) => {
      const profit = price - jobCost(h);
      return { price, profit, margin: price ? (profit / price) * 100 : null, perHour: Math.round((price - parts - overhead) / h) };
    };
    // A blank fast or overrun figure is the expected figure.
    const cases = [["Fast", num(v.fast, 1000) || hours], ["Expected", hours], ["Overrun", num(v.over, 1000) || hours]]
      .map(([name, h]) => ({ name, hours: h, cost: jobCost(h), flat: outcome(flat, h), tm: outcome(partsPrice + Math.round(rate * h + 1e-7) + trip, h) }));
    return {
      flat, partsPrice, cases,
      tmExpected: cases[1].tm.price,
      // Hours at which the flat price stops covering the job's cost.
      breakEvenHours: Math.max(0, (flat - parts - overhead) / cost),
      // Hours at which time and materials bills the same as the flat price.
      sameBillHours: Math.max(0, (flat - partsPrice - trip) / rate),
    };
  }

  const api = { flatRate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FlatRateMath = api;
})(globalThis);
