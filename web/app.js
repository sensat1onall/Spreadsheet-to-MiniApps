// Screens and navigation. Every number comes from Stats, every string goes
// through Fmt.esc before it touches the page.
(function () {
  var ERROR_TEXT = {
    NO_TOKEN: "The app isn't set up yet (bot token missing).",
    NO_DATA_SHEET: "The data sheet link is missing in App Settings.",
    BAD_INITDATA: "Couldn't confirm your Telegram account. Close and reopen the app.",
    DATA_SHEET_UNREACHABLE: "The data sheet can't be opened — check access",
    NO_API_URL: "The app's address isn't set yet (config.js).",
    SERVER_ERROR: "Something went wrong on the server. Try again in a minute."
  };
  var NETWORK_TEXT = "Couldn't load — check your connection.";
  var MAX_RESULTS = 100;
  var FORMATS = [["xlsx", "Excel (.xlsx)"], ["pdf", "PDF"], ["csv", "CSV"]];
  var FIELDS = [
    ["broker", "Broker", "text"], ["loadNo", "Load #", "text"], ["dates", "Dates (like 6 - 7)", "text"],
    ["lane", "Lane (like TX - GA)", "text"], ["dh", "DH (miles)", "decimal"], ["loaded", "Loaded (miles)", "decimal"],
    ["rate", "Rate ($)", "decimal"]
  ];

  var tg = Api.telegram();
  var inTelegram = !!(tg && tg.initData);
  var esc = Fmt.esc;
  var el = {
    view: document.getElementById("view"),
    tabbar: document.getElementById("tabbar"),
    back: document.getElementById("back"),
    title: document.getElementById("title"),
    download: document.getElementById("download"),
    toast: document.getElementById("toast")
  };
  var state = { data: null, tab: "week", weekKey: null, stack: [], statsMode: "months", sort: "gross", query: "" };
  var toastTimer = null;

  // ---------- small helpers ----------

  function fees() { return Stats.feeMap(state.data); }

  function canEdit() { return !!(state.data && state.data.me && state.data.me.canEdit); }

  function targetRpm() {
    var s = state.data && state.data.settings;
    return s && typeof s.targetRpm === "number" ? s.targetRpm : 2.5;
  }

  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  function rpmHtml(value) {
    if (typeof value !== "number" || !isFinite(value)) return "—";
    var good = Stats.meetsTarget(value, targetRpm());
    return '<span class="rpm"><i class="dot ' + (good ? "good" : "bad") + '" title="' +
      (good ? "at or above" : "below") + ' target RPM"></i>' + esc(Fmt.rpm(value)) + "</span>";
  }

  function bothRpm(s) { return rpmHtml(s.rpm) + " / " + esc(Fmt.rpm(s.loadedRpm)); }

  function missingNote(s) {
    return s.missingRate ? ' · <span class="warn">' + plural(s.missingRate, "load") + " without rate</span>" : "";
  }

  function summaryCard(s, prefix) {
    return '<div class="card"><div class="big">' + esc(prefix || "") + esc(Fmt.money(s.gross)) + " · " +
      esc(Fmt.miles(s.miles)) + " mi · " + plural(s.loads, "load") + "</div>" +
      '<div class="small">RPM ' + rpmHtml(s.rpm) + " · loaded " + esc(Fmt.rpm(s.loadedRpm)) +
      " · deadhead " + esc(Fmt.pct(s.deadheadPct)) + " · fee " + esc(Fmt.cents(s.fee)) + missingNote(s) + "</div></div>";
  }

  function keyLine() {
    return '<p class="key"><i class="dot good"></i>RPM at or above ' + esc(Fmt.rpm(targetRpm())) +
      ' &nbsp; <i class="dot bad"></i>below</p>';
  }

  function weekLabel(w) { return Fmt.weekRange(w.start, w.end, w.label); }

  function driverOf(l) {
    if (l.driver) return l.driver;
    var t = state.data.trucks.filter(function (x) { return x.id === l.truck; })[0];
    return t ? t.driver : "";
  }

  function truckAndDriver(l) {
    var d = driverOf(l);
    return d ? l.truck + " · " + d : l.truck;
  }

  function blocksOf(filter) {
    return (state.data.blocks || []).filter(function (b) {
      return (!filter.truck || b.truck === filter.truck) && (!filter.weekKey || b.weekKey === filter.weekKey);
    });
  }

  function switcher(label, index, count) {
    // index 0 = newest. "◀" goes to an older week.
    return '<div class="switcher"><button data-action="shift-week" data-dir="1" aria-label="Older week"' +
      (index >= count - 1 ? " disabled" : "") + ">◀</button>" +
      '<div class="label">' + esc(label) + "</div>" +
      '<button data-action="shift-week" data-dir="-1" aria-label="Newer week"' + (index <= 0 ? " disabled" : "") + ">▶</button></div>";
  }

  function indexOfKey(weeks, key) {
    for (var i = 0; i < weeks.length; i++) if (weeks[i].key === key) return i;
    return 0;
  }

  // Weeks where a truck has a block (even an empty one) or loads.
  function truckWeeks(truck) {
    var ds = state.data;
    return Stats.weeksDesc(ds).filter(function (w) {
      return blocksOf({ truck: truck, weekKey: w.key }).length > 0 ||
        ds.loads.some(function (l) { return l.weekKey === w.key && l.truck === truck; });
    });
  }

  function milesText(l) {
    return (l.dh === null || l.dh === undefined ? "—" : Fmt.miles(l.dh)) + "+" +
      (l.loaded === null || l.loaded === undefined ? "—" : Fmt.miles(l.loaded)) + " mi";
  }

  function loadRow(l, context) {
    var s = Stats.summarize([l], fees());
    var amount = l.rate === null || l.rate === undefined
      ? '<span class="warn">rate missing</span>' : esc(Fmt.money(l.rate));
    var parts = [];
    if (context) parts.push(esc(context));
    if (l.dates) parts.push(esc(l.dates.replace(/\s*-\s*/g, "–")));
    if (l.lane.length) parts.push(esc(Stats.laneName(l)));
    parts.push(esc(milesText(l)));
    if (l.rate !== null && l.rate !== undefined) parts.push(bothRpm(s));
    return '<li><button class="row" data-action="open-load" data-index="' + state.data.loads.indexOf(l) + '">' +
      '<div class="row-top"><span class="row-title">' + esc(l.broker || "—") +
      (l.loadNo ? ' <span class="muted">#' + esc(l.loadNo) + "</span>" : "") + "</span>" +
      '<span class="amount">' + amount + "</span></div>" +
      '<div class="row-sub">' + parts.join(" · ") + "</div></button></li>";
  }

  function truckRow(truckId, weekKey, s, prefix, driver) {
    var label = driver ? truckId + " · " + driver : Stats.truckLabel(state.data, truckId);
    var sub = s.loads
      ? esc(Fmt.money(s.gross)) + " · " + esc(Fmt.miles(s.miles)) + " mi · " + bothRpm(s) + missingNote(s)
      : "No loads yet";
    return '<li><button class="row" data-action="open-truck" data-truck="' + esc(truckId) + '" data-week="' + esc(weekKey) + '">' +
      '<div class="row-top"><span class="row-title">' + esc(label) + "</span></div>" +
      '<div class="row-sub">' + (prefix ? esc(prefix) + " · " : "") + sub + "</div></button></li>";
  }

  function weekBars(weeks, loadsOf) {
    var f = fees();
    return Charts.bars(weeks.map(function (w) {
      var s = Stats.summarize(loadsOf(w), f);
      return {
        label: w.start ? Fmt.shortDate(w.start) : w.label,
        sub: Fmt.rpm(s.rpm),
        value: s.gross,
        tip: weekLabel(w) + ": " + Fmt.money(s.gross) + " · RPM " + Fmt.rpm(s.rpm) + " / " + Fmt.rpm(s.loadedRpm)
      };
    }), { title: "Gross per week (RPM below)" });
  }

  function empty(text) { return '<p class="hint">' + esc(text) + "</p>"; }

  // ---------- screens ----------

  function weekScreen() {
    var ds = state.data;
    var weeks = Stats.weeksDesc(ds);
    if (!weeks.length) return empty("No weeks found in the sheet yet.");
    var i = indexOfKey(weeks, state.weekKey);
    var week = weeks[i];
    state.weekKey = week.key;
    var loads = Stats.loadsFor(ds, { weekKey: week.key });
    var f = fees();
    var blockDrivers = {};
    blocksOf({ weekKey: week.key }).forEach(function (b) { blockDrivers[b.truck] = b.driver; });
    var rows = ds.trucks
      .filter(function (t) { return blockDrivers[t.id] !== undefined || loads.some(function (l) { return l.truck === t.id; }); })
      .map(function (t) {
        var mine = loads.filter(function (l) { return l.truck === t.id; });
        var driver = blockDrivers[t.id] !== undefined ? blockDrivers[t.id] : mine.length ? driverOf(mine[0]) : t.driver;
        return truckRow(t.id, week.key, Stats.summarize(mine, f), "", driver);
      });
    return switcher(weekLabel(week), i, weeks.length) +
      summaryCard(Stats.summarize(loads, f), "Fleet: ") +
      '<ul class="list">' + rows.join("") + "</ul>" + keyLine();
  }

  function trucksScreen() {
    var ds = state.data;
    if (!ds.trucks.length) return empty("No trucks found in the sheet yet.");
    var f = fees();
    var rows = ds.trucks.map(function (t) {
      var weeks = truckWeeks(t.id);
      if (!weeks.length) return "";
      var w = weeks[0];
      return truckRow(t.id, w.key, Stats.summarize(Stats.loadsFor(ds, { weekKey: w.key, truck: t.id }), f), weekLabel(w));
    });
    return '<p class="section-title">Latest week per truck</p><ul class="list">' + rows.join("") + "</ul>" + keyLine();
  }

  function addLoadControl(truck, weekKey) {
    if (!canEdit()) return "";
    var block = blocksOf({ truck: truck, weekKey: weekKey })[0];
    if (!block) return "";
    if (block.emptyRows < 1) return '<p class="note">This week is full — add a row in the sheet</p>';
    return '<button class="btn secondary" data-action="add-load" data-truck="' + esc(truck) + '" data-week="' + esc(weekKey) + '">+ Add load</button>';
  }

  function truckScreen(v) {
    var ds = state.data;
    var weeks = truckWeeks(v.truck);
    if (!weeks.length) return empty("No loads for this truck yet.");
    var i = indexOfKey(weeks, v.weekKey);
    var week = weeks[i];
    v.weekKey = week.key;
    var loads = Stats.loadsFor(ds, { weekKey: week.key, truck: v.truck });
    var f = fees();
    var s = Stats.summarize(loads, f);
    var card = '<div class="card"><div class="big">' + esc(Fmt.money(s.gross)) + " · " + esc(Fmt.miles(s.miles)) +
      " mi · RPM " + rpmHtml(s.rpm) + " · loaded " + esc(Fmt.rpm(s.loadedRpm)) + "</div>" +
      '<div class="small">' + plural(s.loads, "load") + " · deadhead " + esc(Fmt.pct(s.deadheadPct)) +
      " · fee " + esc(Fmt.cents(s.fee)) + missingNote(s) + "</div></div>";
    var chartWeeks = weeks.slice(0, 8).reverse();
    var months = Stats.months(ds)
      .map(function (m) {
        var mine = m.byTruck.filter(function (b) { return b.truck === v.truck; })[0];
        return mine ? summaryCard(mine.summary, Fmt.monthName(m.month) + ": ") : "";
      })
      .join("");
    var list = loads.length
      ? '<ul class="list">' + loads.map(function (l) { return loadRow(l); }).join("") + "</ul>"
      : empty("No loads yet");
    return switcher(weekLabel(week), i, weeks.length) + card +
      '<p class="section-title">Loads</p>' + list + addLoadControl(v.truck, week.key) +
      '<p class="section-title">Trend</p>' +
      weekBars(chartWeeks, function (w) { return Stats.loadsFor(ds, { weekKey: w.key, truck: v.truck }); }) +
      '<p class="section-title">By month</p>' + (months || empty("No monthly totals yet.")) + keyLine();
  }

  function loadScreen(v) {
    var ds = state.data;
    var index = Edits.findLoad(ds, v.ref, v.cells);
    var l = ds.loads[index];
    if (!l) return empty("This load is no longer in the sheet.");
    var week = Stats.weekMap(ds)[l.weekKey];
    var s = Stats.summarize([l], fees());
    var noRate = l.rate === null || l.rate === undefined;
    var rows = [
      ["Broker", esc(l.broker || "—")],
      ["Load #", esc(l.loadNo || "—")],
      ["Truck", esc(truckAndDriver(l))],
      ["Week", esc(week ? weekLabel(week) : "—")],
      ["Dates", esc(l.dates || "—")],
      ["Delivered", esc(Fmt.shortDate(l.delivered))],
      ["Lane", esc(l.lane.length ? Stats.laneName(l) : "—")],
      ["Deadhead", esc(l.dh === null || l.dh === undefined ? "—" : Fmt.miles(l.dh) + " mi")],
      ["Loaded", esc(l.loaded === null || l.loaded === undefined ? "—" : Fmt.miles(l.loaded) + " mi")],
      ["Total miles", esc(noRate ? "—" : Fmt.miles(s.miles) + " mi")],
      ["Rate", noRate ? '<span class="warn">rate missing</span>' : esc(Fmt.money(l.rate))],
      ["RPM", rpmHtml(s.rpm)],
      ["Loaded RPM", esc(Fmt.rpm(s.loadedRpm))],
      ["Dispatch fee", esc(noRate ? "—" : Fmt.cents(s.fee))]
    ];
    var actions = canEdit() && l.ref
      ? '<div class="actions"><button class="btn" data-action="edit-load" data-index="' + index + '"' + (v.busy ? " disabled" : "") + ">Edit</button>" +
        '<button class="btn danger" data-action="delete-load" data-index="' + index + '"' + (v.busy ? " disabled" : "") + ">Delete</button></div>" +
        (v.error ? '<p class="form-error">' + esc(v.error) + "</p>" : "")
      : "";
    return '<dl class="details">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>" + actions;
  }

  function editScreen(v) {
    var form = v.form;
    var fields = FIELDS.map(function (f) {
      return '<label class="field"><span>' + esc(f[1]) + '</span><input id="f-' + f[0] + '" type="text" autocomplete="off"' +
        (f[2] === "decimal" ? ' inputmode="decimal"' : "") + ' value="' + esc(form[f[0]]) + '"></label>';
    }).join("");
    var heading = v.mode === "add"
      ? '<p class="section-title">New load · ' + esc(v.truck) + " · " + esc(v.weekText) + "</p>"
      : "";
    return heading + '<div class="form">' + fields + "</div>" +
      (v.error ? '<p class="form-error">' + esc(v.error) + "</p>" : "") +
      '<div class="actions"><button class="btn" data-action="save-load"' + (v.busy ? " disabled" : "") + ">" +
      (v.busy ? "Saving…" : "Save") + '</button><button class="btn secondary" data-action="back">Cancel</button></div>';
  }

  function scopeLabel(scope) {
    if (scope.kind === "week") return "Week " + weekLabel(Stats.weekMap(state.data)[scope.weekKey]);
    if (scope.kind === "truck") return "Truck " + Stats.truckLabel(state.data, scope.truck);
    if (scope.kind === "search") return 'Search "' + scope.query + '"';
    return "Everything";
  }

  function downloadScreen(v) {
    var scopes = [{ kind: "all" }];
    if (v.context.kind !== "all") scopes.push(v.context);
    var what = scopes.map(function (s, i) {
      return '<button data-action="pick-scope" data-i="' + i + '"' + pressedAttr(v.pick === i) + ">" + esc(scopeLabel(s)) + "</button>";
    }).join("");
    var formats = FORMATS.map(function (f) {
      return '<button class="btn" data-action="export" data-format="' + f[0] + '"' + (v.busy ? " disabled" : "") + ">" + f[1] + "</button>";
    }).join("");
    return '<p class="section-title">What</p><div class="segmented">' + what + "</div>" +
      '<p class="section-title">Format</p><div class="actions">' + formats + "</div>" +
      '<p class="download-status" aria-live="polite">' + esc(v.status || "The bot sends the file to your chat with it.") + "</p>";
  }

  function searchResults() {
    var ds = state.data;
    if (!state.query.trim()) return '<p class="hint">Type a load #, broker, state, truck or driver</p>';
    var found = Stats.search(ds, state.query);
    if (!found.length) return '<p class="hint">Nothing found for “' + esc(state.query.trim()) + "”</p>";
    var weeks = Stats.weekMap(ds);
    var shown = found.slice(0, MAX_RESULTS);
    return '<p class="section-title">' + plural(found.length, "load") + (found.length > MAX_RESULTS ? " (first " + MAX_RESULTS + ")" : "") + "</p>" +
      '<ul class="list">' + shown.map(function (l) {
        var w = weeks[l.weekKey];
        return loadRow(l, (w ? weekLabel(w) : "") + " · " + truckAndDriver(l));
      }).join("") + "</ul>";
  }

  function searchScreen() {
    return '<input class="search" id="search-input" type="search" inputmode="search" autocomplete="off" aria-label="Search loads" ' +
      'placeholder="Load #, broker, state, truck, driver" value="' + esc(state.query) + '">' +
      '<div id="results">' + searchResults() + "</div>";
  }

  function pressedAttr(on) { return ' aria-pressed="' + (on ? "true" : "false") + '"'; }

  function statsScreen() {
    var modes = [["months", "Months"], ["brokers", "Brokers"], ["lanes", "Lanes"]];
    var head = '<div class="segmented">' + modes.map(function (m) {
      return '<button data-action="stats-mode" data-mode="' + m[0] + '"' + pressedAttr(state.statsMode === m[0]) + ">" + m[1] + "</button>";
    }).join("") + "</div>";
    if (state.statsMode === "months") return head + monthsView();
    return head + groupView(state.statsMode === "brokers" ? "broker" : "lane");
  }

  function monthsView() {
    var ds = state.data;
    var months = Stats.months(ds);
    var chart = weekBars(Stats.weeksDesc(ds).slice(0, 12).reverse(), function (w) { return Stats.loadsFor(ds, { weekKey: w.key }); });
    if (!months.length) return chart + empty("No monthly totals yet.");
    return chart + months.map(function (m) {
      var s = m.total;
      var inner = m.byTruck.map(function (b) {
        var t = b.summary;
        return '<div class="row"><div class="row-top"><span class="row-title">' + esc(Stats.truckLabel(ds, b.truck)) + "</span>" +
          '<span class="amount">' + esc(Fmt.money(t.gross)) + "</span></div>" +
          '<div class="row-sub">' + esc(Fmt.miles(t.miles)) + " mi · " + plural(t.loads, "load") + " · " + bothRpm(t) +
          " · deadhead " + esc(Fmt.pct(t.deadheadPct)) + " · fee " + esc(Fmt.cents(t.fee)) + "</div></div>";
      }).join("");
      return '<details class="month"><summary><div class="row-top"><span class="row-title">' + esc(Fmt.monthName(m.month)) + "</span>" +
        '<span class="amount">' + esc(Fmt.money(s.gross)) + "</span></div>" +
        '<div class="row-sub">' + esc(Fmt.miles(s.miles)) + " mi · " + plural(s.loads, "load") + " · RPM " + rpmHtml(s.rpm) +
        " · loaded " + esc(Fmt.rpm(s.loadedRpm)) + " · deadhead " + esc(Fmt.pct(s.deadheadPct)) + " · fee " + esc(Fmt.cents(s.fee)) +
        missingNote(s) + "</div></summary>" + '<div class="inner">' + inner + "</div></details>";
    }).join("") + keyLine();
  }

  function groupView(kind) {
    var groups = Stats.groupBy(state.data, kind);
    var key = state.sort;
    var sorted = groups.slice().sort(function (a, b) {
      if (key === "loads") return b.summary.loads - a.summary.loads || b.summary.gross - a.summary.gross;
      if (key === "rpm") return (b.summary.rpm === null ? -1 : b.summary.rpm) - (a.summary.rpm === null ? -1 : a.summary.rpm);
      return b.summary.gross - a.summary.gross;
    });
    var sorts = [["gross", "Gross"], ["rpm", "RPM"], ["loads", "Loads"]];
    var bar = '<div class="sortbar">Sort: ' + sorts.map(function (s) {
      return '<button data-action="sort" data-sort="' + s[0] + '"' + pressedAttr(key === s[0]) + ">" + s[1] + "</button>";
    }).join("") + "</div>";
    if (!sorted.length) return bar + empty("Nothing here yet.");
    return bar + '<ul class="list">' + sorted.map(function (g) {
      var s = g.summary;
      return '<li><div class="row"><div class="row-top"><span class="row-title">' + esc(g.name) + "</span>" +
        '<span class="amount">' + esc(Fmt.money(s.gross)) + "</span></div>" +
        '<div class="row-sub">' + plural(s.loads, "load") + " · " + esc(Fmt.miles(s.miles)) + " mi · " + bothRpm(s) +
        " · last " + esc(Fmt.shortDate(g.lastUsed)) + missingNote(s) + "</div></div></li>";
    }).join("") + "</ul>" + keyLine();
  }

  // ---------- rendering & navigation ----------

  function top() { return state.stack[state.stack.length - 1]; }

  var TITLES = { load: "Load details", download: "Download" };

  function render() {
    if (!state.data) return;
    var v = top();
    var screens = { truck: truckScreen, load: loadScreen, edit: editScreen, download: downloadScreen };
    var html = v ? screens[v.view](v) : { week: weekScreen, trucks: trucksScreen, search: searchScreen, stats: statsScreen }[state.tab]();
    el.view.innerHTML = html;
    el.tabbar.hidden = false;
    el.download.hidden = !!(v && (v.view === "download" || v.view === "edit"));
    Array.prototype.forEach.call(el.tabbar.querySelectorAll("button"), function (b) {
      if (b.getAttribute("data-tab") === state.tab) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    if (v && v.view === "truck") el.title.textContent = Stats.truckLabel(state.data, v.truck);
    else if (v && v.view === "edit") el.title.textContent = v.mode === "add" ? "Add load" : "Edit load";
    else el.title.textContent = (v && TITLES[v.view]) || "Truck Stats";
    if (inTelegram && tg.BackButton) {
      if (v) tg.BackButton.show(); else tg.BackButton.hide();
      el.back.hidden = true;
    } else {
      el.back.hidden = !v;
    }
  }

  function renderState(html) {
    el.tabbar.hidden = true;
    el.back.hidden = true;
    el.download.hidden = true;
    el.title.textContent = "Truck Stats";
    if (inTelegram && tg.BackButton) tg.BackButton.hide();
    el.view.innerHTML = html;
  }

  function stateBlock(title, lines, withRetry) {
    return '<div class="state"><p class="state-title">' + esc(title) + "</p>" +
      (lines || []).map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("") +
      (withRetry ? '<button class="btn" data-action="retry">Retry</button>' : "") + "</div>";
  }

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2000);
  }

  function push(v) {
    state.stack.push(v);
    render();
    window.scrollTo(0, 0);
  }

  function pop() {
    if (!state.stack.length) return;
    var v = top();
    if (v.busy) return;
    state.stack.pop();
    render();
  }

  function shiftWeek(dir) {
    var v = top();
    var weeks = v && v.view === "truck" ? truckWeeks(v.truck) : Stats.weeksDesc(state.data);
    var current = v && v.view === "truck" ? v.weekKey : state.weekKey;
    var i = indexOfKey(weeks, current) + dir;
    if (i < 0 || i >= weeks.length) return;
    if (v && v.view === "truck") v.weekKey = weeks[i].key;
    else state.weekKey = weeks[i].key;
    render();
  }

  // What "what's on screen" means right now (design §4.1).
  function contextScope() {
    var v = top();
    if (v && v.view === "truck") return { kind: "truck", truck: v.truck };
    if (!v && state.tab === "week" && state.weekKey) return { kind: "week", weekKey: state.weekKey };
    if (!v && state.tab === "search" && state.query.trim()) return { kind: "search", query: state.query.trim() };
    return { kind: "all" };
  }

  function confirmThen(text, then) {
    if (inTelegram && tg.showConfirm) tg.showConfirm(text, function (ok) { if (ok) then(); });
    else if (window.confirm(text)) then();
  }

  // ---------- editing ----------

  function readForm() {
    var form = {};
    FIELDS.forEach(function (f) {
      var input = document.getElementById("f-" + f[0]);
      form[f[0]] = input ? input.value : "";
    });
    return form;
  }

  function freshData(res) {
    var data = Object.assign({}, res);
    delete data.status;
    delete data.saved;
    state.data = data;
  }

  function afterSave(res, popCount, failOn) {
    if (res && res.status === "ok") {
      freshData(res);
      for (var i = 0; i < popCount; i++) state.stack.pop();
      state.stack = state.stack.filter(function (s) {
        return s.view !== "load" || Edits.findLoad(state.data, s.ref, s.cells) >= 0;
      });
      render();
      showToast("Saved");
      return;
    }
    failOn.busy = false;
    failOn.error = res && res.status === "network" ? NETWORK_TEXT : Edits.errorText(res && res.code, res && res.message);
    render();
  }

  function saveForm() {
    var v = top();
    v.form = readForm();
    var checked = Edits.validate(v.form);
    if (!checked.ok) {
      v.error = checked.message;
      render();
      return;
    }
    v.error = "";
    v.busy = true;
    render();
    var payload = v.mode === "add"
      ? { action: "edit", op: "add", block: v.block, values: checked.values }
      : { action: "edit", op: "update", ref: v.ref, expected: v.expected, values: checked.values };
    Api.send(payload).then(function (res) { afterSave(res, v.mode === "add" ? 1 : 2, v); });
  }

  function deleteLoad(index) {
    var v = top();
    var l = state.data.loads[index];
    if (!l) return;
    confirmThen("Delete this load from the sheet?", function () {
      v.busy = true;
      v.error = "";
      render();
      Api.send({ action: "edit", op: "delete", ref: l.ref, expected: l.cells }).then(function (res) { afterSave(res, 1, v); });
    });
  }

  function startExport(format) {
    var v = top();
    var scopes = [{ kind: "all" }, v.context];
    var scope = scopes[v.pick] || scopes[0];
    var job = Exports.tables(state.data, scope);
    v.busy = true;
    v.status = "Preparing file…";
    render();
    Api.send({ action: "export", format: format, title: job.title, fileName: job.fileName, tables: job.tables }).then(function (res) {
      v.busy = false;
      if (res && res.status === "sent") v.status = "Sent to your chat with the bot";
      else if (res && res.status === "network") v.status = NETWORK_TEXT;
      else v.status = Edits.errorText(res && res.code, res && res.message);
      if (top() === v) render();
    });
  }

  // ---------- events ----------

  function onClick(e) {
    var t = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!t || t.disabled) return;
    var action = t.getAttribute("data-action");
    var attr = function (name) { return t.getAttribute(name); };
    if (action === "tab") {
      state.tab = attr("data-tab");
      state.stack = [];
      render();
      window.scrollTo(0, 0);
    } else if (action === "shift-week") {
      shiftWeek(Number(attr("data-dir")));
    } else if (action === "open-truck") {
      push({ view: "truck", truck: attr("data-truck"), weekKey: attr("data-week") });
    } else if (action === "open-load") {
      var picked = state.data.loads[Number(attr("data-index"))];
      if (picked) push({ view: "load", ref: picked.ref, cells: picked.cells });
    } else if (action === "back") {
      pop();
    } else if (action === "refresh" || action === "retry") {
      load();
    } else if (action === "stats-mode") {
      state.statsMode = attr("data-mode");
      render();
    } else if (action === "sort") {
      state.sort = attr("data-sort");
      render();
    } else if (action === "bar") {
      var fig = t.closest("figure");
      Array.prototype.forEach.call(fig.querySelectorAll(".chart-hit"), function (r) { r.classList.remove("selected"); });
      t.classList.add("selected");
      fig.querySelector(".chart-tip").textContent = attr("data-tip");
    } else if (action === "download") {
      var context = contextScope();
      push({ view: "download", context: context, pick: context.kind === "all" ? 0 : 1, status: "", busy: false });
    } else if (action === "pick-scope") {
      top().pick = Number(attr("data-i"));
      render();
    } else if (action === "export") {
      startExport(attr("data-format"));
    } else if (action === "edit-load") {
      var l = state.data.loads[Number(attr("data-index"))];
      if (l) push({ view: "edit", mode: "update", ref: l.ref, expected: l.cells, form: Edits.formFromLoad(l), error: "", busy: false });
    } else if (action === "delete-load") {
      deleteLoad(Number(attr("data-index")));
    } else if (action === "add-load") {
      var block = blocksOf({ truck: attr("data-truck"), weekKey: attr("data-week") })[0];
      var week = Stats.weekMap(state.data)[attr("data-week")];
      if (block) {
        push({ view: "edit", mode: "add", truck: block.truck, weekText: week ? weekLabel(week) : "",
          block: { tab: block.tab, headerRow: block.headerRow, col: block.col, truck: block.truck, label: block.label },
          form: { broker: "", loadNo: "", dates: "", lane: "", dh: "", loaded: "", rate: "" }, error: "", busy: false });
      }
    } else if (action === "save-load") {
      saveForm();
    }
  }

  function onInput(e) {
    if (e.target.id !== "search-input") return;
    state.query = e.target.value;
    document.getElementById("results").innerHTML = searchResults();
  }

  function handle(res) {
    if (!res || typeof res !== "object") res = { status: "network" };
    if (res.status === "ok") {
      freshData(res);
      state.stack = state.stack.filter(function (v) {
        if (v.view === "truck") return res.trucks.some(function (t) { return t.id === v.truck; });
        if (v.view === "load") return Edits.findLoad(res, v.ref, v.cells) >= 0;
        return v.view !== "edit";
      });
      render();
      return;
    }
    state.data = null;
    if (res.status === "outside") return renderState(stateBlock("Open this from the Telegram bot", [], false));
    if (res.status === "not_approved") {
      var who = res.contact ? "Ask " + res.contact + " to approve you" : "Ask the dispatcher to approve you";
      return renderState(stateBlock("Waiting for approval", [res.name || "", who], true));
    }
    if (res.status === "network") return renderState(stateBlock(NETWORK_TEXT, [], true));
    renderState(stateBlock(ERROR_TEXT[res.code] || ERROR_TEXT.SERVER_ERROR, [], true));
  }

  function load() {
    renderState('<p class="state">Loading…</p>');
    Api.load().then(handle, function () { handle({ status: "network" }); });
  }

  function applyTheme() {
    if (inTelegram) document.documentElement.setAttribute("data-theme", tg.colorScheme === "dark" ? "dark" : "light");
  }

  if (tg) {
    tg.ready();
    tg.expand();
    if (inTelegram) {
      applyTheme();
      tg.onEvent("themeChanged", applyTheme);
      if (tg.BackButton) tg.BackButton.onClick(pop);
    }
  }
  document.addEventListener("click", onClick);
  el.view.addEventListener("input", onInput);
  load();
})();
