// BRRRR and cash-out refinance arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { num, toCents } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { payment } = node ? require("./rental.js") : root.RentalMath;

  const share = (cents, pct) => Math.round((cents * pct) / 100);

  // Returns { problem } until there is enough to work with.
  function brrrr(v) {
    const price = toCents(v.price);
    const arv = toCents(v.arv);
    const rent = toCents(v.rent);
    const ltv = num(v.ltv, 100);
    const rate = num(v.rate, 100);
    const years = num(v.years, 50);
    if (!price || !arv || !rent) return { problem: "Enter a purchase price, an after-repair value and a monthly rent." };
    // A blank rate is not treated as zero.
    if (ltv && (String(v.rate ?? "").trim() === "" || !years)) return { problem: "Enter the refinance interest rate and term." };

    const allIn = price + toCents(v.closing) + toCents(v.rehab);
    const owed = toCents(v.owed);
    if (owed > allIn) return { problem: "The loan to pay off is more than the price and costs entered." };
    const refiCosts = toCents(v.refiCosts);
    const loan = share(arv, ltv);
    const cashIn = allIn - owed;
    const cashOut = loan - refiCosts - owed; // negative: money to bring to the refinance
    const cashLeft = cashIn - cashOut; // zero or less: it all came back

    const vacancyPct = num(v.vacancyPct, 100);
    const maintenancePct = num(v.maintenancePct, 100);
    const managementPct = num(v.managementPct, 100);
    const fixed = Math.round(toCents(v.taxYear) / 12) + Math.round(toCents(v.insuranceYear) / 12) + toCents(v.other);
    const monthlyPayment = payment(loan, rate, years);
    const month = (r) => {
      const vacancy = share(r, vacancyPct);
      const income = r - vacancy;
      // Managers usually charge on rent actually collected.
      const operating = fixed + share(r, maintenancePct) + share(income, managementPct);
      return { vacancy, income, operating, noi: income - operating, cashFlow: income - operating - monthlyPayment };
    };
    const now = month(rent);
    const cashFlow = now.cashFlow * 12;

    // Smallest monthly rent with no negative cash flow. null if costs take every extra dollar.
    const kept = (1 - vacancyPct / 100) * (1 - managementPct / 100) - maintenancePct / 100;
    let breakEvenRent = null;
    if (kept > 0) {
      breakEvenRent = Math.ceil((fixed + monthlyPayment) / kept - 1e-7);
      while (month(breakEvenRent).cashFlow < 0) breakEvenRent++;
    }
    return {
      allIn, owed, cashIn, loan, refiCosts, cashOut, cashLeft,
      allOut: cashLeft <= 0,
      equity: arv - loan,
      payment: monthlyPayment,
      rent,
      ...now,
      noiYear: now.noi * 12,
      cashFlowMonth: now.cashFlow,
      cashFlow,
      // Rounded down to two places so that it is never overstated.
      dscr: monthlyPayment ? Math.floor((now.noi * 100) / monthlyPayment + 1e-7) / 100 : null,
      // No return percentage on nothing, or less than nothing, left in the deal.
      cashOnCash: cashLeft > 0 ? (cashFlow / cashLeft) * 100 : null,
      breakEvenRent,
      arvForAllOut: ltv ? Math.ceil(((allIn + refiCosts) * 100) / ltv - 1e-7) : null,
    };
  }

  const api = { brrrr };
  if (node) module.exports = api;
  else root.BrrrrMath = api;
})(globalThis);
