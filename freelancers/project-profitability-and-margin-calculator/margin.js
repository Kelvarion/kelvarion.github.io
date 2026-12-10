// Project profit arithmetic and the hand-off to the proposal builder. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // The revision buffer stretches all of your hours. Subcontractor and software costs are
  // money that leaves whatever the hours turn out to be.
  function project(v) {
    const hourly = toCents(v.cost);
    const hours = Math.round((num(v.billable, 1e5) + num(v.admin, 1e5)) * (100 + num(v.buffer, 500)) + 1e-7) / 100;
    const labor = Math.round(hours * hourly + 1e-7);
    const direct = toCents(v.subs) + toCents(v.software);
    const costs = labor + direct;
    const solving = v.mode === "target";
    const target = num(v.target, 1000);
    // Rounded up to the cent, so the margin asked for is never missed. 100% or more has no answer.
    const fee = !solving ? toCents(v.fee) : target < 100 ? Math.ceil((costs * 100) / (100 - target) - 1e-7) : 0;
    const gross = fee - direct;
    const net = gross - labor;
    return {
      solving, fee, hours, hourly, labor, direct, costs, gross, net,
      margin: fee ? (net / fee) * 100 : null,
      markup: costs ? (net / costs) * 100 : null,
      effective: hours ? Math.round(gross / hours) : null,
      breakEven: hourly ? Math.max(gross, 0) / hourly : null,
    };
  }

  // What stops the figures being used, or an empty string.
  function problem(v, p) {
    if (p.solving && num(v.target, 1000) >= 100) return "A target margin must be under 100%.";
    if (!p.fee) return p.solving ? "Enter your hours and costs to get a recommended quote." : "Enter the quoted fee.";
    if (!p.hours) return "Enter the hours the project will take.";
    return "";
  }

  // Has the proposal builder got work in it that this would write over?
  const FIELDS = ["client", "clientEmail", "title", "date", "expires", "summary", "excluded", "schedule", "terms", "items"];
  function unsavedProposal(draft, saved) {
    if (!draft) return false;
    const typed = draft.client || draft.title || draft.summary || draft.items?.some((i) => i.desc || i.price);
    const key = (d) => JSON.stringify(FIELDS.map((f) => d[f] ?? ""));
    return !!typed && !saved.some((d) => key(d) === key(draft));
  }

  // Only the project's name and the fee cross over. No cost, hour or margin ever does.
  function toProposal(name, fee, sender, date, expires) {
    return {
      client: "", clientEmail: "", title: name, date, expires, summary: "", excluded: "", schedule: "", terms: "",
      biz: sender.biz, phone: sender.phone, email: sender.email,
      items: [{ desc: name.slice(0, 200) || "Project", when: "", price: (fee / 100).toFixed(2) }],
    };
  }

  const api = { project, problem, unsavedProposal, toProposal };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MarginMath = api;
})(globalThis);
