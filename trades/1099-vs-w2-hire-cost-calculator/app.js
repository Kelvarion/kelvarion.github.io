(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { hireCost } = window.HireMath;
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const inputs = [...document.querySelectorAll("[data-v]")];
  const values = () => Object.fromEntries(inputs.map((i) => [i.dataset.v, i.value]));
  const hours = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const whole = (cents) => "$" + Math.round(cents / 100).toLocaleString("en-US");

  const scenario = window.KelvarionScenario;
  const SHARED = { wage: 1e6, hours: 168, daysOff: 366, ficaPct: 100, futaPct: 100, sutaPct: 100, sutaBase: 1e9, compPct: 100, monthly: 1e9, subRate: 1e6 };

  function verdict(r) {
    if (!r.subRate) return "Enter the subcontractor's rate to compare the two.";
    if (!r.difference) return "At that rate the two cost the same for these hours.";
    return r.difference > 0
      ? `At ${format(r.subRate)} an hour, the subcontractor costs ${format(r.difference)} more a year than the employee for the same hours.`
      : `At ${format(r.subRate)} an hour, the subcontractor costs ${format(-r.difference)} less a year than the employee for the same hours.`;
  }

  function draw() {
    const r = hireCost(values());
    $("error").hidden = !!r;
    $("out").hidden = !r;
    $("copy-text").disabled = $("print").disabled = !r;
    const empty = [["sutaPct", "state unemployment"], ["compPct", "workers' comp"]]
      .filter(([key]) => !values()[key].trim())
      .map(([, label]) => label);
    $("missing").hidden = !r || !empty.length;
    $("missing").textContent = `Not included yet: ${empty.join(" and ")}. Until you enter ${empty.length > 1 ? "them" : "it"}, the real cost is higher than shown.`;
    profile.clearCopy();
    if (!r) return;
    for (const id of ["loaded", "annual", "wages", "daysOffPay", "fica", "futa", "suta", "comp"]) $(id).textContent = format(r[id]);
    $("monthlyYear").textContent = format(r.overhead);
    $("even").textContent = format(r.breakEven);
    $("multiplier").textContent = r.multiplier.toFixed(2) + "x";
    $("verdict").textContent = verdict(r);
    $("c-w2-hour").textContent = format(r.loaded);
    $("c-w2-worked").textContent = $("c-sub-worked").textContent = hours(r.workedHours);
    $("c-w2-year").textContent = whole(r.annual);
    $("c-sub-hour").textContent = r.subRate ? format(r.subRate) : "—";
    $("c-sub-year").textContent = r.subRate ? whole(r.subAnnual) : "—";
    $("overtime").textContent = r.overtimeHours ? `Wages include ${hours(r.overtimeHours)} overtime hours a year at time and a half.` : "";
  }

  function summary() {
    const v = values();
    const r = hireCost(v);
    const percent = (key) => (v[key].trim() ? v[key].trim().replace(/%$/, "") + "%" : "not entered");
    return [
      "W-2 vs 1099 cost estimate",
      `W-2: ${format(r.wage)} an hour, ${v.hours} hours a week, ${v.daysOff || 0} paid days off`,
      `Rates used: FICA ${percent("ficaPct")}, FUTA ${percent("futaPct")}, SUTA ${percent("sutaPct")}, workers' comp ${percent("compPct")}`,
      `Benefits, truck and tools: ${format(r.overhead)} a year`,
      `True loaded W-2 cost: ${format(r.loaded)} per worked hour`,
      `Annual employer cost: ${format(r.annual)} for ${hours(r.workedHours)} worked hours`,
      `Burden multiplier: ${r.multiplier.toFixed(2)}x`,
      `Break-even 1099 rate: ${format(r.breakEven)} an hour`,
      r.subRate ? `1099 at ${format(r.subRate)} an hour: ${format(r.subAnnual)} a year. ${verdict(r)}` : "No 1099 rate entered.",
      "For cost estimation only, not legal, HR or tax advice. Cost does not decide whether a worker is W-2 or 1099.",
    ].join("\n");
  }

  // The business details typed into the other tools head the printout.
  function drawHead() {
    const p = profile.read();
    $("print-head").hidden = !p || !(p.biz || p.logo);
    $("p-biz").textContent = p?.biz || "";
    $("p-contact").textContent = [p?.phone, p?.email].filter(Boolean).join("  ·  ");
    $("p-license").textContent = p?.license ? "License / insurance: " + p.license : "";
  }
  profile.seed();
  profile.connect(drawHead);
  drawHead();

  let used = false;
  $("calc").addEventListener("input", (e) => {
    if (!e.target.dataset.v) return;
    draw();
    if (used) return;
    used = true;
    window.kwTrack?.("hire_calculator_used");
    window.kwTrack?.("tool_used", "hire-cost");
  });

  $("copy-text").addEventListener("click", async () => {
    window.kwTrack?.("copy_summary");
    await profile.copy(summary());
    // The shared message talks about a customer; this sheet is the owner's own.
    if ($("copy-status").textContent.startsWith("Copied.")) $("copy-status").textContent = "Copied.";
  });
  $("print").addEventListener("click", () => window.print());
  $("copy-link").addEventListener("click", async () => {
    // Empty, these boxes do not count as 0.
    await scenario.share(values(), SHARED, ["sutaPct", "compPct"]);
    window.kwTrack?.("scenario_link_copied", "hire-cost");
  });
  let printed = false;
  window.addEventListener("beforeprint", () => {
    if (printed) return;
    printed = true;
    window.kwTrack?.("print_click");
  });
  const shared = scenario.decode(location.hash, SHARED);
  for (const i of inputs) if (shared && i.dataset.v in shared) i.value = shared[i.dataset.v];
  draw();
})();
