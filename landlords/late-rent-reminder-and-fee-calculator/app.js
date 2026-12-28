(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { KINDS, daysPast, charge, blocked, message } = window.LateRentMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.laterent.v1";
  const MAX_TEXT = 200;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  // An empty "days" means: count from the due date.
  const defaults = () => ({
    tenant: "", address: "", period: "", rent: "", paid: "", due: "", grace: "5", days: "", feeType: "flat", feeFlat: "", feeRate: "",
    biz: "", phone: "", email: "",
  });

  function load() {
    const out = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      for (const f of Object.keys(out)) if (saved?.[f] !== undefined) out[f] = typeof saved[f] === "string" && saved[f].length <= MAX_TEXT ? saved[f] : "";
    } catch { /* start fresh */ }
    if (out.feeType !== "percent") out.feeType = "flat";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const field = (name) => fields.find((f) => f.dataset.field === name);
  const track = (name) => window.kwTrack?.(name, "late-rent");
  let used = false;
  let printed = false;

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work.";
    }
  }

  const figures = () => charge(state, today());

  function draw() {
    profile.clearCopy();
    $("print-status").textContent = "";
    const c = figures();
    if (state.days === "") field("days").value = state.due ? daysPast(state.due, today()) : "";
    $("flat-row").hidden = c.type !== "flat";
    $("rate-row").hidden = c.type !== "percent";
    $("rate-cap").hidden = c.type !== "percent" || !(window.QuoteCalc.num(state.feeRate) > 100);
    $("l-biz").textContent = state.biz || "Your name or LLC";
    $("l-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("l-date").textContent = "As of " + today();
    $("l-tenant").textContent = state.tenant && "Tenant: " + state.tenant;
    $("l-address").textContent = state.address && "Property: " + state.address;
    $("l-days").textContent = [
      state.period && "Period: " + state.period,
      state.due && "Due " + state.due,
      c.days ? `${c.days} day${c.days === 1 ? "" : "s"} past due` : "Not past due",
      c.grace ? `${c.grace}-day grace period` : "",
    ].filter(Boolean).join(" · ");
    $("l-rent").textContent = format(c.rent);
    $("l-paid").textContent = format(c.paid);
    $("l-balance").textContent = format(c.balance);
    $("l-fee").textContent = format(c.fee);
    $("l-total").textContent = $("jump-total").textContent = format(c.total);
    for (const kind of Object.keys(KINDS)) {
      const why = blocked(kind, state, c);
      const m = why ? null : message(kind, state, c, format);
      $(`email-${kind}`).textContent = why || m.email;
      $(`sms-${kind}`).textContent = why ? "" : m.sms;
    }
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

  for (const [kind, name] of Object.entries(KINDS)) {
    const card = document.createElement("div");
    card.className = "reminder";
    const part = (tag, props) => card.appendChild(Object.assign(document.createElement(tag), props));
    part("h3", { textContent: name });
    part("p", { id: `email-${kind}`, className: "pre" });
    part("p", { id: `sms-${kind}`, className: "hint" });
    for (const [form, label] of [["email", "Copy email"], ["sms", "Copy SMS"]]) {
      const button = part("button", { type: "button", textContent: label, id: `copy-${form}-${kind}` });
      button.setAttribute("aria-label", `${label}: ${name}`);
      button.addEventListener("click", async () => {
        // The copy message and fallback box sit under the reminder that was picked.
        card.append($("copy-area"));
        const c = figures();
        const why = blocked(kind, state, c);
        if (why) return profile.clearCopy(why);
        await profile.copy(message(kind, state, c, format)[form]);
        // The shared message is written for a customer.
        if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = `Copied. Paste it into your ${form === "sms" ? "text" : "email"} to your tenant.`;
        track("copy_" + form);
      });
    }
    $("reminders").appendChild(card);
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      const name = f.dataset.field;
      state[name] = f.value;
      // A new due date is counted afresh.
      if (name === "due") state.days = "";
      if (PROFILE_FIELDS.includes(name)) profile.set(name, f.value);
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

  function summary(c) {
    return [
      "Late rent balance, as of " + today(),
      state.biz && "From: " + state.biz,
      state.tenant && "Tenant: " + state.tenant,
      state.address && "Property: " + state.address,
      state.period && "Period: " + state.period,
      c.days ? `${c.days} day${c.days === 1 ? "" : "s"} past due` : "Not past due",
      "Rent due: " + format(c.rent),
      "Paid so far: " + format(c.paid),
      "Unpaid balance: " + format(c.balance),
      "Late fee: " + format(c.fee),
      "Total due now: " + format(c.total),
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    const c = figures();
    // The copy message and fallback box sit under the button that was used.
    $("copy-text").after($("copy-area"));
    if (!(c.rent > 0)) return profile.clearCopy("Enter the rent due first.");
    await profile.copy(summary(c), { plain: true });
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. Paste it into a text to your tenant.";
    track("copy_summary");
  });

  const printable = () => figures().rent > 0;
  $("print").addEventListener("click", () => {
    if (!printable()) {
      $("print-status").textContent = "Enter the rent due first.";
      return;
    }
    window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !printable()) return;
    printed = true;
    track("print_click");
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
