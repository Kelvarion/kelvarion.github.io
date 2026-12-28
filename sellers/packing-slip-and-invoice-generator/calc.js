// Pure quote arithmetic. Money is integer cents everywhere.
(function (root) {
  "use strict";

  const MAX = 1e9; // cap for a single input, keeps totals inside safe integers
  const AMOUNT_CAP = 1e7;

  // "6,5" is six and a half, not sixty-five: one comma before one or two final digits is a
  // decimal comma. Any other comma separates thousands.
  function plain(text) {
    return /^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  }

  // The whole text has to be a number: 3.5, 1,234.50, 1/2, 3 1/2 or 3-1/2, with or without $ or %.
  // Anything else is NaN. The front of a longer text is never taken for the number.
  function read(value) {
    let text = String(value ?? "").replace(/\s+/g, " ").replace(/^[$% ]+|[$% ]+$/g, "").replace(/^- ?\$? ?/, "-");
    const f = /^(?:(\d{1,3}(?:,\d{3})+|\d+)[ -])?(\d+)\/(\d+)$/.exec(text);
    if (f) return Number(f[3]) ? Number((f[1] || "0").replace(/,/g, "")) + Number(f[2]) / Number(f[3]) : NaN;
    if (/^-?\d{1,3}( \d{3})+([.,]\d*)?$/.test(text)) text = text.replace(/ /g, "");
    text = plain(text);
    return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
  }

  // Without a max the value is an amount. An amount over the cap is not cut to it: it counts as nothing.
  function num(value, max) {
    const n = typeof value === "number" ? value : read(value);
    if (!Number.isFinite(n) || n <= 0 || (max === undefined && over(value))) return 0;
    return Math.min(n, max ?? MAX);
  }

  // A typed amount this tool does not take.
  function over(value) {
    return typeof value !== "number" && read(value) > AMOUNT_CAP;
  }

  // True when a box holds text that counts as nothing: not empty, and not a number num() can use.
  function unread(value) {
    return String(value ?? "").trim() !== "" && !(read(value) >= 0);
  }

  // Round half up, tolerant of binary float error (1.005 * 100 = 100.49999...).
  function round(x) {
    return Math.round(x + 1e-7);
  }

  function toCents(value) {
    return round(num(value) * 100);
  }

  function priceLine(line, markupPct) {
    // Rounded once, at the end: 1,000 at $0.385 is $385.00.
    const cost = round(num(line.qty, 1e5) * num(line.unitCost) * 100);
    const price = line.passThrough ? cost : round(cost * (1 + num(markupPct, 1000) / 100));
    return { cost, price };
  }

  function totals(lines, markupPct, depositPct) {
    let cost = 0;
    let total = 0;
    const priced = lines.map((line) => {
      const p = priceLine(line, markupPct);
      cost += p.cost;
      total += p.price;
      return { ...line, ...p };
    });
    const deposit = round((total * num(depositPct, 100)) / 100);
    const profit = total - cost;
    return {
      lines: priced,
      cost,
      total,
      deposit,
      balance: total - deposit,
      profit,
      marginPct: total ? (profit / total) * 100 : 0,
    };
  }

  // What is still owed on a final invoice once the money received is taken off.
  function settle(totalCents, paid) {
    const cents = toCents(paid);
    return { paid: cents, due: Math.max(totalCents - cents, 0), over: Math.max(cents - totalCents, 0) };
  }

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const format = (cents) => money.format(cents / 100 || 0); // never "-$0.00"

  function safePayLink(value) {
    try {
      const url = new URL(String(value || "").trim());
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  // Says so next to a number box whose text cannot be read, once the visitor has left the box.
  // The room sheet of the quote page has messages of its own.
  const BOXES = ["decimal", "numeric"].map((m) => `input[inputmode="${m}"]`).join() + ', input[data-field="prior"]';
  // Counts, not amounts: these may pass the cap.
  const COUNTS = ["views", "downloads", "onHand"];
  let notes = 0;

  function mark(input) {
    // Earlier change orders may add up to a credit, so a minus is right in that one box.
    const text = input.dataset.field === "prior" ? input.value.trim().replace(/^-/, "") : input.value;
    const old = input.nextElementSibling?.dataset.unread ? input.nextElementSibling : null;
    const say = unread(text) ? "Type a number such as 3.5 or 3 1/2" : over(text) && !COUNTS.includes(input.dataset.field) ? "This tool takes amounts up to $10,000,000" : "";
    if (say === (old?.textContent ?? "")) return;
    old?.remove();
    if (!say) {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      input.style.borderColor = "";
      return;
    }
    const note = document.createElement("span");
    note.className = "error";
    note.dataset.unread = "1";
    note.id = "unread-" + ++notes;
    note.style.display = "block";
    note.textContent = say;
    input.after(note);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", note.id);
    input.style.borderColor = "#a3261b";
  }

  // Not while somebody is still typing in the box, except to take a message away.
  function markAll() {
    for (const input of document.querySelectorAll(BOXES)) {
      if (input.closest("#rooms")) continue;
      if (input !== document.activeElement || !(unread(input.value) || over(input.value))) mark(input);
    }
  }

  if (typeof document !== "undefined") {
    const soon = () => setTimeout(markAll, 0);
    for (const type of ["input", "change", "focusout", "click"]) document.addEventListener(type, soon);
    root.addEventListener("load", soon);
    root.addEventListener("storage", soon);
  }

  const api = { num, unread, over, toCents, priceLine, totals, settle, format, safePayLink };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuoteCalc = api;
})(globalThis);
