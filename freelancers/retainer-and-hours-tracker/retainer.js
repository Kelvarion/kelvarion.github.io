// Retainer hours arithmetic, the client update, and the hand-off to the invoice generator.
// Money is integer cents and hours are integer hundredths of an hour.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num, fine } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;
  const { nextNumber } = node ? require("./invoice.js") : root.InvoiceMath;

  // Hours that cannot be read, or are over 10,000, are never cut to a number: the log says they are not counted.
  const usable = (v) => fine(v) && num(v) <= 10000;
  const hundredths = (v) => (usable(v) ? Math.round(num(v) * 100 + 1e-7) : 0);
  const hoursText = (h) => `${h / 100} hour${h === 100 ? "" : "s"}`;

  // Both ends of the period count. With no dates set, every entry counts.
  const inPeriod = (client, entry) => (!client.start || entry.date >= client.start) && (!client.end || entry.date <= client.end);

  function usage(client) {
    const included = hundredths(client.hours);
    const counted = client.entries.filter((e) => inPeriod(client, e)).sort((a, b) => a.date.localeCompare(b.date));
    const used = counted.reduce((sum, e) => sum + hundredths(e.hours), 0);
    const over = Math.max(used - included, 0);
    const rate = toCents(client.rate);
    const fee = toCents(client.fee);
    const overCents = Math.round((over * rate) / 100 + 1e-7);
    return {
      counted, outside: client.entries.length - counted.length, included, used, over, rate, fee, overCents,
      remaining: Math.max(included - used, 0),
      percent: included ? Math.round((used * 100) / included) : used ? 100 : 0,
      total: fee + overCents,
    };
  }

  const period = (c) => (c.start && c.end ? `${c.start} to ${c.end}` : c.start ? "from " + c.start : c.end ? "to " + c.end : "");

  // One calendar month on. The last day of a month stays the last day of a month.
  function nextMonth(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return "";
    const [y, m, d] = match.slice(1).map(Number);
    const last = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
    const year = m === 12 ? y + 1 : y;
    const month = (m % 12) + 1;
    const day = d === last(y, m) ? last(year, month) : Math.min(d, last(year, month));
    return [year, month, day].map((n) => String(n).padStart(2, "0")).join("-");
  }

  // What the client sees: hours and work, plus overage only when there is some.
  function statusUpdate(client, biz, format) {
    const u = usage(client);
    return [
      `Hours update${client.name ? " for " + client.name : ""}${period(client) ? ", " + period(client) : ""}`,
      `Used ${hoursText(u.used)} of ${hoursText(u.included)} (${u.percent}%).`,
      u.over ? `Over by ${hoursText(u.over)}${u.rate ? `, ${format(u.overCents)} at ${format(u.rate)} an hour` : ""}.` : `${hoursText(u.remaining)} left.`,
      u.counted.length ? "Work done:\n" + u.counted.map((e) => `- ${e.date}: ${e.desc || "Work"} (${usable(e.hours) ? hoursText(hundredths(e.hours)) : "hours not counted"})`).join("\n") : "No work logged yet.",
      biz && "- " + biz,
    ].filter(Boolean).join("\n");
  }

  function invoiceLines(client) {
    const u = usage(client);
    const when = period(client) ? ", " + period(client) : "";
    const lines = [];
    if (u.fee) lines.push({ desc: `Monthly retainer${when} (${hoursText(u.included)} included)`, type: "retainer", qty: "1", rate: (u.fee / 100).toFixed(2) });
    if (u.overCents) lines.push({ desc: `Overage hours${when}`, type: "hourly", qty: String(u.over / 100), rate: (u.rate / 100).toFixed(2) });
    return lines;
  }

  // The draft the invoice generator opens with. The sender's settings come from the
  // invoice they used last; the work comes from this retainer.
  function toInvoice(client, sender, draft, saved, today) {
    const used = saved.map((d) => d.number);
    const current = typeof draft?.number === "string" && draft.number ? draft.number : "INV-001";
    const taken = used.includes(current) || !!draft?.lines?.some((l) => l.desc || l.rate);
    return {
      number: taken ? nextNumber(current, used) : current,
      issued: today,
      terms: draft?.terms || "net15",
      client: client.name,
      clientEmail: "",
      discount: "",
      taxPct: draft?.taxPct || "",
      paid: "",
      notes: period(client) ? "Retainer period: " + period(client) : "",
      biz: sender.biz,
      email: sender.email,
      phone: sender.phone,
      payLink: draft?.payLink || "",
      payNote: draft?.payNote || "",
      lines: invoiceLines(client),
    };
  }

  const api = { usable, hundredths, hoursText, inPeriod, usage, period, nextMonth, statusUpdate, invoiceLines, toInvoice };
  if (node) module.exports = api;
  else root.RetainerMath = api;
})(globalThis);
