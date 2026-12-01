const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { ROOT } = require("./helpers/load");
const { makeSampleGrid } = require("./fixtures/sample-grid");

test("make-sample-data --csv writes real data only to the git-ignored dev/real-data.json", () => {
  const sample = path.join(ROOT, "dev", "sample-data.json");
  const real = path.join(ROOT, "dev", "real-data.json");
  const before = fs.readFileSync(sample, "utf8");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csv-"));
  const csv = path.join(dir, "Sheet2.csv");
  const q = (v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  fs.writeFileSync(csv, makeSampleGrid().map((r) => r.map(q).join(",")).join("\r\n"));
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, "tools", "make-sample-data.js"), "--csv", csv], { cwd: ROOT, encoding: "utf8" });
    assert.ok(out.includes("dev/real-data.json"), out);
    assert.strictEqual(fs.readFileSync(sample, "utf8"), before, "dev/sample-data.json must not change");
    assert.ok(fs.existsSync(real));
    assert.ok(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/).includes("dev/real-data.json"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    if (fs.existsSync(real)) fs.unlinkSync(real);
  }
});
