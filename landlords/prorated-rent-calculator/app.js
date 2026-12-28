(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { METHODS, moveIn, formula, unsavedReceipt, toReceipt } = window.ProrateMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.prorate.v1";
  const RECEIPT_KEY = "kelvarion.receipt.v1";
  const RECEIPTS_KEY = "kelvarion.receipts.v1";
  const MAX_TEXT = 200;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const defaults = () => ({
    rent: "", kind: "in", date: today(), method: "actual", deposit: "", petFee: "", nextRent: "",
    tenant: "", address: "", biz: "", phone: "", email: "",
  });

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function load() {
    const out = defaults();
    let saved = null;
    try {
      saved = window.QuoteCalc.draft(KEY);
    } catch { /* storage is off */ }
    for (const f of Object.keys(out)) if (saved?.[f] !== undefined) out[f] = typeof saved[f] === "string" && saved[f].length <= MAX_TEXT ? saved[f] : "";
    if (!["in", "out"].includes(out.kind)) out.kind = "in";
    if (!Object.hasOwn(METHODS, out.method)) out.method = "actual";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "prorated-rent");
  let used = false;
  let printed = false;

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Save a PDF before you close the page.";
    }
  }

  // Null until there is both a rent and a real date.
  const result = () => {
    const r = moveIn(state);
    return r && r.rent ? r : null;
  };
  const out = () => state.kind === "out";
  const period = (r) => `${r.from} to ${r.to} (${r.days} of ${r.daysInMonth} days)`;

  function draw() {
    profile.clearCopy();
    const r = result();
    $("extras").hidden = out();
    $("date-label").textContent = out() ? "Move-out date" : "Move-in date";
    $("s-title").textContent = out() ? "Final rent summary" : "Move-in cost summary";
    $("s-total-label").textContent = out() ? "Prorated rent due" : "Total due at move-in";
    $("jump-label").textContent = out() ? "Rent due" : "Total due";
    $("s-biz").textContent = state.biz || "Your name or LLC";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-tenant").textContent = state.tenant && "Tenant: " + state.tenant;
    $("s-address").textContent = state.address && "Property: " + state.address;
    $("s-period").textContent = r ? "Rental period: " + period(r) : "Enter the monthly rent and a date.";
    $("s-amount").textContent = format(r?.amount || 0);
    for (const f of ["deposit", "petFee", "nextRent"]) {
      $(`s-${f}-row`).hidden = !r?.[f];
      $(`s-${f}`).textContent = format(r?.[f] || 0);
    }
    $("s-total").textContent = $("jump-total").textContent = format(r?.total || 0);
    $("s-method").textContent = "Method: " + METHODS[state.method];
    $("s-formula").textContent = r ? formula(r, format) : "";
    $("s-daily").textContent = r && !r.full ? `Daily rate about ${format(r.daily)}.` : "";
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
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (PROFILE_FIELDS.includes(f.dataset.field)) profile.set(f.dataset.field, f.value);
      changed();
    });
  }

  $("blank").addEventListener("click", () => {
    if (!confirm("Clear these figures?")) return;
    state = profile.apply(defaults());
    used = printed = false;
    render();
    save();
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !result()) return;
    printed = true;
    track("print_click");
  });

  function summary(r) {
    return [
      out() ? "Final rent summary" : "Move-in cost summary",
      state.biz && "From: " + state.biz,
      state.tenant && "Tenant: " + state.tenant,
      state.address && "Property: " + state.address,
      "Period: " + period(r),
      "Prorated rent: " + format(r.amount),
      r.deposit && "Security deposit: " + format(r.deposit),
      r.petFee && "Pet fee: " + format(r.petFee),
      r.nextRent && "Next month's rent: " + format(r.nextRent),
      (out() ? "Prorated rent due: " : "Total due at move-in: ") + format(r.total),
      formula(r, format),
    ].filter(Boolean).join("\n");
  }

  const NEEDS = "Enter the monthly rent and a date first.";

  $("copy-text").addEventListener("click", async () => {
    const r = result();
    if (!r) return profile.clearCopy(NEEDS);
    await profile.copy(summary(r));
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. Paste it into a text to your tenant.";
    track("copy_summary");
  });

  // Hands the prorated amount and period to the receipt page, through its own saved draft.
  $("receipt").addEventListener("click", () => {
    if (!result()) return profile.clearCopy(NEEDS);
    const draft = read(RECEIPT_KEY);
    const list = read(RECEIPTS_KEY);
    const saved = Array.isArray(list) ? list.filter(Boolean) : [];
    if (unsavedReceipt(draft, saved) && !confirm("The receipt page has a receipt that has not been saved. Replace it?")) return;
    try {
      localStorage.setItem(RECEIPT_KEY, JSON.stringify(toReceipt(state, draft, saved, today(), format)));
    } catch {
      return profile.clearCopy("This browser is not saving data, so the receipt could not be filled in.");
    }
    track("receipt_started");
    location.href = "/landlords/rent-receipt-generator/";
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    state = profile.apply(load());
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  profile.connect(() => {
    profile.apply(state);
    render();
  });
  render();
})();
