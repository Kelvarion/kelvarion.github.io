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

  // Plain text for an email or a note. Only what is on the screen, plus where it came from.
  $("copy-text").addEventListener("click", async () => {
    const rate = $("rate-out").hidden ? null : $("rate").textContent;
    const lines = [
      "Markup and margin (planning estimate)",
      `Cost ${format((r => r.price - r.profit)(markUp($("cost").value, $("markup").value)))}, markup ${num($("markup").value, 1000)}%: price ${$("price").textContent}, profit ${$("profit").textContent}, margin ${$("margin").textContent}`,
      $("needed").textContent,
      rate ? `Hourly rate: break-even ${$("even").textContent}, rate to charge ${rate} (${$("weekly").textContent.replace(/^That is about /, "about ").replace(/\.$/, "")})` : "Hourly rate: enter valid figures first.",
      "Example numbers unless you changed them; not financial or tax advice.",
      "Calculated at kelvarionworks.com/trades/markup-calculator/",
    ].join("\n");
    $("summary").value = lines;
    $("summary-box").hidden = false;
    try {
      await navigator.clipboard.writeText(lines);
      $("copy-status").textContent = "Copied.";
    } catch {
      $("summary").focus();
      $("summary").select();
      $("copy-status").textContent = "Your browser blocked copying. Copy the text from the box below.";
    }
    window.kwTrack?.("copy_summary");
  });

  $("print-rate").addEventListener("click", () => {
    window.kwTrack?.("rate_printed");
    document.body.classList.add("print-rate");
    window.print();
  });
  window.addEventListener("afterprint", () => document.body.classList.remove("print-rate"));

  watch("markup-box", "markup_calculator_used", drawMarkup);
  watch("rate-box", "rate_calculator_used", drawRate);
})();
