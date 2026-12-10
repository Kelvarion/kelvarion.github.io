// Rent increase arithmetic and the notice wording. Money is integer cents.
(function (root) {
  "use strict";
  const { toCents } = typeof module !== "undefined" && module.exports ? require("../quote-tool/calc.js") : root.QuoteCalc;

  // Midnight UTC of a real calendar date, or NaN. UTC keeps a clock change from moving the day.
  function dayOf(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return NaN;
    const [y, m, d] = match.slice(1).map(Number);
    const time = Date.UTC(y, m - 1, d);
    const date = new Date(time);
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? time : NaN;
  }

  // Calendar days from the notice date to the day the new rent starts, or null without both.
  function leadDays(notice, effective) {
    const days = Math.round((dayOf(effective) - dayOf(notice)) / 86400000);
    return Number.isNaN(days) ? null : days;
  }

  // A notice is ready only when it raises the rent from a later day than it is dated.
  function change(v) {
    const current = toCents(v.current);
    const next = toCents(v.next);
    const diff = next - current;
    const days = leadDays(v.date, v.effective);
    const problem = !current || !next ? "Enter the current and new monthly rent."
      : diff <= 0 ? "The new rent must be higher than the current rent."
        : days === null ? "Enter the notice date and the date the new rent starts."
          : days <= 0 ? "The new rent must start after the notice date."
            : "";
    return { current, next, diff, percent: current ? Math.round((diff * 10000) / current) / 100 : 0, yearly: diff * 12, days, problem };
  }

  // The words of the notice, shared by the printed sheet and the text summary.
  function notice(v, c, format) {
    return {
      to: `To: ${v.tenant || "(tenant name)"}`,
      about: `Rental property: ${v.address || "(property address)"}`,
      body: `This is written notice that your monthly rent will change from ${format(c.current)} to ${format(c.next)}, an increase of ${format(c.diff)} (${c.percent}%).`,
      starts: `The new rent applies from ${v.effective || "(start date)"}.`,
      reply: v.deadline ? `Please reply by ${v.deadline}.` : "",
      close: "Please contact me with any questions about this notice.",
    };
  }

  const api = { leadDays, change, notice };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IncreaseMath = api;
})(globalThis);
