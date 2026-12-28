(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.CreatorMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.creator.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({ views: "20000", cpm: "25", usage: "20", exclusivity: "", extras: "", fee: "", tax: "30", deals: "2", other: "300", expenses: "200" });
  const SHARED = { views: 1e8, cpm: 1e4, usage: 1000, exclusivity: 1000, extras: 1e7, fee: 100, tax: 100, deals: 1000, other: 1e7, expenses: 1e7 };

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
  const track = (name) => window.kwTrack?.(name, "creator");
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

  const percent = (v) => `${num(v, 1000)}%`;

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${num(state.views, 1e8).toLocaleString("en-US")} views at ${money(state.cpm)} CPM, usage ${percent(state.usage)}, exclusivity ${percent(state.exclusivity)}, extras ${money(state.extras)}, manager ${percent(state.fee)}, tax ${percent(state.tax)}, ${num(state.deals, 1000)} deals a month, other income ${money(state.other)}, expenses ${money(state.expenses)}.`;
  }

  const SHOWN = { low: "m-low", high: "m-high", target: "m-target", dealFee: "m-dealfee", dealTax: "m-dealtax", dealNet: "m-dealnet", gross: "m-gross", fees: "m-fees", expenses: "m-expenses", tax: "m-tax", net: "m-net", quarter: "m-quarter" };

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state);
    for (const [key, id] of Object.entries(SHOWN)) $(id).textContent = why ? "—" : format(p[key]);
    $("m-biz").textContent = profile.read()?.biz || "";
    $("m-date").textContent = day();
    $("m-problem").textContent = why;
    $("m-inputs").textContent = why ? "" : inputs();
    $("jump-total").textContent = why ? "—" : format(p.target);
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
      "Sponsorship rate summary (planning estimate, private)",
      `Rate: ${format(p.target)} (range ${format(p.low)} to ${format(p.high)})`,
      "Kept from one deal after fee and tax set-aside: " + format(p.dealNet),
      "Net creator income in a typical month: " + format(p.net),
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
