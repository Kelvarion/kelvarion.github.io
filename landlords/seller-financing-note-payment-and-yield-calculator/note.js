// A seller-financed note: payment, balloon and the yield to a buyer. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // The yearly rate, as 12 times a monthly one, at which the payments are worth the price. Null if outside 0 to 1200%.
  function solve(price, payment, months, lump) {
    const worth = (r) => (r ? (payment * (1 - (1 + r) ** -months)) / r : payment * months) + lump * (1 + r) ** -months;
    if (price > worth(0) || price < worth(1)) return null;
    let low = 0, high = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (worth(mid) > price) low = mid; else high = mid;
    }
    return low * 1200;
  }

  function project(v) {
    const loan = Math.max(0, toCents(v.price) - toCents(v.down));
    const r = num(v.rate, 30) / 1200, n = Math.round(num(v.years, 50) * 12);
    const payment = !n || !loan ? 0 : Math.round(r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n);
    const balloon = Math.round(num(v.balloon, 50) * 12);
    const months = balloon && balloon < n ? balloon : n;
    let balance = loan, interest = 0, firstInterest = 0, regular = 0, lump = 0, last = 0;
    for (let m = 1; m <= months && payment; m++) {
      const charge = Math.round(balance * r);
      interest += charge;
      if (m <= 12) firstInterest += charge;
      // The final scheduled payment of a full term absorbs the rounding.
      const paid = m === n ? balance + charge : Math.min(payment, balance + charge);
      balance += charge - paid;
      regular += paid;
      last = paid;
    }
    if (months < n) lump = balance;
    const buy = toCents(v.buy);
    return {
      loan, payment, balloonDue: lump, firstInterest, interest, total: regular + lump,
      discount: buy ? loan - buy : null,
      // The last payment differs by cents, so it is carried as a lump with the balloon.
      yield: buy && payment ? solve(buy, payment, months, lump + last - payment) : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!project(v).loan) return "Enter a price higher than the down payment.";
    return num(v.years, 50) ? "" : "Enter the years the payment is spread over.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NoteMath = api;
})(globalThis);
