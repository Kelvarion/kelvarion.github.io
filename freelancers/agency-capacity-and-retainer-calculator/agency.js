// Capacity and profit arithmetic for a retainer agency. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const WEEKS_PER_MONTH = 52 / 12;

  function project(v) {
    const hours = num(v.hours, 1e5) * WEEKS_PER_MONTH;
    const capacity = (hours * num(v.target, 100)) / 100;
    const clients = Math.floor(num(v.clients, 1e4));
    const each = num(v.each, 1e4);
    const retainer = toCents(v.retainer);
    const committed = clients * each;
    const costs = toCents(v.team) + toCents(v.overhead);
    const revenue = clients * retainer;
    const net = revenue - costs;
    const most = each ? Math.floor(capacity / each + 1e-7) : null;
    return {
      hours, capacity, committed, revenue, net,
      gross: revenue - toCents(v.team),
      utilization: hours ? (committed / hours) * 100 : null,
      most,
      open: most === null ? null : Math.max(most - clients, 0),
      over: Math.max(committed - capacity, 0),
      margin: revenue ? (net / revenue) * 100 : null,
      effective: committed ? Math.round(revenue / committed) : null,
      breakEven: retainer ? Math.ceil(costs / retainer - 1e-9) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!num(v.hours, 1e5)) return "Enter your team's billable hours per week.";
    if (!num(v.target, 100)) return "Enter a utilization target above 0%.";
    if (!num(v.each, 1e4)) return "Enter the delivery hours a client takes each month.";
    if (!toCents(v.retainer)) return "Enter your average monthly retainer.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AgencyMath = api;
})(globalThis);
