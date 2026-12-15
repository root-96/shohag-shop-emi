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
4. *(Optional PIN protection)* Change `var DEFAULT_PIN = "";` at the top of `Code.gs` to your own secret PIN (for example, `var DEFAULT_PIN = "4820";`), or add a Script Property named `SHOP_PIN` under **Project Settings → Script properties**.
5. Click **Save** (`Ctrl + S`).

## Step 3: Initialize Tabs & Deploy as Web App
1. *(Optional)* In the toolbar dropdown, select `setupSheets` and click **Run** once to create the `Summary`, `Customers`, and `Payments` tabs immediately (the first sync also creates them automatically).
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
2. Tap the **Mode** button in the top-right header (`Test Data` / `Live Sync`).
3. Switch to **Live Sync**, paste your **Apps Script Web App URL** and **Shop PIN** (if set), then tap **Connect & Sync** (or **Push Live Data** if you already entered real customers in Live Sync mode).

> **Tip:** **Test Data** mode is completely separate from **Live Sync** mode, so experimenting with sample customers never modifies your Google Sheet.

---

## How Offline Sync Works
- Every customer add/edit and payment collection saves **immediately** on your phone (`localStorage`), so the app works even with no mobile internet.
- Changes made while offline are stored in a **Pending sync** queue and automatically pushed to your Google Sheet when you reconnect or tap the **Sync** icon.
- If you ever edit `Code.gs` later, choose **Deploy → Manage deployments → Edit (pencil) → New version → Deploy** so the same Web App URL stays active.
