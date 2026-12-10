(function () {
  "use strict";
  const { format, num } = window.QuoteCalc;
  const { markUp, markupForMargin, hourlyRate } = window.TradeMath;
  const $ = (id) => document.getElementById(id);
  const inputs = [...document.querySelectorAll("[data-rate]")];

  function drawMarkup() {
    const r = markUp($("cost").value, $("markup").value);
    $("price").textContent = format(r.price);
    $("profit").textContent = format(r.profit);
    $("margin").textContent = r.marginPct.toFixed(1) + "%";
    const markup = markupForMargin($("target").value);
    $("needed").textContent = markup === null
      ? "A margin has to be below 100%."
      : `To keep a ${num($("target").value, 1000)}% margin, mark up your cost by ${markup.toFixed(1)}%.`;
  }

  function drawRate() {
    const r = hourlyRate(Object.fromEntries(inputs.map((i) => [i.dataset.rate, i.value])));
    $("rate-error").hidden = !!r;
    $("rate-out").hidden = !r;
    if (!r) return;
    $("burdened").textContent = format(r.burdened);
    $("labor").textContent = format(r.labor);
    $("overhead").textContent = format(r.overhead);
    $("even").textContent = format(r.breakEven);
    $("rate").textContent = format(r.rate);
    const weekly = num(document.querySelector('[data-rate="billableHours"]').value, 1e5) / 52;
    $("weekly").textContent = `That is about ${weekly.toFixed(1)} billable hours a week over 52 weeks.`;
  }

  // Count each calculator once per visit, the first time somebody changes it.
  function watch(box, name, draw) {
    let used = false;
    $(box).addEventListener("input", () => {
      draw();
      if (used) return;
      used = true;
      window.kwTrack?.(name);
    });
    draw();
  }

  // The business details typed into the other tools head the printout.
  const profile = window.KelvarionProfile;
  function drawHead() {
    const p = profile.read();
    $("print-head").hidden = !p || !(p.biz || p.logo);
    $("p-biz").textContent = p?.biz || "";
    $("p-contact").textContent = [p?.phone, p?.email].filter(Boolean).join("  ·  ");
    $("p-license").textContent = p?.license ? "License / insurance: " + p.license : "";
  }
  profile.seed();
  profile.connect(drawHead);
  drawHead();

  $("print-rate").addEventListener("click", () => {
    window.kwTrack?.("rate_printed");
    document.body.classList.add("print-rate");
    window.print();
  });
  window.addEventListener("afterprint", () => document.body.classList.remove("print-rate"));

  watch("markup-box", "markup_calculator_used", drawMarkup);
  watch("rate-box", "rate_calculator_used", drawRate);
})();
