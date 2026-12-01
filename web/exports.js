// Builds the tables a download contains, from the dataset the page already has,
// using the same Stats math as the screens. The script only formats and sends them.
// Numbers stay raw (no "$"); a missing value is null.
var Exports = (function () {
  var LOAD_COLUMNS = [
    ["Week", "text"], ["Truck", "text"], ["Driver", "text"], ["Broker", "text"], ["Load #", "text"],
    ["Dates", "text"], ["Delivered", "date"], ["Lane", "text"], ["DH", "miles"], ["Loaded", "miles"],
    ["Total miles", "miles"], ["Rate", "money"], ["RPM", "money"], ["Loaded RPM", "money"], ["Fee", "money"]
  ];
  var SUMMARY_COLUMNS = [
    ["Loads", "number"], ["Gross", "money"], ["Miles", "miles"], ["DH", "miles"], ["Loaded miles", "miles"],
    ["RPM", "money"], ["Loaded RPM", "money"], ["Deadhead %", "percent"], ["Fee", "money"]
  ];
  var GROUP_COLUMNS = [
    ["Loads", "number"], ["Gross", "money"], ["Miles", "miles"], ["RPM", "money"], ["Loaded RPM", "money"], ["Last used", "date"]
  ];

  function columns(list) {
    return list.map(function (c) { return { label: c[0], type: c[1] }; });
  }

  function num(v) {
    return typeof v === "number" && isFinite(v) ? v : null;
  }

  function weekText(week) {
    return week ? Fmt.weekRange(week.start, week.end, week.label) : "";
  }

  function driverOf(ds, truckId) {
    var t = ds.trucks.filter(function (x) { return x.id === truckId; })[0];
    return t ? t.driver : "";
  }

  function summaryCells(s) {
    var hasMoney = s.loads > s.missingRate;
    return [s.loads, hasMoney ? s.gross : null, hasMoney ? s.miles : null, hasMoney ? s.dh : null,
      hasMoney ? s.loadedMiles : null, num(s.rpm), num(s.loadedRpm), num(s.deadheadPct), hasMoney ? s.fee : null];
  }

  function loadRow(ds, weeks, fees, l) {
    var hasRate = l.rate !== null && l.rate !== undefined;
    var s = Stats.summarize([l], fees);
    var noMiles = (l.dh === null || l.dh === undefined) && (l.loaded === null || l.loaded === undefined);
    return [
      weekText(weeks[l.weekKey]), l.truck, l.driver || driverOf(ds, l.truck), l.broker, l.loadNo, l.dates,
      l.delivered || null, Stats.laneName(l), num(l.dh), num(l.loaded),
      noMiles ? null : (l.dh || 0) + (l.loaded || 0),
      hasRate ? l.rate : null, hasRate ? num(s.rpm) : null, hasRate ? num(s.loadedRpm) : null, hasRate ? s.fee : null
    ];
  }

  function loadsTable(ds, loads) {
    var weeks = Stats.weekMap(ds);
    var fees = Stats.feeMap(ds);
    return { name: "Loads", columns: columns(LOAD_COLUMNS), rows: loads.map(function (l) { return loadRow(ds, weeks, fees, l); }) };
  }

  function weeksTable(ds, truckFilter) {
    var fees = Stats.feeMap(ds);
    var rows = [];
    ds.weeks.forEach(function (w) {
      ds.trucks.forEach(function (t) {
        if (truckFilter && t.id !== truckFilter) return;
        var loads = Stats.loadsFor(ds, { weekKey: w.key, truck: t.id });
        if (!loads.length) return;
        rows.push([weekText(w), t.id, loads[0].driver || t.driver].concat(summaryCells(Stats.summarize(loads, fees))));
      });
    });
    return { name: "Weeks", columns: columns([["Week", "text"], ["Truck", "text"], ["Driver", "text"]].concat(SUMMARY_COLUMNS)), rows: rows };
  }

  function monthsTable(ds, truckFilter) {
    var rows = [];
    Stats.months(ds).forEach(function (m) {
      var label = Fmt.monthName(m.month);
      if (!truckFilter) rows.push([label, "All trucks", ""].concat(summaryCells(m.total)));
      m.byTruck.forEach(function (b) {
        if (truckFilter && b.truck !== truckFilter) return;
        rows.push([label, b.truck, driverOf(ds, b.truck)].concat(summaryCells(b.summary)));
      });
    });
    return { name: "Months", columns: columns([["Month", "text"], ["Truck", "text"], ["Driver", "text"]].concat(SUMMARY_COLUMNS)), rows: rows };
  }

  function groupTable(ds, kind) {
    var name = kind === "broker" ? "Brokers" : "Lanes";
    var rows = Stats.groupBy(ds, kind).map(function (g) {
      var s = g.summary;
      var hasMoney = s.loads > s.missingRate;
      return [g.name, s.loads, hasMoney ? s.gross : null, hasMoney ? s.miles : null, num(s.rpm), num(s.loadedRpm), g.lastUsed || null];
    });
    return { name: name, columns: columns([[kind === "broker" ? "Broker" : "Lane", "text"]].concat(GROUP_COLUMNS)), rows: rows };
  }

  // scope: {kind:"all"} | {kind:"week", weekKey} | {kind:"truck", truck} | {kind:"search", query}
  function tables(ds, scope) {
    var today = Exports.today();
    var head = "Truck Stats — ";
    var tail = " — generated " + today;
    if (scope.kind === "week") {
      var week = Stats.weekMap(ds)[scope.weekKey];
      return {
        title: head + "Week " + weekText(week) + tail,
        fileName: "truck-stats-week-" + scope.weekKey + "-" + today,
        tables: [loadsTable(ds, Stats.loadsFor(ds, { weekKey: scope.weekKey }))]
      };
    }
    if (scope.kind === "truck") {
      return {
        title: head + "Truck " + Stats.truckLabel(ds, scope.truck) + tail,
        fileName: "truck-stats-truck-" + scope.truck + "-" + today,
        tables: [loadsTable(ds, Stats.loadsFor(ds, { truck: scope.truck })), weeksTable(ds, scope.truck), monthsTable(ds, scope.truck)]
      };
    }
    if (scope.kind === "search") {
      var q = String(scope.query || "").trim();
      return {
        title: head + 'Search "' + q + '"' + tail,
        fileName: "truck-stats-search-" + today,
        tables: [loadsTable(ds, Stats.search(ds, q))]
      };
    }
    return {
      title: head + "Everything" + tail,
      fileName: "truck-stats-everything-" + today,
      tables: [loadsTable(ds, ds.loads), weeksTable(ds), monthsTable(ds), groupTable(ds, "broker"), groupTable(ds, "lane")]
    };
  }

  var api = { tables: tables };
  api.today = function () { return new Date().toISOString().slice(0, 10); };
  return api;
})();
