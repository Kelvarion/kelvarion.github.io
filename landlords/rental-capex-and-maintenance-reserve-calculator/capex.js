// Big replacements spread into a monthly reserve. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const ITEMS = ["roof", "hvac", "water", "appliances", "floor", "paint", "extra"];

  function project(v) {
    const out = {};
    let capex = 0;
    for (const key of ITEMS) {
      const years = num(v[`${key}Life`], 100);
      out[key] = years ? Math.round(toCents(v[`${key}Cost`]) / (years * 12)) : 0;
      capex += out[key];
    }
    const rent = toCents(v.rent);
    const routineMonth = Math.round(toCents(v.routine) / 12);
    const total = capex + routineMonth;
    return {
      ...out, capex, routineMonth, total, year: total * 12,
      capexShare: rent ? (capex / rent) * 100 : null,
      totalShare: rent ? (total / rent) * 100 : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    // A cost without its years would silently count as nothing.
    if (ITEMS.some((key) => toCents(v[`${key}Cost`]) && !num(v[`${key}Life`], 100))) return "Enter the years for every item that has a cost.";
    return project(v).total ? "" : "Enter at least one replacement cost and its years, or routine maintenance.";
  }

  const api = { project, problem, ITEMS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CapexMath = api;
})(globalThis);
