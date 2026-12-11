// "Export Summary CSV": what is on the sheet, written to a file in the browser. Nothing is sent.
(function (root) {
  "use strict";

  // A spreadsheet runs a cell that starts like a formula, so those get a leading apostrophe.
  // A plain number or amount such as -$1,234.50 is left alone: it cannot run anything.
  const AMOUNT = /^[-+]?\$?\d[\d,]*(\.\d+)?%?$/;
  function cell(value) {
    let text = String(value ?? "");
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

  // The figures on screen, or null while the page has nothing to show.
  function rows() {
    const sheet = document.getElementById("sheet");
    const results = [...sheet.querySelectorAll("dl > div")].filter((d) => d.checkVisibility())
      .map((d) => [text(d.querySelector("dt")), text(d.querySelector("dd"))]);
    if (text(sheet.querySelector('[id$="-problem"]')) || !results.some(([, v]) => v && v !== "—")) return null;
    const shown = (f) => f.tagName === "SELECT" ? text(f.selectedOptions[0]) : f.type === "checkbox" ? (f.checked ? "Yes" : "No") : f.value.trim();
    const inputs = [...document.querySelectorAll(".editor [data-field]")]
      .map((f) => [text(f.closest("label")?.firstChild) || f.dataset.field, shown(f)]).filter(([, v]) => v);
    const tables = [...sheet.querySelectorAll("table")].filter((t) => t.checkVisibility()).flatMap((t) => [[], ...[...t.rows].map((r) => [...r.cells].map(text))]);
    return [
      [text(document.querySelector("h1"))],
      ["Exported from", location.origin + location.pathname],
      [], ["Your figures"], ...inputs,
      [], ["Results"], ...results,
      ...tables,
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
