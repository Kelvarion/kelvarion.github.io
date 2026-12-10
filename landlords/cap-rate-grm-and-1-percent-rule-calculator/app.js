(function () {
  "use strict";
  // Listing figures are kept in memory only.
  const { format } = window.QuoteCalc;
  const { listing } = window.ScreenMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "screen");
  let used = false;
  let printed = false;

  const scenario = window.KelvarionScenario;
  const SHARED = { mode: ["percent", "items"], price: 1e9, rent: 1e8, other: 1e8, vacancyPct: 100, targetCap: 100, expensePct: 100, taxYear: 1e9, insuranceYear: 1e9, repairsYear: 1e9, managementPct: 100, otherYear: 1e9 };
  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const result = () => listing(values());
  const rule = (r) => `${r.rulePct.toFixed(2)}%, ${r.meetsRule ? "meets it" : "below it"}`;
  const maxCap = (r) => (r.maxByCap === null ? (r.noi <= 0 ? "None: no operating income" : "Enter a target") : format(r.maxByCap));
  const terms = (r) => `Asking ${format(r.price)}, rent ${format(r.rent)} a month, expenses ${format(r.expensesYear)} a year.`;

  function verdict(r) {
    if (r.noi <= 0) return "Expenses and vacancy take all of the income.";
    if (r.overCap === null) return "";
    return r.overCap <= 0 ? `The asking price meets your ${r.targetCap}% cap rate.`
      : `The asking price is ${format(r.overCap)} above what your ${r.targetCap}% cap rate allows.`;
  }

  function draw() {
    profile.clearCopy();
    const items = fields.find((f) => f.dataset.field === "mode").value === "items";
    for (const box of document.querySelectorAll(".by-items")) box.hidden = !items;
    for (const box of document.querySelectorAll(".by-percent")) box.hidden = items;
    const r = result();
    const ok = !r.problem;
    $("l-date").textContent = new Date().toLocaleDateString("en-CA");
    $("l-problem").textContent = r.problem || "";
    $("l-terms").textContent = ok ? terms(r) : "";
    $("l-cap").textContent = ok ? r.capRate.toFixed(2) + "%" : "—";
    $("l-rule").textContent = ok ? rule(r) : "—";
    $("l-grm").textContent = ok ? r.grm.toFixed(2) : "—";
    $("l-noi").textContent = ok ? format(r.noi) : "—";
    $("l-maxCapLabel").textContent = ok && r.targetCap ? `Highest price at ${r.targetCap}% cap` : "Highest price at your cap rate";
    $("l-maxCap").textContent = ok ? maxCap(r) : "—";
    $("l-maxRule").textContent = ok ? format(r.maxByRule) : "—";
    $("l-verdict").textContent = ok ? verdict(r) : "";
    $("jump-total").textContent = $("l-cap").textContent;
  }

  function changed() {
    draw();
    if (used) return;
    used = true;
    track("tool_used");
  }

  for (const f of fields) f.addEventListener("input", changed);

  $("reset").addEventListener("click", () => {
    for (const f of fields) f.value = f.dataset.field === "mode" ? "percent" : f.defaultValue;
    if (scenario.decode(location.hash, SHARED)) history.replaceState(null, "", location.pathname + location.search);
    used = printed = false;
    draw();
  });

  function summary() {
    const r = result();
    return [
      "Listing quick-screen",
      terms(r),
      `Cap rate ${r.capRate.toFixed(2)}%, NOI ${format(r.noi)} a year`,
      `1% rule: ${rule(r)}`,
      `Gross rent multiplier ${r.grm.toFixed(2)}`,
      `Highest price at ${r.targetCap}% cap: ${maxCap(r)}`,
      `Highest price that meets the 1% rule: ${format(r.maxByRule)}`,
      "A planning estimate, not financial advice.",
    ].join("\n");
  }

  const refuse = () => profile.clearCopy(result().problem);
  $("copy-text").addEventListener("click", async () => {
    if (result().problem) return refuse();
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });
  $("print").addEventListener("click", () => (result().problem ? refuse() : window.print()));
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || result().problem) return;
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
