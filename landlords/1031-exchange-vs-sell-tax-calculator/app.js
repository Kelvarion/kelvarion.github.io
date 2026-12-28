(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.ExchangeMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.exchange.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"sale": "400000", "sellCosts": "28000", "loan": "180000", "basis": "220000", "dep": "60000", "replace": "450000", "newLoan": "250000", "gainPct": "15", "recapPct": "25", "statePct": "5", "niitPct": "0"});
  const SHARED = {"sale": 1000000000.0, "sellCosts": 1000000000.0, "loan": 1000000000.0, "basis": 1000000000.0, "dep": 1000000000.0, "replace": 1000000000.0, "newLoan": 1000000000.0, "gainPct": 40, "recapPct": 25, "statePct": 20, "niitPct": 3.8};

  function load() {
    const out = defaults();
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY));
    } catch {
      // Storage is off or the draft cannot be read: start from the example.
    }
    for (const f of Object.keys(out)) if (saved?.[f] !== undefined) out[f] = typeof saved[f] === "string" && saved[f].length <= MAX_TEXT ? saved[f] : "";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "1031");
  let used = false;
  let printed = false;

  profile.seed();
  const shared = scenario.decode(location.hash, SHARED);
  // A shared link is shown without ever writing over the visitor's own work.
  const fromLink = !!shared;
  // A field the link leaves out stays empty, so the visitor's example figures never mix in.
  let state = shared ? { ...Object.fromEntries(Object.keys(SHARED).map((k) => [k, ""])), ...shared } : load();

  function save() {
    if (fromLink) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work.";
    }
  }

  const day = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };

  const swap = (p, n) => (p.exchange ? format(n) : "Enter a replacement price");

  function figures(p) {
    const out = {};
    for (const key of ["gain", "recapture", "sellTax", "cashAfter"]) out[`m-${key}`] = format(p[key]);
    for (const key of ["boot", "nowTax", "deferred", "added", "kept", "newBasis"]) out[`m-${key}`] = swap(p, p[key]);
    return out;
  }

  // A sale below basis is not stopped, but the reader is told what happens to the loss.
  function lossNote(p) {
    if (!p.loss) return "";
    return `This sale is ${format(p.loss)} below your adjusted basis: a loss, so there is no gain to tax.`
      + (p.exchange ? " In an exchange you cannot deduct the loss now. It is added to the basis of the replacement." : "")
      + " A plain sale may let you deduct it. Ask your accountant before you choose.";
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: sale ${money(state.sale)}, basis ${money(state.basis)}, depreciation ${money(state.dep)}, replacement ${money(state.replace)} with a ${money(state.newLoan)} loan; rates ${num(state.gainPct, 40)}%, ${num(state.recapPct, 25)}%, state ${num(state.statePct, 20)}%, investment income ${num(state.niitPct, 3.8)}%.`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    for (const [id, text] of Object.entries(figures(p))) $(id).textContent = why ? "—" : text;
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why || lossNote(p);
    $("m-inputs").textContent = why ? "" : inputs();
    $("jump-total").textContent = why ? "—" : format(p.deferred);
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

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (!confirm("Go back to the example figures?")) return;
    state = defaults();
    used = printed = false;
    render();
    save();
  });

  // True, or false after saying why the figures cannot be used yet.
  function usable() {
    const why = problem(state);
    if (why) profile.clearCopy(why);
    return !why;
  }

  $("print").addEventListener("click", () => {
    if (usable()) window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || problem(state)) return;
    printed = true;
    track("print_click");
  });

  $("copy-text").addEventListener("click", async () => {
    if (!usable()) return;
    const p = project(state);
    await profile.copy([
      "Sell or exchange (rough planning estimate)",
      "Tax if you sell: " + format(p.sellTax),
      "Tax due now with an exchange: " + swap(p, p.nowTax),
      "Tax deferred: " + swap(p, p.deferred),
      lossNote(p),
      inputs(),
    ].filter(Boolean).join("\n"));
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    await scenario.share(state, SHARED);
    track("scenario_link_copied");
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY || fromLink) return;
    state = load();
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  profile.connect(draw);
  render();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own figures in this browser are kept as they were.";
})();
