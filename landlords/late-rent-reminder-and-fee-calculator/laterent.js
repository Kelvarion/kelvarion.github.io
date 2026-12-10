// Late rent arithmetic and the reminder wording. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents, num } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  const KINDS = { grace: "Grace-period reminder", followup: "Past-due follow-up", summary: "Written balance summary" };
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

  // Whole days since the due date. Nothing is past due on the due date itself.
  function daysPast(due, today) {
    const days = Math.round((dayOf(today) - dayOf(due)) / DAY);
    return days > 0 ? days : 0;
  }

  const addDays = (iso, days) => (Number.isNaN(dayOf(iso)) ? "" : new Date(dayOf(iso) + days * DAY).toISOString().slice(0, 10));
  const whole = (v) => Math.floor(num(v, 36500));

  // A late fee is charged once, on the unpaid balance, and only after the grace period.
  function charge(v, today) {
    const rent = toCents(v.rent);
    const paid = toCents(v.paid);
    const balance = Math.max(rent - paid, 0);
    const grace = whole(v.grace);
    const days = String(v.days ?? "").trim() === "" ? daysPast(v.due, today) : whole(v.days);
    const type = v.feeType === "percent" ? "percent" : "flat";
    const late = days > grace && balance > 0;
    const fee = !late ? 0 : type === "flat" ? toCents(v.feeFlat) : Math.round((balance * num(v.feeRate, 100)) / 100 + 1e-7);
    return { rent, paid, balance, grace, days, type, late, fee, total: balance + fee, graceEnd: addDays(v.due, grace) };
  }

  // Why a message does not fit the figures yet, or an empty string when it does.
  function blocked(kind, v, c) {
    if (!c.rent) return "Enter the rent due.";
    if (!c.balance) return "Nothing is unpaid, so there is nothing to remind about.";
    if (Number.isNaN(dayOf(v.due))) return "Enter the due date.";
    if (kind === "grace") return c.days > c.grace ? "The grace period has passed. Use the follow-up." : "";
    if (kind === "followup") return c.days > c.grace ? "" : "Still inside the grace period. Use the grace-period reminder.";
    return c.days > 0 ? "" : "Not past due yet.";
  }

  // The email and the text message for one reminder. Only facts the user typed go in.
  function message(kind, v, c, format) {
    const name = v.tenant || "there";
    const where = v.address ? ` for ${v.address}` : "";
    const period = v.period ? ` (${v.period})` : "";
    const days = `${c.days} day${c.days === 1 ? "" : "s"}`;
    const sign = [v.biz, v.phone, v.email].filter(Boolean).join("\n");
    const figures = [
      `Rent due: ${format(c.rent)}`,
      `Paid so far: ${format(c.paid)}`,
      `Unpaid balance: ${format(c.balance)}`,
      c.fee ? `Late fee under the lease: ${format(c.fee)}` : "",
      `Total due: ${format(c.total)}`,
    ].filter(Boolean).join("\n");
    const total = format(c.total);
    const text = {
      grace: {
        subject: `Rent reminder${period}`,
        open: `This is a friendly reminder that rent${where}${period} ${c.days ? "was" : "is"} due on ${v.due}.`
          + (c.grace ? ` The grace period runs through ${c.graceEnd}.` : ""),
        close: "If you have already sent it, thank you, and please ignore this note.",
        sms: `Hi ${name}, a friendly reminder that rent${period} of ${total} ${c.days ? "was" : "is"} due ${v.due}.`
          + (c.grace ? ` Grace period runs through ${c.graceEnd}.` : "") + " Thank you!",
      },
      followup: {
        subject: `Past-due rent${period}: ${total}`,
        open: `I am following up about rent${where}${period}, which was due on ${v.due} and is now ${days} past due.`,
        close: "Please send the balance when you can, or contact me so we can talk about when to expect it. If you think any figure is wrong, tell me and I will check my records.",
        sms: `Hi ${name}, rent${period} is ${days} past due and ${total} is outstanding. Please send it or contact me about timing. Thank you.`,
      },
      summary: {
        subject: `Balance summary${period}: ${total}`,
        open: `Here is my record of the balance${where}${period} as of today. The due date was ${v.due}, ${days} ago.`,
        close: "Please check this against your own records and let me know of any difference. This is a bookkeeping summary, not a legal notice.",
        sms: `Hi ${name}, balance summary${period}: rent ${format(c.rent)}, paid ${format(c.paid)}${c.fee ? `, late fee ${format(c.fee)}` : ""}, total due ${total}.`,
      },
    }[kind];
    return {
      email: [`Subject: ${text.subject}`, `Hi ${name},`, text.open, figures, text.close, `Thank you,\n${sign}`.trim()].join("\n\n"),
      sms: [text.sms, v.biz && `- ${v.biz}`].filter(Boolean).join(" "),
    };
  }

  const api = { KINDS, daysPast, charge, blocked, message };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LateRentMath = api;
})(globalThis);
