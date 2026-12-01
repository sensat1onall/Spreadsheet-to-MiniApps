const test = require("node:test");
const assert = require("node:assert");
const { loadScripts, plain } = require("./helpers/load");
const { nodeHmac, signFields, encodeFields, makeInitData, userFields, AUTH_DATE } = require("./helpers/telegram");

const ctx = loadScripts(["apps-script/src/auth.js"]);
const eq = (actual, expected) => assert.deepStrictEqual(plain(actual), expected);
const TOKEN = "123456:TEST-token";
const USER = { id: 111, first_name: "Ayşe Yılmaz", username: "ayse" };

test("bytesToHex matches the standard HMAC-SHA256 test vector", () => {
  eq(ctx.bytesToHex(nodeHmac([...Buffer.from("key")], "The quick brown fox jumps over the lazy dog")),
     "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
});

test("parseInitData decodes every field", () => {
  eq(ctx.parseInitData("a=1&user=%7B%22x%22%3A%22I%C4%B1k%20T%22%7D&b=x+y"), { a: "1", user: '{"x":"Iık T"}', b: "x y" });
});

test("a correctly signed request passes", () => {
  const result = ctx.verifyInitData(makeInitData(TOKEN, userFields(USER)), TOKEN, AUTH_DATE + 60, nodeHmac);
  eq(result, { ok: true, user: USER });
});

test("a changed user id fails the hash check", () => {
  const hash = signFields(TOKEN, userFields(USER));
  const tampered = encodeFields(userFields(Object.assign({}, USER, { id: 112 })), hash);
  eq(ctx.verifyInitData(tampered, TOKEN, AUTH_DATE + 60, nodeHmac), { ok: false, reason: "bad_hash" });
});

test("a different bot token fails the hash check", () => {
  eq(ctx.verifyInitData(makeInitData(TOKEN, userFields(USER)), "999:other", AUTH_DATE + 60, nodeHmac),
     { ok: false, reason: "bad_hash" });
});

test("a request older than 24 hours has expired", () => {
  eq(ctx.verifyInitData(makeInitData(TOKEN, userFields(USER)), TOKEN, AUTH_DATE + 86401, nodeHmac),
     { ok: false, reason: "expired" });
});

test("an empty or unsigned request is missing", () => {
  eq(ctx.verifyInitData("", TOKEN, AUTH_DATE, nodeHmac), { ok: false, reason: "missing" });
  eq(ctx.verifyInitData("auth_date=1&user=%7B%7D", TOKEN, AUTH_DATE, nodeHmac), { ok: false, reason: "missing" });
});
