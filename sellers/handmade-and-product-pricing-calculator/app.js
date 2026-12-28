(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const { calculate } = window.PricingMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.pricing.v1";
  const HISTORY_KEY = "kelvarion.pricings.v1";
  const MAX_SAVED = 10;
  const MAX_ROWS = 20;
  const MAX_TEXT = 100;

  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["minutes", "hourly", "packaging", "overhead", "margin", "multiplier"];
  const blankRow = () => ({ name: "", cost: "" });
  const defaults = () => ({
    product: "", materials: [blankRow()], minutes: "", hourly: "", packaging: "", overhead: "", setup: "",
    margin: "50", multiplier: "2", fee: "",
  });
  const text = (value) => typeof value === "string" && value.length <= MAX_TEXT;

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    if (!data || typeof data !== "object") return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (data[f] === undefined) {
        if (NUMBERS.includes(f)) out[f] = undefined;
        continue;
      }
      if (f === "materials") {
        const rows = data[f];
        if (!Array.isArray(rows) || rows.length > MAX_ROWS || !rows.every((r) => r && text(r.name) && (r.cost === undefined || text(r.cost)))) return null;
        out[f] = rows.map(({ name, cost }) => ({ name, cost }));
      } else {
        if (!text(data[f])) return null;
        out[f] = data[f];
      }
    }
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "pricing-calculator");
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

  let state = read(KEY, clean) || defaults();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  const percent = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
  const count = (n) => (n === null ? "Never at this price" : `${n} ${n === 1 ? "unit" : "units"}`);
  const problem = (c) => {
    if (c.wholesale !== null) return "";
    return c.cost ? "Enter a wholesale margin below 100% to get a price." : "Enter your materials, time or other costs to get a price.";
  };

  function draw() {
    profile.clearCopy();
    const c = calculate(state);
    const priced = c.wholesale !== null;
    const money = (cents) => (priced ? format(cents) : "—");
    $("e-product").textContent = state.product;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = problem(c);
    $("e-rows").replaceChildren(...state.materials.filter((m) => m.name || toCents(m.cost)).map((m) => {
      const row = el("div", "");
      row.append(el("dt", m.name || "Material"), el("dd", format(toCents(m.cost))));
      if (window.QuoteCalc.fine?.(m.cost)) row.dataset.own = "1";
      return row;
    }));
    for (const f of ["materials", "labor", "packaging", "overhead", "cost"]) $("e-" + f).textContent = format(c[f]);
    for (const f of ["wholesale", "wholesaleProfit", "retail", "retailProfit"]) $("e-" + f).textContent = money(c[f]);
    for (const f of ["wholesaleMargin", "retailMargin", "netMargin"]) $("e-" + f).textContent = priced ? percent(c[f]) : "—";
    for (const f of ["fee", "netProfit"]) $("e-" + f).textContent = money(c[f]);
    for (const row of document.querySelectorAll(".with-fee")) row.hidden = !c.fee;
    for (const row of document.querySelectorAll(".with-setup")) row.hidden = !c.setup;
    for (const f of ["wholesaleUnits", "retailUnits"]) $("e-" + f).textContent = priced ? count(c[f]) : "—";
    $("jump-total").textContent = money(c.retail);
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function drawRows() {
    $("rows").replaceChildren(...state.materials.map((material, i) => {
      const row = el("div", "");
      row.className = "grid material";
      for (const [key, label] of [["name", `Material ${i + 1}`], ["cost", `Cost per item ${i + 1} ($)`]]) {
        const wrap = el("label", label);
        const input = el("input", "");
        input.dataset.row = key;
        input.maxLength = MAX_TEXT;
        if (key === "cost") input.inputMode = "decimal";
        window.QuoteCalc.fill(input, material[key]);
        input.addEventListener("input", () => {
          state.materials[i] = { ...state.materials[i], [key]: input.value };
          changed();
        });
        wrap.append(" ", input);
        row.append(wrap);
      }
      const remove = el("button", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove material ${i + 1}`);
      remove.addEventListener("click", () => {
        state.materials = state.materials.filter((_, j) => j !== i);
        drawRows();
        changed();
      });
      row.append(remove);
      return row;
    }));
    $("add-row").disabled = state.materials.length >= MAX_ROWS;
  }

  function render() {
    for (const f of fields) {
      f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawRows();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      changed();
    });
  }

  $("add-row").addEventListener("click", () => {
    if (state.materials.length >= MAX_ROWS) return;
    state.materials = [...state.materials, blankRow()];
    drawRows();
    changed();
    $("rows").lastElementChild.querySelector("input").focus();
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

  const title = (d) => {
    if (window.QuoteCalc.gaps(d)) return `${d.product || "no name"}, a number is missing`;
    const c = calculate(d);
    return `${d.product || "no name"}` + (c.retail === null ? "" : `, retail ${format(c.retail)}`);
  };
  const unsaved = () => !!(state.product || calculate(state).cost) && !readHistory().some((d) => JSON.stringify(d) === JSON.stringify(clean(state)));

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
    if (!state.product.trim() || !calculate(state).cost) {
      $("status").textContent = "Enter a product name and at least one cost before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same name again replaces it.
    const i = list.findIndex((d) => d.product === state.product);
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
    if (unsaved() && !confirm("Clear this product? It has not been saved.")) return;
    // Your rates are about your business, so they stay.
    const { hourly, margin, multiplier, fee } = state;
    start({ ...defaults(), hourly, margin, multiplier, fee });
  });

  const priced = () => calculate(state).wholesale !== null;

  $("print").addEventListener("click", () => {
    if (!priced()) {
      profile.clearCopy(problem(calculate(state)));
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
    const c = calculate(state);
    return [
      "Product pricing" + (state.product ? ": " + state.product : ""),
      `Unit cost: ${format(c.cost)} (materials ${format(c.materials)}, labor ${format(c.labor)}, packaging ${format(c.packaging)}, overhead ${format(c.overhead)})`,
      `Wholesale: ${format(c.wholesale)}, profit ${format(c.wholesaleProfit)} (${percent(c.wholesaleMargin)} margin)`,
      `Retail: ${format(c.retail)}, profit ${format(c.retailProfit)} (${percent(c.retailMargin)} margin)`,
      c.fee && `Retail after ${format(c.fee)} marketplace fee: profit ${format(c.netProfit)} (${percent(c.netMargin)} margin)`,
      c.setup && `Units to recoup ${format(c.setup)} setup: ${count(c.wholesaleUnits)} wholesale, ${count(c.retailUnits)} retail`,
      "Estimate only.",
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!priced()) {
      profile.clearCopy(problem(calculate(state)));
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
    const next = read(KEY, clean);
    if (!next) return;
    state = next;
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  render();
  drawHistory();
})();
