(function () {
  "use strict";
  const { format, toCents, safePayLink } = window.QuoteCalc;
  const KEY = "kelvarion.signoff.v1";
  // The payment link is a job field so one customer never gets another's.
  const JOB_FIELDS = ["total", "paid", "payLink", "client", "address", "contract", "date", "description"];
  const COMMON = ["Work area cleaned up", "Debris and leftover material removed", "Everything installed was tested", "Customer shown how to use it", "Manuals, keys and warranty papers handed over"];
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 100;

  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["total", "paid"];
  const blankLine = () => ({ desc: "", note: "", done: false });
  const defaults = () => ({
    total: "", paid: "", payLink: "", payNote: "", client: "", address: "", contract: "", date: "", description: "",
    biz: "", phone: "", email: "", license: "",
    terms: "I walked through the work with the contractor. Items marked to finish are still open. Signing records the walkthrough and does not give up any warranty or legal right.",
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
          if (l[k] === undefined) continue;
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
  profile.seed();
  let state = profile.apply(load());

  // A quote can hand its job over in sessionStorage. Read once, then removed; anything odd is ignored.
  function takeHandoff() {
    try {
      const raw = sessionStorage.getItem("kelvarion.handoff.v1");
      sessionStorage.removeItem("kelvarion.handoff.v1");
      const data = JSON.parse(raw);
      const keys = ["title", "client", "address", "number", "total", "deposit"];
      if (!data || data.v !== 1 || data.to !== "sign-off" || keys.some((k) => typeof data[k] !== "string" || data[k].length > 300)) return null;
      return data;
    } catch {
      return null;
    }
  }

  let handoffNote = "";
  const handed = takeHandoff();
  if (handed) {
    const untouched = !state.total && !state.paid && !state.client && !state.description && state.lines.every((l) => !l.desc && !l.note);
    if (untouched) {
      Object.assign(state, { total: handed.total, client: handed.client, address: handed.address, contract: handed.number, description: handed.title });
      handoffNote = "Filled in from your quote. Enter what has already been paid, then list what you walked through.";
    } else {
      handoffNote = "Your saved sign-off is still here, so nothing from the quote was filled in. Start another sign-off to use it.";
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
    $("status").textContent = `A sheet holds ${MAX_LINES} lines.`;
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        if (k === "done") input.checked = line[k];
        else {
          input.value = line[k];
          input.maxLength = MAX_CELL;
        }
        input.addEventListener("input", () => {
          line[k] = k === "done" ? input.checked : input.value;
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
    const have = new Set(state.lines.map((l) => l.desc.trim().toLowerCase()));
    $("common").replaceChildren(...COMMON.filter((name) => !have.has(name.toLowerCase())).map((name) => {
      const b = el("button", "+ " + name);
      b.type = "button";
      b.addEventListener("click", () => {
        const line = { ...blankLine(), desc: name };
        const empty = state.lines.findIndex((l) => !l.desc && !l.note);
        if (empty >= 0) state.lines[empty] = line;
        else if (state.lines.length < MAX_LINES) state.lines.push(line);
        else return full();
        drawLines();
        update();
        if (!started) {
          track("signoff_started");
          window.kwTrack?.("tool_used", "sign-off");
        }
        started = true;
      });
      return b;
    }));
  }

  function draw() {
    drawCommon();
    const total = toCents(state.total);
    const paid = toCents(state.paid);
    const due = total - paid;
    $("s-biz").textContent = state.biz || "Your business name";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("s-contract").textContent = state.contract ? "Ref. " + state.contract : "";
    $("s-date").textContent = state.date;
    $("s-for").textContent = [state.client && "For " + state.client, state.address].filter(Boolean).join(", ");
    $("s-description").textContent = state.description;
    $("s-lines").replaceChildren(...state.lines.filter((l) => l.desc || l.note).map((l) => {
      const tr = document.createElement("tr");
      tr.append(el("td", [l.desc || "Item", l.note].filter(Boolean).join(": ")), el("td", l.done ? "Done" : "To finish"));
      return tr;
    }));
    // Without a job total there is no balance to state.
    $("s-total-row").hidden = $("s-due-row").hidden = !total;
    $("s-paid-row").hidden = !total && !paid;
    $("s-total").textContent = format(total);
    $("s-paid").textContent = format(paid);
    $("s-due-label").textContent = due < 0 ? "Paid more than the total" : "Balance due";
    $("s-due").textContent = format(Math.abs(due));
    $("jump-total").textContent = total ? format(Math.abs(due)) : "—";

    const link = safePayLink(state.payLink);
    $("link-error").hidden = !state.payLink.trim() || !!link;
    const pay = $("s-pay");
    pay.hidden = !link || due <= 0;
    if (pay.hidden) pay.removeAttribute("href");
    else pay.href = link;
    pay.textContent = `Pay the ${format(due)} balance`;
    $("s-paynote").textContent = state.payNote;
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
    state.lines.push(blankLine());
    drawLines();
    update();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear this sign-off and start the next one? Save the PDF first if you need it.")) return;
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
    track("signoff_started");
    window.kwTrack?.("tool_used", "sign-off");
  });
  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (generated || !(toCents(state.total) || state.lines.some((l) => l.desc.trim()))) return;
    generated = true;
    track("signoff_generated");
  });

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
  if (handoffNote) $("status").textContent = handoffNote;
})();
