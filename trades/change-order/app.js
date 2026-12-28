(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { changeTotals } = window.TradeMath;
  const KEY = "kelvarion.changeorder.v1";
  const JOB_FIELDS = ["description", "reason", "original", "prior", "days", "client", "address", "contract", "date", "payment"];
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 100;

  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["original"];
  const blankLine = () => ({ desc: "", kind: "", qty: "1", price: "", credit: false });
  const defaults = () => ({
    description: "", reason: "", original: "", prior: "", markup: "", taxPct: "", taxOn: "all", days: "", payment: "", client: "", address: "", number: "1", contract: "", date: "",
    biz: "", phone: "", email: "", license: "",
    terms: "Work on this change starts after both signatures. All other terms of the original agreement stay as they are.",
    lines: [blankLine()],
  });

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name);
  let started = false;
  let generated = false;

  // Returns null for anything this page could not have saved.
  function parse(raw) {
    try {
      const data = JSON.parse(raw);
      const out = defaults();
      for (const key of Object.keys(out)) {
        if (key === "lines") continue;
        if (data[key] === undefined) {
          if (NUMBERS.includes(key)) out[key] = undefined;
          continue;
        }
        if (typeof data[key] !== "string" || data[key].length > MAX_TEXT) return null;
        out[key] = data[key];
      }
      if (!Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
      out.lines = data.lines.map((l) => {
        const line = blankLine();
        for (const k of Object.keys(line)) {
          if (l[k] === undefined) {
            if (k === "qty" || k === "price") line[k] = undefined;
            continue;
          }
          if (typeof l[k] !== typeof line[k] || String(l[k]).length > MAX_CELL) throw new Error("bad line");
          line[k] = l[k];
        }
        return line;
      });
      return out;
    } catch {
      return null;
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const saved = parse(raw);
      // Keep unreadable data aside instead of letting the next save destroy it.
      if (raw && !saved) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      return saved || defaults();
    } catch {
      return defaults();
    }
  }

  const profile = window.KelvarionProfile;
  const totals = () => changeTotals(state.lines, state.original, state);
  const KINDS = { labor: "Labor: ", materials: "Materials: " };
  profile.seed();
  let state = profile.apply(load());

  // A quote can hand its job over in sessionStorage. Read once, then removed; anything odd is ignored.
  function takeHandoff() {
    let raw = null;
    try {
      raw = sessionStorage.getItem("kelvarion.handoff.v1");
      sessionStorage.removeItem("kelvarion.handoff.v1");
      const data = JSON.parse(raw);
      const keys = ["title", "client", "address", "number", "total", "deposit"];
      if (!data || data.v !== 1 || data.to !== "change-order" || keys.some((k) => typeof data[k] !== "string" || data[k].length > 300)) return null;
      return data;
    } catch {
      return null;
    }
  }

  let handoffNote = "";
  const handed = takeHandoff();
  if (handed) {
    const untouched = !state.original && !state.client && !state.description && state.lines.every((l) => !l.desc && !l.price);
    if (untouched) {
      Object.assign(state, { original: handed.total, client: handed.client, address: handed.address, contract: handed.number });
      handoffNote = "Filled in from your quote" + (handed.title ? ": " + handed.title : "") + ". Check the original contract total, then list what is changing.";
    } else {
      handoffNote = "Your saved change order is still here, so nothing from the quote was filled in. Start another change order to use it.";
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Print or save the PDF before you close the page.";
    }
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        if (k === "credit") input.checked = line[k];
        else {
          window.QuoteCalc.fill(input, line[k]);
          if (input.tagName === "INPUT") input.maxLength = MAX_CELL;
        }
        input.addEventListener("input", () => {
          line[k] = k === "credit" ? input.checked : input.value;
          update();
        });
      }
      row.querySelector(".remove").addEventListener("click", () => {
        state.lines.splice(i, 1);
        if (!state.lines.length) state.lines.push(blankLine());
        drawLines();
        update();
        $("add-line").focus();
      });
      return row;
    }));
  }

  function draw() {
    profile.clearCopy();
    const t = totals();
    $("s-biz").textContent = state.biz || "Your business name";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("s-number").textContent = state.number ? "No. " + state.number : "";
    $("s-date").textContent = state.date;
    $("s-for").textContent = [state.client && "For " + state.client, state.address].filter(Boolean).join(", ");
    $("s-contract").textContent = state.contract ? "Changes quote or contract " + state.contract : "";
    $("s-description").textContent = state.description;
    $("s-reason").textContent = state.reason ? "Reason: " + state.reason : "";
    // A line whose own boxes cannot be used stays on the sheet, and its amount turns into a dash.
    const { fine, num } = window.QuoteCalc;
    const counts = (l) => fine(l.qty) && !(num(l.qty) > 1e5);
    const usable = (l) => counts(l) && fine(l.price);
    const markupFits = fine(state.markup) && !(num(state.markup) > 1000);
    $("s-lines").replaceChildren(...t.lines.filter((l) => l.desc || l.amount || !usable(l)).map((l) => {
      const tr = document.createElement("tr");
      tr.append(el("td", (KINDS[l.kind] || "") + (l.desc || "Item") + (l.credit ? " (credit)" : "")), el("td", counts(l) ? l.qty : "—"), el("td", format(l.amount)));
      if (usable(l) && markupFits) tr.dataset.own = "1";
      return tr;
    }));
    $("s-change").textContent = $("jump-total").textContent = format(t.change);
    $("s-original").textContent = format(t.original);
    $("s-revised").textContent = format(t.revised);
    $("s-prior").textContent = format(t.prior);
    $("s-current").textContent = format(t.current);
    $("s-subtotal").textContent = format(t.subtotal);
    $("s-tax").textContent = format(t.tax);
    $("s-original-row").hidden = $("s-revised-row").hidden = !t.original;
    $("s-prior-row").hidden = $("s-current-row").hidden = !t.original || !t.prior;
    $("s-subtotal-row").hidden = $("s-tax-row").hidden = !t.tax;
    $("s-days").textContent = !state.days ? "" : "Added to the schedule: " + (fine(state.days) && !(num(state.days) > 10000) ? state.days + (state.days.trim() === "1" ? " working day." : " working days.") : "no number of days yet.");
    $("s-payment").textContent = state.payment ? "Payment: " + state.payment : "";
    $("s-terms").textContent = state.terms;
  }

  function update() {
    draw();
    save();
  }

  function render(keep = true) {
    for (const f of fields) {
      if (f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawLines();
    if (keep) update();
    else draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      profile.set(f.dataset.field, f.value);
      update();
    });
  }

  $("add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) {
      $("status").textContent = `A change order holds ${MAX_LINES} lines.`;
      return;
    }
    state.lines.push(blankLine());
    drawLines();
    update();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear this change order and start the next one? Save the PDF first if you need it.")) return;
    const fresh = defaults();
    for (const f of JOB_FIELDS) state[f] = fresh[f];
    const n = parseInt(state.number, 10);
    state.number = Number.isFinite(n) ? String(n + 1) : "";
    state.lines = fresh.lines;
    started = generated = false;
    render();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    const next = parse(event.newValue);
    if (!next) return;
    state = profile.apply(next);
    render(false);
    $("status").textContent = "Updated with changes made in another tab.";
  });

  document.querySelector(".editor").addEventListener("input", () => {
    if (started) return;
    started = true;
    track("change_order_started");
    window.kwTrack?.("tool_used", "change-order");
  });
  // The website offer appears only once a priced change order has been printed or copied.
  const offerSite = () => { if (totals().lines.some((l) => l.amount)) $("next-studio").hidden = false; };
  window.addEventListener("beforeprint", offerSite);
  $("copy-text").addEventListener("click", offerSite);
  $("print").addEventListener("click", () => window.print());

  // Short enough to text to the customer.
  $("copy-text").addEventListener("click", async () => {
    const t = totals();
    if (!t.lines.some((l) => l.amount)) {
      profile.clearCopy("Add a priced line first.");
      return;
    }
    await profile.copy([
      state.biz,
      ["Change order", state.number && "No. " + state.number, state.client && "for " + state.client].filter(Boolean).join(" "),
      state.description,
      "This change: " + format(t.change) + (t.tax ? " (includes " + format(t.tax) + " tax)" : ""),
      t.original && "New contract total: " + format(t.revised),
      state.days && "Added working days: " + state.days,
      state.payment && "Payment: " + state.payment,
    ].filter(Boolean).join("\n"));
    track("change_order_text_copied");
  });
  window.addEventListener("beforeprint", () => {
    if (generated || !totals().lines.some((l) => l.amount)) return;
    generated = true;
    track("change_order_generated");
  });

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
  if (handoffNote) $("status").textContent = handoffNote;
})();
