# Spreadsheet to MiniApps — Truck Stats

A Telegram Mini App that shows a truck dispatcher's weekly load statistics, read live from a Google Sheet. Only people the owner approves can open it. They can download the data as Excel, PDF or CSV (the bot sends the file to their chat), and people with **Can edit** can fix, add and delete loads.

**To set it up, follow [SETUP.md](SETUP.md)** (click-by-click, no coding).

## How it works

- **Google Sheet (data):** the dispatcher keeps filling it as always — one block per truck per week (`truck / driver` + week, `BROKER … RATE` rows, `TOTAL`). The app finds the blocks itself.
- **Apps Script** (`apps-script/Code.gs`, pasted into a small control spreadsheet in the owner's Drive):
  - checks each request really comes from Telegram and from an approved person;
  - reads the sheet and returns the data;
  - writes edits back into the load cells, with a change log;
  - turns downloads into files and sends them with the bot.
- **The page** (`web/`): published to GitHub Pages by `.github/workflows/pages.yml`. It holds no data and no secrets.

## Folders

| Path | What's there |
|---|---|
| `apps-script/src/` | Script source, one file per job (`parse`, `dataset`, `auth`, `users`, `edits`, `exports`, `handler`, `main`, …) |
| `apps-script/Code.gs` | All of `src/` in one file, built by `node tools/build-apps-script.js` |
| `web/` | The Mini App page (plain HTML/CSS/JS, no build step) |
| `tests/` | Node tests, with **made-up** sample data in the sheet's real layout |
| `tools/` | Local preview server, sample-data builder, CSV checker, pre-push privacy scan |
| `docs/` | Design notes |
| `dev/sample-data.json` | Made-up data for the local preview |

## Working on it

```
node --test                         # run all tests
node tools/build-apps-script.js     # rebuild apps-script/Code.gs after changing apps-script/src/
node tools/serve.js                 # preview at http://localhost:5173/web/index.html?dev=1
```

- **Preview options:** add `&edit=1` to try editing, or `&devfail=CHANGED_SINCE_LOADED` (any error code) to see error messages.
- **`web/config.js` on `main`** holds the live Apps Script `/exec` address once the owner sets it. Pull before pushing so it isn't overwritten.
- **Real data never goes in this repository.** Before pushing, run `node tools/scan-private.js <path to a CSV download of the sheet>`. It fails if any broker, load number, driver or truck number from the real sheet appears in a file git would publish.
