(function () {
  "use strict";
  // Income figures are personal, so this page keeps them in memory only.
  const { format } = window.QuoteCalc;
  const { capacity } = window.CapacityMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "capacity");
  const count = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  let used = false;
  let printed = false;

  const scenario = window.KelvarionScenario;
  const SHARED = { takeHome: 1e9, overhead: 1e9, taxPct: 100, hoursWeek: 168, weeksOff: 52, utilization: 100, retainerHours: 1000 };
  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const result = () => capacity(values());
  const terms = (r) => `${count(r.perWeek)} hours a week, ${count(r.weeks)} working weeks, ${count(r.utilization)}% billable, ${count(r.taxPct)}% tax, ${format(r.overhead)} overhead, ${format(r.takeHome)} take-home.`;

  function draw() {
    profile.clearCopy();
    const r = result();
    $("c-date").textContent = new Date().toLocaleDateString("en-CA");
    $("c-problem").textContent = r ? "" : "Enter the take-home you want, some billable time and a tax rate under 100%.";
    $("c-terms").textContent = r ? terms(r) : "";
    for (const f of ["hourly", "half", "day", "retainer", "revenue", "month", "tax"]) $("c-" + f).textContent = r ? format(r[f]) : "—";
    $("c-hours").textContent = r ? count(r.hours) : "—";
    $("jump-total").textContent = $("c-hourly").textContent;
    $("c-retainerLabel").textContent = r ? `Monthly retainer, ${count(r.retainerHours)} hours` : "Monthly retainer";
    $("c-compare").replaceChildren(...(r ? r.compare : []).map((c) => {
      const row = el("tr", "");
      row.append(el("td", c.pct + "%"), el("td", count(c.hours)), el("td", format(c.hourly)), el("td", format(c.day)));
      return row;
    }));
  }

  function changed() {
    draw();
    if (used) return;
    used = true;
    track("tool_used");
  }

  for (const f of fields) f.addEventListener("input", changed);

  $("reset").addEventListener("click", () => {
    for (const f of fields) f.value = f.defaultValue;
    if (scenario.decode(location.hash, SHARED)) history.replaceState(null, "", location.pathname + location.search);
    used = printed = false;
    draw();
  });

  function summary() {
    const r = result();
    return [
      "Freelance rate summary",
      terms(r),
      `Hourly rate: ${format(r.hourly)}`,
      `Half day: ${format(r.half)}, full day: ${format(r.day)}`,
      `Monthly retainer (${count(r.retainerHours)} hours): ${format(r.retainer)}`,
      `Revenue needed a year: ${format(r.revenue)} over ${count(r.hours)} billable hours`,
      ...r.compare.map((c) => `At ${c.pct}% billable: ${format(c.hourly)} an hour`),
      "A planning estimate, not tax, accounting or financial advice.",
    ].join("\n");
  }

  const refuse = () => profile.clearCopy("Enter your target take-home first.");
  $("copy-text").addEventListener("click", async () => {
    if (!result()) return refuse();
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });
  $("print").addEventListener("click", () => (result() ? window.print() : refuse()));
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !result()) return;
    printed = true;
    track("print_click");
  });

  $("copy-link").addEventListener("click", async () => {
    await scenario.share(values(), SHARED);
    track("scenario_link_copied");
  });

  const shared = scenario.decode(location.hash, SHARED);
  for (const f of fields) if (shared && f.dataset.field in shared) f.value = shared[f.dataset.field];
  draw();
})();
