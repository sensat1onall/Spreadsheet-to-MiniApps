# Truck Stats Mini App — Downloads, Editing and Publishing (design addition)

Date: 2026-12-01
Status: draft, waiting for the owner's approval
Builds on: `docs/2026-12-01-truck-stats-miniapp-design.md` (the "base design"). Everything there still holds unless this document changes it.

## 1. Intent and why

After seeing the plan, the owner asked for three more things:

1. **Download** all the data from the Mini App as `.csv`, `.pdf` and `.xlsx`, so they can keep, send or print it.
2. **Edit** the data from the Mini App, so loads can be fixed or entered from a phone without opening the spreadsheet.
3. **Publish the project** to their GitHub repository `https://github.com/sensat1onall/Spreadsheet-to-MiniApps`.

## 2. Decisions made by the owner (2026-12-01)

- **Downloads:** the bot sends the file into the person's Telegram chat with the bot. (Inside Telegram on phones, the page cannot reliably save files itself.)
- **Who can edit:** chosen per person, with a **Can edit** checkbox in `App Users`. Everyone else only views.
- **What editing covers:** change any field of an existing load, add a load into an empty row of an existing week block, and clear (delete) a load. New weeks and new trucks are still created in the spreadsheet by hand.
- **GitHub:** the repository is **public**. Push the code only. Real load data stays on the owner's computer, and the real loads in the test files are replaced with made-up ones.

## 3. Changes to the base design

