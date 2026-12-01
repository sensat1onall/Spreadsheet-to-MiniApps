// Truck Stats Mini App — Google Apps Script.
// Paste this whole file into Extensions → Apps Script (replace everything there), then save.
// GENERATED from apps-script/src/ by tools/build-apps-script.js. Do not edit by hand.

// ===== dates.js =====
// Week labels ("30march - 5aprel"), years and delivery dates.
// All date math is done in UTC on millisecond timestamps; dates leave as "YYYY-MM-DD".

var DAY_MS = 86400000;

// 4-letter prefixes first so "iyun"/"iyul" are not read as something shorter.
var MONTH_PREFIXES = [
  ["iyun", 6], ["iyul", 7],
  ["jan", 1], ["yan", 1], ["ian", 1],
  ["feb", 2], ["fev", 2],
  ["mar", 3],
  ["apr", 4],
  ["may", 5], ["mai", 5], ["maj", 5],
  ["jun", 6], ["iun", 6],
  ["jul", 7], ["iul", 7],
  ["aug", 8], ["avg", 8],
  ["sep", 9], ["sen", 9],
  ["oct", 10], ["okt", 10],
  ["nov", 11], ["noy", 11],
  ["dec", 12], ["dek", 12]
];

var WEEK_LABEL_RE = /^(\d{1,2})\s*([a-z]*)\s*(\d{4})?\s*-\s*(\d{1,2})\s*([a-z]*)\s*(\d{4})?$/;

function monthFromName(word) {
  var w = String(word || "").toLowerCase().trim();
  if (w.length < 3) return null;
  for (var i = 0; i < MONTH_PREFIXES.length; i++) {
    if (w.indexOf(MONTH_PREFIXES[i][0]) === 0) return MONTH_PREFIXES[i][1];
  }
  return null;
}

function shiftMonth_(month, by) {
  return ((month - 1 + by + 12) % 12) + 1;
}

function parseWeekLabel(label) {
  var s = String(label == null ? "" : label).toLowerCase().replace(/[–—]/g, "-").trim();
  var m = WEEK_LABEL_RE.exec(s);
  if (!m) return null;
  var startDay = Number(m[1]);
  var endDay = Number(m[4]);
  if (startDay < 1 || startDay > 31 || endDay < 1 || endDay > 31) return null;
  var startMonth = m[2] ? monthFromName(m[2]) : null;
  var endMonth = m[5] ? monthFromName(m[5]) : null;
  if ((m[2] && !startMonth) || (m[5] && !endMonth)) return null; // a word that is not a month
  if (!startMonth && !endMonth) return null;
  if (!startMonth) startMonth = startDay > endDay ? shiftMonth_(endMonth, -1) : endMonth;
  if (!endMonth) endMonth = endDay < startDay ? shiftMonth_(startMonth, 1) : startMonth;
  var year = null;
  if (m[3]) year = Number(m[3]);
  else if (m[6]) year = Number(m[6]) - (endMonth < startMonth ? 1 : 0); // a year after the end date is the end's year
  return { startDay: startDay, startMonth: startMonth, endDay: endDay, endMonth: endMonth, year: year };
}

// Timestamp for a real calendar date, or null (e.g. 31 April).
function utcDate_(year, month, day) {
  var ms = Date.UTC(year, month - 1, day);
  var d = new Date(ms);
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? ms : null;
}

