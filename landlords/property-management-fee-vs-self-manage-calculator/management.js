// A year with a property manager against a year of self-managing. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const share = (cents, pct) => Math.round((cents * pct) / 100 + 1e-7);

  function project(v) {
    const rent = toCents(v.rent);
    const units = Math.floor(num(v.units, 10000));
    const turnovers = num(v.turnovers, 10000);
    const value = toCents(Math.min(num(v.value), 10000));
    const collected = share(rent * units * 12, 100 - num(v.vacancy, 100));
    const monthlyFees = share(collected, num(v.feePct, 100));
    const leasing = share(Math.round(rent * turnovers), num(v.leasePct, 300))
      + Math.round(toCents(Math.min(num(v.renewalFee), 1e6)) * num(v.renewals, 10000));
    const fees = monthlyFees + leasing + toCents(v.otherFees);
    const keptHours = num(v.keptHours, 744) * 12;
    const ownHours = num(v.hours, 744) * 12 + num(v.turnHours, 1000) * turnovers;
    const manager = fees + Math.round(keptHours * value);
    const selfCosts = toCents(v.selfCosts);
    const self = Math.round(ownHours * value) + selfCosts;
    // The hours self-managing adds; the hourly value at which both totals match.
    const added = ownHours - keptHours;
    return {
      collected, monthlyFees, leasing, fees, manager, self,
      difference: manager - self,
      breakEven: added > 0 ? Math.round((fees - selfCosts) / added) : null,
      share: collected ? (fees / collected) * 100 : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.rent)) return "Enter the monthly rent.";
    if (!Math.floor(num(v.units, 10000))) return "Enter the number of units.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ManagementMath = api;
})(globalThis);
