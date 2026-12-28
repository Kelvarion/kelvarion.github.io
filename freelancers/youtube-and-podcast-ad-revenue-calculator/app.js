(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.AdRevenueMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.adrevenue.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"views": "100000", "rpm": "4", "downloads": "5000", "episodes": "4", "slots": "2", "cpm": "20", "fill": "75", "cut": "30", "sponsors": "1", "fee": "500", "expenses": "250", "tax": "28", "goal": "2000"});
  const SHARED = {"views": 1000000000.0, "rpm": 1000, "downloads": 100000000.0, "episodes": 1000, "slots": 20, "cpm": 1000, "fill": 100, "cut": 100, "sponsors": 1000, "fee": 10000000.0, "expenses": 10000000.0, "tax": 100, "goal": 10000000.0};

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
  const track = (name) => window.kwTrack?.(name, "ad-revenue");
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

  function viewsNeeded(p) {
    if (p.viewsNeeded !== null) return p.viewsNeeded.toLocaleString("en-US");
    return toCents(state.goal) ? "Enter an RPM, and a tax share under 100%" : "Enter a take-home to see it";
  }

  function figures(p) {
    return {
      "m-youtube": format(p.youtube), "m-podcast": format(p.podcast), "m-sponsorship": format(p.sponsorship), "m-revenue": format(p.revenue),
      "m-annual": format(p.annual), "m-tax": format(p.tax), "m-net": format(p.net), "m-quarter": format(p.quarter), "m-viewsNeeded": viewsNeeded(p),
    };
  }

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${count(num(state.views, 1e9), "view")} at ${money(state.rpm)} RPM; ${count(num(state.downloads, 1e8), "download")}, ${count(num(state.episodes, 1000), "episode")}, ${count(num(state.slots, 20), "slot")} at ${money(state.cpm)}, ${num(state.fill, 100)}% sold, ${num(state.cut, 100)}% share; ${count(num(state.sponsors, 1000), "sponsorship")} at ${money(state.fee)}; expenses ${money(state.expenses)}, tax ${num(state.tax, 100)}%.`;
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
      "Ad income plan (planning estimate)",
      "Total income a month: " + format(p.revenue),
      "Take-home a month: " + format(p.net),
      "Quarterly tax transfer: " + format(p.quarter),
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
