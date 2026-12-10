// Late fee arithmetic and the reminder wording. Money is integer cents.
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const { toCents, num } = node ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const TONES = { friendly: "Friendly nudge", firm: "Firm follow-up", final: "Final notice" };
  const DAY = 86400000;

  // Midnight UTC of a real calendar date, or NaN. UTC keeps a clock change from moving the day.
  function dayOf(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return NaN;
    const [y, m, d] = match.slice(1).map(Number);
    const time = Date.UTC(y, m - 1, d);
    const date = new Date(time);
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? time : NaN;
  }

  // Whole days since the due date. Nothing is overdue on the due date itself.
  function daysOverdue(due, today) {
    const days = Math.round((dayOf(today) - dayOf(due)) / DAY);
    return days > 0 ? days : 0;
  }

  // The fee is on what is still unpaid. A monthly percentage is simple, not compounded,
  // and counted by the day with 30 days to a month. A flat fee is charged once.
  function charge(v, today) {
    const amount = toCents(v.amount);
    const paid = Math.min(toCents(v.paid), amount);
    const balance = amount - paid;
    const typed = String(v.days ?? "").trim();
    const days = typed === "" ? daysOverdue(v.due, today) : Math.floor(num(typed, 36500));
    const type = v.feeType === "flat" ? "flat" : "percent";
    let fee = 0;
    if (days && balance) fee = type === "flat" ? toCents(v.feeFlat) : Math.round((balance * num(v.feeRate, 100) * days) / 3000 + 1e-7);
    return { amount, paid, balance, days, type, fee, total: balance + fee };
  }

  function formula(v, c, format) {
    if (!c.fee) return "No late fee added.";
    if (c.type === "flat") return `Flat late fee of ${format(c.fee)}, added once.`;
    return `${format(c.balance)} x ${num(v.feeRate, 100)}% a month x ${c.days} days / 30 = ${format(c.fee)}`;
  }

  // The email and the text message for one tone. Only facts the user typed go in.
  function reminder(tone, v, c, format, link) {
    const number = v.number ? `invoice ${v.number}` : "my invoice";
    const days = `${c.days} day${c.days === 1 ? "" : "s"}`;
    const since = v.due ? `was due on ${v.due} and is now ${days} overdue` : `is now ${days} overdue`;
    const total = format(c.total);
    const parts = [
      c.paid ? `Invoice amount: ${format(c.amount)}\nReceived so far: ${format(c.paid)}` : `Invoice amount: ${format(c.amount)}`,
      c.fee ? `Late fee under our agreed terms: ${format(c.fee)}` : "",
      `Total due now: ${total}`,
    ].filter(Boolean).join("\n");
    const pay = link ? `You can pay here: ${link}` : "";
    const first = v.client ? v.client : "there";
    const from = v.biz || "";
    const sign = [from, v.email, v.phone].filter(Boolean).join("\n");
    const text = {
      friendly: {
        subject: `Quick reminder: ${number}`,
        open: `I hope you're well. A quick reminder that ${number} ${since}. It may simply have slipped through.`,
        close: "If you've already sent payment, thank you, and please ignore this note. If anything on the invoice needs a change, just let me know.",
        bye: "Thanks,",
        sms: `Hi ${first}, a quick reminder that ${number} (${total}) is ${days} overdue.`,
      },
      firm: {
        subject: `Overdue: ${number}, ${total}`,
        open: `I'm following up on ${number}, which ${since}. I haven't received full payment.`,
        close: "Please pay within 7 days, or reply today with the date you will pay. If there is a problem with the invoice, tell me now so we can sort it out.",
        bye: "Regards,",
        sms: `Hi ${first}, ${number} is ${days} overdue and ${total} is outstanding. Please pay within 7 days or reply with a payment date.`,
      },
      final: {
        subject: `Final notice: ${number}, ${total}`,
        open: `This is a final notice for ${number}, which ${since}.`,
        close: "Please pay in full within 7 days of this message. If I do not receive payment or hear from you, I will consider further steps to recover the amount.",
        bye: "Regards,",
        sms: `Final notice, ${first}: ${number} is ${days} overdue. Please pay ${total} within 7 days.`,
      },
    }[tone];
    return {
      subject: text.subject,
      email: [`Subject: ${text.subject}`, `Hi ${first},`, text.open, parts, pay, text.close, `${text.bye}\n${sign}`.trim()].filter(Boolean).join("\n\n"),
      sms: [text.sms, pay, from && `- ${from}`].filter(Boolean).join(" "),
    };
  }

  const api = { TONES, daysOverdue, charge, formula, reminder };
  if (node) module.exports = api;
  else root.LateFeeMath = api;
})(globalThis);
