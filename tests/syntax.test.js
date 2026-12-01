const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { ROOT } = require("./helpers/load");

// The page scripts (app.js, api.js) have no unit tests; at least make sure every
// shipped script still compiles, so a typo can't blank the whole Mini App.
for (const dir of ["web", "apps-script/src"]) {
  for (const name of fs.readdirSync(path.join(ROOT, dir)).filter((n) => n.endsWith(".js"))) {
    test(`${dir}/${name} compiles`, () => {
      assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(ROOT, dir, name), "utf8"), { filename: name }));
    });
  }
}
