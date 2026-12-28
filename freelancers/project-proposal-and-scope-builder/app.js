(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const { total, priced, unsavedInvoice, toInvoice } = window.ProposalMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.proposal.v1";
  const HISTORY_KEY = "kelvarion.proposals.v1";
  // The invoice generator's own storage, written by "Convert to invoice".
  const INVOICE_KEY = "kelvarion.invoice.v1";
  const INVOICES_KEY = "kelvarion.invoices.v1";
  const INVOICE_URL = "/freelancers/invoice-generator/";
  const MAX_SAVED = 10;
  const MAX_TEXT = 4000;
  const MAX_CELL = 200;
  const MAX_ITEMS = 40;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const blankItem = () => ({ desc: "", when: "", price: "" });
  const defaults = () => ({
    client: "", clientEmail: "", title: "", date: day(), expires: day(30), summary: "", excluded: "", schedule: "", terms: "",
    biz: "", phone: "", email: "", items: [blankItem()],
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    const isText = (v, max) => typeof v === "string" && v.length <= max;
    if (!data || typeof data !== "object" || !Array.isArray(data.items) || !data.items.length || data.items.length > MAX_ITEMS) return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (f === "items" || data[f] === undefined) continue;
      if (!isText(data[f], MAX_TEXT)) return null;
      out[f] = data[f];
    }
    if (!data.items.every((i) => i && ["desc", "when"].every((k) => isText(i[k], MAX_CELL)) && (i.price === undefined || isText(i.price, MAX_CELL)))) return null;
    out.items = data.items.map(({ desc, when, price }) => ({ desc, when, price }));
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "freelance-proposal");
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

  const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);
  const name = (i) => (i.desc || "Deliverable") + (i.when ? ` (${i.when})` : "");
  const ready = () => total(state.items) > 0;

  function drawPreview() {
    $("p-biz").textContent = state.biz || "Your name or studio";
    $("p-contact").textContent = [state.email, state.phone].filter(Boolean).join("  ·  ");
    $("p-date").textContent = state.date;
    $("p-expires").textContent = state.expires && "Good until " + state.expires;
    $("p-client").textContent = [state.client && "Prepared for " + state.client, state.clientEmail].filter(Boolean).join(", ");
    $("p-title").textContent = state.title || "Project title";
    $("p-summary").textContent = state.summary;
    $("p-lines").replaceChildren(...priced(state.items).map((i) => {
      const tr = document.createElement("tr");
      tr.append(el("td", name(i)), el("td", format(toCents(i.price))));
      if (window.QuoteCalc.fine?.(i.price)) tr.dataset.own = "1";
      return tr;
    }));
    $("p-total").textContent = $("jump-total").textContent = format(total(state.items));
    const excluded = lines(state.excluded);
    $("p-excluded").replaceChildren(...excluded.map((text) => el("li", text)));
    $("p-excluded-block").hidden = !excluded.length;
    for (const f of ["schedule", "terms"]) {
      $(`p-${f}`).textContent = state[f];
      $(`p-${f}-block`).hidden = !state[f].trim();
    }
    $("p-sign-client").textContent = "Client approval" + (state.client ? ": " + state.client : "");
    $("p-sign-you").textContent = state.biz || "Freelancer";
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
    $("items").replaceChildren(...state.items.map((item, i) => {
      const row = $("item-row").content.firstElementChild.cloneNode(true);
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
      remove.setAttribute("aria-label", `Remove deliverable ${i + 1}`);
      remove.addEventListener("click", () => {
        state.items.splice(i, 1);
        if (!state.items.length) state.items.push(blankItem());
        drawItems();
        changed();
        $("add-item").focus();
      });
      return row;
    }));
  }

  function render() {
    for (const f of fields) {
      if (f.type !== "date") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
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

  $("add-item").addEventListener("click", () => {
    if (state.items.length >= MAX_ITEMS) {
      $("status").textContent = `A proposal holds ${MAX_ITEMS} deliverables.`;
      return;
    }
    state.items.push(blankItem());
    drawItems();
    changed();
    $("items").lastElementChild.querySelector("input").focus();
  });

  // Saved proposals: the last few, kept in this browser.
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

  const title = (d) => [d.client || "no client name", d.title || "untitled", window.QuoteCalc.gaps(d) ? "a number is missing" : format(total(d.items))].join(", ");
  // What makes two proposals differ, leaving out the sender's details.
  const content = (d) => JSON.stringify(Object.keys(defaults()).filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]));
  const unsaved = () => !!(state.client || state.title || ready()) && !readHistory().some((d) => content(d) === content(state));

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
        if (!saved || (unsaved() && !confirm("Open the saved proposal? What is on screen now has not been saved."))) return;
        start(profile.apply(saved), `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved proposal for ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.client || !state.title) {
      $("status").textContent = "Enter the client name and project title before you save.";
      return;
    }
    const list = readHistory();
    // One proposal per client and title: saving again replaces it.
    const i = list.findIndex((d) => d.client === state.client && d.title === state.title);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("proposal_saved");
  });

  $("blank").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this proposal? It has not been saved.")) return;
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
      $("copy-status").textContent = "Add a priced deliverable first.";
      return;
    }
    const draft = readJson(INVOICE_KEY, null);
    const saved = [readJson(INVOICES_KEY, [])].flat().filter((d) => d && typeof d.number === "string");
    if (unsavedInvoice(draft, saved) && !confirm("The invoice generator holds an invoice you have not saved. Replace it?")) return;
    try {
      // A draft that cannot be read is set aside, not written over.
      const raw = localStorage.getItem(INVOICE_KEY);
      if (raw && !draft) localStorage.setItem(INVOICE_KEY + ".unreadable", raw);
      localStorage.setItem(INVOICE_KEY, JSON.stringify(toInvoice(state, draft, saved, day())));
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
    if (printed || !(ready() || state.title)) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const excluded = lines(state.excluded);
    return [
      ["Proposal", state.title].filter(Boolean).join(": "),
      state.biz && "From: " + state.biz,
      state.client && "For: " + state.client,
      state.date && "Date: " + state.date,
      state.summary,
      ...priced(state.items).map((i) => `- ${name(i)}: ${format(toCents(i.price))}`),
      "Total: " + format(total(state.items)),
      excluded.length && "Not included:\n" + excluded.map((l) => "- " + l).join("\n"),
      state.schedule && "Payment schedule: " + state.schedule,
      state.terms && "Terms: " + state.terms,
      state.expires && "Good until " + state.expires,
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!ready()) {
      profile.clearCopy("Add a priced deliverable first.");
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
