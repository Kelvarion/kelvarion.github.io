// Order totals for the packing slip and receipt page. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // A quantity over the limit counts as nothing, and its box is marked.
  const quantityOf = (line) => (num(line.qty) > 1e5 ? 0 : num(line.qty));
  const lineTotal = (line) => Math.round(quantityOf(line) * num(line.price) * 100 + 1e-7);

  function totals(order) {
    const items = order.lines.reduce((sum, line) => sum + lineTotal(line), 0);
    const shipping = toCents(order.shipping);
    const tax = toCents(order.tax);
    // A discount never takes the order below zero.
    const discount = Math.min(toCents(order.discount), items + shipping + tax);
    const quantity = order.lines.reduce((sum, line) => sum + quantityOf(line), 0);
    return { items, shipping, tax, discount, total: items + shipping + tax - discount, quantity: Math.round(quantity * 1000) / 1000 };
  }

  const api = { lineTotal, totals };
  if (node) module.exports = api;
  else root.SlipMath = api;
})(globalThis);
