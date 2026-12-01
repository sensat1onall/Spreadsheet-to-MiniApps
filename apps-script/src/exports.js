// Downloads: checks the tables the page sent and turns them into file content.
// Sending the file (Bot API) and the temporary spreadsheet live in main.js.

var EXPORT_FORMATS = ["csv", "xlsx", "pdf"];
var EXPORT_COLUMN_TYPES = ["text", "money", "miles", "number", "percent", "date"];
var EXPORT_MAX_TABLES = 5;
var EXPORT_MAX_ROWS = 5000;
var EXPORT_MAX_COLUMNS = 30;
var EXPORT_MAX_CELL_TEXT = 500;

function exportCellOk_(v) {
  if (v === null) return true;
  if (typeof v === "number") return isFinite(v);
  return typeof v === "string" && v.length <= EXPORT_MAX_CELL_TEXT;
}

function exportTableOk_(t) {
  if (!t || typeof t.name !== "string" || !t.name || t.name.length > 60) return false;
  if (!Array.isArray(t.columns) || !t.columns.length || t.columns.length > EXPORT_MAX_COLUMNS) return false;
  var colsOk = t.columns.every(function (c) {
    return c && typeof c.label === "string" && c.label.length <= 60 && EXPORT_COLUMN_TYPES.indexOf(c.type) >= 0;
  });
  if (!colsOk || !Array.isArray(t.rows)) return false;
  return t.rows.every(function (r) {
    return Array.isArray(r) && r.length === t.columns.length && r.every(exportCellOk_);
  });
}

// -> {ok:true, format, title, fileName, tables} | {ok:false, code: "BAD_EXPORT" | "EXPORT_TOO_BIG"}
function validateExport(body) {
  var b = body || {};
  if (EXPORT_FORMATS.indexOf(b.format) < 0) return { ok: false, code: "BAD_EXPORT" };
  if (!Array.isArray(b.tables) || !b.tables.length || b.tables.length > EXPORT_MAX_TABLES) return { ok: false, code: "BAD_EXPORT" };
  if (b.tables.some(function (t) { return t && Array.isArray(t.rows) && t.rows.length > EXPORT_MAX_ROWS; })) {
    return { ok: false, code: "EXPORT_TOO_BIG" };
  }
  if (!b.tables.every(exportTableOk_)) return { ok: false, code: "BAD_EXPORT" };
  return {
    ok: true,
    format: b.format,
    title: String(b.title == null ? "" : b.title).slice(0, 120),
    fileName: String(b.fileName == null ? "" : b.fileName),
    tables: b.tables
  };
}

function safeFileName(name, format) {
  var base = String(name == null ? "" : name).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 80);
  return (base || "truck-stats") + "." + format;
}

function csvField_(v) {
  if (v === null || v === undefined) return "";
  var s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// One table as CSV: a BOM so Excel reads UTF-8, CRLF line ends, header first.
function toCsv(table) {
  var lines = [table.columns.map(function (c) { return csvField_(c.label); }).join(",")];
  table.rows.forEach(function (r) { lines.push(r.map(csvField_).join(",")); });
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

function numberFormatFor(type) {
  return { money: "$#,##0.00", miles: "#,##0", number: "#,##0", percent: "0%", date: "yyyy-mm-dd" }[type] || "@";
}
