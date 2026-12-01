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
