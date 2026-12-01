// Small inline-SVG column chart: one series, one axis, thin bars with 4px
// rounded tops square at the baseline, a 2px+ gap, the value printed on the
// newest bar only, and a tap target per bar (its details show in the caption).
var Charts = (function () {
  var W = 320;
  var H = 150;
  var TOP = 18;     // room for the value label
  var BOTTOM = 32;  // two lines of axis text
  var MAX_BAR = 24;
  var RADIUS = 4;

  function num(n) {
    return Math.round(n * 10) / 10;
  }

  function barPath(x, base, w, h) {
    var r = Math.min(RADIUS, w / 2, h);
    var top = base - h;
    return "M" + num(x) + "," + num(base) +
      " V" + num(top + r) +
      " Q" + num(x) + "," + num(top) + " " + num(x + r) + "," + num(top) +
      " H" + num(x + w - r) +
      " Q" + num(x + w) + "," + num(top) + " " + num(x + w) + "," + num(top + r) +
      " V" + num(base) + " Z";
  }

  // points: [{ label, sub, value, tip }] oldest first.
  function bars(points, opts) {
    if (!points || !points.length) return "";
    var esc = Fmt.esc;
    var base = H - BOTTOM;
    var plotH = base - TOP;
    var band = W / points.length;
    var w = Math.max(4, Math.min(MAX_BAR, band - 6));
    var max = points.reduce(function (m, p) { return typeof p.value === "number" && p.value > m ? p.value : m; }, 0);
    var parts = [];
    parts.push('<line class="chart-base" x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '"/>');
    points.forEach(function (p, i) {
      var value = typeof p.value === "number" && isFinite(p.value) && p.value > 0 ? p.value : 0;
      var h = max > 0 ? (value / max) * plotH : 0;
      var cx = i * band + band / 2;
      var x = cx - w / 2;
      if (h > 0) parts.push('<path class="chart-bar" d="' + barPath(x, base, w, h) + '"/>');
      if (i === points.length - 1 && value > 0) {
        parts.push('<text class="chart-value" x="' + num(cx) + '" y="' + num(base - h - 5) + '">' + esc(Fmt.money(value)) + "</text>");
      }
      parts.push('<text class="chart-label" x="' + num(cx) + '" y="' + (base + 13) + '">' + esc(p.label) + "</text>");
      parts.push('<text class="chart-sub" x="' + num(cx) + '" y="' + (base + 26) + '">' + esc(p.sub) + "</text>");
      parts.push('<rect class="chart-hit" data-action="bar" data-tip="' + esc(p.tip) + '" x="' + num(i * band) +
        '" y="0" width="' + num(band) + '" height="' + H + '"><title>' + esc(p.tip) + "</title></rect>");
    });
    return '<figure class="chart">' +
      '<figcaption class="chart-title">' + esc(opts.title) + "</figcaption>" +
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opts.title) + '">' + parts.join("") + "</svg>" +
      '<p class="chart-tip" aria-live="polite">Tap a bar for details</p>' +
      "</figure>";
  }

  return { bars: bars };
})();
