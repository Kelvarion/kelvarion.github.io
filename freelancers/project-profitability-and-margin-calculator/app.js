(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { project, problem, unsavedProposal, toProposal } = window.MarginMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.margin.v1";
  const PROPOSAL_KEY = "kelvarion.proposal.v1";
  const PROPOSALS_KEY = "kelvarion.proposals.v1";
  const MAX_TEXT = 200;

  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const defaults = () => ({ name: "", mode: "fee", fee: "", target: "", billable: "", admin: "", buffer: "", cost: "", subs: "", software: "" });

  const readJson = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  };

  function load() {
    const out = defaults();
    let saved = null;
    try {
      saved = window.QuoteCalc.draft(KEY);
    } catch { /* storage is off */ }
    for (const f of Object.keys(out)) if (saved?.[f] !== undefined) out[f] = typeof saved[f] === "string" && saved[f].length <= MAX_TEXT ? saved[f] : "";
    if (out.mode !== "target") out.mode = "fee";
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "margin");
  const sender = () => profile.read() || { biz: "", phone: "", email: "" };
  let used = false;
  let printed = false;

  profile.seed();
  const scenario = window.KelvarionScenario;
  const SHARED = { mode: ["fee", "target"], fee: 1e9, target: 100, billable: 1e6, admin: 1e6, buffer: 1000, cost: 1e6, subs: 1e9, software: 1e9 };
  const shared = scenario.decode(location.hash, SHARED);
  // A shared link is shown without ever writing over the visitor's own work.
  const fromLink = !!shared;
  let state = shared ? { ...defaults(), ...shared, mode: shared.mode || "fee" } : load();

  function save() {
    if (fromLink) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work.";
    }
  }

  const percent = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
  const hoursOf = (n) => String(Math.round(n * 100) / 100);
  const unit = (n) => (hoursOf(n) === "1" ? "hour" : "hours");
  // Rounded down, so the stated hours never lose money.
  const breakEven = (p) => (p.breakEven === null ? "n/a" : `${Math.floor(p.breakEven * 100 + 1e-7) / 100}`);

  function note(p) {
    if (p.breakEven === null) return "Enter your internal cost per hour to see break-even hours.";
    const spare = p.breakEven - p.hours;
    return spare >= 0 ? `${hoursOf(Math.floor(spare * 10 + 1e-7) / 10)} hours to spare before this project loses money.`
      : `This project loses money: the hours are ${hoursOf(Math.ceil(-spare * 10 - 1e-7) / 10)} past break-even.`;
  }

  function draw() {
    profile.clearCopy();
    const p = project(state);
    const why = problem(state, p);
    $("fee-row").hidden = p.solving;
    $("target-row").hidden = !p.solving;
    $("m-biz").textContent = sender().biz;
    $("m-date").textContent = day();
    $("m-name").textContent = state.name && "Project: " + state.name;
    $("m-problem").textContent = why;
    $("m-fee-label").textContent = p.solving ? "Recommended quote" : "Quoted fee";
    const money = (cents) => (why ? "—" : format(cents));
    $("m-fee").textContent = money(p.fee);
    $("m-direct").textContent = format(p.direct);
    $("m-gross").textContent = money(p.gross);
    $("m-hours").textContent = hoursOf(p.hours);
    $("m-hours-unit").textContent = unit(p.hours);
    $("m-labor").textContent = format(p.labor);
    $("m-net").textContent = money(p.net);
    $("m-margin").textContent = why ? "—" : percent(p.margin);
    $("m-markup").textContent = why ? "—" : percent(p.markup);
    $("m-effective").textContent = why || p.effective === null ? "—" : format(p.effective);
    $("m-breakeven").textContent = why ? "—" : breakEven(p);
    $("m-note").textContent = why ? "" : note(p);
    $("jump-label").textContent = p.solving ? "Recommended quote" : "Net profit";
    $("jump-total").textContent = money(p.solving ? p.fee : p.net);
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
      if (f.tagName !== "SELECT") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      changed();
    });
  }

  $("blank").addEventListener("click", () => {
    if (fromLink) return scenario.leave();
    if (!confirm("Clear this project?")) return;
    state = defaults();
    used = printed = false;
    render();
    save();
  });

  // Returns the figures, or null after saying why they cannot be used yet.
  function usable() {
    const p = project(state);
    const why = problem(state, p);
    if (!why) return p;
    profile.clearCopy(why);
    return null;
  }

  $("print").addEventListener("click", () => {
    if (usable()) window.print();
  });
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || problem(state, project(state))) return;
    printed = true;
    track("print_click");
  });

  function summary(p) {
    return [
      "Internal costing, not for client",
      state.name && "Project: " + state.name,
      `${p.solving ? "Recommended quote" : "Quoted fee"}: ${format(p.fee)}`,
      "Outside costs: " + format(p.direct),
      "Gross profit: " + format(p.gross),
      `Time: ${hoursOf(p.hours)} ${unit(p.hours)}, ${format(p.labor)}`,
      `Net profit: ${format(p.net)} (${percent(p.margin)} margin, ${percent(p.markup)} markup)`,
      "Effective hourly rate: " + format(p.effective),
      "Break-even hours: " + breakEven(p),
      note(p),
    ].filter(Boolean).join("\n");
  }

  $("copy-text").addEventListener("click", async () => {
    const p = usable();
    if (!p) return;
    await profile.copy(summary(p));
    // The shared message is written for a customer, and this one is not for them.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. This is internal: do not send it to your client.";
    track("copy_summary");
  });

  $("proposal").addEventListener("click", () => {
    const p = usable();
    if (!p) return;
    const draft = readJson(PROPOSAL_KEY);
    const saved = [readJson(PROPOSALS_KEY)].flat().filter(Boolean);
    if (unsavedProposal(draft, saved) && !confirm("The proposal builder holds a proposal you have not saved. Replace it?")) return;
    try {
      // A draft that cannot be read is set aside, not written over.
      const raw = localStorage.getItem(PROPOSAL_KEY);
      if (raw && !draft) localStorage.setItem(PROPOSAL_KEY + ".unreadable", raw);
      localStorage.setItem(PROPOSAL_KEY, JSON.stringify(toProposal(state.name.trim(), p.fee, sender(), day(), day(30))));
    } catch {
      profile.clearCopy("This browser is not letting the tools share data. Type the proposal in by hand.");
      return;
    }
    track("proposal_started");
    location.href = "/freelancers/project-proposal-and-scope-builder/";
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY || fromLink) return;
    state = load();
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  $("copy-link").addEventListener("click", async () => {
    await scenario.share(state, SHARED);
    track("scenario_link_copied");
  });

  profile.connect(draw);
  render();
  if (fromLink) $("status").textContent = "Opened from a shared link. Your own figures in this browser are kept as they were.";
})();
