// One product sold direct and sold wholesale, with the cash a production run needs. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const money = (v) => toCents(Math.min(num(v), 1e5));
  // Cents, with any part of a cent kept: it is rounded once, after the unit cost is multiplied.
  const exact = (value) => Math.round(num(value) * 1e8) / 1e6;
  const round = (x) => Math.sign(x) * Math.round(Math.abs(x) + 1e-7);

  function project(v) {
    const cost = exact(v.cost), price = money(v.price), wholesale = money(v.wholesale);
    const moq = Math.floor(num(v.moq, 1e6));
    const setup = toCents(v.setup);
    // What one sale brings in once the costs of making that sale are paid.
    const retailIn = price - Math.round((price * num(v.retailPct, 100)) / 100 + 1e-7) - money(v.retailShip) - money(v.retailAds);
    const wholesaleIn = wholesale - Math.round((wholesale * num(v.wholesalePct, 100)) / 100 + 1e-7) - money(v.wholesaleShip);
    const retailEach = retailIn - cost, wholesaleEach = wholesaleIn - cost;
    const goods = round(moq * cost), cash = goods + setup;
    return {
      moq, retailEach: round(retailEach), wholesaleEach: round(wholesaleEach), cash,
      retailMargin: price ? (retailEach / price) * 100 : null,
      wholesaleMargin: wholesale ? (wholesaleEach / wholesale) * 100 : null,
      retailRun: retailIn * moq - goods,
      wholesaleRun: wholesaleIn * moq - cash,
      // Direct selling carries no one-off wholesale costs.
      retailEven: retailIn > 0 ? Math.ceil(goods / retailIn - 1e-9) : null,
      wholesaleEven: wholesaleIn > 0 ? Math.ceil(cash / wholesaleIn - 1e-9) : null,
      ratio: retailEach > 0 && wholesaleEach > 0 ? Math.ceil(retailEach / wholesaleEach - 1e-9) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!exact(v.cost)) return "Enter your unit cost.";
    if (!Math.floor(num(v.moq, 1e6))) return "Enter the units in one run.";
    if (!money(v.price) || !money(v.wholesale)) return "Enter both a retail and a wholesale price.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WholesaleMath = api;
})(globalThis);
