// Pre-push check: makes sure no real load data from the owner's sheet ended up
// in a file that git would publish.
//   node tools/scan-private.js data/Sheet2.csv
// It reads the real CSV with the app's own parser, collects broker names,
// load numbers, driver names and truck numbers, and searches every file git
// would commit (tracked + untracked, minus .gitignore) for them as whole words.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { loadScripts, ROOT } = require("../tests/helpers/load");
const { parseCsv } = require("./csv");

function collectTokens(grid, ctx) {
  const tokens = new Map(); // token -> kind
  const add = (t, kind) => { if (t && !tokens.has(t)) tokens.set(t, kind); };
  ctx.findBlocks(grid).forEach((block) => {
    const truck = ctx.splitTruck(block.titleText);
    if (/^\d{3,}$/.test(truck.id)) add(truck.id, "truck number");
    truck.driver.split(/\s+/).forEach((w) => { if (/^\p{L}{3,}$/u.test(w)) add(w, "driver name"); });
    block.loads.forEach((l) => {
      if (l.broker.length >= 4) add(l.broker, "broker");
      if (l.loadNo.length >= 4) add(l.loadNo, "load number");
    });
  });
  return tokens;
}

function filesToPublish() {
  const out = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" });
  return out.split("\n").filter(Boolean);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error("usage: node tools/scan-private.js data/Sheet2.csv");
    process.exit(2);
  }
  const ctx = loadScripts(["apps-script/src/parse.js"]);
  const tokens = collectTokens(parseCsv(fs.readFileSync(csvPath, "utf8")), ctx);
  const patterns = [...tokens].map(([t, kind]) => ({ t, kind, re: new RegExp("(^|[^\\p{L}\\p{N}])" + escapeRe(t) + "($|[^\\p{L}\\p{N}])", "u") }));
  const files = filesToPublish();
  let hits = 0;
  files.forEach((rel) => {
    const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    text.split("\n").forEach((line, i) => {
      patterns.forEach((p) => {
        if (p.re.test(line)) {
          hits++;
          console.log(`${rel}:${i + 1}: ${p.kind} "${p.t}"`);
        }
      });
    });
  });
  if (hits) {
    console.log(`${hits} possible real-data hit(s) in ${files.length} files (${tokens.size} tokens checked)`);
    process.exit(1);
  }
  console.log(`No real data found in ${files.length} files (${tokens.size} tokens checked)`);
}

main();
