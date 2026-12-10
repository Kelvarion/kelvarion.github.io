// Shared by the seller calculators: the lowest list price that reaches a net margin.
(function (root) {
  "use strict";
  const MAX_PRICE = 1e9;

  // orderAt(cents) returns { net, revenue }. Null when no price from min to max can reach the margin.
  function lowestPrice(orderAt, marginPct, min = 0, max = MAX_PRICE) {
    const meets = (price) => {
      const o = orderAt(price);
      return o.revenue > 0 && o.net * 100 >= o.revenue * marginPct - 1e-6;
    };
    if (marginPct >= 100 || !meets(max)) return null;
    let low = min;
    let high = max;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (meets(mid)) high = mid;
      else low = mid + 1;
    }
    // Fees are rounded to the cent, so a slightly lower price can also qualify.
    for (let price = Math.max(low - 25, min); price < low; price++) if (meets(price)) return price;
    return low;
  }

  const api = { lowestPrice, MAX_PRICE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SellerPrice = api;
})(globalThis);
