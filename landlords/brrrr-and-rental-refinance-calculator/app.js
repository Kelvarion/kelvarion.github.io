(function () {
  "use strict";
  // Deal figures are kept in memory only.
  const { format } = window.QuoteCalc;
  const { brrrr } = window.BrrrrMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "brrrr");
  const MONEY = ["allIn", "cashIn", "loan", "equity", "cashFlowMonth", "cashFlow", "payment", "noiYear", "breakEvenRent", "arvForAllOut"];
  let used = false;
  let printed = false;

  const scenario = window.KelvarionScenario;
  const SHARED = {
    price: 1e9, closing: 1e9, rehab: 1e9, owed: 1e9, arv: 1e9, ltv: 100, rate: 100, years: 100, refiCosts: 1e9,
    rent: 1e8, vacancyPct: 100, taxYear: 1e9, insuranceYear: 1e9, maintenancePct: 100, managementPct: 100, other: 1e8,
  };
  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const money = (cents) => (cents === null || cents === undefined ? "n/a" : format(cents));
  const dscr = (r) => (r.dscr === null ? "n/a" : r.dscr.toFixed(2));
  const coc = (r) => (r.cashOnCash === null ? "Not shown: no cash left" : r.cashOnCash.toFixed(2) + "%");
  const flag = (r) => (!r.allOut ? `${format(r.cashLeft)} of your cash stays in the deal.`
    : r.cashLeft ? `All cash pulled out, plus ${format(-r.cashLeft)} more than you put in.` : "All cash pulled out.")
    + (r.cashFlowMonth < 0 ? ` The rent does not cover the new payment and costs: ${format(-r.cashFlowMonth)} short each month.` : "");
  // A negative entry counts as zero in the sums, so it is not echoed back.
  const shown = (value) => value.trim().replace(/^-.*/, "") || "0";
  const terms = (v) => `ARV $${shown(v.arv)}, ${shown(v.ltv)}% loan to value, ${shown(v.rate)}% for ${shown(v.years)} years, rent $${shown(v.rent)} a month.`;

  function draw() {
    profile.clearCopy();
    const v = values();
    const r = brrrr(v);
    const ok = !r.problem;
    $("b-name").textContent = v.name.trim() || "Refinance summary";
    $("b-date").textContent = new Date().toLocaleDateString("en-CA");
    $("b-problem").textContent = r.problem || "";
    $("b-terms").textContent = ok ? terms(v) : "";
    $("b-flag").textContent = ok ? flag(r) : "";
    for (const key of MONEY) $("b-" + key).textContent = ok ? money(r[key]) : "—";
    $("b-cashLeft").textContent = !ok ? "—" : r.allOut ? "$0.00" : format(r.cashLeft);
    $("b-cashOutLabel").textContent = ok && r.cashOut < 0 ? "Cash to bring to the refinance" : "Cash back at the refinance";
    $("b-cashOut").textContent = ok ? format(Math.abs(r.cashOut)) : "—";
    $("b-dscr").textContent = ok ? dscr(r) : "—";
    $("b-coc").textContent = ok ? coc(r) : "—";
    $("jump-total").textContent = $("b-cashLeft").textContent;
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
    const v = values();
    const r = brrrr(v);
    return [
      v.name.trim() || "Refinance summary",
      terms(v),
      flag(r),
      `All-in cost ${format(r.allIn)}, refinance loan ${format(r.loan)}`,
      r.cashOut < 0 ? `Cash to bring to the refinance ${format(-r.cashOut)}` : `Cash back at the refinance ${format(r.cashOut)}`,
      `Mortgage P&I ${format(r.payment)} a month`,
      `Cash flow ${format(r.cashFlowMonth)} a month, ${format(r.cashFlow)} a year`,
      `DSCR ${dscr(r)}, cash-on-cash ${coc(r)}`,
      "Planning estimate only, not financial, lending, or tax advice.",
    ].join("\n");
  }

  const refuse = () => profile.clearCopy(brrrr(values()).problem);
  $("copy-text").addEventListener("click", async () => {
    if (brrrr(values()).problem) return refuse();
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });
  $("print").addEventListener("click", () => (brrrr(values()).problem ? refuse() : window.print()));
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || brrrr(values()).problem) return;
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
