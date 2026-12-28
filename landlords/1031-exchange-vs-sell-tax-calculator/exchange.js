// Selling a rental against a like-kind exchange, at rates the owner enters. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const realized = toCents(v.sale) - toCents(v.sellCosts);
    const loan = toCents(v.loan), basis = toCents(v.basis);
    const gain = Math.max(0, realized - basis);
    // An exchange does not recognize a loss either. It moves into the new basis (Form 8824, Publication 544).
    const loss = Math.max(0, basis - realized);
    const recapture = Math.min(toCents(v.dep), gain);
    const extra = num(v.statePct, 20) + num(v.niitPct, 3.8);
    const taxOn = (amount) => {
      const first = Math.min(amount, recapture);
      return Math.round((first * (num(v.recapPct, 25) + extra) + (amount - first) * (num(v.gainPct, 40) + extra)) / 100 + 1e-7);
    };
    const sellTax = taxOn(gain);
    const equity = realized - loan;
    const price = toCents(v.replace), newLoan = Math.min(toCents(v.newLoan), price);
    const down = price - newLoan;
    const kept = price ? Math.max(0, equity - down) : 0;
    const added = price ? Math.max(0, down - equity) : 0;
    // A smaller loan is boot unless new cash makes it up.
    const boot = price ? kept + Math.max(0, loan - newLoan - added) : 0;
    const recognized = Math.min(gain, boot);
    const nowTax = price ? taxOn(recognized) : 0;
    return {
      exchange: price ? 1 : 0, gain, loss, recapture, sellTax, cashAfter: equity - sellTax,
      boot, nowTax, deferred: price ? sellTax - nowTax : 0, added, kept,
      newBasis: price ? price - (gain - recognized) + loss : 0,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.sale)) return "Enter the sale price.";
    return toCents(v.basis) ? "" : "Enter the adjusted basis.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExchangeMath = api;
})(globalThis);
