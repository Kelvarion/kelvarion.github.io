// A year paid up front against the same year billed monthly with churn. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const price = toCents(Math.min(num(v.price), 1e6)), customers = num(v.customers, 1e7);
    const pct = num(v.feePct, 50) / 100, fixed = toCents(Math.min(num(v.feeFixed), 100));
    const stay = 1 - num(v.churn, 100) / 100;
    let months = 0;
    for (let i = 0; i < 12; i++) months += stay ** i;
    const charge = price - price * pct - (price ? fixed : 0);
    const monthly = charge * months;
    const annualPrice = Math.round(price * 12 * (1 - num(v.discount, 100) / 100));
    const annual = annualPrice ? annualPrice - annualPrice * pct - fixed : 0;
    return {
      annualPrice, monthly: Math.round(monthly), annual: Math.round(annual),
      difference: Math.round((annual - monthly) * customers),
      breakEven: price ? (1 - (monthly + fixed) / ((1 - pct) * price * 12)) * 100 : null,
      dayAnnual: Math.round(annual * customers), dayMonthly: Math.round(charge * customers),
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.price)) return "Enter the monthly price.";
    return num(v.customers, 1e7) ? "" : "Enter the number of customers.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrepayMath = api;
})(globalThis);
