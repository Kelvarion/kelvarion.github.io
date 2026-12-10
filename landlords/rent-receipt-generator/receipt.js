// Rent receipt arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // A late fee adds to what was due for the period and a credit takes from it.
  function receipt(v) {
    const rent = toCents(v.rent);
    const lateFee = toCents(v.lateFee);
    const credit = toCents(v.credit);
    const paid = toCents(v.paid);
    const due = Math.max(rent + lateFee - credit, 0);
    return { rent, lateFee, credit, paid, due, balance: Math.max(due - paid, 0), over: Math.max(paid - due, 0) };
  }

  // One calendar month on. The last day of a month stays the last day of a month.
  function addMonth(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return "";
    const [year, month, day] = match.slice(1).map(Number);
    const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > lastDay(year, month)) return "";
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = (month % 12) + 1;
    const end = lastDay(nextYear, nextMonth);
    const nextDay = day === lastDay(year, month) ? end : Math.min(day, end);
    return [nextYear, nextMonth, nextDay].map((n) => String(n).padStart(2, "0")).join("-");
  }

  const api = { receipt, addMonth };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReceiptMath = api;
})(globalThis);
