(function () {
  "use strict";
  const { format } = window.QuoteCalc;
  const { unsavedInvoice } = window.ProposalMath;
  const { usable, hundredths, hoursText, usage, period, nextMonth, statusUpdate, invoiceLines, toInvoice } = window.RetainerMath;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.retainer.v1";
  const INVOICE_KEY = "kelvarion.invoice.v1";
  const INVOICES_KEY = "kelvarion.invoices.v1";
  const MAX_CLIENTS = 5;
  const MAX_ENTRIES = 500;
  const MAX_TEXT = 200;
  const CLIENT_FIELDS = ["name", "hours", "fee", "rate", "start", "end"];

  const iso = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const today = () => iso(new Date());
  const newClient = () => {
    const now = new Date();
    return {
      name: "", hours: "", fee: "", rate: "",
      start: iso(new Date(now.getFullYear(), now.getMonth(), 1)), end: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)), entries: [],
    };
  };

  const text = (v) => typeof v === "string" && v.length <= MAX_TEXT;
  const isClient = (c) => c && CLIENT_FIELDS.every((f) => text(c[f]) || (c[f] === undefined && ["hours", "fee", "rate"].includes(f))) && Array.isArray(c.entries) && c.entries.length <= MAX_ENTRIES
    && c.entries.every((e) => e && text(e.date) && text(e.desc) && (e.hours === undefined || text(e.hours)));

  function parse(raw) {
    try {
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.clients) || !data.clients.length || data.clients.length > MAX_CLIENTS || !data.clients.every(isClient)) return null;
      const active = Number.isInteger(data.active) && data.clients[data.active] ? data.active : 0;
      return { clients: data.clients, active };
    } catch {
      return null;
    }
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const clientFields = [...document.querySelectorAll("[data-client]")];
  const youFields = [...document.querySelectorAll("[data-you]")];
  const track = (name) => window.kwTrack?.(name, "retainer");
  let used = false;
  let printed = false;

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      const saved = raw && parse(raw);
      // Keep unreadable data aside instead of letting the next save destroy it.
      if (raw && !saved) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      if (saved) return saved;
    } catch { /* storage is off */ }
    return { clients: [newClient()], active: 0 };
  }

  profile.seed();
  let state = load();
  const you = profile.apply({ biz: "", phone: "", email: "", license: "" });
  const client = () => state.clients[state.active];

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your log. Save a PDF before you close the page.";
    }
  }

  function draw() {
    profile.clearCopy();
    const c = client();
    const u = usage(c);
    $("pick").replaceChildren(...state.clients.map((item, i) => Object.assign(el("option", item.name || `Client ${i + 1}`), { value: i })));
    $("pick").value = state.active;
    $("add-client").disabled = state.clients.length >= MAX_CLIENTS;
    $("r-biz").textContent = you.biz || "Your name or studio";
    $("r-contact").textContent = [you.phone, you.email].filter(Boolean).join("  ·  ");
    $("r-period").textContent = period(c);
    $("r-client").textContent = c.name && "Client: " + c.name;
    $("r-bar").value = Math.min(u.percent, 100);
    const state_ = u.over ? `${hoursText(u.over)} over` : `${hoursText(u.remaining)} left`;
    $("r-summary").textContent = `${u.percent}% of included hours used, ${state_}.`;
    $("jump-total").textContent = state_;
    $("r-lines").replaceChildren(...u.counted.map((entry) => {
      const row = el("tr", "");
      row.append(el("td", `${entry.date} ${entry.desc || "Work"}`), el("td", usable(entry.hours) ? String(hundredths(entry.hours) / 100) : "Not counted"));
      return row;
    }));
    $("r-included").textContent = String(u.included / 100);
    $("r-used").textContent = String(u.used / 100);
    $("r-left-label").textContent = u.over ? "Hours over" : "Hours left";
    $("r-left").textContent = String((u.over || u.remaining) / 100);
    $("r-fee").textContent = format(u.fee);
    $("r-over").textContent = format(u.overCents);
    $("r-total").textContent = format(u.total);

    const sorted = c.entries.map((entry, i) => ({ entry, i })).sort((a, b) => b.entry.date.localeCompare(a.entry.date));
    $("entries").replaceChildren(...sorted.map(({ entry, i }) => {
      const title = `${entry.date}, ${usable(entry.hours) ? hoursText(hundredths(entry.hours)) : "hours not counted"}: ${entry.desc || "Work"}`;
      const remove = el("button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", "Delete " + title);
      remove.addEventListener("click", () => {
        if (!confirm(`Delete this entry? ${title}`)) return;
        c.entries.splice(i, 1);
        changed();
      });
      const item = el("li", "");
      item.append(el("span", title), remove);
      return item;
    }));
  }

  function changed() {
    draw();
    save();
    if (used) return;
    used = true;
    track("tool_used");
  }

  function render() {
    for (const f of clientFields) {
      if (f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, client()[f.dataset.client]);
    }
    for (const f of youFields) f.value = you[f.dataset.you];
    draw();
  }

  for (const f of clientFields) {
    f.addEventListener("input", () => {
      client()[f.dataset.client] = f.value;
      changed();
    });
  }
  for (const f of youFields) {
    f.addEventListener("input", () => {
      you[f.dataset.you] = f.value;
      profile.set(f.dataset.you, f.value);
      draw();
    });
  }

  $("pick").addEventListener("change", () => {
    state.active = Number($("pick").value);
    printed = false;
    render();
    save();
  });
  $("add-client").addEventListener("click", () => {
    if (state.clients.length >= MAX_CLIENTS) return;
    state.active = state.clients.push(newClient()) - 1;
    render();
    save();
  });
  $("remove-client").addEventListener("click", () => {
    const c = client();
    if (!confirm(`Delete ${c.name || "this client"} and ${c.entries.length} logged entries? This cannot be undone.`)) return;
    state.clients.splice(state.active, 1);
    if (!state.clients.length) state.clients.push(newClient());
    state.active = 0;
    render();
    save();
  });
  $("next-period").addEventListener("click", () => {
    const c = client();
    if (!c.start || !c.end) {
      $("status").textContent = "Set both period dates first.";
      return;
    }
    c.start = nextMonth(c.start);
    c.end = nextMonth(c.end);
    render();
    save();
  });

  $("add-entry").addEventListener("click", () => {
    const entry = { date: $("e-date").value, desc: $("e-desc").value.trim(), hours: $("e-hours").value.trim() };
    const c = client();
    const say = (message) => ($("entry-status").textContent = message);
    if (!entry.date || !hundredths(entry.hours)) return say("Enter a date and the hours worked.");
    if (c.entries.length >= MAX_ENTRIES) return say(`This client holds ${MAX_ENTRIES} entries. Delete old ones to add more.`);
    c.entries.push(entry);
    $("e-desc").value = $("e-hours").value = "";
    say((c.start && entry.date < c.start) || (c.end && entry.date > c.end) ? "Saved, but that date is outside the period, so it is not counted." : "Added.");
    changed();
    track("entry_added");
  });

  $("copy-text").addEventListener("click", async () => {
    await profile.copy(statusUpdate(client(), you.biz, format));
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied. Paste it into an email, Slack or a text to your client.";
    track("copy_summary");
  });

  $("print").addEventListener("click", () => window.print());
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || !client().entries.length) return;
    printed = true;
    track("print_click");
  });

  const readJson = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  };

  $("invoice").addEventListener("click", () => {
    if (!invoiceLines(client()).length) {
      profile.clearCopy("Add a retainer fee, or hours over with an overage rate, first.");
      return;
    }
    const draft = readJson(INVOICE_KEY);
    const saved = [readJson(INVOICES_KEY)].flat().filter((d) => d && typeof d.number === "string");
    if (unsavedInvoice(draft, saved) && !confirm("The invoice generator holds an invoice you have not saved. Replace it?")) return;
    try {
      // A draft that cannot be read is set aside, not written over.
      const raw = localStorage.getItem(INVOICE_KEY);
      if (raw && !draft) localStorage.setItem(INVOICE_KEY + ".unreadable", raw);
      localStorage.setItem(INVOICE_KEY, JSON.stringify(toInvoice(client(), you, draft, saved, today())));
    } catch {
      profile.clearCopy("This browser is not letting the tools share data. Type the invoice in by hand.");
      return;
    }
    track("convert_invoice");
    location.href = "/freelancers/invoice-generator/";
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    const next = parse(event.newValue);
    if (!next) return;
    state = next;
    render();
    $("status").textContent = "Updated with changes made in another tab.";
  });

  profile.connect(() => {
    profile.apply(you);
    render();
  });
  $("e-date").value = today();
  render();
})();
