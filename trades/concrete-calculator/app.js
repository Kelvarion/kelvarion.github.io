(function () {
  "use strict";
  const { format, num, fine } = window.QuoteCalc;
  const { concrete, concreteJob } = window.TradeMath;
  const KEY = "kelvarion.concrete.v1";
  // Prices and markup carry over to the next estimate; the customer and sizes do not.
  const JOB_FIELDS = ["length", "width", "thick", "diameter", "depth", "count", "other", "labor", "client", "address", "date", "description"];
  const SHAPES = ["slab", "footing", "round"];
  const MAX_TEXT = 4000;

  const defaults = () => ({
    shape: "slab", length: "", width: "", thick: "", diameter: "", depth: "", count: "1", waste: "10",
    yardPrice: "", other: "", labor: "", markup: "20", client: "", address: "", date: "", description: "",
    biz: "", phone: "", email: "", license: "",
  });

  const $ = (id) => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-field]")];
  const profile = window.KelvarionProfile;
  const track = (name) => window.kwTrack?.(name);
  let started = false;
  let generated = false;

  // Returns null for anything this page could not have saved.
  function parse(raw) {
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      const out = defaults();
      for (const key of Object.keys(out)) {
        if (data[key] === undefined) continue;
        if (typeof data[key] !== "string" || data[key].length > MAX_TEXT) return null;
        out[key] = data[key];
      }
      if (!SHAPES.includes(out.shape)) out.shape = "slab";
      return out;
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

  profile.seed();
  let state = profile.apply(load());

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      $("status").textContent = "This browser is not saving your work. Print or save the PDF before you close the page.";
    }
  }

  const amounts = () => {
    const c = concrete(state.shape, state);
    return { ...c, job: concreteJob(c.orderYards, state) };
  };
  // Never show a real pour as 0.00 yards.
  const yd = (n) => (n > 0 ? Math.max(n, 0.01) : 0).toFixed(2) + " cu yd";

  // The sheet names no size and no amount from a box that cannot be used or is over its limit.
  const SIZES = { slab: ["length", "width", "thick"], footing: ["length", "width", "thick"], round: ["diameter", "depth", "count"] };
  const sizeFits = () => SIZES[state.shape].every((f) => fine(state[f]) && !(num(state[f]) > 1e5));
  const wasteFits = () => fine(state.waste) && !(num(state.waste) > 100);

  // The size in words, using only the numbers that shape needs.
  function sizeText() {
    const n = (f) => num(state[f], 1e5);
    if (state.shape === "round") {
      const many = Math.floor(n("count"));
      return `${many} round ${many === 1 ? "hole or column" : "holes or columns"}, ${n("diameter")} in across, ${n("depth")} in deep`;
    }
    return state.shape === "slab"
      ? `Slab ${n("length")} ft × ${n("width")} ft, ${n("thick")} in thick`
      : `Footing or wall ${n("length")} ft long, ${n("width")} in wide, ${n("thick")} in high`;
  }

  function draw() {
    profile.clearCopy();
    for (const group of document.querySelectorAll("[data-shape]")) group.hidden = !group.dataset.shape.includes(state.shape);
    const footing = state.shape === "footing";
    $("width-label").textContent = footing ? "Width (inches)" : "Width (feet)";
    $("thick-label").textContent = footing ? "Height or depth (inches)" : "Thickness (inches)";

    const a = amounts();
    $("yards").textContent = yd(a.yards);
    $("order").textContent = a.orderYards.toFixed(2) + " cu yd";
    for (const lb of ["80", "60", "40"]) $("bags" + lb).textContent = a.bags[lb];
    $("p-mix").textContent = format(a.job.mix);
    $("p-cost").textContent = format(a.job.cost);
    $("p-profit").textContent = format(a.job.profit);

    $("s-biz").textContent = state.biz || "Your business name";
    $("s-contact").textContent = [state.phone, state.email].filter(Boolean).join("  ·  ");
    $("s-license").textContent = state.license ? "License / insurance: " + state.license : "";
    $("s-date").textContent = state.date;
    $("s-for").textContent = [state.client && "For " + state.client, state.address].filter(Boolean).join(", ");
    $("s-description").textContent = state.description;
    $("s-size").textContent = a.feet && sizeFits() ? sizeText() : "";
    $("s-amount").textContent = a.feet && sizeFits() && wasteFits() ? `Concrete: ${yd(a.yards)}, including waste` : "";
    $("s-price-row").hidden = !a.feet || !a.job.price;
    $("s-price").textContent = format(a.job.price);
  }

  function update() {
    draw();
    save();
  }

  function render(keep = true) {
    for (const f of fields) {
      if (f.tagName !== "SELECT" && f.type !== "date") f.maxLength = MAX_TEXT;
      f.value = state[f.dataset.field];
    }
    if (keep) update();
    else draw();
  }

  for (const f of fields) {
    f.addEventListener("input", () => {
      state[f.dataset.field] = f.value;
      profile.set(f.dataset.field, f.value);
      update();
      if (started) return;
      started = true;
      track("concrete_calculator_used");
      window.kwTrack?.("tool_used", "concrete");
    });
  }

  $("clear").addEventListener("click", () => {
    if (!confirm("Clear this estimate and start the next one? Save the PDF first if you need it.")) return;
    const fresh = defaults();
    for (const f of JOB_FIELDS) state[f] = fresh[f];
    generated = false;
    render();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    const next = parse(event.newValue);
    if (!next) return;
    state = profile.apply(next);
    render(false);
    $("status").textContent = "Updated with changes made in another tab.";
  });

  $("print").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (generated || !amounts().feet) return;
    generated = true;
    track("concrete_estimate_generated");
  });

  // Short enough to text to the customer. Costs and markup are left out.
  $("copy-text").addEventListener("click", async () => {
    const a = amounts();
    if (!a.feet) {
      profile.clearCopy("Enter the size first.");
      return;
    }
    await profile.copy([
      state.biz,
      ["Concrete estimate", state.client && "for " + state.client].filter(Boolean).join(" "),
      state.address,
      state.description,
      sizeText(),
      `Concrete: ${yd(a.yards)}, including waste`,
      a.job.price && "Estimated price: " + format(a.job.price),
    ].filter(Boolean).join("\n"));
    track("concrete_text_copied");
  });

  profile.connect(() => {
    profile.apply(state);
    render(false);
  });
  render();
})();
