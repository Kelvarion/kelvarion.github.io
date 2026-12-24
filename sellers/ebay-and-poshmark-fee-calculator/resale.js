// eBay and Poshmark reseller fee arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { lowestPrice, MAX_PRICE } = node ? require("./price.js") : root.SellerPrice;

  // US figures from eBay's selling fees page and Poshmark's fee article, checked December 10, 2026.
  const PLATFORMS = {
    ebay: { name: "eBay", rate: "13.6", flat: "0.40", smallFlat: "0.30", tierAt: "7500", tierRate: "2.35", under: "" },
    poshmark: { name: "Poshmark", rate: "20", flat: "2.95", smallFlat: "", tierAt: "", tierRate: "", under: "15" },
    custom: { name: "Custom", rate: "0", flat: "0", smallFlat: "", tierAt: "", tierRate: "", under: "" },
  };

  const toCent = (cents, percent) => Math.round((cents * percent) / 100 + 1e-7);
  const unrounded = (cents, percent) => (cents * percent) / 100;

  // One order of one item at a given sale price (cents).
  function order(v, price, share = toCent) {
    const posh = v.platform === "poshmark";
    const ebay = v.platform === "ebay";
    // On Poshmark the fee is on the sale price and buyer shipping is not the seller's money.
    const charged = posh ? 0 : toCents(v.shippingCharged);
    const revenue = price + charged;
    const base = posh ? price : revenue + share(revenue, num(v.salesTax, 50));
    const fees = { commission: 0, perOrder: 0, promoted: 0, other: share(base, num(v.other, 100)) };
    if (base > 0 && posh) {
      if (price < toCents(v.under)) fees.commission = toCents(v.flat);
      else fees.commission = share(price, num(v.rate, 100));
    } else if (base > 0) {
      const tier = ebay && toCents(v.tierAt) ? toCents(v.tierAt) : Infinity;
      fees.commission = share(Math.min(base, tier), num(v.rate, 100)) + (base > tier ? share(base - tier, num(v.tierRate, 100)) : 0);
      fees.perOrder = toCents(ebay && base <= 1000 ? v.smallFlat : v.flat);
    }
    if (ebay) fees.promoted = share(base, num(v.adRate, 100));
    const fee = fees.commission + fees.perOrder + fees.promoted + fees.other;
    const shipping = toCents(v.shippingCost);
    const goods = toCents(v.cogs);
    const cost = fee + shipping + goods;
    const net = revenue - cost;
    return { price, charged, base, revenue, fees, fee, shipping, goods, cost, net, margin: revenue ? (net / revenue) * 100 : null, roi: goods ? (net / goods) * 100 : null };
  }

  // The order as shown, with return on item cost worked from the fees before they are rounded to the cent.
  function shown(v, price) {
    const o = order(v, price);
    return { ...o, roi: order(v, price, unrounded).roi };
  }

  // Where a fee rule steps up or down, as the first price on the far side of the step.
  function step(v) {
    if (v.platform === "poshmark") return toCents(v.under);
    if (v.platform !== "ebay") return 0;
    let low = 0;
    let high = 1001;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (order(v, mid).base > 1000) high = mid;
      else low = mid + 1;
    }
    return low;
  }

  // The lowest sale price that reaches a net margin, or null when no price can.
  function priceFor(v, marginPct) {
    const at = (price) => order(v, price);
    const edge = step(v);
    const below = edge > 0 ? lowestPrice(at, marginPct, 0, edge - 1) : null;
    return below ?? lowestPrice(at, marginPct, edge, MAX_PRICE);
  }

  function calculate(v) {
    const typed = String(v.target ?? "").trim() !== "";
    return {
      ...shown(v, toCents(v.price)),
      breakEven: priceFor(v, 0),
      target: typed ? num(v.target, 1000) : null,
      targetPrice: typed ? priceFor(v, num(v.target, 1000)) : null,
    };
  }

  const api = { PLATFORMS, order, priceFor, calculate };
  if (node) module.exports = api;
  else root.ResaleMath = api;
})(globalThis);
