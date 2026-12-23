/**
 * বিসমিল্লাহ টেলিকম — Customer Due Tracker (Google Apps Script Backend)
 *
 * Tabs managed automatically:
 * - Customers
 * - Payments
 * - Summary
 *
 * Security:
 * Set DEFAULT_PIN below OR set a Script Property named "SHOP_PIN"
 * in Project Settings -> Script properties. Leave empty ("") for no PIN.
 */

var DEFAULT_PIN = "";
var SPREADSHEET_ID = "1by-JPYVvo4i9wJ_MnXVf6-VaqlZVi3AgbuZ8x-VQwQk";
var CUSTOMERS_SHEET = "Customers";
var PAYMENTS_SHEET = "Payments";
var SUMMARY_SHEET = "Summary";
var SETTINGS_SHEET = "Settings";

// Leave App_PIN / Master_PIN blank in repo; configure actual PINs inside the live Sheet's Settings tab or Script Properties.
var SETTINGS_HEADERS = ["Config_Key", "Config_Value"];
var DEFAULT_SETTINGS_ROWS = [
  ["Shop_Name", "বিসমিল্লাহ টেলিকম"],
  ["Currency", "৳"],
  ["Timezone", "Asia/Dhaka"],
  ["App_PIN", ""],
  ["Master_PIN", ""]
];

var CUSTOMER_HEADERS = [
  "id",
  "name",
  "phone",
  "product",
  "address",
  "notes",
  "totalDue",
  "months",
  "typicalEmi",
  "lastEmi",
  "lmonthPct",
  "saleDate",
  "firstDueDate",
  "createdAt",
  "updatedAt",
  "marketPrice",
  "downPayment",
  "interestRate",
  "customSchedule",
  "buyingPrice"
];

var PAYMENT_HEADERS = [
  "id",
  "customerId",
  "amount",
  "paymentDate",
  "method",
  "note",
  "createdAt"
];

function readSettings_(ss) {
  var out = {};
  var sheet = ss ? ss.getSheetByName(SETTINGS_SHEET) : null;
  if (!sheet || sheet.getLastRow() < 2) return out;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0] === null || rows[i][0] === undefined ? "" : rows[i][0]).trim();
    if (!key) continue;
    var val = rows[i][1] === null || rows[i][1] === undefined ? "" : String(rows[i][1]).trim();
    out[key] = val;
  }
  return out;
}

function publicSettings_(settingsMap, pins) {
  var s = settingsMap || {};
  var p = pins || {};
  return {
    shopName: s.Shop_Name || "বিসমিল্লাহ টেলিকম",
    currency: s.Currency || "৳",
    timezone: s.Timezone || "Asia/Dhaka",
    pinRequired: Boolean(p.appPin || p.masterPin)
  };
}

function getSheetPins_(ss) {
  var appPin = "";
  var masterPin = "";
  var s = readSettings_(ss);
  var keys = Object.keys(s);
  for (var i = 0; i < keys.length; i++) {
    var lower = String(keys[i]).toLowerCase();
    var val = String(s[keys[i]] || "").trim();
    if (!val) continue;
    if (lower === "app_pin" && !appPin) appPin = val;
    if (lower === "master_pin" && !masterPin) masterPin = val;
  }
  try {
    var props = PropertiesService.getScriptProperties();
    if (!appPin) appPin = String(props.getProperty("APP_PIN") || props.getProperty("SHOP_PIN") || "").trim();
    if (!masterPin) masterPin = String(props.getProperty("MASTER_PIN") || "").trim();
  } catch (e) {}
  if (!appPin && String(DEFAULT_PIN || "").trim() !== "") {
    appPin = String(DEFAULT_PIN || "").trim();
  }
  return { appPin: appPin, masterPin: masterPin };
}

function checkPin_(ss, providedPin) {
  var pins = getSheetPins_(ss);
  var pinStr = String(providedPin || "").trim();
  if (!pins.appPin && !pins.masterPin) {
    return { pinType: "none", unlockDays: 1 };
  }
  if (pins.masterPin && pinStr === pins.masterPin) {
    return { pinType: "master", unlockDays: 30 };
  }
  if (pins.appPin && pinStr === pins.appPin) {
    return { pinType: "daily", unlockDays: 1 };
  }
  throw new Error("Invalid PIN. Please enter the correct PIN.");
}

