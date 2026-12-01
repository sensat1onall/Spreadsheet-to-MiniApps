// Builds the data the page shows in dev mode.
//   node tools/make-sample-data.js
//       -> dev/sample-data.json  (made-up fixture data; published; ?dev=1)
//   node tools/make-sample-data.js --csv data/Sheet2.csv
//       -> dev/real-data.json    (the owner's real loads; git-ignored, never published; ?dev=real)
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
  const name = fromCsv ? "real-data.json" : "sample-data.json";
  fs.writeFileSync(path.join(ROOT, "dev", name), JSON.stringify(out, null, 2));
  console.log(`wrote dev/${name}: ${out.trucks.length} trucks, ${out.weeks.length} weeks, ${out.loads.length} loads, ${out.warnings.length} warnings`);
}

main();
