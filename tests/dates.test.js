const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");

const ctx = loadScripts(["apps-script/src/dates.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const p = (label) => ctx.parseWeekLabel(label);

test("monthFromName reads English and Uzbek/Russian spellings", () => {
  eq(["march", "aprel", "mai", "iyun", "iyul", "avg", "okt", "dek", "yan", "fev", "xyz"].map(ctx.monthFromName),
     [3, 4, 5, 6, 7, 8, 10, 12, 1, 2, null]);
});

test("parseWeekLabel reads the owner's label styles", () => {
  eq(p("30march - 5aprel"), { startDay: 30, startMonth: 3, endDay: 5, endMonth: 4, year: null });
  eq(p("6 - 12 aprel"), { startDay: 6, startMonth: 4, endDay: 12, endMonth: 4, year: null });
  eq(p("6–12 Aprel"), { startDay: 6, startMonth: 4, endDay: 12, endMonth: 4, year: null });
  eq(p(" 30 March -  5 April "), { startDay: 30, startMonth: 3, endDay: 5, endMonth: 4, year: null });
  eq(p("27april-3may"), { startDay: 27, startMonth: 4, endDay: 3, endMonth: 5, year: null });
  eq(p("29 dek - 4 yan"), { startDay: 29, startMonth: 12, endDay: 4, endMonth: 1, year: null });
  eq(p("28 - 3 mai"), { startDay: 28, startMonth: 4, endDay: 3, endMonth: 5, year: null });
  eq(p("30march 2026 - 5aprel"), { startDay: 30, startMonth: 3, endDay: 5, endMonth: 4, year: 2026 });
  eq(p("1 - 7 iyul"), { startDay: 1, startMonth: 7, endDay: 7, endMonth: 7, year: null });
});

test("parseWeekLabel returns null for unreadable labels", () => {
  eq(p("week 5"), null);
  eq(p(""), null);
});

test("assignYears uses today for the last week", () => {
  eq(ctx.assignYears([p("30march - 5aprel"), p("6 - 12 aprel")], "2026-12-01"),
     [{ start: "2026-03-30", end: "2026-04-05" }, { start: "2026-04-06", end: "2026-04-12" }]);
});

test("assignYears handles December above January", () => {
  eq(ctx.assignYears(["22 - 28 dec", "29dec - 4jan", "5 - 11 jan"].map(p), "2027-01-12"),
     [{ start: "2026-12-22", end: "2026-12-28" }, { start: "2026-12-29", end: "2027-01-04" },
      { start: "2027-01-05", end: "2027-01-11" }]);
});

test("assignYears keeps the same label a year apart separate", () => {
  eq(ctx.assignYears(["6 - 12 aprel", "13 - 19 aprel", "6 - 12 aprel"].map(p), "2027-04-20").map((w) => w.start),
     ["2026-04-06", "2026-04-13", "2027-04-06"]);
});

test("assignYears allows up to 14 days in the future", () => {
  eq(ctx.assignYears([p("6 - 12 aprel")], "2026-04-01")[0].start, "2026-04-06");
  eq(ctx.assignYears([p("6 - 12 aprel")], "2026-03-01")[0].start, "2025-04-06");
});

test("assignYears respects a typed year", () => {
  eq(ctx.assignYears([p("30march 2026 - 5aprel")], "2030-01-01")[0].start, "2026-03-30");
});

test("assignYears leaves unreadable weeks as null", () => {
  const out = ctx.assignYears([p("30march - 5aprel"), null, p("6 - 12 aprel")], "2026-12-01");
  eq(out[1], null);
  eq(out[0].start, "2026-03-30");
});

test("deliveryDate picks the month closest to the week", () => {
  eq(ctx.deliveryDate("30 - 31", "2026-03-30", "2026-04-05"), "2026-03-31");
  eq(ctx.deliveryDate("1 - 2", "2026-03-30", "2026-04-05"), "2026-04-02");
  eq(ctx.deliveryDate("10 - 13", "2026-04-06", "2026-04-12"), "2026-04-13");
  eq(ctx.deliveryDate("9- 10", "2026-04-06", "2026-04-12"), "2026-04-10");
  eq(ctx.deliveryDate("8 - 8", "2026-04-06", "2026-04-12"), "2026-04-08");
  eq(ctx.deliveryDate("31 - 1", "2026-12-29", "2027-01-04"), "2027-01-01");
});

test("deliveryDate returns null for unreadable text", () => {
  eq(ctx.deliveryDate("", "2026-04-06", "2026-04-12"), null);
  eq(ctx.deliveryDate("abc", "2026-04-06", "2026-04-12"), null);
});

test("monthlessDays reads labels with days only", () => {
  eq(ctx.monthlessDays("16 - 22"), { startDay: 16, endDay: 22 });
  eq(ctx.monthlessDays("16–22"), { startDay: 16, endDay: 22 });
  eq(ctx.monthlessDays("6 - 12 aprel"), null);
});

test("fillMonthlessWeeks takes the month from the week before", () => {
  const out = ctx.fillMonthlessWeeks(["9 - 15 november", "16 - 22", "23 - 29 november"],
    [{ start: "2026-11-09", end: "2026-11-15" }, null, { start: "2026-11-23", end: "2026-11-29" }]);
  eq(out[1], { start: "2026-11-16", end: "2026-11-22" });
});

test("fillMonthlessWeeks falls back to the week after", () => {
  eq(ctx.fillMonthlessWeeks(["16 - 22", "23 - 29 november"], [null, { start: "2026-11-23", end: "2026-11-29" }])[0],
     { start: "2026-11-16", end: "2026-11-22" });
});

test("fillMonthlessWeeks leaves a lonely month-less label unread", () => {
  eq(ctx.fillMonthlessWeeks(["1 - 7"], [null]), [null]);
});
