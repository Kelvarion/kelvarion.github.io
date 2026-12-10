// Freelance rate and set-aside arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // The three percentages are the user's own set-aside figures, applied to profit
  // (income less business expenses). This is not a tax calculation.
  // Returns null until there is a take-home, working time and a total under 100%.
  function target(v) {
    const takeHome = toCents(v.takeHome);
    const expenses = toCents(v.expenses);
    const perWeek = num(v.hoursWeek, 168);
    const weeks = 52 - num(v.vacationWeeks, 52);
    const taxPct = num(v.federalPct, 100) + num(v.statePct, 100) + num(v.sePct, 100);
    const hours = perWeek * weeks;
    if (!takeHome || !hours || taxPct >= 100) return null;
    const profit = Math.round(takeHome / (1 - taxPct / 100));
    const revenue = profit + expenses;
    // Round the rate up to the cent so that billing it never falls short.
    const hourly = Math.ceil(revenue / hours);
    const taxYear = profit - takeHome;
    return { takeHome, expenses, taxPct, weeks, hours, profit, revenue, hourly, day: Math.round(hourly * num(v.dayHours, 24)), taxYear, taxQuarter: Math.ceil(taxYear / 4) };
  }

  // What a fixed fee really paid per hour. hourly is the target rate, or null.
  function project(v, hourly) {
    const price = toCents(v.price);
    const hours = num(v.projectHours, 100000);
    if (!price || !hours) return null;
    const costs = toCents(v.costs);
    const effective = Math.round((price - costs) / hours);
    const needed = hourly ? Math.round(hourly * hours) + costs : null;
    return { price, costs, hours, effective, needed, gap: needed === null ? null : price - needed, ofTarget: hourly ? (effective / hourly) * 100 : null };
  }

  const api = { target, project };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FreelanceMath = api;
})(globalThis);
