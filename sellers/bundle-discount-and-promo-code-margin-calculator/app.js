(function () {
  "use strict";
  // Cost figures are kept in memory only.
  const { format } = window.QuoteCalc;
  const { promo } = window.PromoMath;
  // Only for its copy-to-clipboard box; this page has no business details.
  const profile = window.KelvarionProfile;
  const $ = (id) => document.getElementById(id);
  const el = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  const fields = [...document.querySelectorAll("[data-field]")];
  const track = (name) => window.kwTrack?.(name, "promo");
  const count = (n) => n.toLocaleString("en-US");
  const cents = (n) => format(Math.round(n));
  const pct = (n) => (n === null ? "n/a" : n.toFixed(1) + "%");
  let used = false;
  let printed = false;

  const scenario = window.KelvarionScenario;
  const SHARED = { type: ["percent", "dollar", "bundle"], price: 1e9, cogs: 1e9, ship: 1e8, units: 1e7, feePct: 100, fixed: 1e8, amount: 1e9, bundleQty: 1000, bundlePrice: 1e9, extraShip: 1e8 };
  const values = () => Object.fromEntries(fields.map((f) => [f.dataset.field, f.value]));
  const extra = (o) => (o.extraPct === null ? "n/a" : o.extra <= 0 ? "None" : `+${o.extraPct.toFixed(1)}% (+${count(o.extra)} units)`);

  function verdict(r) {
    if (r.baseTotal <= 0) return "You do not make a profit at the regular price, so there is nothing to earn back. Fix the price or costs first.";
    if (r.offer.orderProfit <= 0) return "Each sale in this promotion makes nothing or loses money. Selling more cannot make it up.";
    if (r.offer.extra <= 0) return "This promotion earns at least as much per unit as selling at the regular price one at a time.";
    return `To earn the same ${format(r.baseTotal)}, you need to sell ${count(r.offer.needed)} units instead of ${count(r.units)}.`;
  }

  function terms(v, r) {
    const offer = v.type === "bundle" ? `Bundle: ${r.offer.size} for ${format(r.offer.revenue)}` : v.type === "dollar" ? `${format(r.price - r.offer.revenue)} off` : `${pct(r.offer.discountPct)} off`;
    return `${offer} on a regular price of ${format(r.price)}.`;
  }

  function draw() {
    profile.clearCopy();
    const v = values();
    const bundle = v.type === "bundle";
    $("amount-box").hidden = bundle;
    for (const box of document.querySelectorAll(".bundle-only")) box.hidden = !bundle;
    document.querySelector('[data-field="amount"]').dataset.max = v.type === "dollar" ? "" : "100";
    $("amount-label").textContent = v.type === "dollar" ? "Discount ($)" : "Discount (%)";
    const r = promo(v);
    const ok = !r.problem;
    $("p-date").textContent = new Date().toLocaleDateString("en-CA");
    $("p-problem").textContent = r.problem || "";
    $("p-terms").textContent = ok ? terms(v, r) : "";
    $("p-verdict").textContent = ok ? verdict(r) : "";
    const cells = {
      price0: ok && format(r.price), price1: ok && cents(r.offer.unitPrice),
      profit0: ok && format(r.baseUnit), profit1: ok && cents(r.offer.unitProfit),
      margin0: ok && pct(r.baseMargin), margin1: ok && pct(r.offer.margin),
      extraPct: ok && extra(r.offer),
      needed: ok && (r.offer.needed === null ? "n/a" : count(r.offer.needed)),
      baseTotal: ok && format(r.baseTotal),
      maxDiscount: ok && (r.maxDiscountPct === null ? "None: already a loss" : `${pct(r.maxDiscountPct)} (${format(r.floorPrice)})`),
    };
    for (const [key, text] of Object.entries(cells)) $("p-" + key).textContent = text || "—";
    $("jump-total").textContent = ok ? (r.offer.extraPct === null ? "n/a" : "+" + Math.max(0, r.offer.extraPct).toFixed(1) + "%") : "—";
    $("p-table").replaceChildren(...(ok ? r.table : []).map((row) => {
      const tr = el("tr", "");
      const need = row.needed === null ? "n/a" : `${count(row.needed)} (+${row.extraPct.toFixed(0)}%)`;
      tr.append(el("td", row.pct + "%"), el("td", format(row.revenue)), el("td", format(row.orderProfit)), el("td", need));
      return tr;
    }));
  }

  function changed() {
    draw();
    if (used) return;
    used = true;
    track("tool_used");
  }

  for (const f of fields) f.addEventListener("input", changed);

  $("reset").addEventListener("click", () => {
    for (const f of fields) f.value = f.dataset.field === "type" ? "percent" : f.defaultValue;
    if (scenario.decode(location.hash, SHARED)) history.replaceState(null, "", location.pathname + location.search);
    used = printed = false;
    draw();
  });

  function summary() {
    const v = values();
    const r = promo(v);
    return [
      "Promotion break-even summary",
      terms(v, r),
      `Profit per unit: ${format(r.baseUnit)} before, ${cents(r.offer.unitProfit)} with the promotion`,
      `Margin: ${pct(r.baseMargin)} before, ${pct(r.offer.margin)} with the promotion`,
      `Extra sales needed: ${extra(r.offer)}`,
      verdict(r),
      r.maxDiscountPct === null ? "The regular price already loses money." : `Deepest discount without a loss: ${pct(r.maxDiscountPct)}`,
      "A planning estimate from the figures entered.",
      "Calculated at kelvarionworks.com/sellers/bundle-discount-and-promo-code-margin-calculator/",
    ].join("\n");
  }

  const refuse = () => profile.clearCopy(promo(values()).problem);
  $("copy-text").addEventListener("click", async () => {
    if (promo(values()).problem) return refuse();
    await profile.copy(summary());
    // The shared message is written for a customer.
    if ($("copy-status").textContent.startsWith("Copied")) $("copy-status").textContent = "Copied.";
    track("copy_summary");
  });
  $("print").addEventListener("click", () => (promo(values()).problem ? refuse() : window.print()));
  // Fires for the print button and for the browser's own print command.
  window.addEventListener("beforeprint", () => {
    if (printed || promo(values()).problem) return;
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
