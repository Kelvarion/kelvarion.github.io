(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.AgencyMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.agency.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({ hours: "120", target: "75", clients: "6", retainer: "3000", each: "40", team: "12000", overhead: "3000" });
  const SHARED = { hours: 1e5, target: 100, clients: 1e4, retainer: 1e7, each: 1e4, team: 1e7, overhead: 1e7 };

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
  const track = (name) => window.kwTrack?.(name, "agency");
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

  const hrs = (n) => `${Math.round(n * 10) / 10} hours`;
  const percent = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);

  function slots(p) {
    return p.over > 0 ? `None: ${hrs(p.over)} over target` : String(p.open);
  }

  function note(p) {
    if (p.breakEven > p.most) return "Breaking even takes more clients than your team can serve at this target.";
    return p.net < 0 ? "These clients do not cover your monthly costs yet." : "These clients cover your monthly costs.";
  }

  function figures(p) {
    return {
      "m-capacity": hrs(p.capacity), "m-committed": hrs(p.committed), "m-util": percent(p.utilization), "m-open": slots(p),
      "m-revenue": format(p.revenue), "m-gross": format(p.gross), "m-margin": percent(p.margin),
      "m-effective": p.effective === null ? "n/a" : format(p.effective), "m-breakeven": String(p.breakEven), "m-net": format(p.net),
    };
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${num(state.hours, 1e5)} team hours a week, ${num(state.target, 100)}% target, ${Math.floor(num(state.clients, 1e4))} clients at ${money(state.retainer)} and ${num(state.each, 1e4)} hours each, team ${money(state.team)}, overhead ${money(state.overhead)} a month.`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    for (const [id, text] of Object.entries(figures(p))) $(id).textContent = why ? "—" : text;
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why;
    $("m-note").textContent = why ? "" : note(p);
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
      "Agency capacity and profit summary (planning estimate, internal)",
      `Utilization: ${percent(p.utilization)}; open client slots: ${slots(p)}`,
      `Net profit a month: ${format(p.net)} (${percent(p.margin)} net margin)`,
      "Effective hourly rate: " + (p.effective === null ? "n/a" : format(p.effective)),
      "Break-even client count: " + p.breakEven,
      inputs(),
      "Calculated at kelvarionworks.com/freelancers/agency-capacity-and-retainer-calculator/",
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
