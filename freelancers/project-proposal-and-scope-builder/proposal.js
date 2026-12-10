// Proposal totals, and the hand-off to the invoice generator. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { nextNumber } = node ? require("./invoice.js") : root.InvoiceMath;

  const total = (items) => items.reduce((sum, item) => sum + toCents(item.price), 0);
  const priced = (items) => items.filter((item) => item.desc || toCents(item.price));
  const hasLines = (invoice) => !!invoice?.lines?.some((l) => l.desc || l.rate);

  // Is there work in the invoice generator that this would write over?
  function unsavedInvoice(draft, saved) {
    if (!hasLines(draft)) return false;
    const key = (d) => JSON.stringify([d.number, d.client, d.lines]);
    return !saved.some((d) => key(d) === key(draft));
  }

  // The draft the invoice generator opens with. The sender's settings (terms, tax,
  // payment details) come from the invoice they used last; the work comes from here.
  function toInvoice(proposal, draft, saved, today) {
    const used = saved.map((d) => d.number);
    const current = draft?.number || "INV-001";
    return {
      number: hasLines(draft) || used.includes(current) ? nextNumber(current, used) : current,
      issued: today,
      terms: draft?.terms || "net15",
      client: proposal.client,
      clientEmail: proposal.clientEmail,
      discount: "",
      taxPct: draft?.taxPct || "",
      paid: "",
      notes: [proposal.title && "Per proposal: " + proposal.title, proposal.schedule && "Payment schedule: " + proposal.schedule]
        .filter(Boolean).join("\n").slice(0, 4000),
      biz: proposal.biz,
      email: proposal.email,
      phone: proposal.phone,
      payLink: draft?.payLink || "",
      payNote: draft?.payNote || "",
      lines: priced(proposal.items).map((item) => ({ desc: item.desc.slice(0, 300), type: "fixed", qty: "", rate: item.price })),
    };
  }

  const api = { total, priced, unsavedInvoice, toInvoice };
  if (node) module.exports = api;
  else root.ProposalMath = api;
})(globalThis);
