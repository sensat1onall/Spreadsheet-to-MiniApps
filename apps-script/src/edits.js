// Editing loads in the data sheet: checks and plans only, no sheet access here.
// Cell order everywhere: BROKER, LOAD#, DATE, STATE, DH, LOADED, RATE
// (block column offsets in LOAD_CELL_OFFSETS, parse.js). RPM is never written.

var MAX_TEXT_LENGTH = 60;
var EDIT_OPS = ["update", "add", "delete"];

function editText_(v) {
  return v === null || v === undefined ? "" : String(v).trim();
}

// -> {ok:true, values} with trimmed text and numbers (or null), or {ok:false, message}
function validateValues(values) {
  var v = values || {};
  var out = { broker: editText_(v.broker), loadNo: editText_(v.loadNo), dates: editText_(v.dates), lane: editText_(v.lane) };
  var numbersOk = true;
  ["dh", "loaded", "rate"].forEach(function (key) {
    var raw = v[key];
    if (raw === null || raw === undefined || String(raw).trim() === "") {
      out[key] = null;
      return;
    }
    var n = typeof raw === "number" ? raw : parseNumber(String(raw));
    if (n === null || !isFinite(n) || n < 0) numbersOk = false;
    out[key] = n;
  });
  if (!numbersOk) return { ok: false, message: "DH, Loaded and Rate must be numbers 0 or more" };
  if ([out.broker, out.loadNo, out.dates, out.lane].some(function (s) { return s.length > MAX_TEXT_LENGTH; })) {
    return { ok: false, message: "Text is too long (max 60 characters)" };
  }
  if (!out.broker && !out.loadNo) return { ok: false, message: "Fill in Broker or Load #" };
  return { ok: true, values: out };
}

// Text goes in exactly as typed: in a non-text cell a leading apostrophe stops
// Sheets turning "6 - 7" into a date, "=..." into a formula or "00012" into 12.
function cellWriteValue(text, isTextFormat) {
  var s = text === null || text === undefined ? "" : String(text);
  if (s === "") return "";
  return isTextFormat ? s : "'" + s;
}

function valuesToCells(values) {
  var num = function (n) { return n === null || n === undefined ? "" : String(n); };
  return [values.broker, values.loadNo, values.dates, values.lane, num(values.dh), num(values.loaded), num(values.rate)];
}

// Same load as the page saw? Text compares trimmed; DH, LOADED and RATE compare as numbers when both read as numbers.
function sameCells(current, expected) {
  if (!current || !expected || current.length !== 7 || expected.length !== 7) return false;
  for (var i = 0; i < 7; i++) {
    var a = String(current[i] == null ? "" : current[i]).trim();
    var b = String(expected[i] == null ? "" : expected[i]).trim();
    if (i >= 4) {
      var na = parseNumber(a);
      var nb = parseNumber(b);
      if (na !== null && nb !== null) {
        if (Math.abs(na - nb) > 1e-9) return false;
        continue;
      }
    }
    if (a !== b) return false;
  }
  return true;
}

function sameWeekText_(label) {
  return label === null || label === undefined ? null : String(label).toLowerCase().replace(/\s+/g, " ").trim();
}

function rowCells_(grid, row0, col0) {
  return LOAD_CELL_OFFSETS.map(function (offset) { return rawCell_(grid, row0, col0 + offset); });
}

// grid = the tab's display values right now; row/col are 1-based (as in load.ref and block).
// -> {row, col, before, truck, weekLabel} or {error: NOT_A_LOAD_ROW | CHANGED_SINCE_LOADED | BLOCK_FULL}
function planEdit(grid, req) {
  var blocks = findBlocks(grid);
  var found = function (block, row1) {
    return {
      row: row1, col: block.col + 1, before: rowCells_(grid, row1 - 1, block.col),
      truck: splitTruck(block.titleText).id, weekLabel: block.weekLabel
    };
  };
  if (req.op === "add") {
    var target = req.block || {};
    var block = blocks.filter(function (b) { return b.headerRow === target.headerRow - 1 && b.col === target.col - 1; })[0];
    // The block must still be the same truck and week the page saw: rows may have moved since.
    if (!block || splitTruck(block.titleText).id !== String(target.truck) ||
        sameWeekText_(block.weekLabel) !== sameWeekText_(target.label)) {
      return { error: "NOT_A_LOAD_ROW" };
    }
    var free = block.loadRows.filter(function (r) { return isBlankCells_(rowCells_(grid, r, block.col)); })[0];
    return free === undefined ? { error: "BLOCK_FULL" } : found(block, free + 1);
  }
  var ref = req.ref || {};
  var owner = blocks.filter(function (b) {
    return b.col === ref.col - 1 && b.loadRows.indexOf(ref.row - 1) >= 0;
  })[0];
  if (!owner) return { error: "NOT_A_LOAD_ROW" };
  var plan = found(owner, ref.row);
  return sameCells(plan.before, req.expected) ? plan : { error: "CHANGED_SINCE_LOADED" };
}

// Text written with appendRow that starts with = + - @ would become a formula
// (anyone can pick a Telegram name like =IMAGE(...)): a leading apostrophe keeps it text.
function safeCellText(v) {
  return typeof v === "string" && /^[=+\-@]/.test(v) ? "'" + v : v;
}

// The Change log keeps every text exactly as typed: an apostrophe in front stops
// Sheets turning it into a formula, a date or a number.
function logText_(v) {
  return v === null || v === undefined || v === "" ? "" : "'" + String(v);
}

function changeLogRow(stamp, user, op, tab, row, truck, weekLabel, before, after) {
  return [stamp, logText_(user.id), logText_(user.name), op, logText_(tab), row, logText_(truck), logText_(weekLabel),
    logText_((before || []).join(" | ")), after ? logText_(after.join(" | ")) : ""];
}
