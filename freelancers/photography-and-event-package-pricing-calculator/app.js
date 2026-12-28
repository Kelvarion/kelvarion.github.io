(function () {
  "use strict";
  const { format, toCents, num } = window.QuoteCalc;
  const { project, problem } = window.PackagePriceMath;
  const profile = window.KelvarionProfile;
  const scenario = window.KelvarionScenario;
  const KEY = "kelvarion.packageprice.v1";
  const MAX_TEXT = 20;
  // Example figures, so the page answers something before anything is typed.
  const defaults = () => ({"shoot": "8", "edit": "12", "admin": "4", "rate": "60", "second": "300", "gear": "75", "travel": "60", "other": "90", "overhead": "800", "bookings": "4", "fee": "3", "tax": "28", "current": "1500"});
  const SHARED = {"shoot": 1000, "edit": 1000, "admin": 1000, "rate": 10000, "second": 1000000.0, "gear": 1000000.0, "travel": 1000000.0, "other": 1000000.0, "overhead": 10000000.0, "bookings": 1000, "fee": 90, "tax": 100, "current": 10000000.0};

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
  const track = (name) => window.kwTrack?.(name, "package-price");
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

  const hourly = (n) => (n === null ? "n/a" : `${format(n)} an hour`);
  const optional = (n) => (n === null ? "Enter your price to compare" : format(n));

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function figures(p) {
    return {
      "m-hours": String(p.hours), "m-costs": format(p.costs), "m-price": format(p.price), "m-profit": format(p.profit), "m-taxSet": format(p.taxSet),
      "m-net": format(p.net), "m-effective": hourly(p.effective), "m-month": format(p.month), "m-currentNet": optional(p.currentNet),
      "m-currentHourly": p.currentNet === null ? "Enter your price to compare" : hourly(p.currentHourly),
    };
  }

  function inputs() {
    const money = (v) => format(toCents(v));
    return `From: ${count(num(state.shoot, 1000), "shoot hour")}, ${count(num(state.edit, 1000), "editing hour")}, ${count(num(state.admin, 1000), "admin hour")} at ${money(state.rate)}, overhead ${money(state.overhead)} over ${count(num(state.bookings, 1000), "booking")}, fee ${num(state.fee, 90)}%, tax ${num(state.tax, 100)}%.`;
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
    $("jump-total").textContent = why ? "—" : format(p.price);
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
      "Package price (planning estimate)",
      "Price: " + format(p.price),
      "Net profit per booking: " + format(p.net),
      "Real hourly rate, after tax: " + hourly(p.effective),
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
