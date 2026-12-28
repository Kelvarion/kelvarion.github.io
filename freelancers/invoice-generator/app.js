(function () {
  "use strict";
  const { format, safePayLink } = window.QuoteCalc;
  const { TYPES, TERMS, amount, totals, dueDate, nextNumber } = window.InvoiceMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.invoice.v1";
  const HISTORY_KEY = "kelvarion.invoices.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 100;
  const PROFILE_FIELDS = ["biz", "phone", "email"];
  // What the next invoice starts empty. Everything else about the sender carries over.
  const JOB_FIELDS = ["client", "clientEmail", "discount", "paid", "notes"];

  const today = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["discount", "taxPct", "paid"];
  const blankLine = () => ({ desc: "", type: "hourly", qty: "", rate: "" });
  const defaults = () => ({
    number: "INV-001", issued: today(), terms: "net15", client: "", clientEmail: "", discount: "", taxPct: "", paid: "", notes: "",
    biz: "", email: "", phone: "", payLink: "", payNote: "", lines: [blankLine()],
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    const isText = (v, max) => v === undefined || (typeof v === "string" && v.length <= max);
    if (!data || typeof data !== "object" || !Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (f === "lines") continue;
      if (!isText(data[f], MAX_TEXT)) return null;
      if (data[f] !== undefined || NUMBERS.includes(f)) out[f] = data[f];
    }
    if (!Object.hasOwn(TERMS, out.terms)) out.terms = "net15";
    if (!data.lines.every((l) => l && typeof l === "object" && ["desc", "qty", "rate"].every((k) => isText(l[k], MAX_CELL)) && Object.hasOwn(TYPES, l.type))) return null;
    out.lines = data.lines.map((l) => ({ desc: l.desc || "", type: l.type, qty: l.qty, rate: l.rate }));
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "freelance-invoice");
  let used = false;
  let printed = false;

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      const saved = raw && clean(JSON.parse(raw));
      // Keep unreadable data aside instead of letting the next save destroy it.
      if (raw && !saved) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      return saved || defaults();
    } catch {
      try {
        if (raw) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      } catch { /* storage is off */ }
      return defaults();
    }
  }

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  const sum = (d) => totals(d.lines, d.discount, d.taxPct, d.paid);
  const filled = (l) => l.desc || amount(l);
  // A price under a cent is shown as typed, up to four places.
  const unitPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  const counts = (l) => window.QuoteCalc.fine(l.qty) && !(window.QuoteCalc.num(l.qty) > 1e5);
  const quantity = (l) => (l.type === "fixed" ? "" : `${counts(l) ? l.qty || 0 : "—"} ${l.type === "hourly" ? "hr" : "mo"} × ${unitPrice.format(window.QuoteCalc.num(l.rate))}`);
  const termsText = (d) => {
    const due = dueDate(d.issued, d.terms);
    return d.terms === "receipt" ? TERMS.receipt[0] : `${TERMS[d.terms][0]}${due ? ", due " + due : ""}`;
  };

  function drawPreview() {
    const t = sum(state);
    $("i-biz").textContent = state.biz || "Your name or studio";
    $("i-contact").textContent = [state.email, state.phone].filter(Boolean).join("  ·  ");
    $("i-number").textContent = state.number ? "No. " + state.number : "";
    $("i-issued").textContent = state.issued ? "Issued " + state.issued : "";
    $("i-due").textContent = termsText(state);
    $("i-client").textContent = [state.client && "Bill to " + state.client, state.clientEmail].filter(Boolean).join(", ");
    $("i-lines").replaceChildren(...state.lines.filter(filled).map((l) => {
      const tr = document.createElement("tr");
      tr.append(el("td", l.desc || TYPES[l.type]), el("td", quantity(l)), el("td", format(amount(l))));
      if (window.QuoteCalc.fine?.(l.type === "fixed" ? "" : l.qty, l.rate) && !(window.QuoteCalc.num(l.qty) > 1e5)) tr.dataset.own = "1";
      return tr;
    }));
    $("i-sub").textContent = format(t.subtotal);
    $("i-discount").textContent = "-" + format(t.discount);
    $("i-tax").textContent = format(t.tax);
    $("i-tax-label").textContent = `Tax (${(state.taxPct ?? "").trim().replace(/%$/, "")}%)`;
    $("i-total").textContent = format(t.total);
    $("i-paid").textContent = "-" + format(t.paid);
    $("i-sub-row").hidden = !t.discount && !t.tax;
    $("i-discount-row").hidden = !t.discount;
    $("i-tax-row").hidden = !t.tax;
    $("i-paid-row").hidden = !t.paid;
    $("i-due-label").textContent = t.over ? "Paid more than the total" : "Balance due";
    $("i-balance").textContent = $("jump-total").textContent = format(t.over || t.due);

    const link = safePayLink(state.payLink);
    $("link-error").hidden = !state.payLink.trim() || !!link;
    // Nothing owed, nothing to ask for.
    $("i-pay").hidden = !link || !t.due;
    if (link) $("i-link").href = $("i-link").textContent = link;
    else $("i-link").removeAttribute("href");
    $("i-paynote").textContent = t.due ? state.payNote : "";
    $("i-notes").textContent = state.notes;
  }

  function draw() {
    profile.clearCopy();
    drawPreview();
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      const shape = () => {
        row.querySelector(".qty").hidden = line.type === "fixed";
        row.querySelector(".qty-label").textContent = line.type === "retainer" ? "Months" : "Hours";
        row.querySelector(".rate-label").textContent = { hourly: "Rate an hour ($)", fixed: "Fee ($)", retainer: "Fee a month ($)" }[line.type];
      };
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        window.QuoteCalc.fill(input, line[k]);
        if (k !== "type") input.maxLength = MAX_CELL;
        input.addEventListener("input", () => {
          line[k] = input.value;
          // A retainer is nearly always billed for one month.
          if (k === "type" && line.type === "retainer" && !line.qty) row.querySelector('[data-k="qty"]').value = line.qty = "1";
          shape();
          changed();
        });
      }
      shape();
      const remove = row.querySelector(".remove");
      remove.setAttribute("aria-label", `Remove line ${i + 1}`);
      remove.addEventListener("click", () => {
        state.lines.splice(i, 1);
        if (!state.lines.length) state.lines.push(blankLine());
        drawLines();
        changed();
        $("add-line").focus();
      });
      return row;
    }));
  }

  function render() {
    for (const f of fields) {
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawLines();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (PROFILE_FIELDS.includes(f.dataset.field)) profile.set(f.dataset.field, f.value);
      changed();
    });
  }

  $("add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) {
      $("status").textContent = `An invoice holds ${MAX_LINES} lines.`;
      return;
    }
    state.lines.push(blankLine());
    drawLines();
    changed();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  // Saved invoices: the last few, kept in this browser.
  function readHistory() {
    let raw = null;
    try {
      raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      const good = list.map(clean).filter(Boolean);
      if (good.length < list.length) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      return good.slice(0, MAX_SAVED);
    } catch {
      try {
        if (raw) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      } catch { /* storage is off */ }
      return [];
    }
  }

  function writeHistory(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawHistory();
  }

  const title = (d) => [d.number ? "No. " + d.number : "(no number)", d.client || "no client name", window.QuoteCalc.gaps(d) ? "a number is missing" : format(sum(d).total)].join(", ");
  // What makes two invoices differ, leaving out the sender's details.
  const content = (d) => JSON.stringify([d.number, d.issued, d.terms, d.client, d.clientEmail, d.discount, d.taxPct, d.paid, d.notes, d.lines]);
  const unsaved = () => state.lines.some(filled) && !readHistory().some((d) => content(d) === content(state));

  function drawHistory() {
    $("history").replaceChildren(...readHistory().map((data, i) => {
      const item = el("li", "");
      const open = el("button", "Open");
      const remove = el("button", "Delete");
      open.type = remove.type = "button";
      open.setAttribute("aria-label", "Open " + title(data));
      remove.setAttribute("aria-label", "Delete " + title(data));
      open.addEventListener("click", () => {
        const saved = readHistory()[i];
        if (!saved || (unsaved() && !confirm("Open the saved invoice? What is on screen now has not been saved."))) return;
        state = profile.apply(saved);
        used = printed = false;
        render();
        save();
        $("status").textContent = `Opened ${title(state)}.`;
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved invoice ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.lines.some(filled)) {
      $("status").textContent = "Add a line before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same number again replaces it.
    const i = list.findIndex((d) => state.number && d.number === state.number);
    if (i >= 0) {
      if (list[i].client !== state.client && !confirm(`Replace the saved invoice ${title(list[i])}?`)) return;
      list.splice(i, 1);
    } else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("invoice_saved");
  });

  $("new").addEventListener("click", () => {
    if (unsaved() && !confirm("Start the next invoice? This one has not been saved.")) return;
    const fresh = defaults();
    state.number = nextNumber(state.number, readHistory().map((d) => d.number));
    for (const f of JOB_FIELDS) state[f] = fresh[f];
    state.issued = fresh.issued;
    state.lines = fresh.lines;
    used = printed = false;
    render();
    save();
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !sum(state).total) return;
    printed = true;
    track("print_click");
  });

  // What the client needs, short enough to paste into an email or a message.
  function summary() {
    const t = sum(state);
    const link = safePayLink(state.payLink);
    return [
      state.biz,
      ["Invoice", state.number && "No. " + state.number, state.client && "for " + state.client].filter(Boolean).join(" "),
      state.issued && "Issued " + state.issued,
      termsText(state),
      ...state.lines.filter(filled).map((l) => `${l.desc || TYPES[l.type]}: ${format(amount(l))}`),
      t.discount && "Discount: -" + format(t.discount),
      t.tax && "Tax: " + format(t.tax),
      "Total: " + format(t.total),
      t.paid && "Already received: " + format(t.paid),
      t.over ? "Paid more than the total: " + format(t.over) : "Balance due: " + format(t.due),
      t.due && link && "Pay online: " + link,
      t.due && state.payNote,
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!sum(state).total) {
      profile.clearCopy("Add a line with an amount first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a text to a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) return drawHistory();
    if (event.key !== KEY) return;
    let next = null;
    try {
      next = clean(JSON.parse(event.newValue));
    } catch { /* ignore */ }
    if (!next) return;
    state = profile.apply(next);
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  profile.connect(() => {
    profile.apply(state);
    render();
  });
  render();
  drawHistory();
})();