function saveSettings_(ss, payload) {
  var sheet = ss.getSheetByName(SETTINGS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(SETTINGS_SHEET);
  }
  var keyRowMap = {};
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      var k = String(keys[i][0] || "").trim().toLowerCase();
      if (k) keyRowMap[k] = i + 2;
    }
  }

  function upsertSettingRow(configKey, configValue, asText) {
    var lower = String(configKey).toLowerCase();
    var targetRow = keyRowMap[lower];
    if (targetRow) {
      var cell = sheet.getRange(targetRow, 2);
      if (asText) cell.setNumberFormat("@");
      cell.setValue(configValue);
    } else {
      sheet.appendRow([configKey, configValue]);
      var appendedRow = sheet.getLastRow();
      keyRowMap[lower] = appendedRow;
      if (asText) sheet.getRange(appendedRow, 2).setNumberFormat("@");
    }
  }

  if (payload && payload.appPin !== undefined && payload.appPin !== null) {
    var pinStr = String(payload.appPin).trim();
    if (!/^\d{4,8}$/.test(pinStr)) {
      throw new Error("App PIN must be 4 to 8 digits.");
    }
    upsertSettingRow("App_PIN", pinStr, true);
  }

  if (payload && payload.shopName !== undefined && payload.shopName !== null) {
    var nameStr = String(payload.shopName).trim();
    if (nameStr) {
      upsertSettingRow("Shop_Name", nameStr, false);
    }
  }

  SpreadsheetApp.flush();
  return publicSettings_(readSettings_(ss), getSheetPins_(ss));
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDateCell_(val, tz) {
  if (val === null || val === undefined || val === "") return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz || "Asia/Dhaka", "yyyy-MM-dd");
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s;
}

function formatIsoTimestamp_(val) {
  if (val === null || val === undefined || val === "") return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val);
}

function ensureSheetWithHeaders_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  var created = false;
  if (!sheet) {
    sheet = ss.insertSheet(name);
    created = true;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange
      .setBackground("#0284C7")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold");
    sheet.setFrozenRows(1);
    created = true;
  } else if (sheet.getLastColumn() < headers.length) {
    var existingCols = sheet.getLastColumn();
    var missing = headers.slice(existingCols);
    if (missing.length > 0) {
      var addRange = sheet.getRange(1, existingCols + 1, 1, missing.length);
      addRange.setValues([missing])
        .setBackground("#0284C7")
        .setFontColor("#FFFFFF")
        .setFontWeight("bold");
    }
  }
  return { sheet: sheet, created: created };
}

function getSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function setupSheets() {
  var ss = getSpreadsheet_();

  var cInfo = ensureSheetWithHeaders_(ss, CUSTOMERS_SHEET, CUSTOMER_HEADERS);
  var pInfo = ensureSheetWithHeaders_(ss, PAYMENTS_SHEET, PAYMENT_HEADERS);

  if (cInfo.created) {
    cInfo.sheet.setColumnWidths(1, CUSTOMER_HEADERS.length, 120);
    cInfo.sheet.setColumnWidth(2, 160);
    cInfo.sheet.setColumnWidth(4, 160);
    cInfo.sheet.setColumnWidth(5, 200);
    cInfo.sheet.setColumnWidth(6, 200);
    cInfo.sheet.getRange("C2:C").setNumberFormat("@");
    cInfo.sheet.getRange("G2:G").setNumberFormat("৳#,##0");
    cInfo.sheet.getRange("I2:J").setNumberFormat("৳#,##0");
    cInfo.sheet.getRange("L2:M").setNumberFormat("@");
    cInfo.sheet.getRange("P2:Q").setNumberFormat("৳#,##0");
    cInfo.sheet.getRange("T2:T").setNumberFormat("৳#,##0");
  }

  if (pInfo.created) {
    pInfo.sheet.setColumnWidths(1, PAYMENT_HEADERS.length, 130);
    pInfo.sheet.setColumnWidth(6, 220);
    pInfo.sheet.getRange("C2:C").setNumberFormat("৳#,##0");
    pInfo.sheet.getRange("D2:D").setNumberFormat("@");
  }

  var summary = ss.getSheetByName(SUMMARY_SHEET);
  if (!summary) {
    summary = ss.insertSheet(SUMMARY_SHEET, 0);
    summary.getRange("A1:B1").setValues([["বিসমিল্লাহ টেলিকম — Due Summary", "Value"]]);
    summary.getRange("A1:B1")
      .setBackground("#0284C7")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold");
    summary.getRange("A2:B6").setValues([
      ["Total Customers", "=COUNTA(Customers!A2:A)"],
      ["Total Financed / Due Amount", "=SUM(Customers!G2:G)"],
      ["Total Collected", "=SUM(Payments!C2:C)"],
      ["Remaining Customer Due", "=B3-B4"],
      ["Total Payment Entries", "=COUNTA(Payments!A2:A)"]
    ]);
    summary.getRange("B3:B5").setNumberFormat("৳#,##0");
    summary.getRange("B2").setNumberFormat("#,##0");
    summary.getRange("B6").setNumberFormat("#,##0");
    summary.setColumnWidth(1, 240);
    summary.setColumnWidth(2, 160);
    summary.setFrozenRows(1);
  }

  var settingsSheet = ss.getSheetByName(SETTINGS_SHEET);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SETTINGS_SHEET);
  }
  if (settingsSheet.getLastRow() === 0) {
    settingsSheet.getRange(1, 1, 1, 2).setValues([SETTINGS_HEADERS]);
    settingsSheet.getRange(1, 1, 1, 2)
      .setBackground("#1E293B")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center");
    settingsSheet.getRange(2, 1, DEFAULT_SETTINGS_ROWS.length, 2).setValues(DEFAULT_SETTINGS_ROWS);
    settingsSheet.getRange(2, 2, DEFAULT_SETTINGS_ROWS.length, 1).setNumberFormat("@");
    settingsSheet.setColumnWidth(1, 180);
    settingsSheet.setColumnWidth(2, 200);
    settingsSheet.setFrozenRows(1);
  }

  return ss;
}

