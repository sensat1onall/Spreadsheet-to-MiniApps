// Writes dev/sample-data.json — what the page shows in dev mode (?dev=1).
// It holds the owner's real loads: keep it local, never upload dev/.
//   node tools/make-sample-data.js                      (the screenshot's 4 weeks)
//   node tools/make-sample-data.js --csv data/Sheet2.csv  (a real CSV download)
const fs = require("fs");
const path = require("path");
const { loadScripts, ROOT } = require("../tests/helpers/load");
const { makeSampleGrid } = require("../tests/fixtures/sample-grid");
const { readTabs } = require("./check-csv");

const SOURCES = ["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"];

function main() {
  const ctx = loadScripts(SOURCES);
  const csvIndex = process.argv.indexOf("--csv");
  const fromCsv = csvIndex >= 0 && process.argv[csvIndex + 1];
  const tabs = fromCsv ? readTabs([process.argv[csvIndex + 1]]) : [{ name: "Sheet2", grid: makeSampleGrid() }];
  const todayISO = fromCsv ? new Date().toISOString().slice(0, 10) : "2026-12-01";
  const dataset = ctx.buildDataset(tabs, { todayISO, defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] });
  const out = Object.assign(
    { status: "ok", generatedAt: new Date().toISOString(), settings: { targetRpm: 2.5, contact: "@dispatcher" } },
    JSON.parse(JSON.stringify(dataset))
  );
  fs.mkdirSync(path.join(ROOT, "dev"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "dev", "sample-data.json"), JSON.stringify(out, null, 2));
  console.log(`wrote dev/sample-data.json: ${out.trucks.length} trucks, ${out.weeks.length} weeks, ${out.loads.length} loads, ${out.warnings.length} warnings`);
}

main();
