(function () {
  "use strict";
  // Applicants' pay is personal information, so this page keeps it in memory only.
  const { format } = window.QuoteCalc;
  const { screen } = window.IncomeMath;
  const $ = (id) => document.getElementById(id);
  const el = (tag, content = "") => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "tenant-income");
  const MAX = 4;
  const FREQUENCIES = [["hourly", "Hourly"], ["weekly", "Weekly"], ["biweekly", "Every two weeks"], ["semimonthly", "Twice a month"], ["monthly", "Monthly"], ["annual", "Annual"]];
  const blank = () => ({ name: "", freq: "monthly", amount: "", hours: "40", debt: "" });
  let applicants = [blank()];
  let used = false;
  let printed = false;

  const values = () => ({ ...Object.fromEntries(fields.map((f) => [f.dataset.field, f.value])), applicants });
  const money = (cents) => (cents === null ? "—" : format(cents));
  const percent = (n) => (n === null ? "—" : n.toFixed(1) + "%");

  function person(a, i, monthly, debt) {
    const box = el("div");
    box.className = "person";
    box.append(
      el("strong", a.name || `Applicant ${i + 1}`),
      el("div", `Stated gross: ${format(monthly)} a month` + (debt ? `, debts ${format(debt)}` : "")),
      el("div", "Checked: ☐ pay stubs ☐ bank statements ☐ tax return ☐ offer letter ☐ benefits letter"),
      el("div", "Verified monthly income: $__________"),
    );
    return box;
  }

  function draw() {
    const v = values();
    const r = screen(v);
    $("e-unit").textContent = v.unit;
    $("e-date").textContent = new Date().toLocaleDateString("en-CA");
    $("e-problem").textContent = !r ? "Enter the monthly rent and your income multiple."
      : !r.income ? "Enter at least one applicant's pay."
      : r.meets ? `Stated income meets the ${r.multiple}x standard.` : `Stated income is below the ${r.multiple}x standard.`;
    const show = r && r.income;
    for (const f of ["income", "required", "maxRent"]) $("e-" + f).textContent = money(show ? r[f] : null);
    $("e-housing").textContent = money(r ? r.housing : null);
    $("e-required").textContent = money(r ? r.required : null);
    $("e-multiple").textContent = r ? r.multiple + "x" : "your standard";
    $("e-ratio").textContent = show && r.ratio !== null ? r.ratio.toFixed(2) + "x" : "—";
    $("e-rentPct").textContent = percent(show ? r.rentPct : null);
    $("e-cushionLabel").textContent = show && r.cushion < 0 ? "Shortfall a month" : "Cushion a month";
    $("e-cushion").textContent = money(show ? Math.abs(r.cushion) : null);
    $("dti-row").hidden = !(show && r.dtiPct !== null);
    $("e-dtiPct").textContent = percent(r ? r.dtiPct : null);
    $("e-people").replaceChildren(...applicants.map((a, i) => {
      const one = screen({ ...v, rent: "1", multiple: "1", applicants: [a] }).applicants[0];
      return person(a, i, one.monthly, one.debt);
    }));
    $("jump-total").textContent = $("e-ratio").textContent;
    $("print-status").textContent = "";
    $("copy-status").textContent = "";
    $("summary-box").hidden = true;
  }

  function changed() {
    draw();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function drawApplicants() {
    $("applicants").replaceChildren(...applicants.map((a, i) => {
      const section = el("section");
      const grid = el("div");
      grid.className = "grid";
      const add = (key, label, control) => {
        const wrap = el("label", label);
        control.dataset.key = key;
        control.autocomplete = "off";
        control.value = a[key];
        control.addEventListener("input", () => {
          a[key] = control.value;
          if (key === "freq") hours.hidden = a.freq !== "hourly";
          changed();
        });
        wrap.append(" ", control);
        grid.append(wrap);
        return wrap;
      };
      const input = (decimal) => Object.assign(el("input"), { maxLength: 100, inputMode: decimal ? "decimal" : "text" });
      const select = el("select");
      select.append(...FREQUENCIES.map(([value, label]) => Object.assign(el("option", label), { value })));
      add("name", "Name or initials", input());
      add("freq", "Paid", select);
      add("amount", "Gross pay per period ($)", input(true));
      const hours = add("hours", "Hours a week", input(true));
      hours.querySelector("input").dataset.max = "100";
      hours.hidden = a.freq !== "hourly";
      add("debt", "Monthly debt payments ($, optional)", input(true));
      section.append(el("h2", `Applicant ${i + 1}`), grid);
      if (applicants.length > 1) {
        const remove = el("button", "Remove");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove applicant ${i + 1}`);
        remove.addEventListener("click", () => {
          applicants.splice(i, 1);
          drawApplicants();
          changed();
        });
        section.append(remove);
      }
      return section;
    }));
    $("add").disabled = applicants.length >= MAX;
  }

  for (const f of fields) f.addEventListener("input", changed);
  $("add").addEventListener("click", () => {
    if (applicants.length >= MAX) return;
    applicants.push(blank());
    drawApplicants();
    changed();
    $("applicants").lastElementChild.querySelector("input").focus();
  });
  // Your rent and standard stay; the people go.
  $("blank").addEventListener("click", () => {
    if (applicants.some((a) => a.name || a.amount || a.debt) && !confirm("Clear the applicants? This page does not keep a copy.")) return;
    applicants = [blank()];
    used = printed = false;
    drawApplicants();
    draw();
  });

  const ready = () => !!screen(values())?.income;

  // Applicant names and debts stay out of the copied text: it holds only the rent and the totals.
  $("copy-text").addEventListener("click", async () => {
    const box = $("summary");
    if (!ready()) {
      $("summary-box").hidden = true;
      $("copy-status").textContent = "Enter the rent and an applicant's pay first.";
      return;
    }
    const text = [
      "Rent-to-income screen, " + $("e-date").textContent,
      $("e-problem").textContent,
      "Combined stated monthly income: " + $("e-income").textContent,
      "Housing cost counted: " + $("e-housing").textContent,
      "Income required at " + $("e-multiple").textContent + ": " + $("e-required").textContent,
      "Income to housing cost: " + $("e-ratio").textContent,
      $("e-cushionLabel").textContent + ": " + $("e-cushion").textContent,
      "Highest rent at this standard: " + $("e-maxRent").textContent,
      "Stated income, not verified.",
    ].join("\n");
    box.value = text;
    $("summary-box").hidden = false;
    try {
      await navigator.clipboard.writeText(text);
      $("copy-status").textContent = "Copied. The text holds no names.";
    } catch {
      box.focus();
      box.select();
      $("copy-status").textContent = "Your browser blocked copying. Copy the text from the box below.";
    }
    track("copy_summary");
  });
  $("print").addEventListener("click", () => {
    if (!ready()) {
      $("print-status").textContent = "Enter the rent and an applicant's pay first.";
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !ready()) return;
    printed = true;
    track("print_click");
  });

  drawApplicants();
  draw();
})();
