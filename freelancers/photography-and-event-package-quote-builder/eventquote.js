// Photography and event package quotes. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const dollars = (cents) => money.format(cents / 100);
  // A blank quantity is one: most add-ons are bought once.
  const quantity = (value) => (String(value ?? "").trim() === "" ? 1 : num(value, 1e5));

  // The priced lines of a quote: the package first, then each add-on with an amount or a name.
  function lines(q) {
    const flat = toCents(q.flat);
    const hours = num(q.hours, 1e4);
    const hourly = Math.round(hours * toCents(q.rate) + 1e-7);
    const name = `${q.eventType || "Event"} coverage`;
    const out = [];
    // A flat package fee replaces hours times rate.
    if (flat) out.push({ desc: `${name}, package${hours ? `, ${hours} hours` : ""}`, cents: flat });
    else if (hourly) out.push({ desc: `${name}, ${hours} hours at ${dollars(toCents(q.rate))}`, cents: hourly });
    for (const a of q.addons) {
      const count = quantity(a.qty);
      const cents = Math.round(count * toCents(a.price) + 1e-7);
      if (!a.desc && !cents) continue;
      const each = count !== 1 && toCents(a.price) ? ` (${count} × ${dollars(toCents(a.price))})` : "";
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
