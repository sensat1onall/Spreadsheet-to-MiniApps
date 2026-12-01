// Checks that a request really comes from Telegram for a given user:
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// hmacSha256(keyBytes, message) -> unsigned bytes is passed in, so the same
// code runs in Apps Script (Utilities) and in Node tests (crypto).

var INITDATA_MAX_AGE_SEC = 86400;

function asciiBytes_(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 255);
  return out;
}

function bytesToHex(bytes) {
  return bytes.map(function (b) { return ((b & 255) + 256).toString(16).slice(1); }).join("");
}

function decodeInitPart_(s) {
  return decodeURIComponent(s.replace(/\+/g, " "));
}

function parseInitData(s) {
  var out = {};
  String(s == null ? "" : s).split("&").forEach(function (pair) {
    if (!pair) return;
    var eq = pair.indexOf("=");
    var key = eq < 0 ? pair : pair.slice(0, eq);
    var value = eq < 0 ? "" : pair.slice(eq + 1);
    try {
      out[decodeInitPart_(key)] = decodeInitPart_(value);
    } catch (e) {
      // Malformed escape: drop the field; the hash check will then fail.
    }
  });
  return out;
}

function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function verifyInitData(initData, botToken, nowSec, hmacSha256) {
  var fields = parseInitData(initData);
  if (!fields.hash || !fields.auth_date || !fields.user) return { ok: false, reason: "missing" };
  var dataCheck = Object.keys(fields)
    .filter(function (k) { return k !== "hash"; })
    .sort()
    .map(function (k) { return k + "=" + fields[k]; })
    .join("\n");
  var secret = hmacSha256(asciiBytes_("WebAppData"), String(botToken));
  var expected = bytesToHex(hmacSha256(secret, dataCheck));
  if (!sameText_(expected, fields.hash.toLowerCase())) return { ok: false, reason: "bad_hash" };
  if (nowSec - Number(fields.auth_date) > INITDATA_MAX_AGE_SEC) return { ok: false, reason: "expired" };
  var user;
  try {
    user = JSON.parse(fields.user);
  } catch (e) {
    return { ok: false, reason: "missing" };
  }
  if (!user || user.id === undefined || user.id === null) return { ok: false, reason: "missing" };
  return { ok: true, user: user };
}
