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
