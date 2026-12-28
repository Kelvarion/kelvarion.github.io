(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.ManagementMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.management.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"rent": "1500", "units": "4", "vacancy": "5", "turnovers": "1", "renewals": "3", "feePct": "9", "leasePct": "75", "renewalFee": "200", "otherFees": "0", "keptHours": "1", "hours": "10", "turnHours": "12", "value": "35", "selfCosts": "600"});
  const SHARED = {"rent": 10000000.0, "units": 10000, "vacancy": 100, "turnovers": 10000, "renewals": 10000, "feePct": 100, "leasePct": 300, "renewalFee": 1000000.0, "otherFees": 10000000.0, "keptHours": 744, "hours": 744, "turnHours": 1000, "value": 10000, "selfCosts": 10000000.0};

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
  const track = (name) => window.kwTrack?.(name, "self-manage");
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

  const breakEven = (p) => (p.breakEven === null ? "n/a" : p.breakEven < 0 ? "None: your costs alone are higher" : `${format(p.breakEven)} an hour`);

  function figures(p) {
    return {
      "m-collected": format(p.collected), "m-monthlyFees": format(p.monthlyFees), "m-leasing": format(p.leasing), "m-manager": format(p.manager),
      "m-self": format(p.self), "m-difference": format(p.difference), "m-breakEven": breakEven(p), "m-share": p.share === null ? "n/a" : `${p.share.toFixed(1)}%`,
    };
  }

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${count(num(state.units, 10000), "unit")} at ${money(state.rent)}, vacancy ${num(state.vacancy, 100)}%, ${count(num(state.turnovers, 10000), "new lease")} and ${count(num(state.renewals, 10000), "renewal")} a year, manager ${num(state.feePct, 100)}% plus ${num(state.leasePct, 300)}% per lease, your ${count(num(state.hours, 744), "hour")} a month at ${money(state.value)}.`;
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
      "Manager or self-manage (planning estimate)",
      "Manager, a year: " + format(p.manager),
      "Self-managing, a year: " + format(p.self),
      "Manager costs this much more: " + format(p.difference),
      "Hourly value where equal: " + breakEven(p),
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
