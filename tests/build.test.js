const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");
const { ROOT } = require("./helpers/load");

const CODE_GS = path.join(ROOT, "apps-script", "Code.gs");

test("the bundle builds into one Apps Script file", () => {
  execFileSync(process.execPath, [path.join(ROOT, "tools", "build-apps-script.js")], { cwd: ROOT });
  const code = fs.readFileSync(CODE_GS, "utf8");
  assert.ok(code.includes("Do not edit by hand"));
  for (const bad of [/require\(/, /module\.exports/, /^import /m, /^(const|let) /m]) {
    assert.ok(!bad.test(code), `Code.gs must not contain ${bad}`);
  }
});

test("the bundle loads in one global scope and exposes the entry points", () => {
  const code = fs.readFileSync(CODE_GS, "utf8");
  const ctx = vm.createContext({
    console, SpreadsheetApp: {}, PropertiesService: {}, ContentService: {}, Utilities: {}, LockService: {}, Session: {}
  });
  vm.runInContext(code, ctx, { filename: "Code.gs" });
  for (const name of ["doPost", "onOpen", "setupTabs", "setBotToken", "checkMySheet", "handleRequest", "buildDataset", "appsScriptHmac", "selfTestHmac", "applyEdit_", "planEdit", "sendExport_", "rateLimit_", "toCsv"]) {
    assert.strictEqual(typeof ctx[name], "function", name);
  }
});
