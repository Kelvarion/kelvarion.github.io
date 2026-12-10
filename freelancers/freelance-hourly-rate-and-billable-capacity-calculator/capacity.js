// Hourly rate from target take-home and billable capacity. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const COMPARE = [50, 65, 80]; // billable utilization, %
  // Up to the cent, so that billing the result never falls short.
  const up = (x) => Math.ceil(x - 1e-7);

  // Returns null until there is a take-home, some billable time and a tax rate under 100%.
  function capacity(v) {
    const takeHome = toCents(v.takeHome);
    const overhead = toCents(v.overhead);
    const taxPct = num(v.taxPct, 100);
    const weeks = 52 - num(v.weeksOff, 52);
    const perWeek = num(v.hoursWeek, 168);
    const utilization = num(v.utilization, 100);
    const retainerHours = num(v.retainerHours, 744);
    const worked = perWeek * weeks;
    const hours = (worked * utilization) / 100;
    if (!takeHome || !hours || taxPct >= 100) return null;
    const profit = up(takeHome / (1 - taxPct / 100));
    const revenue = profit + overhead;
    const rate = (h) => up(revenue / h);
    const hourly = rate(hours);
    return {
      takeHome, overhead, taxPct, weeks, perWeek, utilization, retainerHours, worked, hours,
      tax: profit - takeHome, profit, revenue, hourly,
      half: hourly * 4, day: hourly * 8,
      retainer: Math.round(hourly * retainerHours),
      month: up(revenue / 12),
      compare: COMPARE.map((pct) => {
        const h = (worked * pct) / 100;
        return { pct, hours: h, hourly: rate(h), day: rate(h) * 8 };
      }),
    };
  }

  const api = { capacity };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CapacityMath = api;
})(globalThis);
