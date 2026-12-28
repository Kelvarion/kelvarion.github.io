(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { target, project } = window.FreelanceMath;
  // Only the copy-to-clipboard helper is used from the shared file.
  const { copy, clearCopy } = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.freelance.v1";
  const MAX_TEXT = 40;

  const defaults = () => ({
    takeHome: "", expenses: "", hoursWeek: "25", vacationWeeks: "4", dayHours: "8",
    federalPct: "12", statePct: "5", sePct: "15.3", price: "", costs: "", projectHours: "",
  });

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "freelance-rate");
  let used = false;
  let printed = false;

  function load() {
    const out = defaults();
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      for (const key of Object.keys(out)) {
        if (data?.[key] !== undefined) out[key] = typeof data[key] === "string" && data[key].length <= MAX_TEXT ? data[key] : "";
      }
    } catch { /* unreadable or blocked storage: start fresh */ }
    return out;
  }

  // A shared link is shown without ever writing over the visitor's own work. A field it leaves out stays empty.
  const SHARED = { takeHome: 1e9, expenses: 1e9, hoursWeek: 168, vacationWeeks: 52, dayHours: 24, federalPct: 100, statePct: 100, sePct: 100, price: 1e9, costs: 1e9, projectHours: 1e5 };
  const shared = scenario.decode(location.hash, SHARED);
  const fromLink = !!shared;
  let state = shared ? { ...Object.fromEntries(Object.keys(SHARED).map((k) => [k, ""])), ...shared } : load();

  function save() {
    if (fromLink) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your numbers. Print or save the summary before you leave.";
    }
  }

  const count = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const results = () => {
    const t = target(state);
    return { t, p: project(state, t?.hourly) };
  };
  const terms = (t) => `Take-home ${format(t.takeHome)}, expenses ${format(t.expenses)}, ${count(t.hours / t.weeks)} billable hours a week for ${count(t.weeks)} weeks, ${count(t.taxPct)}% set aside for tax`;
  const verdict = (p) => {
    if (p.gap === null) return "Enter your target above to compare.";
    if (p.gap === 0) return "This price meets your target rate.";
    return `This price is ${format(Math.abs(p.gap))} ${p.gap > 0 ? "above" : "below"} what your target rate needs for ${count(p.hours)} hours.`;
  };

  function draw() {
    clearCopy();
    const { t, p } = results();
    const typed = (name) => window.QuoteCalc.num(state[name]);
    const over = !t && typed("takeHome") > 0 && (typed("vacationWeeks") >= 52 || typed("federalPct") + typed("statePct") + typed("sePct") >= 100);
    $("s-empty").textContent = over ? "Weeks off must be under 52 and tax under 100%." : "Enter the take-home you want to see your rate.";
    $("s-empty").hidden = !over && !!(t || p);
    $("s-results").hidden = !t;
    $("p-results").hidden = !p;
    $("s-terms").textContent = t ? terms(t) : "";
    $("jump-total").textContent = t ? format(t.hourly) : "-";
    if (t) {
      $("r-hourly").textContent = format(t.hourly);
      $("r-day").textContent = format(t.day);
      $("r-quarter").textContent = format(t.taxQuarter);
      $("r-tax").textContent = format(t.taxYear);
      $("r-revenue").textContent = format(t.revenue);
      $("r-hours").textContent = count(t.hours);
    }
    if (!p) return;
    $("p-effective").textContent = format(p.effective);
    for (const row of document.querySelectorAll(".vs")) row.hidden = !t;
    $("p-percent").textContent = t ? `${p.ofTarget.toFixed(0)}% of it` : "";
    $("p-needed").textContent = t ? format(p.needed) : "";
    $("p-verdict").textContent = verdict(p);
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
      draw();
      save();
      if (used) return;
      used = true;
      track("tool_used");
    });
  }

  $("clear").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (!confirm("Clear these numbers? Save the summary first if you need it.")) return;
    state = defaults();
    printed = false;
    save();
    render();
  });

  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    const { t, p } = results();
    if (printed || !(t || p)) return;
    printed = true;
    track("print_click");
  });

  $("copy-text").addEventListener("click", async () => {
    const { t, p } = results();
    if (!t && !p) {
      clearCopy("Enter your target take-home first.");
      return;
    }
    await copy([
      ...(t ? [
        terms(t),
        `Minimum hourly rate ${format(t.hourly)}, day rate ${format(t.day)}`,
        `Set aside ${format(t.taxQuarter)} a quarter (${format(t.taxYear)} a year)`,
        `Income to bill ${format(t.revenue)} a year`,
      ] : []),
      ...(p ? [`Project: ${format(p.price)} less ${format(p.costs)} costs over ${count(p.hours)} hours = ${format(p.effective)} an hour`, ...(t ? [verdict(p)] : [])] : []),
      "Planning estimates only, not tax or legal advice.",
    ].join("\n"));
    // The shared message is written for customers; this one is for the freelancer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    await scenario.share(state, SHARED);
    track("scenario_link_copied");
  });

  render();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own figures in this browser are kept as they were.";
})();
