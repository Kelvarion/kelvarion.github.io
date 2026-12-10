// Wholesale and retail pricing from unit cost. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const margin = (profit, price) => (price ? (profit / price) * 100 : null);
  // Units needed before the profit on each has paid for the setup. Null when it never will.
  const units = (setup, profit) => (profit > 0 ? Math.ceil(setup / profit) : null);

  function calculate(v) {
    const materials = v.materials.reduce((sum, m) => sum + toCents(m.cost), 0);
    const labor = Math.round((num(v.minutes, 1e6) * toCents(v.hourly)) / 60 + 1e-7);
    const packaging = toCents(v.packaging);
    const overhead = toCents(v.overhead);
    const cost = materials + labor + packaging + overhead;
    const setup = toCents(v.setup);
    const target = num(v.margin, 1000);
    const multiplier = num(v.multiplier, 1000);
    // Rounded up, so the price never lands just under the margin asked for.
    const wholesale = cost && target < 100 ? Math.ceil((cost * 100) / (100 - target) - 1e-7) : null;
    const out = { materials, labor, packaging, overhead, cost, setup, target, multiplier, wholesale, retail: null };
    if (wholesale === null) return out;
    const retail = Math.round(wholesale * multiplier + 1e-7);
    const fee = Math.round((retail * num(v.fee, 100)) / 100 + 1e-7);
    return {
      ...out,
      retail,
      fee,
      wholesaleProfit: wholesale - cost,
      wholesaleMargin: margin(wholesale - cost, wholesale),
      retailProfit: retail - cost,
      retailMargin: margin(retail - cost, retail),
      netProfit: retail - fee - cost,
      netMargin: margin(retail - fee - cost, retail),
      wholesaleUnits: units(setup, wholesale - cost),
      retailUnits: units(setup, retail - fee - cost),
    };
  }

  const api = { calculate };
  if (node) module.exports = api;
  else root.PricingMath = api;
})(globalThis);
