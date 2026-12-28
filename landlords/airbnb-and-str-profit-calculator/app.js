(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { calculate } = window.StrMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.str.v1";
  const HISTORY_KEY = "kelvarion.strs.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 100;

  const defaults = () => ({
    name: "", nightly: "", occupancy: "", stay: "", cleaningFee: "", cleaningCost: "", platform: "", housing: "", utilities: "", supplies: "",
    reserve: "", management: "", invested: "", low: "", peak: "",
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    if (!data || typeof data !== "object") return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (data[f] === undefined) continue;
      if (typeof data[f] !== "string" || data[f].length > MAX_TEXT) return null;
      out[f] = data[f];
    }
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "str-calculator");
  let used = false;
  let printed = false;

  // Keep unreadable data aside instead of letting the next save destroy it.
  function read(key, take) {
    let raw = null;
    const lost = () => key === KEY && window.QuoteCalc.lost();
    try {
      raw = localStorage.getItem(key);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const good = key === KEY && Array.isArray(data) ? null : take(data);
      if (!good) (lost(), localStorage.setItem(key + ".unreadable", raw));
      return good;
    } catch {
      try {
        if (raw) (lost(), localStorage.setItem(key + ".unreadable", raw));
      } catch { /* storage is off */ }
      return null;
    }
  }

  const readList = () => read(HISTORY_KEY, (list) => (Array.isArray(list) ? list.map(clean).filter(Boolean).slice(0, MAX_SAVED) : null)) || [];

  const scenario = window.KelvarionScenario;
  const SHARED = {
    nightly: 1e7, occupancy: 100, stay: 1000, cleaningFee: 1e7, cleaningCost: 1e7, platform: 100, housing: 1e8, utilities: 1e8,
    supplies: 1e8, reserve: 1e8, management: 100, invested: 1e9, low: 100, peak: 100,
  };
  const shared = scenario.decode(location.hash, SHARED);
  // A shared link is shown without ever writing over the visitor's own work.
  const fromLink = !!shared;
  let state = shared ? { ...defaults(), ...shared } : read(KEY, clean) || defaults();

  function save() {
    if (fromLink) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  const NEEDED = "Enter a nightly rate, occupancy and average stay to see the result.";
  const percent = (n) => (n === null ? "Add cash invested" : `${n.toFixed(1)}%`);
  const even = (n) => (n === null ? "Never at these rates" : n > 100 ? "Not reachable, over 100%" : `${n.toFixed(1)}%`);
  const monthly = (cents) => format(Math.round(cents / 12));
  // The table is in whole dollars so three columns fit a phone.
  const whole$ = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const dollars = (cents) => whole$.format(cents / 100);
  const month = (cents) => dollars(cents / 12);
  const ROWS = [
    ["Occupancy", (y) => `${Math.round(y.occupancy * 10) / 10}%`],
    ["Nights booked", (y) => (y.nights / 12).toFixed(1)],
    ["Turnovers", (y) => (y.turnovers / 12).toFixed(1)],
    ["Gross revenue", (y) => month(y.revenue)],
    ["Turnover cleaning", (y) => month(y.cleaning)],
    ["Platform fee", (y) => month(y.platform)],
    ["Management fee", (y) => month(y.management)],
    ["Monthly bills", (y) => month(y.fixed)],
    ["Cash flow", (y) => month(y.cashFlow)],
    ["Revenue a year", (y) => dollars(y.revenue)],
    ["Costs a year", (y) => dollars(y.costs)],
    ["Cash flow a year", (y) => dollars(y.cashFlow)],
    ["Cash-on-cash", (y) => (y.cashOnCash === null ? "n/a" : percent(y.cashOnCash))],
  ];

  function draw() {
    profile.clearCopy();
    const c = calculate(state);
    $("e-name").textContent = state.name;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = c ? "" : NEEDED;
    $("e-month").textContent = c ? monthly(c.base.cashFlow) : "—";
    $("e-annual").textContent = c ? format(c.base.cashFlow) : "—";
    $("e-coc").textContent = c ? percent(c.base.cashOnCash) : "—";
    $("e-breakeven").textContent = c ? even(c.breakEven) : "—";
    $("e-rows").replaceChildren(...ROWS.map(([label, value]) => {
      const tr = document.createElement("tr");
      tr.append(el("td", label), ...["low", "base", "peak"].map((s) => el("td", c ? value(c[s]) : "—")));
      return tr;
    }));
    $("jump-total").textContent = c ? monthly(c.base.cashFlow) : "—";
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function render() {
    for (const f of fields) {
      f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      changed();
    });
  }

  function writeList(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawList();
  }

  const title = (d) => {
    const c = calculate(d);
    return `${d.name || "no name"}` + (c ? `: ${monthly(c.base.cashFlow)} a month` : "");
  };
  const unsaved = () => !!(state.name || calculate(state)) && !readList().some((d) => JSON.stringify(d) === JSON.stringify(clean(state)));

  function start(next, message = "") {
    state = next;
    used = printed = false;
    render();
    save();
    $("status").textContent = message;
  }

  function drawList() {
    $("history").replaceChildren(...readList().map((data, i) => {
      const item = el("li", "");
      const open = el("button", "Open");
      const remove = el("button", "Delete");
      open.type = remove.type = "button";
      open.setAttribute("aria-label", "Open " + title(data));
      remove.setAttribute("aria-label", "Delete " + title(data));
      open.addEventListener("click", () => {
        const saved = readList()[i];
        if (!saved || (unsaved() && !confirm("Open the saved property? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved property ${title(data)}?`)) return;
        const list = readList();
        list.splice(i, 1);
        writeList(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.name.trim() || !calculate(state)) {
      $("status").textContent = "Enter a property name, nightly rate, occupancy and average stay before you save.";
      return;
    }
    const list = readList();
    // Saving the same name again replaces it.
    const i = list.findIndex((d) => d.name === state.name);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeList(list, `Saved ${title(state)}.`);
    track("product_saved");
  });

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (unsaved() && !confirm("Clear this property? It has not been saved.")) return;
    start(defaults());
  });

  const printable = () => !!calculate(state);

  $("print").addEventListener("click", () => {
    if (!printable()) {
      profile.clearCopy(NEEDED);
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !printable()) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const c = calculate(state);
    return [
      "Short-term rental estimate" + (state.name ? ": " + state.name : ""),
      `At ${c.base.occupancy}% occupancy: ${monthly(c.base.cashFlow)} a month, ${format(c.base.cashFlow)} a year`,
      `Gross revenue a year: ${format(c.base.revenue)}`,
      `Costs a year: ${format(c.base.costs)}`,
      c.base.cashOnCash !== null && `Cash-on-cash return: ${percent(c.base.cashOnCash)}`,
      `Break-even occupancy: ${even(c.breakEven)}`,
      `Low ${c.low.occupancy}%: ${monthly(c.low.cashFlow)} a month. Peak ${c.peak.occupancy}%: ${monthly(c.peak.cashFlow)} a month.`,
      "Planning estimate only.",
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!calculate(state)) {
      profile.clearCopy(NEEDED);
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) return drawList();
    if (event.key !== KEY || fromLink) return;
    const next = read(KEY, clean);
    if (!next) return;
    state = next;
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["occupancy", "low", "peak"]);
    track("scenario_link_copied");
  });

  render();
  drawList();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own work in this browser is kept as it was. Use Save to this device to keep this one.";
})();
