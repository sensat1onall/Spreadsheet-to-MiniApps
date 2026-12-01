const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");

const ctx = loadScripts(["apps-script/src/parse.js", "apps-script/src/settings.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);

test("readSettings reads every App Settings row", () => {
  eq(ctx.readSettings([["Setting", "Value"],
    ["Data sheet link", "https://docs.google.com/spreadsheets/d/1AbC_d-9xYz0123456789/edit#gid=0"],
    ["Default fee %", "2.50%"], ["Target RPM", "$2.50"], ["Contact for access requests", "@dispatch"],
    ["Tabs to ignore", "Template, Old copy"]]),
  { dataSheetId: "1AbC_d-9xYz0123456789", defaultFeePct: 2.5, targetRpm: 2.5, contact: "@dispatch", ignoreTabs: ["Template", "Old copy"] });
});

test("readSettings falls back to defaults", () => {
  eq(ctx.readSettings([["Setting", "Value"]]), { dataSheetId: null, defaultFeePct: 2.5, targetRpm: 2.5, contact: "", ignoreTabs: [] });
  eq(ctx.readSettings([[" default FEE % ", "3"], ["Target RPM", ""]]).defaultFeePct, 3);
});

test("sheetIdFromLink accepts a link or a bare id", () => {
  eq(ctx.sheetIdFromLink("1AbC_d-9xYz0123456789"), "1AbC_d-9xYz0123456789");
  eq(ctx.sheetIdFromLink("not a link"), null);
  eq(ctx.sheetIdFromLink(""), null);
});

test("readTruckFees keeps only filled-in fees", () => {
  eq(ctx.readTruckFees([["Truck #", "Driver", "Fee %"], ["101", "JOHN SMITH", ""], ["202", "MARIA LOPEZ", "3%"]]), { "202": 3 });
});

test("newTruckRows adds only trucks not listed yet", () => {
  eq(ctx.newTruckRows([["Truck #", "Driver", "Fee %"], ["101", "JOHN SMITH", ""]],
    [{ id: "101", driver: "X" }, { id: "2000", driver: "NEW" }]), [["2000", "NEW", ""]]);
});

test("SETTINGS_ROWS lists the five settings with defaults", () => {
  eq(ctx.SETTINGS_ROWS, [["Data sheet link", ""], ["Default fee %", "2.5%"], ["Target RPM", "$2.50"],
    ["Contact for access requests", ""], ["Tabs to ignore", ""]]);
});
