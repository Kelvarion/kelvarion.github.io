// Shopify and Stripe fee and profit arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { lowestPrice } = node ? require("./price.js") : root.SellerPrice;

  // US online domestic card rates from shopify.com/pricing and stripe.com/pricing, checked December 10, 2026.
  const PLANS = {
    basic: { name: "Shopify Basic", rate: "2.9", flat: "0.30" },
    grow: { name: "Shopify Grow", rate: "2.7", flat: "0.30" },
    advanced: { name: "Shopify Advanced", rate: "2.5", flat: "0.30" },
    stripe: { name: "Stripe Standard", rate: "2.9", flat: "0.30" },
    custom: { name: "Custom rate" },
  };

  const share = (cents, percent) => Math.round((cents * percent) / 100 + 1e-7);

  // One order at a given sale price (cents). Card fees are taken on everything the buyer pays.
  function order(v, price) {
    const charged = toCents(v.shippingCharged);
    const revenue = price + charged;
    const paidByBuyer = revenue + share(revenue, num(v.salesTax, 50));
    const fees = {
      processing: paidByBuyer ? share(paidByBuyer, num(v.rate, 100)) + toCents(v.flat) : 0,
      surcharge: share(paidByBuyer, num(v.surcharge, 100)),
      platform: share(paidByBuyer, num(v.platform, 100)),
    };
    const fee = fees.processing + fees.surcharge + fees.platform;
    const shipping = toCents(v.shippingCost);
    const goods = toCents(v.cogs);
    const ads = toCents(v.adSpend);
    const cost = fee + shipping + goods + ads;
    const net = revenue - cost;
    return { price, charged, revenue, fees, fee, shipping, goods, ads, cost, net, margin: revenue ? (net / revenue) * 100 : null };
  }

  const priceFor = (v, marginPct) => lowestPrice((price) => order(v, price), marginPct);

  function calculate(v) {
    const typed = String(v.target ?? "").trim() !== "";
    return {
      ...order(v, toCents(v.price)),
      breakEven: priceFor(v, 0),
      target: typed ? num(v.target, 1000) : null,
      targetPrice: typed ? priceFor(v, num(v.target, 1000)) : null,
    };
  }

  const api = { PLANS, order, priceFor, calculate };
  if (node) module.exports = api;
  else root.CheckoutMath = api;
})(globalThis);
