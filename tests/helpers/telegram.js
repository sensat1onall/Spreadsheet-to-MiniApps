// Builds Telegram Mini App initData strings signed the way Telegram signs them,
// so tests can check the script's verification without a real bot.
const crypto = require("crypto");

// Same contract as the Apps Script adapter: (key bytes, UTF-8 message) -> unsigned bytes.
function nodeHmac(keyBytes, message) {
  return [...crypto.createHmac("sha256", Buffer.from(keyBytes)).update(message, "utf8").digest()];
}

function signFields(token, fields) {
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  const dataCheck = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  return crypto.createHmac("sha256", secret).update(dataCheck).digest("hex");
}

function encodeFields(fields, hash) {
  return Object.entries(Object.assign({}, fields, { hash }))
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
}

function makeInitData(token, fields) {
  return encodeFields(fields, signFields(token, fields));
}

const AUTH_DATE = 1764583200;

function userFields(user, authDate = AUTH_DATE) {
  return { auth_date: String(authDate), query_id: "AAHdF6IQAAAAAN0XohDhrOrc", user: JSON.stringify(user) };
}

module.exports = { nodeHmac, signFields, encodeFields, makeInitData, userFields, AUTH_DATE };