function parseJsonArrayCell_(val) {
  if (!val) return null;
  try {
    var parsed = JSON.parse(String(val));
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch (e) {
    return null;
  }
}

function readCustomers_(ss) {
  var sheet = ss.getSheetByName(CUSTOMERS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var tz = readSettings_(ss).Timezone || "Asia/Dhaka";
  var cols = Math.min(CUSTOMER_HEADERS.length, Math.max(15, sheet.getLastColumn()));
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, cols).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    var mp = (r.length > 15 && r[15] !== "" && r[15] !== null && r[15] !== undefined) ? Math.round(Number(r[15]) || 0) : "";
    var dp = (r.length > 16 && r[16] !== "" && r[16] !== null && r[16] !== undefined) ? Math.round(Number(r[16]) || 0) : "";
    var rate = (r.length > 17 && r[17] !== "" && r[17] !== null && r[17] !== undefined) ? Number(r[17]) : "";
    var customSched = r.length > 18 ? parseJsonArrayCell_(r[18]) : null;
    var bp = (r.length > 19 && r[19] !== "" && r[19] !== null && r[19] !== undefined) ? Math.round(Number(r[19]) || 0) : "";
    var rawPhone = String(r[2] || "").trim();
    if (/^\d{10}$/.test(rawPhone)) rawPhone = "0" + rawPhone;
    out.push({
      id: String(r[0]),
      name: String(r[1] || ""),
      phone: rawPhone,
      product: String(r[3] || ""),
      address: String(r[4] || ""),
      notes: String(r[5] || ""),
      totalDue: Math.round(Number(r[6]) || 0),
      months: Math.max(1, Math.round(Number(r[7]) || 1)),
      typicalEmi: Math.round(Number(r[8]) || 0),
      lastEmi: Math.round(Number(r[9]) || 0),
      lmonthPct: Number(r[10] === "" ? 75 : r[10]),
      saleDate: formatDateCell_(r[11], tz),
      firstDueDate: formatDateCell_(r[12], tz),
      createdAt: formatIsoTimestamp_(r[13]),
      updatedAt: formatIsoTimestamp_(r[14]),
      marketPrice: mp,
      downPayment: dp,
      interestRate: rate,
      customSchedule: customSched,
      buyingPrice: bp
    });
  }
  return out;
}

function readPayments_(ss) {
  var sheet = ss.getSheetByName(PAYMENTS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var tz = readSettings_(ss).Timezone || "Asia/Dhaka";
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, PAYMENT_HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    out.push({
      id: String(r[0]),
      customerId: String(r[1] || ""),
      amount: Math.round(Number(r[2]) || 0),
      paymentDate: formatDateCell_(r[3], tz),
      method: String(r[4] || "Cash"),
      note: String(r[5] || ""),
      createdAt: formatIsoTimestamp_(r[6])
    });
  }
  return out;
}

