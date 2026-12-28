(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.CoachingMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.coaching.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({ sessions: "15", weeks: "46", price: "80", discount: "10", length: "60", prep: "15", overhead: "300", tax: "25", goal: "4000" });
  const SHARED = { sessions: 200, weeks: 52, price: 1e5, discount: 100, length: 1440, prep: 1440, overhead: 1e7, tax: 100, goal: 1e7 };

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
  const track = (name) => window.kwTrack?.(name, "coaching");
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

  const rate = (p) => (p.effective === null ? "n/a" : `${format(p.effective)} an hour`);

  function needed(p) {
    if (p.needed !== null) return String(p.needed);
    return toCents(state.goal) ? "No number of sessions reaches it" : "Enter a goal to see it";
  }

  function figures(p) {
    return {
      "m-each": format(p.each), "m-annual": format(p.annual), "m-monthly": format(p.monthly), "m-effective": rate(p),
      "m-tax": format(p.tax), "m-net": format(p.net), "m-quarter": format(p.quarter), "m-needed": needed(p),
    };
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${num(state.sessions, 200)} sessions a week, ${num(state.weeks, 52)} weeks a year, ${money(state.price)} a session less ${num(state.discount, 100)}%, ${num(state.length, 1440)} minutes plus ${num(state.prep, 1440)} of prep, overhead ${money(state.overhead)} a month, tax ${num(state.tax, 100)}%${toCents(state.goal) ? `, goal ${money(state.goal)}` : ""}.`;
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
    $("jump-total").textContent = why ? "—" : format(p.net);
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
      "Session income plan (planning estimate)",
      "Take-home a month: " + format(p.net),
      "Real hourly rate, before tax: " + rate(p),
      "Quarterly tax transfer: " + format(p.quarter),
      "Sessions a week for your goal: " + needed(p),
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
