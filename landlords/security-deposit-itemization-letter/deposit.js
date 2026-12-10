// Security deposit statement arithmetic. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // Interest is only what the landlord enters; nothing is worked out from a rate.
  // One of refund and owed is always zero.
  function statement(deposit, interest, items) {
    const held = toCents(deposit);
    const added = toCents(interest);
    const deductions = items.reduce((sum, item) => sum + toCents(item.amount), 0);
    const net = held + added - deductions;
    return { deposit: held, interest: added, deductions, refund: Math.max(net, 0), owed: Math.max(-net, 0) };
  }

  const api = { statement };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DepositMath = api;
})(globalThis);
