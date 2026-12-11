// Pure quote arithmetic. Money is integer cents everywhere.
(function (root) {
  "use strict";

  const MAX = 1e9; // cap for a single input, keeps totals inside safe integers

  // "6,5" is six and a half, not sixty-five: one comma before one or two final digits is a
  // decimal comma. Any other comma separates thousands.
  function plain(value) {
    const text = String(value ?? "").replace(/[$%\s]/g, "");
    return /^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  }

  function num(value, max = MAX) {
    const n = typeof value === "number" ? value : parseFloat(plain(value));
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
  }

  // Round half up, tolerant of binary float error (1.005 * 100 = 100.49999...).
  function round(x) {
    return Math.round(x + 1e-7);
  }

  function toCents(value) {
    return round(num(value, 1e7) * 100);
  }

  function priceLine(line, markupPct) {
    const cost = round(num(line.qty, 1e5) * toCents(line.unitCost));
    const price = line.passThrough ? cost : round(cost * (1 + num(markupPct, 1000) / 100));
    return { cost, price };
  }

  function totals(lines, markupPct, depositPct) {
    let cost = 0;
    let total = 0;
    const priced = lines.map((line) => {
      const p = priceLine(line, markupPct);
      cost += p.cost;
      total += p.price;
      return { ...line, ...p };
    });
    const deposit = round((total * num(depositPct, 100)) / 100);
    const profit = total - cost;
    return {
      lines: priced,
      cost,
      total,
      deposit,
      balance: total - deposit,
      profit,
      marginPct: total ? (profit / total) * 100 : 0,
    };
  }

  // What is still owed on a final invoice once the money received is taken off.
  function settle(totalCents, paid) {
    const cents = toCents(paid);
    return { paid: cents, due: Math.max(totalCents - cents, 0), over: Math.max(cents - totalCents, 0) };
  }

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const format = (cents) => money.format(cents / 100 || 0); // never "-$0.00"

  function safePayLink(value) {
    try {
      const url = new URL(String(value || "").trim());
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  const api = { num, toCents, priceLine, totals, settle, format, safePayLink };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuoteCalc = api;
})(globalThis);
