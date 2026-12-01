const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid } = require("./fixtures/sample-grid");

const core = loadScripts(["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"]);
const ds = plain(core.buildDataset([{ name: "Sheet2", grid: makeSampleGrid() }],
  { todayISO: "2026-12-01", defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] }));
const web = loadScripts(["web/format.js", "web/stats.js", "web/exports.js"]);
const Exports = web.Exports;
Exports.today = () => "2026-12-01";
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const LOAD_COLUMNS = ["Week", "Truck", "Driver", "Broker", "Load #", "Dates", "Delivered", "Lane", "DH", "Loaded",
  "Total miles", "Rate", "RPM", "Loaded RPM", "Fee"];

test("everything gives five tables with the Loads columns from the design", () => {
  const out = Exports.tables(ds, { kind: "all" });
  eq(out.tables.map((t) => t.name), ["Loads", "Weeks", "Months", "Brokers", "Lanes"]);
  eq(out.tables[0].columns.map((c) => c.label), LOAD_COLUMNS);
  eq(out.tables[0].rows.length, 13);
  eq(out.title, "Truck Stats — Everything — generated 2026-12-01");
  eq(out.fileName, "truck-stats-everything-2026-12-01");
  out.tables.forEach((t) => t.rows.forEach((r) => eq(r.length, t.columns.length)));
});

test("a week gives one table of that week's loads", () => {
  const out = Exports.tables(ds, { kind: "week", weekKey: "2026-04-06" });
  eq(out.tables.map((t) => [t.name, t.rows.length]), [["Loads", 8]]);
  eq(out.title, "Truck Stats — Week 6 – 12 Apr — generated 2026-12-01");
  eq(out.fileName, "truck-stats-week-2026-04-06-2026-12-01");
});

test("a truck gives its loads, weeks and months", () => {
  const out = Exports.tables(ds, { kind: "truck", truck: "101" });
  eq(out.tables.map((t) => t.name), ["Loads", "Weeks", "Months"]);
  eq(out.tables[0].rows.length, 7);
  eq(out.tables[1].rows.length, 2);
  eq(out.fileName, "truck-stats-truck-101-2026-12-01");
  eq(out.title, "Truck Stats — Truck 101 · JOHN SMITH — generated 2026-12-01");
});

test("load rows hold raw numbers", () => {
  const rows = Exports.tables(ds, { kind: "all" }).tables[0].rows;
  const kk = rows.find((r) => r[3] === "K&K");
  eq([kk[0], kk[1], kk[2], kk[6], kk[7], kk[8], kk[9], kk[10], kk[11], kk[12], kk[13], kk[14]],
     ["30 Mar – 5 Apr", "101", "JOHN SMITH", "2026-04-03", "KY → PA", 100, 400, 500, 2000, 4, 5, 50]);
});

test("export cells are never NaN", () => {
  const odd = JSON.parse(JSON.stringify(ds));
  odd.loads.push(Object.assign({}, odd.loads[0], { loadNo: "X1", rate: null, dh: null, loaded: null }));
  const out = Exports.tables(odd, { kind: "all" });
  const row = out.tables[0].rows.find((r) => r[4] === "X1");
  eq([row[8], row[9], row[10], row[11], row[12], row[13], row[14]], [null, null, null, null, null, null, null]);
  out.tables.forEach((t) => t.rows.forEach((r) => r.forEach((v) => {
    assert.ok(v === null || typeof v === "string" || Number.isFinite(v), `bad cell ${v} in ${t.name}`);
  })));
});

test("search exports the matching loads", () => {
  const out = Exports.tables(ds, { kind: "search", query: "kilo" });
  eq(out.tables.map((t) => [t.name, t.rows.length]), [["Loads", 2]]);
  assert.ok(out.title.includes('Search "kilo"'));
  eq(out.fileName, "truck-stats-search-2026-12-01");
});

test("summary tables have the design's columns", () => {
  const t = Exports.tables(ds, { kind: "all" }).tables;
  eq(t[1].columns.map((c) => c.label), ["Week", "Truck", "Driver", "Loads", "Gross", "Miles", "DH", "Loaded miles", "RPM", "Loaded RPM", "Deadhead %", "Fee"]);
  eq(t[3].columns.map((c) => c.label), ["Broker", "Loads", "Gross", "Miles", "RPM", "Loaded RPM", "Last used"]);
  eq(t[4].columns.map((c) => c.label), ["Lane", "Loads", "Gross", "Miles", "RPM", "Loaded RPM", "Last used"]);
  eq(t[2].rows[0].slice(0, 5), ["Apr 2026", "All trucks", "", 12, 30600]);
});
