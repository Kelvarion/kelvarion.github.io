(function () {
  "use strict";
  const { totals, priceLine, format, safePayLink, settle } = window.QuoteCalc;
  const profile = window.KelvarionProfile;
  const KEY = "kelvarion.quote.v1";
  const HISTORY_KEY = "kelvarion.quotes.v1";
  const MAX_SAVED = 10;

  const COMMON = ["Disposal and dump fees", "Permit and inspection fees", "Travel and fuel", "Consumables and shop supplies", "Cleanup time", "Callback and warranty allowance"];
  const TRADES = {
    "Handyman": ["Material pickup time", "Wall or trim patching"],
    "Painting": ["Surface prep and repairs", "Masking and floor protection", "Primer"],
    "Plumbing": ["Shutoff valves and supply lines", "Access holes and patching"],
    "Electrical": ["Boxes, connectors and plates", "Troubleshooting time"],
    "HVAC": ["Refrigerant recovery", "Crane or lift rental"],
    "Roofing": ["Rotten decking allowance", "Flashing and drip edge"],
    "Lawn and landscaping": ["Equipment rental", "Green waste hauling"],
  };

  // Sample jobs so nobody has to start from a blank form. The prices are made up,
  // and every line stays flagged as an example until the contractor edits it.
  // Line: description, quantity, unit, unit cost, pass-through.
  const EXAMPLES = {
    "Handyman": ["Repair and touch up a damaged wall.", [["Labor", "6", "hr", "45"], ["Drywall and patching materials", "1", "lot", "60"], ["Material pickup time", "1", "hr", "45"], ["Disposal and dump fees", "1", "ea", "35"]]],
    "Painting": ["Repaint two rooms, walls and ceilings.", [["Painting labor", "16", "hr", "35"], ["Paint", "5", "gal", "42"], ["Surface prep and repairs", "3", "hr", "35"], ["Masking and floor protection", "1", "lot", "45"]]],
    "Plumbing": ["Replace a water heater.", [["Labor", "4", "hr", "65"], ["Water heater", "1", "ea", "650"], ["Shutoff valves and supply lines", "1", "lot", "55"], ["Permit and inspection fees", "1", "ea", "90", true]]],
    "Electrical": ["Add four outlets.", [["Labor", "6", "hr", "60"], ["Wire and breakers", "1", "lot", "85"], ["Boxes, connectors and plates", "1", "lot", "40"], ["Permit and inspection fees", "1", "ea", "75", true]]],
    "HVAC": ["Replace an outdoor condenser unit.", [["Labor", "6", "hr", "65"], ["Condenser unit", "1", "ea", "1800"], ["Refrigerant recovery", "1", "ea", "90"], ["Permit and inspection fees", "1", "ea", "120", true]]],
    "Roofing": ["Replace the shingles on a small roof.", [["Labor", "24", "hr", "45"], ["Shingles and underlayment", "15", "sq", "120"], ["Flashing and drip edge", "1", "lot", "180"], ["Disposal and dump fees", "1", "ea", "350"]]],
    "Lawn and landscaping": ["Spring cleanup and new mulch.", [["Labor", "8", "hr", "35"], ["Mulch", "6", "yd", "40"], ["Equipment rental", "1", "day", "90"], ["Green waste hauling", "1", "load", "60"]]],
  };

  const TEXT_FIELDS = ["biz", "phone", "email", "license", "client", "address", "number", "validUntil", "scope", "trade", "markup", "depositPct", "payLink", "payNote", "terms", "docType", "paid", "balanceLink", "invoiceDate"];
  const JOB_FIELDS = ["client", "address", "validUntil", "scope", "payLink", "docType", "paid", "balanceLink", "invoiceDate"];
  const PROFILE_FIELDS = ["biz", "phone", "email", "license"];
  // The editor enforces these, and restore rejects anything larger. Nothing is ever trimmed.
  const MAX_TEXT = 4000;
  const MAX_CELL = 300;
  const MAX_LINES = 200;

  // The numbers a draft has always held. One that is missing is asked for.
  const NUMBERS = ["markup", "depositPct"];
  const blankLine = () => ({ desc: "", qty: "1", unit: "", unitCost: "", passThrough: false, example: false });
  const defaults = () => ({
    biz: "", phone: "", email: "", license: "", client: "", address: "", number: "1001", validUntil: "", scope: "",
    trade: "Handyman", markup: "30", depositPct: "30", payLink: "", payNote: "",
    docType: "quote", paid: "", balanceLink: "", invoiceDate: "",
    terms: "Changes to the scope are quoted separately before work starts.",
    lines: [blankLine()],
  });

  // All or nothing: returns null for anything this page could not have saved.
  function clean(data) {
    const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    const isText = (v, max) => v === undefined || (typeof v === "string" && v.length <= max);
    if (!isObject(data) || !Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
    if (!TEXT_FIELDS.every((f) => isText(data[f], MAX_TEXT))) return null;
    const goodLine = (l) => isObject(l) && ["desc", "qty", "unit", "unitCost"].every((k) => isText(l[k], MAX_CELL))
      && ["passThrough", "example"].every((k) => l[k] === undefined || typeof l[k] === "boolean");
    if (!data.lines.every(goodLine)) return null;

    const out = defaults();
    for (const f of TEXT_FIELDS) if (data[f] !== undefined || NUMBERS.includes(f)) out[f] = data[f];
    if (!Object.hasOwn(TRADES, out.trade)) out.trade = "Handyman";
    if (out.docType !== "invoice") out.docType = "quote";
    out.lines = data.lines.map((l) => {
      const line = blankLine();
      for (const k of Object.keys(line)) if (l[k] !== undefined || k === "qty" || k === "unitCost") line[k] = l[k];
      return line;
    });
    return out;
  }

  // Counts a button press for the site owner. Only fixed labels, never anything typed.
  const track = (name) => window.kwTrack?.(name, state.trade);
  let started = false;
  let generated = false;
  let invoiced = false;
  let roomUsed = false;
  let roomCounted = false;

  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const fields = [...document.querySelectorAll("[data-field]")];
  profile.seed();
  let state = profile.apply(load());

  function parse(raw) {
    try {
      return clean(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const saved = parse(raw);
      // Keep unreadable data aside instead of letting the next save destroy it.
      if (raw && !saved) (localStorage.setItem(KEY + ".unreadable", raw), window.QuoteCalc.lost());
      return saved || defaults();
    } catch {
      return defaults();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Download a backup before you close the page.";
    }
  }

  function drawLines() {
    $("lines").replaceChildren(...state.lines.map((line, i) => {
      const row = $("line-row").content.firstElementChild.cloneNode(true);
      for (const input of row.querySelectorAll("[data-k]")) {
        const k = input.dataset.k;
        if (k === "passThrough") input.checked = line[k];
        else window.QuoteCalc.fill(input, line[k]);
        if (k !== "passThrough") input.maxLength = MAX_CELL;
        input.addEventListener("input", () => {
          line[k] = k === "passThrough" ? input.checked : input.value;
          line.example = false;
          row.classList.remove("example");
          update();
        });
      }
      row.classList.toggle("example", line.example);
      row.querySelector(".remove").addEventListener("click", () => {
        state.lines.splice(i, 1);
        if (!state.lines.length) state.lines.push(blankLine());
        drawLines();
        update();
        $("add-line").focus();
      });
      return row;
    }));
  }

  function drawForgot() {
    const have = new Set(state.lines.map((l) => l.desc.trim().toLowerCase()));
    const missing = [...COMMON, ...TRADES[state.trade]].filter((name) => !have.has(name.toLowerCase()));
    const unpriced = state.lines.filter((l) => l.desc.trim() && !priceLine(l, 0).cost).length;
    const covered = missing.length
      ? `${missing.length} common costs are not on this quote. Add the ones that apply.`
      : "Every item on this list is on the quote.";
    $("forgot-count").textContent = unpriced
      ? `${covered} Lines with no cost yet: ${unpriced}. Your customer will see $0.00.`
      : covered;
    $("forgot").replaceChildren(...missing.map((name) => {
      const b = el("button", "+ " + name);
      b.type = "button";
      b.addEventListener("click", () => {
        const line = { ...blankLine(), desc: name, passThrough: name.startsWith("Permit") };
        const empty = state.lines.findIndex((l) => !l.desc && !l.unitCost);
        if (empty >= 0) state.lines[empty] = line;
        else if (state.lines.length < MAX_LINES) state.lines.push(line);
        else return full();
        drawLines();
        update();
        const i = state.lines.indexOf(line);
        $("lines").children[i].querySelector('[data-k="unitCost"]').focus();
      });
      return b;
    }));
  }

  function full() {
    $("status").textContent = `A quote holds ${MAX_LINES} lines. Remove one to add another.`;
  }

  function drawQuote() {
    const t = totals(state.lines, state.markup, state.depositPct);
    $("p-cost").textContent = format(t.cost);
    $("p-profit").textContent = format(t.profit);
    $("p-margin").textContent = t.marginPct.toFixed(1) + "%";

    $("q-biz").textContent = state.biz || "Your business name";
    $("q-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("q-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("q-number").textContent = state.number ? "No. " + state.number : "";
    const invoice = state.docType === "invoice";
    $("q-title").textContent = invoice ? "Final invoice" : "Quote";
    $("q-valid").textContent = invoice
      ? (state.invoiceDate ? "Date " + state.invoiceDate : "")
      : (state.validUntil ? "Good until " + state.validUntil : "");
    $("q-for").textContent = [state.client && "For " + state.client, state.address].filter(Boolean).join(", ");
    $("q-scope").textContent = state.scope;

    // A line whose own boxes cannot be used stays on the sheet, and its amount turns into a dash.
    const { fine, num } = window.QuoteCalc;
    const counts = (l) => fine(l.qty) && !(num(l.qty) > 1e5);
    const usable = (l) => counts(l) && fine(l.unitCost);
    const markupFits = fine(state.markup) && !(num(state.markup) > 1000);
    $("q-lines").replaceChildren(...t.lines.filter((l) => l.desc || l.price || !usable(l)).map((l) => {
      const tr = document.createElement("tr");
      tr.append(el("td", l.desc || "Item"), el("td", [counts(l) ? l.qty : "—", l.unit].filter(Boolean).join(" ")), el("td", format(l.price)));
      if (usable(l) && (l.passThrough || markupFits)) tr.dataset.own = "1";
      return tr;
    }));

    $("q-total").textContent = $("jump-total").textContent = format(t.total);
    const hasExample = state.lines.some((l) => l.example);
    $("example-note").hidden = !hasExample;
    $("q-sample").hidden = !hasExample;
    $("quick").hidden = !hasExample || state.docType === "invoice";
    $("quick-total").textContent = format(t.total);
    $("save-prices").hidden = !hasOwnLines();
    $("save-prices").textContent = `Save these lines as my ${state.trade} prices`;
    const s = settle(t.total, state.paid);
    $("q-deposit-label").textContent = invoice ? "Deposit paid" : "Deposit to schedule";
    $("q-deposit").textContent = format(invoice ? s.paid : t.deposit);
    $("q-balance-label").textContent = !invoice ? "Balance on completion" : s.over ? "Paid more than the total" : "Balance due";
    $("q-balance").textContent = format(invoice ? s.over || s.due : t.balance);
    $("q-deposit-row").hidden = $("q-balance-row").hidden = !invoice && !t.deposit;

    $("link-error").hidden = !state.payLink.trim() || !!safePayLink(state.payLink);
    $("balance-link-error").hidden = !state.balanceLink.trim() || !!safePayLink(state.balanceLink);
    // A quote asks for the deposit and an invoice for the balance, each with its own link.
    const link = safePayLink(invoice ? state.balanceLink : state.payLink);
    const owed = invoice ? s.due : t.deposit;
    const pay = $("q-pay");
    pay.hidden = !link || !owed;
    if (pay.hidden) pay.removeAttribute("href");
    else pay.href = link;
    pay.textContent = `Pay the ${format(owed)} ${invoice ? "balance" : "deposit"}`;

    $("q-sign").hidden = invoice;
    $("invoice-panel").hidden = !invoice;
    $("to-invoice").textContent = invoice ? "Back to quote" : "Convert to final invoice";
    $("got-deposit").hidden = !t.deposit || s.paid > 0;
    $("got-deposit").textContent = `I received the ${format(t.deposit)} deposit`;
    $("q-paynote").textContent = state.payNote;
    drawPack();
    $("q-terms").textContent = state.terms;
  }

  // The priced example for each trade (guides built from the same trade files).
  const WORKED = {
    Handyman: "how-to-price-a-handyman-day-five-small-jobs", Painting: "how-much-to-charge-for-painting-a-room",
    Plumbing: "how-to-price-plumbing-jobs-water-heater-example", Electrical: "how-to-price-electrical-jobs-panel-upgrade-example",
    HVAC: "how-to-price-an-hvac-changeout-heat-pump-example", Roofing: "how-to-price-a-roofing-job-per-square",
    "Lawn and landscaping": "how-to-price-a-monthly-lawn-care-contract-example",
  };

  // The single-trade $29 suites (listing titles read on Gumroad 2026-12-16). Only these seven: the bundles stay off the page.
  // Wording: ".xlsx spreadsheet workbook", never "Excel" (only workbooks #1 and #2 have passed Microsoft Excel).
  const SUITES = {
    "Handyman": ["lacmdi", "handyman and remodeling estimate, quote and job costing"],
    "Painting": ["gkhbuu", "painting estimate, quote and invoice"],
    "Plumbing": ["kwfpl", "plumbing estimate, quote and invoice"],
    "Electrical": ["idiqp", "electrical estimate, quote and invoice"],
    "HVAC": ["wmimvt", "HVAC estimate, quote and invoice"],
    "Roofing": ["cggly", "roofing estimate, quote and invoice"],
    "Lawn and landscaping": ["hdnyq", "lawn care estimate, quote and invoice"],
  };
  // A trade counts as chosen once a sample or the trade box was used, or when it is not the default Handyman.
  let tradePicked = false;

  // The priced example for each trade, kept for a worked-example link if the page shows one.
  function drawPack() {
    const worked = $("worked");
    if (!worked) return;
    worked.href = "/guides/" + WORKED[state.trade] + "/?utm_source=trades_tool";
    worked.dataset.trackMeta = state.trade;
  }

  const hasOwnLines = () => state.lines.some((l) => !l.example && (l.desc || l.unitCost));

  function loadExample(trade) {
    if (hasOwnLines() && !confirm("Replace the line items on this quote with the example?")) return;
    fillExample(trade);
    track("template_loaded");
    // On a phone the lines sit several screens below the chips, so a tap looked like nothing happened.
    // The "get it as a PDF" card sits right under the chips: bring it into view.
    const card = $("quick");
    if (card && !card.hidden && card.getBoundingClientRect().bottom > window.innerHeight) {
      const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    }
  }

  function fillExample(trade) {
    const [scope, lines] = EXAMPLES[trade];
    if (!state.scope || Object.values(EXAMPLES).some(([s]) => s === state.scope)) state.scope = scope;
    state.trade = trade;
    tradePicked = true;
    state.lines = lines.map(([desc, qty, unit, unitCost, passThrough = false]) => ({ desc, qty, unit, unitCost, passThrough, example: true }));
    render();
  }

  // ?trade=plumbing opens that example on arrival. It never replaces lines the contractor wrote.
  function openFromLink() {
    const asked = new URLSearchParams(location.search).get("trade")?.trim().toLowerCase();
    const trade = asked && Object.keys(EXAMPLES).find((name) => name.toLowerCase().split(" ")[0] === asked);
    if (!trade) return;
    if (hasOwnLines()) {
      $("preset-note").textContent = "Your saved quote is still here. Tap a trade above to replace it with an example.";
    } else {
      fillExample(trade);
      $("preset-note").textContent = `${trade} example loaded. The prices are made up: put in your own.`;
      // Counted apart from a tap, so arriving by link is not mistaken for using the page.
      track("preset_loaded");
    }
    $("preset-note").hidden = false;
  }

  function draw() {
    profile.clearCopy();
    drawForgot();
    drawQuote();
    drawRoomsCard();
  }

  function update() {
    draw();
    save();
  }

  function render(keep = true) {
    for (const f of fields) {
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      window.QuoteCalc.fill(f, state[f.dataset.field]);
    }
    drawLines();
    if (keep) update();
    else draw();
  }

  $("trade").replaceChildren(...Object.keys(TRADES).map((name) => el("option", name)));
  // The contractor's own saved prices, one list per trade, kept on this device only.
  const PRICES_KEY = "kelvarion.prices.v1";
  const MAX_PRICE_LINES = 40;
  function readPrices() {
    try {
      const raw = JSON.parse(localStorage.getItem(PRICES_KEY) || "{}");
      const out = {};
      for (const trade of Object.keys(EXAMPLES)) {
        const lines = raw?.[trade];
        const ok = Array.isArray(lines) && lines.length && lines.length <= MAX_PRICE_LINES ? clean({ lines }) : null; // only the lines are used
        if (ok) out[trade] = ok.lines.map(({ desc, qty, unit, unitCost, passThrough }) => ({ desc, qty, unit, unitCost, passThrough: !!passThrough, example: false }));
      }
      return out;
    } catch {
      return {};
    }
  }
  function savePrices() {
    const lines = state.lines.filter((l) => !l.example && (l.desc || l.unitCost)).slice(0, MAX_PRICE_LINES);
    if (!lines.length) return;
    const all = readPrices();
    all[state.trade] = lines.map(({ desc, qty, unit, unitCost, passThrough }) => ({ desc, qty, unit, unitCost, passThrough: !!passThrough }));
    try {
      localStorage.setItem(PRICES_KEY, JSON.stringify(all));
      $("prices-note").textContent = `Saved ${lines.length} line${lines.length === 1 ? "" : "s"} as your ${state.trade} prices, on this device only. They now show beside the ${state.trade} example at the top.`;
      track("my_prices_saved");
    } catch {
      $("prices-note").textContent = "This browser could not save them.";
    }
    $("prices-note").hidden = false;
    drawStarters();
  }
  function loadPrices(trade) {
    const lines = readPrices()[trade];
    if (!lines) return;
    if (hasOwnLines() && !confirm("Replace the line items on this quote with your saved prices?")) return;
    state.trade = trade;
    tradePicked = true;
    state.lines = lines.map((l) => ({ ...l }));
    if (Object.values(EXAMPLES).some(([s]) => s === state.scope)) state.scope = "";
    started = generated = invoiced = roomUsed = roomCounted = false;
    render();
    $("prices-note").textContent = `Your saved ${trade} prices are in the lines below.`;
    $("prices-note").hidden = false;
    track("my_prices_loaded");
  }
  function drawStarters() {
    const mine = readPrices();
    const buttons = Object.keys(EXAMPLES).map((name) => {
      const b = el("button", name);
      b.type = "button";
      b.addEventListener("click", () => loadExample(name));
      return b;
    });
    for (const name of Object.keys(mine)) {
      const b = el("button", `My ${name} prices`);
      b.type = "button";
      b.className = "mine";
      b.addEventListener("click", () => loadPrices(name));
      buttons.push(b);
    }
    $("starters").replaceChildren(...buttons);
  }
  drawStarters();
  $("save-prices").addEventListener("click", savePrices);
  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      if (f.dataset.field === "trade") tradePicked = true;
      profile.set(f.dataset.field, f.value);
      update();
    });
  }

  // Printed footer switch (Ruling 104, experiment 2). On by default, kept in this browser, and it only changes the printed copy.
  const FOOT_KEY = "kelvarion.quote.footer.v1";
  const footOn = $("foot-on");
  const drawFoot = () => { $("q-foot").hidden = !footOn.checked; };
  try { if (localStorage.getItem(FOOT_KEY) === "off") footOn.checked = false; } catch (e) {}
  drawFoot();
  footOn.addEventListener("change", () => {
    try { localStorage.setItem(FOOT_KEY, footOn.checked ? "on" : "off"); } catch (e) {}
    drawFoot();
    track(footOn.checked ? "pdf_footer_on" : "pdf_footer_off");
  });

  $("add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) return full();
    state.lines.push(blankLine());
    drawLines();
    update();
    $("lines").lastElementChild.querySelector("input").focus();
  });

  $("print").addEventListener("click", () => window.print());

  // Last step of the short path: example job, then the PDF. The business name is asked only here.
  let quickPrinted = false;
  $("quick-biz").addEventListener("focus", () => {
    if (!$("quick-biz").value && state.biz) $("quick-biz").value = state.biz;
  });
  $("quick-print").addEventListener("click", () => {
    const name = $("quick-biz").value.trim();
    if (name) {
      state.biz = name;
      profile.set("biz", name);
      for (const f of fields) if (f.dataset.field === "biz") f.value = name;
      update();
    }
    // Asking for the PDF is the first thing the visitor does beyond tapping an example.
    if (!started) {
      started = true;
      track("quote_started");
    }
    quickPrinted = true;
    window.print();
  });

  $("backup").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
    a.download = "quote-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $("restore").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    let next = null;
    try {
      if (file.size < 2e6) next = clean(JSON.parse(await file.text()));
    } catch {
      next = null;
    }
    if (!next) {
      $("status").textContent = "That file is not a quote backup. Nothing was changed.";
      return;
    }
    profile.adopt(next);
    state = profile.apply(next);
    render();
    $("status").textContent = "Backup restored.";
  });

  $("new-quote").addEventListener("click", () => {
    if (!confirm("Clear the customer, payment link and line items and start the next quote? Save it or download a backup first if you need this one.")) return;
    const fresh = defaults();
    for (const f of JOB_FIELDS) state[f] = fresh[f];
    const n = parseInt(state.number, 10);
    // Skip past saved jobs, so reopening an old one never hands out a number twice.
    const used = readHistory().map((e) => parseInt(e.data.number, 10)).filter(Number.isFinite);
    state.number = Number.isFinite(n) ? String(Math.max(n, ...used) + 1) : "";
    state.lines = fresh.lines;
    started = generated = invoiced = roomUsed = roomCounted = false;
    render();
  });

  const today = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };

  $("to-invoice").addEventListener("click", () => {
    const invoice = state.docType !== "invoice";
    state.docType = invoice ? "invoice" : "quote";
    if (invoice && !state.invoiceDate) state.invoiceDate = today();
    render();
    if (!invoice) return;
    track("invoice_converted");
    $("invoice-panel").scrollIntoView({ block: "nearest" });
  });

  $("got-deposit").addEventListener("click", () => {
    state.paid = (totals(state.lines, state.markup, state.depositPct).deposit / 100).toFixed(2);
    render();
  });

  // What the customer needs to see, short enough to text. Never costs or markup.
  function summary() {
    const invoice = state.docType === "invoice";
    const t = totals(state.lines, state.markup, state.depositPct);
    const s = settle(t.total, state.paid);
    const link = safePayLink(invoice ? state.balanceLink : state.payLink);
    const owed = invoice ? s.due : t.deposit;
    return [
      state.biz,
      [invoice ? "Final invoice" : "Quote", state.number && "No. " + state.number, state.client && "for " + state.client].filter(Boolean).join(" "),
      "Total: " + format(t.total),
      invoice && "Deposit paid: " + format(s.paid),
      invoice && (s.over ? "Paid more than the total: " + format(s.over) : "Balance due: " + format(s.due)),
      !invoice && t.deposit && "Deposit to schedule: " + format(t.deposit),
      !invoice && t.deposit && "Balance on completion: " + format(t.balance),
      !invoice && state.validUntil && "Good until " + state.validUntil,
      link && owed && `Pay the ${invoice ? "balance" : "deposit"}: ${link}`,
      owed && state.payNote,
    ].filter(Boolean).join("\n");
  }

  // Hands the job to the change order or receipt form in this tab. It travels in sessionStorage, never in the
  // address, so customer details stay out of history and server logs, and it is gone once the form has read it.
  function handOff(to) {
    const t = totals(state.lines, state.markup, state.depositPct);
    const payload = {
      v: 1, to,
      title: state.scope.split("\n")[0].trim().slice(0, 200),
      client: state.client.slice(0, 200), address: state.address.slice(0, 300), number: state.number.slice(0, 100),
      total: t.total ? (t.total / 100).toFixed(2) : "",
      deposit: t.deposit ? (t.deposit / 100).toFixed(2) : "",
    };
    try {
      sessionStorage.setItem("kelvarion.handoff.v1", JSON.stringify(payload));
    } catch {
      // Blocked storage: the form simply opens empty.
    }
    track("handoff_" + to.replace("-", "_").replace("payment_receipt", "receipt"));
    location.assign("../" + to + "/");
  }
  $("to-change-order").addEventListener("click", () => handOff("change-order"));
  $("to-receipt").addEventListener("click", () => handOff("payment-receipt"));
  $("to-work-order").addEventListener("click", () => handOff("work-order"));
  $("to-sign-off").addEventListener("click", () => handOff("sign-off"));

  $("copy-text").addEventListener("click", async () => {
    if (!totals(state.lines, state.markup, state.depositPct).total) {
      profile.clearCopy("Add a priced line first.");
      return;
    }
    // Made-up prices must never reach a customer by text.
    if (state.lines.some((l) => l.example)) {
      profile.clearCopy("There are still example prices here. Change them before you text it.");
      return;
    }
    const name = state.docType === "invoice" ? "invoice_text_copied" : "quote_text_copied";
    await profile.copy(summary());
    track(name);
  });

  // Saved jobs: the last few quotes and invoices, kept in this browser.
  function readHistory() {
    let raw = null;
    try {
      raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      const good = list.flatMap((entry) => {
        const data = clean(entry?.data);
        return data ? [{ data }] : [];
      });
      if (good.length < list.length) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      return good.slice(0, MAX_SAVED);
    } catch {
      try {
        if (raw) localStorage.setItem(HISTORY_KEY + ".unreadable", raw);
      } catch { /* storage is off */ }
      return [];
    }
  }

  function writeHistory(list, message) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      $("status").textContent = message;
    } catch {
      $("status").textContent = "This browser could not save it. Download a backup instead.";
    }
    drawHistory();
  }

  const kind = (d) => (d.docType === "invoice" ? "Invoice" : "Quote");
  const title = (d) => [`${kind(d)} ${d.number ? "No. " + d.number : "(no number)"}`, d.client || "no customer name",
    window.QuoteCalc.gaps(d) ? "a number is missing" : format(totals(d.lines, d.markup, d.depositPct).total)].join(", ");
  // What makes two versions of a job differ, leaving out the business details.
  const content = (d) => JSON.stringify([TEXT_FIELDS.filter((f) => !PROFILE_FIELDS.includes(f)).map((f) => d[f]), d.lines]);

  function drawHistory() {
    $("history").replaceChildren(...readHistory().map(({ data }, i) => {
      const item = el("li", "");
      const open = el("button", "Open");
      const remove = el("button", "Delete");
      open.type = remove.type = "button";
      open.setAttribute("aria-label", "Open " + title(data));
      remove.setAttribute("aria-label", "Delete " + title(data));
      open.addEventListener("click", () => openSaved(i));
      const copy = el("button", "Use as new quote");
      copy.type = "button";
      copy.setAttribute("aria-label", "Use " + title(data) + " as a new quote");
      copy.addEventListener("click", () => copyAsNew(i));
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the saved ${title(data)}?`)) return;
        const list = readHistory();
        list.splice(i, 1);
        writeHistory(list, "Deleted.");
      });
      item.append(el("span", title(data)), open, copy, remove);
      return item;
    }));
  }

  // Same kind of job for the next customer: keep the lines, scope, markup and terms; clear the customer and payment link; next number.
  function copyAsNew(i) {
    const list = readHistory();
    const entry = list[i];
    if (!entry) return;
    const unsaved = hasOwnLines() && !list.some((e) => content(e.data) === content(state));
    if (unsaved && !confirm("Start a new quote from the saved one? What is on screen now has not been saved.")) return;
    const fresh = defaults();
    state = profile.apply(JSON.parse(JSON.stringify(entry.data)));
    for (const f of JOB_FIELDS) state[f] = fresh[f];
    state.scope = entry.data.scope;
    state.docType = "quote";
    state.lines = entry.data.lines.map((l) => ({ ...l, example: false }));
    const used = list.map((e) => parseInt(e.data.number, 10)).filter(Number.isFinite);
    state.number = used.length ? String(Math.max(...used) + 1) : "";
    started = generated = invoiced = roomUsed = roomCounted = false;
    render();
    $("status").textContent = `Started a new quote from ${title(entry.data)}. The customer and payment link are cleared.`;
    track("quote_copied");
  }

  function openSaved(i) {
    const list = readHistory();
    const entry = list[i];
    if (!entry) return;
    const unsaved = hasOwnLines() && !list.some((e) => content(e.data) === content(state));
    if (unsaved && !confirm("Open the saved job? What is on screen now has not been saved.")) return;
    state = profile.apply(entry.data);
    started = generated = invoiced = roomUsed = roomCounted = false;
    render();
    $("status").textContent = `Opened ${title(state)}.`;
  }

  $("save-job").addEventListener("click", () => {
    const list = readHistory();
    // Saving the same number again replaces it. A quote and its invoice are kept apart.
    const i = list.findIndex((e) => state.number && e.data.number === state.number && e.data.docType === state.docType);
    if (i >= 0) {
      if (list[i].data.client !== state.client && !confirm(`Replace the saved ${title(list[i].data)}?`)) return;
      list.splice(i, 1);
    } else if (list.length >= MAX_SAVED) {
      if (!confirm(`Only ${MAX_SAVED} are kept. Remove the oldest, ${title(list.at(-1).data)}?`)) return;
      list.pop();
    }
    list.unshift({ data: state });
    writeHistory(list, `Saved ${title(state)} on this device.`);
    track("quote_saved");
  });

  // Another open tab saved: show its version so this tab cannot overwrite it with stale data.
  window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) return drawHistory();
    if (event.key !== KEY) return;
    const next = parse(event.newValue);
    if (!next) return;
    state = profile.apply(next);
    render(false);
    $("status").textContent = "Updated with changes made in another tab.";
  });

  document.querySelector(".editor").addEventListener("input", (event) => {
    if (started || !event.target.matches("[data-field], [data-k]")) return;
    started = true;
    track("quote_started");
  });
  // The name "Save as PDF" suggests is the page title: make it the quote number and customer, restore it afterwards.
  const pageTitle = document.title;
  const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  const pdfName = () => [state.docType === "invoice" ? "Invoice" : "Quote", safeName(state.number), safeName(state.client)].filter(Boolean).join(" ").slice(0, 80);
  window.addEventListener("afterprint", () => { document.title = pageTitle; });
  // On screen only, once a quote has been made (Ruling 104, experiment 2): the matching $29 suite for the chosen trade,
  // and the $299 Web Studio site. Clicks are counted by the data-track labels in index.html (gumroad_click, studio_clicked).
  // Never part of the printed copy: the box is a .screen element.
  function showNext() {
    const suite = SUITES[state.trade];
    const show = !!suite && (tradePicked || state.trade !== "Handyman");
    $("next-suite").hidden = !show;
    if (show) {
      $("next-trade").textContent = state.trade === "Lawn and landscaping" ? "lawn care" : state.trade;
      const link = $("next-suite-link");
      link.href = `https://kelvarion.gumroad.com/l/${suite[0]}?utm_source=trades_tool&utm_campaign=quote_pdf`;
      link.textContent = `$29 ${suite[1]} .xlsx spreadsheet workbook`;
      link.dataset.trackMeta = `quote-cta:${state.trade}`.slice(0, 80);
    }
    // The order page fills its trade box from ?trade=. Only the trade travels, never a name or a price.
    const order = "https://kelvarionworks.com/studio/order/?utm_source=trades_tool&utm_campaign=quote_result";
    $("next-studio").href = tradePicked || state.trade !== "Handyman" ? `${order}&trade=${encodeURIComponent(state.trade)}` : order;
    $("next-step").hidden = false;
  }
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    document.title = pdfName();
    // An untouched sample is not a quote anybody wrote, so it does not count.
    const own = state.lines.some((l) => !l.example && priceLine(l, 0).cost);
    const fromExample = quickPrinted && state.lines.some((l) => l.example);
    quickPrinted = false;
    if ((!own && !fromExample) || !totals(state.lines, state.markup, state.depositPct).total) return;
    if (state.docType !== "invoice") showNext();
    // The short path prints the example job: counted as a generated quote, and also as its own event so reports can tell it from a priced quote.
    if (fromExample && !generated && state.docType !== "invoice") track("quote_generated_example_prices");
    // Invoices are counted apart, so they do not inflate the number of quotes.
    if (state.docType === "invoice") {
      if (!invoiced) track("invoice_generated");
      invoiced = true;
    } else {
      if (!generated) track("quote_generated");
      generated = true;
      if (roomUsed && !roomCounted) track("quote_generated_room_sheet");
      if (roomUsed) roomCounted = true;
    }
  });
  $("q-pay").addEventListener("click", () => track(state.docType === "invoice" ? "balance_link_clicked" : "deposit_link_clicked"));

  // ---- Painting room sheet (W36-B2B-S4, experiment 56). Measurements and rates stay in this browser. ----
  const ROOMS_KEY = "kelvarion.rooms.v1";
  const MAX_ROOMS = 30;
  const Room = window.RoomTakeoff;
  const ROOM_TEXT = ["name", "length", "width", "height", "doors", "windows", "doorArea", "windowArea", "doorWidth", "wallCoats", "ceilingCoats", "trimOverride", "doorsToPaint", "wallPrimer", "ceilingPrimer"];
  const RATE_KEYS = ["wall", "ceiling", "trim", "door"];

  function loadRooms() {
    const fresh = () => ({ rooms: [Room.blankRoom()], rates: { wall: "", ceiling: "", trim: "", door: "" }, settings: { ...Room.DEFAULTS } });
    try {
      const raw = JSON.parse(localStorage.getItem(ROOMS_KEY) || "null");
      if (!raw || !Array.isArray(raw.rooms) || raw.rooms.length > MAX_ROOMS) return fresh();
      const text = (v, max) => (typeof v === "string" && v.length <= max ? v : null);
      const out = fresh();
      out.rooms = raw.rooms.map((r) => {
        const room = Room.blankRoom();
        for (const k of ROOM_TEXT) if (r && text(r[k], k === "name" ? 60 : 20) !== null) room[k] = r[k];
        room.ceilingOn = !!(r && r.ceilingOn === true);
        return room;
      });
      for (const k of RATE_KEYS) if (raw.rates && text(raw.rates[k], 20) !== null) out.rates[k] = raw.rates[k];
      for (const k of Object.keys(Room.DEFAULTS)) if (raw.settings && text(raw.settings[k], 20) !== null) out.settings[k] = raw.settings[k];
      return out;
    } catch {
      return fresh();
    }
  }
  const sheet = loadRooms();
  function saveRooms() {
    try {
      localStorage.setItem(ROOMS_KEY, JSON.stringify(sheet));
    } catch { /* storage is off: the sheet still works for this visit */ }
  }

  const ROOM_LABEL = { length: "Length", width: "Width", height: "Height" };
  const touched = (r) => ["length", "width", "height"].some((k) => String(r[k]).trim() !== "");
  const money = (cents) => format(cents);
  const sqft = (v) => Room.exact(v);
  const gal = (v) => Room.fixed(v, 2);

  function drawRoomForms() {
    $("room-list").replaceChildren(...sheet.rooms.map((r, i) => {
      const box = $("room-tpl").content.firstElementChild.cloneNode(true);
      box.querySelector(".room-n").textContent = String(i + 1);
      for (const input of box.querySelectorAll("[data-r]")) {
        const k = input.dataset.r;
        if (k === "ceilingOn") input.checked = r.ceilingOn;
        else {
          input.value = r[k];
          input.maxLength = k === "name" ? 60 : 20;
        }
        input.addEventListener("input", () => {
          r[k] = k === "ceilingOn" ? input.checked : input.value;
          saveRooms();
          drawRoomOut();
        });
      }
      box.querySelector(".remove-room").addEventListener("click", () => {
        sheet.rooms.splice(i, 1);
        saveRooms();
        drawRoomForms();
        drawRoomOut();
        $("add-room").focus();
      });
      return box;
    }));
    for (const input of document.querySelectorAll("[data-rate]")) {
      input.value = sheet.rates[input.dataset.rate];
      input.maxLength = 20;
    }
    for (const input of document.querySelectorAll("[data-s]")) {
      input.value = sheet.settings[input.dataset.s];
      input.maxLength = 20;
    }
  }

  let roomPlan = { lines: [], skipped: [] };
  function drawRoomOut() {
    const active = sheet.rooms.map((r, i) => ({ r, i })).filter(({ r }) => touched(r));
    const rooms = active.map(({ r }) => r);
    const boxes = [...$("room-list").children];
    const j = Room.job(rooms, sheet.settings);
    let settingError = "";
    for (const { i } of active) boxes[i].querySelector(".room-error").hidden = true;
    for (const [n, { r, i }] of active.entries()) {
      const errs = Object.entries(j.results[n].errors);
      const own = errs.filter(([k]) => !k.startsWith("s.")).map(([, m]) => m);
      const set = errs.filter(([k]) => k.startsWith("s.")).map(([, m]) => m);
      if (set.length && !settingError) settingError = set.join(". ") + ".";
      const p = boxes[i].querySelector(".room-error");
      p.hidden = !own.length;
      p.textContent = own.join(". ") + ".";
    }
    for (const [i, r] of sheet.rooms.entries()) if (!touched(r)) boxes[i].querySelector(".room-error").hidden = true;
    $("s-error").hidden = !settingError;
    $("s-error").textContent = settingError;
    const badRate = RATE_KEYS.some((k) => String(sheet.rates[k]).trim() && !Room.rateOk(sheet.rates[k]));
    $("rate-error").hidden = !badRate;

    const out = $("room-out");
    roomPlan = { lines: [], skipped: [] };
    const rows = [];
    const row = (label, value, cls) => {
      const d = document.createElement("div");
      d.className = "room-out-row" + (cls ? " " + cls : "");
      d.append(el("span", label), el("span", value));
      rows.push(d);
    };
    if (!active.length) {
      rows.push(el("p", "Enter a length, width and height to see the take-off."));
      rows[0].className = "hint";
    } else if (!j.total) {
      rows.push(el("p", "Fix the marked rooms and settings to see the totals."));
      rows[0].className = "hint";
    } else {
      const t = j.total;
      j.results.forEach((x, n) => {
        const o = x.out;
        const who = (rooms[n].name || "").trim() || `Room ${active[n].i + 1}`;
        row(who, `walls ${sqft(o.net)} sq ft${o.ceilingArea.n ? `, ceiling ${sqft(o.ceilingArea)} sq ft` : ""}, trim ${sqft(o.trim)} ft${o.doors.n ? `, ${o.doors.n} door${o.doors.n === 1n ? "" : "s"}` : ""}`);
      });
      row("Wall paint to buy", `${t.buyGallons.wall} gal (${gal(t.rawGallons.wall)} gal needed)`, "total");
      if (t.rawGallons.ceiling.n) row("Ceiling paint to buy", `${t.buyGallons.ceiling} gal (${gal(t.rawGallons.ceiling)} gal needed)`, "total");
      if (t.rawGallons.primer.n) row("Primer to buy", `${t.buyGallons.primer} gal (${gal(t.rawGallons.primer)} gal needed)`, "total");
      for (const [k, label] of [["wall", "Wall hours"], ["ceiling", "Ceiling hours"], ["trim", "Trim hours"], ["door", "Door hours"], ["wallPrimer", "Wall primer hours"], ["ceilingPrimer", "Ceiling primer hours"]]) {
        if (t.hours[k].n) row(label, Room.hours(t.hours[k]));
      }
      row("Total hours, one painter", Room.hours(t.hours.total), "total");
      if (badRate) {
        rows.push(el("p", "Fix the marked rate to see the amounts."));
        rows.at(-1).className = "hint";
      } else roomPlan = Room.lines(rooms, j.results, sheet.rates);
      if (roomPlan.lines.length) {
        for (const l of roomPlan.lines) row(l.desc, `${l.qty} ${l.unit} × $${Room.fixed(Room.dec(l.unitCost), 2)} = ${money(l.cents)}`);
        row("Rooms subtotal, no markup", money(roomPlan.subtotalCents), "total");
      }
      if (roomPlan.skipped.length) {
        const names = { wall: "walls", ceiling: "the ceiling", trim: "trim", door: "doors" };
        const p = el("p", `No rate entered for ${roomPlan.skipped.map((k) => names[k]).join(", ")}, so those lines are left off.`);
        p.className = "hint";
        rows.push(p);
      }
    }
    out.replaceChildren(...rows);
    $("rooms-to-quote").disabled = !roomPlan.lines.length;
  }

  function addRoomLines() {
    const incoming = roomPlan.lines;
    if (!incoming.length) return;
    const own = state.lines.filter((l) => !l.example && (l.desc || l.unitCost));
    const seen = new Set(own.map((l) => l.desc));
    if (incoming.some((l) => seen.has(l.desc)) && !confirm("Some of these lines are already on the quote. Add them again?")) return;
    if (own.length + incoming.length > MAX_LINES) {
      $("rooms-note").textContent = `A quote holds ${MAX_LINES} lines. Remove some first.`;
      $("rooms-note").hidden = false;
      return;
    }
    if (Object.values(EXAMPLES).some(([s]) => s === state.scope)) state.scope = "";
    state.trade = "Painting";
    state.lines = [...own, ...incoming.map(({ cents, ...l }) => l)];
    roomUsed = true;
    render();
    $("rooms-note").textContent = `Added ${incoming.length} line${incoming.length === 1 ? "" : "s"} to the quote, at cost with no markup on them. They are in the line items below.`;
    $("rooms-note").hidden = false;
    track("room_lines_added");
  }

  function drawRoomsCard() {
    $("rooms-card").hidden = state.trade !== "Painting";
  }

  $("add-room").addEventListener("click", () => {
    if (sheet.rooms.length >= MAX_ROOMS) return;
    sheet.rooms.push(Room.blankRoom());
    saveRooms();
    drawRoomForms();
    drawRoomOut();
    $("room-list").lastElementChild.querySelector("input").focus();
  });
  for (const input of document.querySelectorAll("[data-rate]")) {
    input.addEventListener("input", () => {
      sheet.rates[input.dataset.rate] = input.value;
      saveRooms();
      drawRoomOut();
    });
  }
  for (const input of document.querySelectorAll("[data-s]")) {
    input.addEventListener("input", () => {
      sheet.settings[input.dataset.s] = input.value;
      saveRooms();
      drawRoomOut();
    });
  }
  $("rooms-to-quote").addEventListener("click", addRoomLines);
  drawRoomForms();
  drawRoomOut();

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
  drawHistory();
  // The counter script is deferred, so it only exists once the document is ready.
  document.addEventListener("DOMContentLoaded", openFromLink);
})();
