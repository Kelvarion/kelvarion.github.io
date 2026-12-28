(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem, zeroTax, noTax, empty } = window.HarborMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.harbor.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"priorTax": "18000", "noReturn": "", "fullYear": "", "priorAgi": "95000", "mfs": "", "curTax": "24000", "withheld": "4000", "q1": "3000", "q2": "3000", "q3": "3000", "q4": "0"});
  const SHARED = {"priorTax": 1000000000.0, "noReturn": ["", "1", "2"], "fullYear": ["", "1", "2"], "priorAgi": 10000000000.0, "mfs": ["", "1"], "curTax": 1000000000.0, "withheld": 1000000000.0, "q1": 1000000000.0, "q2": 1000000000.0, "q3": 1000000000.0, "q4": 1000000000.0};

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
  const track = (name) => window.kwTrack?.(name, "safe-harbor");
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

  const prior = (p) => (p.exempt ? "$0.00 (no tax for 2025)" : p.prior === null ? (noTax(state) ? "Does not apply" : "No 2025 return entered") : `${format(p.prior)} (${p.priorPct}%)`);

  function figures(p) {
    const out = { "m-prior": prior(p), "m-current": format(p.current) };
    for (const key of ["required", "installment", "short1", "short2", "short3", "next", "balance"]) out[`m-${key}`] = format(p[key]);
    return out;
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    const p = project(state);
    const small = p.exempt ? ` Nothing is required for 2026, because ${zeroTax(state) ? "your 2025 tax was zero" : "you did not have to file for 2025"}, you were a US citizen or resident for all of 2025, and that tax year covered 12 months (IRS Publication 505).` : p.small ? " You expect to owe under $1,000 after withholding, so no estimated payment is required." : "";
    return `From: 2025 tax ${money(state.priorTax)}, 2025 AGI ${money(state.priorAgi)}, expected 2026 tax ${money(state.curTax)}, withholding ${money(state.withheld)}.${small}`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    for (const [id, text] of Object.entries(figures(p))) $(id).textContent = why ? "—" : text;
    $("no-return").hidden = !empty(state);
    $("full-year").hidden = !noTax(state);
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why;
    $("m-inputs").textContent = why ? "" : inputs();
    $("jump-total").textContent = why ? "—" : format(p.next);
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
      "2026 safe harbor check (rough federal estimate)",
      "Required for the year: " + format(p.required),
      "Pay by January 15, 2027: " + format(p.next),
      "Still due when you file: " + format(p.balance),
      inputs(),
    ].join("\n"));
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["priorTax"]);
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
