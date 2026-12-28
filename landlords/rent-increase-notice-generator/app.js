(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { change, notice } = window.IncreaseMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.increase.v1";
  const HISTORY_KEY = "kelvarion.increases.v1";
  const MAX_SAVED = 10;
  const MAX_TEXT = 200;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const defaults = () => ({
    current: "", next: "", date: today(), effective: "", deadline: "", tenant: "", address: "", biz: "", phone: "", email: "",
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
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "rent-increase");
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

  function draw() {
    profile.clearCopy();
    const c = change(state);
    $("impact").textContent = c.problem || `Up ${format(c.diff)} a month (${c.percent}%), ${format(c.yearly)} more a year if the unit stays rented. ${c.days} days of notice.`;
    $("jump-total").textContent = format(Math.max(c.diff, 0));
    $("n-biz").textContent = state.biz || "Your name or LLC";
    $("n-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("n-date").textContent = state.date;
    const n = notice(state, c, format);
    for (const part of Object.keys(n)) $("n-" + part).textContent = n[part];
    // Figures that do not make an increase are never shown as a notice.
    if (c.problem) {
      $("n-body").textContent = c.problem;
      $("n-starts").textContent = "";
    }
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
      if (f.type !== "date") f.maxLength = MAX_TEXT;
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

  function writeHistory(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Save a PDF instead.";
    }
    drawHistory();
  }

  const title = (d) => [d.tenant || "no tenant name", d.address, format(change(d).next), "from " + (d.effective || "?")].filter(Boolean).join(", ");
  // What makes two notices differ, leaving out the landlord's details.
  const content = (d) => JSON.stringify(Object.keys(defaults()).filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]));
  const unsaved = () => !!(state.tenant || state.next) && !readHistory().some((d) => content(d) === content(state));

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
        if (!saved || (unsaved() && !confirm("Open the saved notice? What is on screen now has not been saved."))) return;
        start(profile.apply(saved), `Opened ${title(saved)}.`);
      });
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved notice ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, remove);
      return item;
    }));
  }

  $("save").addEventListener("click", () => {
    const c = change(state);
    if (c.problem) {
      $("status").textContent = c.problem;
      return;
    }
    const list = readHistory();
    // Saving the same tenant, address and start date again replaces it.
    const i = list.findIndex((d) => d.tenant === state.tenant && d.address === state.address && d.effective === state.effective);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1))}?`)) return;
      list.pop();
    }
    list.unshift(state);
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("notice_saved");
  });

  $("blank").addEventListener("click", () => {
    if (unsaved() && !confirm("Clear this notice? It has not been saved.")) return;
    start(profile.apply(defaults()));
  });

  $("print").addEventListener("click", () => {
    const { problem } = change(state);
    if (problem) {
      profile.clearCopy(problem);
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || change(state).problem) return;
    printed = true;
    track("print_click");
  });

  function summary() {
    const n = notice(state, change(state), format);
    return [
      "Notice of rent increase" + (state.date ? ", " + state.date : ""),
      n.to, n.about, n.body, n.starts, n.reply, n.close,
      [state.biz, state.phone, state.email].filter(Boolean).join("\n"),
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    const { problem } = change(state);
    if (problem) {
      profile.clearCopy(problem);
      return;
    }
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. This does not serve the notice by itself.";
    track("copy_summary");
  });

  window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) return drawHistory();
    if (event.key !== KEY) return;
    const next = read(KEY, clean);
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