function isoDate_(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function msFromIso_(iso) {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

function weekEnd_(startMs, endMonth, endDay) {
  var start = new Date(startMs);
  var year = start.getUTCFullYear() + (endMonth < start.getUTCMonth() + 1 ? 1 : 0);
  var endMs = utcDate_(year, endMonth, endDay);
  return endMs === null || endMs < startMs ? startMs + 6 * DAY_MS : endMs;
}

// parsed: parseWeekLabel results (or null) in sheet order, oldest first.
// The last dated week may sit at most 14 days after today; every earlier week
// gets the latest year that keeps it on or before the dated week below it.
function assignYears(parsed, todayISO) {
  var out = parsed.map(function () { return null; });
  var below = msFromIso_(todayISO) + 14 * DAY_MS;
  for (var i = parsed.length - 1; i >= 0; i--) {
    var w = parsed[i];
    if (!w) continue;
    var startMs;
    if (w.year) {
      startMs = utcDate_(w.year, w.startMonth, w.startDay);
    } else {
      var y = new Date(below).getUTCFullYear();
      startMs = utcDate_(y, w.startMonth, w.startDay);
      for (var tries = 0; (startMs === null || startMs > below) && tries < 8; tries++) {
        y--;
        startMs = utcDate_(y, w.startMonth, w.startDay);
      }
    }
    if (startMs === null) continue;
    out[i] = { start: isoDate_(startMs), end: isoDate_(weekEnd_(startMs, w.endMonth, w.endDay)) };
    below = startMs;
  }
  return out;
}

// The delivery day is the last day number in DATE ("10 - 13" -> 13). Its month
// is whichever nearby month puts that day closest to the week.
function deliveryDate(datesText, startISO, endISO) {
  if (!startISO || !endISO) return null;
  var nums = (String(datesText == null ? "" : datesText).match(/\d+/g) || [])
    .map(Number)
    .filter(function (n) { return n >= 1 && n <= 31; });
  if (!nums.length) return null;
  var day = nums[nums.length - 1];
  var startMs = msFromIso_(startISO);
  var endMs = msFromIso_(endISO);
  var start = new Date(startMs);
  var end = new Date(endMs);
  var candidates = [
    [start.getUTCFullYear(), start.getUTCMonth() - 1],
    [start.getUTCFullYear(), start.getUTCMonth()],
    [end.getUTCFullYear(), end.getUTCMonth()],
    [end.getUTCFullYear(), end.getUTCMonth() + 1]
  ];
  var best = null;
  var bestDistance = Infinity;
  candidates.forEach(function (c) {
    var first = new Date(Date.UTC(c[0], c[1], 1)); // normalises month -1 / 12
    var ms = utcDate_(first.getUTCFullYear(), first.getUTCMonth() + 1, day);
    if (ms === null) return;
    var distance = ms < startMs ? startMs - ms : ms > endMs ? ms - endMs : 0;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = ms;
    }
  });
  return best === null ? null : isoDate_(best);
}

// "16 - 22": a week label with days but no month.
function monthlessDays(label) {
  var s = String(label == null ? "" : label).replace(/[–—]/g, "-").trim();
  var m = /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(s);
  if (!m) return null;
  var startDay = Number(m[1]);
  var endDay = Number(m[2]);
  if (startDay < 1 || startDay > 31 || endDay < 1 || endDay > 31) return null;
  return { startDay: startDay, endDay: endDay };
}

// Fills weeks whose label has no month from the dated weeks around them:
// the previous week's start + 7 days, else the next week's start - 7 days,
// as long as that lands on the label's start day.
function fillMonthlessWeeks(labels, dated) {
  var out = dated.slice();
  for (var i = 0; i < out.length; i++) {
    if (out[i]) continue;
    var days = monthlessDays(labels[i]);
    if (!days) continue;
    var startMs = null;
    for (var p = i - 1; p >= 0 && startMs === null; p--) {
      if (!out[p]) continue;
      var fromPrev = msFromIso_(out[p].start) + 7 * DAY_MS;
      startMs = new Date(fromPrev).getUTCDate() === days.startDay ? fromPrev : -1;
    }
    if (startMs === null || startMs < 0) {
      startMs = null;
      for (var n = i + 1; n < out.length && startMs === null; n++) {
        if (!dated[n]) continue;
        var fromNext = msFromIso_(dated[n].start) - 7 * DAY_MS;
        startMs = new Date(fromNext).getUTCDate() === days.startDay ? fromNext : -1;
      }
    }
    if (startMs === null || startMs < 0) continue;
    var endMs = null;
    for (var d = 0; d <= 10 && endMs === null; d++) {
      if (new Date(startMs + d * DAY_MS).getUTCDate() === days.endDay) endMs = startMs + d * DAY_MS;
    }
    if (endMs !== null) out[i] = { start: isoDate_(startMs), end: isoDate_(endMs) };
  }
  return out;
}

// ===== parse.js =====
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

// ===== dataset.js =====
// Turns the blocks of every tab into the one dataset the page receives:
// { trucks, weeks, loads, blocks, warnings } (see the plans' data contract).

function compareTruckIds_(a, b) {
  var na = Number(a);
  var nb = Number(b);
  if (a !== "" && b !== "" && !isNaN(na) && !isNaN(nb)) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

function sumOf_(items, pick) {
  return items.reduce(function (total, item) {
    var v = pick(item);
    return v === null || v === undefined ? total : total + v;
  }, 0);
}

// Labels that start on the same day name the same week ("24-30 august",
// "24 - 30 august", "24 - 31 august"); anything else compares as plain text.
function normLabel_(label) {
  var p = parseWeekLabel(label);
  if (p) return "start:" + (p.year || "") + "-" + p.startMonth + "-" + p.startDay;
  return "text:" + String(label).toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, "");
}

// The week of a row is the label most of its blocks use; on a tie, the first
// block with loads, then the first block. Odd labels are reported.
function chooseRowLabel_(row, warnings) {
  var counts = {};
  var firstText = {};
  row.blocks.forEach(function (b) {
    if (!b.weekLabel) return;
    var key = normLabel_(b.weekLabel);
    counts[key] = (counts[key] || 0) + 1;
    if (!firstText[key]) firstText[key] = b.weekLabel;
  });
  var keys = Object.keys(counts);
  if (!keys.length) return "";
  var best = Math.max.apply(null, keys.map(function (k) { return counts[k]; }));
  var tied = keys.filter(function (k) { return counts[k] === best; });
  var chosen = tied[0];
  if (tied.length > 1) {
    var pick = row.blocks.filter(function (b) { return b.weekLabel && tied.indexOf(normLabel_(b.weekLabel)) >= 0; });
    var withLoads = pick.filter(function (b) { return b.loads.length > 0; });
    chosen = normLabel_((withLoads[0] || pick[0]).weekLabel);
  }
  row.blocks.forEach(function (b) {
    if (b.weekLabel && normLabel_(b.weekLabel) !== chosen) {
      warnings.push("Week labels differ in " + row.tab + " row " + row.headerRow + ': "' + b.weekLabel + '" (truck ' +
        splitTruck(b.titleText).id + ') vs "' + firstText[chosen] + '"');
    }
  });
  return firstText[chosen];
}

// Week rows: blocks that share a header row in one tab are the same week.
function collectWeekRows_(tabs, ignoreTabs, warnings) {
  var ignore = (ignoreTabs || []).map(function (s) { return String(s).trim().toLowerCase(); });
  var rows = [];
  tabs.forEach(function (tab) {
    if (ignore.indexOf(String(tab.name).trim().toLowerCase()) >= 0) return;
    var byHeaderRow = {};
    findBlocks(tab.grid).forEach(function (block) {
      var row = byHeaderRow[block.headerRow];
      if (!row) {
        row = { tab: tab.name, headerRow: block.headerRow, label: "", blocks: [] };
        byHeaderRow[block.headerRow] = row;
        rows.push(row);
      }
      row.blocks.push(block);
    });
  });
  rows.forEach(function (row) { row.label = chooseRowLabel_(row, warnings); });
  return rows;
}

function buildDataset(tabs, opts) {
  var warnings = [];
  var rows = collectWeekRows_(tabs, opts.ignoreTabs, warnings);
  var labels = rows.map(function (row) { return row.label; });
  var dated = assignYears(labels.map(parseWeekLabel), opts.todayISO);
  dated = fillMonthlessWeeks(labels, dated);

  var weeks = [];
  var weekByKey = {};
  rows.forEach(function (row, i) {
    var d = dated[i];
    var week = d ? weekByKey[d.start] : null;
    if (!week) {
      week = { key: null, label: row.label, start: d ? d.start : null, end: d ? d.end : null, order: weeks.length };
      week.key = d ? d.start : "pos:" + week.order;
      weeks.push(week);
      weekByKey[week.key] = week;
    } else if (monthlessDays(week.label) && !monthlessDays(row.label)) {
      week.label = row.label; // prefer the label that names its month
    }
    row.week = week;
    // headerRow is 0-based, so as a sheet row number it names the row above the header: the title row.
    if (!d) warnings.push('Couldn\'t read week label "' + row.label + '" (' + row.tab + " row " + row.headerRow + ")");
  });

  var trucksById = {};
  var loads = [];
  var blocks = [];
  rows.forEach(function (row) {
    var week = row.week;
    row.blocks.forEach(function (block) {
      var truck = splitTruck(block.titleText);
      if (!truck.id) {
        warnings.push("Block without a truck name (" + row.tab + " row " + row.headerRow + ")");
        return;
      }
      var known = trucksById[truck.id];
      if (!known || week.order >= known.weekOrder) {
        trucksById[truck.id] = { id: truck.id, driver: truck.driver, weekOrder: week.order };
      }
      blocks.push({
        tab: row.tab, headerRow: block.headerRow + 1, col: block.col + 1,
        weekKey: week.key, truck: truck.id, driver: truck.driver, label: block.weekLabel, emptyRows: block.emptyRows
      });
      block.loads.forEach(function (raw) {
        var delivered = week.start ? deliveryDate(raw.dates, week.start, week.end) : null;
        loads.push({
          weekKey: week.key,
          truck: truck.id,
          driver: truck.driver,
          broker: raw.broker.toUpperCase(),
          loadNo: raw.loadNo,
          dates: raw.dates,
          delivered: delivered,
          month: delivered ? delivered.slice(0, 7) : week.start ? week.start.slice(0, 7) : null,
          lane: splitLane(raw.laneText),
          dh: raw.dh,
          loaded: raw.loaded,
          rate: raw.rate,
          ref: { tab: row.tab, row: raw.row + 1, col: block.col + 1 },
          cells: raw.cells
        });
      });
      checkTotals_(block, truck.id, row.label, warnings);
    });
  });

  var fees = opts.truckFees || {};
  var trucks = Object.keys(trucksById)
    .sort(compareTruckIds_)
    .map(function (id) {
      var feePct = fees[id] !== undefined && fees[id] !== null ? fees[id] : opts.defaultFeePct;
      return { id: id, driver: trucksById[id].driver, feePct: feePct };
    });

  return { trucks: trucks, weeks: weeks, loads: loads, blocks: blocks, warnings: warnings };
}

// Compare the app's sums with the sheet's own TOTAL row, when it has one.
function checkTotals_(block, truckId, label, warnings) {
  var sheet = block.sheetTotal;
  if (sheet.miles === null && sheet.rate === null) return;
  var miles = sumOf_(block.loads, function (l) { return (l.dh || 0) + (l.loaded || 0); });
  var rate = sumOf_(block.loads, function (l) { return l.rate; });
  var milesOff = sheet.miles !== null && Math.abs(sheet.miles - miles) > 0.5;
  var rateOff = sheet.rate !== null && Math.abs(sheet.rate - rate) > 0.5;
  if (milesOff || rateOff) {
    warnings.push("Totals differ for " + truckId + " " + label + ": sheet " + sheet.miles + " mi / $" + sheet.rate +
      ", app " + miles + " mi / $" + rate);
  }
}

// ===== settings.js =====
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

// ===== users.js =====
// Who may see the data: the App Users tab (rows without the header).
// Columns: Telegram ID | Name | Username | Approved (checkbox) | First seen | Last seen | Can edit (checkbox)

var MAX_PENDING_USERS = 50;

function decideAccess(rows, userId, maxPending) {
  var limit = maxPending === undefined ? MAX_PENDING_USERS : maxPending;
  var id = String(userId).trim();
  var pending = 0;
  for (var i = 0; i < rows.length; i++) {
    var rowId = String(rows[i][0] == null ? "" : rows[i][0]).trim();
    var approved = rows[i][3] === true;
    if (rowId === id) {
      return approved ? { kind: "approved", rowIndex: i, canEdit: rows[i][6] === true } : { kind: "pending", rowIndex: i };
    }
    if (rowId && !approved) pending++;
  }
  return pending >= limit ? { kind: "full" } : { kind: "new" };
}

// ===== edits.js =====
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

// ===== exports.js =====
// Downloads: checks the tables the page sent and turns them into file content.
// Sending the file (Bot API) and the temporary spreadsheet live in main.js.

var EXPORT_FORMATS = ["csv", "xlsx", "pdf"];
var EXPORT_COLUMN_TYPES = ["text", "money", "miles", "number", "percent", "date"];
var EXPORT_MAX_TABLES = 5;
var EXPORT_MAX_ROWS = 5000;
var EXPORT_MAX_COLUMNS = 30;
var EXPORT_MAX_CELL_TEXT = 500;

function exportCellOk_(v) {
  if (v === null) return true;
  if (typeof v === "number") return isFinite(v);
  return typeof v === "string" && v.length <= EXPORT_MAX_CELL_TEXT;
}

function exportTableOk_(t) {
  if (!t || typeof t.name !== "string" || !t.name || t.name.length > 60) return false;
  if (!Array.isArray(t.columns) || !t.columns.length || t.columns.length > EXPORT_MAX_COLUMNS) return false;
  var colsOk = t.columns.every(function (c) {
    return c && typeof c.label === "string" && c.label.length <= 60 && EXPORT_COLUMN_TYPES.indexOf(c.type) >= 0;
  });
  if (!colsOk || !Array.isArray(t.rows)) return false;
  return t.rows.every(function (r) {
    return Array.isArray(r) && r.length === t.columns.length && r.every(exportCellOk_);
  });
}

// -> {ok:true, format, title, fileName, tables} | {ok:false, code: "BAD_EXPORT" | "EXPORT_TOO_BIG"}
function validateExport(body) {
  var b = body || {};
  if (EXPORT_FORMATS.indexOf(b.format) < 0) return { ok: false, code: "BAD_EXPORT" };
  if (!Array.isArray(b.tables) || !b.tables.length || b.tables.length > EXPORT_MAX_TABLES) return { ok: false, code: "BAD_EXPORT" };
  if (b.tables.some(function (t) { return t && Array.isArray(t.rows) && t.rows.length > EXPORT_MAX_ROWS; })) {
    return { ok: false, code: "EXPORT_TOO_BIG" };
  }
  if (!b.tables.every(exportTableOk_)) return { ok: false, code: "BAD_EXPORT" };
  return {
    ok: true,
    format: b.format,
    title: String(b.title == null ? "" : b.title).slice(0, 120),
    fileName: String(b.fileName == null ? "" : b.fileName),
    tables: b.tables
  };
}

function safeFileName(name, format) {
  var base = String(name == null ? "" : name).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 80);
  return (base || "truck-stats") + "." + format;
}

