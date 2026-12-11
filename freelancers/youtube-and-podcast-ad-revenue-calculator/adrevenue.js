// YouTube, podcast and flat sponsorship income for an average month. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const rpm = toCents(Math.min(num(v.rpm), 1000));
    const youtube = Math.round((num(v.views, 1e9) * rpm) / 1000);
    const sold = num(v.downloads, 1e8) * num(v.episodes, 1000) * num(v.slots, 20);
    const gross = (sold * toCents(Math.min(num(v.cpm), 1000)) * num(v.fill, 100)) / 100000;
    const podcast = Math.round((gross * (100 - num(v.cut, 100))) / 100 + 1e-7);
    const sponsorship = Math.round(num(v.sponsors, 1000) * toCents(v.fee));
    const revenue = youtube + podcast + sponsorship;
    const expenses = toCents(v.expenses), rate = num(v.tax, 100) / 100, goal = toCents(v.goal);
    const profit = revenue - expenses;
    const tax = Math.round(Math.max(profit, 0) * rate);
    // Views that would leave the wanted take-home with the other income unchanged.
    const viewsNeeded = goal && rpm && rate < 1
      ? Math.max(0, Math.ceil(((goal / (1 - rate) + expenses - podcast - sponsorship) * 1000) / rpm - 1e-7))
      : null;
    return { youtube, podcast, sponsorship, revenue, annual: revenue * 12, tax, net: profit - tax, quarter: tax * 3, viewsNeeded };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    const p = project(v);
    return p.revenue ? "" : "Enter YouTube views and RPM, podcast figures, or a sponsorship.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AdRevenueMath = api;
})(globalThis);
