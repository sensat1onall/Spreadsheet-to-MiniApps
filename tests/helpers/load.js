// Loads Apps Script / browser source files into one shared vm context,
// the way Apps Script (one global scope) and <script> tags do.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..", "..");

function loadScripts(relPaths, extraGlobals) {
  const ctx = vm.createContext(Object.assign({ console }, extraGlobals || {}));
  for (const rel of relPaths) {
    const file = path.join(ROOT, rel);
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  }
  return ctx;
}

// Objects made inside the vm context come from another realm; strict
// deep-equal rejects them, so compare plain JSON copies.
function plain(x) {
  return x === undefined ? undefined : JSON.parse(JSON.stringify(x));
}

module.exports = { loadScripts, plain, ROOT };
