// Loan arithmetic for the four-square calculator. Money is handled in cents; the monthly payment is rounded half up,
// and the total of payments is that rounded payment times the number of months (the convention used in the video).
// Without interest the total is the loan itself: a payment rounded to the cent must not add or lose a few cents.
(function (root) {
  "use strict";
  var TERMS = [48, 60, 72, 84];
  var cents = function (x) { return Math.round((Number(x) || 0) * 100); };
  function payment(financedCents, apr, months) {
    var r = apr / 1200;
    var p = r ? financedCents * r / (1 - Math.pow(1 + r, -months)) : financedCents / months;
    return Math.round(p + 1e-7);
  }
  function compute(i) {
    var apr = Math.max(0, Number(i.apr) || 0);
    var financed = Math.max(0, cents(i.price) + cents(i.fees) + cents(i.owed) - cents(i.allowance) - cents(i.down));
    var rows = TERMS.map(function (n) {
      var pay = financed ? payment(financed, apr, n) : 0;
      var interest = apr ? Math.max(0, pay * n - financed) : 0;
      return { months: n, payment: pay / 100, total: (financed + interest) / 100, interest: interest / 100 };
    });
    var value = i.value === "" || i.value == null ? null : (cents(i.value) - cents(i.allowance)) / 100;
    return { financed: financed / 100, apr: apr, rows: rows, tradeGap: value };
  }
  var api = { TERMS: TERMS, compute: compute };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FourSquare = api;
})(this);