function csvField_(v) {
  if (v === null || v === undefined) return "";
  var s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// One table as CSV: a BOM so Excel reads UTF-8, CRLF line ends, header first.
function toCsv(table) {
  var lines = [table.columns.map(function (c) { return csvField_(c.label); }).join(",")];
  table.rows.forEach(function (r) { lines.push(r.map(csvField_).join(",")); });
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

function numberFormatFor(type) {
  return { money: "$#,##0.00", miles: "#,##0", number: "#,##0", percent: "0%", date: "yyyy-mm-dd" }[type] || "@";
}

// ===== auth.js =====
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

// ===== handler.js =====
// One request from the page -> { response, userWrite }. Pure: every outside
// thing (token, clock, sheets, HMAC) comes in through env, so it runs in tests.
// Order matters: nobody gets near the data sheet before passing the access check.

function reply_(response, userWrite) {
  return { response: response, userWrite: userWrite };
}

function handleRequest(body, env) {
  var initData = body && typeof body.initData === "string" ? body.initData : "";
  if (!env.botToken) return reply_({ status: "error", code: "NO_TOKEN" }, null);

  var check = verifyInitData(initData, env.botToken, env.nowSec, env.hmac);
  if (!check.ok) return reply_({ status: "error", code: "BAD_INITDATA" }, null);

  var user = check.user;
  var name = [user.first_name, user.last_name].filter(function (s) { return s; }).join(" ").trim();
  var notApproved = { status: "not_approved", name: name, contact: env.settings.contact || "" };
  var access = decideAccess(env.usersRows, user.id);
  if (access.kind === "new") {
    return reply_(notApproved, {
      kind: "append",
      row: [String(user.id), safeCellText(name), safeCellText(user.username || ""), false, env.nowISO, ""]
    });
  }
  if (access.kind !== "approved") return reply_(notApproved, null);

  var touch = { kind: "touch", rowIndex: access.rowIndex };
  var canEdit = access.canEdit === true;
  if (!env.settings.dataSheetId) return reply_({ status: "error", code: "NO_DATA_SHEET" }, touch);

  var action = body && body.action;
  if (action === "edit") return reply_(handleEdit_(body, env, user, name, canEdit), touch);
  if (action === "export") return reply_(handleExport_(body, env, user), touch);
  return reply_(datasetReply_(env, canEdit), touch);
}

// The full dataset for an approved person, or the reason it can't be read.
function datasetReply_(env, canEdit) {
  var tabs;
  try {
    tabs = env.readDataTabs();
  } catch (e) {
    return { status: "error", code: "DATA_SHEET_UNREACHABLE" };
  }
  var ds = buildDataset(tabs, {
    todayISO: env.todayISO,
    defaultFeePct: env.settings.defaultFeePct,
    truckFees: env.truckFees,
    ignoreTabs: env.settings.ignoreTabs
  });
  return {
    status: "ok",
    generatedAt: env.nowISO,
    settings: { targetRpm: env.settings.targetRpm, contact: env.settings.contact || "" },
    me: { canEdit: canEdit },
    trucks: ds.trucks,
    weeks: ds.weeks,
    loads: ds.loads,
    blocks: ds.blocks,
    warnings: ds.warnings
  };
}

// Change, add or delete a load. Only people with Can edit; values are checked
// here and the sheet write itself (env.applyEdit) re-checks the row under a lock.
function handleEdit_(body, env, user, name, canEdit) {
  if (!canEdit) return { status: "error", code: "NOT_ALLOWED" };
  if (EDIT_OPS.indexOf(body.op) < 0) return { status: "error", code: "BAD_VALUES", message: "Unknown change" };
  var values = null;
  if (body.op !== "delete") {
    var checked = validateValues(body.values);
    if (!checked.ok) return { status: "error", code: "BAD_VALUES", message: checked.message };
    values = checked.values;
  }
  var result = env.applyEdit({
    op: body.op,
    ref: body.ref || null,
    block: body.block || null,
    expected: body.expected || null,
    values: values,
    user: { id: user.id, name: name }
  });
  if (!result || result.error) return { status: "error", code: (result && result.error) || "SERVER_ERROR" };
  var fresh = datasetReply_(env, canEdit);
  if (fresh.status === "ok") fresh.saved = true;
  return fresh;
}

// Download: the page sends the tables; the file only ever goes to the asker's own chat.
function handleExport_(body, env, user) {
  var job = validateExport(body);
  if (!job.ok) return { status: "error", code: job.code };
  if (!env.rateLimit(user.id)) return { status: "error", code: "TOO_MANY" };
  var result = env.sendExport({
    format: job.format,
    title: job.title,
    fileName: safeFileName(job.fileName, job.format),
    tables: job.tables,
    chatId: user.id
  });
  if (!result || result.error) return { status: "error", code: (result && result.error) || "EXPORT_FAILED" };
  return { status: "sent" };
}

// ===== main.js =====
// Apps Script only: the web app endpoint, the "Mini App" menu, and sheet I/O.
// Everything that decides something lives in the pure files above.

var TAB_USERS = "App Users";
var TAB_SETTINGS = "App Settings";
var TAB_TRUCKS = "Trucks";
var TAB_CHANGELOG = "Change log";
var USERS_HEADER = ["Telegram ID", "Name", "Username", "Approved", "First seen", "Last seen", "Can edit"];
var CHANGELOG_HEADER = ["Time", "Telegram ID", "Name", "Action", "Tab", "Row", "Truck", "Week", "Before", "After"];
var SETTINGS_HEADER = ["Setting", "Value"];
var TRUCKS_HEADER = ["Truck #", "Driver", "Fee %"];
var BOT_TOKEN_KEY = "BOT_TOKEN";
var MAX_WARNINGS_SHOWN = 20;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Mini App")
    .addItem("Set up app tabs", "setupTabs")
    .addItem("Set bot token", "setBotToken")
    .addItem("Check my sheet", "checkMySheet")
    .addToUi();
}

// ---------- web app ----------

function doPost(e) {
  var response;
  try {
    var body = {};
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    } catch (parseError) {
      body = {};
    }
    var ss = SpreadsheetApp.getActive();
    var usersSheet = ss.getSheetByName(TAB_USERS);
    var settings = readSettings(displayRows_(ss.getSheetByName(TAB_SETTINGS)));
    var now = new Date();
    var env = {
      botToken: PropertiesService.getScriptProperties().getProperty(BOT_TOKEN_KEY) || "",
      nowSec: Math.floor(now.getTime() / 1000),
      nowISO: now.toISOString(),
      todayISO: Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd"),
      hmac: appsScriptHmac,
      usersRows: userRows_(usersSheet),
      settings: settings,
      truckFees: readTruckFees(displayRows_(ss.getSheetByName(TAB_TRUCKS))),
      readDataTabs: function () { return readDataTabs_(settings.dataSheetId); },
      applyEdit: function (req) { return applyEdit_(req, settings.dataSheetId, now); },
      rateLimit: rateLimit_,
      sendExport: function (job) { return sendExport_(job, env.botToken); }
    };
    var result = handleRequest(body, env);
    if (result.userWrite && usersSheet) {
      applyUserWrite_(usersSheet, result.userWrite, Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm"));
    }
    response = result.response;
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    response = { status: "error", code: "SERVER_ERROR" };
  }
  return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(ContentService.MimeType.JSON);
}

function displayRows_(sheet) {
  return sheet ? sheet.getDataRange().getDisplayValues() : [];
}

// App Users rows without the header; Approved comes back as true/false.
function userRows_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, USERS_HEADER.length).getValues();
}

