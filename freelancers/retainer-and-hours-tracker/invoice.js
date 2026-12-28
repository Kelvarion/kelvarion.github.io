// Freelance invoice arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const TYPES = { hourly: "Hourly", fixed: "Fixed fee", retainer: "Monthly retainer" };
  const TERMS = { receipt: ["Due on receipt", 0], net15: ["Net 15", 15], net30: ["Net 30", 30] };

  // A fixed fee ignores the quantity. Hours and months default to nothing, not one.
  function amount(line) {
    // Rounded once, after multiplying: 1,000 at $0.385 is $385.00.
    return line.type === "fixed" ? toCents(line.rate) : Math.round((num(line.qty) > 1e5 ? 0 : num(line.qty)) * num(line.rate) * 100 + 1e-7);
  }

  // Discount comes off first, tax applies to what is left, then money already received.
  function totals(lines, discount, taxPct, paid) {
    const subtotal = lines.reduce((sum, line) => sum + amount(line), 0);
    const off = Math.min(toCents(discount), subtotal);
    const tax = Math.round(((subtotal - off) * num(taxPct, 100)) / 100 + 1e-7);
    const total = subtotal - off + tax;
    const received = toCents(paid);
    return { subtotal, discount: off, tax, total, paid: received, due: Math.max(total - received, 0), over: Math.max(received - total, 0) };
  }

  // Calendar arithmetic in UTC, so a clock change can never move the day.
  function dueDate(issued, terms) {
    const date = new Date(`${issued}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issued) || Number.isNaN(date.getTime()) || !Object.hasOwn(TERMS, terms)) return "";
    date.setUTCDate(date.getUTCDate() + TERMS[terms][1]);
    return date.toISOString().slice(0, 10);
  }

  // INV-009 follows to INV-010. Numbers already used are skipped.
  function nextNumber(current, used = []) {
    const match = /^(.*?)(\d{1,12})$/.exec(current);
    if (!match) return "";
    const [, prefix, digits] = match;
    const seen = used.map((u) => /^(.*?)(\d{1,12})$/.exec(u)).filter((m) => m && m[1] === prefix).map((m) => Number(m[2]));
    return prefix + String(Math.max(Number(digits), ...seen) + 1).padStart(digits.length, "0");
  }

  const api = { TYPES, TERMS, amount, totals, dueDate, nextNumber };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InvoiceMath = api;
})(globalThis);
