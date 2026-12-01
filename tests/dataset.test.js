const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid, put, putBlock } = require("./fixtures/sample-grid");

const ctx = loadScripts(["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const OPTS = { todayISO: "2026-12-01", defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] };
const build = (grid, opts) => ctx.buildDataset([{ name: "Sheet2", grid }], Object.assign({}, OPTS, opts));
const coreFields = (l) => ({ weekKey: l.weekKey, truck: l.truck, broker: l.broker, loadNo: l.loadNo, dates: l.dates,
  delivered: l.delivered, month: l.month, lane: l.lane, dh: l.dh, loaded: l.loaded, rate: l.rate });

test("weeks get dates and keys in sheet order", () => {
  eq(build(makeSampleGrid()).weeks, [
    { key: "2026-03-30", label: "30march - 5aprel", start: "2026-03-30", end: "2026-04-05", order: 0 },
    { key: "2026-04-06", label: "6 - 12 aprel", start: "2026-04-06", end: "2026-04-12", order: 1 }]);
});

test("trucks carry their fee, with a per-truck override", () => {
  eq(build(makeSampleGrid(), { truckFees: { "202": 3 } }).trucks,
     [{ id: "101", driver: "JOHN SMITH", feePct: 2.5 }, { id: "202", driver: "MARIA LOPEZ", feePct: 3 }]);
});

test("loads are flattened with delivery date, month and lane", () => {
  const ds = build(makeSampleGrid());
  eq(ds.loads.length, 13);
  eq(coreFields(ds.loads.find((l) => l.loadNo === "AF10001")), {
    weekKey: "2026-03-30", truck: "101", broker: "ACME FREIGHT", loadNo: "AF10001", dates: "30 - 31",
    delivered: "2026-03-31", month: "2026-03", lane: ["MO", "TX"], dh: 10, loaded: 890, rate: 2700 });
  eq(ds.loads.find((l) => l.loadNo === "500003").lane, ["TX", "GA", "TX"]);
  eq(ds.loads.find((l) => l.loadNo === "400004").delivered, "2026-04-13");
  eq(ds.warnings, []);
});

test("tabs to ignore are skipped", () => {
  eq(build(makeSampleGrid(), { ignoreTabs: [" sheet2 "] }).loads.length, 0);
});

test("truck added later and driver change", () => {
  const g = makeSampleGrid();
  put(g, "T22", "");
  putBlock(g, "T", 17, "303 / NEW GUY", "6 - 12 aprel",
    [["ECHO", "777", "7 - 8", "TX - OK", "10", "500", "$3.00", "$1,530.00"]], ["510", "$3.00", "$1,530.00"]);
  put(g, "K17", "202 / ALI");
  const ds = build(g);
  eq(ds.trucks.map((t) => t.id), ["101", "202", "303"]);
  eq(ds.trucks.find((t) => t.id === "202").driver, "ALI");
  eq(ds.loads.length, 14);
  eq(ds.weeks.length, 2);
});

test("unreadable week label keeps its place and warns once per week row", () => {
  const g = makeSampleGrid();
  put(g, "E17", "week 2");
  put(g, "N17", "week 2");
  const ds = build(g);
  eq(ds.weeks[1], { key: "pos:1", label: "week 2", start: null, end: null, order: 1 });
  eq(ds.loads.filter((l) => l.weekKey === "pos:1").map((l) => [l.delivered, l.month]), Array(8).fill([null, null]));
  eq(ds.warnings, ['Couldn\'t read week label "week 2" (Sheet2 row 17)']);
});

test("totals that differ from the sheet's TOTAL row are reported", () => {
  const g = makeSampleGrid();
  put(g, "I13", "$9,000.00");
  eq(build(g).warnings, ["Totals differ for 101 30march - 5aprel: sheet 2500 mi / $9000, app 2500 mi / $8000"]);
});

test("loads and blocks carry 1-based sheet references", () => {
  const ds = build(makeSampleGrid());
  eq(ds.loads[0].ref, { tab: "Sheet2", row: 6, col: 2 });
  eq(ds.loads[0].cells, ["ACME FREIGHT", "AF10001", "30 - 31", "MO - TX", "10", "890", "$2,700.00"]);
  eq(ds.blocks.length, 4);
  eq(ds.blocks[0], { tab: "Sheet2", headerRow: 5, col: 2, weekKey: "2026-03-30", truck: "101", driver: "JOHN SMITH", label: "30march - 5aprel", emptyRows: 4 });
});

test("empty block shown", () => {
  const g = makeSampleGrid();
  put(g, "T22", "");
  putBlock(g, "T", 17, "303 / NEW GUY", "6 - 12 aprel", [], ["0", "#DIV/0!", "$0.00"]);
  const ds = build(g);
  eq(ds.blocks.find((b) => b.truck === "303"), { tab: "Sheet2", headerRow: 18, col: 20, weekKey: "2026-04-06", truck: "303", driver: "NEW GUY", label: "6 - 12 aprel", emptyRows: 7 });
  eq(ds.trucks.some((t) => t.id === "303"), true);
  eq(ds.warnings, []);
});

test("driver per load", () => {
  const g = makeSampleGrid();
  put(g, "K17", "202 / ALI");
  const ds = build(g);
  eq([...new Set(ds.loads.filter((l) => l.truck === "202" && l.weekKey === "2026-04-06").map((l) => l.driver))], ["ALI"]);
  eq([...new Set(ds.loads.filter((l) => l.truck === "202" && l.weekKey === "2026-03-30").map((l) => l.driver))], ["MARIA LOPEZ"]);
  eq(ds.trucks.find((t) => t.id === "202").driver, "ALI");
});

test("majority label wins when labels in a row disagree", () => {
  const g = makeSampleGrid();
  put(g, "T22", "");
  putBlock(g, "T", 17, "303 / NEW GUY", "30march - 5aprel", [], ["0", "#DIV/0!", "$0.00"]);
  const ds = build(g);
  eq(ds.weeks.map((w) => w.key), ["2026-03-30", "2026-04-06"]);
  eq(ds.blocks.find((b) => b.truck === "303").weekKey, "2026-04-06");
  eq(ds.warnings, ['Week labels differ in Sheet2 row 17: "30march - 5aprel" (truck 303) vs "6 - 12 aprel"']);
});

test("month-less label one row up joins its neighbours' week", () => {
  const g = makeSampleGrid();
  put(g, "T22", "");
  putBlock(g, "T", 16, "303 / NEW GUY", "6 - 12",
    [["ECHO", "777", "7 - 8", "TX - OK", "10", "500", "$3.00", "$1,530.00"]], ["510", "$3.00", "$1,530.00"]);
  const ds = build(g);
  eq(ds.weeks.map((w) => [w.key, w.label]), [["2026-03-30", "30march - 5aprel"], ["2026-04-06", "6 - 12 aprel"]]);
  eq(ds.loads.find((l) => l.loadNo === "777").weekKey, "2026-04-06");
  eq(ds.warnings, []);
});

test("labels that start on the same day are the same week, without a warning", () => {
  const g = makeSampleGrid();
  put(g, "E17", "6-12 aprel");
  put(g, "N17", "6 - 11 aprel");
  const ds = build(g);
  eq(ds.weeks.map((w) => w.key), ["2026-03-30", "2026-04-06"]);
  eq(ds.warnings, []);
});
