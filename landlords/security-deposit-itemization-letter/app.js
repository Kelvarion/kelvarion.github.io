(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const { statement } = window.DepositMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.deposit.v1";
  const HISTORY_KEY = "kelvarion.deposits.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 1000;
  const MAX_ITEMS = 60;
  const CATEGORIES = ["Cleaning", "Repairs beyond normal wear and tear", "Unpaid rent", "Unpaid utilities", "Other"];
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const today = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["deposit", "interest"];
  const blankItem = () => ({ category: "Cleaning", desc: "", amount: "" });
  const defaults = () => ({
    tenant: "", address: "", forwarding: "", moveOut: "", date: today(), deposit: "", interest: "", notes: "",
    biz: "", phone: "", email: "", items: [blankItem()],
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    const isText = (v) => typeof v === "string" && v.length <= MAX_TEXT;
    if (!data || typeof data !== "object" || !Array.isArray(data.items) || !data.items.length || data.items.length > MAX_ITEMS) return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (f === "items") continue;
      if (data[f] === undefined) {
        if (NUMBERS.includes(f)) out[f] = undefined;
        continue;
      }
      if (!isText(data[f])) return null;
      out[f] = data[f];
    }
    if (!data.items.every((i) => i && CATEGORIES.includes(i.category) && isText(i.desc) && (i.amount === undefined || isText(i.amount)))) return null;
    out.items = data.items.map(({ category, desc, amount }) => ({ category, desc, amount }));
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "deposit-statement");
  let used = false;
  let printed = false;

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      const saved = raw && clean(JSON.parse(raw));
      // Keep unreadable data aside instead of letting the next save destroy it.
      if (raw && !saved) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      return saved || defaults();
    } catch {
      try {
        if (raw) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      } catch { /* storage is off */ }
      return defaults();
    }
  }

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  const sum = (d) => statement(d.deposit, d.interest, d.items);
  // A deduction whose amount cannot be read stays in the letter, with a dash.
  const listed = (d) => d.items.filter((i) => i.desc || toCents(i.amount) || !window.QuoteCalc.fine(i.amount));
  const label = (i) => (i.desc ? `${i.category}: ${i.desc}` : i.category);
  const ready = () => toCents(state.deposit) > 0;
  const net = (t) => (t.owed ? ["Remaining balance owed", t.owed] : ["Net refund due", t.refund]);
  const intro = (d) => `This statement accounts for the security deposit${d.address ? " for " + d.address : ""}${d.moveOut ? ". Lease end or move-out date: " + d.moveOut : ""}.`;

  function drawPreview() {
    const t = sum(state);
    const [netLabel, cents] = net(t);
    $("d-biz").textContent = state.biz || "Your name or LLC";
    $("d-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("d-date").textContent = state.date;
    $("d-to").textContent = ["To: " + (state.tenant || "(tenant name)"), state.forwarding].filter(Boolean).join("\n");
    $("d-intro").textContent = intro(state);
    const rows = listed(state).map((i) => [label(i), format(toCents(i.amount)), window.QuoteCalc.fine?.(i.amount)]);
    $("d-lines").replaceChildren(...(rows.length ? rows : [["No deductions", format(0)]]).map(([name, amount, own]) => {
      const tr = document.createElement("tr");
      tr.append(el("td", name), el("td", amount));
      if (own) tr.dataset.own = "1";
      return tr;
    }));
    $("d-deposit").textContent = format(t.deposit);
    $("d-interest").textContent = format(t.interest);
    $("d-interest-row").hidden = !t.interest;
    $("d-deductions").textContent = format(t.deductions);
    $("d-net-label").textContent = netLabel;
    $("d-net").textContent = $("jump-total").textContent = format(cents);
    $("jump-label").textContent = t.owed ? "Owed" : "Refund";
    $("d-notes").textContent = state.notes;
  }

  function draw() {
    profile.clearCopy();
    drawPreview();
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function drawItems() {
    $("items").replaceChildren(...state.items.map((item, i) => {
      const row = $("item-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        window.QuoteCalc.fill(input, item[k]);
        if (k !== "category") input.maxLength = MAX_TEXT;
        input.addEventListener("input", () => {
          item[k] = input.value;
          changed();
        });
      }
      const remove = row.querySelector(".remove");
      remove.setAttribute("aria-label", `Remove deduction ${i + 1}`);
      remove.addEventListener("click", () => {
        state.items.splice(i, 1);
        if (!state.items.length) state.items.push(blankItem());
        drawItems();
        changed();
        $("add-item").focus();
      });
      return row;
    }));
  }

  function render() {
    for (const f of fields) {
      if (f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawItems();
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (PROFILE_FIELDS.includes(f.dataset.field)) profile.set(f.dataset.field, f.value);
      changed();
    });
  }

  $("add-item").addEventListener("click", () => {
    if (state.items.length >= MAX_ITEMS) {
      $("status").textContent = `A statement holds ${MAX_ITEMS} deductions.`;
      return;
    }
    state.items.push(blankItem());
    drawItems();
    changed();
    $("items").lastElementChild.querySelector("input").focus();
  });

  // Saved statements: the last few, kept in this browser.
  function readHistory() {
    let raw = null;
    try {
      raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      const good = list.map(clean).filter(Boolean);
      if (good.length < list.length) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      return good.slice(0, MAX_SAVED);
    } catch {
      try {
        if (raw) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      } catch { /* storage is off */ }
      return [];
    }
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
    const [name, cents] = net(sum(d));
    return [d.tenant || "no tenant name", d.address, window.QuoteCalc.gaps(d) ? "a number is missing" : `${name.toLowerCase()} ${format(cents)}`].filter(Boolean).join(", ");
  };
  // What makes two statements differ, leaving out the landlord's details.
  const content = (d) => JSON.stringify(Object.keys(defaults()).filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]));
  const unsaved = () => !!(state.tenant || ready() || listed(state).length) && !readHistory().some((d) => content(d) === content(state));
  // One statement per tenant and unit: saving again replaces it.
  const same = (a, b) => a.tenant === b.tenant && a.address === b.address;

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
        if (!saved || (unsaved() && !confirm("Open the saved statement? What is on screen now has not been saved."))) return;
        start(profile.apply(saved), `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved statement for ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!ready() || !state.tenant) {
      $("status").textContent = "Enter the tenant name and the deposit before you save.";
      return;
    }
    const list = readHistory();
    const i = list.findIndex((d) => same(d, state));
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("statement_saved");
  });

  $("blank").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this statement? It has not been saved.")) return;
    start(profile.apply(defaults()));
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !ready()) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const t = sum(state);
    const [name, cents] = net(t);
    return [
      "Security deposit statement" + (state.date ? ", " + state.date : ""),
      state.biz && "From: " + state.biz,
      "To: " + (state.tenant || "tenant"),
      intro(state),
      "Deposit held: " + format(t.deposit),
      t.interest && "Interest added: " + format(t.interest),
      ...listed(state).map((i) => `- ${label(i)}: ${format(toCents(i.amount))}`),
      "Total deductions: " + format(t.deductions),
      `${name}: ${format(cents)}`,
      state.notes,
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!ready()) {
      profile.clearCopy("Enter the deposit held first.");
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
    let next = null;
    try {
      next = clean(JSON.parse(event.newValue));
    } catch { /* ignore */ }
    if (!next) return;
    state = profile.apply(next);
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  profile.connect(() => {
    profile.apply(state);
    render();
  });
  render();
  drawHistory();
})();
