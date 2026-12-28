// Billable weight and free-shipping arithmetic. Money is integer cents; the user types the label price.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const USPS_TOP = 70; // pounds
  const up = (x) => Math.ceil(x - 1e-7);
  const round = (x) => Math.round(x + 1e-7);

  // Carriers round each side up to a whole inch. DIM weight applies only above `over` cubic inches.
  function weights(v) {
    const sides = [v.length, v.width, v.height].map((s) => up(num(s, 999)));
    const cubic = sides.every(Boolean) ? sides[0] * sides[1] * sides[2] : 0;
    const divisor = num(v.divisor, 1000);
    const actual = num(v.lb, 1000) + num(v.oz, 100000) / 16;
    const applies = cubic > 0 && divisor > 0 && cubic > num(v.over, 1e7);
    const dim = applies ? up(cubic / divisor) : 0;
    const byBox = dim > actual;
    // USPS: over 70 lb of dimensional weight the customer pays the 70-pound price (DMM 133.1.4.2, 283.1.4.2).
    const usps = divisor === 139 && num(v.over, 1e7) === 1728;
    const capped = usps && byBox && dim > USPS_TOP;
    const [a, b, long] = [v.length, v.width, v.height].map((s) => num(s, 999)).sort((x, y) => x - y);
    const around = cubic ? long + 2 * (a + b) : 0;
    // USPS refuses parcels over 70 lb or 130 in. Over 108 in its oversized price applies whatever the weight. No billable weight then.
    const noWeight = usps && (actual > USPS_TOP || around > 108);
    return { sides, cubic, actual, dim, billable: noWeight ? null : capped ? Math.max(USPS_TOP, actual) : byBox ? dim : actual, byBox, applies, usps, capped, around };
  }

  function shipping(v) {
    const price = toCents(v.price);
    if (!price) return null;
    const cogs = toCents(v.cogs);
    const pack = toCents(v.packaging);
    const label = toCents(v.label);
    const fixed = toCents(v.fixedFee);
    const pct = num(v.feePct, 100) / 100;
    const margin = num(v.margin, 1000) / 100;
    // Left empty, the buyer pays exactly what the label costs.
    const charge = String(v.charge ?? "").trim() ? toCents(v.charge) : label;
    const costs = cogs + pack + label;

    const sale = (revenue) => {
      const fee = round(revenue * pct) + fixed;
      const profit = revenue - fee - costs;
      return { revenue, fee, profit, marginPct: revenue ? (profit * 100) / revenue : null };
    };

    // The price at which one item, shipped free, keeps the target margin.
    const room = 1 - pct - margin;
    let required = room > 1e-9 ? up((fixed + costs) / room) : null;
    // Rounding the fee to a cent can leave the first answer a hair short.
    for (let i = 0; i < 100 && required !== null && sale(required).profit < required * margin - 1e-7; i++) required++;
    // A bigger order costs more goods in proportion; fees on packing and the label stay per order.
    const order = (m) => {
      const left = 1 - pct - cogs / price - m;
      if (left <= 1e-9) return null;
      const profit = (x) => x - round(x * pct) - fixed - round((x * cogs) / price) - pack - label;
      let x = up((fixed + pack + label) / left);
      for (let i = 0; i < 100 && profit(x) < x * m - 1e-7; i++) x++;
      return x;
    };
    const threshold = order(margin);
    return {
      charge,
      paid: sale(price + charge),
      free: sale(price),
      baked: sale(price + charge),
      required,
      requiredSale: required === null ? null : sale(required),
      breakEvenOrder: order(0),
      threshold,
      thresholdItems: threshold === null ? null : Math.max(1, up(threshold / price)),
    };
  }

  const api = { weights, shipping };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ShippingMath = api;
})(globalThis);
