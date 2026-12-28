// Pure quote arithmetic. Money is integer cents everywhere.
(function (root) {
  "use strict";

  const MAX = 1e9; // cap for a single input, keeps totals inside safe integers
  const AMOUNT_CAP = 1e7;

  // "6,5" is six and a half, not sixty-five: one comma before one or two final digits is a decimal
  // comma. Any other comma is a thousands mark, and those stand in whole groups of three. A comma
  // anywhere else stays, so the text is not a number.
  function plain(text) {
    if (/^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text)) return text.replace(/\./g, "").replace(",", ".");
    return /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(text) ? text.replace(/,/g, "") : text;
  }

  // The whole text has to be a number: 3.5, 1,234.50, 1/2, 3 1/2 or 3-1/2, with or without $ or %.
  // A plus in front means nothing more. Anything else is NaN. The front of a longer text is never
  // taken for the number.
  function read(value) {
    let text = String(value ?? "").replace(/\s+/g, " ").replace(/^[$% ]+|[$% ]+$/g, "");
    text = text.replace(/^\+ ?\$? ?(?=[\d.,])/, "").replace(/^- ?\$? ?/, "-");
    const f = /^(?:(\d{1,3}(?:,\d{3})+|\d+)[ -])?(\d+)\/(\d+)$/.exec(text);
    if (f) return Number(f[3]) ? Number((f[1] || "0").replace(/,/g, "")) + Number(f[2]) / Number(f[3]) : NaN;
    if (/^-?\d{1,3}( \d{3})+([.,]\d*)?$/.test(text)) text = text.replace(/ /g, "");
    text = plain(text);
    return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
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
    // A quantity over the limit is not cut to it: it counts as nothing, and the box is marked.
    const qty = num(line.qty) > 1e5 ? 0 : num(line.qty);
    const exact = qty * num(line.unitCost) * 100;
    // Each is rounded once, at the end: 1,000 at $0.385 is $385.00. The price comes from the exact cost.
    const cost = round(exact);
    const price = line.passThrough ? cost : round(exact * (1 + num(markupPct, 1000) / 100));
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

  // ---- The page part. Nothing below runs outside a page.
  // Every number box. The room sheet of the quote page has messages of its own.
  const BOXES = ["decimal", "numeric"].map((m) => `input[inputmode="${m}"]`).join() + ', input[data-field="prior"], input[data-asked]';
  // Counts, not amounts: these may pass the cap.
  const COUNTS = ["views", "downloads", "onHand"];
  let notes = 0;

  // A box a shared link did not hold (scenario.js marks it) or a saved draft (fill marks it): it is asked for, never counted as 0.
  const lacks = (input) => !!input.dataset.asked && !input.value.trim();
  const REFUSED = "This link could not be read, so none of it was used. Ask the sender for a new link or type the figures yourself.";
  const refused = () => !!document.documentElement.dataset.link;
  const holder = (input) => (input.dataset.asked === "draft" ? "saved draft" : "link");

  // Puts a saved value in its box. A number the draft does not hold is undefined and stays so, also when the page
  // saves again, until the visitor types it.
  function fill(input, value) {
    input.value = value ?? "";
    if (value === undefined) input.dataset.asked = "draft";
    else if (input.dataset.asked === "draft") delete input.dataset.asked;
  }

  // True when a saved entry lacks a number, in itself or in one of its lines.
  const gaps = (entry) => Object.values(entry).some((v) => v === undefined || (Array.isArray(v) && v.some((l) => l && typeof l === "object" && Object.values(l).includes(undefined))));

  // What the browser holds under this name, or null. Anything that is not a saved draft is set aside and said in words.
  function draft(key) {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (data && typeof data === "object" && !Array.isArray(data)) return data;
    } catch { /* said below */ }
    lost();
    localStorage.setItem(key + ".unreadable", raw);
    return null;
  }

  // Said once, above the form, when a saved draft cannot be read.
  function lost() {
    if (typeof document === "undefined" || document.getElementById("draft-lost")) return;
    let at = main().querySelector("input, textarea, select");
    while (at && at.parentElement !== main()) at = at.parentElement;
    const note = Object.assign(document.createElement("p"), { id: "draft-lost", className: "error" });
    note.setAttribute("role", "status");
    note.textContent = "The draft saved in this browser could not be read, so this form starts empty.";
    if (at) at.before(note);
    else main().prepend(note);
    // Some pages open with numbers of their own. The visitor is told whose they are.
    setTimeout(() => {
      if ([...main().querySelectorAll("input[inputmode]")].some((i) => i.value.trim() && i.value.trim() !== "1")) note.textContent += " The numbers in it now came with the page. They are not yours.";
    }, 0);
  }

  // What is wrong with a box, in words, or an empty string.
  function fault(input) {
    if (lacks(input) && input.dataset.last) return `The link says ${input.dataset.last}. Check it with the sender, then type it here`;
    if (lacks(input)) return (refused() ? "" : `The ${holder(input)} did not hold this. `) + "Type it, or 0 if there is none";
    // Earlier change orders may add up to a credit, so a minus is right in that one box.
    const text = input.dataset.field === "prior" ? input.value.trim().replace(/^-/, "") : input.value;
    if (unread(text)) return "Type a number such as 3.5 or 3 1/2";
    const max = Number(input.dataset.max) || (COUNTS.includes(input.dataset.field) ? MAX : AMOUNT_CAP);
    if (!(read(text) > max)) return "";
    if (!input.dataset.max && max === AMOUNT_CAP) return "This tool takes amounts up to $10,000,000";
    return `This ${input.dataset.k === "qty" ? "tool takes quantities" : "box takes numbers"} up to ${max.toLocaleString("en-US")}`;
  }

  // Says so next to the box, once the visitor has left it.
  function mark(input) {
    const old = input.nextElementSibling?.dataset.unread ? input.nextElementSibling : null;
    const say = fault(input);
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
      if (input !== document.activeElement || !fault(input)) mark(input);
    }
  }

  // While a box the answer depends on cannot be used, the page shows no figure, copies none and saves none.
  // data-apart: no figure depends on the box. data-part: a part of the page with its own answer.
  // data-own: a line whose own boxes are fine, so its amount stays. data-verdict: a conclusion or a label
  // that turns with the answer; its value is what stands there meanwhile.
  const main = () => document.querySelector("main") || document.body;
  const stops = () => [...document.querySelectorAll(BOXES)].filter((i) => !i.closest("#rooms, [hidden]") && (lacks(i) || !i.closest("[data-apart]")) && fault(i));
  // A link is one whole: a box it did not hold stops every part.
  const partOf = (e) => (e.dataset.asked && lacks(e) ? null : e.closest("[data-part]")) || main();

  function nameOf(input) {
    const label = input.closest("label") || input.labels?.[0];
    const copy = label?.cloneNode(true);
    copy?.querySelectorAll("input, select, small, button, .error, .hint").forEach((e) => e.remove());
    const name = (copy?.textContent || input.getAttribute("aria-label") || "a box").replace(/\s+/g, " ").replace(/ ?\([^)]*\)\s*$/, "").trim();
    const kind = ["k", "row", "key"].find((k) => input.dataset[k]);
    if (!kind || /\d$/.test(name)) return name;
    const alike = [...document.querySelectorAll(`input[data-${kind}="${input.dataset[kind]}"]`)];
    return `${name}, ${kind === "key" ? "applicant" : "line"} ${alike.indexOf(input) + 1}`;
  }

  // The boxes a link did not hold, in one sentence. told: the visitor has already read that the link was refused.
  // The last box of an older link is asked for with the reason: such a link cannot show whether it is whole.
  function missing(told, bad = stops()) {
    const last = bad.find((i) => lacks(i) && i.dataset.last);
    const older = last ? `This is an older link, and an older link can lose its last digits on the way. Its last box is \u201c${nameOf(last)}\u201d, and the link says ${last.dataset.last}. Check that with the sender, then type it here.` : "";
    return [gone(told, bad.filter((i) => i !== last)), older].filter(Boolean).join(" ");
  }

  function gone(told, bad) {
    const from = bad.find(lacks);
    const names = bad.filter(lacks).map((i) => `\u201c${nameOf(i)}\u201d`);
    if (!names.length) return "";
    const all = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0];
    const type = names.length > 1 ? "Type them, or 0 where there is none." : "Type it, or 0 if there is none.";
    return refused() ? `${told ? "" : REFUSED + " "}Still empty: ${all}. ${type}` : `The ${holder(from)} did not hold ${all}. ${type}`;
  }

  function sentence(all) {
    const bad = all.filter((i) => !lacks(i));
    const ask = missing(false, all);
    return [bad.length && wrong(bad), ask].filter(Boolean).join(" ");
  }

  function wrong(bad) {
    const list = bad.slice(0, 3).map((i) => `\u201c${nameOf(i)}\u201d: ${fault(i).replace(/^T/, "t")}`);
    return `No figure until ${bad.length > 1 ? "these boxes are" : "this box is"} right. ${list.join(". ")}.`;
  }

  // Text the page came with. Only text written by a script can be a figure.
  const fixed = new WeakMap();
  const covered = new Map();
  const SKIP = "script, style, option, textarea, #history, #entries, #starters, #rooms, #status, [data-own], [data-unread], [data-stop], #copy-status, #print-status, .chips";
  const MONEY = /[-\u2212+]?\$\d[\d,]*(\.\d+)?|\d[\d,]*(\.\d+)?%/g;
  const NUMBER = /\d{4}-\d\d-\d\d|[A-Z][a-z]{2,8}\.? \d{1,2}(, \d{4})?(?![\d.,]*[\d%])|[-\u2212+]?\$?\d[\d,]*(\.\d+)?%?/g;
  const ONLY = /^\s*[-\u2212+]?\$?\d[\d,]*(\.\d+)?( ?(%|[a-z][a-z .]{0,14}))?\s*$/;
  let letter;

  function hide(node) {
    const text = node.data;
    const verdict = node.parentElement.closest("[data-verdict]");
    if (verdict) return text.trim() && (verdict.dataset.verdict || "\u2014");
    // A value is a figure even when it is a word, such as "Profitable now".
    if (node.parentElement.closest("dd, #jump-total")) return text.trim() && "\u2014";
    // On a letter or a quote the visitor's own words hold numbers too, such as a street address.
    letter ??= !!document.querySelector("main textarea[data-field]");
    const alone = ONLY.test(text);
    if ((node.parentElement.closest("label, legend, button, h1, h2, h3, th, dt") && !(node.parentElement.id && (alone || !letter))) || (letter && !alone)) return text.replace(MONEY, "\u2014");
    return text.replace(NUMBER, (found, a, b, c, at) => {
      if (/^\d{4}-|^[A-Z]/.test(found) || /[A-Za-z]-?$/.test(text.slice(0, at))) return found;
      return /^20\d\d$/.test(found) && text.trim() !== found ? found : "\u2014";
    });
  }

  let said = null;
  function unsay() {
    if (!said) return;
    if (said.made) said.element.remove();
    else if (said.element.textContent === said.text) said.element.textContent = "";
    said = null;
  }

  function say(bad) {
    const text = sentence(bad);
    const part = partOf(bad[0]);
    const place = part.querySelector('[id$="-problem"]');
    if (said && (said.part !== part || (place && said.element !== place))) unsay();
    if (!said) {
      const element = place || Object.assign(document.createElement("p"), { className: "error" });
      if (!place) {
        element.dataset.stop = "1";
        element.setAttribute("role", "status");
        const sheet = part.querySelector(".preview article");
        const live = part.querySelector("[aria-live]");
        if (sheet || !live) (sheet || part).prepend(element);
        else (live.closest("[hidden]") || live).before(element);
      }
      said = { element, part, made: !place };
    }
    said.text = text;
    if (said.element.textContent !== text) said.element.textContent = text;
    said.element.hidden = false;
  }

  function cover() {
    const bad = stops();
    if (!bad.length && !covered.size && !said) return;
    const parts = [...new Set(bad.map(partOf))];
    const whole = parts.find((p) => !p.dataset.part);
    for (const [node, [was, now]] of covered) {
      if (node.isConnected && (whole || parts.some((p) => p.contains(node))) && !node.parentElement.closest("[data-own]")) continue;
      if (node.data === now) node.data = was;
      covered.delete(node);
    }
    if (!bad.length) return unsay();
    for (const part of whole ? [whole] : parts) {
      const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        if ((!/\d/.test(node.data) && !node.parentElement.closest("[data-verdict], dd, #jump-total")) || fixed.get(node) === node.data || node.parentElement.closest(SKIP) || node.parentElement === said?.element) continue;
        const was = node.data;
        const now = hide(node);
        if (now === was) continue;
        node.data = now;
        covered.set(node, [was, now]);
      }
    }
    const box = document.getElementById("summary-box");
    if (box) box.hidden = true;
    const summary = document.getElementById("summary");
    if (summary && "value" in summary) summary.value = "";
    say(bad);
  }

  // The buttons that copy, print, export, save or carry figures to another page.
  const TAKES = /^(full|print|print-rate|quick-print|copy-text|copy-link|export-csv|save|save-job|save-prices|convert|invoice|receipt|proposal|got-deposit|to-(change-order|work-order|receipt|sign-off))$/;
  function guard(event) {
    const button = event.target.closest?.("button, a");
    if (!button || !(TAKES.test(button.id) || button.closest("#reminders"))) return;
    const part = partOf(button);
    const bad = stops().filter((i) => !part.dataset.part || !partOf(i).dataset.part || partOf(i) === part);
    if (!bad.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    markAll();
    cover();
    bad[0].focus();
    const status = document.getElementById("copy-status") || document.getElementById("print-status") || document.getElementById("status");
    if (status) status.textContent = sentence(bad);
  }

  if (typeof document !== "undefined" && document.createTreeWalker) {
    const start = document.createTreeWalker(main(), NodeFilter.SHOW_TEXT);
    for (let node = start.nextNode(); node; node = start.nextNode()) fixed.set(node, node.data);
    const soon = () => setTimeout(() => (markAll(), cover()), 0);
    for (const type of ["input", "change", "focusout", "click"]) document.addEventListener(type, soon);
    // The page's own scripts have drawn by the time an event gets here.
    document.addEventListener("input", cover);
    document.addEventListener("click", guard, true);
    root.addEventListener("load", soon);
    root.addEventListener("storage", soon);
    new MutationObserver(cover).observe(main(), { subtree: true, childList: true, characterData: true });
    soon();
  }

  // True when none of the texts stops a line: each is empty or a number this tool takes.
  const fine = (...values) => values.every((v) => v !== undefined && !unread(v) && !over(v));

  const api = { num, unread, over, fine, toCents, priceLine, totals, settle, format, safePayLink, missing, REFUSED, fill, gaps, draft, lost };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuoteCalc = api;
})(globalThis);
