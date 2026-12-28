(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { unsavedInvoice, toInvoice } = window.ProposalMath;
  const { quote, asProposal } = window.EventQuoteMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.eventquote.v1";
  const HISTORY_KEY = "kelvarion.eventquotes.v1";
  // The invoice generator's own storage, written by "Convert to invoice".
  const INVOICE_KEY = "kelvarion.invoice.v1";
  const INVOICES_KEY = "kelvarion.invoices.v1";
  const INVOICE_URL = "/freelancers/invoice-generator/";
  const MAX_SAVED = 10;
  const MAX_TEXT = 4000;
  const MAX_CELL = 200;
  const MAX_ITEMS = 30;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["hours", "rate", "flat", "taxPct", "retainerPct"];
  const defaults = () => ({
    client: "", clientEmail: "", eventType: "Wedding", eventDate: "", venue: "", hours: "", rate: "", flat: "", taxPct: "", retainerPct: "",
    balanceDue: "", expires: day(30), notes: "", biz: "", phone: "", email: "", addons: [],
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    const isText = (v, max) => typeof v === "string" && v.length <= max;
    if (!data || typeof data !== "object" || !Array.isArray(data.addons) || data.addons.length > MAX_ITEMS) return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (f === "addons") continue;
      if (data[f] === undefined) {
        if (NUMBERS.includes(f)) out[f] = undefined;
        continue;
      }
      if (!isText(data[f], MAX_TEXT)) return null;
      out[f] = data[f];
    }
    if (!data.addons.every((a) => a && isText(a.desc, MAX_CELL) && ["qty", "price"].every((k) => a[k] === undefined || isText(a[k], MAX_CELL)))) return null;
    out.addons = data.addons.map(({ desc, qty, price }) => ({ desc, qty, price }));
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "event-quote");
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

  const ready = () => quote(state).total > 0;
  const eventLine = (d) => [d.eventType, d.eventDate, d.venue].filter(Boolean).join(", ");

  function drawPreview() {
    const t = quote(state);
    $("q-biz").textContent = state.biz || "Your name or studio";
    $("q-contact").textContent = [state.email, state.phone].filter(Boolean).join("  ·  ");
    $("q-date").textContent = day();
    $("q-expires").textContent = state.expires && "Good until " + state.expires;
    $("q-client").textContent = [state.client && "Prepared for " + state.client, state.clientEmail].filter(Boolean).join(", ");
    $("q-event").textContent = eventLine(state);
    $("q-lines").replaceChildren(...t.items.map((i) => {
      const tr = document.createElement("tr");
      tr.append(el("td", i.desc), el("td", format(i.cents)));
      return tr;
    }));
    for (const f of ["subtotal", "tax", "retainer", "balance"]) $("q-" + f).textContent = format(t[f]);
    $("q-total").textContent = $("jump-total").textContent = format(t.total);
    $("q-subtotal-row").hidden = $("q-tax-row").hidden = !t.tax;
    $("q-retainer-row").hidden = !t.retainer;
    $("q-balance-row").hidden = !t.retainer && !state.balanceDue;
    $("q-balance-label").textContent = "Balance due" + (state.balanceDue ? " by " + state.balanceDue : "");
    $("q-notes").textContent = state.notes;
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

  function drawItems() {
    $("addons").replaceChildren(...state.addons.map((item, i) => {
      const row = $("addon-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        window.QuoteCalc.fill(input, item[k]);
        input.maxLength = MAX_CELL;
        input.addEventListener("input", () => {
          item[k] = input.value;
          changed();
        });
      }
      const remove = row.querySelector(".remove");
      remove.setAttribute("aria-label", `Remove add-on ${i + 1}`);
      remove.addEventListener("click", () => {
        state.addons.splice(i, 1);
        drawItems();
        changed();
      });
      return row;
    }));
  }

  function render() {
    for (const f of fields) {
      if (f.type !== "date" && f.tagName !== "SELECT") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawItems();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (PROFILE_FIELDS.includes(f.dataset.field)) profile.set(f.dataset.field, f.value);
      changed();
    });
  }

  for (const button of document.querySelectorAll("[data-preset]")) {
    button.addEventListener("click", () => {
      if (state.addons.length >= MAX_ITEMS) {
        $("status").textContent = `A quote holds ${MAX_ITEMS} add-ons.`;
        return;
      }
      state.addons.push({ desc: button.dataset.preset, qty: "", price: "" });
      drawItems();
      changed();
      $("addons").lastElementChild.querySelector(button.dataset.preset ? '[data-k="price"]' : '[data-k="desc"]').focus();
    });
  }

  // Saved quotes: the last few, kept in this browser.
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

  const title = (d) => [d.client || "no client name", d.eventDate || d.eventType, window.QuoteCalc.gaps(d) ? "a number is missing" : format(quote(d).total)].join(", ");
  // What makes two proposals differ, leaving out the sender's details.
  const content = (d) => JSON.stringify(Object.keys(defaults()).filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]));
  const unsaved = () => !!(state.client || state.venue || ready()) && !readHistory().some((d) => content(d) === content(state));

  function start(next, message = "") {
    state = next;
    used = printed = false;
    render();
    save();
    $("status").textContent = message;
  }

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
        if (!saved || (unsaved() && !confirm("Open the saved quote? What is on screen now has not been saved."))) return;
        start(profile.apply(saved), `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved quote for ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.client || !ready()) {
      $("status").textContent = "Enter the client name and a price before you save.";
      return;
    }
    const list = readHistory();
    // One quote per client, event type and date: saving again replaces it.
    const i = list.findIndex((d) => d.client === state.client && d.eventType === state.eventType && d.eventDate === state.eventDate);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("quote_saved");
  });

  $("blank").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this quote? It has not been saved.")) return;
    start(profile.apply(defaults()));
  });

  const readJson = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };

  $("convert").addEventListener("click", () => {
    if (!ready()) {
      $("copy-status").textContent = "Add a price first.";
      return;
    }
    const draft = readJson(INVOICE_KEY, null);
    const saved = [readJson(INVOICES_KEY, [])].flat().filter((d) => d && typeof d.number === "string");
    if (unsavedInvoice(draft, saved) && !confirm("The invoice generator holds an invoice you have not saved. Replace it?")) return;
    try {
      // A draft that cannot be read is set aside, not written over.
      const raw = localStorage.getItem(INVOICE_KEY);
      if (raw && !draft) localStorage.setItem(INVOICE_KEY + ".unreadable", raw);
      const invoice = toInvoice(asProposal(state), draft, saved, day());
      // This quote's tax, not the last invoice's.
      localStorage.setItem(INVOICE_KEY, JSON.stringify({ ...invoice, taxPct: state.taxPct }));
    } catch {
      $("copy-status").textContent = "This browser is not letting the tools share data. Type the invoice in by hand.";
      return;
    }
    track("convert_invoice");
    location.href = INVOICE_URL;
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !ready()) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const t = quote(state);
    return [
      "Quote" + (state.biz ? " from " + state.biz : ""),
      state.client && "For: " + state.client,
      eventLine(state),
      ...t.items.map((i) => `- ${i.desc}: ${format(i.cents)}`),
      t.tax && "Tax: " + format(t.tax),
      "Total: " + format(t.total),
      t.retainer && "Retainer to book: " + format(t.retainer),
      (t.retainer || state.balanceDue) && `Balance${state.balanceDue ? " due by " + state.balanceDue : ""}: ${format(t.balance)}`,
      state.notes,
      state.expires && "Good until " + state.expires,
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!ready()) {
      profile.clearCopy("Add a price first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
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
