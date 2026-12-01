// Reads the owner's truck/week blocks out of a sheet's display values.
// A block = title row ("101 / JOHN SMITH" + week label), the yellow header
// row BROKER..RATE, load rows, and a TOTAL row. Nothing relies on fixed addresses.

var BLOCK_HEADERS = ["BROKER", "LOAD#", "DATE", "STATE", "DH", "LOADED", "RPM", "RATE"];
var BLOCK_WIDTH = 8;
var MAX_LOAD_ROWS = 15;
var TITLE_LOOKBACK = 3;

function cellText_(grid, r, c) {
  var row = grid[r];
  if (!row) return "";
  var v = row[c];
  return v == null ? "" : String(v).trim();
}

function normHeader_(s) {
  return String(s).toUpperCase().replace(/\s+/g, "");
}

// Commas: "2,700" and "1,234,567" are thousands; "1250,50" and "12,5" use a
// decimal comma (phones set to Russian, Uzbek or Turkish type it); "1.250,50" too.
function numberText_(s) {
  var t = String(s).replace(/[$\s%]/g, "");
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return t.replace(/,/g, "");
  if (/^-?\d+,\d+$/.test(t)) return t.replace(",", ".");
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t)) return t.replace(/\./g, "").replace(",", ".");
  return t;
}

// "$2,700.00" -> 2700, "1250,50" -> 1250.5, "2.50%" -> 2.5, "" / "#DIV/0!" -> null.
function parseNumber(text) {
  if (text == null) return null;
  if (typeof text === "number") return isFinite(text) ? text : null;
  var s = String(text).trim();
  if (!s || s.charAt(0) === "#") return null;
  var cleaned = numberText_(s);
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function isHeaderAt_(grid, r, c) {
  for (var i = 0; i < BLOCK_WIDTH; i++) {
    if (normHeader_(cellText_(grid, r, c + i)) !== BLOCK_HEADERS[i]) return false;
  }
  return true;
}

function splitTruck(text) {
  var s = String(text == null ? "" : text).trim();
  var slash = s.indexOf("/");
  if (slash < 0) return { id: s, driver: "" };
  return { id: s.slice(0, slash).trim(), driver: s.slice(slash + 1).trim() };
}

function splitLane(text) {
  return String(text == null ? "" : text)
    .split("-")
    .map(function (part) { return part.trim().toUpperCase(); })
    .filter(function (part) { return part.length > 0; });
}

function readTitle_(grid, headerRow, col) {
  for (var r = headerRow - 1; r >= Math.max(0, headerRow - TITLE_LOOKBACK); r--) {
    var found = [];
    for (var c = col; c < col + BLOCK_WIDTH; c++) {
      var t = cellText_(grid, r, c);
      if (t) found.push(t);
    }
    if (found.length) return { titleText: found[0], weekLabel: found[1] || "" };
  }
  return { titleText: "", weekLabel: "" };
}

// The seven typed-in cells of a load row, untrimmed, in this order (RPM, offset 6, is a formula).
var LOAD_CELL_OFFSETS = [0, 1, 2, 3, 4, 5, 7];

function rawCell_(grid, r, c) {
  var row = grid[r];
  if (!row) return "";
  var v = row[c];
  return v == null ? "" : String(v);
}

function readLoads_(grid, headerRow, col) {
  var loads = [];
  var loadRows = [];
  var emptyRows = 0;
  var sheetTotal = { miles: null, rate: null };
  for (var i = 1; i <= MAX_LOAD_ROWS; i++) {
    var r = headerRow + i;
    if (r >= grid.length) break;
    if (normHeader_(cellText_(grid, r, col)) === "TOTAL") {
      sheetTotal = { miles: parseNumber(cellText_(grid, r, col + 4)), rate: parseNumber(cellText_(grid, r, col + 7)) };
      break;
    }
    // Stop at the next block: its header row, or its title row just above that header.
    if (isHeaderAt_(grid, r, col) || isHeaderAt_(grid, r + 1, col)) break;
    loadRows.push(r);
    var load = {
      row: r,
      cells: LOAD_CELL_OFFSETS.map(function (offset) { return rawCell_(grid, r, col + offset); }),
      broker: cellText_(grid, r, col),
      loadNo: cellText_(grid, r, col + 1),
      dates: cellText_(grid, r, col + 2),
      laneText: cellText_(grid, r, col + 3),
      dh: parseNumber(cellText_(grid, r, col + 4)),
      loaded: parseNumber(cellText_(grid, r, col + 5)),
      rate: parseNumber(cellText_(grid, r, col + 7))
    };
    if (isLoadRow_(load)) loads.push(load);
    else if (isBlankCells_(load.cells)) emptyRows++;
  }
  return { loads: loads, loadRows: loadRows, emptyRows: emptyRows, sheetTotal: sheetTotal };
}

// A row counts as a load once it has a broker, a load number or a rate.
function isLoadRow_(load) {
  return !!(load.broker || load.loadNo || load.rate !== null);
}

// Free for a new load only if none of the seven typed-in cells has anything in it.
function isBlankCells_(cells) {
  return cells.every(function (c) { return String(c).trim() === ""; });
}

// grid: 2-D array of display strings (row 0 = sheet row 1). Blocks come back
// ordered by header row, then column; headerRow/col are 0-based.
function findBlocks(grid) {
  var blocks = [];
  for (var r = 0; r < grid.length; r++) {
    var row = grid[r] || [];
    for (var c = 0; c < row.length; c++) {
      if (normHeader_(cellText_(grid, r, c)) !== "BROKER" || !isHeaderAt_(grid, r, c)) continue;
      var title = readTitle_(grid, r, c);
      var body = readLoads_(grid, r, c);
      blocks.push({
        headerRow: r,
        col: c,
        titleText: title.titleText,
        weekLabel: title.weekLabel,
        loads: body.loads,
        loadRows: body.loadRows,
        emptyRows: body.emptyRows,
        sheetTotal: body.sheetTotal
      });
    }
  }
  return blocks;
}
