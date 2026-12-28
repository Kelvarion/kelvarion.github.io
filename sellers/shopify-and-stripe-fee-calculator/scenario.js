// Shareable scenarios: the figures on screen, carried in the link's # part, which browsers
// never send to a server. Only the listed fields travel, so names and notes cannot.
(function (root) {
  "use strict";
  // "6,5" is six and a half, not sixty-five: one comma before one or two final digits is a
  // decimal comma. Any other comma separates thousands.
  const bare = (value) => String(value ?? "").replace(/[$%\s]/g, "").replace(/^\+/, "");
  const comma = (text) => /^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text);
  function plain(value) {
    const text = bare(value);
    return comma(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  }

  // A rule is the largest number a field takes, or the list of values a choice allows.
  function clean(value, rule) {
    if (typeof value !== "string") return null;
    if (Array.isArray(rule)) return rule.includes(value) ? value : null;
    if (root.QuoteCalc?.unread?.(value) || (rule === 1e7 && root.QuoteCalc?.over?.(value))) return null;
    // A fraction travels as it was typed, 1 1/2 or 1/3: a decimal of it would be another number.
    if (value.includes("/") && root.QuoteCalc) return value.replace(/\s+/g, " ").trim();
    const text = plain(value);
    if (text === "") return "";
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
    // A number over the limit is carried as typed, never cut to the limit: the page marks its box. A choice has to be one of its values.
    if (Number(text) > rule && rule <= 1) return null;
    // A decimal comma travels as it was typed.
    return comma(bare(value)) ? bare(value) : text;
  }

  // The link opens with the sender's screen. An empty box these pages count as 0 travels as 0. The boxes in blank
  // mean something else when they are empty (no figure, or a part left out), so they travel empty and are named in
  // "empty", as is a list left on an answer without a value. "end" shows that nothing was cut off. A box in lacks was
  // asked for and is still empty, on a part of the page that is not in use: the next link does not hold it either.
  function encode(values, fields, blank = [], lacks = []) {
    const params = new URLSearchParams({ scenario: "1", empty: "" });
    const left = [];
    for (const [key, rule] of Object.entries(fields)) {
      const value = clean(values[key] ?? "", rule);
      if (value === null || lacks.includes(key)) continue;
      if (value === "" && (Array.isArray(rule) || blank.includes(key))) left.push(key);
      params.set(key, value === "" && !left.includes(key) ? "0" : value);
    }
    params.set("empty", left.join("."));
    params.set("end", "1");
    return "#" + params;
  }

  const has = (fields, key) => Object.prototype.hasOwnProperty.call(fields, key);

  // True when a part of the address speaks of a scenario in any form, whole or damaged.
  function names(text, fields, least) {
    let words = String(text ?? "").replace(/\+/g, " ");
    try {
      words = decodeURIComponent(words);
    } catch {}
    if (/scenar/i.test(words)) return true;
    return words.split(/[#?&;]/).filter((w) => w.includes("=") && has(fields, w.split("=")[0].trim())).length >= least;
  }

  // Returns what the link holds for every field, or null if the address names no scenario. A number that cannot be
  // read stays as the link has it, so the page marks its box. A box the link leaves out, holds empty without naming
  // it in "empty", or holds twice with different values stays empty, and the visitor is asked for it. An address
  // that names a scenario in any other way (in the ? part, a damaged marker, a link of another page) is not used at
  // all: every box stays empty. Left out of the answer: a choice the link does not hold in a way the page knows.
  let rules = {};
  function decode(hash, fields) {
    if (typeof hash !== "string") return null;
    rules = fields;
    const inQuery = names(root.location?.search, fields, 2);
    if (!names(hash, fields, 1) && !inQuery) return null;
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    let keys = [...params.keys()];
    const marks = params.getAll("scenario");
    const empty = (params.get("empty") || "").split(".").filter(Boolean);
    // Cut short on the way: a name or a value at the very end may have lost its last characters. A link made before
    // links ended in "end" cannot show whether it was cut, so the visitor confirms its last box.
    let cut = null;
    if (!params.has("end") && keys.length) {
      if (has(fields, keys.at(-1))) cut = keys.at(-1);
      else if (params.has("empty") && keys.at(-1) !== "empty") keys = keys.slice(0, -1);
    }
    const good = !inQuery && /^#scenario=1(&|$)/.test(hash) && marks.every((v) => v === "1") && params.getAll("empty").length < 2 &&
      [...keys.filter((k) => !["scenario", "empty", "end"].includes(k)), ...empty].every((k) => has(fields, k));
    const out = {};
    const missing = [];
    const unknown = [];
    for (const [key, rule] of Object.entries(fields)) {
      const held = good && key !== cut ? [...new Set(params.getAll(key).map((v) => v.trim()))] : [];
      if (held.length !== 1 || (held[0] === "") !== empty.includes(key)) {
        missing.push(key);
        if (!Array.isArray(rule)) out[key] = "";
        continue;
      }
      const value = clean(held[0], rule);
      if (value === null && Array.isArray(rule)) unknown.push(key);
      else out[key] = value ?? held[0];
    }
    const old = good && cut && !params.has("empty") && new Set(params.getAll(cut)).size === 1 && params.get(cut).trim();
    ask(missing, unknown, !good, old ? { [cut]: old } : {});
    return out;
  }

  // The boxes the link does not hold. calc.js shows no figure while one of them is empty, and names it.
  // A page may have two boxes for one value, of which it shows the one that belongs to the choice above them.
  function boxes(key) {
    const all = [...document.querySelectorAll(`main [data-field="${key}"], main [data-rate="${key}"], main [data-v="${key}"]`)];
    return all.length ? all : [document.getElementById(key)].filter(Boolean);
  }
  const lacking = (key) => boxes(key).some((input) => input.dataset.asked && !input.value.trim());
  let asked = false;
  let open = [];
  function ask(missing, unknown, refused, last) {
    if (asked || typeof document === "undefined") return;
    asked = true;
    if (refused) document.documentElement.dataset.link = "refused";
    for (const key of missing) {
      for (const input of boxes(key)) {
        if (input.tagName !== "INPUT") continue;
        input.dataset.asked = "1";
        if (last[key]) input.dataset.last = last[key].slice(0, 40);
      }
    }
    // A choice: its list shows nothing, the answer makes way for words, and no button writes it down until the
    // visitor has chosen. After the page's own script has filled in its boxes.
    const list = (key) => document.querySelector(`main select[data-field="${key}"]`);
    if ([...missing, ...unknown].some(list)) queueMicrotask(() => {
      open = [...missing, ...unknown].map(list).filter(Boolean);
      const sheet = document.getElementById("sheet");
      if (!sheet) return;
      const jump = document.querySelector(".jump");
      const say = Object.assign(document.createElement("p"), { className: "error" });
      say.setAttribute("role", "status");
      say.dataset.stop = "1";
      sheet.before(say);
      for (const choice of open) choice.selectedIndex = -1;
      const name = (choice) => `\u201c${choice.closest("label").firstChild.data.trim()}\u201d`;
      const check = () => {
        const left = open.filter((choice) => choice.selectedIndex < 0 && !choice.closest("[hidden]"));
        for (const choice of open) choice.setAttribute("aria-invalid", String(left.includes(choice)));
        for (const e of [sheet, jump]) if (e) e.style.display = left.length ? "none" : "";
        say.hidden = !left.length;
        const strange = left.filter((choice) => unknown.includes(choice.dataset.field));
        const gone = left.filter((choice) => !strange.includes(choice));
        const words = [];
        if (strange.length) words.push(`No figure until ${strange.length > 1 ? "these boxes are" : "this box is"} right. ${strange.map((choice) => `${name(choice)}: choose one from the list`).join(". ")}.`);
        if (gone.length) words.push(`${document.documentElement.dataset.link ? root.QuoteCalc.REFUSED + " Still open:" : "The link did not hold"} ${gone.map(name).join(", ")}. Choose from the list.`);
        words.push(root.QuoteCalc.missing?.(!!gone.length));
        say.textContent = left.length ? words.filter(Boolean).join(" ") : "";
        return left;
      };
      check();
      for (const type of ["input", "change", "click"]) document.addEventListener(type, () => setTimeout(check, 0));
      document.addEventListener("click", (event) => {
        if (!/^(full|print|print-rate|copy-text|copy-link|export-csv|save|proposal)$/.test(event.target.closest?.("button")?.id)) return;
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

  const link = (values, fields, blank) => location.origin + location.pathname + encode(values, fields, blank, Object.keys(fields).filter(lacking));

  // The page's own address, without the scenario.
  const home = () => location.pathname + (names(location.search, rules, 2) ? "" : location.search);

  // Back to the page without the link, where the visitor's own work is.
  const leave = () => location.replace(home());

  // The same without loading the page again: the boxes were just set back, so nothing is asked any more.
  function drop() {
    if (!names(location.hash, rules, 1) && !names(location.search, rules, 2)) return;
    history.replaceState(null, "", home());
    open = [];
    delete document.documentElement.dataset.link;
    for (const input of document.querySelectorAll("[data-asked]")) {
      delete input.dataset.asked;
      delete input.dataset.last;
    }
  }

  // A link pasted over the open page only changes the # part, so load it again.
  root.addEventListener?.("hashchange", () => {
    if (names(root.location.hash, rules, 1)) root.location.reload();
  });

  // Copies the link, using the page's own copy box.
  async function share(values, fields, blank) {
    await root.KelvarionProfile.copy(link(values, fields, blank), { plain: true });
    const status = document.getElementById("copy-status");
    if (status.textContent.startsWith("Copied")) status.textContent = "Link copied. It holds the figures, not names. Anyone who gets it can see them.";
  }

  const api = { clean, encode, decode, share, leave, drop };
  if (typeof module !== "undefined") module.exports = api;
  else root.KelvarionScenario = api;
})(globalThis);
