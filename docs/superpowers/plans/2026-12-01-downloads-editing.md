# Downloads, Editing and Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add bot-delivered CSV/PDF/XLSX downloads and per-person editing of loads to the Truck Stats Mini App, fix the week-label/driver rules found in the owner's real data, and publish the code (no real data) to the owner's public GitHub repo.

**Architecture:** The page builds export tables from the dataset with the existing `Stats` code and POSTs them; the Apps Script verifies the user and turns the tables into a file (CSV as text, XLSX/PDF via a temporary spreadsheet and Google's export URL), then sends it with the Bot API `sendDocument` to the requester's chat. Edits are POSTed with the load's cell reference and its last-seen cell values. Under a script lock, the script re-detects blocks, refuses stale or out-of-block writes, writes only the seven typed-in cells, logs the change and returns a fresh dataset. All decisions live in pure JS tested under Node; `main.js` stays a thin I/O wrapper.

**Tech Stack:** Google Apps Script (V8: SpreadsheetApp, DriveApp, UrlFetchApp, LockService, CacheService, ScriptApp), plain HTML/CSS/JS, Telegram Web App JS + Bot API, Node 24 `node --test`, git + GitHub Actions (Pages).

**Spec:** `docs/2026-12-01-downloads-editing-design.md` (§ numbers below), building on `docs/2026-12-01-truck-stats-miniapp-design.md` (the "base design", local only).

## Global Constraints

- Everything from the base plan's Global Constraints still holds: no npm dependencies; `function`/`var` at top level in `apps-script/src/*.js` and in `web/format.js`, `stats.js`, `charts.js`, `exports.js`, `edits.js`; no `require`/`URLSearchParams`/`Buffer` in Apps Script code; every dynamic string goes through `Fmt.esc`. The suite command is `node --test` run from the project root.
- **Load cell order everywhere** (`cells`, `expected`, the change log): `[BROKER, LOAD#, DATE, STATE, DH, LOADED, RATE]`, at block column offsets `[0, 1, 2, 3, 4, 5, 7]`. Offset 6 (the RPM formula) is never written.
- **`values` object keys:** `broker, loadNo, dates, lane, dh, loaded, rate`. Number fields are a number or `null`.
- **Limits:**
  - text fields at most 60 characters;
  - exports: at most 5 tables, 5,000 rows per table, 30 columns;
  - 1 export per person per 10 s;
  - `tryLock(10000)` for edits.
- **New sheet names:**
  - `App Users` column G is `Can edit` (a checkbox);
  - a new control-spreadsheet tab `Change log` with columns `Time | Telegram ID | Name | Action | Tab | Row | Truck | Week | Before | After` (Before and After are the seven values joined with ` | `).
- **New response codes:** `NOT_ALLOWED`, `BAD_VALUES`, `NOT_A_LOAD_ROW`, `BLOCK_FULL`, `CHANGED_SINCE_LOADED`, `LOCKED`, `TOO_MANY`, `EXPORT_TOO_BIG`, `BAD_EXPORT`, `EXPORT_FAILED`, `BOT_CANT_MESSAGE`. Success for exports is `{ status: "sent" }`.
- **Exact UI copy:**

  | Code / situation | Text |
  |---|---|
  | `NOT_ALLOWED` | `You can view but not edit. Ask the owner to tick Can edit for you.` |
  | `BAD_VALUES` | the validator's own message (Task 4) |
  | `NOT_A_LOAD_ROW` | `That row isn't a load in the sheet anymore. Refresh and try again.` |
  | `BLOCK_FULL` | `This week is full — add a row in the sheet` |
  | `CHANGED_SINCE_LOADED` | `This load was changed in the sheet since you opened the app. Refresh and try again.` |
  | `LOCKED` | `The sheet is busy. Try again in a moment.` |
  | `TOO_MANY` | `Please wait a few seconds before the next download.` |
  | `EXPORT_TOO_BIG` | `That's too much data for one file. Try a smaller selection.` |
  | `BAD_EXPORT` / `EXPORT_FAILED` | `Couldn't make the file. Try again in a minute.` |
  | `BOT_CANT_MESSAGE` | `Open the bot chat, press Start, then try again.` |
  | download in progress | `Preparing file…` |
  | download done | `Sent to your chat with the bot` |
  | after save or delete | `Saved` |
  | delete confirm | `Delete this load from the sheet?` |
  | empty block | `No loads yet` |

- **Privacy:** after Task 1, no tracked file may contain a broker, load number, driver or truck number from `data/Sheet2.csv`, or from the old screenshot fixture. `data/`, `.superpowers/`, `docs/2026-12-01-truck-stats-miniapp-design.md` and `docs/superpowers/plans/2026-12-01-truck-stats-miniapp.md` are never committed.
- **Commits** (from Task 7 on, once git exists) use the repo-local identity `sensat1onall <sensat1onall@users.noreply.github.com>`.

## Review Focus

1. **A sheet edited by hand while the app is open** (rows typed, cleared or moved): an edit or delete must never land on the wrong load. → Task 4 tests `stale expected is refused` and `row that became TOTAL or blank is refused`.
2. **Text that Sheets would reinterpret** (`6 - 7`, `=SUM(A1)`, `+1`, `00012345`, `--`): it must show back exactly as typed. → Task 4 `cellWriteValue` table.
3. **A person who never pressed Start in the bot chat, or who blocked the bot**, asks for a download: they get a clear message, and no file or data is lost or left in Drive. → Task 5 handler test `BOT_CANT_MESSAGE`; Task 5 Step 4 code puts the trash call in `finally`.
4. **Export of a week, truck or search with loads that have no rate or no miles**: the numbers are blank and the files never contain `NaN` or `Infinity`. → Task 3 test `export cells are never NaN`.
5. **A tie or disagreement in week labels within one row, or a month-less label**: the loads must land in the right week, with a visible warning. → Task 2 tests.

## File structure (new and changed)

```
apps-script/src/dates.js     + monthlessDays, fillMonthlessWeeks
apps-script/src/parse.js     + per-load row/cells, block loadRows/emptyRows
apps-script/src/dataset.js   majority week label + warning, load.driver/ref/cells, blocks[], month-less fill
apps-script/src/users.js     decideAccess returns canEdit (column G)
apps-script/src/edits.js     NEW: validateValues, cellWriteValue, sameCells, planEdit, changeLogRow
apps-script/src/exports.js   NEW: validateExport, toCsv, safeFileName
apps-script/src/handler.js   routes action "edit" / "export"; me.canEdit in ok replies
apps-script/src/main.js      Can edit column, Change log tab, applyEdit, sendExport, rate limit
web/exports.js               NEW: Exports.tables(ds, scope)
web/edits.js                 NEW: Edits.formFromLoad, Edits.validate, Edits.errorText
web/api.js                   Api.send(payload); dev fake server for edit/export
web/app.js, styles.css, index.html   download panel, edit/add/delete, empty blocks, load.driver
tests/fixtures/sample-grid.js        made-up data (Task 1)
tools/scan-private.js        NEW: pre-push scan for real data
.gitignore, README.md, .github/workflows/pages.yml, SETUP.md
```

---

### Task 1: Replace real data in tests with made-up data

**Files:**
- Modify: `tests/fixtures/sample-grid.js`, `tests/parse.test.js`, `tests/dataset.test.js`, `tests/stats.test.js`, `tests/handler.test.js`, `tests/auth.test.js`, `tests/settings.test.js`, `tests/format.test.js`, `tests/csv.test.js`
- Regenerate: `dev/sample-data.json`

**Interfaces:**
- Produces: `makeSampleGrid()` keeps the same shape as before (29×23; blocks at B4/K4/B17/K17; 7 load rows; TOTAL rows; loose cells G3, H3, I3, I14, R14, H27, I27, Q27, R27, T22). Only the contents change, to:

| Block | Loads (BROKER, LOAD#, DATE, STATE, DH, LOADED, RPM, RATE) | TOTAL row |
|---|---|---|
| B4 `101 / JOHN SMITH`, `30march - 5aprel` | `ACME FREIGHT, AF10001, 30 - 31, MO - TX, 10, 890, $3.00, $2,700.00`; `BLUE LINE, BL-0000123-01, 1 - 2, TX - IN, 100, 1000, $3.00, $3,300.00`; `K&K, 70001, 2 - 3, KY - PA, 100, 400, $4.00, $2,000.00` | `2500`, `$3.20`, `$8,000.00` |
| K4 `202 / MARIA LOPEZ`, same week | `DELTA HAUL, 3000001, 2 - 3, IN - NC - IN, 0, 1200, $2.50, $3,000.00`; `ELMWOOD LOGISTICS, 3000002, 4 - 5, IL - KY, 100, 300, $2.50, $1,000.00` | `1600`, `$2.50`, `$4,000.00` |
| B17 `101 / JOHN SMITH`, `6 - 12 aprel` | `FOXTROT, 400001, 6 - 7, MD - TN, 200, 1000, $2.50, $3,000.00`; `GAMMA, 400002, 8 - 8, MS - TX, 200, 400, $2.50, $1,500.00`; `HOTEL, 400003, 9- 10, TX - FL, 120, 1080, $3.00, $3,600.00`; `HOTEL, 400004, 10 - 13, FL - TX, 0, 1000, $2.10, $2,100.00` | `4000`, `$2.55`, `$10,200.00` |
| K17 `202 / MARIA LOPEZ`, `6 - 12 aprel` | `INDIA, 500001, 6 - 7, KY - GA, 100, 400, $5.00, $2,500.00`; `JULIET, 31111-22222, 7 - 8, GA - TX, 50, 850, $2.00, $1,800.00`; `KILO, 500003, 8 - 10, TX - GA - TX, 50, 1650, $2.00, $3,400.00`; `KILO, 500004, 10 - 11, TX - GA - TX, 0, 1700, $2.00, $3,400.00` | `4800`, `$2.31`, `$11,100.00` |

Loose cells: G3 `$1.11`, H3 `$2.22`, I3 `$3.33`, I14 `12.34`, R14 `56.78`, H27 `2.50%`, I27 `255`, Q27 `2.50%`, R27 `277.5`, T22 `$123.45`.

- [ ] **Step 1: Rewrite the fixture, then update every expectation that came from the old data** to these values (computed from the table above):
  - **Trucks:** `[{id:"101",driver:"JOHN SMITH"},{id:"202",driver:"MARIA LOPEZ"}]`; 13 loads.
  - **parse:**
    - `blocks[0].loads[0]` = `{broker:"ACME FREIGHT",loadNo:"AF10001",dates:"30 - 31",laneText:"MO - TX",dh:10,loaded:890,rate:2700}`;
    - `blocks[2].loads[3]` = `{broker:"HOTEL",loadNo:"400004",dates:"10 - 13",laneText:"FL - TX",dh:0,loaded:1000,rate:2100}`;
    - `blocks[0].sheetTotal` = `{miles:2500,rate:8000}`; `blocks[3].sheetTotal` = `{miles:4800,rate:11100}`.
  - **dataset:**
    - the AF10001 load: `delivered "2026-03-31"`, `month "2026-03"`, `lane ["MO","TX"]`;
    - `500003` lane `["TX","GA","TX"]`; `400004` delivered `"2026-04-13"`;
    - truckFees `{"202":3}` → 202 has feePct 3;
    - a third truck at T17 `303 / NEW GUY` and K17 renamed `202 / ALI` → ids `["101","202","303"]`;
    - the totals-mismatch message is `Totals differ for 101 30march - 5aprel: sheet 2500 mi / $9000, app 2500 mi / $8000`.
  - **stats:**
    - week `2026-04-06`: gross 21300, miles 8800, loads 8, dh 720, loadedMiles 8080; rpm 21300/8800; loadedRpm 21300/8080; deadheadPct 720/8800; fee 532.5;
    - truck 101 that week: gross 10200, miles 4000, dh 520, fee 255, loadedRpm 10200/3480;
    - `K&K` (replaces the old real-broker test): rpm 2000/500, loadedRpm 2000/400;
    - months `[["2026-04",30600],["2026-03",2700]]`, byTruck `["101","202"]`;
    - broker `HOTEL` has 2 loads; `KILO` lastUsed `"2026-04-11"`; lane `TX → GA → TX` has 2 loads;
    - search: `400001`→1, `kil`→2, `john`→7, `tx`→8, `k&k`→1;
    - meetsTarget is unchanged.
  - **Other test files:**
    - **auth/handler:** the user becomes `{id:111, first_name:"Ayşe", last_name:"Yılmaz", username:"ayse"}`, so the not_approved name is `"Ayşe Yılmaz"`;
    - **settings:** rows use `101 / JOHN SMITH` and `202 / MARIA LOPEZ`;
    - **format:** `esc` input `K&K <b>"x"'`;
    - **csv:** the second test uses `"101 / JOHN\nSMITH"`.
- [ ] **Step 2: Run** `node --test`. Expected: all pass. Run `node tools/make-sample-data.js`; expected: `2 trucks, 2 weeks, 13 loads, 0 warnings`.
- [ ] **Step 3: Search the repo for the old names.** Run a grep over `tests/ web/ apps-script/ tools/ dev/ SETUP.md` for the old screenshot names (each old broker, each old load number, both old drivers and both old truck numbers, listed in `docs/2026-12-01-truck-stats-miniapp-design.md` §7.2). Expected: no matches.

---

### Task 2: Week labels, per-load driver, empty blocks, cell references

**Files:**
- Modify: `apps-script/src/dates.js`, `apps-script/src/parse.js`, `apps-script/src/dataset.js`, `web/stats.js` (search uses `load.driver`)
- Test: `tests/dates.test.js`, `tests/parse.test.js`, `tests/dataset.test.js`, `tests/stats.test.js`

**Interfaces:**
- Produces in `dates.js`:
  - `monthlessDays(label) -> {startDay, endDay} | null`: a label that is only `d - d`, with no month word;
  - `fillMonthlessWeeks(labels: string[], dated: Array<{start,end}|null>) -> Array<{start,end}|null>`. This fills a null entry whose label passes `monthlessDays`, using the §3 rule:
    1. previous dated start + 7 days, if its day equals startDay;
    2. otherwise the next dated start − 7 days, if its day equals startDay;
    3. end = the first date on or after start (within 10 days) whose day equals endDay.
- Produces in `parse.js`:
  - every `RawLoad` gains `row` (0-based grid row) and `cells` (7 raw display strings, **untrimmed**, in the global cell order);
  - every `Block` gains `loadRows: number[]` (0-based rows between the header and TOTAL, or the 15-row limit) and `emptyRows` (how many of those have empty BROKER, LOAD# and RATE).
- Produces in `dataset.js`:
  - a load gains `driver`, `ref: {tab, row: row+1, col: col+1}` and `cells`;
  - the dataset gains `blocks: [{tab, headerRow: headerRow+1, col: col+1, weekKey, truck, driver, emptyRows}]`, including blocks with no loads;
  - the week label of a row is the majority label (§3);
  - warning: `Week labels differ in <tab> row <headerRow> : "<odd>" (truck <id>) vs "<chosen>"`. Note the exact format: `'Week labels differ in ' + tab + ' row ' + headerRow + ': "' + odd + '" (truck ' + id + ') vs "' + chosen + '"'`, with headerRow 0-based as in the existing unreadable-label warning;
  - after `assignYears`, `fillMonthlessWeeks` runs on the row labels, before weeks are merged by start date.
- Produces in `stats.js`: `search` matches `load.driver` (falling back to the truck's driver when the load has none).

- [ ] **Step 1: Write the failing tests.**
  - **dates:**
    - `monthlessDays("16 - 22")` = `{startDay:16,endDay:22}`; `monthlessDays("6 - 12 aprel")` = `null`;
    - `fillMonthlessWeeks(["9 - 15 november","16 - 22","23 - 29 november"], [{start:"2026-11-09",end:"2026-11-15"},null,{start:"2026-11-23",end:"2026-11-29"}])[1]` = `{start:"2026-11-16",end:"2026-11-22"}`;
    - with only the next week known (`[null, {start:"2026-11-23",...}]` for `["16 - 22","23 - 29 november"]`), index 0 = `{start:"2026-11-16",end:"2026-11-22"}`;
    - `["1 - 7"]` with no neighbours stays `[null]`.
  - **parse:**
    - `blocks[0].loads[0].row === 5`;
    - `blocks[0].loads[0].cells` = `["ACME FREIGHT","AF10001","30 - 31","MO - TX","10","890","$2,700.00"]`;
    - `blocks[0].loadRows` = `[5,6,7,8,9,10,11]`; `blocks[0].emptyRows === 4`;
    - a cell holding `" ACME FREIGHT "` keeps its spaces in `cells` but is trimmed in `broker`.
  - **dataset** (every test that adds a block at column T first clears the loose cell T22, which would otherwise sit inside that block's load rows):
    - **cell references:** `loads[0].ref` = `{tab:"Sheet2",row:6,col:2}`; `ds.blocks.length === 4`; `ds.blocks[0]` = `{tab:"Sheet2",headerRow:5,col:2,weekKey:"2026-03-30",truck:"101",driver:"JOHN SMITH",emptyRows:4}`;
    - **empty block shown:** put an empty block at T17 `303 / NEW GUY` (title, header, 7 empty rows, TOTAL) → `blocks` has a `303` entry with `emptyRows:7`, and `trucks` includes 303;
    - **driver per load:** K17 set to `202 / ALI` → week-2 loads of 202 have driver `"ALI"`, week-1 loads of 202 have `"MARIA LOPEZ"`, and the truck's driver is `"ALI"`;
    - **majority label:** a third empty block at T17 labelled `30march - 5aprel` while B17 and K17 say `6 - 12 aprel` → weeks stay `["2026-03-30","2026-04-06"]` and the warnings include `Week labels differ in Sheet2 row 17: "30march - 5aprel" (truck 303) vs "6 - 12 aprel"`;
    - **month-less label, one row up:** a block whose title row is one row above the others with label `6 - 12` merges into week `2026-04-06`, with no unreadable warning. Build it by putting `303 / NEW GUY` titled `6 - 12` at T16, header T17, rows T18–T24, TOTAL T25.
  - **stats:** `search(ds,"ali")` finds only the week-2 loads of 202 (4).
- [ ] **Step 2: Run** `node --test`. Expected: the new tests FAIL; the others pass.
- [ ] **Step 3: Implement the changes** described in the Interfaces block. Majority: count normalized labels (lowercase, whitespace collapsed) among blocks with a non-empty label; on a tie, take the first block that has loads, then the first block.
- [ ] **Step 4: Run** `node --test`. Expected: all pass.
- [ ] **Step 5: Check the real data.** Run `node tools/check-csv.js data/Sheet2.csv`. Expected: `Weeks: 35`, no `Couldn't read week label`, no `Totals differ`, exactly one `Week labels differ` (the October row). Then regenerate `dev/sample-data.json` from the fixture (`node tools/make-sample-data.js`).

---

### Task 3: Export tables in the page

**Files:**
- Create: `web/exports.js`
- Test: `tests/exports-web.test.js`

**Interfaces:**
- Consumes: `Stats`, `Fmt`, and the dataset (with `load.driver` from Task 2).
- Produces `var Exports = { tables(ds, scope) -> {title, fileName, tables} }`:
  - `scope` is `{kind:"all"}`, `{kind:"week", weekKey}`, `{kind:"truck", truck}` or `{kind:"search", query}`;
  - a table is `{name, columns:[{label, type}], rows: any[][]}`, with type one of `text|money|miles|number|percent|date`;
  - **tables by scope:**
    - Loads is always included; its columns are exactly §4.2's;
    - `all` adds Weeks, Months, Brokers and Lanes;
    - `truck` adds Weeks and Months filtered to that truck;
    - `week` and `search` add nothing;
  - **row values:** numbers are raw numbers (RPM to full precision; the server formats them), a missing value is `null`, percent is a fraction (0.08), and dates are ISO strings;
  - **title:**
    - `Truck Stats — Everything — generated <todayISO>`;
    - `Truck Stats — Week <Fmt.weekRange> — …`;
    - `Truck Stats — Truck <truckLabel> — …`;
    - `Truck Stats — Search "<q>" — …`;
  - **fileName:**
    - `truck-stats-everything-<today>`;
    - `truck-stats-week-<weekKey>-<today>`;
    - `truck-stats-truck-<id>-<today>`;
    - `truck-stats-search-<today>`;
    - no extension; the server adds it;
  - `today` comes from `Exports.today = function () { return new Date().toISOString().slice(0,10); }`, which tests override.

- [ ] **Step 1: Write the failing tests**, on the Task 1 dataset with `Exports.today = () => "2026-12-01"`:
  - `tables(ds,{kind:"all"}).tables.map(t=>t.name)` = `["Loads","Weeks","Months","Brokers","Lanes"]`;
  - the Loads labels equal §4.2;
  - all Loads has 13 rows;
  - `{kind:"week",weekKey:"2026-04-06"}` has 1 table and 8 rows;
  - the truck-101 scope gives `["Loads","Weeks","Months"]`, with Loads at 7 rows and fileName `truck-stats-truck-101-2026-12-01`;
  - the K&K row has `Total miles` 500, `RPM` 4, `Loaded RPM` 5 and `Fee` 50;
  - **export cells are never NaN:** a dataset with one load `{rate:null, dh:null, loaded:null}` → its Rate, RPM, Loaded RPM and Fee cells are `null`, and `JSON.stringify` of every table has no `NaN`, `Infinity` or `null` inside a number column except as JSON `null`;
  - search `"kilo"` gives 2 rows and the title includes `Search "kilo"`.
- [ ] **Step 2: Run** `node --test tests/exports-web.test.js`. Expected: FAIL (`Exports` undefined).
- [ ] **Step 3: Implement `web/exports.js`.**
- [ ] **Step 4: Run** `node --test`. Expected: all pass.

---

### Task 4: Editing — the script side

**Files:**
- Create: `apps-script/src/edits.js`
- Modify: `apps-script/src/users.js`, `apps-script/src/handler.js`, `apps-script/src/main.js`, `tools/build-apps-script.js` (add `edits` and `exports` after `users`)
- Test: `tests/edits.test.js`, `tests/users.test.js`, `tests/handler.test.js`

**Interfaces:**
- **`users.js`:** `decideAccess` returns `{kind:"approved", rowIndex, canEdit: row[6] === true}`. The pending, new and full results are unchanged.
- **`edits.js`:**
  - `validateValues(values) -> {ok:true, values} | {ok:false, message}`:
    - trims text; empty text becomes `""`;
    - numbers come as `""` or `null` → `null`, or a finite number ≥ 0 (numeric strings are accepted), otherwise `DH, Loaded and Rate must be numbers 0 or more`;
    - text over 60 characters → `Text is too long (max 60 characters)`;
    - an empty broker and loadNo → `Fill in Broker or Load #`.
  - `cellWriteValue(text, isTextFormat) -> string`: returns `""` for empty, the raw text if `isTextFormat`, otherwise `"'" + text`.
  - `sameCells(current: string[7], expected: string[7]) -> boolean`: compares trimmed values; DH, LOADED and RATE compare by `parseNumber` when both parse.
  - `planEdit(grid, req) -> {row, col, before: string[7]} | {error}` (pure, 1-based row and col in and out):
    - `update`/`delete`: find a block whose `loadRows` contains `req.ref.row-1` and whose col is `req.ref.col-1`, otherwise `NOT_A_LOAD_ROW`; then `sameCells(rowCells, req.expected)` must be true, otherwise `CHANGED_SINCE_LOADED`;
    - `add`: find the block at `req.block.headerRow-1`, `req.block.col-1` (otherwise `NOT_A_LOAD_ROW`); use its first row with empty BROKER, LOAD# and RATE, otherwise `BLOCK_FULL`.
  - `changeLogRow(stamp, user, op, tab, row, truck, weekLabel, before, after) -> any[10]`: Before and After are joined with ` | `; for delete, After is `""`.
- **`handler.js`:** `handleRequest(body, env)`. After access is approved, it routes:
  - **no `action`:** the dataset, as today, plus `me: {canEdit}`;
  - **`action: "edit"`:**
    - not canEdit → `NOT_ALLOWED`;
    - `validateValues` fails (update/add) → `{status:"error", code:"BAD_VALUES", message}`;
    - otherwise `env.applyEdit({op, ref, block, expected, values, user})`, which returns `{ok:true}` or `{error:code}`;
    - on ok → the fresh dataset with `status:"ok"` and `saved:true`; on error → `{status:"error", code}`.
  - **`action: "export"`:** see Task 5.
- **`main.js`:**
  - `setupTabs` adds header G1 `Can edit` and checkboxes on G2 down to the last used row when they're missing, and creates the `Change log` tab with its header;
  - `userRows_` reads 7 columns;
  - `applyEdit_(req)`:
    - takes the script lock with `tryLock(10000)`, otherwise `{error:"LOCKED"}`;
    - opens the data sheet tab `req.ref.tab` / `req.block.tab`, reads `getDisplayValues()`, and runs `planEdit`;
    - for each of the 7 offsets, writes `cellWriteValue(text, range.getNumberFormat()==="@")` for the 4 text fields and the number or `""` for the 3 number fields (delete writes `""` to all 7);
    - appends `changeLogRow` to `Change log`;
    - releases the lock in `finally`.
  - **New users** are appended with `false` in G and an inserted checkbox.

- [ ] **Step 1: Write the failing tests.**
  - **edits:**
    - `cellWriteValue("6 - 7", false)` = `"'6 - 7"`; `cellWriteValue("=SUM(A1)", false)` = `"'=SUM(A1)"`; `cellWriteValue("00012345", true)` = `"00012345"`; `cellWriteValue("", false)` = `""`;
    - `validateValues({broker:"",loadNo:"",dates:"",lane:"",dh:null,loaded:null,rate:null})` → message `Fill in Broker or Load #`;
    - `{...,broker:"X", dh:"-5"}` → `DH, Loaded and Rate must be numbers 0 or more`;
    - `{broker:"X", rate:"2700"}` → ok, with `rate === 2700`;
    - `sameCells(["ACME FREIGHT ","AF10001","30 - 31","MO - TX","10","890","$2,700.00"], ["ACME FREIGHT","AF10001","30 - 31","MO - TX","10","890","2700"])` = `true`;
    - **stale expected is refused:** `planEdit(makeSampleGrid(), {op:"update", ref:{tab:"Sheet2",row:6,col:2}, expected:[…cells but broker "OTHER"]})` → `{error:"CHANGED_SINCE_LOADED"}`;
    - **row that became TOTAL or blank is refused:** `ref.row 13` (the TOTAL row) → `NOT_A_LOAD_ROW`; `ref.row 3` → `NOT_A_LOAD_ROW`; `ref.col 3` (not a block's BROKER column) → `NOT_A_LOAD_ROW`;
    - an update with the right expected → `{row:6, col:2, before:[…]}`;
    - **add:** `planEdit(grid,{op:"add", block:{tab:"Sheet2",headerRow:5,col:2}})` → `{row:9, col:2, …}`; a block whose 7 rows are all filled → `BLOCK_FULL`;
    - `changeLogRow("2026-12-01 10:00", {id:111,name:"A"}, "update", "Sheet2", 6, "101", "30 Mar – 5 Apr", [7 values], [7 values])` has 10 entries, and entry 8 is the `" | "`-joined before.
  - **users:** row `[111,"A","a",true,"","",true]` → `canEdit:true`; a 6-column row → `canEdit:false`.
  - **handler:**
    - the ok reply has `me` = `{canEdit:false}` for a 6-column user;
    - an edit by a non-editor → `NOT_ALLOWED`, and `applyEdit` is not called;
    - an edit by an editor with invalid values → `BAD_VALUES` plus the message;
    - an editor whose `applyEdit` returns `{error:"BLOCK_FULL"}` → `{status:"error",code:"BLOCK_FULL"}`;
    - an editor whose `applyEdit` returns ok → `status "ok"`, `saved true`, 13 loads;
    - an unapproved user sending `action:"edit"` → `not_approved`, and `applyEdit` is not called.
- [ ] **Step 2: Run** `node --test`. Expected: the new tests fail.
- [ ] **Step 3: Implement** `edits.js`, then the `users.js` and `handler.js` changes, then `main.js`. Add `"edits"` and `"exports"` to the build order after `"users"` (create an empty `exports.js` so the build passes).
- [ ] **Step 4: Run** `node tools/build-apps-script.js; node --test`. Expected: all pass. Add `applyEdit_` to the build test's list of names that must exist.

---

### Task 5: Downloads — the script side

**Files:**
- Modify: `apps-script/src/exports.js`, `apps-script/src/handler.js`, `apps-script/src/main.js`
- Test: `tests/exports-gs.test.js`, `tests/handler.test.js`, `tests/build.test.js`

**Interfaces:**
- **`exports.js`:**
  - `validateExport(body) -> {ok:true, format, title, fileName, tables} | {ok:false, code:"EXPORT_TOO_BIG"|"BAD_EXPORT"}`:
    - format must be one of `csv|xlsx|pdf`;
    - the tables must match the Global Constraints limits and §4.3 shapes (every row length equals the column count);
    - the title is cut to 120 characters.
  - `safeFileName(name, format) -> string`: lowercase; keep `[a-z0-9-]`; other characters become `-`; at most 80 characters, plus `.` + format; empty → `truck-stats`.
  - `toCsv(table) -> string`: starts with `﻿`; uses CRLF; header labels first; `null` becomes an empty cell; numbers use `String(n)`; a field containing `,`, `"`, CR or LF is quoted, with `"` doubled.
  - `numberFormatFor(type) -> string`: money `$#,##0.00`, miles `#,##0`, number `0.00`, percent `0%`, date `yyyy-mm-dd`, text `@`.
- **`handler.js`:** for `action:"export"` (approved required):
  - `validateExport` fails → its code;
  - `env.rateLimit(userId)` false → `TOO_MANY`;
  - otherwise `env.sendExport({format, title, fileName: safeFileName(...), tables, chatId: user.id})`, which returns `{ok:true}` or `{error:"BOT_CANT_MESSAGE"|"EXPORT_FAILED"}`;
  - ok → `{status:"sent"}`.
- **`main.js`:**
  - `rateLimit_(userId)`: CacheService script cache; key `export:<id>`; `put(key, "1", 10)`; returns false if the key already existed.
  - `sendExport_(job)`:
    - **csv:** `Utilities.newBlob(toCsv(tables[0]), "text/csv", fileName)`;
    - **xlsx/pdf:**
      - `SpreadsheetApp.create(fileName)`; one sheet per table (rename the first); write the header and rows with `setValues`; set bold and frozen row 1; `setNumberFormat(numberFormatFor(type))` per column; `autoResizeColumns`; `SpreadsheetApp.flush()`;
      - fetch `https://docs.google.com/spreadsheets/d/<id>/export?format=xlsx` (or `format=pdf&size=letter&portrait=false&fitw=true&gridlines=false&sheetnames=true&printtitle=false&pagenum=CENTER&fzr=true`) with header `Authorization: Bearer ScriptApp.getOAuthToken()` and `muteHttpExceptions:true`;
      - in `finally`, `DriveApp.getFileById(id).setTrashed(true)`;
    - **send:** `UrlFetchApp.fetch("https://api.telegram.org/bot<token>/sendDocument", {method:"post", payload:{chat_id:String(chatId), caption:title, document: blob}, muteHttpExceptions:true})`;
    - **result:** HTTP 200 → `{ok:true}`; 403, or a description containing `chat not found` → `{error:"BOT_CANT_MESSAGE"}`; anything else, or an exception → `{error:"EXPORT_FAILED"}` (logged with `console.error`).

- [ ] **Step 1: Write the failing tests.**
  - `toCsv({columns:[{label:"A",type:"text"},{label:"B",type:"money"}], rows:[["x,y",1.5],[null,null],['say "hi"',2]]})` = `"﻿A,B\r\n\"x,y\",1.5\r\n,\r\n\"say \"\"hi\"\"\",2\r\n"`;
  - `safeFileName("Truck Stats/101 é", "pdf")` = `"truck-stats-101--.pdf"`;
  - `validateExport` returns `BAD_EXPORT` for a bad format, a row-length mismatch, or 6 tables, and `EXPORT_TOO_BIG` for 5,001 rows.
  - **handler:**
    - an approved export → `sendExport` is called with `chatId 111` and `fileName` ending `.xlsx`, and the reply is `{status:"sent"}`;
    - `rateLimit` false → `TOO_MANY`;
    - `sendExport` returns `BOT_CANT_MESSAGE` → `{status:"error",code:"BOT_CANT_MESSAGE"}`;
    - an unapproved user exporting → `not_approved`, and `sendExport` is not called.
  - **build:** add `sendExport_` and `rateLimit_` to the required names.
- [ ] **Step 2: Run** `node --test`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the `exports.js` and handler routing, then `main.js`.
- [ ] **Step 4: Run** `node tools/build-apps-script.js; node --test`. Expected: all pass.

---

### Task 6: Page — download panel, editing, empty blocks, drivers

**Files:**
- Create: `web/edits.js`
- Modify: `web/api.js`, `web/app.js`, `web/styles.css`, `web/index.html` (add `exports.js`, `edits.js` before `api.js`)
- Test: `tests/edits-web.test.js`

**Interfaces:**
- **`web/edits.js`:** `var Edits`:
  - `formFromLoad(load) -> {broker, loadNo, dates, lane, dh, loaded, rate}` (text fields from `load.cells` trimmed; numbers from `load.dh`, `loaded`, `rate`; null becomes `""`);
  - `validate(form) -> {ok:true, values} | {ok:false, message}`, with the same rules and messages as the script's `validateValues`;
  - `errorText(code, message) -> string`, using the Global Constraints copy.
- **`web/api.js`:** `Api.send(payload) -> Promise<response>` adds `initData` and POSTs like `load`.
  - **Dev mode `?dev=1`:** `edit=1` sets `me.canEdit = true` on the sample data. `Api.send` then:
    - for `action:"edit"`, applies update/add/delete to the in-memory sample data, re-computing `cells` and numbers, and resolves `{status:"ok", saved:true, ...data}`. `?devfail=CODE` makes it resolve that error instead;
    - for `action:"export"`, resolves `{status:"sent"}` after 600 ms (`?devfail=BOT_CANT_MESSAGE` tests the error).
- **`web/app.js`:**
  - **Header:** the ⤓ button (`data-action="download"`, `aria-label="Download"`) opens a panel:
    - What: `Everything` and the context scope from §4.1, with the scope label;
    - three buttons `Excel (.xlsx)`, `PDF` and `CSV`;
    - status line `Preparing file…` → `Sent to your chat with the bot`, or the error text.
  - **Load details:** when `me.canEdit`, the `Edit` and `Delete` buttons. The edit form has fields Broker, Load #, Dates, Lane, DH, Loaded and Rate (numbers use `inputmode="decimal"`), with `Save` and `Cancel`.
  - **Delete** uses `Telegram.WebApp.showConfirm("Delete this load from the sheet?", ok => …)`, falling back to `window.confirm` outside Telegram.
  - **Truck page:** `+ Add load` when `me.canEdit` and that week's block has `emptyRows > 0`, otherwise the note `This week is full — add a row in the sheet`.
  - **After a successful edit:** replace `state.data`, pop the form or details screen, and show `Saved` for 2 s.
  - **Empty blocks:**
    - the Week screen lists every `blocks` entry for that week; one with no loads shows `No loads yet`;
    - the truck page's weeks are the weeks where that truck has a block;
    - its loads list shows `No loads yet` when empty.
  - **Drivers:** load rows, search results and load details show `load.driver` (with `Truck` in details as `<id> · <load.driver>`).

- [ ] **Step 1: Write the failing tests** for `Edits`:
  - `formFromLoad` on the K&K load = `{broker:"K&K", loadNo:"70001", dates:"2 - 3", lane:"KY - PA", dh:100, loaded:400, rate:2000}`;
  - `validate` mirrors the four `validateValues` cases from Task 4;
  - `errorText("CHANGED_SINCE_LOADED")` returns the exact copy;
  - `errorText("BAD_VALUES", "Fill in Broker or Load #")` returns the message.
- [ ] **Step 2: Run** them and confirm they FAIL. Implement `web/edits.js`. Run `node --test`; expected: all pass.
- [ ] **Step 3: Build the UI** in `app.js`, `api.js`, `styles.css` and `index.html` as described above.
- [ ] **Step 4: Check it in the browser** at 390×844 (`preview_start miniapp`).
  - **Downloads** on `?dev=1&edit=1`: ⤓ on the Week tab offers `Everything` and `Week 6 – 12 Apr`; PDF shows `Preparing file…` and then `Sent to your chat with the bot`. `?dev=1&devfail=BOT_CANT_MESSAGE` shows `Open the bot chat, press Start, then try again.`
  - **Edit:** truck 101 → FOXTROT → Edit, change Rate to `3100`, Save → `Saved`, and the truck card gross becomes `$10,300`.
  - **Add:** `+ Add load` with Broker `ZULU`, Rate `1000` → 5 loads.
  - **Delete:** delete ZULU after the confirm → 4 loads.
  - **Errors:** `?dev=1&edit=1&devfail=CHANGED_SINCE_LOADED` → the exact copy. Without `edit=1`, there are no Edit, Delete or Add buttons.
  - **Driver:** with K17 → `202 / ALI` in a regenerated sample, search `ali` → 4 results showing `202 · ALI`. Skip if the sample doesn't have it; the Task 2 unit test covers it.
  - **Clean screens:** no `NaN`, `undefined` or `Infinity` on any screen (`get_page_text`); dark and light both readable.

---

### Task 7: Repo, setup guide and privacy scan

**Files:**
- Create: `.gitignore`, `README.md`, `.github/workflows/pages.yml`, `tools/scan-private.js`
- Modify: `SETUP.md`

**Interfaces:**
- Produces: `node tools/scan-private.js data/Sheet2.csv`.
  - It parses the CSV with `findBlocks` and collects the tokens:
    - broker names of 4 or more characters, case-sensitive, trimmed;
    - load numbers of 4 or more characters;
    - driver names (each word of 3 or more letters);
    - truck numbers of 3 or more digits.
  - It searches every file from `git ls-files` (or, before git exists, every file not ignored by `.gitignore`), matching each token as a whole word (word boundaries).
  - It prints `path:line: token` for each hit and exits 1 when there is any hit, otherwise prints `No real data found in N files` and exits 0.

- [ ] **Step 1: Write `.gitignore`:**
  ```
  data/
  .superpowers/
  docs/2026-12-01-truck-stats-miniapp-design.md
  docs/superpowers/plans/2026-12-01-truck-stats-miniapp.md
  .claude/settings.local.json
  *.csv
  !tests/**/*.csv
  node_modules/
  ```
- [ ] **Step 2: Write `.github/workflows/pages.yml`** to deploy `web/` on push to `main`, using `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` with `path: web`, and `actions/deploy-pages@v4`. Permissions: `pages: write`, `id-token: write`, `contents: read`.
- [ ] **Step 3: Write `README.md`**, about 40 lines: what the app is, the folder map, `node --test`, `node tools/serve.js` → `http://localhost:5173/web/index.html?dev=1` (`&edit=1` for editing), and a link to SETUP.md. It contains no real data.
- [ ] **Step 4: Update `SETUP.md`:**
  - **Step 6:** the GitHub page comes from this repo: Settings → Pages → Source **GitHub Actions**; edit `web/config.js` in the repo; the address is `https://sensat1onall.github.io/Spreadsheet-to-MiniApps/`.
  - **New steps:**
    - tick **Can edit** for editors;
    - downloads arrive in the bot chat (press Start in the chat once);
    - the `Change log` tab;
    - after pasting a new `Code.gs`, run **Mini App → Set up app tabs** and allow the new permissions (sending files, making temporary files), then deploy a **New version**.
  - **Troubleshooting:** add a row for every new message.
  - **Check:** re-run the guide-strings check from the base plan, now including the new copy.
- [ ] **Step 5: Create the repo and commit:**
  - `git init -b main`; `git remote add origin https://github.com/sensat1onall/Spreadsheet-to-MiniApps.git`; `git fetch origin main`; `git reset --soft origin/main` (keeps the owner's README commit as the parent);
  - set the local `user.name` and `user.email` from Global Constraints;
  - if the owner's README.md exists in `origin/main`, merge its text into ours (ours wins on layout, but keep their title line);
  - `git add -A`, then `git status`: no `data/`, `.superpowers/` or excluded docs may be staged;
  - run `node tools/scan-private.js data/Sheet2.csv`. Expected: `No real data found…`, exit 0. On any hit, fix the file (made-up value), re-add, and re-run;
  - `git commit -m "Truck Stats Mini App: Telegram mini app over the dispatch sheet"`, with the attribution trailer from the session's system reminder.
- [ ] **Step 6: Run** `node --test`. Expected: all pass. The push itself happens after the final review.
