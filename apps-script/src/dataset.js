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
