const test = require("node:test");
const assert = require("node:assert");
const { loadScripts } = require("./helpers/load");

const Charts = loadScripts(["web/format.js", "web/charts.js"]).Charts;

test("bars draws one rounded bar and one tap target per point", () => {
  const svg = Charts.bars([
    { label: "30 Mar", sub: "$3.15", value: 8300, tip: "30 Mar – 5 Apr: $8,300" },
    { label: "6 Apr", sub: "$2.42", value: 10350, tip: "6 – 12 Apr: $10,350" }
  ], { title: "Gross per week" });
  assert.strictEqual((svg.match(/<path /g) || []).length, 2);
  assert.strictEqual((svg.match(/data-action="bar"/g) || []).length, 2);
  assert.ok(svg.includes("$10,350"), "newest bar carries its value");
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
});

test("bars with zero or missing values draw nothing broken", () => {
  const svg = Charts.bars([{ label: "a", sub: "—", value: 0, tip: "a" }, { label: "b", sub: "—", value: null, tip: "b" }], { title: "t" });
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
  assert.strictEqual(Charts.bars([], { title: "t" }), "");
});

test("bar labels and tips are escaped", () => {
  const svg = Charts.bars([{ label: "<b>", sub: "x", value: 5, tip: 'K&K "x"' }], { title: "t" });
  assert.ok(svg.includes("&lt;b&gt;") && svg.includes("K&amp;K &quot;x&quot;"));
});
