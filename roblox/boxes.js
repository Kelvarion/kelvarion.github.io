// Number boxes of the Roblox calculators: one reader, and no figure from a box that cannot be read.
// The reader follows the same rules as trades/quote/calc.js. A box can carry data-whole (no fractions),
// data-max (the most it takes) and data-min (the least it takes, so it cannot be empty).
(function (root) {
  "use strict";

  // One comma before one or two final digits is a decimal comma. Other commas stand in whole groups of three.
  function plain(text) {
    if (/^-?(\d{1,3}(\.\d{3})+|\d*),\d{1,2}$/.test(text)) return text.replace(/\./g, "").replace(",", ".");
    return /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(text) ? text.replace(/,/g, "") : text;
  }

  // The whole text has to be a number: 3.5, 1,234.50, 1/2 or 3 1/2, with or without $ or %. Anything else is NaN.
  function read(value) {
    var text = String(value == null ? "" : value).replace(/\s+/g, " ").replace(/^[$% ]+|[$% ]+$/g, "");
    text = text.replace(/^\+ ?\$? ?(?=[\d.,])/, "").replace(/^- ?\$? ?/, "-");
    var f = /^(?:(\d{1,3}(?:,\d{3})+|\d+)[ -])?(\d+)\/(\d+)$/.exec(text);
    if (f) return Number(f[3]) ? Number((f[1] || "0").replace(/,/g, "")) + Number(f[2]) / Number(f[3]) : NaN;
    if (/^-?\d{1,3}( \d{3})+([.,]\d*)?$/.test(text)) text = text.replace(/ /g, "");
    text = plain(text);
    return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
  }

  // What is wrong with a box, in words, or an empty string. An empty box counts as nothing typed.
  function fault(box) {
    var whole = "whole" in box.dataset, min = Number(box.dataset.min || 0), max = Number(box.dataset.max);
    if (!box.value.trim()) return min ? "Type a number from " + min + " up" : "";
    var n = read(box.value);
    if (!(n >= 0)) return whole ? "Type a whole number such as 25" : "Type a number such as 3.5 or 3 1/2";
    if (whole && n % 1) return "Type a whole number, with no fraction";
    if (n < min) return "Type a number from " + min + " up";
    return n > max ? "This box takes numbers up to " + max.toLocaleString("en-US") : "";
  }

  function $(id) { return document.getElementById(id); }
  function num(id) { return fault($(id)) ? 0 : read($(id).value) || 0; }
  function bad(ids) { return ids.map($).filter(fault); }

  function nameOf(box) {
    var copy = box.closest("label").cloneNode(true), set = box.closest("fieldset"), row = box.closest(".row");
    copy.querySelectorAll("input, [data-unread]").forEach(function (e) { e.remove(); });
    var name = copy.textContent.replace(/\s+/g, " ").trim();
    if (set) return set.querySelector("legend").textContent + ", " + name;
    return row ? "Group " + (Array.prototype.indexOf.call(document.querySelectorAll(".row"), row) + 1) + ", " + name : name;
  }

  function sentence(boxes) {
    return "No figure until " + (boxes.length > 1 ? "these boxes are" : "this box is") + " right. " + boxes.slice(0, 3).map(function (b) {
      return "\u201c" + nameOf(b) + "\u201d: " + fault(b).replace(/^T/, "t");
    }).join(". ") + ".";
  }

  // The message next to a box. It comes once the visitor has left the box, and goes as soon as the box is right.
  function mark() {
    document.querySelectorAll("main input[inputmode]").forEach(function (box) {
      var old = box.nextElementSibling && box.nextElementSibling.dataset.unread ? box.nextElementSibling : null, say = fault(box);
      if ((say && box === document.activeElement && !old) || say === (old ? old.textContent : "")) return;
      if (old) old.remove();
      box.style.borderColor = say ? "var(--bad)" : "";
      if (!say) { box.removeAttribute("aria-invalid"); box.removeAttribute("aria-describedby"); return; }
      var note = document.createElement("span");
      note.dataset.unread = "1";
      note.id = box.id + "-unread";
      note.style.cssText = "display:block;font-size:14px;font-weight:600;margin-top:4px;color:var(--bad)";
      note.textContent = say;
      box.after(note);
      box.setAttribute("aria-invalid", "true");
      box.setAttribute("aria-describedby", note.id);
    });
  }

  if (typeof document !== "undefined") {
    ["input", "change", "focusout"].forEach(function (type) { document.addEventListener(type, function () { setTimeout(mark, 0); }); });
    root.addEventListener("load", mark);
  }

  root.KWBoxes = { read: read, num: num, bad: bad, sentence: sentence };
})(globalThis);
