(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.SaasMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.saas.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({ mrr: "5000", newMrr: "800", churn: "5", arpu: "50", margin: "80", cac: "", cash: "50000", burn: "8000" });
  const SHARED = { mrr: 1e7, newMrr: 1e7, churn: 100, arpu: 1e7, margin: 100, cac: 1e7, cash: 1e7, burn: 1e7 };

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
  const track = (name) => window.kwTrack?.(name, "saas");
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
  const signed = (cents) => (cents > 0 ? "+" : "") + format(cents);
  const tenth = (n) => (Math.floor(n * 10 + 1e-7) / 10).toFixed(1);

  function runway(p) {
    if (p.status === "profitable") return "Profitable now";
    if (p.status === "breakeven") return `Breaks even in month ${p.breakEven}`;
    if (p.status === "never") return "Over 10 years";
    return `${tenth(p.months)} months`;
  }

  const NOTES = {
    profitable: "Gross profit on today's MRR covers your monthly spending.",
    breakeven: "At these figures gross profit covers spending before the cash runs out.",
    out: "The cash runs out before gross profit covers your spending.",
    never: "Gross profit does not cover spending within ten years, and the cash is not used up in that time.",
  };

  const ltv = (p) => (p.ltv === null ? (num(state.churn, 100) ? "Enter revenue per customer" : "Enter churn above 0%") : format(p.ltv));
  const ratio = (p) => (p.ratio === null ? (toCents(state.cac) ? "—" : "Enter CAC to see it") : `${p.ratio.toFixed(1)} to 1`);
  const percent = (v) => `${num(v, 100)}%`;

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: MRR ${money(state.mrr)}, new ${money(state.newMrr)} a month, churn ${percent(state.churn)}, ${money(state.arpu)} per customer, gross margin ${percent(state.margin)}, cash ${money(state.cash)}, spending ${money(state.burn)} a month${toCents(state.cac) ? `, CAC ${money(state.cac)}` : ""}.`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    const show = (id, text) => ($(id).textContent = why ? "—" : text);
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why;
    show("m-lost", format(p.lost));
    show("m-net", signed(p.netNew));
    show("m-year", format(p.year));
    show("m-arr", format(p.year * 12));
    show("m-ltv", ltv(p));
    show("m-ratio", ratio(p));
    show("m-runway", runway(p));
    $("m-note").textContent = why ? "" : NOTES[p.status];
    $("m-inputs").textContent = why ? "" : inputs();
    $("jump-total").textContent = why ? "—" : runway(p);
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
      "MRR and runway summary (planning estimate)",
      "Net new MRR this month: " + signed(p.netNew),
      "MRR in 12 months: " + format(p.year),
      "LTV: " + (p.ltv === null ? "n/a" : format(p.ltv)),
      p.ratio !== null && "LTV to CAC: " + ratio(p),
      "Cash runway: " + runway(p),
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
