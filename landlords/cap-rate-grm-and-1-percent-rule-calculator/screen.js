// Quick listing screen: 1% rule, gross rent multiplier, cap rate and the price they allow. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const share = (cents, pct) => Math.round((cents * pct) / 100 + 1e-7);

  // Returns { problem } until there is a price and a rent.
  function listing(v) {
    const price = toCents(v.price);
    const rent = toCents(v.rent);
    if (!price || !rent) return { problem: "Enter an asking price and a monthly rent." };
    const gross = rent + toCents(v.other);
    const vacancy = share(gross, num(v.vacancyPct, 100));
    const income = gross - vacancy;
    // Monthly figures. Yearly entries are divided once, after adding them up.
    const expensesYear = v.mode === "items"
      ? toCents(v.taxYear) + toCents(v.insuranceYear) + toCents(v.repairsYear) + toCents(v.otherYear) + share(income, num(v.managementPct, 100)) * 12
      : share(income, num(v.expensePct, 100)) * 12;
    const noi = income * 12 - expensesYear;
    const cap = num(v.targetCap, 100);
    // Rounded down, so that paying it still meets the target.
    const maxByCap = cap && noi > 0 ? Math.floor((noi * 100) / cap + 1e-7) : null;
    const maxByRule = rent * 100;
    return {
      price, rent, gross, vacancy, income, expensesYear, noi, targetCap: cap,
      rulePct: (rent / price) * 100,
      meetsRule: rent * 100 >= price,
      grm: price / (rent * 12),
      capRate: (noi / price) * 100,
      maxByCap, maxByRule,
      // How far the asking price is above each limit; zero or less means it is within it.
      overCap: maxByCap === null ? null : price - maxByCap,
      overRule: price - maxByRule,
    };
  }

  const api = { listing };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ScreenMath = api;
})(globalThis);