- **Base anti-goal changed:** "The app writes anything to the data spreadsheet" is replaced by: the app writes **only** the seven typed-in cells of a load row (BROKER, LOAD#, DATE, STATE, DH, LOADED, RATE) inside a detected block, only for people with **Can edit**, and every write is logged. It never touches RPM formulas, TOTAL rows, titles, headers, loose cells, or anything outside blocks.
- **Base non-goal "Editing loads" is removed.** "Exports" is removed too.
- **Truck numbers:** the real sheet shows the same driver under different truck numbers over time (one driver appears under four truck numbers). The app keeps grouping by truck number, as the sheet headers do. (Claude's call; flagged to the owner.)
- **Driver per load (changes the base design):** each load carries the driver named on **its own** block's title (`load.driver`). A truck's label (`<truck> · <driver>`) still shows its latest driver. Search, load rows, load details and every export use the load's own driver, so searching an earlier driver's name finds their loads. (Claude's call, from the builder check: one real truck changed drivers mid-year.)
- **Week rows whose labels disagree (changes the base design):** in the real sheet, one row has an empty block still labelled with the previous week while the other blocks name the new week.
  - The week of a row is the label used by **most** blocks in that row. On a tie, it's the first block with loads, then the first block.
  - Every block in the row belongs to that week.
  - "Check my sheet" (and `tools/check-csv.js`) warns: `Week labels differ in <tab> row <n>: "<odd label>" (truck <id>) vs "<chosen label>"`. (Claude's call.)
- **Empty blocks are shown:** a truck that has a block in a week but no loads yet appears on that week's screen as "No loads yet", and its truck page includes that week, so loads can be added to it from the phone. The dataset lists every block (§5.1), including empty ones.
- **Week labels with no month** (the real sheet has `16 - 22` between November weeks) take their month from the neighbouring weeks:
  - start = previous dated week's start + 7 days, if that date's day equals the label's start day;
  - otherwise, the next dated week's start − 7 days, if its day matches;
  - otherwise the label is unreadable, as before. (Claude's call.)

## 4. Downloads

### 4.1 What the person does

A **Download** button (⤓) in the header opens a small panel.

**What**, two choices:
- **Everything**: all loads, plus the summary tables.
- **What's on screen**:
  - on the Week tab: that week;
  - on a truck page: that truck, all weeks;
  - on Search: the current results;
  - on Trucks or Stats: same as Everything.

**Format**, three buttons: **Excel (.xlsx)**, **PDF**, **CSV**.

After tapping a format, the panel shows "Preparing file…". When the bot has sent the file, it shows **"Sent to your chat with the bot"**. If Telegram refuses because the person never pressed Start in the bot chat, it shows **"Open the bot chat, press Start, then try again."**

### 4.2 What's in the files

**Loads table** (the base of every format). Columns:
`Week | Truck | Driver | Broker | Load # | Dates | Delivered | Lane | DH | Loaded | Total miles | Rate | RPM | Loaded RPM | Fee`
- Numbers are real numbers, not text, so Excel can add them up.
- Loads with no rate yet have empty money cells.

**Summary tables** (only for Everything, and for "What's on screen" on a truck page):
- **Weeks:** one row per truck per week, with `Week | Truck | Driver | Loads | Gross | Miles | DH | Loaded miles | RPM | Loaded RPM | Deadhead % | Fee`.
- **Months:** one row per month, then one row per truck in that month, with the same numbers.
- **Brokers:** one row per broker, with `Broker | Loads | Gross | Miles | RPM | Loaded RPM | Last used`.
- **Lanes:** one row per lane, with `Lane | Loads | Gross | Miles | RPM | Loaded RPM | Last used`.

**By format:**
- **.xlsx:** one worksheet per table, in this order: Loads, Weeks, Months, Brokers, Lanes. Bold, frozen header row, money as `$#,##0.00`, miles as `#,##0`, percent as `0%`.
- **.pdf:** the same tables, in landscape, fitted to page width. A title line on top: `Truck Stats — <what> — generated <date>`.
- **.csv:** the Loads table only (a CSV file holds one table). UTF-8 with a BOM so Excel opens it with the right characters.
- **File name:** `truck-stats-<what>-<yyyy-mm-dd>.<ext>`, for example `truck-stats-everything-2026-12-01.xlsx`, `truck-stats-truck-101-…`, `truck-stats-week-2026-04-06-…`.

### 4.3 How it works

- The page builds the tables from the dataset it already has, using the same `Stats` functions the screens use. That way there is no second copy of the math in Apps Script.
- It POSTs `{ initData, action: "export", format, title, fileName, tables: [{ name, columns: [{ label, type }], rows }] }`, where type is `text | money | miles | number | percent | date`.
- **The script:**
  1. verifies initData and checks the person is **approved** (exports need approval only, not Can edit);
  2. checks the request size: at most 5 tables, 5,000 rows per table and 30 columns; otherwise `EXPORT_TOO_BIG`;
  3. allows at most 1 export per person per 10 seconds (CacheService); otherwise `TOO_MANY`;
  4. builds the file:
     - **csv:** built in the script as text;
     - **xlsx and pdf:** the script creates a temporary spreadsheet in the owner's Drive, writes and formats the tables, and exports it through Google's export URL with `ScriptApp.getOAuthToken()`. Then it moves the temporary file to the trash in a `finally` block, so it's cleaned up even after an error;
  5. sends it with the Bot API `sendDocument` to `chat_id = the requester's Telegram ID` (from the verified initData, never from the request body). The caption is the title line;
  6. answers `{ status: "sent" }`, or `{ status: "error", code: "BOT_CANT_MESSAGE" }` when Telegram answers 403 or "chat not found", or `{ status: "error", code: "EXPORT_FAILED" }` otherwise.
- The script only ever sends a file to the person asking for it. The page builds the content, but a person can only receive data they're already allowed to see.
- **New Google permissions:** sending files and making the temporary spreadsheet need extra permissions (`script.external_request`, `drive`). The owner allows them once after updating the script (SETUP gets a step for this).

## 5. Editing

### 5.1 Who and what

- **`App Users` gets a 7th column, `Can edit` (a checkbox).** "Set up app tabs" adds the header and checkboxes to an existing tab without touching other columns. A person without the column, or with it unticked, cannot edit.
- **The dataset gains:**
  - `me: { canEdit }`;
  - for every load:
    - `ref: { tab, row, col }`, where row is the 1-based sheet row and col is the 1-based BROKER column of its block;
    - `cells`: the seven typed-in cells exactly as the sheet displays them, untrimmed and not upper-cased. This is what `expected` is built from;
    - `driver`;
  - for every block, including empty ones, `blocks: [{ tab, headerRow, col, weekKey, truck, driver, emptyRows }]`, where emptyRows counts the free load rows.

### 5.2 What the person does

- **Load details** (Can edit only):
  - **Edit** opens a form: Broker, Load #, Dates (free text like `6 - 7`), Lane (free text like `TX - GA`), DH, Loaded, Rate. **Save** writes it; **Cancel** goes back.
  - **Delete** asks "Delete this load from the sheet?" (`Telegram.WebApp.showConfirm`), then clears it.
- **Truck page** (Can edit only): **+ Add load** opens the same empty form for this truck and week. It's hidden when that week's block has no empty row; a note says "This week is full — add a row in the sheet".
- After a save or delete, the app shows the fresh data that the server sends back, plus a short "Saved" message.
- **Validation in the form (also re-checked by the script):**
  - DH, Loaded and Rate must be numbers ≥ 0, or empty;
  - text fields hold at most 60 characters;
  - at least Broker or Load # must be filled in.

### 5.3 How it works

- POST `{ initData, action: "edit", op: "update" | "add" | "delete", ref | block, expected, values }`.
  - `expected` = the load's `cells`, exactly as the page received them.
  - `values` = the new seven values (for update/add).
- **The script, inside `LockService` (with `tryLock(10000)`):**
  1. Verify initData. The person must be approved **and** have Can edit; otherwise `NOT_ALLOWED`.
  2. Re-read the target tab and run `findBlocks` on it now.
     - For update/delete, the target `{row, col}` must be a load row of a block found right now: between that block's header row and its TOTAL row. Otherwise `NOT_A_LOAD_ROW`.
     - For add, the block must still exist at `{tab, headerRow, col}`; the target is its first empty load row. If there is none, `BLOCK_FULL`.
  3. **Check-before-write (update/delete):** the row's current seven values must equal `expected`, compared after trimming, with numbers compared as numbers. Otherwise `CHANGED_SINCE_LOADED`, and the app says "This load was changed in the sheet since you opened the app. Refresh and try again."
  4. Write the seven cells.
     - Text fields (BROKER, LOAD#, DATE, STATE) are written so they show exactly as typed. A cell formatted as plain text gets the raw value; any other cell gets the value with a leading apostrophe. This stops `6 - 7` from turning into a date, `=…`/`+…` from turning into a formula, and `00012345` from losing its zeros.
     - DH, LOADED and RATE are written as numbers, or cleared when empty.
     - Delete clears the seven cells.
     - The RPM formula cell is never written.
  5. Append to a **`Change log`** tab in the control spreadsheet: `Time | Telegram ID | Name | Action | Tab | Row | Truck | Week | Before (7 values) | After (7 values)`. The owner can undo by hand from it.
  6. Answer `{ status: "ok", ...fresh dataset }`, re-read after the write.
- Edits never insert or delete sheet rows (that would shift the other trucks' blocks), and never create blocks.

## 6. Publishing to GitHub

- **Turn the project folder into a git repository:**
  - remote `origin` = the owner's repo; branch `main`, on top of its existing "Initial commit" (README);
  - commit author `sensat1onall <sensat1onall@users.noreply.github.com>`, so no personal email is published.
- **`.gitignore` keeps out:** `data/` (the owner's CSV), `.superpowers/`, and any `*.csv` outside `tests/`.
- **Before the first push, no real data may remain in tracked files:**
  - the test fixture is rewritten with made-up trucks, drivers, brokers, load numbers, lanes and money (same block layout and edge cases), and the expected numbers in the tests are recomputed;
  - `dev/sample-data.json` is regenerated from the made-up fixture;
  - the two base documents (the design and the plan) quote real loads and expected totals, so they stay local only, listed in `.gitignore`. This addition and SETUP contain no real data and are published.
  - A last check searches the files to be pushed for every broker name, load number, driver name and truck number in `data/Sheet2.csv`. The push only happens if nothing is found.
- **README.md:** what the app is, the folder layout, how to run the tests (`node --test`) and the local preview (`node tools/serve.js`), and a link to SETUP.md.
- **Pushing:** Git for Windows may open a GitHub sign-in window the first time. The owner signs in there; Claude never handles the password.
- **The app page is served from this same repo.** A GitHub Actions workflow (`.github/workflows/pages.yml`) publishes the `web/` folder to GitHub Pages on every push to `main`. The owner sets Settings → Pages → Source to **GitHub Actions** once.
  - The page address becomes `https://sensat1onall.github.io/Spreadsheet-to-MiniApps/`.
  - The owner edits `web/config.js` in the repo to hold the `/exec` URL. That URL isn't secret: the public page needs it anyway.
  - SETUP step 6 is rewritten for this; there's no second repo. (Claude's call, from the builder check.)
- **The app isn't live yet** (the owner hasn't done SETUP), so there's no rollout order to protect. SETUP still says: update and re-approve the script first, then push page changes.

## 7. Testing

- **Pure functions get Node tests (made-up fixture):**
  - the export table builders (`Exports.tables(ds, scope)`);
  - the CSV writer;
  - the edit request validator;
  - `cellWriteValue(field, value, isTextFormat)`;
  - the expected-values comparison;
  - the "is this a load row of a block" check;
  - the change-log row builder;
  - the handler routing for `export`/`edit` (approved vs Can edit vs not approved; `BLOCK_FULL`, `CHANGED_SINCE_LOADED`, `NOT_A_LOAD_ROW`, `TOO_MANY`, `EXPORT_TOO_BIG`), with the sheet writes, Drive and Telegram sending passed in as fakes;
  - the month-from-neighbours label rule (`16 - 22` between `9 - 15 november` and `23 - 29 NOVEMBER`).
- **Rules from the builder check, tested on the made-up fixture:**
  - a row with disagreeing labels takes the majority label and gives the warning;
  - a block one row above the others with a month-less label merges into its neighbours' week;
  - loads keep their own block's driver;
  - empty blocks appear in `blocks`.
- **Real data, run locally and never pushed:** `node tools/check-csv.js data/Sheet2.csv` must report 35 weeks, no unreadable labels, no totals mismatches, and exactly one "Week labels differ" warning (the October row).
- **Browser check (dev mode):**
  - the download panel;
  - the edit form, add and delete, against a fake local "server" (`?dev=1&edit=1`) that applies edits to the sample data in memory;
  - every error message.
- **Real end-to-end check by the owner after deploying:** one download of each format arrives in Telegram; one edit appears in the sheet and in `Change log`.

## 8. Left to the builder

- The exact look of the download panel and the edit form, within the existing style.
- How the temporary spreadsheet is formatted beyond §4.2.
- The file split inside `apps-script/src/` and `web/`.

## 9. Calls Claude made (for the owner to check)

- What "What's on screen" means on each tab (§4.1).
- CSV holds the Loads table only. The summaries are in Excel and PDF.
- At most 1 download per person every 10 seconds.
- Every change is logged in a `Change log` tab in your control sheet.
- Editing never adds sheet rows. A full week says so instead.
- Truck stats stay grouped by truck number, but each load keeps the driver named on its own week.
- When the week labels in a row disagree, the app uses the one most blocks have and warns you about the odd one.
- Trucks with an empty block in a week show "No loads yet", so you can add loads to it from your phone.
- The app page is published from your new repo by an automatic GitHub step; no second repo.
- A week label without a month takes the month from its neighbours.
- The base design and plan documents stay off GitHub, because they quote your real loads.
