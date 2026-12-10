// Short-term rental arithmetic. Money is integer cents; a year is 365 nights.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const SWING = 15;
  const typed = (value) => String(value ?? "").trim() !== "";
  const FIXED = ["housing", "utilities", "supplies", "reserve"];

  // One year at a given occupancy (percent).
  function year(v, occupancy) {
    const nights = (365 * occupancy) / 100;
    const turnovers = nights / num(v.stay, 365);
    const room = Math.round(toCents(v.nightly) * nights);
    const cleaningFees = Math.round(toCents(v.cleaningFee) * turnovers);
    const revenue = room + cleaningFees;
    const cleaning = Math.round(toCents(v.cleaningCost) * turnovers);
    const platform = Math.round((revenue * num(v.platform, 100)) / 100);
    // Managers are modeled on nightly revenue, not on the cleaning fee.
    const management = Math.round((room * num(v.management, 100)) / 100);
    const fixed = FIXED.reduce((sum, f) => sum + toCents(v[f]) * 12, 0);
    const costs = cleaning + platform + management + fixed;
    const cashFlow = revenue - costs;
    const invested = toCents(v.invested);
    return {
      occupancy, nights, turnovers, revenue, cleaning, platform, management, fixed, costs, cashFlow,
      cashOnCash: invested ? (cashFlow / invested) * 100 : null,
    };
  }

  // The occupancy where the year nets nothing. Null when no night makes money.
  function breakEven(v) {
    const stay = num(v.stay, 365);
    const p = num(v.platform, 100) / 100;
    const perNight = toCents(v.nightly) * (1 - p - num(v.management, 100) / 100)
      + (toCents(v.cleaningFee) * (1 - p) - toCents(v.cleaningCost)) / stay;
    const fixed = FIXED.reduce((sum, f) => sum + toCents(v[f]) * 12, 0);
    return perNight > 0 ? (fixed / (365 * perNight)) * 100 : null;
  }

  // Null until there is a nightly rate, an occupancy and a stay length.
  function calculate(v) {
    if (!num(v.nightly, 1e7) || !typed(v.occupancy) || !num(v.stay, 365)) return null;
    const base = num(v.occupancy, 100);
    const low = typed(v.low) ? num(v.low, 100) : Math.max(base - SWING, 0);
    const peak = typed(v.peak) ? num(v.peak, 100) : Math.min(base + SWING, 100);
    return { base: year(v, base), low: year(v, low), peak: year(v, peak), breakEven: breakEven(v) };
  }

  const api = { year, breakEven, calculate };
  if (node) module.exports = api;
  else root.StrMath = api;
})(globalThis);
