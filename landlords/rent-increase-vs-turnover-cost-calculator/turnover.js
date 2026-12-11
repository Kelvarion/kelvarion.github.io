// A rent increase against the cost of one move-out. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const rent = toCents(v.rent);
    const typed = String(v.increase ?? "").trim() !== "";
    const increase = typed ? toCents(v.increase) : Math.round((rent * num(v.increasePct, 1000)) / 100 + 1e-7);
    const emptyMonths = (num(v.weeks, 52) * 12) / 52;
    const lost = Math.round(rent * emptyMonths);
    const cost = lost + toCents(v.makeReady) + toCents(v.leasing);
    const gain = increase * 12;
    // The next tenant pays the new rent for what is left of the year.
    const leaveYear = Math.round(increase * (12 - emptyMonths)) - cost;
    const chance = num(v.chance, 100) / 100;
    const swing = gain - leaveYear;
    return {
      increase, newRent: rent + increase, gain, lost, cost, leaveYear,
      months: increase ? Math.ceil(cost / increase - 1e-9) : null,
      expected: Math.round(gain * (1 - chance) + leaveYear * chance),
      // Where staying and leaving, weighted, come to nothing.
      evenChance: swing > 0 ? Math.min((gain / swing) * 100, 100) : gain ? 100 : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.rent)) return "Enter the current monthly rent.";
    if (!project(v).increase) return "Enter an increase in dollars or percent.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TurnoverMath = api;
})(globalThis);
