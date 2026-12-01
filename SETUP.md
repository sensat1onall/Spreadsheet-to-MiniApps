# Setting up your Truck Stats Mini App

You do this once. It takes about 30–40 minutes. At the end, you and the people you approve can open your truck stats from a button in your Telegram bot. From the app they can download the data as Excel, PDF or CSV, and the people you allow can fix, add and delete loads.

**You'll need:**
- Telegram on your phone.
- Your own Google account: the one that can edit your friend's sheet.
- Your GitHub repository `sensat1onall/Spreadsheet-to-MiniApps` (it already holds this code).
- The file `apps-script/Code.gs` from this project.

---

## Step 1 — Create the bot (in Telegram)

1. In Telegram, search for **@BotFather** (it has a blue check mark) and open it.
2. Send `/newbot`.
3. Choose a name, for example `Truck Stats`.
4. Choose a username. It must end in `bot`, for example `my_truckstats_bot`.
5. BotFather replies with a **token** that looks like `123456789:AAH...`. Keep it private: anyone who has it controls your bot. You'll paste it in step 3.

## Step 2 — Create the control spreadsheet (in your own Google account)

1. Go to **sheets.google.com**, signed in to *your* Gmail (the one that can edit your friend's sheet).
2. Create a **blank** spreadsheet and name it `Truck Stats App`.
3. Click **Extensions → Apps Script**. A code editor opens in a new tab.
4. Delete everything in the editor.
5. Open `apps-script/Code.gs` (in Notepad, or on GitHub with the **Raw** button). Select all (Ctrl+A), copy (Ctrl+C), and paste it into the editor.
6. Click **Save** (the disk icon), then close the Apps Script tab.
7. Reload the spreadsheet tab. After a few seconds, a new menu called **Mini App** appears next to **Help**.

## Step 3 — Fill in the settings

1. Click **Mini App → Set up app tabs**.
   - The first time, Google asks for permission. Click **Continue** and choose your account.
   - If you see "Google hasn't verified this app", click **Advanced → Go to … (unsafe) → Allow**. This warning appears because the script is your own, not a published app.
   - Google then lists what the script may do, in its own words. The lines sound broad; here is why each is there:
     - *"See, edit, create, and delete all your Google Sheets spreadsheets"*: to read your friend's sheet, save changes made in the app, and keep the app's tabs in this control sheet.
     - *"See, edit, create, and delete all of your Google Drive files"*: to make a temporary spreadsheet for each Excel or PDF download and move it to the trash right after.
     - *"Connect to an external service"*: to talk to Telegram (sending files through your bot).
     - *"Display and run third-party web content in prompts and sidebars…"*: for the **Mini App** menu and its pop-ups.
   - The script runs only in your account and only does those things. Nobody else gets these permissions.
   - If nothing seems to happen after you allow it, click **Mini App → Set up app tabs** again.
2. Four new tabs appear: **App Settings**, **App Users**, **Trucks** and **Change log**.
3. Open your friend's sheet in another browser tab and copy its address from the address bar.
4. In **App Settings**, paste that address in column B next to **Data sheet link**.
5. Optional: next to **Contact for access requests**, type your Telegram username (for example `@yourname`). People waiting for approval will see it.
6. Click **Mini App → Set bot token**, paste the token from step 1, and click **OK**.

## Step 4 — Check that the app reads your sheet

1. Click **Mini App → Check my sheet** (allow Google's permission prompt if it asks).
2. A summary appears with your trucks, weeks and loads. It should also say **Bot token: set** and **Telegram check: OK**.
3. If it lists **Problems found**, see *Troubleshooting* at the end.
4. The **Trucks** tab now lists every truck. The fee is 2.5% for every truck. To use a different fee for one truck, type it in its **Fee %** cell (for example `3%`). Leave the cell empty to keep 2.5%.

## Step 5 — Publish the script as a web app

1. Click **Extensions → Apps Script**.
2. Click the blue **Deploy** button (top right), then **New deployment**.
3. Click the gear icon next to "Select type" and choose **Web app**.
4. Fill it in like this:
   - **Description:** `Truck Stats`
   - **Execute as:** **Me** (your email)
   - **Who has access:** **Anyone**
5. Click **Deploy** (allow it if Google asks). Copy the **Web app URL**; it ends in `/exec`.

"Anyone" only means anyone can reach the address. The script sends data only to people you've ticked in **App Users**, and only when the request really comes from your Telegram bot.

## Step 6 — Put the app page online (from your GitHub repository, free)

1. Open **github.com/sensat1onall/Spreadsheet-to-MiniApps**.
2. Go to **Settings → Pages**. Under "Build and deployment" → **Source**, choose **GitHub Actions**.
3. Go back to the repository's main page, open the `web` folder, click `config.js`, then the pencil icon (**Edit**). Replace `PASTE_WEB_APP_URL_HERE` with the `/exec` URL from step 5, keeping the quotes around it. Click **Commit changes**.
4. Open the **Actions** tab. Within a minute or two, the "Publish app page" run turns green.
5. Your app page is now at **`https://sensat1onall.github.io/Spreadsheet-to-MiniApps/`**.

Only the files in `web` are published as the page. They hold no load data and no secrets.

## Step 7 — Connect the bot to the page

1. In @BotFather, send `/mybots` and choose your bot.
2. Tap **Bot Settings → Menu Button → Configure menu button**.
3. Send the address from step 6.
4. When it asks for a title, send `Stats`.

## Step 8 — Approve yourself

1. Open your bot in Telegram, tap **Start**, then tap the **Stats** button (bottom left).
2. You'll see **Waiting for approval**. This is expected.
3. In the control spreadsheet, open the **App Users** tab. Your row is there: tick **Approved**, and also tick **Can edit** so you can change loads from the app.
4. Close the app in Telegram and open it again. Your stats appear.

## Step 9 — Approve the others

1. Send people your bot's link: `t.me/<your_bot_username>`.
2. When they open it, tap **Start** and then **Stats**, they appear in **App Users** with the boxes unticked.
3. Tick **Approved** to let them in. Also tick **Can edit** only for people who may change loads. Untick a box, or delete the row, to take it away.
4. **Last seen** shows when each person last opened the app.

---

## Downloading the data

1. In the app, tap **⤓** (top right).
2. Under **What**, choose **Everything**, or what you're looking at: the week on the Week tab, the truck on a truck page, or your search results.
3. Tap **Excel (.xlsx)**, **PDF** or **CSV**. The app shows **Preparing file…**, then **Sent to your chat with the bot**: the file is waiting in your chat with the bot.
   - **Excel and PDF** contain the loads plus summary tables (weeks, months, brokers and lanes, when you choose Everything).
   - **CSV** contains the loads only.
4. Each person gets the file in **their own** chat with the bot, so everyone must have tapped **Start** in the bot chat once.

## Changing loads from the app (people with Can edit)

- **Fix a load:** open it, tap **Edit**, change any field, and tap **Save**. The change goes straight into your friend's sheet.
- **Delete a load:** open it, tap **Delete**, and confirm. Its cells in the sheet are cleared; the RPM formula and TOTAL rows are never touched.
- **Add a load:** open a truck and choose the week, then tap **+ Add load**. It fills the first empty row of that week's block. If the block has no empty row left, the app says **This week is full — add a row in the sheet**.
- **New weeks and new trucks** are still created in the spreadsheet as before. A new block with no loads shows **No loads yet** in the app, so you can fill it from your phone.
- **Every change** is written to the **Change log** tab (time, who, what it was before and after), so you can undo anything by hand.
- **If the sheet changed in the meantime** (someone typed in it while you had the app open), the app refuses to overwrite it and asks you to refresh first.

## Day to day

- **Filling the sheet:** keep filling your friend's sheet exactly as before. The app reads it every time it opens; tap **↻** to refresh.
- **New trucks:** a new truck shows up in the app by itself. Run **Mini App → Check my sheet** only if you want to give it a fee other than 2.5%.
- **Fee and target RPM:** change the default fee or the target RPM in **App Settings**. RPM at or above the target gets a green dot; below it, a red dot. Changes show the next time the app opens.
- **Tabs to skip:** if your friend's sheet has a copy or template tab with the same blocks, type its name next to **Tabs to ignore** in **App Settings**, so it isn't counted twice.

## When the code is updated

1. **Script first:** paste the new `apps-script/Code.gs` into the Apps Script editor (replacing everything) and click **Save**.
2. Reload the control spreadsheet and click **Mini App → Set up app tabs**. This adds any new columns or tabs, and Google asks you to allow any new permissions.
3. Click **Deploy → Manage deployments**, then the pencil icon. Under **Version**, choose **New version**, then click **Deploy**. The URL stays the same.
4. **The page** updates by itself when the code in your GitHub repository changes. Your `web/config.js` keeps your `/exec` URL.

## Troubleshooting

| You see | What to do |
|---|---|
| Open this from the Telegram bot | You opened the page in a normal browser. Use the **Stats** button in your bot. |
| Waiting for approval | Tick that person's **Approved** box in **App Users**, then they reopen the app. |
| The app isn't set up yet (bot token missing). | Run **Mini App → Set bot token**. |
| The data sheet link is missing in App Settings. | Paste your friend's sheet address next to **Data sheet link**. |
| The data sheet can't be opened — check access | Your Google account can no longer open your friend's sheet, or the link is wrong. Open the link yourself; if it fails, ask your friend to share it with you again. |
| Couldn't confirm your Telegram account. Close and reopen the app. | Close the app and open it again. If you switched to a new bot, run **Set bot token** with the new token. |
| The app's address isn't set yet (config.js). | Do step 6.3 again (paste the `/exec` URL into `web/config.js` on GitHub). |
| Couldn't load — check your connection. | Check the internet. If that's fine, check that the URL in `config.js` ends with `/exec` and that **Who has access** is **Anyone** (step 5). |
| Something went wrong on the server. Try again in a minute. | In Apps Script, open **Executions** on the left, find the failed run and send me its error. |
| You can view but not edit. Ask the owner to tick Can edit for you. | Tick that person's **Can edit** box in **App Users**; they reopen the app. |
| This load was changed in the sheet since you opened the app. Refresh and try again. | Someone changed that row in the sheet. Tap **↻**, check the load, and edit again. |
| That row isn't a load in the sheet anymore. Refresh and try again. | Rows were moved or cleared in the sheet. Tap **↻** and try again. |
| This week is full — add a row in the sheet | Insert an empty row inside that week's block in the sheet (above TOTAL), then add the load. |
| The sheet is busy. Try again in a moment. | Someone else was saving at the same moment. Try again. |
| Please wait a few seconds before the next download. | Downloads are limited to one every 10 seconds per person. |
| That's too much data for one file. Try a smaller selection. | Choose a week or a truck instead of Everything. |
| Couldn't make the file. Try again in a minute. | Try again. If it keeps happening, check **Executions** in Apps Script and send me the error. |
| Open the bot chat, press Start, then try again. | The bot can't message you until you tap **Start** in its chat (or you blocked it). |
| Check my sheet: *Couldn't read week label "…" (… row N)* | Fix that orange week cell so it looks like `6 - 12 aprel` or `30march - 5aprel`. |
| Check my sheet: *Week labels differ in … row N* | One block in that row names a different week from the others. Fix its orange cell. |
| Check my sheet: *Totals differ for …* | That block's TOTAL row doesn't match the loads above it: usually a TOTAL formula is missing a row, or a load has a typo. |

## What stays private

- **Your friend's sheet** is read by your script and changed only when someone you ticked **Can edit** saves a change, only in the load cells, and every change is logged in **Change log**. It is never shared.
- **The control spreadsheet** is visible only to you. The bot token is stored inside the script, not in any cell.
- **Downloads** go only to the chat of the person who asked for them, and only if they're approved.
- **The GitHub repository and page** are public, but they hold no load data and no secrets: only the code, and the script's address, which refuses anyone you haven't approved.
