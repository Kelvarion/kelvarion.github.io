// Etsy fee and profit arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { lowestPrice } = node ? require("./price.js") : root.SellerPrice;

  // US figures from Etsy's Help Center, checked December 10, 2026.
  const US = { listing: "0.20", transaction: "6.5", processing: "3", flat: "0.25", regulatory: "0" };
  const OFFSITE_CAP = 10000;

  const toCent = (cents, percent) => Math.round((cents * percent) / 100 + 1e-7);
  const unrounded = (cents, percent) => (cents * percent) / 100;

  // One order of one item at a given list price (cents), before any discount.
  function order(v, price, share = toCent) {
    const item = price - share(price, num(v.discount, 100));
    const charged = toCents(v.shippingCharged);
    const revenue = item + charged;
    const tax = share(revenue, num(v.salesTax, 50));
    const offsiteRate = v.offsite === "15" ? 15 : v.offsite === "12" ? 12 : 0;
    const fees = {
      listing: toCents(v.listing),
      transaction: share(revenue, num(v.transaction, 100)),
      // Etsy takes the processing fee on the sales tax too.
      processing: share(revenue + tax, num(v.processing, 100)) + toCents(v.flat),
      offsite: Math.min(share(revenue, offsiteRate), OFFSITE_CAP),
      regulatory: share(revenue, num(v.regulatory, 100)),
    };
    const etsy = Object.values(fees).reduce((a, b) => a + b, 0);
    const shipping = toCents(v.shippingCost);
    const goods = toCents(v.cogs);
    const ads = toCents(v.adSpend);
    const cost = etsy + shipping + goods + ads;
    const net = revenue - cost;
    return { price, item, discount: price - item, charged, revenue, fees, etsy, shipping, goods, ads, cost, net, margin: revenue ? (net / revenue) * 100 : null };
  }

  // The lowest list price that reaches a net margin, or null when no price can.
  // Never below the price the unrounded fees ask for, so fee rounding cannot shave a cent off it.
  const priceFor = (v, marginPct) => {
    const exact = lowestPrice((price) => order(v, price, unrounded), marginPct);
    return exact === null ? null : lowestPrice((price) => order(v, price), marginPct, exact);
  };

  function calculate(v) {
    const typed = String(v.target ?? "").trim() !== "";
    return {
      ...order(v, toCents(v.price)),
      breakEven: priceFor(v, 0),
      target: typed ? num(v.target, 1000) : null,
      targetPrice: typed ? priceFor(v, num(v.target, 1000)) : null,
    };
  }

  const api = { US, order, priceFor, calculate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EtsyMath = api;
})(globalThis);
