# Google Sheets Setup Guide — Shohag Shop Customer Due Tracker

Connect the app to your own Google Sheet in about 2 minutes so you can view, back up, and sync customer due records across phones.

---

## Step 1: Create a Google Sheet
1. Go to [Google Sheets](https://sheets.google.com) and create a **Blank spreadsheet**.
2. Name it something clear, such as `Shohag Shop Customer Due`.

## Step 2: Add the Apps Script Backend
1. In the spreadsheet menu, open **Extensions → Apps Script**.
2. Delete any existing code in `Code.gs`.
3. Open [`apps-script/Code.gs`](apps-script/Code.gs) from this folder, copy the entire file, and paste it into the Apps Script editor.
4. *(PIN protection)* Keep `App_PIN` blank in the repo; after the first run creates the `Settings` tab, enter your live PIN directly inside the Sheet's `Settings` tab (or set `APP_PIN` in **Project Settings → Script properties**).
5. Click **Save** (`Ctrl + S`).

## Step 3: Initialize Tabs & Deploy as Web App
1. *(Optional)* In the toolbar dropdown, select `setupSheets` and click **Run** once to create the `Summary`, `Customers` (including internal `buyingPrice` column), `Payments`, and `Settings` tabs immediately (the first sync also creates them automatically).
   - If Google asks for authorization, click **Review permissions → Choose your Google account → Advanced → Go to ... (unsafe) → Allow**.
2. Click **Deploy → New deployment**.
3. Click the gear icon next to **Select type** and choose **Web app**.
4. Set:
   - **Description**: `Shohag Shop Due API`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. Click **Deploy**, authorize if prompted, and copy the **Web app URL** (it looks like `https://script.google.com/macros/s/.../exec`).

## Step 4: Connect in the App
1. Open the **Customer Due Tracker** app on desktop or mobile.
2. Open **Google Sheet Sync** (from the lock screen or **Settings** tab).
3. Paste your **Apps Script Web App URL** and **Shop PIN**, then tap **Connect & Sync**.

> **Tip:** On local dev hosts (`localhost` / `127.0.0.1`), **Test Data** mode is isolated from **Live Sync** mode, so sample data never touches your Google Sheet. Production deployments run in **Live Sync** mode only.

---

## How Live-Only Sync Works
- Live customer and payment records are **always loaded directly from Google Sheets into memory** (no offline record caching in `localStorage` or Service Worker).
- Adding, editing, or deleting a customer or payment requires an active internet connection and writes directly to Google Sheets before updating the UI.
- If you edit `Code.gs` later, deploy a new version (`Deploy → Manage deployments → Edit → New version → Deploy`, or `clasp deploy -i <deploymentId>`) so the same Web App URL stays active.
