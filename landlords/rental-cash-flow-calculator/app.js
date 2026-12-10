(function () {
  "use strict";
  const { format, toCents } = window.QuoteCalc;
  const { rental } = window.RentalMath;
  // Only the copy-to-clipboard helper is used from the shared file.
  const { copy, clearCopy } = window.KelvarionProfile;
  const KEY = "kelvarion.rental.v1";
  const MAX_TEXT = 200;

  const defaults = () => ({
    price: "", downPct: "25", rate: "", years: "30", upfront: "", rent: "", vacancyPct: "5", taxYear: "", insuranceYear: "",
    repairsPct: "10", managementPct: "", hoa: "", utilities: "", name: "",
  });

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "rental-cash-flow");
  let used = false;
  let printed = false;

  function load() {
    const out = defaults();
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      for (const key of Object.keys(out)) {
        if (typeof data?.[key] === "string" && data[key].length <= MAX_TEXT) out[key] = data[key];
      }
    } catch { /* unreadable or blocked storage: start fresh */ }
    return out;
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your numbers. Print or save the sheet before you leave.";
    }
  }

  const pct = (n) => (n === null ? "n/a" : n.toFixed(2) + "%");
  const rows = (r) => [
    ["Rent", r.income + r.vacancy], ["Less vacancy", -r.vacancy], ["Less property tax", -r.expenses.tax],
    ["Less insurance", -r.expenses.insurance], ["Less repairs and CapEx", -r.expenses.repairs], ["Less management", -r.expenses.management],
    ["Less HOA", -r.expenses.hoa], ["Less utilities", -r.expenses.utilities], ["Less loan payment", -r.payment],
  ].filter(([label, cents]) => cents || label === "Rent");
  const rule = (r) => `${r.onePercent ? "Meets it" : "Below it"} (rent is ${r.rentToPrice.toFixed(2)}% of price)`;
  const termsText = (r) => `Price ${format(toCents(state.price))}. ` +
    (r.loan ? `Loan ${format(r.loan)} at ${state.rate.trim()}% for ${state.years.trim()} years` : "No loan");

  function draw() {
    clearCopy();
    const r = rental(state);
    $("s-name").textContent = state.name || "Rental property";
    $("s-empty").hidden = !!r;
    $("s-results").hidden = !r;
    $("jump-total").textContent = r ? format(r.cashFlowMonth) : "-";
    if (!r) return;
    $("s-terms").textContent = termsText(r);
    $("r-cashMonth").textContent = format(r.cashFlowMonth);
    $("r-cashYear").textContent = format(r.cashFlow);
    $("r-cap").textContent = pct(r.capRate);
    $("r-coc").textContent = pct(r.cashOnCash);
    $("r-noiMonth").textContent = format(r.noiMonth);
    $("r-noi").textContent = format(r.noi);
    $("r-rule").textContent = r.onePercent ? "Meets it" : "Below it";
    $("s-lines").replaceChildren(...rows(r).map(([label, cents]) => {
      const tr = document.createElement("tr");
      tr.append(el("td", label), el("td", format(cents)));
      return tr;
    }));
    $("s-cash").textContent = `Cash put in: ${format(r.invested)}. Rent is ${r.rentToPrice.toFixed(2)}% of the price.`;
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
      draw();
      save();
      if (used) return;
      used = true;
      track("tool_used");
    });
  }

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear these numbers? Save the deal sheet first if you need it.")) return;
    state = defaults();
    printed = false;
    save();
    render();
  });

  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (printed || !rental(state)) return;
    printed = true;
    track("print_click");
  });

  $("copy-text").addEventListener("click", async () => {
    const r = rental(state);
    if (!r) {
      clearCopy("Enter a price, a rent and an interest rate first.");
      return;
    }
    await copy([
      state.name || "Rental property",
      termsText(r),
      `Rent ${format(r.income + r.vacancy)} a month`,
      `Cash flow ${format(r.cashFlowMonth)} a month, ${format(r.cashFlow)} a year`,
      `NOI ${format(r.noi)} a year`,
      `Cap rate ${pct(r.capRate)}`,
      `Cash-on-cash ${pct(r.cashOnCash)} on ${format(r.invested)} put in`,
      `1% rule: ${rule(r)}`,
      "Planning figures only, not financial or tax advice.",
    ].join("\n"));
    // The shared message is written for customers; this one is for the investor.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });

  render();
})();
