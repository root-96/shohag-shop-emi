// === PURE DOMAIN FUNCTIONS ===
function formatTaka(amount) {
  var n = Math.round(Number(amount) || 0);
  return n.toLocaleString("en-IN");
}

function parseIsoDate(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3])
  };
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  var lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] || 30;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function addDaysIso(isoDate, daysToAdd) {
  var add = Math.trunc(Number(daysToAdd) || 0);
  if (typeof Temporal !== "undefined" && Temporal.PlainDate) {
    try {
      return Temporal.PlainDate.from(isoDate).add({ days: add }).toString();
    } catch (e) {}
  }
  var p = parseIsoDate(isoDate);
  if (!p) return isoDate;
  var d = new Date(Date.UTC(p.year, p.month - 1, p.day + add));
  return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
}

function addMonthsIso(isoDate, monthsToAdd) {
  var add = Math.trunc(Number(monthsToAdd) || 0);
  if (typeof Temporal !== "undefined" && Temporal.PlainDate) {
    try {
      return Temporal.PlainDate.from(isoDate).add({ months: add }, { overflow: "constrain" }).toString();
    } catch (e) {}
  }
  var p = parseIsoDate(isoDate);
  if (!p) return isoDate;
  var totalMonths = (p.year * 12 + (p.month - 1)) + add;
  var targetYear = Math.floor(totalMonths / 12);
  var targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  var maxDay = daysInMonth(targetYear, targetMonth);
  var targetDay = Math.min(p.day, maxDay);
  return targetYear + "-" + pad2(targetMonth) + "-" + pad2(targetDay);
}

function daysBetweenIso(fromIso, toIso) {
  if (typeof Temporal !== "undefined" && Temporal.PlainDate) {
    try {
      return Temporal.PlainDate.from(fromIso).until(Temporal.PlainDate.from(toIso), { largestUnit: "day" }).days;
    } catch (e) {}
  }
  var a = parseIsoDate(fromIso);
  var b = parseIsoDate(toIso);
  if (!a || !b) return 0;
  var utcA = Date.UTC(a.year, a.month - 1, a.day);
  var utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86400000);
}

function formatShortDate(isoDate) {
  var p = parseIsoDate(isoDate);
  if (!p) return String(isoDate || "");
  var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return p.day + " " + months[p.month - 1] + " " + p.year;
}

