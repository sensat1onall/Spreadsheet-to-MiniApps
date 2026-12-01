const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { makeSampleGrid } = require("./fixtures/sample-grid");

const core = loadScripts(["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"]);
const ds = plain(core.buildDataset([{ name: "Sheet2", grid: makeSampleGrid() }],
  { todayISO: "2026-12-01", defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] }));
const Edits = loadScripts(["web/edits.js"]).Edits;
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const blank = { broker: "", loadNo: "", dates: "", lane: "", dh: "", loaded: "", rate: "" };

test("formFromLoad fills the form from the sheet's own cells", () => {
  eq(Edits.formFromLoad(ds.loads.find((l) => l.broker === "K&K")),
     { broker: "K&K", loadNo: "70001", dates: "2 - 3", lane: "KY - PA", dh: 100, loaded: 400, rate: 2000 });
  eq(Edits.formFromLoad({ cells: [" X ", "", "", "", "", "", ""], dh: null, loaded: null, rate: null }),
     { broker: "X", loadNo: "", dates: "", lane: "", dh: "", loaded: "", rate: "" });
});

test("validate mirrors the script's checks", () => {
  eq(Edits.validate(blank), { ok: false, message: "Fill in Broker or Load #" });
  eq(Edits.validate(Object.assign({}, blank, { broker: "X", dh: "-5" })), { ok: false, message: "DH, Loaded and Rate must be numbers 0 or more" });
  eq(Edits.validate(Object.assign({}, blank, { broker: "x".repeat(61) })), { ok: false, message: "Text is too long (max 60 characters)" });
  eq(Edits.validate(Object.assign({}, blank, { broker: " X ", rate: "2,700" })),
     { ok: true, values: { broker: "X", loadNo: "", dates: "", lane: "", dh: null, loaded: null, rate: 2700 } });
});

test("errorText gives the exact messages", () => {
  eq(Edits.errorText("CHANGED_SINCE_LOADED"), "This load was changed in the sheet since you opened the app. Refresh and try again.");
  eq(Edits.errorText("BAD_VALUES", "Fill in Broker or Load #"), "Fill in Broker or Load #");
  eq(Edits.errorText("BOT_CANT_MESSAGE"), "Open the bot chat, press Start, then try again.");
  eq(Edits.errorText("BLOCK_FULL"), "This week is full — add a row in the sheet");
  eq(Edits.errorText("WHATEVER"), "Something went wrong on the server. Try again in a minute.");
});

test("findLoad follows a load by its sheet row, not its position in the list", () => {
  const kk = ds.loads.find((l) => l.broker === "K&K");
  const at = ds.loads.indexOf(kk);
  eq(Edits.findLoad(ds, kk.ref, kk.cells), at);
  const fewer = JSON.parse(JSON.stringify(ds));
  fewer.loads.splice(0, 1);
  eq(Edits.findLoad(fewer, kk.ref, kk.cells), at - 1);
  const changed = JSON.parse(JSON.stringify(ds));
  changed.loads[at].cells[6] = "$9,999.00";
  eq(Edits.findLoad(changed, kk.ref, kk.cells), -1);
  eq(Edits.findLoad(ds, null, kk.cells), -1);
});

test("the form reads a decimal comma the way the phone keyboard types it", () => {
  eq(Edits.validate(Object.assign({}, blank, { broker: "X", rate: "1250,50", dh: "12,5" })).values.rate, 1250.5);
  eq(Edits.validate(Object.assign({}, blank, { broker: "X", rate: "2,700" })).values.rate, 2700);
  eq(Edits.validate(Object.assign({}, blank, { broker: "X", rate: "1,2,3" })).ok, false);
});
