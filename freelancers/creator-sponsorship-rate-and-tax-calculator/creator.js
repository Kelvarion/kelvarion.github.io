// Sponsorship pricing and set-aside arithmetic for creators. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const SPREAD = 0.25; // the low and high rates are the target CPM less and plus a quarter

  function project(v) {
    const views = num(v.views, 1e8);
    const cpm = Math.min(toCents(v.cpm), 1e6);
    const uplift = 1 + (num(v.usage, 1000) + num(v.exclusivity, 1000)) / 100;
    const extras = toCents(v.extras);
    const feeShare = num(v.fee, 100) / 100;
    const taxShare = num(v.tax, 100) / 100;
    const rate = (factor) => Math.round((views * cpm * factor * uplift) / 1000 + 1e-7) + extras;
    const target = rate(1);

    // The manager's share comes off sponsorships only, and tax is set aside on what is left.
    const dealFee = Math.round(target * feeShare);
    const dealTax = Math.round((target - dealFee) * taxShare);
    const deals = num(v.deals, 1000);
    const sponsored = Math.round(target * deals);
    const gross = sponsored + toCents(v.other);
    const fees = Math.round(sponsored * feeShare);
    const expenses = toCents(v.expenses);
    const profit = gross - fees - expenses;
    const tax = Math.round(Math.max(profit, 0) * taxShare);
    return {
      low: rate(1 - SPREAD), target, high: rate(1 + SPREAD),
      dealFee, dealTax, dealNet: target - dealFee - dealTax,
      gross, fees, expenses, profit, tax, net: profit - tax, quarter: tax * 3,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!num(v.views, 1e8)) return "Enter your average views or opens.";
    if (!toCents(v.cpm)) return "Enter your target CPM.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CreatorMath = api;
})(globalThis);
