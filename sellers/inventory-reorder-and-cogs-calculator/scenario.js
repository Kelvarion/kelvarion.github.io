// Shareable scenarios: the figures on screen, carried in the link's # part, which browsers
// never send to a server. Only the listed fields travel, so names and notes cannot.
(function (root) {
  "use strict";
  // "6,5" is six and a half, not sixty-five: one comma before one or two final digits is a
  // decimal comma. Any other comma separates thousands.
  function plain(value) {
    const text = String(value ?? "").replace(/[$%\s]/g, "").replace(/^\+/, "");
    return /^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  }

  // A rule is the largest number a field takes, or the list of values a choice allows.
  function clean(value, rule) {
    if (typeof value !== "string") return null;
    if (Array.isArray(rule)) return rule.includes(value) ? value : null;
    if (root.QuoteCalc?.unread?.(value) || (rule === 1e7 && root.QuoteCalc?.over?.(value))) return null;
    // A fraction travels as a decimal.
    const text = value.includes("/") && root.QuoteCalc ? String(Number(root.QuoteCalc.num(value).toFixed(6))) : plain(value);
    if (text === "") return "";
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
    // A number over the limit is carried as typed, never cut to the limit: the page marks its box. A choice has to be one of its values.
    return Number(text) > rule && rule <= 1 ? null : text;
  }

  function encode(values, fields) {
    const params = new URLSearchParams({ scenario: "1" });
    for (const [key, rule] of Object.entries(fields)) params.set(key, clean(values[key], rule) ?? "");
    return "#" + params;
  }

  // Returns what the link holds for every field, or null if it is not a scenario. A number that cannot be read stays
  // as the link has it, so the page marks its box, and one the link leaves out is empty: neither turns into the
  // page's example. Left out of the answer: a choice the page does not know, which the visitor is asked for, and
  // the fields in own, which the page fills from its own rates when the link does not hold them.
  function decode(hash, fields, own = []) {
    if (typeof hash !== "string") return null;
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    if (params.get("scenario") !== "1") return null;
    const out = {};
    const unknown = [];
    for (const [key, rule] of Object.entries(fields)) {
      const held = params.get(key);
      if (held === null && own.includes(key)) continue;
      const value = clean(held ?? "", rule);
      if (value === null && Array.isArray(rule)) unknown.push(key);
      else out[key] = value ?? held.trim();
    }
    if (unknown.length) ask(unknown);
    return out;
  }

  // A choice the link does not hold in a way the page knows. Its list shows nothing, the answer makes way for
  // words, and no button writes it down until the visitor has chosen.
  let asked = false;
  function ask(keys) {
    if (asked || typeof document === "undefined") return;
    asked = true;
    // After the page's own script has filled in its boxes.
    queueMicrotask(() => {
      const open = keys.map((key) => document.querySelector(`main select[data-field="${key}"]`)).filter(Boolean);
      const sheet = document.getElementById("sheet");
      if (!open.length || !sheet) return;
      const jump = document.querySelector(".jump");
      const say = Object.assign(document.createElement("p"), { className: "error" });
      say.setAttribute("role", "status");
      sheet.before(say);
      for (const list of open) list.selectedIndex = -1;
      const check = () => {
        const left = open.filter((list) => list.selectedIndex < 0);
        for (const list of open) list.setAttribute("aria-invalid", String(left.includes(list)));
        for (const e of [sheet, jump]) if (e) e.style.display = left.length ? "none" : "";
        say.hidden = !left.length;
        say.textContent = left.length ? `No figure until ${left.length > 1 ? "these boxes are" : "this box is"} right. ${left.map((list) => `\u201c${list.closest("label").firstChild.data.trim()}\u201d: choose one from the list`).join(". ")}.` : "";
        return left;
      };
      check();
      for (const type of ["input", "change", "click"]) document.addEventListener(type, () => setTimeout(check, 0));
      document.addEventListener("click", (event) => {
        if (!/^(print|copy-text|copy-link|export-csv|save|proposal)$/.test(event.target.closest?.("button")?.id)) return;
        const left = check();
        if (!left.length) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        left[0].focus();
        const status = document.getElementById("copy-status") || document.getElementById("status");
        if (status) status.textContent = say.textContent;
      }, true);
    });
  }

  const link = (values, fields) => location.origin + location.pathname + encode(values, fields);

  // Back to the page without the link, where the visitor's own work is.
  const leave = () => location.replace(location.pathname + location.search);

  // A link pasted over the open page only changes the # part, so load it again.
  root.addEventListener?.("hashchange", () => {
    if (root.location.hash.startsWith("#scenario=1")) root.location.reload();
  });

  // Copies the link, using the page's own copy box.
  async function share(values, fields) {
    await root.KelvarionProfile.copy(link(values, fields), { plain: true });
    const status = document.getElementById("copy-status");
    if (status.textContent.startsWith("Copied")) status.textContent = "Link copied. It holds the figures, not names. Anyone who gets it can see them.";
  }

  const api = { clean, encode, decode, share, leave };
  if (typeof module !== "undefined") module.exports = api;
  else root.KelvarionScenario = api;
})(globalThis);
