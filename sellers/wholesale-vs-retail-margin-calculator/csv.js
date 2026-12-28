// "Export Summary CSV": what is on the sheet, written to a file in the browser. Nothing is sent.
(function (root) {
  "use strict";

  // A spreadsheet runs a cell that starts like a formula, so those get a leading apostrophe.
  // A plain number or amount such as -$1,234.50 is left alone: it cannot run anything.
  // An amount with words after it, such as "+32.9% (+494 units)", starts with its digits instead: text, with no sign added.
  const AMOUNT = /^[-+]?\$?\d[\d,]*(\.\d+)?%?$/;
  function cell(value) {
    let text = String(value ?? "");
    if (!AMOUNT.test(text)) text = text.replace(/^\s*\+(?=\$?\d)/, "");
    if (/^[\t\r\n]|^\s*[=+\-@]/.test(text) && !AMOUNT.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }

  // The byte order mark makes Excel read the file as UTF-8.
  const csv = (rows) => "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";

  const api = { cell, csv };
  if (typeof module !== "undefined") {
    module.exports = api;
    return;
  }

  const button = document.getElementById("export-csv");
  const text = (e) => e?.textContent.replace(/\s+/g, " ").trim() ?? "";

  // One row per element in page order, with the section heading above its rows, so that
  // two boxes with the same label can be told apart.
  function walk(elements, row) {
    const out = [];
    let heading = "";
    for (const e of elements) {
      if (/^H[23]$/.test(e.tagName)) {
        heading = text(e.firstChild);
        continue;
      }
      const found = row(e);
      if (!found) continue;
      if (heading) out.push([], [heading]);
      else if (e.rowIndex === 0) out.push([]);
      heading = "";
      out.push(found);
    }
    return out;
  }

  const shown = (f) => f.tagName === "SELECT" ? text(f.selectedOptions[0]) : f.type === "checkbox" ? (f.checked ? "Yes" : "No") : f.value.trim();
  const input = (f) => !f.closest("[hidden]") && shown(f) ? [text(f.closest("label")?.firstChild) || f.dataset.field, shown(f)] : null;
  const result = (e) => !e.checkVisibility() ? null : e.tagName === "TR" ? [...e.cells].map(text) : [text(e.querySelector("dt")), text(e.querySelector("dd"))];

  // The figures on screen, or null while the page has nothing to show.
  function rows() {
    const sheet = document.getElementById("sheet");
    const ready = [...sheet.querySelectorAll("dl > div")].some((d) => d.checkVisibility() && !["", "—"].includes(text(d.querySelector("dd"))));
    if (text(sheet.querySelector('[id$="-problem"]')) || !ready) return null;
    return [
      [text(document.querySelector("h1"))],
      ["Exported from", location.origin + location.pathname],
      [], ["Your figures"], ...walk(document.querySelectorAll(".editor h2, .editor h3, .editor [data-field]"), input),
      [], ["Results"], ...walk(sheet.querySelectorAll("h2, h3, dl > div, tr"), result),
      [], ["Planning figures only, not financial or tax advice."],
    ];
  }

  button.addEventListener("click", () => {
    const status = document.getElementById("copy-status");
    const found = rows();
    if (!found) {
      status.textContent = "Fill in the figures first, then export.";
      return;
    }
    const slug = location.pathname.split("/").filter(Boolean).pop();
    const url = URL.createObjectURL(new Blob([csv(found)], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: `${slug}-summary.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    status.textContent = "CSV saved to your downloads.";
    root.kwTrack?.("csv_export", slug.replace(/-calculator$/, ""));
  });
})(globalThis);
