(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.PrepayMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.prepay.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"price": "49", "discount": "17", "churn": "4", "customers": "100", "feePct": "2.9", "feeFixed": "0.30"});
  const SHARED = {"price": 1000000.0, "discount": 100, "churn": 100, "customers": 10000000.0, "feePct": 50, "feeFixed": 100};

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
  const track = (name) => window.kwTrack?.(name, "prepay");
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

  const percent = (n) => (n === null ? "n/a" : n < 0 ? "None: monthly is ahead even at full price" : `${n.toFixed(1)}%`);

  function figures(p) {
    const out = { "m-breakEven": percent(p.breakEven) };
    for (const key of ["annualPrice", "monthly", "annual", "difference", "dayAnnual", "dayMonthly"]) out[`m-${key}`] = format(p[key]);
    return out;
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${money(state.price)} a month, ${num(state.discount, 100)}% off annually, ${num(state.customers, 1e7)} customers, ${num(state.churn, 100)}% monthly churn, fee ${num(state.feePct, 50)}% plus ${money(state.feeFixed)}.`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    for (const [id, text] of Object.entries(figures(p))) $(id).textContent = why ? "—" : text;
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why;
    $("m-inputs").textContent = why ? "" : inputs();
    $("jump-total").textContent = why ? "—" : format(p.difference);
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
      "Annual vs monthly (planning estimate)",
      "Annual brings in this much more: " + format(p.difference),
      "Largest discount that matches monthly: " + percent(p.breakEven),
      "Cash on day one, annual: " + format(p.dayAnnual),
      inputs(),
    ].join("\n"));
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
