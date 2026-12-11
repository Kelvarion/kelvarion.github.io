// The price one photo or event booking needs to pay a chosen hourly rate. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const hours = Math.round((num(v.shoot, 1000) + num(v.edit, 1000) + num(v.admin, 1000)) * 100) / 100;
    const rate = toCents(Math.min(num(v.rate), 10000));
    const bookings = num(v.bookings, 1000);
    const share = bookings ? Math.round(toCents(v.overhead) / bookings) : 0;
    const costs = ["second", "gear", "travel", "other"].reduce((sum, f) => sum + toCents(Math.min(num(v[f]), 1e6)), share);
    const fee = num(v.fee, 90) / 100, tax = num(v.tax, 100) / 100;
    // Rounded up to a whole dollar, so the hourly rate is always met.
    const price = hours && rate ? Math.ceil((Math.round(hours * rate) + costs) / (1 - fee) / 100 - 1e-9) * 100 : 0;
    const at = (amount) => {
      const profit = amount - Math.round(amount * fee) - costs;
      const taxSet = Math.round(Math.max(profit, 0) * tax);
      const net = profit - taxSet;
      return { profit, taxSet, net, effective: hours ? Math.round(net / hours) : null };
    };
    const asked = at(price);
    const current = toCents(v.current) ? at(toCents(v.current)) : null;
    return {
      hours, costs, price, ...asked,
      month: Math.round(asked.net * bookings),
      currentNet: current ? current.net : null,
      currentHourly: current ? current.effective : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!project(v).hours) return "Enter the hours behind one booking.";
    if (!toCents(v.rate)) return "Enter the hourly pay you want.";
    if (!num(v.bookings, 1000)) return "Enter your bookings a month.";
    return "";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PackagePriceMath = api;
})(globalThis);
