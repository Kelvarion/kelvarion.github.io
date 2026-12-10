// Applicant income against rent. Money is integer cents; monthly figures are a twelfth of a year.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const PER_YEAR = { hourly: 52, weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, annual: 1 };

  function monthlyPay(a) {
    const times = PER_YEAR[a.freq];
    if (!times) return 0;
    const hours = a.freq === "hourly" ? num(a.hours, 100) : 1;
    return Math.round((toCents(a.amount) * hours * times) / 12 + 1e-7);
  }

  function screen(v) {
    const rent = toCents(v.rent);
    const multiple = num(v.multiple, 10);
    if (!rent || !multiple) return null;
    const utilities = toCents(v.utilities);
    // A voucher can pay part of the rent, never more than all of it.
    const subsidy = Math.min(toCents(v.subsidy), rent);
    const housing = rent - subsidy + utilities;
    const applicants = v.applicants.slice(0, 4).map((a) => ({ monthly: monthlyPay(a), debt: toCents(a.debt) }));
    const income = applicants.reduce((sum, a) => sum + a.monthly, 0);
    const debt = applicants.reduce((sum, a) => sum + a.debt, 0);
    const required = Math.ceil(housing * multiple - 1e-7);
    return {
      applicants,
      rent,
      utilities,
      subsidy,
      housing,
      multiple,
      income,
      debt,
      required,
      // Rounded down, so a figure shown as 3.00x has really reached 3.
      ratio: housing && income ? Math.floor((income * 100) / housing + 1e-7) / 100 : null,
      rentPct: income ? (housing * 100) / income : null,
      maxRent: Math.max(0, Math.floor(income / multiple + 1e-7) - utilities + subsidy),
      cushion: income - required,
      meets: income >= required,
      dtiPct: income && debt ? ((housing + debt) * 100) / income : null,
    };
  }

  const api = { screen, monthlyPay };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IncomeMath = api;
})(globalThis);