function applyUserWrite_(sheet, write, stamp) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    if (write.kind === "append") {
      // Re-check under the lock: two first opens at once must not add two rows.
      if (decideAccess(userRows_(sheet), write.row[0], Infinity).kind !== "new") return;
      var row = write.row.slice(); // column A is formatted as text by setupTabs, so the ID stays exact
      row[4] = stamp;
      row[6] = false; // Can edit
      sheet.appendRow(row);
      sheet.getRange(sheet.getLastRow(), 4).insertCheckboxes();
      sheet.getRange(sheet.getLastRow(), 7).insertCheckboxes();
    } else if (write.kind === "touch") {
      sheet.getRange(write.rowIndex + 2, 6).setValue(stamp);
    }
  } finally {
    lock.releaseLock();
  }
}

// Writes one change into the friend's sheet: only the seven typed-in cells of a
// load row that planEdit just confirmed, under the script lock, then logs it.
function applyEdit_(req, sheetId, now) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { error: "LOCKED" };
  try {
    var tabName = String((req.op === "add" ? req.block && req.block.tab : req.ref && req.ref.tab) || "");
    var sheet = SpreadsheetApp.openById(sheetId).getSheetByName(tabName);
    if (!sheet) return { error: "NOT_A_LOAD_ROW" };
    var plan = planEdit(sheet.getDataRange().getDisplayValues(), req);
    if (plan.error) return plan;
    var after = req.op === "delete" ? null : valuesToCells(req.values);
    var numbers = req.op === "delete" ? [] : [req.values.dh, req.values.loaded, req.values.rate];
    LOAD_CELL_OFFSETS.forEach(function (offset, i) {
      var cell = sheet.getRange(plan.row, plan.col + offset);
      if (req.op === "delete") cell.setValue("");
      else if (i >= 4) cell.setValue(numbers[i - 4] === null ? "" : numbers[i - 4]);
      else cell.setValue(cellWriteValue(after[i], cell.getNumberFormat() === "@"));
    });
    SpreadsheetApp.flush();
    var log = ensureTab_(SpreadsheetApp.getActive(), TAB_CHANGELOG, CHANGELOG_HEADER);
    var stamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
    log.appendRow(changeLogRow(stamp, req.user, req.op, tabName, plan.row, plan.truck, plan.weekLabel, plan.before, after));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ---------- downloads ----------

// At most one download per person every 10 seconds.
function rateLimit_(userId) {
  var cache = CacheService.getScriptCache();
  var key = "export:" + userId;
  if (cache.get(key)) return false;
  cache.put(key, "1", 10);
  return true;
}

// Builds the file and sends it with the bot to the person's own chat.
function sendExport_(job, botToken) {
  try {
    var blob = job.format === "csv"
      ? Utilities.newBlob(toCsv(job.tables[0]), "text/csv", job.fileName)
      : spreadsheetFile_(job);
    var res = UrlFetchApp.fetch("https://api.telegram.org/bot" + botToken + "/sendDocument", {
      method: "post",
      payload: { chat_id: String(job.chatId), caption: job.title, document: blob },
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    if (code === 200) return { ok: true };
    var text = res.getContentText();
    if (code === 403 || /chat not found/i.test(text)) return { error: "BOT_CANT_MESSAGE" };
    console.error("sendDocument failed: " + code + " " + text);
    return { error: "EXPORT_FAILED" };
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return { error: "EXPORT_FAILED" };
  }
}

// xlsx / pdf: a temporary spreadsheet in the owner's Drive, exported by Google,
// then moved to the trash even if something failed.
function spreadsheetFile_(job) {
  var book = SpreadsheetApp.create(job.fileName);
  var id = book.getId();
  try {
    job.tables.forEach(function (table, i) {
      var sheet = i === 0 ? book.getSheets()[0].setName(table.name) : book.insertSheet(table.name);
      var width = table.columns.length;
      var top = 1;
      if (i === 0) {
        sheet.getRange(1, 1).setValue(job.title).setFontWeight("bold");
        top = 2;
      }
      // New sheets are 1000 × 26: grow them first, or bigger tables throw.
      var needRows = top + table.rows.length;
      if (sheet.getMaxRows() < needRows) sheet.insertRowsAfter(sheet.getMaxRows(), needRows - sheet.getMaxRows());
      if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
      if (table.rows.length) {
        // Formats first, so text like "6 - 7" stays text and ISO dates become dates.
        table.columns.forEach(function (c, j) {
          sheet.getRange(top + 1, j + 1, table.rows.length, 1).setNumberFormat(numberFormatFor(c.type));
        });
      }
      var values = [table.columns.map(function (c) { return c.label; })].concat(table.rows.map(function (r) {
        return r.map(function (v) { return v === null ? "" : v; });
      }));
      sheet.getRange(top, 1, values.length, width).setValues(values);
      sheet.getRange(top, 1, 1, width).setFontWeight("bold");
      sheet.setFrozenRows(top);
      sheet.autoResizeColumns(1, width);
    });
    SpreadsheetApp.flush();
    var params = job.format === "pdf"
      ? "format=pdf&size=letter&portrait=false&fitw=true&gridlines=false&sheetnames=true&printtitle=false&pagenum=CENTER&fzr=true"
      : "format=xlsx";
    var res = UrlFetchApp.fetch("https://docs.google.com/spreadsheets/d/" + id + "/export?" + params, {
      headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) throw new Error("Google export failed: " + res.getResponseCode());
    return res.getBlob().setName(job.fileName);
  } finally {
    DriveApp.getFileById(id).setTrashed(true);
  }
}

// The friend's spreadsheet is opened and read here; the only writes are in applyEdit_.
function readDataTabs_(sheetId) {
  return SpreadsheetApp.openById(sheetId).getSheets().map(function (sheet) {
    return { name: sheet.getName(), grid: sheet.getDataRange().getDisplayValues() };
  });
}

// ---------- Telegram signature: Apps Script HMAC adapter ----------

function appsScriptHmac(keyBytes, message) {
  var key = keyBytes.map(function (b) { return b > 127 ? b - 256 : b; });
  var sig = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, Utilities.newBlob(message).getBytes(), key);
  var out = [];
  for (var i = 0; i < sig.length; i++) out.push(sig[i] & 255);
  return out;
}

function selfTestHmac() {
  return bytesToHex(appsScriptHmac(asciiBytes_("key"), "The quick brown fox jumps over the lazy dog")) ===
    "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8";
}

// ---------- menu actions ----------

function ensureTab_(ss, name, header) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Older App Users tabs have 6 columns: add "Can edit" and give each existing person
// an unticked checkbox, without touching boxes that are already there.
function addCanEditColumn_(users) {
  var header = users.getRange(1, 7);
  if (!header.getValue()) header.setValue("Can edit").setFontWeight("bold");
  for (var r = 2; r <= users.getLastRow(); r++) {
    if (!users.getRange(r, 1).getValue()) continue;
    var cell = users.getRange(r, 7);
    if (!cell.getDataValidation()) cell.insertCheckboxes();
  }
}

function setupTabs() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName(TAB_SETTINGS)) {
    var settings = ensureTab_(ss, TAB_SETTINGS, SETTINGS_HEADER);
    settings.getRange(2, 2, SETTINGS_ROWS.length, 1).setNumberFormat("@");
    settings.getRange(2, 1, SETTINGS_ROWS.length, 2).setValues(SETTINGS_ROWS);
    settings.setColumnWidth(1, 220);
    settings.setColumnWidth(2, 420);
  }
  var users = ensureTab_(ss, TAB_USERS, USERS_HEADER);
  users.getRange("A:A").setNumberFormat("@");
  addCanEditColumn_(users);
  var trucks = ensureTab_(ss, TAB_TRUCKS, TRUCKS_HEADER);
  trucks.getRange("A:C").setNumberFormat("@");
  ensureTab_(ss, TAB_CHANGELOG, CHANGELOG_HEADER);
  SpreadsheetApp.getUi().alert(
    "App tabs are ready.\n\nNext: paste your friend's sheet link into App Settings → \"Data sheet link\", " +
    "then use Mini App → Set bot token.");
}

function setBotToken() {
  var ui = SpreadsheetApp.getUi();
  var answer = ui.prompt("Set bot token", "Paste the token @BotFather gave you:", ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  var token = answer.getResponseText().trim();
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
    ui.alert("That doesn't look like a bot token. It should look like 123456789:AAH... (numbers, a colon, then letters).");
    return;
  }
  PropertiesService.getScriptProperties().setProperty(BOT_TOKEN_KEY, token);
  ui.alert("Bot token saved. It is stored inside this script only.");
}

function checkMySheet() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var settingsSheet = ss.getSheetByName(TAB_SETTINGS);
  if (!settingsSheet) {
    ui.alert("Run Mini App → Set up app tabs first.");
    return;
  }
  var settings = readSettings(displayRows_(settingsSheet));
  if (!settings.dataSheetId) {
    ui.alert("Paste your friend's sheet link into App Settings → \"Data sheet link\" first.");
    return;
  }
  var tabs;
  try {
    tabs = readDataTabs_(settings.dataSheetId);
  } catch (e) {
    ui.alert("The data sheet can't be opened — check access.\n\n" + e.message);
    return;
  }
  var trucksSheet = ensureTab_(ss, TAB_TRUCKS, TRUCKS_HEADER);
  var todayISO = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  var ds = buildDataset(tabs, {
    todayISO: todayISO,
    defaultFeePct: settings.defaultFeePct,
    truckFees: readTruckFees(displayRows_(trucksSheet)),
    ignoreTabs: settings.ignoreTabs
  });
  var added = newTruckRows(displayRows_(trucksSheet), ds.trucks);
  if (added.length) {
    trucksSheet.getRange(trucksSheet.getLastRow() + 1, 1, added.length, 3).setNumberFormat("@").setValues(added);
  }
  ui.alert("Check my sheet", checkReport_(tabs, settings, ds, added.length), ui.ButtonSet.OK);
}

