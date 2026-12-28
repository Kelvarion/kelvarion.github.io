(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.TurnoverMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.turnover.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"rent": "1500", "increase": "75", "increasePct": "", "weeks": "4", "makeReady": "600", "leasing": "750", "chance": "25"});
  const SHARED = {"rent": 10000000.0, "increase": 10000000.0, "increasePct": 1000, "weeks": 52, "makeReady": 10000000.0, "leasing": 10000000.0, "chance": 100};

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
  const track = (name) => window.kwTrack?.(name, "rent-vs-turnover");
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

  const monthsText = (p) => (p.months === null ? "Never: there is no increase" : `${p.months} ${p.months === 1 ? "month" : "months"}`);
  const evenChance = (p) => (p.evenChance === null ? "n/a" : p.evenChance >= 100 ? "Ahead even if they leave" : `${p.evenChance.toFixed(1)}%`);

  function figures(p) {
    return {
      "m-newRent": format(p.newRent), "m-gain": format(p.gain), "m-lost": format(p.lost), "m-cost": format(p.cost), "m-months": monthsText(p),
      "m-leaveYear": format(p.leaveYear), "m-expected": format(p.expected), "m-evenChance": evenChance(p),
    };
  }

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: rent ${money(state.rent)}, increase ${format(project(state).increase)} a month, ${count(num(state.weeks, 52), "week")} empty, make-ready ${money(state.makeReady)}, leasing ${money(state.leasing)}, chance of leaving ${num(state.chance, 100)}%.`;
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
    $("jump-total").textContent = why ? "—" : monthsText(p);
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
      "Rent increase vs turnover (planning estimate)",
      "New rent: " + format(p.newRent),
      "Cost of one move-out: " + format(p.cost),
      "Months of the increase to earn it back: " + monthsText(p),
      "First year at your chance of leaving: " + format(p.expected),
      inputs(),
    ].join("\n"));
    track("copy_summary");
  });

  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(state, SHARED, ["increase"]);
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
