// One product sold direct and sold wholesale, with the cash a production run needs. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const money = (v) => toCents(Math.min(num(v), 1e5));

  function project(v) {
    const cost = money(v.cost), price = money(v.price), wholesale = money(v.wholesale);
    const moq = Math.floor(num(v.moq, 1e6));
    const setup = toCents(v.setup);
    // What one sale brings in once the costs of making that sale are paid.
    const retailIn = price - Math.round((price * num(v.retailPct, 100)) / 100) - money(v.retailShip) - money(v.retailAds);
    const wholesaleIn = wholesale - Math.round((wholesale * num(v.wholesalePct, 100)) / 100) - money(v.wholesaleShip);
    const retailEach = retailIn - cost, wholesaleEach = wholesaleIn - cost;
    const cash = moq * cost + setup;
    return {
      moq, retailEach, wholesaleEach, cash,
      retailMargin: price ? (retailEach / price) * 100 : null,
      wholesaleMargin: wholesale ? (wholesaleEach / wholesale) * 100 : null,
      retailRun: retailEach * moq,
      wholesaleRun: wholesaleEach * moq - setup,
      // Direct selling carries no one-off wholesale costs.
      retailEven: retailIn > 0 ? Math.ceil((moq * cost) / retailIn - 1e-9) : null,
      wholesaleEven: wholesaleIn > 0 ? Math.ceil(cash / wholesaleIn - 1e-9) : null,
      ratio: retailEach > 0 && wholesaleEach > 0 ? Math.ceil(retailEach / wholesaleEach - 1e-9) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!money(v.cost)) return "Enter your unit cost.";
    if (!Math.floor(num(v.moq, 1e6))) return "Enter the units in one run.";
    if (!money(v.price) || !money(v.wholesale)) return "Enter both a retail and a wholesale price.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WholesaleMath = api;
})(globalThis);
