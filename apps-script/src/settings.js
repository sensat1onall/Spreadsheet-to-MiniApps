// The control spreadsheet's App Settings and Trucks tabs, read from display values.

var SETTINGS_ROWS = [
  ["Data sheet link", ""],
  ["Default fee %", "2.5%"],
  ["Target RPM", "$2.50"],
  ["Contact for access requests", ""],
  ["Tabs to ignore", ""]
];

var DEFAULT_FEE_PCT = 2.5;
var DEFAULT_TARGET_RPM = 2.5;

function sheetIdFromLink(text) {
  var s = String(text == null ? "" : text).trim();
  var m = /\/d\/([A-Za-z0-9_-]+)/.exec(s);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(s) ? s : null;
}

function readSettings(rows) {
  var byName = {};
  (rows || []).forEach(function (row) {
    var name = String(row[0] == null ? "" : row[0]).trim().toLowerCase();
    if (name) byName[name] = String(row[1] == null ? "" : row[1]).trim();
  });
  var fee = parseNumber(byName["default fee %"]);
  var target = parseNumber(byName["target rpm"]);
  return {
    dataSheetId: sheetIdFromLink(byName["data sheet link"]),
    defaultFeePct: fee === null ? DEFAULT_FEE_PCT : fee,
    targetRpm: target === null ? DEFAULT_TARGET_RPM : target,
    contact: byName["contact for access requests"] || "",
    ignoreTabs: (byName["tabs to ignore"] || "")
      .split(",")
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; })
  };
}

function isTrucksHeader_(row) {
  return String(row[0] == null ? "" : row[0]).toUpperCase().replace(/\s+/g, "") === "TRUCK#";
}

// { "202": 3 } — trucks with a blank Fee % are left out and use the default.
function readTruckFees(rows) {
  var fees = {};
  (rows || []).forEach(function (row) {
    var id = String(row[0] == null ? "" : row[0]).trim();
    if (!id || isTrucksHeader_(row)) return;
    var fee = parseNumber(row[2]);
    if (fee !== null) fees[id] = fee;
  });
  return fees;
}

function newTruckRows(existingRows, trucks) {
  var known = {};
  (existingRows || []).forEach(function (row) {
    known[String(row[0] == null ? "" : row[0]).trim()] = true;
  });
  return trucks
    .filter(function (t) { return !known[t.id]; })
    .map(function (t) { return [t.id, t.driver, ""]; });
}
