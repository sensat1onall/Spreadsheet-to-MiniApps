// All the numbers the screens show, computed from the dataset the script returns.
// RPM = gross ÷ (DH + loaded); loaded RPM = gross ÷ loaded. A load with no rate
// yet counts as a load but stays out of money and miles.
var Stats = (function () {
  function feeMap(ds) {
    var map = {};
    ds.trucks.forEach(function (t) { map[t.id] = t.feePct; });
    return map;
  }

  function summarize(loads, feeByTruck) {
    var s = { gross: 0, miles: 0, dh: 0, loadedMiles: 0, loads: 0, missingRate: 0,
              rpm: null, loadedRpm: null, deadheadPct: null, fee: 0 };
    loads.forEach(function (l) {
      s.loads++;
      if (l.rate === null || l.rate === undefined) {
        s.missingRate++;
        return;
      }
      var dh = l.dh || 0;
      var loaded = l.loaded || 0;
      s.gross += l.rate;
      s.dh += dh;
      s.loadedMiles += loaded;
      s.miles += dh + loaded;
      var pct = feeByTruck ? feeByTruck[l.truck] : 0;
      if (pct) s.fee += (l.rate * pct) / 100;
    });
    if (s.miles > 0) {
      s.rpm = s.gross / s.miles;
      s.deadheadPct = s.dh / s.miles;
    }
    if (s.loadedMiles > 0) s.loadedRpm = s.gross / s.loadedMiles;
    return s;
  }

  function weeksDesc(ds) {
    return ds.weeks.slice().sort(function (a, b) { return b.order - a.order; });
  }

  function weekMap(ds) {
    var map = {};
    ds.weeks.forEach(function (w) { map[w.key] = w; });
    return map;
  }

  function loadsFor(ds, filter) {
    return ds.loads.filter(function (l) {
      return (!filter.weekKey || l.weekKey === filter.weekKey) &&
        (!filter.truck || l.truck === filter.truck) &&
        (!filter.month || l.month === filter.month);
    });
  }

  function months(ds) {
    var fees = feeMap(ds);
    var keys = {};
    ds.loads.forEach(function (l) { if (l.month) keys[l.month] = true; });
    return Object.keys(keys).sort().reverse().map(function (month) {
      var inMonth = loadsFor(ds, { month: month });
      var byTruck = ds.trucks
        .filter(function (t) { return inMonth.some(function (l) { return l.truck === t.id; }); })
        .map(function (t) {
          return { truck: t.id, summary: summarize(inMonth.filter(function (l) { return l.truck === t.id; }), fees) };
        });
      return { month: month, total: summarize(inMonth, fees), byTruck: byTruck };
    });
  }

  function laneName(load) {
    return load.lane.join(" → ");
  }

  // kind: "broker" | "lane". Sorted by gross, highest first.
  function groupBy(ds, kind) {
    var fees = feeMap(ds);
    var weeks = weekMap(ds);
    var groups = {};
    ds.loads.forEach(function (l) {
      var name = (kind === "broker" ? l.broker : laneName(l)) || "—";
      if (!groups[name]) groups[name] = { name: name, loads: [], lastUsed: null };
      var g = groups[name];
      g.loads.push(l);
      var week = weeks[l.weekKey];
      var used = l.delivered || (week && week.start) || null;
      if (used && (!g.lastUsed || used > g.lastUsed)) g.lastUsed = used;
    });
    return Object.keys(groups)
      .map(function (name) {
        var g = groups[name];
        return { name: name, summary: summarize(g.loads, fees), lastUsed: g.lastUsed };
      })
      .sort(function (a, b) { return b.summary.gross - a.summary.gross; });
  }

  function search(ds, query) {
    var q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    var drivers = {};
    ds.trucks.forEach(function (t) { drivers[t.id] = t.driver; });
    var weeks = weekMap(ds);
    return ds.loads
      .filter(function (l) {
        // A load's own week names its driver; older data without one falls back to the truck's driver.
        return [l.loadNo, l.broker, laneName(l), l.lane.join(" - "), l.truck, l.driver || drivers[l.truck] || ""]
          .some(function (field) { return String(field).toLowerCase().indexOf(q) >= 0; });
      })
      .sort(function (a, b) {
        var wa = weeks[a.weekKey];
        var wb = weeks[b.weekKey];
        return (wb ? wb.order : 0) - (wa ? wa.order : 0);
      });
  }

  // Compare in whole cents, so an RPM shown as "$2.50" never reads as below a $2.50 target.
  function meetsTarget(rpm, target) {
    if (typeof rpm !== "number" || !isFinite(rpm)) return false;
    return Math.round(rpm * 100) >= Math.round(target * 100);
  }

  function truckLabel(ds, id) {
    var truck = ds.trucks.filter(function (t) { return t.id === id; })[0];
    return truck && truck.driver ? id + " · " + truck.driver : id;
  }

  return {
    feeMap: feeMap, summarize: summarize, weeksDesc: weeksDesc, weekMap: weekMap, loadsFor: loadsFor,
    months: months, groupBy: groupBy, search: search, truckLabel: truckLabel, laneName: laneName, meetsTarget: meetsTarget
  };
})();
