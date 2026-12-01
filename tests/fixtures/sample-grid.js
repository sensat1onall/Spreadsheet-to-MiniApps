// Made-up trucks and loads in the exact layout of the owner's sheet (Sheet2,
// rows 1–29, columns A–W), as display strings the way getDisplayValues()
// returns them. No real data: this file is published.

const HEADERS = ["BROKER", "LOAD#", "DATE", "STATE", "DH", "LOADED", "RPM", "RATE"];

function makeGrid(rows, cols) {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
}

function colIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function colLetters(index) {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// put(grid, "B4", "101 / JOHN SMITH")
function put(grid, a1, value) {
  const m = /^([A-Z]+)(\d+)$/i.exec(a1);
  if (!m) throw new Error("bad cell " + a1);
  const r = Number(m[2]) - 1;
  const c = colIndex(m[1]);
  while (grid.length <= r) grid.push(Array.from({ length: grid[0].length }, () => ""));
  for (const row of grid) while (row.length <= c) row.push("");
  grid[r][c] = value;
}

// One block: title row, header row, `rows` load rows, TOTAL row.
function putBlock(grid, col, titleRow, truck, label, loads, total, rows = 7) {
  const c = colIndex(col);
  const cell = (offset, row) => colLetters(c + offset) + row;
  put(grid, cell(0, titleRow), truck);
  put(grid, cell(3, titleRow), label);
  HEADERS.forEach((h, i) => put(grid, cell(i, titleRow + 1), h));
  for (let i = 0; i < rows; i++) {
    const r = titleRow + 2 + i;
    const load = loads[i];
    if (load) load.forEach((v, j) => put(grid, cell(j, r), v));
    else put(grid, cell(6, r), "#DIV/0!");
  }
  const totalRow = titleRow + 2 + rows;
  put(grid, cell(0, totalRow), "TOTAL");
  put(grid, cell(4, totalRow), total[0]);
  put(grid, cell(6, totalRow), total[1]);
  put(grid, cell(7, totalRow), total[2]);
}

function makeSampleGrid() {
  const g = makeGrid(29, 23);
  put(g, "G3", "$1.11");
  put(g, "H3", "$2.22");
  put(g, "I3", "$3.33");

  putBlock(g, "B", 4, "101 / JOHN SMITH", "30march - 5aprel", [
    ["ACME FREIGHT", "AF10001", "30 - 31", "MO - TX", "10", "890", "$3.00", "$2,700.00"],
    ["BLUE LINE", "BL-0000123-01", "1 - 2", "TX - IN", "100", "1000", "$3.00", "$3,300.00"],
    ["K&K", "70001", "2 - 3", "KY - PA", "100", "400", "$4.00", "$2,000.00"]
  ], ["2500", "$3.20", "$8,000.00"]);
  putBlock(g, "K", 4, "202 / MARIA LOPEZ", "30march - 5aprel", [
    ["DELTA HAUL", "3000001", "2 - 3", "IN - NC - IN", "0", "1200", "$2.50", "$3,000.00"],
    ["ELMWOOD LOGISTICS", "3000002", "4 - 5", "IL - KY", "100", "300", "$2.50", "$1,000.00"]
  ], ["1600", "$2.50", "$4,000.00"]);
  put(g, "I14", "12.34");
  put(g, "R14", "56.78");

  putBlock(g, "B", 17, "101 / JOHN SMITH", "6 - 12 aprel", [
    ["FOXTROT", "400001", "6 - 7", "MD - TN", "200", "1000", "$2.50", "$3,000.00"],
    ["GAMMA", "400002", "8 - 8", "MS - TX", "200", "400", "$2.50", "$1,500.00"],
    ["HOTEL", "400003", "9- 10", "TX - FL", "120", "1080", "$3.00", "$3,600.00"],
    ["HOTEL", "400004", "10 - 13", "FL - TX", "0", "1000", "$2.10", "$2,100.00"]
  ], ["4000", "$2.55", "$10,200.00"]);
  putBlock(g, "K", 17, "202 / MARIA LOPEZ", "6 - 12 aprel", [
    ["INDIA", "500001", "6 - 7", "KY - GA", "100", "400", "$5.00", "$2,500.00"],
    ["JULIET", "31111-22222", "7 - 8", "GA - TX", "50", "850", "$2.00", "$1,800.00"],
    ["KILO", "500003", "8 - 10", "TX - GA - TX", "50", "1650", "$2.00", "$3,400.00"],
    ["KILO", "500004", "10 - 11", "TX - GA - TX", "0", "1700", "$2.00", "$3,400.00"]
  ], ["4800", "$2.31", "$11,100.00"]);
  put(g, "H27", "2.50%");
  put(g, "I27", "255");
  put(g, "Q27", "2.50%");
  put(g, "R27", "277.5");
  put(g, "T22", "$123.45");
  return g;
}

module.exports = { makeGrid, put, putBlock, makeSampleGrid, colIndex };
