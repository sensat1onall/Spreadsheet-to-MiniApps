// The edit form's helpers: fill it from a load, check it (same rules and
// messages as the script's validateValues), and the words for each refusal.
var Edits = (function () {
  var MAX_TEXT = 60;
  var MESSAGES = {
    NOT_ALLOWED: "You can view but not edit. Ask the owner to tick Can edit for you.",
    NOT_A_LOAD_ROW: "That row isn't a load in the sheet anymore. Refresh and try again.",
    BLOCK_FULL: "This week is full — add a row in the sheet",
    CHANGED_SINCE_LOADED: "This load was changed in the sheet since you opened the app. Refresh and try again.",
    LOCKED: "The sheet is busy. Try again in a moment.",
    TOO_MANY: "Please wait a few seconds before the next download.",
    EXPORT_TOO_BIG: "That's too much data for one file. Try a smaller selection.",
    BAD_EXPORT: "Couldn't make the file. Try again in a minute.",
    EXPORT_FAILED: "Couldn't make the file. Try again in a minute.",
    BOT_CANT_MESSAGE: "Open the bot chat, press Start, then try again.",
    DATA_SHEET_UNREACHABLE: "The data sheet can't be opened — check access",
    NO_DATA_SHEET: "The data sheet link is missing in App Settings.",
    network: "Couldn't load — check your connection."
  };
  var FALLBACK = "Something went wrong on the server. Try again in a minute.";

  function text(v) {
    return v === null || v === undefined ? "" : String(v).trim();
  }

  function formFromLoad(load) {
    var cells = load.cells || [];
    var n = function (v) { return v === null || v === undefined ? "" : v; };
    return {
      broker: text(cells[0]), loadNo: text(cells[1]), dates: text(cells[2]), lane: text(cells[3]),
      dh: n(load.dh), loaded: n(load.loaded), rate: n(load.rate)
    };
  }

  function toNumber(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    var s = String(v).replace(/[$,\s%]/g, "");
    return /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN;
  }

  function validate(form) {
    var f = form || {};
    var out = { broker: text(f.broker), loadNo: text(f.loadNo), dates: text(f.dates), lane: text(f.lane) };
    var numbersOk = true;
    ["dh", "loaded", "rate"].forEach(function (key) {
      var raw = f[key];
      if (raw === null || raw === undefined || String(raw).trim() === "") {
        out[key] = null;
        return;
      }
      var n = toNumber(raw);
      if (!isFinite(n) || n < 0) numbersOk = false;
      out[key] = n;
    });
    if (!numbersOk) return { ok: false, message: "DH, Loaded and Rate must be numbers 0 or more" };
    if ([out.broker, out.loadNo, out.dates, out.lane].some(function (s) { return s.length > MAX_TEXT; })) {
      return { ok: false, message: "Text is too long (max 60 characters)" };
    }
    if (!out.broker && !out.loadNo) return { ok: false, message: "Fill in Broker or Load #" };
    return { ok: true, values: out };
  }

  function errorText(code, message) {
    if (code === "BAD_VALUES" && message) return message;
    return MESSAGES[code] || FALLBACK;
  }

  return { formFromLoad: formFromLoad, validate: validate, errorText: errorText };
})();
