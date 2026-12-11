(function () {
  "use strict";
  // Income figures are personal, so this page keeps them in memory only.
  const { format } = window.QuoteCalc;
  const { estimate, DUE } = window.SetAsideMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "set-aside");
  const PERIODS = ["Jan 1 – Mar 31", "Apr 1 – May 31", "Jun 1 – Aug 31", "Sep 1 – Dec 31"];
  const day = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const today = () => new Date().toLocaleDateString("en-CA");
  let used = false;
  let printed = false;

  // A shared link fills in the figures; this page keeps no saved draft, so nothing of the visitor's is replaced.
  const scenario = window.KelvarionScenario;
  const SHARED = { gross: 1e9, expenses: 1e9, status: [...document.querySelector('[data-field="status"]').options].map((o) => o.value), wages: 1e9, spouse: 1e9, statePct: 100, paid: 1e9 };
  const sharedFigures = scenario.decode(location.hash, SHARED);
  if (sharedFigures) for (const [key, value] of Object.entries(sharedFigures)) document.querySelector(`[data-field="${key}"]`).value = value;

  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const result = () => estimate(values(), today());

  function draw() {
    profile.clearCopy();
    const v = values();
    const r = estimate(v, today());
    $("spouse-box").hidden = v.status !== "joint";
    $("e-date").textContent = today();
    $("e-problem").textContent = r ? "" : "Enter your freelance income to see the estimate.";
    const money = (key) => (r ? format(r[key]) : "—");
    for (const f of ["total", "quarter", "profit", "ss", "medicare", "additional", "federal", "state", "half", "paid"]) $("e-" + f).textContent = money(f);
    $("e-pct").textContent = r ? r.setAsidePct.toFixed(1) + "%" : "—";
    $("jump-total").textContent = $("e-pct").textContent;
    $("e-remainingLabel").textContent = r && r.over ? "Paid above the estimate" : "Still to pay";
    $("e-remaining").textContent = r ? format(r.over || r.remaining) : "—";
    $("e-dates").replaceChildren(...DUE.map((date, i) => {
      const row = el("tr", "");
      const pay = !r ? "—" : r.due.includes(date) ? format(r.perDate) : "Date passed";
      row.append(el("td", day(date)), el("td", PERIODS[i]), el("td", pay));
      return row;
    }));
    $("e-late").textContent = !r || r.due.length === DUE.length ? ""
      : r.due.length ? "Earlier due dates have passed, so what is still owed is shown on the dates left. A late quarter can still carry a penalty."
      : "All 2026 estimated tax dates have passed. Ask about paying with your return.";
  }

  function changed() {
    draw();
    if (used) return;
    used = true;
    track("tool_used");
  }

  for (const f of fields) f.addEventListener("input", changed);

  $("reset").addEventListener("click", () => {
    for (const f of fields) f.value = f.dataset.field === "status" ? "single" : f.dataset.field === "statePct" ? "0" : "";
    used = printed = false;
    draw();
  });

  function summary() {
    const r = result();
    return [
      "2026 estimated tax summary",
      `Net profit: ${format(r.profit)}`,
      `Set aside ${r.setAsidePct.toFixed(1)}% of every paid invoice`,
      `Estimated tax for the year: ${format(r.total)} (Social Security ${format(r.ss)}, Medicare ${format(r.medicare + r.additional)}, federal income tax ${format(r.federal)}, state ${format(r.state)})`,
      `One quarter of the year: ${format(r.quarter)}`,
      r.over ? `Paid above the estimate: ${format(r.over)}` : `Already paid ${format(r.paid)}, still to pay ${format(r.remaining)}`,
      r.due.length > 0 && r.remaining > 0 && `Remaining due dates: ${r.due.map(day).join(", ")} at ${format(r.perDate)} each`,
      "Rough planning estimate only, not tax or accounting advice; excludes QBI deduction, credits and itemized deductions.",
    ].filter(Boolean).join("\n");
  }

  const refuse = () => profile.clearCopy("Enter your freelance income first.");
  $("copy-text").addEventListener("click", async () => {
    if (!result()) return refuse();
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });
  $("copy-link").addEventListener("click", async () => {
    await scenario.share(values(), SHARED);
    track("scenario_link_copied");
  });
  $("print").addEventListener("click", () => (result() ? window.print() : refuse()));
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !result()) return;
    printed = true;
    track("print_click");
  });

  draw();
})();
