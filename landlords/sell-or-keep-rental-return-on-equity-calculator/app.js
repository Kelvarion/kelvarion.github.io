(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.KeepMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.keep.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"value": "250000", "balance": "150000", "sellPct": "7", "saleTax": "8000", "rent": "1900", "vacancy": "5", "costs": "7200", "payment": "1150", "principal": "3000", "invested": "50000", "growth": "2", "alt": "7"});
  const SHARED = {"value": 1000000000.0, "balance": 1000000000.0, "sellPct": 100, "saleTax": 1000000000.0, "rent": 10000000.0, "vacancy": 100, "costs": 100000000.0, "payment": 10000000.0, "principal": 100000000.0, "invested": 1000000000.0, "growth": 100, "alt": 100};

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
  const track = (name) => window.kwTrack?.(name, "sell-or-keep");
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

  const percent = (n, missing) => (n === null ? missing : `${n.toFixed(1)}%`);
  const NONE = "No cash would be freed";

  function figures(p) {
    return {
      "m-net": format(p.net), "m-cashflow": format(p.cashflow), "m-coc": percent(p.coc, "Enter what you put in"), "m-gain": format(p.gain),
      "m-roe": percent(p.roe, NONE), "m-cashRoe": percent(p.cashRoe, NONE), "m-elsewhere": format(p.elsewhere), "m-difference": format(p.difference),
      "m-needed": percent(p.needed, "n/a"),
    };
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: value ${money(state.value)}, loan ${money(state.balance)}, rent ${money(state.rent)}, payment ${money(state.payment)}, growth ${num(state.growth, 100)}% and ${num(state.alt, 100)}% elsewhere.`;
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
      "Sell or keep (planning estimate)",
      "Cash a sale would free: " + format(p.net),
      "Return on equity: " + percent(p.roe, NONE),
      "Keeping earns this much more a year: " + format(p.difference),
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
