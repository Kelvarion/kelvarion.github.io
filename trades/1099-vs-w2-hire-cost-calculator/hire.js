// W-2 employee loaded cost against a 1099 subcontractor rate. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const SS_PCT = 6.2; // employer Social Security share, IRS Tax Topic 751
  const SS_BASE = 18450000; // 2026 Social Security wage base in cents, IRS Publication 15
  const FUTA_BASE = 700000; // first $7,000 of wages, IRS Tax Topic 759

  const pct = (cents, rate) => Math.round((cents * num(rate, 100)) / 100 + 1e-7);

  // Hours over 40 in a worked week are paid at time and a half. A paid day off is one fifth of
  // a week, never more than 8 hours, and earns no overtime.
  function hireCost(v) {
    const wage = toCents(v.wage);
    const week = num(v.hours, 100);
    const daysOff = num(v.daysOff, 260);
    const weeksWorked = 52 - daysOff / 5;
    const worked = week * weeksWorked;
    if (!wage || !worked || worked <= 0) return null;

    const regular = Math.min(week, 40) * 52;
    const overtime = Math.max(0, week - 40) * weeksWorked;
    const wages = Math.round(wage * (regular + overtime * 1.5) + 1e-7);

    // Social Security stops at the wage base; the rest of the FICA percentage does not.
    const fica = pct(wages, v.ficaPct) - pct(Math.max(0, wages - SS_BASE), Math.min(num(v.ficaPct, 100), SS_PCT));
    const futa = pct(Math.min(wages, FUTA_BASE), v.futaPct);
    const sutaBase = toCents(v.sutaBase);
    const suta = pct(sutaBase ? Math.min(wages, sutaBase) : wages, v.sutaPct);
    const comp = pct(wages, v.compPct);
    const overhead = toCents(v.monthly) * 12;
    const annual = wages + fica + futa + suta + comp + overhead;
    const loaded = Math.round(annual / worked + 1e-7);

    const subRate = toCents(v.subRate);
    const subAnnual = Math.round(subRate * worked + 1e-7);
    return {
      wage,
      workedHours: worked,
      overtimeHours: overtime,
      wages,
      daysOffPay: Math.round(wage * (Math.min(week, 40) / 5) * daysOff + 1e-7),
      fica,
      futa,
      suta,
      comp,
      overhead,
      annual,
      loaded,
      multiplier: loaded / wage,
      breakEven: loaded,
      subRate,
      subAnnual,
      // Above zero: the subcontractor costs this much more a year than the employee.
      difference: subRate ? subAnnual - annual : 0,
    };
  }

  const api = { hireCost, SS_BASE, FUTA_BASE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HireMath = api;
})(globalThis);
