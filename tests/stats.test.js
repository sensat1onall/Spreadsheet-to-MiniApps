const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid } = require("./fixtures/sample-grid");

const core = loadScripts(["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"]);
const ds = plain(core.buildDataset([{ name: "Sheet2", grid: makeSampleGrid() }],
  { todayISO: "2026-12-01", defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] }));
const web = loadScripts(["web/format.js", "web/stats.js"]);
const Stats = web.Stats;
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);

test("fleet week 6 – 12 April", () => {
  const wk = Stats.summarize(Stats.loadsFor(ds, { weekKey: "2026-04-06" }), Stats.feeMap(ds));
  eq([wk.gross, wk.miles, wk.loads, wk.dh, wk.loadedMiles], [21300, 8800, 8, 720, 8080]);
  near(wk.rpm, 21300 / 8800);
  near(wk.loadedRpm, 21300 / 8080);
  near(wk.deadheadPct, 720 / 8800);
  near(wk.fee, 532.5);
});

test("truck 101 that week", () => {
  const t = Stats.summarize(Stats.loadsFor(ds, { weekKey: "2026-04-06", truck: "101" }), Stats.feeMap(ds));
  eq([t.gross, t.miles, t.dh], [10200, 4000, 520]);
  near(t.fee, 255);
  near(t.loadedRpm, 10200 / 3480);
});

test("K&K load shows both RPMs", () => {
  const kk = Stats.summarize(ds.loads.filter((l) => l.broker === "K&K"), {});
  near(kk.rpm, 2000 / 500);
  near(kk.loadedRpm, 2000 / 400);
  eq(kk.fee, 0);
});

test("months group by delivery month, newest first", () => {
  const months = Stats.months(ds);
  eq(months.map((m) => [m.month, m.total.gross]), [["2026-04", 30600], ["2026-03", 2700]]);
  eq(months[0].byTruck.map((b) => b.truck), ["101", "202"]);
});

test("broker and lane groups", () => {
  const b = Stats.groupBy(ds, "broker");
  eq(b.find((x) => x.name === "HOTEL").summary.loads, 2);
  eq(b.find((x) => x.name === "KILO").lastUsed, "2026-04-11");
  eq(Stats.groupBy(ds, "lane").find((x) => x.name === "TX → GA → TX").summary.loads, 2);
});

test("search matches load#, broker, lane, truck and driver", () => {
  eq(Stats.search(ds, "400001").length, 1);
  eq(Stats.search(ds, "kil").length, 2);
  eq(Stats.search(ds, "john").length, 7);
  eq(Stats.search(ds, "tx").length, 8); // ACME, BLUE LINE, GAMMA, HOTEL ×2, JULIET, KILO ×2
  eq(Stats.search(ds, "  ").length, 0);
  eq(Stats.search(ds, "k&k").length, 1);
});

test("summary with missing rate", () => {
  const m = Stats.summarize([{ truck: "1", dh: 10, loaded: 100, rate: null }], { "1": 2.5 });
  eq([m.loads, m.missingRate, m.gross, m.miles, m.rpm, m.fee], [1, 1, 0, 0, null, 0]);
  eq(Stats.summarize([], {}).rpm, null);
  eq(Stats.summarize([{ truck: "1", dh: null, loaded: 0, rate: 500 }], {}).loadedRpm, null);
});

test("meetsTarget compares the RPM as shown, in cents", () => {
  eq([Stats.meetsTarget(4100 / 1642, 2.5), Stats.meetsTarget(2.494, 2.5), Stats.meetsTarget(2.51, 2.5), Stats.meetsTarget(null, 2.5)],
     [true, false, true, false]);
});

test("weeksDesc, truckLabel and loadsFor by month", () => {
  eq(Stats.weeksDesc(ds).map((w) => w.key), ["2026-04-06", "2026-03-30"]);
  eq(Stats.truckLabel(ds, "101"), "101 · JOHN SMITH");
  eq(Stats.loadsFor(ds, { month: "2026-03" }).length, 1);
});

test("search finds a load by its own week's driver", () => {
  const g = makeSampleGrid();
  require("./fixtures/sample-grid").put(g, "K17", "202 / ALI");
  const ds2 = plain(core.buildDataset([{ name: "Sheet2", grid: g }], { todayISO: "2026-12-01", defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] }));
  eq(Stats.search(ds2, "ali").length, 4);
  eq(Stats.search(ds2, "maria").length, 2);
});
