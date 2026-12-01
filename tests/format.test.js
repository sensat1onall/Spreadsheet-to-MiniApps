const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");

const Fmt = loadScripts(["web/format.js"]).Fmt;
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);

test("money, cents and RPM", () => {
  eq([Fmt.money(10350), Fmt.money(10350.4), Fmt.money(0), Fmt.cents(258.75), Fmt.cents(548.75), Fmt.rpm(2.4154)],
     ["$10,350", "$10,350", "$0", "$258.75", "$548.75", "$2.42"]);
});

test("fmt handles null", () => {
  eq([Fmt.rpm(null), Fmt.rpm(Infinity), Fmt.rpm(NaN), Fmt.money(null), Fmt.cents(undefined), Fmt.miles(null), Fmt.pct(null)],
     ["—", "—", "—", "—", "—", "—", "—"]);
});

test("miles and percent", () => {
  eq([Fmt.miles(9003), Fmt.miles(0), Fmt.pct(0.143), Fmt.pct(0.0847)], ["9,003", "0", "14%", "8%"]);
});

test("week ranges and month names", () => {
  eq([Fmt.weekRange("2026-04-06", "2026-04-12"), Fmt.weekRange("2026-03-30", "2026-04-05"), Fmt.weekRange(null, null, "week 2")],
     ["6 – 12 Apr", "30 Mar – 5 Apr", "week 2"]);
  eq(Fmt.monthName("2026-04"), "Apr 2026");
  eq(Fmt.shortDate("2026-04-11"), "11 Apr");
});

test("esc makes names safe to put in HTML", () => {
  eq(Fmt.esc(`K&K <b>"x"'`), "K&amp;K &lt;b&gt;&quot;x&quot;&#39;");
  eq(Fmt.esc(null), "");
  eq(Fmt.esc(42), "42");
});
