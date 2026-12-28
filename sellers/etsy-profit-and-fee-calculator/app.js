(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const { US, calculate } = window.EtsyMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.etsy.v1";
  const HISTORY_KEY = "kelvarion.etsys.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 100;

  const defaults = () => ({
    sku: "", price: "", discount: "", shippingCharged: "", shippingCost: "", cogs: "", adSpend: "", offsite: "off", target: "", salesTax: "", ...US,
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
    if (!["off", "15", "12"].includes(out.offsite)) out.offsite = "off";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "etsy-calculator");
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
  const SHARED = {
    price: 1e9, discount: 100, shippingCharged: 1e9, shippingCost: 1e9, cogs: 1e9, adSpend: 1e9, offsite: ["off", "15", "12"], target: 100,
    listing: 1e6, transaction: 100, processing: 100, flat: 1e6, regulatory: 100, salesTax: 100,
  };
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

  const ready = () => toCents(state.price) > 0;
  const percent = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
  const priceText = (cents) => (cents === null ? "Not possible at these rates" : format(cents));

  function draw() {
    profile.clearCopy();
    const c = calculate(state);
    const on = ready();
    $("e-sku").textContent = state.sku;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = on ? "" : "Enter a sale price to see this sale. The break-even price works without one.";
    const money = (cents) => (on ? format(cents) : "—");
    $("e-item").textContent = money(c.item);
    $("e-charged").textContent = money(c.charged);
    for (const f of Object.keys(c.fees)) $("e-" + f).textContent = money(c.fees[f]);
    $("e-offsite-row").hidden = state.offsite === "off";
    $("e-regulatory-row").hidden = !c.fees.regulatory;
    $("e-ads-row").hidden = !c.ads;
    for (const f of ["etsy", "shipping", "goods", "ads", "cost", "net"]) $("e-" + f).textContent = money(c[f]);
    $("e-margin").textContent = on ? percent(c.margin) : "—";
    $("e-breakeven").textContent = priceText(c.breakEven);
    $("e-target-row").hidden = c.target === null;
    $("e-target-label").textContent = `Price for ${c.target}% net margin`;
    $("e-target").textContent = c.target === null ? "" : priceText(c.targetPrice);
    $("jump-total").textContent = money(c.net);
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
      if (f.tagName !== "SELECT") f.maxLength = MAX_TEXT;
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

  $("reset-fees").addEventListener("click", () => {
    Object.assign(state, US);
    render();
    save();
    $("status").textContent = "US fees restored.";
  });

  function writeHistory(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawHistory();
  }

  const title = (d) => `${d.sku || "no name"}, ${format(toCents(d.price))}, net ${format(calculate(d).net)}`;
  const content = (d) => JSON.stringify(Object.keys(defaults()).map((f) => d[f]));
  const unsaved = () => !!(state.sku || ready()) && !readHistory().some((d) => content(d) === content(state));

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
        if (!saved || (unsaved() && !confirm("Open the saved product? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved product ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.sku.trim() || !ready()) {
      $("status").textContent = "Enter a product name and a sale price before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same name again replaces it.
    const i = list.findIndex((d) => d.sku === state.sku);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("product_saved");
  });

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (unsaved() && !confirm("Clear this product? It has not been saved.")) return;
    // Fee rates are about your shop, so they stay.
    const fees = Object.fromEntries(Object.keys(US).map((f) => [f, state[f]]));
    start({ ...defaults(), ...fees });
  });

  $("print").addEventListener("click", () => {
    if (!ready()) {
      profile.clearCopy("Enter a sale price first.");
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !ready()) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const c = calculate(state);
    return [
      "Etsy costing" + (state.sku ? ": " + state.sku : ""),
      `Sale: ${format(c.item)} item + ${format(c.charged)} shipping`,
      `Etsy fees: ${format(c.etsy)}`,
      `Total cost: ${format(c.cost)}`,
      `Net profit: ${format(c.net)} (${percent(c.margin)} margin)`,
      `Break-even sale price: ${priceText(c.breakEven)}`,
      c.target !== null && `Price for ${c.target}% margin: ${priceText(c.targetPrice)}`,
      "Estimate only.",
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!ready()) {
      profile.clearCopy("Enter a sale price first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["target"]);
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
