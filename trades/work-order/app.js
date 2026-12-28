(function () {
  "use strict";
  const KEY = "kelvarion.workorder.v1";
  // The warranty and the signature statement are the contractor's own, so they stay.
  const JOB_FIELDS = ["client", "clientPhone", "address", "date", "status", "description", "notes"];
  const STATUSES = ["Scheduled", "In progress", "Waiting on parts", "Completed", "Completed, items still open"];
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 100;

  const blankLine = () => ({ desc: "", qty: "1" });
  const defaults = () => ({
    client: "", clientPhone: "", address: "", number: "1", date: "", status: STATUSES[0], description: "", notes: "", warranty: "",
    biz: "", phone: "", email: "", license: "",
    terms: "I have seen the work described above. Signing records the visit and does not give up any warranty or legal right.",
    lines: [blankLine()],
  });

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const profile = window.KelvarionProfile;
  const track = (name) => window.kwTrack?.(name);
  let started = false;
  let generated = false;

  // Returns null for anything this page could not have saved.
  function parse(raw) {
    try {
      const data = JSON.parse(raw);
      const out = defaults();
      for (const key of Object.keys(out)) {
        if (key === "lines" || data[key] === undefined) continue;
        if (typeof data[key] !== "string" || data[key].length > MAX_TEXT) return null;
        out[key] = data[key];
      }
      if (!STATUSES.includes(out.status)) out.status = STATUSES[0];
      if (!Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
      out.lines = data.lines.map((l) => {
        const line = blankLine();
        for (const k of Object.keys(line)) {
          if (l[k] === undefined) {
            if (k === "qty") line[k] = undefined;
            continue;
          }
          if (typeof l[k] !== "string" || l[k].length > MAX_CELL) throw new Error("bad line");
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

  profile.seed();
  let state = profile.apply(load());

  // A quote can hand its job over in sessionStorage. Read once, then removed; anything odd is ignored.
  function takeHandoff() {
    try {
      const raw = sessionStorage.getItem("kelvarion.handoff.v1");
      sessionStorage.removeItem("kelvarion.handoff.v1");
      const data = JSON.parse(raw);
      const keys = ["title", "client", "address", "number", "total", "deposit"];
      if (!data || data.v !== 1 || data.to !== "work-order" || keys.some((k) => typeof data[k] !== "string" || data[k].length > 300)) return null;
      return data;
    } catch {
      return null;
    }
  }

  let handoffNote = "";
  const handed = takeHandoff();
  if (handed) {
    const untouched = !state.client && !state.address && !state.description && state.lines.every((l) => !l.desc);
    if (untouched) {
      Object.assign(state, { client: handed.client, address: handed.address, description: handed.title });
      if (handed.number && !state.notes) state.notes = "Quote no. " + handed.number;
      handoffNote = "Filled in from your quote. Add the work to do, the date and the lines.";
    } else {
      handoffNote = "Your saved work order is still here, so nothing from the quote was filled in. Start another work order to use it.";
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
        window.QuoteCalc.fill(input, line[k]);
        input.maxLength = MAX_CELL;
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

  const parts = () => state.lines.filter((l) => l.desc.trim());

  function draw() {
    profile.clearCopy();
    $("s-biz").textContent = state.biz || "Your business name";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("s-number").textContent = state.number ? "No. " + state.number : "";
    $("s-date").textContent = state.date;
    $("s-for").textContent = [state.client && "For " + state.client, state.address, state.clientPhone].filter(Boolean).join(", ");
    $("s-status").textContent = "Status: " + state.status;
    $("s-work-head").hidden = !state.description;
    $("s-description").textContent = state.description;
    $("s-parts").hidden = !parts().length;
    $("s-lines").replaceChildren(...parts().map((l) => {
      const tr = document.createElement("tr");
      // The page takes no copy and no print of a quantity it cannot use. The browser's own print gets words in its place.
      const usable = window.QuoteCalc.fine(l.qty) && !(window.QuoteCalc.num(l.qty) > 1e5);
      tr.append(el("td", l.desc), el("td", usable ? l.qty : "No quantity yet"));
      if (usable) tr.dataset.own = "1";
      return tr;
    }));
    $("s-notes").textContent = state.notes ? "Notes: " + state.notes : "";
    $("s-warranty").textContent = state.warranty ? "Warranty: " + state.warranty : "";
    $("s-terms").textContent = state.terms;
  }

  function update() {
    draw();
    save();
  }

  function render(keep = true) {
    for (const f of fields) {
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    drawLines();
    if (keep) update();
    else draw();
  }

  $("status-pick").replaceChildren(...STATUSES.map((s) => el("option", s)));
  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      profile.set(f.dataset.field, f.value);
      update();
    });
  }

  $("add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) {
      $("status").textContent = `A work order holds ${MAX_LINES} lines.`;
      return;
    }
    state.lines.push(blankLine());
    drawLines();
    update();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear this work order and start the next one? Save the PDF first if you need it.")) return;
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
    track("work_order_started");
    window.kwTrack?.("tool_used", "work-order");
  });

  const written = () => !!(state.description.trim() || parts().length);
  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (generated || !written()) return;
    generated = true;
    track("work_order_generated");
  });

  // Short enough to text to the customer. Their own phone number is left out.
  $("copy-text").addEventListener("click", async () => {
    if (!written()) {
      profile.clearCopy("Describe the work or add a part first.");
      return;
    }
    await profile.copy([
      state.biz,
      ["Work order", state.number && "No. " + state.number, state.client && "for " + state.client].filter(Boolean).join(" "),
      state.address,
      "Status: " + state.status,
      state.description && "Work performed: " + state.description,
      parts().length && "Materials: " + parts().map((l) => (l.qty ? `${l.desc} x ${l.qty}` : l.desc)).join(", "),
      state.notes && "Notes: " + state.notes,
      state.warranty && "Warranty: " + state.warranty,
    ].filter(Boolean).join("\n"));
    track("work_order_text_copied");
  });

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
  if (handoffNote) $("status").textContent = handoffNote;
})();
