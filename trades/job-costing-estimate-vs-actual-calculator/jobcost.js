// One job: what it was estimated to cost against what it did. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  function project(v) {
    const hourly = toCents(Math.min(num(v.rate), 10000)) + toCents(Math.min(num(v.overhead), 10000));
    const side = (kind) => ({
      labor: Math.round(num(v[`${kind}Hours`], 1e6) * hourly),
      materials: toCents(v[`${kind}Materials`]), subs: toCents(v[`${kind}Subs`]), other: toCents(v[`${kind}Other`]),
    });
    const est = side("est"), act = side("act");
    const total = (s) => s.labor + s.materials + s.subs + s.other;
    const estCost = total(est), actCost = total(act);
    const price = toCents(v.price), billed = price + toCents(v.extra);
    const estProfit = price - estCost, actProfit = billed - actCost;
    const target = num(v.target, 99) / 100;
    return {
      estCost, estProfit, actCost, actProfit,
      actMargin: billed ? (actProfit / billed) * 100 : null,
      labor: act.labor - est.labor, materials: act.materials - est.materials, subs: act.subs - est.subs, other: act.other - est.other,
      lost: estProfit - actProfit,
      needed: Math.ceil(actCost / (1 - target) / 100 - 1e-9) * 100,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v) {
    if (!toCents(v.price)) return "Enter the quoted price.";
    const p = project(v);
    return p.estCost && p.actCost ? "" : "Enter both the estimated and the actual costs.";
  }

  const api = { project, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.JobCostMath = api;
})(globalThis);
