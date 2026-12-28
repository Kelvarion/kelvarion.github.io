(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { lineTotal, totals } = window.SlipMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.slip.v1";
  const HISTORY_KEY = "kelvarion.slips.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 1000;
  const MAX_LINES = 50;
  // Shared with the other tools; the rest of the shop details are this page's own.
  const PROFILE_FIELDS = ["biz", "email"];
  const SHOP_FIELDS = ["biz", "email", "site", "policy", "note", "gift"];

  const today = () => new Date().toLocaleDateString("en-CA");
  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["shipping", "tax", "discount"];
  const blankLine = () => ({ item: "", qty: "1", price: "" });
  const defaults = () => ({
    number: "", date: today(), method: "", tracking: "", buyer: "", address: "", shipping: "", tax: "", discount: "", note: "",
    biz: "", site: "", email: "", policy: "", gift: "", lines: [blankLine()],
  });
  const text = (value) => typeof value === "string" && value.length <= MAX_TEXT;

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.lines) || data.lines.length > MAX_LINES) return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (f === "lines") continue;
      if (data[f] === undefined) {
        if (NUMBERS.includes(f)) out[f] = undefined;
        continue;
      }
      if (!text(data[f])) return null;
      out[f] = data[f];
    }
    if (!data.lines.every((l) => l && text(l.item) && ["qty", "price"].every((k) => l[k] === undefined || text(l[k])))) return null;
    out.lines = data.lines.map(({ item, qty, price }) => ({ item, qty, price }));
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "packing-slip");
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

  profile.seed();
  let state = profile.apply(read(KEY, clean) || defaults());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  const filled = (l) => l.item.trim() || lineTotal(l);
  const ready = () => state.lines.some(filled);
  const kind = (d) => (d.gift ? "Packing slip" : "Order receipt");

  function draw() {
    profile.clearCopy();
    const t = totals(state);
    const priced = !state.gift;
    $("s-biz").textContent = state.biz || "Your shop name";
    $("s-contact").textContent = [state.site, state.email].filter(Boolean).join("  ·  ");
    $("s-kind").textContent = kind(state);
    $("jump-kind").textContent = kind(state).toLowerCase();
    $("s-number").textContent = state.number ? "Order " + state.number : "";
    $("s-date").textContent = state.date;
    $("s-ship").textContent = state.buyer || state.address ? ["Ship to", state.buyer, state.address].filter(Boolean).join("\n") : "";
    $("s-method").textContent = [state.method && "Shipping: " + state.method, state.tracking && "Tracking: " + state.tracking].filter(Boolean).join("  ·  ");
    const counts = (l) => window.QuoteCalc.fine(l.qty) && !(window.QuoteCalc.num(l.qty) > 1e5);
    $("s-lines").replaceChildren(...state.lines.filter(filled).map((l) => {
      const row = document.createElement("tr");
      row.append(el("td", l.item || "Item"), el("td", counts(l) ? l.qty || "0" : "—"));
      if (priced) row.append(el("td", format(lineTotal(l))));
      if (window.QuoteCalc.fine?.(l.qty, l.price) && !(window.QuoteCalc.num(l.qty) > 1e5)) row.dataset.own = "1";
      return row;
    }));
    for (const cell of document.querySelectorAll("#slip th.money")) cell.hidden = !priced;
    $("s-count").textContent = priced ? "" : `${t.quantity} ${t.quantity === 1 ? "item" : "items"} in this order`;
    $("s-totals").hidden = !priced;
    // Emptied, not just hidden, so a gift slip holds no prices at all.
    for (const f of ["items", "shipping", "tax", "total"]) $("s-" + f).textContent = priced ? format(t[f]) : "";
    $("s-discount").textContent = priced ? "-" + format(t.discount) : "";
    for (const f of ["shipping", "tax", "discount"]) $(`s-${f}-row`).hidden = !t[f];
    $("s-note").textContent = state.note;
    $("s-policy").textContent = state.policy;
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        window.QuoteCalc.fill(input, line[k]);
        input.maxLength = MAX_TEXT;
        input.addEventListener("input", () => {
          line[k] = input.value;
          changed();
        });
      }
      const remove = row.querySelector(".remove");
      remove.setAttribute("aria-label", `Remove item ${i + 1}`);
      remove.addEventListener("click", () => {
        state.lines.splice(i, 1);
        drawLines();
        changed();
      });
      return row;
    }));
    $("add-line").disabled = state.lines.length >= MAX_LINES;
  }

  function render() {
    for (const f of fields) {
      if (f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    $("gift").checked = !!state.gift;
    drawLines();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      const name = f.dataset.field;
      state[name] = f.value;
      if (PROFILE_FIELDS.includes(name)) profile.set(name, f.value);
      changed();
    });
  }
  $("gift").addEventListener("change", () => {
    state.gift = $("gift").checked ? "yes" : "";
    changed();
  });
  $("add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) return;
    state.lines.push(blankLine());
    drawLines();
    changed();
    $("lines").lastElementChild.querySelector("input").focus();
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

  const title = (d) => `${d.number || "no number"}, ${d.buyer || "no name"}, ${window.QuoteCalc.gaps(d) ? "a number is missing" : format(totals(d).total)}`;
  const unsaved = () => !!(state.number || state.buyer || ready()) && !readHistory().some((d) => JSON.stringify(d) === JSON.stringify(clean(state)));
  const shop = () => Object.fromEntries(SHOP_FIELDS.map((f) => [f, state[f]]));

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
        if (!saved || (unsaved() && !confirm("Open the saved order? What is on screen now has not been saved."))) return;
        start(saved, `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved order ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!state.number.trim() || !ready()) {
      $("status").textContent = "Enter an order number and at least one item before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same order number again replaces it.
    const i = list.findIndex((d) => d.number === state.number);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("product_saved");
  });

  $("new").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this order? It has not been saved.")) return;
    // Your shop details carry over; the buyer's do not.
    start({ ...defaults(), ...shop() });
  });

  $("print").addEventListener("click", () => {
    if (!ready()) {
      profile.clearCopy("Add an item first.");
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
    const t = totals(state);
    const priced = !state.gift;
    return [
      `${kind(state)}${state.number ? ": order " + state.number : ""} (${state.date})`,
      state.biz,
      state.buyer && "Ship to: " + [state.buyer, state.address.replace(/\n+/g, ", ")].filter(Boolean).join(", "),
      ...state.lines.filter(filled).map((l) => `${l.qty || 0} x ${l.item || "Item"}` + (priced ? ` - ${format(lineTotal(l))}` : "")),
      priced && t.shipping && `Shipping: ${format(t.shipping)}`,
      priced && t.tax && `Tax: ${format(t.tax)}`,
      priced && t.discount && `Discount: -${format(t.discount)}`,
      priced && `Order total: ${format(t.total)}`,
      state.method && "Shipping method: " + state.method,
      state.tracking && "Tracking: " + state.tracking,
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!ready()) {
      profile.clearCopy("Add an item first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a trade customer.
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

  profile.connect(() => {
    profile.apply(state);
    // profile.apply also carries fields this page does not use.
    delete state.phone;
    delete state.license;
    render();
  });
  render();
  drawHistory();
})();
