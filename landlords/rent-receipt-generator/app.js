(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { receipt, addMonth } = window.ReceiptMath;
  // Counting INV-009 to INV-010 works the same for receipts.
  const { nextNumber } = window.InvoiceMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.receipt.v1";
  const HISTORY_KEY = "kelvarion.receipts.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 1000;
  const METHODS = ["Check", "Bank Transfer/ACH", "Zelle", "Cash", "Money Order", "Other"];
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const iso = (y, m, d) => {
    const date = new Date(y, m, d);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const defaults = () => {
    const now = new Date();
    return {
      number: "R-001", datePaid: iso(now.getFullYear(), now.getMonth(), now.getDate()), tenant: "", address: "",
      periodFrom: iso(now.getFullYear(), now.getMonth(), 1), periodTo: iso(now.getFullYear(), now.getMonth() + 1, 0),
      rent: "", lateFee: "", credit: "", paid: "", method: "Check", reference: "", notes: "", biz: "", phone: "", email: "",
    };
  };

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    if (!data || typeof data !== "object" || typeof data.number !== "string") return null;
    const out = defaults();
    for (const f of Object.keys(out)) {
      if (data[f] === undefined) continue;
      if (typeof data[f] !== "string" || data[f].length > MAX_TEXT) return null;
      out[f] = data[f];
    }
    if (!METHODS.includes(out.method)) out.method = "Other";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "rent-receipt");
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

  const period = (d) => (d.periodFrom && d.periodTo ? `${d.periodFrom} to ${d.periodTo}` : d.periodFrom || d.periodTo);
  const method = (d) => `Paid by ${d.method}${d.reference ? ", reference " + d.reference : ""}`;

  function drawPreview() {
    const r = receipt(state);
    $("r-biz").textContent = state.biz || "Your name or LLC";
    $("r-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("r-number").textContent = state.number ? "No. " + state.number : "";
    $("r-date").textContent = state.datePaid ? "Paid " + state.datePaid : "";
    $("r-statement").textContent = `Received from ${state.tenant || "(tenant name)"}: ${format(r.paid)}`;
    $("r-address").textContent = state.address && "For " + state.address;
    $("r-period").textContent = period(state) && "Rental period: " + period(state);
    $("r-rent").textContent = format(r.rent);
    $("r-late").textContent = format(r.lateFee);
    $("r-credit").textContent = "-" + format(r.credit);
    $("r-late-row").hidden = !r.lateFee;
    $("r-credit-row").hidden = !r.credit;
    $("r-due").textContent = format(r.due);
    $("r-paid").textContent = format(r.paid);
    $("r-balance-label").textContent = r.over ? "Paid ahead" : "Balance remaining";
    $("r-balance").textContent = $("jump-total").textContent = format(r.over || r.balance);
    $("r-method").textContent = method(state);
    $("r-notes").textContent = state.notes;
    $("full").hidden = !r.due || r.paid === r.due;
    $("full").textContent = `Paid in full: ${format(r.due)}`;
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

  function render() {
    for (const f of fields) {
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (PROFILE_FIELDS.includes(f.dataset.field)) profile.set(f.dataset.field, f.value);
      changed();
    });
  }

  $("full").addEventListener("click", () => {
    state.paid = (receipt(state).due / 100).toFixed(2);
    render();
    changed();
  });

  // Saved receipts: the last few, kept in this browser.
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

  const title = (d) => [d.number ? "No. " + d.number : "(no number)", d.tenant || "no tenant name", format(receipt(d).paid), d.periodFrom].filter(Boolean).join(", ");
  // What makes two receipts differ, leaving out the landlord's details.
  const content = (d) => JSON.stringify(Object.keys(defaults()).filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]));
  const unsaved = () => !!(state.tenant || receipt(state).paid) && !readHistory().some((d) => content(d) === content(state));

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
        if (!saved || (unsaved() && !confirm("Open the saved receipt? What is on screen now has not been saved."))) return;
        start(profile.apply(saved), `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved receipt ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    if (!receipt(state).paid) {
      $("status").textContent = "Enter the amount paid before you save.";
      return;
    }
    const list = readHistory();
    // Saving the same number again replaces it.
    const i = list.findIndex((d) => state.number && d.number === state.number);
    if (i >= 0) {
      if (list[i].tenant !== state.tenant && !confirm(`Replace the saved receipt ${title(list[i])}?`)) return;
      list.splice(i, 1);
    } else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("receipt_saved");
  });

  const following = () => nextNumber(state.number, readHistory().map((d) => d.number));

  // Same tenant and rent, one month on. Money received is never carried over.
  $("new").addEventListener("click", () => {
    if (unsaved() && !confirm("Start the next receipt? This one has not been saved.")) return;
    const owed = receipt(state).balance;
    const next = {
      ...state, number: following(), datePaid: defaults().datePaid, lateFee: "", credit: "", paid: "", reference: "", notes: "",
      periodFrom: addMonth(state.periodFrom), periodTo: addMonth(state.periodTo),
    };
    start(next, owed ? `The last receipt left ${format(owed)} unpaid. It is not added to this one.` : "");
  });

  $("blank").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this receipt? It has not been saved.")) return;
    start(profile.apply({ ...defaults(), number: following() }));
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !receipt(state).paid) return;
    printed = true;
    track("print_click");
  });

  // What the tenant needs, short enough to text.
  function summary() {
    const r = receipt(state);
    return [
      ["Rent receipt", state.number && "No. " + state.number].filter(Boolean).join(" "),
      state.biz && "From: " + state.biz,
      `Received from ${state.tenant || "tenant"}: ${format(r.paid)}${state.datePaid ? " on " + state.datePaid : ""}`,
      state.address && "For: " + state.address,
      period(state) && "Period: " + period(state),
      "Rent: " + format(r.rent),
      r.lateFee && "Late fee: " + format(r.lateFee),
      r.credit && "Credit or adjustment: -" + format(r.credit),
      r.over ? "Paid ahead: " + format(r.over) : "Balance remaining: " + format(r.balance),
      method(state),
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    if (!receipt(state).paid) {
      profile.clearCopy("Enter the amount paid first.");
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. Paste it into a text to your tenant.";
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