function customerToRow_(c) {
  return [
    String(c.id || ""),
    String(c.name || ""),
    String(c.phone || ""),
    String(c.product || ""),
    String(c.address || ""),
    String(c.notes || ""),
    Math.round(Number(c.totalDue) || 0),
    Math.max(1, Math.round(Number(c.months) || 1)),
    Math.round(Number(c.typicalEmi) || 0),
    Math.round(Number(c.lastEmi) || 0),
    Number(c.lmonthPct === undefined || c.lmonthPct === "" ? 75 : c.lmonthPct),
    String(c.saleDate || ""),
    String(c.firstDueDate || ""),
    String(c.createdAt || new Date().toISOString()),
    String(c.updatedAt || new Date().toISOString()),
    (c.marketPrice !== "" && c.marketPrice !== undefined && c.marketPrice !== null) ? Math.round(Number(c.marketPrice) || 0) : "",
    (c.downPayment !== "" && c.downPayment !== undefined && c.downPayment !== null) ? Math.round(Number(c.downPayment) || 0) : "",
    (c.interestRate !== "" && c.interestRate !== undefined && c.interestRate !== null) ? Number(c.interestRate) : "",
    (Array.isArray(c.customSchedule) && c.customSchedule.length > 0) ? JSON.stringify(c.customSchedule) : "",
    (c.buyingPrice !== "" && c.buyingPrice !== undefined && c.buyingPrice !== null) ? Math.round(Number(c.buyingPrice) || 0) : ""
  ];
}

function paymentToRow_(p) {
  return [
    String(p.id || ""),
    String(p.customerId || ""),
    Math.round(Number(p.amount) || 0),
    String(p.paymentDate || ""),
    String(p.method || "Cash"),
    String(p.note || ""),
    String(p.createdAt || new Date().toISOString())
  ];
}

function findRowIndexById_(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var target = String(id);
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === target) return i + 2;
  }
  return -1;
}

function upsertCustomer_(ss, c) {
  if (!c || !c.id) throw new Error("Customer id is required");
  var sheet = ss.getSheetByName(CUSTOMERS_SHEET);
  var rowValues = customerToRow_(c);
  var rowIdx = findRowIndexById_(sheet, c.id);
  var targetRow = rowIdx > 0 ? rowIdx : sheet.getLastRow() + 1;
  sheet.getRange(targetRow, 3).setNumberFormat("@");
  sheet.getRange(targetRow, 12, 1, 2).setNumberFormat("@");
  sheet.getRange(targetRow, 1, 1, CUSTOMER_HEADERS.length).setValues([rowValues]);
  return c;
}

function deleteCustomer_(ss, customerId) {
  if (!customerId) throw new Error("customerId is required");
  var cSheet = ss.getSheetByName(CUSTOMERS_SHEET);
  var rowIdx = findRowIndexById_(cSheet, customerId);
  if (rowIdx > 0) {
    cSheet.deleteRow(rowIdx);
  }
  var pSheet = ss.getSheetByName(PAYMENTS_SHEET);
  var pLast = pSheet.getLastRow();
  if (pLast >= 2) {
    var cIds = pSheet.getRange(2, 2, pLast - 1, 1).getValues();
    for (var i = cIds.length - 1; i >= 0; i--) {
      if (String(cIds[i][0]) === String(customerId)) {
        pSheet.deleteRow(i + 2);
      }
    }
  }
}

function addPayment_(ss, p) {
  if (!p || !p.id || !p.customerId) throw new Error("Payment id and customerId are required");
  var sheet = ss.getSheetByName(PAYMENTS_SHEET);
  var existing = findRowIndexById_(sheet, p.id);
  var rowValues = paymentToRow_(p);
  var targetRow = existing > 0 ? existing : sheet.getLastRow() + 1;
  sheet.getRange(targetRow, 4).setNumberFormat("@");
  sheet.getRange(targetRow, 1, 1, PAYMENT_HEADERS.length).setValues([rowValues]);
  return p;
}

function buildIdRowMap_(sheet) {
  var map = {};
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return map;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    var key = String(ids[i][0] || "");
    if (key) map[key] = i + 2;
  }
  return map;
}

