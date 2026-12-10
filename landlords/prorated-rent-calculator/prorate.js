// Prorated rent and move-in cost arithmetic, and the hand-off to the rent receipt. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { nextNumber } = node ? require("../freelancers/invoice.js") : root.InvoiceMath;

  const METHODS = { actual: "Actual days in the month", thirty: "30-day month", annual: "Annualized (365-day year)" };

  const pad = (n) => String(n).padStart(2, "0");
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  // Null for anything that is not a real calendar date, such as February 29 in a common year.
  function parseDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > lastDay(year, month)) return null;
    return { year, month, day, days: lastDay(year, month) };
  }

  // The move-in day and the move-out day both count. A whole month is always the monthly rent,
  // and part of a month is never more than it.
  function prorate(v) {
    const date = parseDate(v.date);
    if (!date) return null;
    const rent = toCents(v.rent);
    const out = v.kind === "out";
    const method = Object.hasOwn(METHODS, v.method) ? v.method : "actual";
    const days = out ? date.day : date.days - date.day + 1;
    const full = days === date.days;
    // The daily rate is rent x over / under. Multiply first, so rounding happens once.
    const [over, under] = method === "actual" ? [1, date.days] : method === "thirty" ? [1, 30] : [12, 365];
    const exact = (rent * over * days) / under;
    const month = `${date.year}-${pad(date.month)}`;
    return {
      rent, method, days, daysInMonth: date.days, full,
      amount: full ? rent : Math.min(rent, Math.round(exact + 1e-7)),
      capped: !full && exact > rent,
      daily: Math.round((rent * over) / under + 1e-7),
      from: out ? month + "-01" : v.date,
      to: out ? v.date : `${month}-${pad(date.days)}`,
    };
  }

  // Deposit, fee and next month's rent belong to a move-in only.
  function moveIn(v) {
    const p = prorate(v);
    if (!p) return null;
    const extra = v.kind === "out" ? { deposit: 0, petFee: 0, nextRent: 0 }
      : { deposit: toCents(v.deposit), petFee: toCents(v.petFee), nextRent: toCents(v.nextRent) };
    return { ...p, ...extra, total: p.amount + extra.deposit + extra.petFee + extra.nextRent };
  }

  // The working, written out with the figures that went into it.
  function formula(p, format) {
    if (p.full) return `${p.days} of ${p.daysInMonth} days is the whole month, so the charge is the monthly rent of ${format(p.rent)}.`;
    const rate = p.method === "annual" ? `${format(p.rent)} x 12 / 365` : `${format(p.rent)} / ${p.method === "thirty" ? 30 : p.daysInMonth}`;
    return `${rate} x ${p.days} days = ${format(p.amount)}` + (p.capped ? " (held at the monthly rent)" : "");
  }

  // Everything the receipt page keeps about one receipt, apart from the landlord's own details.
  const RECEIPT = ["number", "datePaid", "tenant", "address", "periodFrom", "periodTo", "rent", "lateFee", "credit", "paid", "method", "reference", "notes"];
  const inUse = (d) => !!(d && (d.tenant || toCents(d.paid)));

  // Is there a receipt on the receipt page that this would write over?
  function unsavedReceipt(draft, saved) {
    if (!inUse(draft)) return false;
    const key = (d) => JSON.stringify(RECEIPT.map((f) => d[f] ?? ""));
    return !saved.some((d) => key(d) === key(draft));
  }

  // The receipt starts with no money received: the landlord enters that when it arrives.
  function toReceipt(v, draft, saved, today, format) {
    const p = prorate(v);
    const used = saved.map((d) => d.number);
    const current = typeof draft?.number === "string" && draft.number ? draft.number : "R-001";
    return {
      number: used.includes(current) || inUse(draft) ? nextNumber(current, used) : current,
      datePaid: today, tenant: v.tenant, address: v.address, periodFrom: p.from, periodTo: p.to,
      rent: (p.amount / 100).toFixed(2), lateFee: "", credit: "", paid: "", method: "Check", reference: "",
      notes: `Prorated rent, ${p.days} of ${p.daysInMonth} days. ${formula(p, format)}`,
      biz: v.biz, phone: v.phone, email: v.email,
    };
  }

  const api = { METHODS, parseDate, prorate, moveIn, formula, unsavedReceipt, toReceipt };
  if (node) module.exports = api;
  else root.ProrateMath = api;
})(globalThis);
