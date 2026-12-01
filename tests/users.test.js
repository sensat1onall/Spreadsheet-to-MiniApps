const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");

const ctx = loadScripts(["apps-script/src/users.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const rows = [[111, "A", "a", true, "", ""], ["222", "B", "b", false, "", ""]];

test("an approved user is let in", () => {
  eq(ctx.decideAccess(rows, 111), { kind: "approved", rowIndex: 0, canEdit: false });
  eq(ctx.decideAccess(rows, "111"), { kind: "approved", rowIndex: 0, canEdit: false });
});

test("a listed but unticked user is pending", () => {
  eq(ctx.decideAccess(rows, "222"), { kind: "pending", rowIndex: 1 });
});

test("an unknown user is new", () => {
  eq(ctx.decideAccess(rows, 333), { kind: "new" });
});

test("no new rows once 50 people are waiting", () => {
  const waiting = Array.from({ length: 50 }, (_, i) => [i + 1000, "", "", false, "", ""]);
  eq(ctx.decideAccess(waiting, 999), { kind: "full" });
  eq(ctx.decideAccess(waiting.slice(1), 999), { kind: "new" });
});

test("Can edit comes from column G", () => {
  eq(ctx.decideAccess([[111, "A", "a", true, "", "", true]], 111), { kind: "approved", rowIndex: 0, canEdit: true });
  eq(ctx.decideAccess([[111, "A", "a", true, "", ""]], 111), { kind: "approved", rowIndex: 0, canEdit: false });
});
