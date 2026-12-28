(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const KEY = "kelvarion.receipt.v1";
  // Money and names that belong to one job, cleared when the next receipt starts.
  const JOB_FIELDS = ["total", "receiptNo", "client", "address", "contract", "description"];
  const KINDS = ["Deposit", "Progress payment", "Milestone payment", "Final payment", "Other"];
  const COMMON = ["Deposit", "Milestone payment", "Final payment"];
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 100;

  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["total"];
  const blankLine = (kind = "Deposit") => ({ date: "", kind, method: "", amount: "" });
  const defaults = () => ({
    total: "", receiptNo: "", client: "", address: "", contract: "", description: "",
    biz: "", phone: "", email: "", license: "",
    terms: "This receipt records money received. It is not an invoice and does not release any right or claim.",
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
            if (k === "amount") line[k] = undefined;
            continue;
          }
          if (typeof l[k] !== "string" || l[k].length > MAX_CELL) throw new Error("bad line");
          line[k] = l[k];
        }
        if (!KINDS.includes(line.kind)) line.kind = "Other";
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
      if (!data || data.v !== 1 || data.to !== "payment-receipt" || keys.some((k) => typeof data[k] !== "string" || data[k].length > 300)) return null;
      return data;
    } catch {
      return null;
    }
  }

  let handoffNote = "";
  const handed = takeHandoff();
  if (handed) {
    const untouched = !state.total && !state.client && state.lines.every((l) => !l.amount && !l.method);
    if (untouched) {
      Object.assign(state, { total: handed.total, client: handed.client, address: handed.address, contract: handed.number, description: handed.title });
      if (handed.deposit) state.lines = [{ ...blankLine("Deposit"), amount: handed.deposit }];
      handoffNote = "Filled in from your quote. The deposit line is the amount quoted: change it to what you actually received.";
    } else {
      handoffNote = "Your saved receipt is still here, so nothing from the quote was filled in. Start another receipt to use it.";
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Print or save the PDF before you close the page.";
    }
  }

  function full() {
    $("status").textContent = `A receipt holds ${MAX_LINES} payments.`;
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        window.QuoteCalc.fill(input, line[k]);
        if (input.tagName === "INPUT") input.maxLength = MAX_CELL;
        input.addEventListener("input", () => {
          line[k] = input.value;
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

  function drawCommon() {
    $("common").replaceChildren(...COMMON.map((kind) => {
      const b = el("button", "+ " + kind);
      b.type = "button";
      b.addEventListener("click", () => {
        const line = blankLine(kind);
        const empty = state.lines.findIndex((l) => !l.amount && !l.method && !l.date);
        if (empty >= 0) state.lines[empty] = line;
        else if (state.lines.length < MAX_LINES) state.lines.push(line);
        else return full();
        drawLines();
        update();
        if (!started) {
          track("receipt_started");
          window.kwTrack?.("tool_used", "payment-receipt");
        }
        started = true;
        $("lines").querySelectorAll("[data-k='amount']")[empty >= 0 ? empty : state.lines.length - 1]?.focus();
      });
      return b;
    }));
  }

  // A line with an amount that cannot be read stays on the sheet, with a dash. It never drops out in silence.
  const shown = (l) => toCents(l.amount) > 0 || !window.QuoteCalc.fine(l.amount) || l.method.trim() || l.date;

  function draw() {
    drawCommon();
    const total = toCents(state.total);
    const paid = state.lines.reduce((sum, l) => sum + toCents(l.amount), 0);
    const left = total - paid;
    $("s-biz").textContent = state.biz || "Your business name";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("s-number").textContent = state.receiptNo ? "Receipt " + state.receiptNo : "";
    $("s-contract").textContent = state.contract ? "Ref. " + state.contract : "";
    $("s-for").textContent = [state.client && "For " + state.client, state.address].filter(Boolean).join(", ");
    $("s-description").textContent = state.description;
    $("s-lines").replaceChildren(...state.lines.filter(shown).map((l) => {
      const tr = document.createElement("tr");
      tr.append(el("td", l.date), el("td", [l.kind, l.method].filter(Boolean).join(", ")), el("td", format(toCents(l.amount))));
      if (window.QuoteCalc.fine?.(l.amount)) tr.dataset.own = "1";
      return tr;
    }));
    $("s-total-row").hidden = !total;
    $("s-due-row").hidden = !total;
    $("s-total").textContent = format(total);
    $("s-paid").textContent = format(paid);
    $("s-due-label").textContent = left < 0 ? "Received more than the contract total" : "Balance remaining";
    $("s-due").textContent = $("jump-total").textContent = format(Math.abs(left));
    $("jump-total").textContent = total ? format(Math.abs(left)) : "—";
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
    if (state.lines.length >= MAX_LINES) return full();
    state.lines.push(blankLine("Progress payment"));
    drawLines();
    update();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear this receipt and start the next one? Save the PDF first if you need it.")) return;
    const fresh = defaults();
    for (const f of JOB_FIELDS) state[f] = fresh[f];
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
    track("receipt_started");
    window.kwTrack?.("tool_used", "payment-receipt");
  });
  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (generated || !state.lines.some((l) => toCents(l.amount) > 0)) return;
    generated = true;
    track("receipt_generated");
  });

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
  if (handoffNote) $("status").textContent = handoffNote;
})();
