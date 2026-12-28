(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var money = function (x) { return "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var FIELDS = ["price", "allowance", "value", "owed", "down", "fees", "apr"];
  // One reader for all calculators: trades/quote/calc.js. A text that is not a number, or an amount over its cap,
  // counts as nothing, and that file marks the box.
  var Q = window.QuoteCalc;
  function read() {
    var i = {};
    FIELDS.forEach(function (f) { i[f] = Q.num($(f).value); });
    if ($("value").value.trim() === "" || Q.unread($("value").value) || Q.over($("value").value)) i.value = "";
    i.apr = Math.min(i.apr, 60);
    return i;
  }
  function cell(row, text) { var c = document.createElement("td"); c.textContent = text; row.appendChild(c); }
  function render() {
    var out = window.FourSquare.compute(read());
    var term = Number($("term").value);
    var by = {};
    out.rows.forEach(function (r) { by[r.months] = r; });
    var body = $("rows");
    body.textContent = "";
    out.rows.forEach(function (r) {
      var tr = document.createElement("tr");
      if (r.months === term) tr.className = "on";
      var th = document.createElement("th"); th.scope = "row"; th.textContent = r.months + " mo"; tr.appendChild(th);
      cell(tr, money(r.payment)); cell(tr, money(r.interest)); cell(tr, money(r.total));
      var d = r.interest - by[60].interest;
      cell(tr, r.months === 60 ? "baseline" : (d < 0 ? "−" : "+") + money(Math.abs(d)));
      body.appendChild(tr);
    });
    var a = by[term], b = by[60], head = $("headline"), sub = $("subline");
    if (!out.financed) { head.textContent = "Nothing is being financed with these numbers."; sub.textContent = ""; }
    else if (term === 60) { head.textContent = money(b.payment) + " a month for 60 months, " + money(b.interest) + " in interest."; sub.textContent = "Pick another term to see what it changes."; }
    else {
      var dp = a.payment - b.payment, di = a.interest - b.interest;
      head.textContent = (di >= 0 ? "+" : "−") + money(Math.abs(di)) + " interest";
      sub.textContent = term + " months instead of 60: the payment is " + money(Math.abs(dp)) + (dp <= 0 ? " lower" : " higher") + " each month, and you pay " + money(Math.abs(di)) + (di >= 0 ? " more" : " less") + " in interest. The price does not change.";
    }
    $("t-financed").textContent = money(out.financed);
    $("t-charge").textContent = money(a.interest);
    $("t-apr").textContent = out.apr.toFixed(2) + "%";
    $("t-total").textContent = money(a.total);
    var g = out.tradeGap, gap = $("gap");
    gap.hidden = g === null || g === 0;
    if (g !== null && g !== 0) gap.textContent = g > 0
      ? "The trade allowance is " + money(g) + " below what you say the car is worth. That difference is money you would be giving up."
      : "The trade allowance is " + money(-g) + " above what you say the car is worth. Check that the price did not go up to cover it.";
  }
  function fill(v) { FIELDS.forEach(function (f) { $(f).value = v[f] || ""; }); $("term").value = "84"; render(); }
  var VIDEO = { price: "33000", apr: "7" };
  $("ex-video").addEventListener("click", function () { fill(VIDEO); });
  $("ex-owed").addEventListener("click", function () { fill({ price: "33000", owed: "3000", apr: "7" }); });
  $("form").addEventListener("input", render);
  $("form").addEventListener("change", render);
  $("form").addEventListener("submit", function (e) { e.preventDefault(); });
  render();
})();
