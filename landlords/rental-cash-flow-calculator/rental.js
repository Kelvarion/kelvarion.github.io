// Rental property arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // Level monthly payment on a fully amortizing fixed-rate loan.
  function payment(loanCents, ratePct, years) {
    const months = Math.round(num(years, 50) * 12);
    if (!loanCents || !months) return 0;
    const r = num(ratePct, 100) / 1200;
    return Math.round(r ? (loanCents * r) / (1 - (1 + r) ** -months) : loanCents / months);
  }

  // Returns null until there is enough to work with: a price, a rent and, if
  // money is borrowed, a rate and a term. A blank rate is not treated as zero.
  function rental(v) {
    const price = toCents(v.price);
    const rent = toCents(v.rent);
    const downPct = num(v.downPct, 100);
    const loan = Math.round((price * (100 - downPct)) / 100);
    if (!price || !rent) return null;
    if (loan && (String(v.rate ?? "").trim() === "" || !num(v.years, 50))) return null;

    const share = (cents, pct) => Math.round((cents * num(pct, 100)) / 100);
    const vacancy = share(rent, v.vacancyPct);
    const income = rent - vacancy;
    const expenses = {
      tax: Math.round(toCents(v.taxYear) / 12),
      insurance: Math.round(toCents(v.insuranceYear) / 12),
      repairs: share(rent, v.repairsPct),
      // Managers usually charge on rent actually collected.
      management: share(income, v.managementPct),
      hoa: toCents(v.hoa),
      utilities: toCents(v.utilities),
    };
    const operating = Object.values(expenses).reduce((a, b) => a + b, 0);
    const monthlyPayment = payment(loan, v.rate, v.years);
    const noi = (income - operating) * 12;
    const cashFlow = noi - monthlyPayment * 12;
    const invested = price - loan + toCents(v.upfront);
    return {
      loan,
      payment: monthlyPayment,
      vacancy,
      income,
      expenses,
      operating,
      noiMonth: income - operating,
      noi,
      cashFlowMonth: income - operating - monthlyPayment,
      cashFlow,
      invested,
      capRate: (noi / price) * 100,
      cashOnCash: invested ? (cashFlow / invested) * 100 : null,
      rentToPrice: (rent / price) * 100,
      onePercent: rent * 100 >= price,
    };
  }

  const api = { payment, rental };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RentalMath = api;
})(globalThis);
