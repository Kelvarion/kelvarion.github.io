// Live preview boxes on /landlords/ and /trades/. Runs in the browser only; nothing typed is stored or sent (only the word "used" is counted, once).
(function () {
  var fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function num(el) { var v = parseFloat(el.value); return isFinite(v) && v >= 0 ? v : 0; }
  function wire(box, calc) {
    var ins = [].slice.call(box.querySelectorAll('input')), used = false;
    function run() {
      var o = calc.apply(null, ins.map(num));
      Object.keys(o).forEach(function (k) { var n = box.querySelector('[data-out="' + k + '"]'); if (n) n.textContent = o[k]; });
    }
    ins.forEach(function (i) {
      i.addEventListener('input', function () {
        run();
        if (!used && window.kwTrack) { used = true; window.kwTrack('demo_used', box.getAttribute('data-demo')); }
      });
    });
    run();
  }
  var ll = document.getElementById('kwdemo-ll');
  if (ll) wire(ll, function (rent, exp, units) {
    units = Math.max(1, Math.round(units)); var gross = rent * units * 12, costs = exp * 12, net = gross - costs;
    return { gross: fmt.format(gross), costs: fmt.format(costs), net: fmt.format(net), ratio: gross > 0 ? Math.round(costs / gross * 100) + '%' : 'n/a' };
  });
  var tr = document.getElementById('kwdemo-tr');
  if (tr) wire(tr, function (labor, mat, margin) {
    margin = Math.min(margin, 90); var cost = labor + mat, price = cost / (1 - margin / 100), profit = price - cost;
    return { price: fmt.format(price), profit: fmt.format(profit), markup: cost > 0 ? (profit / cost * 100).toFixed(1) + '%' : 'n/a', cost: fmt.format(cost) };
  });
})();