function bulkUpsertCustomers_(ss, customers) {
  if (!customers.length) return;
  var sheet = ss.getSheetByName(CUSTOMERS_SHEET);
  var idMap = buildIdRowMap_(sheet);
  var newRows = [];
  var newRowIdxById = {};
  for (var i = 0; i < customers.length; i++) {
    var c = customers[i];
    if (!c || !c.id) continue;
    var cid = String(c.id);
    var rowValues = customerToRow_(c);
    var rowIdx = idMap[cid];
    if (rowIdx > 0) {
      sheet.getRange(rowIdx, 3).setNumberFormat("@");
      sheet.getRange(rowIdx, 12, 1, 2).setNumberFormat("@");
      sheet.getRange(rowIdx, 1, 1, CUSTOMER_HEADERS.length).setValues([rowValues]);
    } else if (newRowIdxById[cid] !== undefined) {
      newRows[newRowIdxById[cid]] = rowValues;
    } else {
      newRowIdxById[cid] = newRows.length;
      newRows.push(rowValues);
    }
  }
  if (newRows.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 3, newRows.length, 1).setNumberFormat("@");
    sheet.getRange(startRow, 12, newRows.length, 2).setNumberFormat("@");
    sheet.getRange(startRow, 1, newRows.length, CUSTOMER_HEADERS.length).setValues(newRows);
  }
}

function bulkUpsertPayments_(ss, payments) {
  if (!payments.length) return;
  var sheet = ss.getSheetByName(PAYMENTS_SHEET);
  var idMap = buildIdRowMap_(sheet);
  var newRows = [];
  var newRowIdxById = {};
  for (var i = 0; i < payments.length; i++) {
    var p = payments[i];
    if (!p || !p.id || !p.customerId) continue;
    var pid = String(p.id);
    var rowValues = paymentToRow_(p);
    var rowIdx = idMap[pid];
    if (rowIdx > 0) {
      sheet.getRange(rowIdx, 4).setNumberFormat("@");
      sheet.getRange(rowIdx, 1, 1, PAYMENT_HEADERS.length).setValues([rowValues]);
    } else if (newRowIdxById[pid] !== undefined) {
      newRows[newRowIdxById[pid]] = rowValues;
    } else {
      newRowIdxById[pid] = newRows.length;
      newRows.push(rowValues);
    }
  }
  if (newRows.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 4, newRows.length, 1).setNumberFormat("@");
    sheet.getRange(startRow, 1, newRows.length, PAYMENT_HEADERS.length).setValues(newRows);
  }
}

function deletePayment_(ss, paymentId) {
  if (!paymentId) throw new Error("paymentId is required");
  var pSheet = ss.getSheetByName(PAYMENTS_SHEET);
  var rowIdx = findRowIndexById_(pSheet, paymentId);
  if (rowIdx > 0) {
    pSheet.deleteRow(rowIdx);
  }
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.action) {
    return jsonOut_({ ok: false, error: "GET API requests are disabled. Use POST." });
  }
  return jsonOut_({ ok: true, service: "বিসমিল্লাহ টেলিকম Customer Due Tracker" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (lockErr) {
    return jsonOut_({ ok: false, error: "Server busy, please try again." });
  }

  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var ss = setupSheets();
    var auth = checkPin_(ss, body.pin);
    var action = String(body.action || "sync");

    if (action === "verifyPin") {
      return jsonOut_({ ok: true, verified: true, auth: auth });
    }

    if (action === "sync") {
      var pins = getSheetPins_(ss);
      return jsonOut_({
        ok: true,
        auth: auth,
        customers: readCustomers_(ss),
        payments: readPayments_(ss),
        settings: publicSettings_(readSettings_(ss), pins),
        serverTime: new Date().toISOString()
      });
    }

    if (action === "saveSettings") {
      var updatedSettings = saveSettings_(ss, body);
      return jsonOut_({
        ok: true,
        auth: auth,
        settings: updatedSettings,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "upsertCustomer") {
      var savedCustomer = upsertCustomer_(ss, body.customer);
      return jsonOut_({
        ok: true,
        customer: savedCustomer,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "deleteCustomer") {
      deleteCustomer_(ss, body.customerId);
      return jsonOut_({
        ok: true,
        customerId: body.customerId,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "addPayment") {
      var savedPayment = addPayment_(ss, body.payment);
      return jsonOut_({
        ok: true,
        payment: savedPayment,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "deletePayment") {
      deletePayment_(ss, body.paymentId);
      return jsonOut_({
        ok: true,
        paymentId: body.paymentId,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "bulkPush") {
      var customers = Array.isArray(body.customers) ? body.customers : [];
      var payments = Array.isArray(body.payments) ? body.payments : [];
      bulkUpsertCustomers_(ss, customers);
      bulkUpsertPayments_(ss, payments);
      var bulkPins = getSheetPins_(ss);
      return jsonOut_({
        ok: true,
        auth: auth,
        customers: readCustomers_(ss),
        payments: readPayments_(ss),
        settings: publicSettings_(readSettings_(ss), bulkPins),
        serverTime: new Date().toISOString()
      });
    }

    return jsonOut_({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}
