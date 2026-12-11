// Living in one unit and renting the rest. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const price = toCents(v.price);
    const down = Math.round((price * num(v.downPct, 100)) / 100);
    const loan = price - down;
    const r = num(v.rate, 30) / 1200, n = Math.round(num(v.years, 50) * 12);
    const payment = !n ? 0 : Math.round(r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n);
    const kept = 1 - num(v.vacancy, 100) / 100, reserve = num(v.reservePct, 100) / 100;
    const fixed = payment + Math.round(toCents(v.taxIns) / 12) + toCents(v.pmi) + toCents(v.utilities);
    const other = toCents(v.otherRent), mine = toCents(v.myUnit);
    const cost = fixed + Math.round(other * reserve);
    const income = Math.round(other * kept);
    const net = cost - income;
    const saving = toCents(v.myRent) - net;
    const moveOut = Math.round((other + mine) * kept) - fixed - Math.round((other + mine) * reserve);
    const cash = down + toCents(v.closing);
    return { payment, cost, income, net, saving, year: saving * 12, cash, moveOut, coc: cash ? ((moveOut * 12) / cash) * 100 : null };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.price)) return "Enter the purchase price.";
    if (!num(v.years, 50)) return "Enter the loan term.";
    return toCents(v.otherRent) ? "" : "Enter the rent from the other units.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HouseHackMath = api;
})(globalThis);
