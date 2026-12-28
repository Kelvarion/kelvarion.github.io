// Safety stock, reorder point and restock cash. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const WATCH_DAYS = 7;
  const DEFAULT_COVER = 30;
  // Rounds up to whole units without letting float noise add one.
  const up = (units) => Math.ceil(units - 1e-7) || 0; // never -0
  // Cents, with any part of a cent kept: it is rounded once, after the unit cost is multiplied.
  const exact = (value) => Math.round(num(value) * 1e8) / 1e6;
  const round = (x) => Math.sign(x) * Math.round(Math.abs(x) + 1e-7);
  const typed = (value) => String(value ?? "").trim() !== "";

  // Null until there is enough to work from: sales, a lead time and a stock count.
  function calculate(v) {
    const daily = num(v.daily, 1e6);
    const lead = num(v.lead, 3650);
    if (!daily || !lead || !typed(v.onHand)) return null;
    // A blank or smaller peak is treated as the average.
    const peak = Math.max(num(v.peak, 1e6), daily);
    const maxLead = Math.max(num(v.maxLead, 3650), lead);
    const cover = typed(v.cover) ? num(v.cover, 3650) : DEFAULT_COVER;
    const onHand = num(v.onHand, 1e9);
    const buffer = peak * maxLead - daily * lead;
    const reorderPoint = up(daily * lead + buffer);
    const status = onHand <= reorderPoint ? "Order now" : onHand <= reorderPoint + daily * WATCH_DAYS ? "Watch" : "Healthy";
    // Enough to be back at the reorder point plus the days of cover once the lead time is spent.
    const quantity = Math.max(up(peak * maxLead + daily * cover - onHand), 0);
    const landed = exact(v.landed);
    const price = exact(v.price);
    return {
      daily, peak, lead, maxLead, cover, onHand,
      safety: up(buffer),
      reorderPoint,
      daysLeft: onHand / daily,
      status,
      quantity,
      cash: typed(v.landed) ? round(quantity * landed) : null,
      profit: typed(v.landed) && typed(v.price) ? round(quantity * price) - round(quantity * landed) : null,
    };
  }

  const api = { WATCH_DAYS, calculate };
  if (node) module.exports = api;
  else root.ReorderMath = api;
})(globalThis);
