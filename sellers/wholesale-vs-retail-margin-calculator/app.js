(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.WholesaleMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.wholesale.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"cost": "8", "moq": "200", "price": "32", "retailPct": "10", "retailShip": "3", "retailAds": "4", "wholesale": "16", "wholesalePct": "0", "wholesaleShip": "0.80", "setup": "300"});
  const SHARED = {"cost": 100000.0, "moq": 1000000.0, "price": 100000.0, "retailPct": 100, "retailShip": 100000.0, "retailAds": 100000.0, "wholesale": 100000.0, "wholesalePct": 100, "wholesaleShip": 100000.0, "setup": 10000000.0};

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
  const track = (name) => window.kwTrack?.(name, "wholesale");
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

  const percent = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
  const units = (n, run) => (n === null ? "Never: each sale loses money" : `${n.toLocaleString("en-US")}${n > run ? ", more than the run" : ""}`);

  function figures(p) {
    return {
      "m-retailEach": format(p.retailEach), "m-retailMargin": percent(p.retailMargin), "m-wholesaleEach": format(p.wholesaleEach), "m-wholesaleMargin": percent(p.wholesaleMargin),
      "m-cash": format(p.cash), "m-retailRun": format(p.retailRun), "m-wholesaleRun": format(p.wholesaleRun),
      "m-retailEven": units(p.retailEven, p.moq), "m-wholesaleEven": units(p.wholesaleEven, p.moq), "m-ratio": p.ratio === null ? "n/a" : String(p.ratio),
    };
  }

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function inputs() {
    const money = (v) => format(toCents(v));
    // A cost with part of a cent is shown as it is used: $0.385, not $0.39.
    const unitCost = (v) => (Math.abs(num(v) * 100 - toCents(v)) > 1e-6 ? "$" + +num(v).toFixed(6) : money(v));
    return `From: unit cost ${unitCost(state.cost)}, run of ${count(num(state.moq, 1e6), "unit")}, retail ${money(state.price)} (${num(state.retailPct, 100)}% fees), wholesale ${money(state.wholesale)} (${num(state.wholesalePct, 100)}% fees), one-off costs ${money(state.setup)}.`;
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
    $("jump-total").textContent = why ? "—" : format(p.wholesaleRun);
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
      "Wholesale or direct (planning estimate)",
      "Direct profit per unit: " + format(p.retailEach),
      "Wholesale profit per unit: " + format(p.wholesaleEach),
      "Cash for one run: " + format(p.cash),
      "Wholesale profit if the run sells: " + format(p.wholesaleRun),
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
