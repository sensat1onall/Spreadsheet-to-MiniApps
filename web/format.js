// Number, date and text formatting for the page. Missing values show as "—".
var Fmt = (function () {
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DASH = "—";

  function isNum(n) {
    return typeof n === "number" && isFinite(n);
  }

  function group(digits) {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function money(n) {
    if (!isNum(n)) return DASH;
    var r = Math.round(n);
    return (r < 0 ? "-$" : "$") + group(String(Math.abs(r)));
  }

  function cents(n) {
    if (!isNum(n)) return DASH;
    var parts = Math.abs(n).toFixed(2).split(".");
    return (n < 0 ? "-$" : "$") + group(parts[0]) + "." + parts[1];
  }

  function miles(n) {
    return isNum(n) ? group(String(Math.round(n))) : DASH;
  }

  function pct(n) {
    return isNum(n) ? Math.round(n * 100) + "%" : DASH;
  }

  function dateParts(iso) {
    return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)), d: Number(iso.slice(8, 10)) };
  }

  // "6 – 12 Apr", "30 Mar – 5 Apr"; a week with no dates shows its raw label.
  function weekRange(startISO, endISO, rawLabel) {
    if (!startISO || !endISO) return rawLabel || "";
    var s = dateParts(startISO);
    var e = dateParts(endISO);
    if (s.m === e.m && s.y === e.y) return s.d + " – " + e.d + " " + MONTHS[e.m - 1];
    return s.d + " " + MONTHS[s.m - 1] + " – " + e.d + " " + MONTHS[e.m - 1];
  }

  function monthName(ym) {
    return MONTHS[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);
  }

  function shortDate(iso) {
    if (!iso) return DASH;
    var p = dateParts(iso);
    return p.d + " " + MONTHS[p.m - 1];
  }

  function esc(text) {
    if (text === null || text === undefined) return "";
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  return {
    money: money, cents: cents, rpm: cents, miles: miles, pct: pct,
    weekRange: weekRange, monthName: monthName, shortDate: shortDate, esc: esc
  };
})();