function checkReport_(tabs, settings, ds, addedCount) {
  var ignore = settings.ignoreTabs.map(function (s) { return s.toLowerCase(); });
  var read = [];
  var skipped = [];
  tabs.forEach(function (t) { (ignore.indexOf(t.name.trim().toLowerCase()) >= 0 ? skipped : read).push(t.name); });
  var lines = [
    "Trucks: " + ds.trucks.length + " (" + ds.trucks.map(function (t) { return t.id + " · " + t.driver; }).join(", ") + ")",
    "Weeks: " + ds.weeks.length + (ds.weeks.length
      ? " (first: " + ds.weeks[0].label + ", last: " + ds.weeks[ds.weeks.length - 1].label + ")" : ""),
    "Loads: " + ds.loads.length,
    "Tabs read: " + (read.join(", ") || "none"),
    "Tabs skipped: " + (skipped.join(", ") || "none"),
    "New trucks added to the Trucks tab: " + addedCount,
    "Bot token: " + (PropertiesService.getScriptProperties().getProperty(BOT_TOKEN_KEY) ? "set" : "NOT SET"),
    "Telegram check: " + (selfTestHmac() ? "OK" : "FAILED")
  ];
  if (ds.warnings.length) {
    lines.push("", "Problems found (" + ds.warnings.length + "):");
    ds.warnings.slice(0, MAX_WARNINGS_SHOWN).forEach(function (w) { lines.push("• " + w); });
    if (ds.warnings.length > MAX_WARNINGS_SHOWN) lines.push("…and " + (ds.warnings.length - MAX_WARNINGS_SHOWN) + " more");
  } else {
    lines.push("", "No problems found.");
  }
  return lines.join("\n");
}
