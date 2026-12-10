// What one service call costs a shop, and the fee that pays for it. Money is integer cents.
(function (root) {
  "use strict";
  const { num, toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const up = (cents) => Math.ceil(cents - 1e-7);
  const timed = (rate, minutes) => Math.round((toCents(rate) * num(minutes, 100000)) / 60 + 1e-7);

  function serviceCall(v) {
    // The per-mile rate keeps its fraction of a cent, such as $0.725.
    const vehicle = Math.round(num(v.miles, 100000) * num(v.perMile, 1000) * 100 + 1e-7);
    const drive = timed(v.techRate, v.driveMin);
    const onsite = timed(v.techRate, v.onsiteMin);
    const office = timed(v.officeRate, v.officeMin);
    const fixed = toCents(v.fixed);
    const cost = vehicle + drive + onsite + office + fixed;
    if (!cost) return null;

    // A margin is a share of the price, so 100% or more has no answer.
    const margin = num(v.margin, 1000);
    const fee = margin < 100 ? up(cost / (1 - margin / 100)) : null;
    const repair = num(v.repairMargin, 1000);
    const job = (amount) => (amount !== null && repair > 0 && repair <= 100 ? up((amount * 100) / repair) : null);
    return {
      vehicle, drive, onsite, office, fixed, cost,
      breakEven: cost,
      margin,
      fee,
      feeProfit: fee === null ? null : fee - cost,
      repairMargin: repair,
      // Smallest repair whose gross profit covers a waived visit.
      waiveBreakEven: job(cost),
      // Smallest repair whose gross profit equals the whole fee given up.
      waiveFee: job(fee),
    };
  }

  const api = { serviceCall };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ServiceMath = api;
})(globalThis);
