const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid, put } = require("./fixtures/sample-grid");

const ctx = loadScripts(["apps-script/src/parse.js", "apps-script/src/edits.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const ACME = ["ACME FREIGHT", "AF10001", "30 - 31", "MO - TX", "10", "890", "$2,700.00"];
const blank = { broker: "", loadNo: "", dates: "", lane: "", dh: null, loaded: null, rate: null };

test("cellWriteValue keeps text exactly as typed", () => {
  eq([ctx.cellWriteValue("6 - 7", false), ctx.cellWriteValue("=SUM(A1)", false), ctx.cellWriteValue("+1", false),
      ctx.cellWriteValue("00012345", true), ctx.cellWriteValue("--", false), ctx.cellWriteValue("", false)],
     ["'6 - 7", "'=SUM(A1)", "'+1", "00012345", "'--", ""]);
});

test("validateValues checks numbers, length and that something is filled in", () => {
  eq(ctx.validateValues(blank), { ok: false, message: "Fill in Broker or Load #" });
  eq(ctx.validateValues(Object.assign({}, blank, { broker: "X", dh: "-5" })),
     { ok: false, message: "DH, Loaded and Rate must be numbers 0 or more" });
  eq(ctx.validateValues(Object.assign({}, blank, { broker: "X", rate: "abc" })).ok, false);
  eq(ctx.validateValues(Object.assign({}, blank, { broker: "x".repeat(61) })),
     { ok: false, message: "Text is too long (max 60 characters)" });
  eq(ctx.validateValues(Object.assign({}, blank, { broker: " X ", rate: "2700", dh: "" })),
     { ok: true, values: { broker: "X", loadNo: "", dates: "", lane: "", dh: null, loaded: null, rate: 2700 } });
});

test("sameCells ignores spaces and number formatting", () => {
  eq(ctx.sameCells(["ACME FREIGHT ", "AF10001", "30 - 31", "MO - TX", "10", "890", "$2,700.00"],
     ["ACME FREIGHT", "AF10001", "30 - 31", "MO - TX", "10", "890", "2700"]), true);
  eq(ctx.sameCells(ACME, ["OTHER"].concat(ACME.slice(1))), false);
  eq(ctx.sameCells(ACME, null), false);
});

test("planEdit finds an unchanged load row", () => {
  eq(ctx.planEdit(makeSampleGrid(), { op: "update", ref: { tab: "Sheet2", row: 6, col: 2 }, expected: ACME }),
     { row: 6, col: 2, before: ACME, truck: "101", weekLabel: "30march - 5aprel" });
});

test("stale expected is refused", () => {
  eq(ctx.planEdit(makeSampleGrid(), { op: "update", ref: { tab: "Sheet2", row: 6, col: 2 }, expected: ["OTHER"].concat(ACME.slice(1)) }),
     { error: "CHANGED_SINCE_LOADED" });
  eq(ctx.planEdit(makeSampleGrid(), { op: "delete", ref: { tab: "Sheet2", row: 7, col: 2 }, expected: ACME }),
     { error: "CHANGED_SINCE_LOADED" });
});

test("row that became TOTAL or blank is refused", () => {
  for (const ref of [{ row: 13, col: 2 }, { row: 3, col: 2 }, { row: 6, col: 3 }, { row: 40, col: 2 }]) {
    eq(ctx.planEdit(makeSampleGrid(), { op: "update", ref: Object.assign({ tab: "Sheet2" }, ref), expected: ACME }),
       { error: "NOT_A_LOAD_ROW" });
  }
});

test("add uses the block's first empty row, or says it's full", () => {
  const add = { op: "add", block: { tab: "Sheet2", headerRow: 5, col: 2, truck: "101", label: "30march - 5aprel" } };
  eq(ctx.planEdit(makeSampleGrid(), add), { row: 9, col: 2, before: ["", "", "", "", "", "", ""], truck: "101", weekLabel: "30march - 5aprel" });
  const g = makeSampleGrid();
  ["B9", "B10", "B11", "B12"].forEach((c) => put(g, c, "X"));
  eq(ctx.planEdit(g, add), { error: "BLOCK_FULL" });
  eq(ctx.planEdit(makeSampleGrid(), { op: "add", block: { tab: "Sheet2", headerRow: 6, col: 2 } }), { error: "NOT_A_LOAD_ROW" });
});

test("valuesToCells and changeLogRow", () => {
  const after = ctx.valuesToCells({ broker: "ZULU", loadNo: "", dates: "1 - 2", lane: "TX - OK", dh: 0, loaded: 500, rate: 1000 });
  eq(after, ["ZULU", "", "1 - 2", "TX - OK", "0", "500", "1000"]);
  const row = ctx.changeLogRow("2026-12-01 10:00", { id: 111, name: "A" }, "update", "Sheet2", 6, "101", "30march - 5aprel", ACME, after);
  eq(row.length, 10);
  eq(row.slice(0, 8), ["2026-12-01 10:00", "'111", "'A", "update", "'Sheet2", 6, "'101", "'30march - 5aprel"]);
  eq(row[8], "'" + ACME.join(" | "));
  eq(ctx.changeLogRow("t", { id: 1, name: "B" }, "delete", "S", 6, "101", "w", ACME, null)[9], "");
});

test("safeCellText keeps anything that looks like a formula as text", () => {
  eq(["=IMAGE(\"x\")", "+998 90", "-=Ali=-", "@me", "Ali", "", "6 - 7"].map(ctx.safeCellText),
     ["'=IMAGE(\"x\")", "'+998 90", "'-=Ali=-", "'@me", "Ali", "", "6 - 7"]);
});

test("change log text is stored exactly as typed", () => {
  const row = ctx.changeLogRow("2026-12-01 10:00", { id: 111, name: "=EVIL()" }, "update", "Sheet2", 6, "101", "3-9 august",
    ["=SUM(A1)", "+1", "", "--", "10", "890", "$2,700.00"], ["X", "", "", "", "", "", ""]);
  eq(row.slice(0, 8), ["2026-12-01 10:00", "'111", "'=EVIL()", "update", "'Sheet2", 6, "'101", "'3-9 august"]);
  eq(row[8], "'=SUM(A1) | +1 |  | -- | 10 | 890 | $2,700.00");
});

test("add is refused when the block at that spot is another truck or week now", () => {
  const add = { op: "add", block: { tab: "Sheet2", headerRow: 18, col: 2, truck: "101", label: "6 - 12 aprel" } };
  eq(ctx.planEdit(makeSampleGrid(), add).row, 23); // loads in rows 19–22
  const shifted = makeSampleGrid();
  shifted.splice(0, 0, ...Array.from({ length: 13 }, () => Array(shifted[0].length).fill("")));
  eq(ctx.planEdit(shifted, add), { error: "NOT_A_LOAD_ROW" });
  eq(ctx.planEdit(makeSampleGrid(), { op: "add", block: { tab: "Sheet2", headerRow: 18, col: 2, truck: "202", label: "6 - 12 aprel" } }),
     { error: "NOT_A_LOAD_ROW" });
  eq(ctx.planEdit(makeSampleGrid(), { op: "add", block: { tab: "Sheet2", headerRow: 18, col: 2 } }), { error: "NOT_A_LOAD_ROW" });
});

test("add skips a row where something is already typed", () => {
  const g = makeSampleGrid();
  put(g, "D9", "3 - 4");
  put(g, "F9", "150");
  eq(ctx.planEdit(g, { op: "add", block: { tab: "Sheet2", headerRow: 5, col: 2, truck: "101", label: "30march - 5aprel" } }).row, 10);
});
