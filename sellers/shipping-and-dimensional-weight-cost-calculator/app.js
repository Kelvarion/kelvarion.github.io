(function () {
  "use strict";
  const { format, num } = window.QuoteCalc;
  const { weights, shipping } = window.ShippingMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.shipping.v1";
  const HISTORY_KEY = "kelvarion.shippings.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 100;

  const defaults = () => ({
    name: "", length: "14", width: "12", height: "11", lb: "2", oz: "8", carrier: "usps", divisor: "139", over: "1728",
    price: "30", cogs: "8", packaging: "1.25", label: "9", charge: "", feePct: "10", fixedFee: "0.45", margin: "20",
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
  const track = (name) => window.kwTrack?.(name, "shipping");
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
  const presets = [...$("preset").options];
  const SHARED = {
    carrier: presets.map((o) => o.value),
    length: 1e5, width: 1e5, height: 1e5, lb: 1e5, oz: 1e5, divisor: 1e6, over: 1e9, price: 1e9, cogs: 1e9, packaging: 1e8,
    label: 1e8, charge: 1e8, feePct: 100, fixedFee: 1e8, margin: 100,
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

  const money = (cents) => (cents === null ? "—" : format(cents));
  const inches = (n) => `${Math.round(n * 100) / 100} in`;
  const pounds = (n) => n === null ? "—" : `${Math.round(n * 100) / 100} lb`;
  const margin = (s) => (s === null || s.marginPct === null ? "—" : `${s.marginPct.toFixed(1)}%`);

  // The carrier chosen, as long as the numbers are still its own. UPS daily rates and FedEx share theirs.
  function carrier() {
    const numbers = `${num(state.divisor, 1000)}|${num(state.over, 1e7)}`;
    return presets.find((o) => o.dataset.rule === numbers && (o.value === state.carrier || o.value === "usps")) || presets.at(-1);
  }

  function rule() {
    const o = carrier();
    if (o.value) return o.textContent;
    const divisor = num(state.divisor, 1000);
    const over = num(state.over, 1e7);
    return divisor ? `My own numbers: ${divisor}, ${over ? `over ${over.toLocaleString("en-US")} cu in` : "any size"}` : "My own numbers: no divisor";
  }

  function drawRows(r) {
    const columns = r ? [r.paid, r.free, r.requiredSale] : [null, null, null];
    const rows = [
      ["Buyer pays", (s) => money(s.revenue)],
      ["Fees", (s) => money(s.fee)],
      ["Net profit", (s) => money(s.profit)],
      ["Margin", margin],
    ];
    $("e-rows").replaceChildren(...rows.map(([label, cell]) => {
      const row = el("tr", "");
      row.append(el("th", label), ...columns.map((s) => el("td", s ? cell(s) : "—")));
      row.firstChild.scope = "row";
      return row;
    }));
  }

  function draw() {
    profile.clearCopy();
    const w = weights(state);
    const r = shipping(state);
    $("e-name").textContent = state.name;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-box").textContent = w.cubic ? `${w.sides.join(" × ")} in, ${w.cubic.toLocaleString("en-US")} cu in` : "—";
    $("e-rule").textContent = rule();
    $("e-actual").textContent = pounds(w.actual);
    $("e-dim").textContent = w.applies ? pounds(w.dim) : "Does not apply";
    $("e-billable").textContent = pounds(w.billable);
    $("e-flag").textContent = !w.cubic ? "Enter all three sides to check dimensional weight."
      : w.usps && w.actual > 70 ? "USPS does not take parcels over 70 lb."
      : w.usps && w.around > 130 ? `USPS does not take this box: length plus girth is ${inches(w.around)}, and the limit is 130 in.`
      : w.usps && w.around > 108 ? `Length plus girth is ${inches(w.around)}. Over 108 in, USPS Ground Advantage charges its oversized price whatever the weight, and Priority Mail does not take the box.`
      : w.capped ? `Your box size sets the price: USPS charges the 70-pound price, not the price for ${pounds(w.actual)}. A smaller box may cost less.`
      : w.byBox ? `Your box size sets the price: you pay for ${w.dim} lb, not ${pounds(w.actual)}. A smaller box may cost less.`
      : "Billed on actual weight with these settings.";
    $("e-problem").textContent = !r ? "Enter an item price to see profit."
      : r.required === null ? "Fees plus the target margin reach 100%. Lower one of them."
      : r.threshold === null ? "At this goods cost, no order size reaches the target margin. Raise the price or lower the target." : "";
    drawRows(r);
    $("e-threshold").textContent = money(r ? r.threshold : null);
    $("e-items").textContent = r && r.thresholdItems ? `${r.thresholdItems} ${r.thresholdItems === 1 ? "item" : "items"}` : "—";
    $("e-breakEven").textContent = money(r ? r.breakEvenOrder : null);
    $("jump-total").textContent = pounds(w.billable);
  }

  const preset = () => ($("preset").value = carrier().value);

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
    preset();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      preset();
      changed();
    });
  }

  $("preset").addEventListener("change", () => {
    state.carrier = $("preset").value;
    if (!state.carrier) return changed();
    const [divisor, over] = $("preset").selectedOptions[0].dataset.rule.split("|");
    Object.assign(state, { divisor, over });
    render();
    changed();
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

  const title = (d) => `${d.name || "no name"}, ${d.length || "?"} × ${d.width || "?"} × ${d.height || "?"} in`;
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
        if (!saved || (unsaved() && !confirm("Open the saved box? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved box ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.name.trim() || !shipping(state)) {
      $("status").textContent = "Enter a profile name and an item price before you save.";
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
    track("product_saved");
  });

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (unsaved() && !confirm("Clear this box? It has not been saved.")) return;
    start(defaults());
  });

  const priced = () => !!shipping(state);

  $("print").addEventListener("click", () => {
    if (!priced()) {
      profile.clearCopy("Enter an item price first.");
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
    const w = weights(state);
    const r = shipping(state);
    return [
      "Shipping summary" + (state.name ? ": " + state.name : ""),
      w.cubic ? `Box ${w.sides.join(" × ")} in, actual ${pounds(w.actual)}, ${w.billable === null ? "no billable weight: " + $("e-flag").textContent : "billable " + pounds(w.billable)}${w.billable === null ? "" : w.capped ? " (the USPS 70-pound price)" : w.byBox ? " (set by box size)" : ""}` : `Actual weight ${pounds(w.actual)}`,
      `Carrier rule: ${rule()}`,
      `Buyer pays shipping: profit ${format(r.paid.profit)} (${margin(r.paid)} margin) on ${format(r.paid.revenue)}`,
      `Free shipping at the same price: profit ${format(r.free.profit)} (${margin(r.free)} margin)`,
      r.required !== null && `Price needed with free shipping: ${format(r.required)}`,
      r.threshold !== null && `Free shipping over ${format(r.threshold)} keeps the target margin; break-even is ${money(r.breakEvenOrder)}`,
      "Estimate only; carrier rates and fees vary.",
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!priced()) {
      profile.clearCopy("Enter an item price first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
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

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["charge"]);
    track("scenario_link_copied");
  });

  render();
  drawHistory();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own work in this browser is kept as it was. Use Save to this device to keep this one.";
})();
