const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");

const ctx = loadScripts(["apps-script/src/parse.js", "apps-script/src/exports.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const table = (rows, cols) => ({ name: "Loads", columns: cols || [{ label: "A", type: "text" }, { label: "B", type: "money" }], rows });
const body = (over) => Object.assign({ format: "xlsx", title: "T", fileName: "f", tables: [table([["x", 1]])] }, over);

test("toCsv quotes, escapes and leaves missing values empty", () => {
  eq(ctx.toCsv(table([["x,y", 1.5], [null, null], ['say "hi"', 2]])),
     "﻿A,B\r\n\"x,y\",1.5\r\n,\r\n\"say \"\"hi\"\"\",2\r\n");
});

test("safeFileName keeps file names plain", () => {
  eq(ctx.safeFileName("Truck Stats/101 é", "pdf"), "truck-stats-101--.pdf");
  eq(ctx.safeFileName("", "csv"), "truck-stats.csv");
  eq(ctx.safeFileName("a".repeat(100), "xlsx").length, 85);
});

test("numberFormatFor maps column types", () => {
  eq(["money", "miles", "number", "percent", "date", "text"].map(ctx.numberFormatFor),
     ["$#,##0.00", "#,##0", "#,##0", "0%", "yyyy-mm-dd", "@"]);
});

test("validateExport accepts a well-formed request", () => {
  const ok = ctx.validateExport(body({ title: "x".repeat(200) }));
  eq([ok.ok, ok.format, ok.title.length, ok.tables.length], [true, "xlsx", 120, 1]);
});

test("validateExport refuses bad shapes and oversize requests", () => {
  eq(ctx.validateExport(body({ format: "doc" })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: [table([["x"]])] })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: Array(6).fill(table([])) })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: [] })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: [table([[{}, 1]])] })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: [table([["x", NaN]])] })), { ok: false, code: "BAD_EXPORT" });
  eq(ctx.validateExport(body({ tables: [table(Array(5001).fill(["x", 1]))] })), { ok: false, code: "EXPORT_TOO_BIG" });
  const wide = Array.from({ length: 31 }, (_, i) => ({ label: "c" + i, type: "text" }));
  eq(ctx.validateExport(body({ tables: [table([], wide)] })), { ok: false, code: "BAD_EXPORT" });
});
