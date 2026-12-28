(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { serviceCall } = window.ServiceMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.servicecall.v1";
  const HISTORY_KEY = "kelvarion.servicecalls.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 100;

  const defaults = () => ({
    name: "", miles: "20", perMile: "0.76", techRate: "36", driveMin: "40", onsiteMin: "30", officeMin: "10",
    officeRate: "22", fixed: "15", margin: "50", repairMargin: "50",
  });
  const text = (value) => typeof value === "string" && value.length <= MAX_TEXT;

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    if (!data || typeof data !== "object") return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (data[f] === undefined) continue;
      if (!text(data[f])) return null;
      out[f] = data[f];
    }
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "service-call");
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

  const readHistory = () => read(HISTORY_KEY, (list) => (Array.isArray(list) ? list.map(clean).filter(Boolean).slice(0, MAX_SAVED) : null)) || [];

  const scenario = window.KelvarionScenario;
  const SHARED = { miles: 1e5, perMile: 1e4, techRate: 1e6, driveMin: 1e5, onsiteMin: 1e5, officeMin: 1e5, officeRate: 1e6, fixed: 1e9, margin: 100, repairMargin: 100 };
  const shared = scenario.decode(location.hash, SHARED);
  // A shared link is shown without replacing the visitor's own work.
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

  const money = (cents) => (cents === null ? "—" : format(cents));
  // An entry that counts as zero in the sums is not echoed back.
  const shown = (value) => (window.QuoteCalc.unread?.(value) ? "" : String(value)).trim().replace(/[$%]/g, "").replace(/^-.*/, "") || "0";

  function draw() {
    profile.clearCopy();
    const r = serviceCall(state);
    $("e-name").textContent = state.name;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = !r ? "Enter at least one cost to get a result."
      : r.fee === null ? "Enter a target margin below 100% to get a fee."
      : r.waiveBreakEven === null ? "Enter a repair margin from 1% to 100% to get the waived-fee figures." : "";
    for (const f of ["vehicle", "drive", "onsite", "office", "fixed", "cost", "breakEven", "fee", "feeProfit", "waiveBreakEven", "waiveFee"]) {
      $("e-" + f).textContent = money(r ? r[f] : null);
    }
    $("e-milesNote").textContent = `${shown(state.miles)} mi at $${shown(state.perMile)}`;
    $("e-driveNote").textContent = `${shown(state.driveMin)} min`;
    $("e-onsiteNote").textContent = `${shown(state.onsiteMin)} min`;
    $("e-officeNote").textContent = `${shown(state.officeMin)} min`;
    $("e-marginNote").textContent = `${shown(state.margin)}%`;
    $("e-repairNote").textContent = `${shown(state.repairMargin)}%`;
    $("jump-total").textContent = money(r ? r.fee : null);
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

  function writeHistory(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawHistory();
  }

  const title = (d) => {
    const r = serviceCall(d);
    return (d.name || "no name") + (r && r.fee !== null ? `, fee ${format(r.fee)}` : "");
  };
  // An untouched example is not work to protect.
  const unsaved = () => JSON.stringify(clean(state)) !== JSON.stringify(defaults()) && !readHistory().some((d) => JSON.stringify(d) === JSON.stringify(clean(state)));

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
        if (!saved || (unsaved() && !confirm("Open the saved profile? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved profile ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.name.trim() || !serviceCall(state)) {
      $("status").textContent = "Enter a profile name and at least one cost before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same name again replaces it.
    const i = list.findIndex((d) => d.name === state.name);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("profile_saved");
  });

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (unsaved() && !confirm("Clear this profile? It has not been saved.")) return;
    start(defaults());
  });

  const priced = () => !!serviceCall(state);

  $("print").addEventListener("click", () => {
    if (!priced()) {
      profile.clearCopy("Enter at least one cost first.");
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !priced()) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const r = serviceCall(state);
    return [
      "Service call costing" + (state.name ? ": " + state.name : ""),
      `True cost per truck roll: ${format(r.cost)} (vehicle ${format(r.vehicle)}, drive ${format(r.drive)}, diagnostic ${format(r.onsite)}, office ${format(r.office)}, fixed ${format(r.fixed)})`,
      `Break-even dispatch fee: ${format(r.breakEven)}`,
      r.fee !== null && `Service call fee at ${shown(state.margin)}% margin: ${format(r.fee)}`,
      r.waiveBreakEven !== null && `Fee waived on approved work, ${shown(state.repairMargin)}% repair margin: repair of ${format(r.waiveBreakEven)} covers the visit's cost` + (r.waiveFee === null ? "" : `, ${format(r.waiveFee)} makes up the whole fee`),
      "Estimate only. Not accounting or tax advice.",
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!priced()) {
      profile.clearCopy("Enter at least one cost first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    await scenario.share(state, SHARED);
    track("scenario_link_copied");
  });

  window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) return drawHistory();
    if (event.key !== KEY || fromLink) return;
    const next = read(KEY, clean);
    if (!next) return;
    state = next;
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  render();
  drawHistory();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own work in this browser is kept as it was. Use Save to this device to keep this one.";
})();
