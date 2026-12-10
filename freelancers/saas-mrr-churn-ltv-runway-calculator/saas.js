// Subscription arithmetic for a small software business. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const HORIZON = 120;

  // Each month some of last month's revenue is lost, then the new revenue is added.
  // The month's gross profit, less spending, goes into or out of cash.
  function project(v) {
    const start = toCents(v.mrr);
    const added = toCents(v.newMrr);
    const churn = num(v.churn, 100) / 100;
    const margin = num(v.margin, 100) / 100;
    const arpu = toCents(v.arpu);
    const cac = toCents(v.cac);
    const burn = toCents(v.burn);
    const cash = toCents(v.cash);
    const next = (mrr) => Math.round(mrr * (1 - churn) + added);
    const lost = Math.round(start * churn);

    let mrr = start;
    for (let month = 1; month <= 12; month++) mrr = next(mrr);
    const ltv = arpu && margin && churn ? Math.round((arpu * margin) / churn) : null;

    // status: "profitable" (covers spending today), "breakeven" (gets there with cash to spare),
    // "out" (cash runs out first), "never" (still spending after ten years, cash not gone)
    let status = Math.round(start * margin) >= burn ? "profitable" : "never";
    let months = null;
    let breakEven = null;
    let left = cash;
    let now = start;
    for (let month = 1; status === "never" && month <= HORIZON; month++) {
      now = next(now);
      const net = Math.round(now * margin) - burn;
      if (net >= 0) {
        status = "breakeven";
        breakEven = month;
      } else if (left + net < 0) {
        status = "out";
        months = month - 1 + left / -net;
      } else left += net;
    }
    return { start, added, lost, netNew: added - lost, year: mrr, ltv, ratio: ltv !== null && cac ? ltv / cac : null, status, months, breakEven };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.mrr) && !toCents(v.newMrr)) return "Enter your monthly recurring revenue, or the new revenue you expect each month.";
    if (!num(v.margin, 100)) return "Enter your gross margin.";
    return "";
  }

  const api = { project, problem, HORIZON };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SaasMath = api;
})(globalThis);
