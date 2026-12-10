(function () {
  "use strict";
  // Cost figures are kept in memory only.
  const { format } = window.QuoteCalc;
  const { flatRate } = window.FlatRateMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const el = (tag, content, className = "") => Object.assign(document.createElement(tag), { textContent: content, className });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "flat-rate");
  const hrs = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " hr";
  const ROWS = [["Price", (o) => format(o.price)], ["Profit", (o) => format(o.profit)], ["Margin", (o) => (o.margin === null ? "n/a" : o.margin.toFixed(1) + "%")], ["Per hour", (o) => format(o.perHour)]];
  let used = false;
  let printed = false;

  const scenario = window.KelvarionScenario;
  const SHARED = { parts: 1e9, markup: 1000, hours: 1e5, fast: 1e5, over: 1e5, techCost: 1e6, overhead: 1e9, rate: 1e6, trip: 1e6, margin: 100 };
  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const result = () => flatRate(values());

  function draw() {
    profile.clearCopy();
    const r = result();
    const ok = !r.problem;
    $("f-date").textContent = new Date().toLocaleDateString("en-CA");
    $("f-problem").textContent = r.problem || "";
    $("f-flat").textContent = ok ? format(r.flat) : "—";
    $("f-tm").textContent = ok ? format(r.tmExpected) : "—";
    $("f-breakEven").textContent = ok ? hrs(r.breakEvenHours) : "—";
    $("f-same").textContent = ok ? hrs(r.sameBillHours) : "—";
    $("jump-total").textContent = $("f-flat").textContent;
    for (let i = 0; i < 3; i++) $("f-h" + i).textContent = ok ? hrs(r.cases[i].hours) : "";
    const rows = [];
    for (const [title, key] of [["Flat rate", "flat"], ["Time and materials", "tm"]]) {
      if (!ok) break;
      const head = el("tr", "");
      head.append(Object.assign(el("th", title), { colSpan: 4, scope: "colgroup" }));
      rows.push(head, ...ROWS.map(([label, show]) => {
        const tr = el("tr", "");
        tr.append(el("td", label, "part"), ...r.cases.map((c) => el("td", show(c[key]))));
        return tr;
      }));
    }
    $("f-table").replaceChildren(...rows);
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
      "Flat rate vs time and materials",
      `Recommended flat rate: ${format(r.flat)}`,
      `T&M total at expected hours: ${format(r.tmExpected)}`,
      ...r.cases.map((c) => `${c.name}, ${hrs(c.hours)}: flat rate profit ${format(c.flat.profit)}, T&M bill ${format(c.tm.price)} with profit ${format(c.tm.profit)}`),
      `The flat rate covers cost up to ${hrs(r.breakEvenHours)}.`,
      "A planning estimate from the figures entered.",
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
