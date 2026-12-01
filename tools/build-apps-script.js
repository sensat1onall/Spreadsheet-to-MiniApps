// Joins apps-script/src/*.js into apps-script/Code.gs — the one file the owner
// pastes into Extensions → Apps Script.   node tools/build-apps-script.js
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ORDER = ["dates", "parse", "dataset", "settings", "users", "edits", "exports", "auth", "handler", "main"];

const HEADER = [
  "// Truck Stats Mini App — Google Apps Script.",
  "// Paste this whole file into Extensions → Apps Script (replace everything there), then save.",
  "// GENERATED from apps-script/src/ by tools/build-apps-script.js. Do not edit by hand.",
  ""
].join("\n");

function build() {
  const parts = ORDER.map((name) => {
    const code = fs.readFileSync(path.join(ROOT, "apps-script", "src", name + ".js"), "utf8").trimEnd();
    return `// ===== ${name}.js =====\n${code}\n`;
  });
  const out = HEADER + "\n" + parts.join("\n");
  fs.writeFileSync(path.join(ROOT, "apps-script", "Code.gs"), out);
  return out;
}

const out = build();
console.log(`wrote apps-script/Code.gs (${out.split("\n").length} lines)`);
