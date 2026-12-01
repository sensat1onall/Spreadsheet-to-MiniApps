// Talks to the Apps Script web app. Inside Telegram every request carries the
// signed initData and is POSTed as text/plain (no CORS preflight).
// Dev mode for local checks (never used inside Telegram):
//   ?dev=1 sample data (?dev=real: your own data from tools/make-sample-data.js --csv)   &edit=1 lets you edit   &devfail=CODE makes edits/downloads fail with CODE
//   ?dev=outside | not_approved | network | <ERROR_CODE> show that state
var Api = (function () {
  var devData = null;
  var devRow = 10000;

  function param(name) {
    var m = new RegExp("[?&]" + name + "=([^&]+)").exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function devMode() {
    return param("dev");
  }

  function telegram() {
    return window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  }

  function copy(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function post(payload) {
    var url = (window.APP_CONFIG || {}).apiUrl || "";
    if (!/^https:\/\//.test(url)) return Promise.resolve({ status: "error", code: "NO_API_URL" });
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .catch(function () { return { status: "network" }; });
  }

  function withInitData(payload) {
    var app = telegram();
    var initData = app ? app.initData : "";
    if (!initData) return Promise.resolve({ status: "outside" });
    return post(Object.assign({}, payload, { initData: initData }));
  }

  // ---------- dev mode ----------

  function devLoad(mode) {
    if (mode === "1" || mode === "real") {
      return fetch(mode === "real" ? "../dev/real-data.json" : "../dev/sample-data.json")
        .then(function (r) { return r.json(); })
        .then(function (d) {
          d.me = { canEdit: param("edit") === "1" };
          devData = d;
          return copy(d);
        })
        .catch(function () { return { status: "network" }; });
    }
    if (mode === "outside" || mode === "network") return Promise.resolve({ status: mode });
    if (mode === "not_approved") return Promise.resolve({ status: "not_approved", name: "Ali Valiyev", contact: "@dispatcher" });
    return Promise.resolve({ status: "error", code: mode });
  }

  function cellsOf(v) {
    var n = function (x) { return x === null || x === undefined ? "" : String(x); };
    return [v.broker, v.loadNo, v.dates, v.lane, n(v.dh), n(v.loaded), n(v.rate)];
  }

  function fill(load, v) {
    load.broker = v.broker.toUpperCase();
    load.loadNo = v.loadNo;
    load.dates = v.dates;
    load.lane = v.lane.split("-").map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
    load.dh = v.dh;
    load.loaded = v.loaded;
    load.rate = v.rate;
    load.cells = cellsOf(v);
  }

  function sameRef(a, b) {
    return a && b && a.tab === b.tab && a.row === b.row && a.col === b.col;
  }

  function blockOf(ref) {
    return devData.blocks.filter(function (b) {
      return b.tab === ref.tab && b.col === ref.col && b.headerRow === ref.headerRow;
    })[0];
  }

  function devEdit(p) {
    var i;
    if (p.op === "add") {
      var block = blockOf(p.block);
      if (!block || block.emptyRows < 1) return { status: "error", code: "BLOCK_FULL" };
      var week = devData.weeks.filter(function (w) { return w.key === block.weekKey; })[0];
      var load = { weekKey: block.weekKey, truck: block.truck, driver: block.driver, delivered: null,
        month: week && week.start ? week.start.slice(0, 7) : null, ref: { tab: block.tab, row: devRow++, col: block.col } };
      fill(load, p.values);
      devData.loads.push(load);
      block.emptyRows--;
    } else {
      for (i = 0; i < devData.loads.length && !sameRef(devData.loads[i].ref, p.ref); i++);
      if (i === devData.loads.length) return { status: "error", code: "NOT_A_LOAD_ROW" };
      if (p.op === "delete") {
        var gone = devData.loads.splice(i, 1)[0];
        devData.blocks.forEach(function (b) {
          if (b.truck === gone.truck && b.weekKey === gone.weekKey) b.emptyRows++;
        });
      } else {
        fill(devData.loads[i], p.values);
      }
    }
    return Object.assign(copy(devData), { status: "ok", saved: true });
  }

  function devSend(payload) {
    var fail = param("devfail");
    return new Promise(function (resolve) { setTimeout(resolve, 600); }).then(function () {
      if (fail) return { status: "error", code: fail, message: fail === "BAD_VALUES" ? "Fill in Broker or Load #" : undefined };
      if (payload.action === "export") return { status: "sent" };
      if (payload.action === "edit" && devData) return devEdit(payload);
      return { status: "error", code: "SERVER_ERROR" };
    });
  }

  // ---------- public ----------

  function load() {
    var dev = devMode();
    return dev ? devLoad(dev) : withInitData({});
  }

  function send(payload) {
    return devMode() ? devSend(payload) : withInitData(payload);
  }

  return { load: load, send: send, devMode: devMode, telegram: telegram };
})();
