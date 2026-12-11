// A rental you own: the cash a sale would free against what keeping it earns. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const value = toCents(v.value);
    const net = value - Math.round((value * num(v.sellPct, 100)) / 100) - toCents(v.balance) - toCents(v.saleTax);
    const cashflow = Math.round(toCents(v.rent) * 12 * (1 - num(v.vacancy, 100) / 100)) - toCents(v.costs) - toCents(v.payment) * 12;
    const principal = toCents(v.principal);
    const gain = cashflow + principal + Math.round((value * num(v.growth, 100)) / 100);
    const alt = num(v.alt, 100);
    const elsewhere = Math.round((Math.max(net, 0) * alt) / 100);
    const invested = toCents(v.invested);
    const of = (amount, base) => (base > 0 ? (amount / base) * 100 : null);
    return {
      net, cashflow, gain, elsewhere, difference: gain - elsewhere,
      coc: of(cashflow, invested), roe: of(gain, net), cashRoe: of(cashflow, net),
      // The yearly growth at which keeping matches the other return; zero if it already does without any.
      needed: value ? Math.max(0, ((elsewhere - cashflow - principal) / value) * 100) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.value)) return "Enter what the property would sell for.";
    return toCents(v.rent) ? "" : "Enter the monthly rent.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KeepMath = api;
})(globalThis);