function todayIso() {
  if (typeof Temporal !== "undefined" && Temporal.Now && Temporal.Now.plainDateISO) {
    try {
      return Temporal.Now.plainDateISO().toString();
    } catch (e) {}
  }
  var d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function buildInstallmentSchedule(opts) {
  var totalDue = Math.max(0, Math.round(Number(opts.totalDue) || 0));
  var months = Math.max(1, Math.round(Number(opts.months) || 1));
  var firstDueDate = opts.firstDueDate || todayIso();
  var explicitTypical = Math.round(Number(opts.typicalEmi) || 0);
  var explicitLast = Math.round(Number(opts.lastEmi) || 0);
  var typical;
  var last;

  if (
    opts.typicalEmi !== undefined &&
    opts.lastEmi !== undefined &&
    explicitTypical >= 0 &&
    explicitLast >= 0 &&
    explicitTypical * (months - 1) + explicitLast === totalDue
  ) {
    typical = explicitTypical;
    last = explicitLast;
  } else {
    var lmonthPct = opts.lmonthPct === undefined || opts.lmonthPct === null ? 75 : Number(opts.lmonthPct);
    var lmonth = Math.min(100, Math.max(0, Number.isFinite(lmonthPct) ? lmonthPct : 75)) / 100;
    if (months === 1) {
      typical = totalDue;
      last = totalDue;
    } else {
      var denom = (months - 1) + lmonth;
      typical = denom > 0 ? Math.round(totalDue / denom) : 0;
      last = Math.max(0, totalDue - typical * (months - 1));
    }
  }

  var schedule = [];
  for (var i = 0; i < months; i++) {
    var isLast = i === months - 1;
    schedule.push({
      index: i + 1,
      dueDate: addMonthsIso(firstDueDate, i),
      expected: isLast ? last : typical,
      isLast: isLast
    });
  }
  return schedule;
}

function computeCustomerLedger(customer, allPayments, today) {
  var refToday = today || todayIso();
  var totalDue = Math.max(0, Math.round(Number(customer.totalDue) || 0));
  var payments = (allPayments || [])
    .filter(function (p) { return p && p.customerId === customer.id; })
    .slice()
    .sort(function (a, b) {
      if (a.paymentDate !== b.paymentDate) return a.paymentDate < b.paymentDate ? -1 : 1;
      return String(a.createdAt || "") < String(b.createdAt || "") ? -1 : 1;
    });

  var totalPaid = 0;
  for (var i = 0; i < payments.length; i++) {
    totalPaid += Math.max(0, Math.round(Number(payments[i].amount) || 0));
  }

  var remainingDue = Math.max(0, totalDue - totalPaid);
  var overpaid = Math.max(0, totalPaid - totalDue);

  var rawSchedule = buildInstallmentSchedule({
    totalDue: totalDue,
    months: customer.months,
    firstDueDate: customer.firstDueDate || customer.saleDate || refToday,
    typicalEmi: customer.typicalEmi,
    lastEmi: customer.lastEmi,
    lmonthPct: customer.lmonthPct
  });

  var pool = totalPaid;
  var schedule = [];
  var overdueAmount = 0;
  var dueTodayAmount = 0;
  var firstOverdue = null;
  var nextDue = null;

  for (var j = 0; j < rawSchedule.length; j++) {
    var item = rawSchedule[j];
    var paidHere = Math.min(item.expected, pool);
    pool = Math.max(0, pool - paidHere);
    var dueHere = Math.max(0, item.expected - paidHere);
    var state = dueHere === 0 ? "paid" : (paidHere > 0 ? "partial" : "unpaid");
    var daysDiff = daysBetweenIso(refToday, item.dueDate);
    var isOverdue = dueHere > 0 && item.dueDate < refToday;
    var isDueToday = dueHere > 0 && item.dueDate === refToday;
    var isDueSoon = dueHere > 0 && item.dueDate > refToday && daysDiff <= 7;

    if (isOverdue) {
      overdueAmount += dueHere;
      if (!firstOverdue) firstOverdue = { dueDate: item.dueDate, due: dueHere };
    }
    if (isDueToday) {
      dueTodayAmount += dueHere;
    }

    var row = {
      index: item.index,
      dueDate: item.dueDate,
      expected: item.expected,
      isLast: item.isLast,
      paid: paidHere,
      due: dueHere,
      state: state,
      daysDiff: daysDiff,
      isOverdue: isOverdue,
      isDueToday: isDueToday,
      isDueSoon: isDueSoon
    };
    schedule.push(row);
    if (!nextDue && dueHere > 0) {
      nextDue = row;
    }
  }

  var dueTillToday = overdueAmount + dueTodayAmount;
  var overdueDays = firstOverdue ? daysBetweenIso(firstOverdue.dueDate, refToday) : 0;
  var progressPct = totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 100;

  var statusCategory = "upcoming";
  if (remainingDue === 0) {
    statusCategory = "paid";
  } else if (overdueAmount > 0) {
    statusCategory = "overdue";
  } else if (nextDue && (nextDue.isDueToday || nextDue.isDueSoon)) {
    statusCategory = "due_soon";
  }

  var suggestedAmount = dueTillToday > 0 ? dueTillToday : (nextDue ? nextDue.due : 0);
  var lastPayment = payments.length ? payments[payments.length - 1] : null;

  return {
    customer: customer,
    payments: payments,
    paymentsDesc: payments.slice().reverse(),
    totalPaid: totalPaid,
    remainingDue: remainingDue,
    overpaid: overpaid,
    schedule: schedule,
    overdueAmount: overdueAmount,
    dueTodayAmount: dueTodayAmount,
    dueTillToday: dueTillToday,
    overdueDays: overdueDays,
    nextDue: nextDue,
    progressPct: progressPct,
    statusCategory: statusCategory,
    suggestedAmount: suggestedAmount,
    lastPayment: lastPayment
  };
}

function computeDashboardMetrics(ledgers, allPayments, today) {
  var refToday = today || todayIso();
  var thisMonth = refToday.slice(0, 7);
  var totalRemainingDue = 0;
  var totalFinanced = 0;
  var totalCollected = 0;
  var overdueCount = 0;
  var overdueTotal = 0;
  var dueSoonCount = 0;
  var dueSoonTotal = 0;
  var activeCount = 0;
  var paidCount = 0;

  for (var i = 0; i < ledgers.length; i++) {
    var l = ledgers[i];
    totalRemainingDue += l.remainingDue;
    totalFinanced += Math.max(0, Math.round(Number(l.customer.totalDue) || 0));
    totalCollected += l.totalPaid;
    if (l.statusCategory === "paid") {
      paidCount++;
    } else {
      activeCount++;
    }
    if (l.statusCategory === "overdue") {
      overdueCount++;
      overdueTotal += l.overdueAmount;
    } else if (l.statusCategory === "due_soon") {
      dueSoonCount++;
      dueSoonTotal += l.nextDue ? l.nextDue.due : 0;
    }
  }

  var collectedToday = 0;
  var collectedThisMonth = 0;
  var cashTotal = 0;
  var digitalTotal = 0;
  var payments = allPayments || [];
  for (var j = 0; j < payments.length; j++) {
    var p = payments[j];
    var amt = Math.max(0, Math.round(Number(p.amount) || 0));
    if (p.paymentDate === refToday) {
      collectedToday += amt;
    }
    if (String(p.paymentDate || "").slice(0, 7) === thisMonth) {
      collectedThisMonth += amt;
    }
    if (String(p.method || "Cash") === "Cash") {
      cashTotal += amt;
    } else {
      digitalTotal += amt;
    }
  }

  return {
    totalRemainingDue: totalRemainingDue,
    totalFinanced: totalFinanced,
    totalCollected: totalCollected,
    collectedToday: collectedToday,
    collectedThisMonth: collectedThisMonth,
    cashTotal: cashTotal,
    digitalTotal: digitalTotal,
    overdueCount: overdueCount,
    overdueTotal: overdueTotal,
    dueSoonCount: dueSoonCount,
    dueSoonTotal: dueSoonTotal,
    activeCount: activeCount,
    paidCount: paidCount
  };
}

function normalizeBdPhone(raw) {
  var cleaned = String(raw || "").trim().replace(/[\s\-().]/g, "");
  if (!cleaned) return null;
  if (cleaned.startsWith("+")) {
    var intl = cleaned.slice(1).replace(/\D/g, "");
    if (intl.length < 7) return null;
    return { wa: intl, tel: "+" + intl, display: cleaned };
  }
  var digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (/^01\d{9}$/.test(digits)) {
    return { wa: "88" + digits, tel: "+88" + digits, display: digits };
  }
  if (/^8801\d{9}$/.test(digits)) {
    return { wa: digits, tel: "+" + digits, display: "0" + digits.slice(3) };
  }
  return { wa: digits, tel: digits, display: digits };
}

function formatReceiptText(opts) {
  var shopName = (opts.shopName || "Shohag Shop").trim();
  var customer = opts.customer;
  var ledger = opts.ledger;
  var payment = opts.payment;
  var mode = opts.mode || "ledger";
  var lines = [];

  if (mode === "reminder") {
    lines.push("*" + shopName + "* — Installment Reminder");
    lines.push("Assalamu Alaikum " + customer.name + ",");
    lines.push("Item: " + customer.product);
    if (ledger.overdueAmount > 0) {
      lines.push("Overdue amount: ৳ " + formatTaka(ledger.overdueAmount) + " (" + ledger.overdueDays + " days)");
    } else if (ledger.nextDue) {
      lines.push("Upcoming EMI: ৳ " + formatTaka(ledger.nextDue.due) + " (Due: " + formatShortDate(ledger.nextDue.dueDate) + ")");
    }
    lines.push("Total remaining due: ৳ " + formatTaka(ledger.remainingDue));
    lines.push("Please pay at your earliest convenience. Thank you!");
    return lines.join("\n");
  }

  lines.push("*" + shopName + "*");
  lines.push(mode === "payment" ? "Payment Receipt" : "Customer Due Statement");
  lines.push("------------------------");
  lines.push("Customer: " + customer.name);
  lines.push("Item: " + customer.product);
  if (mode === "payment" && payment) {
    lines.push("Paid: ৳ " + formatTaka(payment.amount) + " (" + payment.method + ")");
    lines.push("Date: " + formatShortDate(payment.paymentDate));
    if (payment.note) lines.push("Note: " + payment.note);
    lines.push("------------------------");
  }
  lines.push("Total Due: ৳ " + formatTaka(customer.totalDue));
  lines.push("Total Paid: ৳ " + formatTaka(ledger.totalPaid));
  lines.push("Remaining Due: ৳ " + formatTaka(ledger.remainingDue));
  if (ledger.nextDue) {
    lines.push("Next Due: ৳ " + formatTaka(ledger.nextDue.due) + " (" + formatShortDate(ledger.nextDue.dueDate) + ")");
  }
  lines.push("Thank you!");
  return lines.join("\n");
}

function createDemoDataset(refToday) {
  var t = refToday || todayIso();
  var nowIso = t + "T10:00:00.000Z";

  function makeDemoCustomer(id, name, phone, product, address, notes, totalDue, months, lmonthPct, saleDate, firstDueDate) {
    var sched = buildInstallmentSchedule({ totalDue: totalDue, months: months, firstDueDate: firstDueDate, lmonthPct: lmonthPct });
    return {
      id: id,
      name: name,
      phone: phone,
      product: product,
      address: address,
      notes: notes,
      totalDue: totalDue,
      months: months,
      typicalEmi: sched[0] ? sched[0].expected : 0,
      lastEmi: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
      lmonthPct: lmonthPct,
      saleDate: saleDate,
      firstDueDate: firstDueDate,
      createdAt: nowIso,
      updatedAt: nowIso
    };
  }

  var customers = [
    makeDemoCustomer(
      "demo_cust_1",
      "Rafiqul Islam",
      "01712000111",
      "Walton Fridge 215L",
      "Bazar Road, Ward 3",
      "Guarantor: Karim Mia",
      28000,
      6,
      75,
      addMonthsIso(t, -2),
      addDaysIso(addMonthsIso(t, -1), -12)
    ),
    makeDemoCustomer(
      "demo_cust_2",
      "Kamrul Hasan",
      "01755000444",
      "Walton Split AC 1.5 Ton",
      "Hospital Road",
      "Shop owner reference",
      54000,
      9,
      75,
      addMonthsIso(t, -3),
      addDaysIso(addMonthsIso(t, -2), -5)
    ),
    makeDemoCustomer(
      "demo_cust_3",
      "Sadia Akter",
      "01819000222",
      "Samsung A15 5G",
      "Station Para",
      "",
      18000,
      4,
      75,
      addMonthsIso(t, -1),
      t
    ),
    makeDemoCustomer(
      "demo_cust_4",
      "Tanvir Ahmed",
      "01611000555",
      "Vision 43\" Google TV",
      "College Gate",
      "1st month cleared on time",
      32000,
      6,
      75,
      addMonthsIso(t, -2),
      addDaysIso(addMonthsIso(t, -1), 3)
    ),
    makeDemoCustomer(
      "demo_cust_5",
      "Mizanur Rahman",
      "01911000333",
      "Gazi 32\" Smart TV",
      "Notun Bazar",
      "Settled early",
      15000,
      3,
      75,
      addMonthsIso(t, -3),
      addMonthsIso(t, -2)
    )
  ];

  var tanvirFirst = customers[3].typicalEmi;
  var payments = [
    {
      id: "demo_pay_1",
      customerId: "demo_cust_1",
      amount: 3000,
      paymentDate: addDaysIso(t, -10),
      method: "Cash",
      note: "Partial 1st installment",
      createdAt: nowIso
    },
    {
      id: "demo_pay_2",
      customerId: "demo_cust_4",
      amount: tanvirFirst,
      paymentDate: t,
      method: "Nagad",
      note: "1st EMI paid today",
      createdAt: nowIso
    },
    {
      id: "demo_pay_3",
      customerId: "demo_cust_5",
      amount: 10000,
      paymentDate: addMonthsIso(t, -2),
      method: "bKash",
      note: "TrxID BK8291A",
      createdAt: nowIso
    },
    {
      id: "demo_pay_4",
      customerId: "demo_cust_5",
      amount: 5000,
      paymentDate: addMonthsIso(t, -1),
      method: "Cash",
      note: "Final payoff",
      createdAt: nowIso
    }
  ];

  return { customers: customers, payments: payments };
}
// === END PURE DOMAIN FUNCTIONS ===

(function () {
  var APP_VERSION = "v2.0.0";
  var APP_RELEASE_DATE = "15/12/2026";

  var STORAGE_KEYS = {
    MODE: "shohag_due_mode_v2",
    DEMO_CUSTOMERS: "shohag_due_demo_customers_v2",
    DEMO_PAYMENTS: "shohag_due_demo_payments_v2",
    LIVE_CUSTOMERS: "shohag_due_live_customers_v2",
    LIVE_PAYMENTS: "shohag_due_live_payments_v2",
    LIVE_QUEUE: "shohag_due_live_queue_v2",
    SETTINGS: "shohag_due_settings_v1",
    MOBILE_VIEW: "shohag_due_mobile_view",
    THEME: "shohag_due_theme",
    INSTALL_SEEN: "shohag_due_install_prompt_seen"
  };

  function safeReadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function generateId(prefix) {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return prefix + "_" + crypto.randomUUID().slice(0, 12);
    }
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function parseNumInput(val) {
    var cleaned = String(val === undefined || val === null ? "" : val).replace(/[,\s৳]/g, "");
    var n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function setupDialogLightDismissFallback() {
    if ("closedBy" in HTMLDialogElement.prototype) return;
    var dialogs = document.querySelectorAll('dialog[closedby="any"]');
    var outside = function (e, dlg) {
      var r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialogs.forEach(function (dlg) {
      var pressedOutside = false;
      dlg.addEventListener("pointerdown", function (e) {
        pressedOutside = dlg.open && outside(e, dlg);
      });
      dlg.addEventListener("pointerup", function (e) {
        if (pressedOutside && dlg.open && outside(e, dlg)) dlg.close();
        pressedOutside = false;
      });
    });
  }

  function mountApp() {
    var createApp = Vue.createApp;
    var ref = Vue.ref;
    var reactive = Vue.reactive;
    var computed = Vue.computed;
    var watch = Vue.watch;
    var nextTick = Vue.nextTick;
    var onMounted = Vue.onMounted;

    createApp({
      setup: function () {
        var today = ref(todayIso());
        var isOnline = ref(typeof navigator !== "undefined" ? navigator.onLine : true);

        var savedSettings = safeReadJson(STORAGE_KEYS.SETTINGS, {});
        var settings = reactive(Object.assign({
          shopName: "Shohag Shop",
          defaultLmonthPct: 75,
          sheetUrl: "",
          sheetPin: ""
        }, savedSettings));

        var initialMode = (function () {
          try {
            var stored = localStorage.getItem(STORAGE_KEYS.MODE);
            if (stored === "demo" || stored === "live") return stored;
          } catch (e) {}
          return settings.sheetUrl ? "live" : "demo";
        })();
        var appMode = ref(initialMode);

        // Migrate v1 local data into live storage if live storage is empty & v1 exists
        var legacyCustomers = safeReadJson("shohag_due_customers_v1", null);
        var legacyPayments = safeReadJson("shohag_due_payments_v1", null);
        if (legacyCustomers && !safeReadJson(STORAGE_KEYS.LIVE_CUSTOMERS, null)) {
          safeWriteJson(STORAGE_KEYS.LIVE_CUSTOMERS, legacyCustomers);
          safeWriteJson(STORAGE_KEYS.LIVE_PAYMENTS, legacyPayments || []);
        }

        // Seed demo storage on first launch if empty
        var demoCustomers = ref(safeReadJson(STORAGE_KEYS.DEMO_CUSTOMERS, null));
        var demoPayments = ref(safeReadJson(STORAGE_KEYS.DEMO_PAYMENTS, null));
        if (!Array.isArray(demoCustomers.value) || demoCustomers.value.length === 0) {
          var seed = createDemoDataset(today.value);
          demoCustomers.value = seed.customers;
          demoPayments.value = seed.payments;
          safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, seed.customers);
          safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, seed.payments);
        }
        if (!Array.isArray(demoPayments.value)) {
          demoPayments.value = [];
        }

        var liveCustomers = ref(safeReadJson(STORAGE_KEYS.LIVE_CUSTOMERS, []));
        var livePayments = ref(safeReadJson(STORAGE_KEYS.LIVE_PAYMENTS, []));
        var liveQueue = ref(safeReadJson(STORAGE_KEYS.LIVE_QUEUE, []));

        // Persist each mode separately
        watch(demoCustomers, function (val) { safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, val); }, { deep: true });
        watch(demoPayments, function (val) { safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, val); }, { deep: true });
        watch(liveCustomers, function (val) { safeWriteJson(STORAGE_KEYS.LIVE_CUSTOMERS, val); }, { deep: true });
        watch(livePayments, function (val) { safeWriteJson(STORAGE_KEYS.LIVE_PAYMENTS, val); }, { deep: true });
        watch(liveQueue, function (val) { safeWriteJson(STORAGE_KEYS.LIVE_QUEUE, val); }, { deep: true });
        watch(appMode, function (val) {
          try { localStorage.setItem(STORAGE_KEYS.MODE, val); } catch (e) {}
        });

        // Active mode accessors
        var activeCustomers = computed({
          get: function () { return appMode.value === "demo" ? demoCustomers.value : liveCustomers.value; },
          set: function (val) {
            if (appMode.value === "demo") demoCustomers.value = val;
            else liveCustomers.value = val;
          }
        });

        var activePayments = computed({
          get: function () { return appMode.value === "demo" ? demoPayments.value : livePayments.value; },
          set: function (val) {
            if (appMode.value === "demo") demoPayments.value = val;
            else livePayments.value = val;
          }
        });

        var modeLabel = computed(function () {
          return appMode.value === "demo" ? "Test Data" : "Live Sync";
        });

        // Responsive Mobile Cards / Table toggle
        var mobileTableView = ref((function () {
          try {
            var v = localStorage.getItem(STORAGE_KEYS.MOBILE_VIEW);
            return (v === "cards" || v === "table") ? v : "cards";
          } catch (e) {
            return "cards";
          }
        })());

        function toggleMobileTableView() {
          mobileTableView.value = mobileTableView.value === "cards" ? "table" : "cards";
          try { localStorage.setItem(STORAGE_KEYS.MOBILE_VIEW, mobileTableView.value); } catch (e) {}
        }

        // Tabs
        var tabs = [
          { id: "customers", label: "Customers", icon: "bi bi-people" },
          { id: "alerts", label: "Alerts", icon: "bi bi-exclamation-circle" },
          { id: "payments", label: "Payments", icon: "bi bi-cash-stack" },
          { id: "settings", label: "Settings", icon: "bi bi-sliders" }
        ];
        var activeTab = ref("customers");

        function onTabKeydown(e, idx) {
          var next = -1;
          if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
          else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === "Home") next = 0;
          else if (e.key === "End") next = tabs.length - 1;
          if (next < 0) return;
          e.preventDefault();
          activeTab.value = tabs[next].id;
          nextTick(function () {
            var el = document.getElementById("tab-" + tabs[next].id);
            if (el) el.focus();
          });
        }

        // Filters & Search
        var searchQuery = ref("");
        var filter = ref("all");
        var sortBy = ref("priority");
        var paymentMethodFilter = ref("all");
        var paymentSearchQuery = ref("");

        // Sync state
        var syncState = reactive({
          syncing: false,
          lastSyncedAt: "",
          lastError: ""
        });

        // PWA Install
        var canInstall = ref(Boolean(window.__deferredInstallPrompt));
        var showInstallBanner = ref(false);

        // Toast
        var toastElRef = ref(null);
        var toast = reactive({
          visible: false,
          message: "",
          type: "success",
          receiptCustomerId: null,
          receiptPayment: null
        });
        var toastTimer = null;

        // Theme (System / Light / Dark)
        var darkMql = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
        var systemTheme = ref(darkMql && darkMql.matches ? "dark" : "light");
        var themeMode = ref((function () {
          try {
            var s = localStorage.getItem(STORAGE_KEYS.THEME);
            return (s === "light" || s === "dark") ? s : "system";
          } catch (e) {
            return "system";
          }
        })());
        var resolvedTheme = computed(function () {
          return themeMode.value === "system" ? systemTheme.value : themeMode.value;
        });
        var themeOptions = [
          { value: "system", label: "System" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" }
        ];

        function applyThemeToDom(mode) {
          var scheme = (mode === "light" || mode === "dark") ? mode : "light dark";
          var meta = document.querySelector('meta[name="color-scheme"]');
          if (meta) meta.content = scheme;
          var isDark = mode === "dark" ? true : (mode === "light" ? false : systemTheme.value === "dark");
          document.documentElement.setAttribute("data-bs-theme", isDark ? "dark" : "light");
        }

        function applyThemeChoice(mode) {
          themeMode.value = mode;
          try {
            if (mode === "light" || mode === "dark") {
              localStorage.setItem(STORAGE_KEYS.THEME, mode);
            } else {
              localStorage.removeItem(STORAGE_KEYS.THEME);
            }
          } catch (e) {}
          applyThemeToDom(mode);
        }

        function toggleTheme() {
          var target = resolvedTheme.value === "dark" ? "light" : "dark";
          applyThemeChoice(target === systemTheme.value ? "system" : target);
        }

        // Dialog refs
        var syncDialogRef = ref(null);
        var customerDialogRef = ref(null);
        var paymentDialogRef = ref(null);
        var detailDialogRef = ref(null);
        var receiptDialogRef = ref(null);
        var custNameInputRef = ref(null);
        var custProductInputRef = ref(null);
        var custTotalDueInputRef = ref(null);
        var payAmountInputRef = ref(null);
        var importFileRef = ref(null);

        // Form states
        var customerForm = reactive({
          id: "",
          name: "",
          phone: "",
          product: "",
          address: "",
          notes: "",
          calcMode: false,
          marketPrice: "",
          downPayment: "",
          interestRate: "19",
          totalDue: "",
          months: 6,
          lmonthPct: 75,
          customSplit: false,
          typicalEmi: 0,
          lastEmi: 0,
          saleDate: todayIso(),
          firstDueDate: addMonthsIso(todayIso(), 1),
          firstDueTouched: false
        });
        var customerErrors = reactive({ name: "", product: "", totalDue: "" });

        var paymentTargetId = ref("");
        var paymentForm = reactive({
          amount: "",
          paymentDate: todayIso(),
          method: "Cash",
          note: "",
          openReceipt: false
        });
        var paymentError = ref("");

        var detailCustomerId = ref("");
        var detailTab = ref("schedule");
        var confirmDeleteCustomerId = ref(null);
        var confirmDeletePaymentId = ref(null);

        var receiptState = reactive({
          customerId: "",
          payment: null,
          mode: "ledger"
        });

        var settingsDraft = reactive({
          shopName: settings.shopName,
          defaultLmonthPct: settings.defaultLmonthPct,
          sheetUrl: settings.sheetUrl,
          sheetPin: settings.sheetPin
        });
        var showPin = ref(false);
        var confirmClearLive = ref(false);

        // Computed Ledgers & Metrics
        var ledgers = computed(function () {
          return activeCustomers.value.map(function (c) {
            return computeCustomerLedger(c, activePayments.value, today.value);
          });
        });

        var metrics = computed(function () {
          return computeDashboardMetrics(ledgers.value, activePayments.value, today.value);
        });

        var collectionPct = computed(function () {
          if (metrics.value.totalFinanced <= 0) return 0;
          return Math.min(100, Math.round((metrics.value.totalCollected / metrics.value.totalFinanced) * 100));
        });

        var filteredLedgers = computed(function () {
          var q = searchQuery.value.trim().toLowerCase();
          var list = ledgers.value.filter(function (item) {
            if (filter.value !== "all" && item.statusCategory !== filter.value) return false;
            if (!q) return true;
            var c = item.customer;
            return (
              String(c.name || "").toLowerCase().includes(q) ||
              String(c.phone || "").toLowerCase().includes(q) ||
              String(c.product || "").toLowerCase().includes(q)
            );
          });

          var priorityWeight = { overdue: 0, due_soon: 1, upcoming: 2, paid: 3 };
          return list.slice().sort(function (a, b) {
            if (sortBy.value === "due_desc") return b.remainingDue - a.remainingDue;
            if (sortBy.value === "name") return String(a.customer.name || "").localeCompare(String(b.customer.name || ""));
            var pa = priorityWeight[a.statusCategory];
            var pb = priorityWeight[b.statusCategory];
            if (pa !== pb) return pa - pb;
            if (a.statusCategory === "overdue" && b.statusCategory === "overdue") {
              return b.overdueDays - a.overdueDays;
            }
            if (a.nextDue && b.nextDue && a.nextDue.dueDate !== b.nextDue.dueDate) {
              return a.nextDue.dueDate < b.nextDue.dueDate ? -1 : 1;
            }
            return b.remainingDue - a.remainingDue;
          });
        });

        var overdueLedgers = computed(function () {
          return ledgers.value
            .filter(function (l) { return l.statusCategory === "overdue"; })
            .slice()
            .sort(function (a, b) { return b.overdueDays - a.overdueDays; });
        });

        var dueSoonLedgers = computed(function () {
          return ledgers.value
            .filter(function (l) { return l.statusCategory === "due_soon"; })
            .slice()
            .sort(function (a, b) {
              var da = a.nextDue ? a.nextDue.dueDate : "9999-12-31";
              var db = b.nextDue ? b.nextDue.dueDate : "9999-12-31";
              return da < db ? -1 : (da > db ? 1 : 0);
            });
        });

        var customerById = computed(function () {
          var map = Object.create(null);
          activeCustomers.value.forEach(function (c) { map[c.id] = c; });
          return map;
        });

        var enrichedPayments = computed(function () {
          var q = paymentSearchQuery.value.trim().toLowerCase();
          var mFilter = paymentMethodFilter.value;
          return activePayments.value
            .map(function (p) {
              var cust = customerById.value[p.customerId];
              return {
                id: p.id,
                customerId: p.customerId,
                amount: p.amount,
                paymentDate: p.paymentDate,
                method: p.method || "Cash",
                note: p.note || "",
                createdAt: p.createdAt || "",
                customerName: cust ? cust.name : "Deleted customer",
                product: cust ? cust.product : ""
              };
            })
            .filter(function (row) {
              if (mFilter !== "all" && row.method !== mFilter) return false;
              if (!q) return true;
              return (
                String(row.customerName).toLowerCase().includes(q) ||
                String(row.product).toLowerCase().includes(q) ||
                String(row.note).toLowerCase().includes(q)
              );
            })
            .sort(function (a, b) {
              if (a.paymentDate !== b.paymentDate) return a.paymentDate > b.paymentDate ? -1 : 1;
              return String(a.createdAt) > String(b.createdAt) ? -1 : 1;
            });
        });

        var modeDotClass = computed(function () {
          if (appMode.value === "demo") return "mode-dot-demo";
          if (syncState.lastError) return "mode-dot-live-err";
          if (!settings.sheetUrl || liveQueue.value.length > 0) return "mode-dot-live-pending";
          return "mode-dot-live-ok";
        });

        var previewScheduleSummary = computed(function () {
          var totalDue = Math.max(0, Math.round(parseNumInput(customerForm.totalDue)));
          var months = Math.max(1, Math.round(Number(customerForm.months) || 1));
          var sched = buildInstallmentSchedule({
            totalDue: totalDue,
            months: months,
            firstDueDate: customerForm.firstDueDate || today.value,
            typicalEmi: customerForm.customSplit ? customerForm.typicalEmi : undefined,
            lastEmi: customerForm.customSplit ? customerForm.lastEmi : undefined,
            lmonthPct: customerForm.lmonthPct
          });
          return {
            typical: sched[0] ? sched[0].expected : 0,
            last: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0
          };
        });

        var paymentTargetLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === paymentTargetId.value; }) || null;
        });

        var previewRemainingAfterPayment = computed(function () {
          if (!paymentTargetLedger.value) return 0;
          var amt = Math.max(0, Math.round(parseNumInput(paymentForm.amount)));
          return Math.max(0, paymentTargetLedger.value.remainingDue - amt);
        });

        var detailLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === detailCustomerId.value; }) || null;
        });

        var receiptLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === receiptState.customerId; }) || null;
        });

        var whatsAppReceiptUrl = computed(function () {
          if (!receiptLedger.value) return "#";
          var pInfo = normalizeBdPhone(receiptLedger.value.customer.phone);
          if (!pInfo) return "#";
          var text = formatReceiptText({
            shopName: settings.shopName,
            customer: receiptLedger.value.customer,
            ledger: receiptLedger.value,
            payment: receiptState.payment,
            mode: receiptState.mode
          });
          return "https://wa.me/" + pInfo.wa + "?text=" + encodeURIComponent(text);
        });

        // Toast Helper
        function showToast(msg, type, receiptCustomerId, receiptPayment) {
          if (toastTimer) clearTimeout(toastTimer);
          toast.message = msg;
          toast.type = type || "success";
          toast.receiptCustomerId = receiptCustomerId || null;
          toast.receiptPayment = receiptPayment || null;
          toast.visible = true;
          var el = toastElRef.value;
          if (el && typeof el.showPopover === "function") {
            try { if (!el.matches(":popover-open")) el.showPopover(); } catch (e) {}
          }
          toastTimer = setTimeout(function () {
            toast.visible = false;
            if (el && typeof el.hidePopover === "function") {
              try { if (el.matches(":popover-open")) el.hidePopover(); } catch (e) {}
            }
          }, 4200);
        }

        function openToastReceipt() {
          if (!toast.receiptCustomerId) return;
          var cid = toast.receiptCustomerId;
          var pay = toast.receiptPayment;
          toast.visible = false;
          var el = toastElRef.value;
          if (el && typeof el.hidePopover === "function") {
            try { if (el.matches(":popover-open")) el.hidePopover(); } catch (e) {}
          }
          openReceiptDialog(cid, pay, pay ? "payment" : "ledger");
        }

        function closeDialog(refName) {
          var map = {
            syncDialogRef: syncDialogRef.value,
            customerDialogRef: customerDialogRef.value,
            paymentDialogRef: paymentDialogRef.value,
            detailDialogRef: detailDialogRef.value,
            receiptDialogRef: receiptDialogRef.value
          };
          var dlg = map[refName];
          if (dlg && dlg.open) {
            dlg.close();
            dlg.returnValue = "";
          }
        }

        function jumpToOverdue() {
          activeTab.value = "customers";
          filter.value = "overdue";
        }

        function phoneInfo(raw) {
          return normalizeBdPhone(raw);
        }

        function statusBadgeClass(item) {
          if (item.statusCategory === "paid") return "status-paid";
          if (item.statusCategory === "overdue") return "status-overdue";
          if (item.statusCategory === "due_soon") return "status-soon";
          return "status-upcoming";
        }

        function statusBadgeText(item) {
          if (item.statusCategory === "paid") return "Paid off";
          if (item.statusCategory === "overdue") return "Overdue " + item.overdueDays + "d";
          if (item.nextDue && item.nextDue.isDueToday) return "Due today";
          if (item.nextDue && item.nextDue.isDueSoon) return "Due in " + item.nextDue.daysDiff + "d";
          return "On track";
        }

        function whatsAppReminderUrl(item) {
          var pInfo = normalizeBdPhone(item.customer.phone);
          if (!pInfo) return "#";
          var text = formatReceiptText({
            shopName: settings.shopName,
            customer: item.customer,
            ledger: item,
            mode: "reminder"
          });
          return "https://wa.me/" + pInfo.wa + "?text=" + encodeURIComponent(text);
        }

        // Customer Form Actions
        function recalcFromCashPrice() {
          var market = Math.max(0, parseNumInput(customerForm.marketPrice));
          var down = Math.max(0, parseNumInput(customerForm.downPayment));
          var rate = Math.max(0, parseNumInput(customerForm.interestRate));
          var rem = Math.max(0, market - down);
          var total = Math.round(rem + rem * (rate / 100));
          customerForm.totalDue = String(total);
          clearCustomerError("totalDue");
        }

        function onSaleDateChange() {
          if (!customerForm.firstDueTouched && customerForm.saleDate) {
            customerForm.firstDueDate = addMonthsIso(customerForm.saleDate, 1);
          }
        }

        function validateCustomerField(field) {
          if (field === "name") {
            customerErrors.name = customerForm.name.trim() ? "" : "Enter customer name.";
          } else if (field === "product") {
            customerErrors.product = customerForm.product.trim() ? "" : "Enter product or item name.";
          } else if (field === "totalDue") {
            var val = Math.round(parseNumInput(customerForm.totalDue));
            customerErrors.totalDue = val > 0 ? "" : "Enter a total due amount greater than 0.";
          }
        }

        function clearCustomerError(field) {
          customerErrors[field] = "";
        }

        function openNewCustomerDialog() {
          var t = today.value;
          Object.assign(customerForm, {
            id: "",
            name: "",
            phone: "",
            product: "",
            address: "",
            notes: "",
            calcMode: false,
            marketPrice: "",
            downPayment: "",
            interestRate: "19",
            totalDue: "",
            months: 6,
            lmonthPct: settings.defaultLmonthPct ?? 75,
            customSplit: false,
            typicalEmi: 0,
            lastEmi: 0,
            saleDate: t,
            firstDueDate: addMonthsIso(t, 1),
            firstDueTouched: false
          });
          customerErrors.name = "";
          customerErrors.product = "";
          customerErrors.totalDue = "";
          customerDialogRef.value.showModal();
          nextTick(function () { if (custNameInputRef.value) custNameInputRef.value.focus(); });
        }

        function openEditCustomerDialog(c) {
          closeDialog("detailDialogRef");
          Object.assign(customerForm, {
            id: c.id,
            name: c.name,
            phone: c.phone,
            product: c.product,
            address: c.address,
            notes: c.notes,
            calcMode: false,
            marketPrice: "",
            downPayment: "",
            interestRate: "19",
            totalDue: String(c.totalDue),
            months: c.months,
            lmonthPct: c.lmonthPct,
            customSplit: false,
            typicalEmi: c.typicalEmi,
            lastEmi: c.lastEmi,
            saleDate: c.saleDate || today.value,
            firstDueDate: c.firstDueDate || addMonthsIso(today.value, 1),
            firstDueTouched: true
          });
          customerErrors.name = "";
          customerErrors.product = "";
          customerErrors.totalDue = "";
          customerDialogRef.value.showModal();
          nextTick(function () { if (custNameInputRef.value) custNameInputRef.value.focus(); });
        }

        function saveCustomer() {
          validateCustomerField("name");
          validateCustomerField("product");
          validateCustomerField("totalDue");

          if (customerErrors.name) {
            if (custNameInputRef.value) custNameInputRef.value.focus();
            return;
          }
          if (customerErrors.product) {
            if (custProductInputRef.value) custProductInputRef.value.focus();
            return;
          }
          if (customerErrors.totalDue) {
            if (custTotalDueInputRef.value) custTotalDueInputRef.value.focus();
            return;
          }

          var nowIso = new Date().toISOString();
          var list = activeCustomers.value;
          var existing = customerForm.id ? list.find(function (c) { return c.id === customerForm.id; }) : null;
          var totalDue = Math.round(parseNumInput(customerForm.totalDue));
          var months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 6)));
          var lmonthPct = Math.min(100, Math.max(0, Number(customerForm.lmonthPct ?? 75)));
          var sched = buildInstallmentSchedule({
            totalDue: totalDue,
            months: months,
            firstDueDate: customerForm.firstDueDate || today.value,
            typicalEmi: customerForm.customSplit ? customerForm.typicalEmi : undefined,
            lastEmi: customerForm.customSplit ? customerForm.lastEmi : undefined,
            lmonthPct: lmonthPct
          });

          var record = {
            id: existing ? existing.id : generateId(appMode.value === "demo" ? "demo_cust" : "cust"),
            name: customerForm.name.trim(),
            phone: customerForm.phone.trim(),
            product: customerForm.product.trim(),
            address: customerForm.address.trim(),
            notes: customerForm.notes.trim(),
            totalDue: totalDue,
            months: months,
            typicalEmi: sched[0] ? sched[0].expected : 0,
            lastEmi: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
            lmonthPct: lmonthPct,
            saleDate: customerForm.saleDate || today.value,
            firstDueDate: customerForm.firstDueDate || addMonthsIso(today.value, 1),
            createdAt: existing ? existing.createdAt : nowIso,
            updatedAt: nowIso
          };

          if (existing) {
            var idx = list.findIndex(function (c) { return c.id === existing.id; });
            list.splice(idx, 1, record);
            showToast("Customer updated", "success");
          } else {
            list.unshift(record);
            showToast("Customer added", "success");
          }

          closeDialog("customerDialogRef");
          enqueueSyncOp("upsertCustomer", { customer: record });
        }

        function deleteCustomer(customerId) {
          confirmDeleteCustomerId.value = null;
          activeCustomers.value = activeCustomers.value.filter(function (c) { return c.id !== customerId; });
          activePayments.value = activePayments.value.filter(function (p) { return p.customerId !== customerId; });
          closeDialog("detailDialogRef");
          showToast("Customer deleted", "info");
          enqueueSyncOp("deleteCustomer", { customerId: customerId });
        }

        // Payment Actions
        function openPaymentDialog(customerId) {
          var ledger = ledgers.value.find(function (l) { return l.customer.id === customerId; });
          if (!ledger) return;
          paymentTargetId.value = customerId;
          paymentForm.amount = ledger.suggestedAmount > 0 ? String(ledger.suggestedAmount) : String(ledger.remainingDue);
          paymentForm.paymentDate = today.value;
          paymentForm.method = "Cash";
          paymentForm.note = "";
          paymentForm.openReceipt = false;
          paymentError.value = "";
          paymentDialogRef.value.showModal();
          nextTick(function () { if (payAmountInputRef.value) payAmountInputRef.value.focus(); });
        }

        function openPaymentFromDetail(customerId) {
          closeDialog("detailDialogRef");
          openPaymentDialog(customerId);
        }

        function savePayment() {
          var amt = Math.round(parseNumInput(paymentForm.amount));
          if (amt <= 0) {
            paymentError.value = "Enter an amount greater than 0.";
            if (payAmountInputRef.value) payAmountInputRef.value.focus();
            return;
          }
          var record = {
            id: generateId(appMode.value === "demo" ? "demo_pay" : "pay"),
            customerId: paymentTargetId.value,
            amount: amt,
            paymentDate: paymentForm.paymentDate || today.value,
            method: paymentForm.method || "Cash",
            note: paymentForm.note.trim(),
            createdAt: new Date().toISOString()
          };
          activePayments.value.push(record);
          var openRcpt = paymentForm.openReceipt;
          closeDialog("paymentDialogRef");
          enqueueSyncOp("addPayment", { payment: record });

          if (openRcpt) {
            openReceiptDialog(record.customerId, record, "payment");
          } else {
            showToast("Saved ৳ " + formatTaka(amt) + " payment", "success", record.customerId, record);
          }
        }

        function deletePayment(paymentId) {
          confirmDeletePaymentId.value = null;
          activePayments.value = activePayments.value.filter(function (p) { return p.id !== paymentId; });
          showToast("Payment removed", "info");
          enqueueSyncOp("deletePayment", { paymentId: paymentId });
        }

        // Detail & Receipt Dialogs
        function openDetailDialog(customerId) {
          detailCustomerId.value = customerId;
          detailTab.value = "schedule";
          confirmDeleteCustomerId.value = null;
          confirmDeletePaymentId.value = null;
          detailDialogRef.value.showModal();
        }

        function openReceiptDialog(customerId, payment, mode) {
          receiptState.customerId = customerId;
          receiptState.payment = payment || null;
          receiptState.mode = mode || (payment ? "payment" : "ledger");
          receiptDialogRef.value.showModal();
        }

        async function copyReceipt() {
          if (!receiptLedger.value) return;
          var text = formatReceiptText({
            shopName: settings.shopName,
            customer: receiptLedger.value.customer,
            ledger: receiptLedger.value,
            payment: receiptState.payment,
            mode: receiptState.mode
          });
          try {
            await navigator.clipboard.writeText(text);
            showToast("Receipt copied", "success");
          } catch (e) {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            showToast("Receipt copied", "success");
          }
        }

        function printReceipt() {
          window.print();
        }

        // Google Sheets Sync Engine (Active ONLY in Live Sync mode)
        async function callAppsScript(payload) {
          var url = settings.sheetUrl.trim();
          if (!url) throw new Error("Google Sheets URL not configured");
          var body = Object.assign({}, payload, { pin: settings.sheetPin || "" });
          var res = await fetch(url, {
            method: "POST",
            mode: "cors",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(body)
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          var data = await res.json();
          if (!data || !data.ok) {
            throw new Error((data && data.error) || "Apps Script returned an error");
          }
          return data;
        }

        function enqueueSyncOp(action, payload) {
          if (appMode.value !== "live" || !settings.sheetUrl) return;
          liveQueue.value.push({
            id: generateId("q"),
            action: action,
            payload: payload,
            createdAt: new Date().toISOString()
          });
          if (isOnline.value) {
            syncNow(false);
          }
        }

        async function syncNow(showFeedback) {
          if (appMode.value !== "live" || !settings.sheetUrl || syncState.syncing) return;
          syncState.syncing = true;
          syncState.lastError = "";
          try {
            while (liveQueue.value.length > 0) {
              var item = liveQueue.value[0];
              await callAppsScript(Object.assign({ action: item.action }, item.payload));
              liveQueue.value.shift();
            }
            var data = await callAppsScript({ action: "sync" });
            if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
            if (Array.isArray(data.payments)) livePayments.value = data.payments;
            syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            if (showFeedback) showToast("Synced with Google Sheets", "success");
          } catch (err) {
            syncState.lastError = String(err && err.message ? err.message : err);
            if (showFeedback) showToast("Sync failed: " + syncState.lastError, "error");
          } finally {
            syncState.syncing = false;
          }
        }

        // Mode Switching & Sync Dialog
        function openSyncDialog() {
          settingsDraft.shopName = settings.shopName;
          settingsDraft.defaultLmonthPct = settings.defaultLmonthPct;
          settingsDraft.sheetUrl = settings.sheetUrl;
          settingsDraft.sheetPin = settings.sheetPin;
          confirmClearLive.value = false;
          syncDialogRef.value.showModal();
        }

        function persistSettingsFromDraft() {
          settings.shopName = (settingsDraft.shopName || "Shohag Shop").trim();
          settings.defaultLmonthPct = Math.min(100, Math.max(0, Number(settingsDraft.defaultLmonthPct ?? 75)));
          settings.sheetUrl = (settingsDraft.sheetUrl || "").trim();
          settings.sheetPin = (settingsDraft.sheetPin || "").trim();
          safeWriteJson(STORAGE_KEYS.SETTINGS, {
            shopName: settings.shopName,
            defaultLmonthPct: settings.defaultLmonthPct,
            sheetUrl: settings.sheetUrl,
            sheetPin: settings.sheetPin
          });
        }

        function useDemoMode() {
          appMode.value = "demo";
          closeDialog("syncDialogRef");
          showToast("Switched to Test Data mode", "info");
        }

        function resetDemoData() {
          var seed = createDemoDataset(today.value);
          demoCustomers.value = seed.customers;
          demoPayments.value = seed.payments;
          showToast("Test Data reset to defaults", "info");
        }

        async function switchToLiveMode() {
          appMode.value = "live";
          if (settings.sheetUrl && isOnline.value) {
            await syncNow(true);
          } else {
            showToast("Switched to Live Sync mode", "info");
          }
        }

        async function connectAndSyncSheet() {
          persistSettingsFromDraft();
          appMode.value = "live";
          await syncNow(true);
          if (!syncState.lastError) {
            closeDialog("syncDialogRef");
          }
        }

        async function pushLiveToSheet() {
          persistSettingsFromDraft();
          appMode.value = "live";
          if (!settings.sheetUrl || syncState.syncing) return;
          syncState.syncing = true;
          syncState.lastError = "";
          try {
            var data = await callAppsScript({
              action: "bulkPush",
              customers: liveCustomers.value,
              payments: livePayments.value
            });
            liveQueue.value = [];
            if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
            if (Array.isArray(data.payments)) livePayments.value = data.payments;
            syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            showToast("Pushed live data to Google Sheet", "success");
          } catch (err) {
            syncState.lastError = String(err && err.message ? err.message : err);
            showToast("Push failed: " + syncState.lastError, "error");
          } finally {
            syncState.syncing = false;
          }
        }

        function disconnectSheet() {
          settingsDraft.sheetUrl = "";
          settingsDraft.sheetPin = "";
          liveQueue.value = [];
          syncState.lastError = "";
          syncState.lastSyncedAt = "";
          persistSettingsFromDraft();
          showToast("Disconnected Google Sheet", "info");
        }

        function saveShopPreferences() {
          persistSettingsFromDraft();
          showToast("Preferences saved", "success");
        }

        // JSON Backup & Data Management (scoped to active mode!)
        function exportJsonBackup() {
          var payload = {
            app: "shohag-shop-due-tracker",
            version: APP_VERSION,
            mode: appMode.value,
            exportedAt: new Date().toISOString(),
            customers: activeCustomers.value,
            payments: activePayments.value
          };
          var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "shohag-due-" + appMode.value + "-" + today.value + ".json";
          a.click();
          URL.revokeObjectURL(url);
          showToast("Backup exported", "success");
        }

        function importJsonBackup(e) {
          var file = e.target && e.target.files && e.target.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              var parsed = JSON.parse(String(reader.result || "{}"));
              if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.payments)) {
                throw new Error("Invalid backup format");
              }
              activeCustomers.value = parsed.customers;
              activePayments.value = parsed.payments;
              showToast("Imported " + parsed.customers.length + " customers into " + modeLabel.value, "success");
            } catch (err) {
              showToast("Could not import backup file", "error");
            } finally {
              e.target.value = "";
            }
          };
          reader.readAsText(file);
        }

        function clearLiveLocalData() {
          liveCustomers.value = [];
          livePayments.value = [];
          liveQueue.value = [];
          confirmClearLive.value = false;
          showToast("Cleared Live local data", "info");
        }

        // PWA Install
        async function triggerInstall() {
          var promptEvent = window.__deferredInstallPrompt;
          if (!promptEvent) return;
          promptEvent.prompt();
          await promptEvent.userChoice;
          window.__deferredInstallPrompt = null;
          canInstall.value = false;
          showInstallBanner.value = false;
          try { localStorage.setItem(STORAGE_KEYS.INSTALL_SEEN, "1"); } catch (e) {}
        }

        function dismissInstallBanner() {
          showInstallBanner.value = false;
          try { localStorage.setItem(STORAGE_KEYS.INSTALL_SEEN, "1"); } catch (e) {}
        }

        onMounted(function () {
          setupDialogLightDismissFallback();

          if (darkMql) {
            darkMql.addEventListener("change", function (e) {
              systemTheme.value = e.matches ? "dark" : "light";
              applyThemeToDom(themeMode.value);
            });
          }

          window.addEventListener("storage", function (e) {
            if (e.key === STORAGE_KEYS.THEME) {
              var nextMode = (e.newValue === "light" || e.newValue === "dark") ? e.newValue : "system";
              themeMode.value = nextMode;
              applyThemeToDom(nextMode);
            }
          });

          window.addEventListener("beforeinstallprompt", function (e) {
            e.preventDefault();
            window.__deferredInstallPrompt = e;
            canInstall.value = true;
          });

          window.addEventListener("appinstalled", function () {
            canInstall.value = false;
            showInstallBanner.value = false;
            window.__deferredInstallPrompt = null;
          });

          if (window.__deferredInstallPrompt) {
            try {
              if (!localStorage.getItem(STORAGE_KEYS.INSTALL_SEEN)) {
                showInstallBanner.value = true;
              }
            } catch (e) {}
          }

          window.addEventListener("online", function () {
            isOnline.value = true;
            if (appMode.value === "live" && settings.sheetUrl) syncNow(false);
          });
          window.addEventListener("offline", function () {
            isOnline.value = false;
          });

          if (appMode.value === "live" && settings.sheetUrl && isOnline.value) {
            syncNow(false);
          }
        });

        return {
          APP_VERSION: APP_VERSION,
          APP_RELEASE_DATE: APP_RELEASE_DATE,
          today: today,
          isOnline: isOnline,
          appMode: appMode,
          modeLabel: modeLabel,
          modeDotClass: modeDotClass,
          settings: settings,
          settingsDraft: settingsDraft,
          showPin: showPin,
          tabs: tabs,
          activeTab: activeTab,
          onTabKeydown: onTabKeydown,
          mobileTableView: mobileTableView,
          toggleMobileTableView: toggleMobileTableView,
          searchQuery: searchQuery,
          filter: filter,
          sortBy: sortBy,
          paymentMethodFilter: paymentMethodFilter,
          paymentSearchQuery: paymentSearchQuery,
          ledgers: ledgers,
          filteredLedgers: filteredLedgers,
          overdueLedgers: overdueLedgers,
          dueSoonLedgers: dueSoonLedgers,
          enrichedPayments: enrichedPayments,
          metrics: metrics,
          collectionPct: collectionPct,
          liveQueue: liveQueue,
          syncState: syncState,
          canInstall: canInstall,
          showInstallBanner: showInstallBanner,
          toastElRef: toastElRef,
          toast: toast,
          themeMode: themeMode,
          systemTheme: systemTheme,
          resolvedTheme: resolvedTheme,
          themeOptions: themeOptions,
          applyThemeChoice: applyThemeChoice,
          toggleTheme: toggleTheme,
          syncDialogRef: syncDialogRef,
          customerDialogRef: customerDialogRef,
          paymentDialogRef: paymentDialogRef,
          detailDialogRef: detailDialogRef,
          receiptDialogRef: receiptDialogRef,
          custNameInputRef: custNameInputRef,
          custProductInputRef: custProductInputRef,
          custTotalDueInputRef: custTotalDueInputRef,
          payAmountInputRef: payAmountInputRef,
          importFileRef: importFileRef,
          customerForm: customerForm,
          customerErrors: customerErrors,
          previewScheduleSummary: previewScheduleSummary,
          paymentForm: paymentForm,
          paymentError: paymentError,
          paymentTargetLedger: paymentTargetLedger,
          previewRemainingAfterPayment: previewRemainingAfterPayment,
          detailLedger: detailLedger,
          detailTab: detailTab,
          confirmDeleteCustomerId: confirmDeleteCustomerId,
          confirmDeletePaymentId: confirmDeletePaymentId,
          confirmClearLive: confirmClearLive,
          receiptState: receiptState,
          receiptLedger: receiptLedger,
          whatsAppReceiptUrl: whatsAppReceiptUrl,
          formatTaka: formatTaka,
          formatShortDate: formatShortDate,
          phoneInfo: phoneInfo,
          statusBadgeClass: statusBadgeClass,
          statusBadgeText: statusBadgeText,
          whatsAppReminderUrl: whatsAppReminderUrl,
          jumpToOverdue: jumpToOverdue,
          closeDialog: closeDialog,
          openSyncDialog: openSyncDialog,
          useDemoMode: useDemoMode,
          resetDemoData: resetDemoData,
          switchToLiveMode: switchToLiveMode,
          connectAndSyncSheet: connectAndSyncSheet,
          pushLiveToSheet: pushLiveToSheet,
          disconnectSheet: disconnectSheet,
          saveShopPreferences: saveShopPreferences,
          syncNow: syncNow,
          openNewCustomerDialog: openNewCustomerDialog,
          openEditCustomerDialog: openEditCustomerDialog,
          recalcFromCashPrice: recalcFromCashPrice,
          onSaleDateChange: onSaleDateChange,
          validateCustomerField: validateCustomerField,
          clearCustomerError: clearCustomerError,
          saveCustomer: saveCustomer,
          deleteCustomer: deleteCustomer,
          openPaymentDialog: openPaymentDialog,
          openPaymentFromDetail: openPaymentFromDetail,
          savePayment: savePayment,
          deletePayment: deletePayment,
          openDetailDialog: openDetailDialog,
          openReceiptDialog: openReceiptDialog,
          openToastReceipt: openToastReceipt,
          copyReceipt: copyReceipt,
          printReceipt: printReceipt,
          exportJsonBackup: exportJsonBackup,
          importJsonBackup: importJsonBackup,
          clearLiveLocalData: clearLiveLocalData,
          triggerInstall: triggerInstall,
          dismissInstallBanner: dismissInstallBanner
        };
      }
    }).mount("#app");
  }

  document.addEventListener("DOMContentLoaded", async function () {
    if (typeof Temporal === "undefined") {
      try {
        var mod = await import("https://esm.sh/temporal-polyfill");
        globalThis.Temporal = mod.Temporal;
      } catch (e) {
        // Offline or blocked: pure integer PlainDate fallback handles all calendar math
      }
    }
    mountApp();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
    }
  });
})();
