(function () {
  "use strict";
  const { format, safePayLink } = window.QuoteCalc;
  const { TONES, daysOverdue, charge, formula, reminder } = window.LateFeeMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.latefee.v1";
  const MAX_TEXT = 500;
  const PROFILE_FIELDS = ["biz", "phone", "email"];

  const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  // An empty "days" means: count from the due date.
  const defaults = () => ({
    client: "", number: "", amount: "", paid: "", due: "", days: "", feeType: "percent", feeRate: "", feeFlat: "",
    payLink: "", biz: "", phone: "", email: "",
  });

  function load() {
    const out = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      for (const f of Object.keys(out)) if (saved?.[f] !== undefined) out[f] = typeof saved[f] === "string" && saved[f].length <= MAX_TEXT ? saved[f] : "";
    } catch { /* start fresh */ }
    if (out.feeType !== "flat") out.feeType = "percent";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const field = (name) => fields.find((f) => f.dataset.field === name);
  const track = (name) => window.kwTrack?.(name, "late-invoice");
  let used = false;

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work.";
    }
  }

  function draw() {
    profile.clearCopy();
    const c = charge(state, today());
    if (state.days === "") field("days").value = state.due ? daysOverdue(state.due, today()) : "";
    $("rate-row").hidden = c.type === "flat";
    $("rate-cap").hidden = c.type === "flat" || !(window.QuoteCalc.num(state.feeRate) > 100);
    $("flat-row").hidden = c.type !== "flat";
    $("link-error").hidden = !state.payLink.trim() || !!safePayLink(state.payLink);
    $("l-biz").textContent = state.biz || "Your name or studio";
    $("l-number").textContent = state.number ? "Invoice " + state.number : "";
    $("l-client").textContent = state.client && "Client: " + state.client;
    $("l-days").textContent = [state.due && "Due " + state.due, c.days ? `${c.days} day${c.days === 1 ? "" : "s"} overdue` : "Not overdue"].filter(Boolean).join(" · ");
    $("l-amount").textContent = format(c.amount);
    $("l-paid-row").hidden = !c.paid;
    $("l-paid").textContent = "-" + format(c.paid);
    $("l-fee").textContent = format(c.fee);
    $("l-total").textContent = $("jump-total").textContent = format(c.total);
    $("l-formula").textContent = formula(state, c, format);
    for (const tone of Object.keys(TONES)) {
      const r = reminder(tone, state, c, format, safePayLink(state.payLink));
      const ready = c.days > 0 && c.total > 0;
      $(`email-${tone}`).textContent = ready ? r.email : "Enter the amount and a past due date to see this message.";
      $(`sms-${tone}`).textContent = ready ? r.sms : "";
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

  for (const [tone, name] of Object.entries(TONES)) {
    const card = document.createElement("div");
    card.className = "reminder";
    const part = (tag, props) => card.appendChild(Object.assign(document.createElement(tag), props));
    part("h3", { textContent: name });
    part("p", { id: `email-${tone}`, className: "pre" });
    part("p", { id: `sms-${tone}`, className: "hint" });
    for (const [kind, label] of [["email", "Copy email"], ["sms", "Copy SMS"]]) {
      const button = part("button", { type: "button", textContent: label, id: `copy-${kind}-${tone}` });
      button.setAttribute("aria-label", `${label}: ${name}`);
      button.addEventListener("click", async () => {
        // The copy message and fallback box sit under the reminder that was picked.
        card.append($("copy-area"));
        const c = charge(state, today());
        if (!(c.days > 0 && c.total > 0)) return profile.clearCopy("Enter the amount and a past due date first.");
        await profile.copy(reminder(tone, state, c, format, safePayLink(state.payLink))[kind]);
        // The shared message is written for a customer.
        if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = `Copied. Paste it into your ${kind === "sms" ? "text" : "email"} to your client.`;
        track("copy_" + kind);
      });
    }
    $("reminders").appendChild(card);
  }

  function summary(c) {
    return [
      "Late invoice balance, as of " + today(),
      state.biz && "From: " + state.biz,
      state.number && "Invoice: " + state.number,
      state.client && "Client: " + state.client,
      c.days ? `${c.days} day${c.days === 1 ? "" : "s"} overdue` : "Not overdue",
      "Invoice amount: " + format(c.amount),
      c.paid && "Paid so far: " + format(c.paid),
      "Late fee: " + format(c.fee),
      "Total due now: " + format(c.total),
      formula(state, c, format),
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    const c = charge(state, today());
    // The copy message and fallback box sit under the button that was used.
    $("copy-text").after($("copy-area"));
    if (!(c.days > 0 && c.total > 0)) return profile.clearCopy("Enter the amount and a past due date first.");
    await profile.copy(summary(c), { plain: true });
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. Paste it into your email or text to your client.";
    track("copy_summary");
  });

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
    if (!confirm("Clear this invoice?")) return;
    state = profile.apply(defaults());
    used = false;
    render();
    save();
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
