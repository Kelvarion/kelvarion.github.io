// What a sale, coupon or bundle does to profit, and the volume needed to make it back. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // Cents, with any part of a cent kept: it is rounded once, after the unit cost is multiplied.
  const exact = (value) => Math.round(num(value) * 1e8) / 1e6;
  const round = (x) => Math.sign(x) * Math.round(Math.abs(x) + 1e-7);

  const TABLE = [10, 15, 20, 25, 30]; // % off

  // Returns { problem } until there is enough to work with.
  function promo(v) {
    const price = toCents(v.price);
    const cogs = exact(v.cogs);
    const ship = toCents(v.ship);
    const extraShip = toCents(v.extraShip);
    const feePct = num(v.feePct, 100);
    const fixed = toCents(v.fixed);
    const units = Math.floor(num(v.units, 1e6));
    if (!price) return { problem: "Enter your regular price." };
    if (!units) return { problem: "Enter how many units you sell in a period without the promotion." };
    if (feePct >= 100) return { problem: "Fees must be under 100%." };

    // One order of `count` units that the buyer pays `revenue` for.
    const order = (revenue, count) => {
      const fees = Math.round((revenue * feePct) / 100 + 1e-7) + fixed;
      return revenue - fees - cogs * count - ship - extraShip * (count - 1);
    };
    const margin = (profit, revenue) => (revenue ? (profit / revenue) * 100 : null);
    const baseUnit = order(price, 1);
    const baseTotal = round(baseUnit * units);

    // The promotion as orders: revenue each, and units in each.
    function deal(revenue, size) {
      const profit = order(revenue, size);
      const out = { revenue, size, orderProfit: round(profit), unitPrice: revenue / size, unitProfit: profit / size, margin: margin(profit, revenue), needed: null, extra: null, extraPct: null };
      // No volume makes up for a sale that earns nothing, and there is nothing to match without a profit now.
      if (baseTotal > 0 && profit > 0) {
        out.needed = Math.ceil(baseTotal / profit - 1e-9) * size;
        out.extra = out.needed - units;
        out.extraPct = (out.extra / units) * 100;
      }
      return out;
    }

    let offer;
    if (v.type === "bundle") {
      const size = Math.floor(num(v.bundleQty, 1000));
      const total = toCents(v.bundlePrice);
      if (size < 2 || !total) return { problem: "Enter how many units are in the bundle (2 or more) and the bundle price." };
      offer = deal(total, size);
      offer.discountPct = (1 - total / (price * size)) * 100;
      if (offer.discountPct < 0) return { problem: "The bundle price is higher than buying the units one at a time." };
    } else {
      const amount = v.type === "dollar" ? toCents(v.amount) : Math.round((price * num(v.amount, 100)) / 100 + 1e-7);
      if (!amount) return { problem: "Enter the discount." };
      if (amount >= price) return { problem: "The discount is as big as the price." };
      offer = deal(price - amount, 1);
      offer.discountPct = (amount / price) * 100;
    }

    // Lowest single-unit price that does not lose money, as the deepest discount.
    let floor = Math.ceil((fixed + cogs + ship) / (1 - feePct / 100));
    while (floor > 0 && order(floor - 1, 1) >= -1e-7) floor--;
    while (order(floor, 1) < -1e-7) floor++;

    return {
      price, units, baseUnit: round(baseUnit), baseTotal, baseMargin: margin(baseUnit, price), offer,
      floorPrice: floor,
      // Rounded down so that it never reaches a loss. null when the regular price already loses.
      maxDiscountPct: floor <= price ? Math.floor(((price - floor) * 1000) / price + 1e-7) / 10 : null,
      table: TABLE.map((pct) => ({ pct, ...deal(price - Math.round((price * pct) / 100), 1) })),
    };
  }

  const api = { promo };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PromoMath = api;
})(globalThis);
