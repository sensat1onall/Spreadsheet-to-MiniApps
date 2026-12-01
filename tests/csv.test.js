const test = require("node:test");
const assert = require("node:assert");
const { parseCsv } = require("../tools/csv");

test("parseCsv handles quotes, escaped quotes, CRLF and empty cells", () => {
  assert.deepStrictEqual(parseCsv('a,"b,c"\r\n"x ""y""",\n'), [["a", "b,c"], ['x "y"', ""]]);
});

test("parseCsv keeps newlines inside quotes and a last line without newline", () => {
  assert.deepStrictEqual(parseCsv('"101 / JOHN\nSMITH",$2,700.00\nTOTAL,"$8,000.00"'),
    [["101 / JOHN\nSMITH", "$2", "700.00"], ["TOTAL", "$8,000.00", ""]]);
});

test("parseCsv pads rows to the same width", () => {
  assert.deepStrictEqual(parseCsv("a\nb,c,d\n"), [["a", "", ""], ["b", "c", "d"]]);
});
