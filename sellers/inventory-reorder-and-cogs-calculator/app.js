(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { calculate } = window.ReorderMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.reorder.v1";
  const WATCHLIST_KEY = "kelvarion.reorders.v1";
  const MAX_SAVED = 15;
  const MAX_TEXT = 100;

  const defaults = () => ({ sku: "", daily: "", peak: "", lead: "", maxLead: "", onHand: "", landed: "", price: "", cover: "30" });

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
  const track = (name) => window.kwTrack?.(name, "reorder-calculator");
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

  const readList = () => read(WATCHLIST_KEY, (list) => (Array.isArray(list) ? list.map(clean).filter(Boolean).slice(0, MAX_SAVED) : null)) || [];

  const scenario = window.KelvarionScenario;
  const SHARED = { onHand: 1e9, daily: 1e7, peak: 1e7, lead: 3650, maxLead: 3650, cover: 3650, landed: 1e8, price: 1e8 };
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

  const NEEDED = "Enter average daily sales, lead time and units on hand to see your reorder point.";
  const units = (n) => `${n} ${n === 1 ? "unit" : "units"}`;
  const money = (cents) => (cents === null ? "Add costs" : format(cents));
  const days = (n) => `${(Math.floor(n * 10 + 1e-7) / 10).toString()} days`;

  function draw() {
    profile.clearCopy();
    const c = calculate(state);
    $("e-sku").textContent = state.sku;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = c ? "" : NEEDED;
    const show = (id, text) => ($(id).textContent = c ? text() : "—");
    show("e-status", () => c.status);
    show("e-daysLeft", () => days(c.daysLeft));
    show("e-safety", () => units(c.safety));
    show("e-reorderPoint", () => units(c.reorderPoint));
    show("e-quantity", () => units(c.quantity));
    show("e-cash", () => money(c.cash));
    show("e-profit", () => money(c.profit));
    $("e-working").textContent = c
      ? `Safety stock = (${c.peak} peak a day × ${c.maxLead} max days) − (${c.daily} average a day × ${c.lead} average days). Reorder point = (${c.daily} × ${c.lead}) + safety stock. Order = reorder point + (${c.daily} × ${c.cover} days of cover) − ${c.onHand} on hand.`
      : "";
    $("jump-total").textContent = c ? c.status : "—";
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
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawList();
  }

  const title = (d) => {
    const c = calculate(d);
    return `${d.sku || "no name"}` + (c ? `: ${c.status}, ${days(c.daysLeft)} left` : "");
  };
  const unsaved = () => !!(state.sku || calculate(state)) && !readList().some((d) => JSON.stringify(d) === JSON.stringify(clean(state)));

  function start(next, message = "") {
    state = next;
    used = printed = false;
    render();
    save();
    $("status").textContent = message;
  }

  // The most urgent first, then the soonest to run out.
  const RANK = { "Order now": 0, Watch: 1, Healthy: 2 };
  const ranked = () => readList()
    .map((data) => ({ data, c: calculate(data) }))
    .filter((r) => r.c)
    .sort((a, b) => RANK[a.c.status] - RANK[b.c.status] || a.c.daysLeft - b.c.daysLeft);

  function drawSheetList() {
    const rows = ranked();
    $("e-list").hidden = !rows.length;
    $("e-list-rows").replaceChildren(...rows.map(({ data, c }) => {
      const tr = document.createElement("tr");
      tr.append(el("td", data.sku), el("td", c.status), el("td", String(c.quantity)), el("td", money(c.cash)));
      return tr;
    }));
    const due = rows.filter((r) => r.c.status === "Order now");
    const missing = due.filter((r) => r.c.cash === null).length;
    $("e-list-total").textContent = `Cash to restock everything marked Order now: ${format(due.reduce((sum, r) => sum + (r.c.cash || 0), 0))}` + (missing ? ` (${missing} without a cost not counted)` : "");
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
        if (!saved || (unsaved() && !confirm("Open the saved item? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Remove ${title(data)} from the watchlist?`)) return;
        const list = readList();
        list.splice(i, 1);
        writeList(list, "Removed.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
    drawSheetList();
  }

  $("save").addEventListener("click", () => {
    if (!state.sku.trim() || !calculate(state)) {
      $("status").textContent = "Enter a name, daily sales, lead time and units on hand before you save.";
      return;
    }
    const list = readList();
    // Saving the same name again updates it where it is.
    const i = list.findIndex((d) => d.sku === state.sku);
    if (i >= 0) list[i] = state;
    else if (list.length >= MAX_SAVED) {
      $("status").textContent = `The watchlist holds ${MAX_SAVED}. Delete one first.`;
      return;
    } else list.unshift(state);
    writeList(list, `Saved ${title(state)}.`);
    track("product_saved");
  });

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (unsaved() && !confirm("Clear this item? It has not been saved.")) return;
    start({ ...defaults(), cover: state.cover });
  });

  const printable = () => !!calculate(state) || ranked().length > 0;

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
      "Restock check" + (state.sku ? ": " + state.sku : ""),
      `Status: ${c.status}`,
      `On hand: ${units(c.onHand)}, about ${days(c.daysLeft)}`,
      `Safety stock: ${units(c.safety)}`,
      `Reorder point: ${units(c.reorderPoint)}`,
      `Suggested order: ${units(c.quantity)}`,
      c.cash !== null && `Restock cash: ${format(c.cash)}`,
      c.profit !== null && `Expected gross profit before fees: ${format(c.profit)}`,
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
    if (event.key === WATCHLIST_KEY) return drawList();
    if (event.key !== KEY || fromLink) return;
    const next = read(KEY, clean);
    if (!next) return;
    state = next;
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["onHand", "cover", "landed", "price"]);
    track("scenario_link_copied");
  });

  render();
  drawList();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own work in this browser is kept as it was. Use Save to this device to keep this one.";
})();
