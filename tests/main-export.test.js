const test = require("node:test");
const assert = require("node:assert");
const { loadScripts } = require("./helpers/load");

// A fake of the few Apps Script services spreadsheetFile_ uses. New sheets are
// 1000 rows × 26 columns, and ranges past that throw, like the real thing.
function fakeAppsScript(fetchCode) {
  const trashed = [];
  const fetched = [];
  const range = () => ({ setValue() { return this; }, setValues() { return this; }, setFontWeight() { return this; }, setNumberFormat() { return this; } });
  const sheet = (name) => ({
    name, maxRows: 1000, maxCols: 26,
    setName(n) { this.name = n; return this; },
    getMaxRows() { return this.maxRows; },
    getMaxColumns() { return this.maxCols; },
    insertRowsAfter(after, n) { this.maxRows += n; return this; },
    insertColumnsAfter(after, n) { this.maxCols += n; return this; },
    getRange(r, c, nr = 1, nc = 1) {
      if (r + nr - 1 > this.maxRows || c + nc - 1 > this.maxCols) throw new Error("Those coordinates are outside the dimensions of the sheet.");
      return range();
    },
    setFrozenRows() {}, autoResizeColumns() {}, setColumnWidth() {}
  });
  const sheets = [sheet("Sheet1")];
  const book = { getId: () => "tmp-1", getSheets: () => sheets, insertSheet(n) { const s = sheet(n); sheets.push(s); return s; } };
  const globals = {
    SpreadsheetApp: { create: () => book, flush() {} },
    UrlFetchApp: { fetch(url) { fetched.push(url); return { getResponseCode: () => fetchCode, getBlob: () => ({ setName(n) { this.name = n; return this; } }) }; } },
    ScriptApp: { getOAuthToken: () => "token" },
    DriveApp: { getFileById: (id) => ({ setTrashed: () => trashed.push(id) }) }
  };
  return { globals, trashed, fetched };
}

const job = (rows, cols) => ({
  format: "xlsx", title: "Truck Stats — Everything", fileName: "truck-stats.xlsx",
  tables: [{ name: "Loads", columns: Array.from({ length: cols }, (_, i) => ({ label: "C" + i, type: "text" })),
    rows: Array.from({ length: rows }, () => Array(cols).fill("x")) }]
});

function load(fetchCode) {
  const fake = fakeAppsScript(fetchCode);
  const ctx = loadScripts(["apps-script/src/parse.js", "apps-script/src/exports.js", "apps-script/src/main.js"], fake.globals);
  return { ctx, fake };
}

test("an Excel file with more than 1,000 rows and 30 columns is built and the temp file trashed", () => {
  const { ctx, fake } = load(200);
  assert.doesNotThrow(() => ctx.spreadsheetFile_(job(1500, 30)));
  assert.deepStrictEqual(fake.trashed, ["tmp-1"]);
  assert.ok(fake.fetched[0].includes("/export?format=xlsx"));
});

test("the temp file is trashed even when Google's export fails", () => {
  const { ctx, fake } = load(500);
  assert.throws(() => ctx.spreadsheetFile_(job(3, 2)), /export failed/);
  assert.deepStrictEqual(fake.trashed, ["tmp-1"]);
});
