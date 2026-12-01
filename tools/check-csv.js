// Reads the owner's real sheet (File → Download → CSV, one file per tab) with the
// same code the Apps Script uses, and prints what the app would see.
//   node tools/check-csv.js data/Sheet2.csv [more.csv ...] [--today YYYY-MM-DD]
const fs = require("fs");
const path = require("path");
const { loadScripts } = require("../tests/helpers/load");
const { parseCsv } = require("./csv");

const SOURCES = ["apps-script/src/dates.js", "apps-script/src/parse.js", "apps-script/src/dataset.js"];

function readTabs(files) {
  return files.map((file) => ({ name: path.basename(file, path.extname(file)), grid: parseCsv(fs.readFileSync(file, "utf8")) }));
}

function today(args) {
  const i = args.indexOf("--today");
  return i >= 0 ? args[i + 1] : new Date().toISOString().slice(0, 10);
}

function csvFiles(args) {
  return args.filter((a, i) => a.endsWith(".csv") && args[i - 1] !== "--today");
}

function main() {
  const args = process.argv.slice(2);
  const files = csvFiles(args);
  if (!files.length) {
    console.error("usage: node tools/check-csv.js <file.csv> [more.csv ...] [--today YYYY-MM-DD]");
    process.exit(2);
  }
  const ctx = loadScripts(SOURCES);
  const ds = JSON.parse(JSON.stringify(ctx.buildDataset(readTabs(files), { todayISO: today(args), defaultFeePct: 2.5, truckFees: {}, ignoreTabs: [] })));
  const gross = {};
  ds.loads.forEach((l) => { if (l.month && l.rate !== null) gross[l.month] = (gross[l.month] || 0) + l.rate; });
  console.log(`Trucks: ${ds.trucks.length}`);
  ds.trucks.forEach((t) => console.log(`  ${t.id} · ${t.driver}`));
  const first = ds.weeks[0];
  const last = ds.weeks[ds.weeks.length - 1];
  console.log(`Weeks: ${ds.weeks.length}` + (first ? ` (${first.label} [${first.start}] → ${last.label} [${last.start}])` : ""));
  console.log(`Loads: ${ds.loads.length} (${ds.loads.filter((l) => l.rate === null).length} without rate)`);
  console.log("Gross by delivery month:");
  Object.keys(gross).sort().forEach((m) => console.log(`  ${m}: $${gross[m].toLocaleString("en-US")}`));
  console.log(ds.warnings.length ? `Warnings (${ds.warnings.length}):` : "Warnings: none");
  ds.warnings.forEach((w) => console.log(`  • ${w}`));
  return ds;
}

module.exports = { readTabs };
if (require.main === module) main();
