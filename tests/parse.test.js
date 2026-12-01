const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid, put } = require("./fixtures/sample-grid");

const ctx = loadScripts(["apps-script/src/parse.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);

test("fixture matches the sheet layout", () => {
  const g = makeSampleGrid();
  eq([g[3][1], g[3][4], g[4][1], g[4][8], g[12][1], g[21][19]],
     ["101 / JOHN SMITH", "30march - 5aprel", "BROKER", "RATE", "TOTAL", "$123.45"]);
});

test("findBlocks finds the four truck-week blocks in sheet order", () => {
  const blocks = ctx.findBlocks(makeSampleGrid());
  eq(blocks.length, 4);
  eq(blocks.map((b) => [b.titleText, b.weekLabel, b.loads.length]), [
    ["101 / JOHN SMITH", "30march - 5aprel", 3], ["202 / MARIA LOPEZ", "30march - 5aprel", 2],
    ["101 / JOHN SMITH", "6 - 12 aprel", 4], ["202 / MARIA LOPEZ", "6 - 12 aprel", 4]]);
  eq(blocks.map((b) => [b.headerRow, b.col]), [[4, 1], [4, 10], [17, 1], [17, 10]]);
});

test("findBlocks reads load rows as numbers and text", () => {
  const blocks = ctx.findBlocks(makeSampleGrid());
  const strip = (l) => ({ broker: l.broker, loadNo: l.loadNo, dates: l.dates, laneText: l.laneText, dh: l.dh, loaded: l.loaded, rate: l.rate });
  eq(strip(blocks[0].loads[0]), { broker: "ACME FREIGHT", loadNo: "AF10001", dates: "30 - 31", laneText: "MO - TX", dh: 10, loaded: 890, rate: 2700 });
  eq(strip(blocks[2].loads[3]), { broker: "HOTEL", loadNo: "400004", dates: "10 - 13", laneText: "FL - TX", dh: 0, loaded: 1000, rate: 2100 });
});

test("findBlocks reads the sheet's TOTAL row", () => {
  const blocks = ctx.findBlocks(makeSampleGrid());
  eq(blocks[0].sheetTotal, { miles: 2500, rate: 8000 });
  eq(blocks[3].sheetTotal, { miles: 4800, rate: 11100 });
});

test("parses partly filled row", () => {
  const g = makeSampleGrid();
  put(g, "B12", "ECHO");
  put(g, "C12", "555");
  const loads = ctx.findBlocks(g)[0].loads;
  eq(loads.length, 4);
  eq([loads[3].broker, loads[3].loadNo, loads[3].dates, loads[3].laneText, loads[3].dh, loads[3].loaded, loads[3].rate],
     ["ECHO", "555", "", "", null, null, null]);
});

test("splitTruck, splitLane and parseNumber", () => {
  eq(ctx.splitTruck("202 / MARIA LOPEZ"), { id: "202", driver: "MARIA LOPEZ" });
  eq(ctx.splitTruck(" 2000 "), { id: "2000", driver: "" });
  eq(ctx.splitLane("tx - GA -TX"), ["TX", "GA", "TX"]);
  eq(ctx.splitLane(""), []);
  eq([ctx.parseNumber("$2,700.00"), ctx.parseNumber("#DIV/0!"), ctx.parseNumber(""), ctx.parseNumber("0"), ctx.parseNumber("2.50%")],
     [2700, null, null, 0, 2.5]);
});

test("loads carry their row and the seven raw cells", () => {
  const b = ctx.findBlocks(makeSampleGrid())[0];
  eq(b.loads[0].row, 5);
  eq(b.loads[0].cells, ["ACME FREIGHT", "AF10001", "30 - 31", "MO - TX", "10", "890", "$2,700.00"]);
  eq(b.loadRows, [5, 6, 7, 8, 9, 10, 11]);
  eq(b.emptyRows, 4);
});

test("raw cells keep spaces the trimmed fields drop", () => {
  const g = makeSampleGrid();
  put(g, "B6", " ACME FREIGHT ");
  const load = ctx.findBlocks(g)[0].loads[0];
  eq([load.cells[0], load.broker], [" ACME FREIGHT ", "ACME FREIGHT"]);
});

test("a partly typed row is not counted as empty", () => {
  const g = makeSampleGrid();
  put(g, "D9", "3 - 4");
  put(g, "F9", "150");
  const b = ctx.findBlocks(g)[0];
  eq([b.loads.length, b.emptyRows], [3, 3]);
});

test("parseNumber reads a decimal comma as a decimal point", () => {
  eq(["1250,50", "12,5", "2,700", "$2,700.00", "1.250,50", "1,234,567", "1,2,3", "1,25,0"].map(ctx.parseNumber),
     [1250.5, 12.5, 2700, 2700, 1250.5, 1234567, null, null]);
});
