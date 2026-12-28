// Photography and event package quotes. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num, fine: usable } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const dollars = (cents) => money.format(cents / 100);
  // A price under a cent is shown as typed, up to four places.
  const fine = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  const unitPrice = (value) => fine.format(num(value));
  // A blank quantity is one: most add-ons are bought once.
  const quantity = (value) => (String(value ?? "").trim() === "" ? 1 : num(value) > 1e5 ? 0 : num(value));

  // The priced lines of a quote: the package first, then each add-on with an amount or a name.
  function lines(q) {
    const flat = toCents(q.flat);
    // Hours over the limit are not cut to it: they count as nothing, and the box is marked.
    const hours = num(q.hours) > 1e4 ? 0 : num(q.hours);
    const hourly = Math.round(hours * num(q.rate) * 100 + 1e-7);
    const name = `${q.eventType || "Event"} coverage`;
    const out = [];
    // A flat package fee replaces hours times rate.
    if (flat) out.push({ desc: `${name}, package${hours ? `, ${hours} hours` : ""}`, cents: flat });
    else if (hourly) out.push({ desc: `${name}, ${hours} hours at ${unitPrice(q.rate)}`, cents: hourly });
    for (const a of q.addons) {
      const count = quantity(a.qty);
      const cents = Math.round(count * num(a.price) * 100 + 1e-7);
      // An add-on with a box that cannot be used stays on the quote, without the numbers.
      const fits = usable(a.qty, a.price) && !(num(a.qty) > 1e5);
      if (!a.desc && !cents && fits) continue;
      const each = fits && count !== 1 && num(a.price) ? ` (${count} × ${unitPrice(a.price)})` : "";
      out.push({ desc: (a.desc || "Add-on") + each, cents });
    }
    return out;
  }

  function quote(q) {
    const items = lines(q);
    const subtotal = items.reduce((sum, i) => sum + i.cents, 0);
    const tax = Math.round((subtotal * num(q.taxPct, 100)) / 100 + 1e-7);
    const total = subtotal + tax;
    const retainer = Math.round((total * num(q.retainerPct, 100)) / 100 + 1e-7);
    return { items, subtotal, tax, total, retainer, balance: total - retainer };
  }

  // The shape the invoice hand-off takes from a proposal.
  function asProposal(q) {
    const t = quote(q);
    const due = q.balanceDue ? ` by ${q.balanceDue}` : "";
    return {
      client: q.client,
      clientEmail: q.clientEmail,
      title: [q.eventType, q.eventDate, q.venue].filter(Boolean).join(", "),
      schedule: t.retainer ? `${dollars(t.retainer)} retainer to book, ${dollars(t.balance)} balance${due}.` : due && `Balance due${due}.`,
      biz: q.biz,
      email: q.email,
      phone: q.phone,
      items: t.items.map((i) => ({ desc: i.desc, price: (i.cents / 100).toFixed(2) })),
    };
  }

  const api = { lines, quote, asProposal };
  if (node) module.exports = api;
  else root.EventQuoteMath = api;
})(globalThis);
