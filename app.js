// === PURE DOMAIN FUNCTIONS ===
function formatTaka(amount) {
  var n = Math.round(Number(amount) || 0);
  return n.toLocaleString("en-IN");
}

function formatCompactTaka(amount) {
  var n = Math.round(Number(amount) || 0);
  if (n >= 100000) {
    return (n / 100000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, "") + "L";
  }
  if (n >= 1000) {
    return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
  }
  return String(n);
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
  var raw = String(isoDate || "").trim();
  var p = parseIsoDate(raw) || (/^\d{4}-\d{2}-\d{2}/.test(raw) ? parseIsoDate(raw.slice(0, 10)) : null);
  if (!p) return raw;
  return pad2(p.day) + "/" + pad2(p.month) + "/" + p.year;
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

function encodeEmiCode(payload) {
  var json = JSON.stringify(payload);
  var b64 = "";
  if (typeof TextEncoder !== "undefined") {
    var bytes = new TextEncoder().encode(json);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    b64 = btoa(bin);
  } else {
    b64 = btoa(unescape(encodeURIComponent(json)));
  }
  return "EMI1:" + b64;
}

function decodeEmiCode(raw) {
  var text = String(raw || "").trim();
  if (!text) return null;
  try {
    var obj = null;
    if (text.startsWith("{")) {
      obj = JSON.parse(text);
    } else {
      var b64 = text.replace(/^EMI1:/i, "").trim();
      if (!b64) return null;
      var bin = atob(b64);
      var json = "";
      if (typeof TextDecoder !== "undefined") {
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        json = new TextDecoder().decode(bytes);
      } else {
        json = decodeURIComponent(escape(bin));
      }
      obj = JSON.parse(json);
    }
    if (!obj || typeof obj !== "object") return null;

    var sch = Array.isArray(obj.sch)
      ? obj.sch.map(function (v) { return Math.max(0, Math.round(Number(v) || 0)); })
      : null;
    var months = Math.max(1, Math.min(24, Math.round(Number(obj.m || (sch ? sch.length : 0)) || 0)));
    var dueFromSch = sch ? sch.reduce(function (s, v) { return s + v; }, 0) : 0;
    var totalDue = Math.max(0, Math.round(Number(obj.due !== undefined ? obj.due : dueFromSch) || 0));
    if (totalDue <= 0 || months <= 0) return null;

    return {
      v: Number(obj.v) || 1,
      marketPrice: obj.mp !== undefined && obj.mp !== "" ? Math.max(0, Math.round(Number(obj.mp) || 0)) : "",
      downPayment: obj.dp !== undefined && obj.dp !== "" ? Math.max(0, Math.round(Number(obj.dp) || 0)) : "",
      remaining: Math.max(0, Math.round(Number(obj.rem) || 0)),
      interestRate: obj.rate !== undefined && obj.rate !== "" && Number.isFinite(Number(obj.rate)) ? Number(obj.rate) : "",
      charge: Math.max(0, Math.round(Number(obj.chg) || 0)),
      totalPrice: Math.max(0, Math.round(Number(obj.tp) || 0)),
      totalDue: totalDue,
      months: months,
      lmonthPct: obj.lp !== undefined && Number.isFinite(Number(obj.lp)) ? Math.min(100, Math.max(0, Number(obj.lp))) : 75,
      typicalEmi: Math.max(0, Math.round(Number(obj.typ) || 0)),
      lastEmi: Math.max(0, Math.round(Number(obj.lst) || 0)),
      scheduleAmounts: (sch && sch.length === months) ? sch : null
    };
  } catch (e) {
    return null;
  }
}

function buildInstallmentSchedule(opts) {
  var firstDueDate = opts.firstDueDate || todayIso();

  if (Array.isArray(opts.customSchedule) && opts.customSchedule.length > 0) {
    var len = opts.customSchedule.length;
    return opts.customSchedule.map(function (row, idx) {
      var hasObj = row && typeof row === "object";
      var rawAmt = hasObj ? row.expected : row;
      var rowDate = hasObj && row.dueDate ? row.dueDate : addMonthsIso(firstDueDate, idx);
      return {
        index: idx + 1,
        dueDate: rowDate,
        expected: Math.max(0, Math.round(Number(rawAmt) || 0)),
        isLast: idx === len - 1
      };
    });
  }

  var totalDue = Math.max(0, Math.round(Number(opts.totalDue) || 0));
  var months = Math.max(1, Math.round(Number(opts.months) || 1));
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
  var hasCustomSchedule = Array.isArray(customer.customSchedule) && customer.customSchedule.length > 0;
  var customSum = hasCustomSchedule
    ? customer.customSchedule.reduce(function (s, r) {
        var val = r && typeof r === "object" ? r.expected : r;
        return s + Math.max(0, Math.round(Number(val) || 0));
      }, 0)
    : 0;
  var totalDue = hasCustomSchedule && (!customer.totalDue || Number(customer.totalDue) !== customSum)
    ? customSum
    : Math.max(0, Math.round(Number(customer.totalDue) || 0));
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
    lmonthPct: customer.lmonthPct,
    customSchedule: customer.customSchedule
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

function matchesCustomerFilter(item, filterKey, refToday) {
  var key = filterKey || "all";
  if (key === "all") return true;
  if (key === "active") return item.remainingDue > 0;
  if (key === "overdue") return item.statusCategory === "overdue";
  if (key === "due_soon") return item.statusCategory === "due_soon";
  if (key === "paid") return item.statusCategory === "paid";
  if (key === "missing_buying") return !(Number(item.customer && item.customer.buyingPrice) > 0);
  if (item.remainingDue <= 0) return false;

  var t = refToday || todayIso();
  var sched = Array.isArray(item.schedule) ? item.schedule : [];
  if (key === "due_today") {
    return sched.some(function (r) { return r.due > 0 && r.dueDate === t; });
  }
  if (key === "due_week") {
    var weekEnd = addDaysIso(t, 6);
    return sched.some(function (r) { return r.due > 0 && r.dueDate >= t && r.dueDate <= weekEnd; });
  }
  if (key === "due_month") {
    var thisYm = t.slice(0, 7);
    return sched.some(function (r) { return r.due > 0 && String(r.dueDate || "").slice(0, 7) === thisYm; });
  }
  return true;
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

function resolveStatsDateRange(preset, customFrom, customTo, today) {
  var refToday = today || todayIso();
  var b = parseIsoDate(refToday) || { year: 2026, month: 12, day: 1 };
  var key = preset || "all";
  var from = "";
  var to = "";
  var prevFrom = "";
  var prevTo = "";
  var label = "All time";
  var days = null;

  if (key === "today") {
    from = refToday;
    to = refToday;
    days = 1;
    prevFrom = addDaysIso(refToday, -1);
    prevTo = prevFrom;
    label = "Today";
  } else if (key === "7d") {
    from = addDaysIso(refToday, -6);
    to = refToday;
    days = 7;
    prevFrom = addDaysIso(refToday, -13);
    prevTo = addDaysIso(refToday, -7);
    label = "Last 7 days";
  } else if (key === "30d") {
    from = addDaysIso(refToday, -29);
    to = refToday;
    days = 30;
    prevFrom = addDaysIso(refToday, -59);
    prevTo = addDaysIso(refToday, -30);
    label = "Last 30 days";
  } else if (key === "this_month") {
    from = b.year + "-" + pad2(b.month) + "-01";
    to = refToday;
    days = Math.max(1, daysBetweenIso(from, to) + 1);
    prevTo = addDaysIso(from, -1);
    prevFrom = addDaysIso(from, -days);
    label = "This month";
  } else if (key === "last_month") {
    var py = b.month === 1 ? b.year - 1 : b.year;
    var pm = b.month === 1 ? 12 : b.month - 1;
    from = py + "-" + pad2(pm) + "-01";
    to = py + "-" + pad2(pm) + "-" + pad2(daysInMonth(py, pm));
    days = Math.max(1, daysBetweenIso(from, to) + 1);
    prevTo = addDaysIso(from, -1);
    prevFrom = addDaysIso(from, -days);
    label = "Last month";
  } else if (key === "this_year") {
    from = b.year + "-01-01";
    to = refToday;
    days = Math.max(1, daysBetweenIso(from, to) + 1);
    var prevYear = b.year - 1;
    var clampedDay = Math.min(b.day, daysInMonth(prevYear, b.month));
    prevFrom = prevYear + "-01-01";
    prevTo = prevYear + "-" + pad2(b.month) + "-" + pad2(clampedDay);
    label = "This year";
  } else if (key === "custom") {
    var fTrim = String(customFrom || "").trim();
    var tTrim = String(customTo || "").trim();
    from = parseIsoDate(fTrim) ? fTrim : "";
    to = parseIsoDate(tTrim) ? tTrim : "";
    if (from && to && from > to) {
      var tmp = from;
      from = to;
      to = tmp;
    }
    if (from && to) {
      days = Math.max(1, daysBetweenIso(from, to) + 1);
      prevTo = addDaysIso(from, -1);
      prevFrom = addDaysIso(from, -days);
      label = formatShortDate(from) + " – " + formatShortDate(to);
    } else if (from) {
      label = "From " + formatShortDate(from);
    } else if (to) {
      label = "Up to " + formatShortDate(to);
    } else {
      label = "All time";
    }
  } else {
    key = "all";
  }

  return {
    preset: key,
    from: from,
    to: to,
    label: label,
    days: days,
    prevFrom: prevFrom,
    prevTo: prevTo,
    isBounded: Boolean(from || to)
  };
}

function computeBusinessStats(ledgers, allPayments, today, rangeOpts) {
  var refToday = today || todayIso();
  var opts = rangeOpts || {};
  var dateRange = resolveStatsDateRange(opts.preset, opts.from, opts.to, refToday);
  var baseDate = parseIsoDate(refToday) || { year: 2026, month: 12, day: 1 };
  var chartAnchorIso = dateRange.to || refToday;
  var chartDate = parseIsoDate(chartAnchorIso) || baseDate;
  var monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function shiftYm(year, month, delta) {
    var total = (year * 12 + (month - 1)) + delta;
    var y = Math.floor(total / 12);
    var m = ((total % 12) + 12) % 12 + 1;
    return {
      ym: y + "-" + pad2(m),
      shortLabel: monthNames[m - 1],
      fullLabel: monthNames[m - 1] + " " + y
    };
  }

  function ymToMonths(ym) {
    var parts = String(ym || "").split("-");
    if (parts.length < 2) return null;
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
    return y * 12 + (m - 1);
  }

  function monthsToYmInfo(totalMonths) {
    var y = Math.floor(totalMonths / 12);
    var m = ((totalMonths % 12) + 12) % 12 + 1;
    return {
      ym: y + "-" + pad2(m),
      shortLabel: monthNames[m - 1],
      shortWithYear: monthNames[m - 1] + " '" + String(y).slice(-2),
      fullLabel: monthNames[m - 1] + " " + y
    };
  }

  function inDateRange(iso, from, to) {
    if (!from && !to) return true;
    if (!iso) return false;
    if (from && iso < from) return false;
    if (to && iso > to) return false;
    return true;
  }

  var safeLedgers = Array.isArray(ledgers) ? ledgers : [];
  var safePayments = Array.isArray(allPayments) ? allPayments : [];

  var totalCustomers = safeLedgers.length;
  var activeCount = 0;
  var paidCount = 0;
  var upcomingCount = 0;
  var dueSoonCount = 0;
  var overdueCount = 0;

  var totalFinanced = 0;
  var totalCollected = 0;
  var totalRemainingDue = 0;
  var totalDueTillToday = 0;
  var totalOverdue = 0;
  var totalDueToday = 0;
  var totalMarketPrice = 0;
  var dealsWithMarketPrice = 0;
  var dealsWithBuyingPrice = 0;
  var totalBuyingCost = 0;
  var netCapitalOutlaid = 0;
  var buyingTrackedDownPayment = 0;
  var buyingTrackedFinanced = 0;
  var buyingTrackedCollected = 0;
  var buyingTrackedReturned = 0;
  var buyingTrackedExpectedReturn = 0;
  var totalRetailMargin = 0;
  var totalTrueExpectedProfit = 0;
  var totalEmiChargeOnBuying = 0;
  var perDealRealizedTrueProfit = 0;
  var trueProfitableDealsCount = 0;
  var missingBuyingPriceCustomers = [];
  var totalDownPayment = 0;
  var totalEmiCharge = 0;
  var totalPrincipalInvested = 0;
  var trackedDownPayment = 0;
  var trackedFinanced = 0;
  var trackedCollected = 0;
  var perDealRealizedProfit = 0;
  var profitableDealsCount = 0;
  var profitRatioByCustomer = Object.create(null);
  var proRataProfitEarned = 0;
  var costFirstRealizedProfit = 0;
  var overdueProfitAtRisk = 0;
  var dealProfits = [];
  var riskCustomers = [];
  var rateSum = 0;
  var rateCount = 0;

  var agingBuckets = [
    { key: "d1_15", label: "1–15 days", amount: 0, count: 0, pct: 0 },
    { key: "d16_30", label: "16–30 days", amount: 0, count: 0, pct: 0 },
    { key: "d31_60", label: "31–60 days", amount: 0, count: 0, pct: 0 },
    { key: "d60p", label: "60+ days", amount: 0, count: 0, pct: 0 }
  ];
  var agingTotal = 0;

  var monthlyForecast = [];
  var forecastMap = Object.create(null);
  for (var fd = 0; fd <= 5; fd++) {
    var fInfo = shiftYm(chartDate.year, chartDate.month, fd);
    var fObj = {
      ym: fInfo.ym,
      shortLabel: fInfo.shortLabel,
      fullLabel: fInfo.fullLabel,
      expected: 0,
      installments: 0
    };
    monthlyForecast.push(fObj);
    forecastMap[fInfo.ym] = fObj;
  }
  var currentYm = shiftYm(baseDate.year, baseDate.month, 0).ym;
  var overdueBacklog = { amount: 0, installments: 0 };

  var newSalesCount = 0;
  var newSalesFinanced = 0;
  var newSalesDown = 0;
  var scheduledCount = 0;
  var scheduledExpected = 0;
  var scheduledPaid = 0;
  var scheduledUnpaid = 0;
  var earliestActivityIso = "";

  var next7End = addDaysIso(refToday, 7);
  var next30End = addDaysIso(refToday, 30);
  var winOverdue = { amount: 0, count: 0, oldestDate: "", oldestDays: 0 };
  var winDueToday = { amount: 0, count: 0 };
  var winNext7 = { amount: 0, count: 0 };
  var winNext30 = { amount: 0, count: 0 };
  var nextUpcoming = null;
  var customerNameById = Object.create(null);
  var customerProductById = Object.create(null);

  var currentMonthNum = baseDate.year * 12 + (baseDate.month - 1);
  var minSchedMonthNum = currentMonthNum - 5;
  var maxSchedMonthNum = currentMonthNum + 17;
  for (var si = 0; si < safeLedgers.length; si++) {
    var sSched = Array.isArray(safeLedgers[si].schedule) ? safeLedgers[si].schedule : [];
    for (var sj = 0; sj < sSched.length; sj++) {
      var sMonthNum = ymToMonths(String(sSched[sj].dueDate || "").slice(0, 7));
      if (sMonthNum !== null) {
        if (sMonthNum < minSchedMonthNum) minSchedMonthNum = sMonthNum;
        if (sMonthNum > maxSchedMonthNum) maxSchedMonthNum = sMonthNum;
      }
    }
  }
  var forStartMonth = Math.max(currentMonthNum - 24, minSchedMonthNum);
  var forEndMonth = Math.min(currentMonthNum + 30, maxSchedMonthNum);
  var forecastTimeline = [];
  var forTimelineMap = Object.create(null);
  for (var fm = forStartMonth; fm <= forEndMonth; fm++) {
    var ftInfo = monthsToYmInfo(fm);
    var ftObj = {
      ym: ftInfo.ym,
      shortLabel: ftInfo.shortLabel,
      shortWithYear: ftInfo.shortWithYear,
      fullLabel: ftInfo.fullLabel,
      isCurrentMonth: ftInfo.ym === currentYm,
      isPastMonth: ftInfo.ym < currentYm,
      scheduledTotal: 0,
      paidAmount: 0,
      expected: 0,
      overdueAmount: 0,
      upcomingAmount: 0,
      installments: 0,
      totalInstallments: 0,
      items: []
    };
    forecastTimeline.push(ftObj);
    forTimelineMap[ftInfo.ym] = ftObj;
  }

  for (var i = 0; i < safeLedgers.length; i++) {
    var l = safeLedgers[i];
    var c = l.customer || {};
    if (c.id) {
      customerNameById[c.id] = c.name || "Customer";
      customerProductById[c.id] = c.product || "";
    }
    var cFinanced = Math.max(0, Math.round(Number(c.totalDue) || 0));
    var mp = Math.max(0, Math.round(Number(c.marketPrice) || 0));
    var dp = Math.max(0, Math.round(Number(c.downPayment) || 0));
    var bp = Math.max(0, Math.round(Number(c.buyingPrice) || 0));
    var cSaleDate = String(c.saleDate || "");

    if (parseIsoDate(cSaleDate) && (!earliestActivityIso || cSaleDate < earliestActivityIso)) {
      earliestActivityIso = cSaleDate;
    }
    if (inDateRange(cSaleDate, dateRange.from, dateRange.to)) {
      newSalesCount++;
      newSalesFinanced += cFinanced;
      newSalesDown += dp;
    }

    totalFinanced += cFinanced;
    totalCollected += l.totalPaid;
    totalRemainingDue += l.remainingDue;
    totalDueTillToday += l.dueTillToday;
    totalOverdue += l.overdueAmount;
    totalDueToday += l.dueTodayAmount;
    totalDownPayment += dp;

    var dealTotalSell = dp + cFinanced;
    var dealTotalReturned = dp + l.totalPaid;
    if (bp > 0) {
      dealsWithBuyingPrice++;
      totalBuyingCost += bp;
      netCapitalOutlaid += Math.max(0, bp - dp);
      buyingTrackedDownPayment += dp;
      buyingTrackedFinanced += cFinanced;
      buyingTrackedCollected += l.totalPaid;
      buyingTrackedReturned += dealTotalReturned;
      buyingTrackedExpectedReturn += dealTotalSell;
      var dealRetailMargin = mp > 0 ? (mp - bp) : 0;
      totalRetailMargin += dealRetailMargin;
      var dealEmiChargeOnBp = mp > 0 ? Math.max(0, cFinanced - Math.max(0, mp - dp)) : 0;
      totalEmiChargeOnBuying += dealEmiChargeOnBp;
      var dealTrueProfit = dealTotalSell - bp;
      totalTrueExpectedProfit += dealTrueProfit;
      if (dealTotalReturned > bp) {
        perDealRealizedTrueProfit += (dealTotalReturned - bp);
        trueProfitableDealsCount++;
      }
    } else {
      missingBuyingPriceCustomers.push({
        customerId: c.id || "",
        customerName: c.name || "Customer",
        product: c.product || "",
        saleDate: cSaleDate,
        totalDue: cFinanced,
        marketPrice: mp
      });
    }

    if (mp > 0) {
      dealsWithMarketPrice++;
      totalMarketPrice += mp;
      var principal = Math.max(0, mp - dp);
      totalPrincipalInvested += principal;
      trackedDownPayment += dp;
      trackedFinanced += cFinanced;
      trackedCollected += l.totalPaid;
      var dealProfit = Math.max(0, cFinanced - principal);
      totalEmiCharge += dealProfit;
      var profitRatio = cFinanced > 0 ? (dealProfit / cFinanced) : 0;
      if (c.id) profitRatioByCustomer[c.id] = profitRatio;
      var dealProRata = cFinanced > 0 ? Math.min(dealProfit, Math.round(l.totalPaid * profitRatio)) : 0;
      var dealReturned = dp + l.totalPaid;
      var dealCostFirst = dealReturned > mp ? Math.min(dealProfit, dealReturned - mp) : 0;
      var dealPending = Math.max(0, dealProfit - dealProRata);
      var dealOverdueRisk = cFinanced > 0 ? Math.min(dealPending, Math.round(l.overdueAmount * profitRatio)) : 0;
      proRataProfitEarned += dealProRata;
      costFirstRealizedProfit += dealCostFirst;
      overdueProfitAtRisk += dealOverdueRisk;
      if (dealReturned > mp) {
        perDealRealizedProfit += (dealReturned - mp);
        profitableDealsCount++;
      }
      var bpNetCap = bp > 0 ? Math.max(0, bp - dp) : 0;
      var bpTrueProfit = bp > 0 ? (dealTotalSell - bp) : null;
      dealProfits.push({
        customerId: c.id || "",
        customerName: c.name || "Customer",
        product: c.product || "",
        marketPrice: mp,
        buyingPrice: bp,
        retailMargin: bp > 0 ? (mp - bp) : null,
        trueExpectedProfit: bpTrueProfit,
        trueRoiPct: (bp > 0 && bpNetCap > 0) ? Number(((bpTrueProfit / bpNetCap) * 100).toFixed(1)) : null,
        isBuyingCostRecovered: bp > 0 ? (dealTotalReturned >= bp) : null,
        principal: principal,
        expectedProfit: dealProfit,
        proRataEarned: dealProRata,
        costFirstRealized: dealCostFirst,
        pendingProfit: dealPending,
        roiPct: principal > 0 ? Number(((dealProfit / principal) * 100).toFixed(1)) : 0,
        earnedPct: dealProfit > 0 ? Math.min(100, Math.round((dealProRata / dealProfit) * 100)) : 0,
        isCostRecovered: dealReturned >= mp
      });
    }

    if (c.interestRate !== "" && c.interestRate !== undefined && c.interestRate !== null) {
      var rNum = Number(c.interestRate);
      if (Number.isFinite(rNum)) {
        rateSum += rNum;
        rateCount++;
      }
    }

    if (l.statusCategory === "paid") {
      paidCount++;
    } else {
      activeCount++;
      if (l.statusCategory === "overdue") overdueCount++;
      else if (l.statusCategory === "due_soon") dueSoonCount++;
      else upcomingCount++;
    }

    var sched = Array.isArray(l.schedule) ? l.schedule : [];
    var custOverdueInstallments = 0;
    for (var sIdx = 0; sIdx < sched.length; sIdx++) {
      var row = sched[sIdx];
      var rowDate = String(row.dueDate || "");
      if (inDateRange(rowDate, dateRange.from, dateRange.to)) {
        scheduledCount++;
        scheduledExpected += row.expected;
        scheduledPaid += row.paid;
        scheduledUnpaid += row.due;
      }

      var rowYm = rowDate.slice(0, 7);
      if (rowYm && forTimelineMap[rowYm]) {
        var ftEntry = forTimelineMap[rowYm];
        ftEntry.scheduledTotal += row.expected;
        ftEntry.paidAmount += row.paid;
        ftEntry.totalInstallments++;
        if (row.due > 0) {
          ftEntry.expected += row.due;
          ftEntry.installments++;
          if (row.isOverdue) ftEntry.overdueAmount += row.due;
          else ftEntry.upcomingAmount += row.due;
        }
        ftEntry.items.push({
          customerId: c.id || "",
          customerName: c.name || "Customer",
          product: c.product || "",
          dueDate: rowDate,
          expected: row.expected,
          paid: row.paid,
          due: row.due,
          state: row.state,
          isOverdue: Boolean(row.isOverdue),
          isDueToday: Boolean(row.isDueToday)
        });
      }

      if (row.due > 0) {
        if (rowYm && rowYm < currentYm) {
          overdueBacklog.amount += row.due;
          overdueBacklog.installments++;
        } else if (forecastMap[rowYm]) {
          forecastMap[rowYm].expected += row.due;
          forecastMap[rowYm].installments++;
        }

        if (row.isDueToday) {
          winDueToday.amount += row.due;
          winDueToday.count++;
        } else if (rowDate > refToday && rowDate <= next7End) {
          winNext7.amount += row.due;
          winNext7.count++;
        }
        if (rowDate > refToday && rowDate <= next30End) {
          winNext30.amount += row.due;
          winNext30.count++;
        }
        if (rowDate >= refToday) {
          if (!nextUpcoming || rowDate < nextUpcoming.dueDate) {
            nextUpcoming = {
              dueDate: rowDate,
              amount: row.due,
              customerName: c.name || "Customer",
              customerId: c.id || "",
              daysUntil: Math.max(0, daysBetweenIso(refToday, rowDate))
            };
          }
        }
      }
      if (row.isOverdue && row.due > 0) {
        custOverdueInstallments++;
        var age = Math.abs(row.daysDiff);
        var bIdx = age <= 15 ? 0 : (age <= 30 ? 1 : (age <= 60 ? 2 : 3));
        agingBuckets[bIdx].amount += row.due;
        agingBuckets[bIdx].count++;
        agingTotal += row.due;

        winOverdue.amount += row.due;
        winOverdue.count++;
        if (!winOverdue.oldestDate || rowDate < winOverdue.oldestDate) {
          winOverdue.oldestDate = rowDate;
          winOverdue.oldestDays = age;
        }
      }
    }

    if (l.overdueAmount > 0 || l.dueTodayAmount > 0) {
      riskCustomers.push({
        customerId: c.id || "",
        customerName: c.name || "Customer",
        phone: c.phone || "",
        product: c.product || "",
        overdueDays: l.overdueDays,
        overdueInstallments: custOverdueInstallments,
        overdueAmount: l.overdueAmount,
        dueTodayAmount: l.dueTodayAmount,
        dueTillToday: l.dueTillToday,
        remainingDue: l.remainingDue,
        riskLevel: l.overdueDays > 30 ? "high" : (l.overdueDays > 0 ? "medium" : "watch"),
        ledger: l
      });
    }
  }

  riskCustomers.sort(function (a, b) {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
    if (b.overdueAmount !== a.overdueAmount) return b.overdueAmount - a.overdueAmount;
    return b.remainingDue - a.remainingDue;
  });

  var totalFutureDue = Math.max(0, totalRemainingDue - totalDueTillToday);
  var totalBookValue = totalDownPayment + totalFinanced;
  var avgInterestRate = rateCount > 0 ? Number((rateSum / rateCount).toFixed(1)) : null;
  var avgDealSize = totalCustomers > 0 ? Math.round(totalFinanced / totalCustomers) : 0;
  var collectionPct = totalFinanced > 0 ? Math.min(100, Math.round((totalCollected / totalFinanced) * 100)) : 0;
  var parPct = totalRemainingDue > 0 ? Math.min(100, Math.round((totalOverdue / totalRemainingDue) * 100)) : 0;

  var bookDenom = totalBookValue > 0 ? totalBookValue : 1;
  var portfolioSegments = [];
  if (totalDownPayment > 0) {
    portfolioSegments.push({
      key: "down",
      label: "Down payments",
      amount: totalDownPayment,
      pct: Math.round((totalDownPayment / bookDenom) * 100),
      widthPct: Number(((totalDownPayment / bookDenom) * 100).toFixed(2)),
      color: "#0284C7"
    });
  }
  portfolioSegments.push(
    {
      key: "collected",
      label: "EMI collected",
      amount: totalCollected,
      pct: totalBookValue > 0 ? Math.round((totalCollected / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalCollected / bookDenom) * 100).toFixed(2)) : 0,
      color: "#16A34A"
    },
    {
      key: "dueNow",
      label: "Due till today",
      amount: totalDueTillToday,
      pct: totalBookValue > 0 ? Math.round((totalDueTillToday / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalDueTillToday / bookDenom) * 100).toFixed(2)) : 0,
      color: "#DC2626"
    },
    {
      key: "future",
      label: "Upcoming EMIs",
      amount: totalFutureDue,
      pct: totalBookValue > 0 ? Math.round((totalFutureDue / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalFutureDue / bookDenom) * 100).toFixed(2)) : 0,
      color: "#94A3B8"
    }
  );

  var statusSegments = [
    { key: "paid", label: "Paid off", count: paidCount, pct: totalCustomers > 0 ? Math.round((paidCount / totalCustomers) * 100) : 0, color: "#16A34A", filterKey: "paid" },
    { key: "upcoming", label: "On track", count: upcomingCount, pct: totalCustomers > 0 ? Math.round((upcomingCount / totalCustomers) * 100) : 0, color: "#0284C7", filterKey: "all" },
    { key: "due_soon", label: "Due soon", count: dueSoonCount, pct: totalCustomers > 0 ? Math.round((dueSoonCount / totalCustomers) * 100) : 0, color: "#D97706", filterKey: "due_week" },
    { key: "overdue", label: "Overdue", count: overdueCount, pct: totalCustomers > 0 ? Math.round((overdueCount / totalCustomers) * 100) : 0, color: "#DC2626", filterKey: "overdue" }
  ];

  var monthlyCollections = [];
  var colMap = Object.create(null);
  var fromYm = dateRange.from ? dateRange.from.slice(0, 7) : "";
  var toYm = dateRange.to ? dateRange.to.slice(0, 7) : "";
  for (var cd = -5; cd <= 0; cd++) {
    var cInfo = shiftYm(chartDate.year, chartDate.month, cd);
    var cObj = {
      ym: cInfo.ym,
      shortLabel: cInfo.shortLabel,
      fullLabel: cInfo.fullLabel,
      amount: 0,
      count: 0,
      cash: 0,
      digital: 0,
      profitCollected: 0,
      principalCollected: 0,
      cumulativeProfit: 0,
      inRange: (!fromYm || cInfo.ym >= fromYm) && (!toYm || cInfo.ym <= toYm)
    };
    monthlyCollections.push(cObj);
    colMap[cInfo.ym] = cObj;
  }

  var methodMap = Object.create(null);
  var methodColors = { Cash: "#16A34A", bKash: "#E11D48", Nagad: "#EA580C", Bank: "#0284C7" };
  var totalPaymentVolume = 0;

  var periodCollectedAmount = 0;
  var periodCollectedCount = 0;
  var periodCollectedCash = 0;
  var periodCollectedDigital = 0;
  var prevCollectedAmount = 0;
  var hasPrevPeriod = Boolean(dateRange.prevFrom && dateRange.prevTo);
  var lastPayment = null;
  var periodProfitCollected = 0;
  var priorProRataProfit = 0;
  var firstColYm = monthlyCollections.length > 0 ? monthlyCollections[0].ym : "";

  var minPayMonthNum = currentMonthNum - 17;
  var maxPayMonthNum = currentMonthNum;
  for (var pi = 0; pi < safePayments.length; pi++) {
    var pMonthNum = ymToMonths(String(safePayments[pi].paymentDate || "").slice(0, 7));
    if (pMonthNum !== null) {
      if (pMonthNum < minPayMonthNum) minPayMonthNum = pMonthNum;
      if (pMonthNum > maxPayMonthNum) maxPayMonthNum = pMonthNum;
    }
  }
  var colStartMonth = Math.max(currentMonthNum - 47, minPayMonthNum);
  var colEndMonth = Math.max(currentMonthNum, maxPayMonthNum);
  var collectionsTimeline = [];
  var colTimelineMap = Object.create(null);
  for (var cm = colStartMonth; cm <= colEndMonth; cm++) {
    var ctInfo = monthsToYmInfo(cm);
    var ctObj = {
      ym: ctInfo.ym,
      shortLabel: ctInfo.shortLabel,
      shortWithYear: ctInfo.shortWithYear,
      fullLabel: ctInfo.fullLabel,
      isCurrentMonth: ctInfo.ym === currentYm,
      amount: 0,
      count: 0,
      cash: 0,
      digital: 0,
      profitCollected: 0,
      principalCollected: 0,
      prevMonthDeltaPct: null,
      payments: []
    };
    collectionsTimeline.push(ctObj);
    colTimelineMap[ctInfo.ym] = ctObj;
  }

  for (var pIdx = 0; pIdx < safePayments.length; pIdx++) {
    var p = safePayments[pIdx];
    var pAmt = Math.max(0, Math.round(Number(p.amount) || 0));
    var pMethod = String(p.method || "Cash").trim() || "Cash";
    var pDate = String(p.paymentDate || "");
    var pYm = pDate.slice(0, 7);
    var pRatio = p.customerId && profitRatioByCustomer[p.customerId] ? profitRatioByCustomer[p.customerId] : 0;
    var pProfit = pRatio > 0 ? Math.round(pAmt * pRatio) : 0;
    var pPrincipal = Math.max(0, pAmt - pProfit);

    if (parseIsoDate(pDate) && (!earliestActivityIso || pDate < earliestActivityIso)) {
      earliestActivityIso = pDate;
    }

    if (
      !lastPayment ||
      pDate > lastPayment.paymentDate ||
      (pDate === lastPayment.paymentDate && String(p.createdAt || "") > lastPayment._createdAt)
    ) {
      lastPayment = {
        paymentDate: pDate,
        amount: pAmt,
        method: pMethod,
        customerName: customerNameById[p.customerId] || "Customer",
        daysAgo: parseIsoDate(pDate) ? Math.max(0, daysBetweenIso(pDate, refToday)) : 0,
        _createdAt: String(p.createdAt || "")
      };
    }

    if (inDateRange(pDate, dateRange.from, dateRange.to)) {
      periodCollectedAmount += pAmt;
      periodCollectedCount++;
      periodProfitCollected += pProfit;
      if (pMethod === "Cash") periodCollectedCash += pAmt;
      else periodCollectedDigital += pAmt;
    }
    if (hasPrevPeriod && inDateRange(pDate, dateRange.prevFrom, dateRange.prevTo)) {
      prevCollectedAmount += pAmt;
    }
    if (pYm && firstColYm && pYm < firstColYm) {
      priorProRataProfit += pProfit;
    }

    totalPaymentVolume += pAmt;
    if (!methodMap[pMethod]) {
      methodMap[pMethod] = { method: pMethod, amount: 0, count: 0, pct: 0, color: methodColors[pMethod] || "#64748B" };
    }
    methodMap[pMethod].amount += pAmt;
    methodMap[pMethod].count++;

    if (colMap[pYm]) {
      colMap[pYm].amount += pAmt;
      colMap[pYm].count++;
      if (pMethod === "Cash") colMap[pYm].cash += pAmt;
      else colMap[pYm].digital += pAmt;
      if (pRatio > 0) {
        colMap[pYm].profitCollected += pProfit;
        colMap[pYm].principalCollected += pPrincipal;
      }
    }

    if (colTimelineMap[pYm]) {
      var ctEntry = colTimelineMap[pYm];
      ctEntry.amount += pAmt;
      ctEntry.count++;
      if (pMethod === "Cash") ctEntry.cash += pAmt;
      else ctEntry.digital += pAmt;
      if (pRatio > 0) {
        ctEntry.profitCollected += pProfit;
        ctEntry.principalCollected += pPrincipal;
      }
      ctEntry.payments.push({
        id: p.id || "",
        paymentDate: pDate,
        amount: pAmt,
        method: pMethod,
        customerId: p.customerId || "",
        customerName: customerNameById[p.customerId] || "Customer",
        product: customerProductById[p.customerId] || ""
      });
    }
  }
  if (lastPayment) delete lastPayment._createdAt;

  var colNonZeroSum = 0;
  var colNonZeroCount = 0;
  var currentCollectionTimelineIdx = collectionsTimeline.length > 0 ? collectionsTimeline.length - 1 : 0;
  for (var ctIdx = 0; ctIdx < collectionsTimeline.length; ctIdx++) {
    var ctRow = collectionsTimeline[ctIdx];
    ctRow.payments.sort(function (a, b) {
      return a.paymentDate > b.paymentDate ? -1 : (a.paymentDate < b.paymentDate ? 1 : 0);
    });
    if (ctIdx > 0 && collectionsTimeline[ctIdx - 1].amount > 0) {
      ctRow.prevMonthDeltaPct = Math.round(((ctRow.amount - collectionsTimeline[ctIdx - 1].amount) / collectionsTimeline[ctIdx - 1].amount) * 100);
    }
    if (ctRow.amount > 0) {
      colNonZeroSum += ctRow.amount;
      colNonZeroCount++;
    }
    if (ctRow.isCurrentMonth) currentCollectionTimelineIdx = ctIdx;
  }
  var avgMonthlyCollectionNonZero = colNonZeroCount > 0 ? Math.round(colNonZeroSum / colNonZeroCount) : 0;

  var currentForecastTimelineIdx = 0;
  for (var ftIdx = 0; ftIdx < forecastTimeline.length; ftIdx++) {
    var ftRow = forecastTimeline[ftIdx];
    ftRow.items.sort(function (a, b) {
      var aUnpaid = a.due > 0 ? 0 : 1;
      var bUnpaid = b.due > 0 ? 0 : 1;
      if (aUnpaid !== bUnpaid) return aUnpaid - bUnpaid;
      return a.dueDate < b.dueDate ? -1 : (a.dueDate > b.dueDate ? 1 : 0);
    });
    ftRow.collectionEfficiencyPct = ftRow.scheduledTotal > 0
      ? Math.min(100, Math.round((ftRow.paidAmount / ftRow.scheduledTotal) * 100))
      : null;
    if (ftRow.isCurrentMonth) currentForecastTimelineIdx = ftIdx;
  }

  var spanDays = dateRange.days || (earliestActivityIso ? Math.max(1, daysBetweenIso(earliestActivityIso, refToday) + 1) : 1);
  var collectedDeltaPct = (hasPrevPeriod && prevCollectedAmount > 0)
    ? Math.round(((periodCollectedAmount - prevCollectedAmount) / prevCollectedAmount) * 100)
    : null;
  var scheduledPaidPct = scheduledExpected > 0 ? Math.min(100, Math.round((scheduledPaid / scheduledExpected) * 100)) : 0;
  var periodSummary = {
    collectedAmount: periodCollectedAmount,
    collectedCount: periodCollectedCount,
    collectedCash: periodCollectedCash,
    collectedDigital: periodCollectedDigital,
    prevCollectedAmount: hasPrevPeriod ? prevCollectedAmount : null,
    collectedDeltaPct: collectedDeltaPct,
    newSalesCount: newSalesCount,
    newSalesFinanced: newSalesFinanced,
    newSalesDown: newSalesDown,
    scheduledCount: scheduledCount,
    scheduledExpected: scheduledExpected,
    scheduledPaid: scheduledPaid,
    scheduledUnpaid: scheduledUnpaid,
    scheduledPaidPct: scheduledPaidPct,
    avgDailyCollected: Math.round(periodCollectedAmount / spanDays),
    spanDays: spanDays
  };
  var dateWindows = {
    overdue: winOverdue,
    dueToday: winDueToday,
    next7Days: winNext7,
    next30Days: winNext30,
    nextUpcoming: nextUpcoming,
    lastPayment: lastPayment
  };

  var maxMonthlyCollection = 0;
  var totalLast6MonthsCollected = 0;
  var runningProfit = priorProRataProfit;
  var totalLast6MonthsProfit = 0;
  for (var mc = 0; mc < monthlyCollections.length; mc++) {
    totalLast6MonthsCollected += monthlyCollections[mc].amount;
    totalLast6MonthsProfit += monthlyCollections[mc].profitCollected;
    runningProfit = Math.min(totalEmiCharge, runningProfit + monthlyCollections[mc].profitCollected);
    monthlyCollections[mc].cumulativeProfit = runningProfit;
    if (monthlyCollections[mc].amount > maxMonthlyCollection) maxMonthlyCollection = monthlyCollections[mc].amount;
  }

  var maxMonthlyForecast = 0;
  var totalNext6MonthsExpected = 0;
  for (var mf = 0; mf < monthlyForecast.length; mf++) {
    totalNext6MonthsExpected += monthlyForecast[mf].expected;
    if (monthlyForecast[mf].expected > maxMonthlyForecast) maxMonthlyForecast = monthlyForecast[mf].expected;
  }

  var methodBreakdown = Object.keys(methodMap)
    .map(function (k) {
      var entry = methodMap[k];
      entry.pct = totalPaymentVolume > 0 ? Math.round((entry.amount / totalPaymentVolume) * 100) : 0;
      return entry;
    })
    .sort(function (a, b) { return b.amount - a.amount; });

  for (var ab = 0; ab < agingBuckets.length; ab++) {
    agingBuckets[ab].pct = agingTotal > 0 ? Math.round((agingBuckets[ab].amount / agingTotal) * 100) : 0;
  }

  var topDebtors = safeLedgers
    .filter(function (l) { return l.remainingDue > 0; })
    .slice()
    .sort(function (a, b) {
      if (b.remainingDue !== a.remainingDue) return b.remainingDue - a.remainingDue;
      return b.dueTillToday - a.dueTillToday;
    })
    .slice(0, 5);

  var missingMarketPriceCount = Math.max(0, totalCustomers - dealsWithMarketPrice);
  var totalCashReturnedAll = totalDownPayment + totalCollected;
  var cashReturnedOnTracked = trackedDownPayment + trackedCollected;
  var unrecoveredCapital = Math.max(0, totalMarketPrice - cashReturnedOnTracked);
  var realizedProfit = Math.max(0, cashReturnedOnTracked - totalMarketPrice);
  var expectedProfit = totalEmiCharge;
  var totalExpectedReturn = trackedDownPayment + trackedFinanced;
  var roiPct = totalPrincipalInvested > 0
    ? Number(((expectedProfit / totalPrincipalInvested) * 100).toFixed(1))
    : 0;
  var marginOnCashValuePct = totalMarketPrice > 0
    ? Number(((expectedProfit / totalMarketPrice) * 100).toFixed(1))
    : 0;
  var capitalRecoveredPct = totalMarketPrice > 0
    ? Math.min(100, Math.round((cashReturnedOnTracked / totalMarketPrice) * 100))
    : 0;
  var principalRecoveredPct = totalPrincipalInvested > 0
    ? Math.min(100, Math.round((trackedCollected / totalPrincipalInvested) * 100))
    : 0;
  var projectedBreakEven = null;
  if (dealsWithMarketPrice > 0 && unrecoveredCapital > 0 && avgMonthlyCollectionNonZero > 0) {
    var monthsNeeded = Math.ceil(unrecoveredCapital / avgMonthlyCollectionNonZero);
    var targetDateIso = addMonthsIso(refToday, monthsNeeded);
    var targetInfo = monthsToYmInfo(currentMonthNum + monthsNeeded);
    projectedBreakEven = {
      months: monthsNeeded,
      targetYm: targetInfo.ym,
      targetLabel: targetInfo.fullLabel,
      targetDateIso: targetDateIso,
      monthlyPace: avgMonthlyCollectionNonZero
    };
  }
  var investmentSummary = {
    dealsWithMarketPrice: dealsWithMarketPrice,
    missingMarketPriceCount: missingMarketPriceCount,
    totalMarketPrice: totalMarketPrice,
    totalPrincipalInvested: totalPrincipalInvested,
    trackedDownPayment: trackedDownPayment,
    trackedFinanced: trackedFinanced,
    trackedCollected: trackedCollected,
    totalCashReturnedAll: totalCashReturnedAll,
    cashReturnedOnTracked: cashReturnedOnTracked,
    unrecoveredCapital: unrecoveredCapital,
    realizedProfit: realizedProfit,
    perDealRealizedProfit: perDealRealizedProfit,
    profitableDealsCount: profitableDealsCount,
    expectedProfit: expectedProfit,
    totalExpectedReturn: totalExpectedReturn,
    roiPct: roiPct,
    marginOnCashValuePct: marginOnCashValuePct,
    capitalRecoveredPct: capitalRecoveredPct,
    principalRecoveredPct: principalRecoveredPct,
    projectedBreakEven: projectedBreakEven
  };

  var unrecoveredBuyingCost = Math.max(0, totalBuyingCost - buyingTrackedReturned);
  var realizedTrueProfit = Math.max(0, buyingTrackedReturned - totalBuyingCost);
  var trueRoiPct = netCapitalOutlaid > 0
    ? Number(((totalTrueExpectedProfit / netCapitalOutlaid) * 100).toFixed(1))
    : 0;
  var marginOnBuyingCostPct = totalBuyingCost > 0
    ? Number(((totalTrueExpectedProfit / totalBuyingCost) * 100).toFixed(1))
    : 0;
  var buyingCostRecoveredPct = totalBuyingCost > 0
    ? Math.min(100, Math.round((buyingTrackedReturned / totalBuyingCost) * 100))
    : 0;
  var projectedTrueBreakEven = null;
  if (dealsWithBuyingPrice > 0 && unrecoveredBuyingCost > 0 && avgMonthlyCollectionNonZero > 0) {
    var bpMonthsNeeded = Math.ceil(unrecoveredBuyingCost / avgMonthlyCollectionNonZero);
    var bpTargetDateIso = addMonthsIso(refToday, bpMonthsNeeded);
    var bpTargetInfo = monthsToYmInfo(currentMonthNum + bpMonthsNeeded);
    projectedTrueBreakEven = {
      months: bpMonthsNeeded,
      targetYm: bpTargetInfo.ym,
      targetLabel: bpTargetInfo.fullLabel,
      targetDateIso: bpTargetDateIso,
      monthlyPace: avgMonthlyCollectionNonZero
    };
  }
  var buyingSummary = {
    dealsWithBuyingPrice: dealsWithBuyingPrice,
    missingBuyingPriceCount: missingBuyingPriceCustomers.length,
    missingBuyingPriceCustomers: missingBuyingPriceCustomers,
    totalBuyingCost: totalBuyingCost,
    netCapitalOutlaid: netCapitalOutlaid,
    buyingTrackedDownPayment: buyingTrackedDownPayment,
    buyingTrackedFinanced: buyingTrackedFinanced,
    buyingTrackedCollected: buyingTrackedCollected,
    buyingTrackedReturned: buyingTrackedReturned,
    buyingTrackedExpectedReturn: buyingTrackedExpectedReturn,
    unrecoveredBuyingCost: unrecoveredBuyingCost,
    realizedTrueProfit: realizedTrueProfit,
    perDealRealizedTrueProfit: perDealRealizedTrueProfit,
    trueProfitableDealsCount: trueProfitableDealsCount,
    totalRetailMargin: totalRetailMargin,
    totalEmiChargeOnBuying: totalEmiChargeOnBuying,
    totalTrueExpectedProfit: totalTrueExpectedProfit,
    trueRoiPct: trueRoiPct,
    marginOnBuyingCostPct: marginOnBuyingCostPct,
    buyingCostRecoveredPct: buyingCostRecoveredPct,
    projectedTrueBreakEven: projectedTrueBreakEven
  };

  var activeProRataProfit = Math.max(0, proRataProfitEarned - costFirstRealizedProfit);
  var pendingProfit = Math.max(0, expectedProfit - proRataProfitEarned);
  var pendingOnTrackProfit = Math.max(0, pendingProfit - overdueProfitAtRisk);
  var proRataEarnedPct = expectedProfit > 0 ? Math.min(100, Math.round((proRataProfitEarned / expectedProfit) * 100)) : 0;
  var costFirstRealizedPct = expectedProfit > 0 ? Math.min(100, Math.round((costFirstRealizedProfit / expectedProfit) * 100)) : 0;
  var pendingProfitPct = expectedProfit > 0 ? Math.max(0, 100 - proRataEarnedPct) : 0;
  var profitShareOfEmiPct = trackedFinanced > 0 ? Number(((expectedProfit / trackedFinanced) * 100).toFixed(1)) : 0;
  var profitPerThousandEmi = trackedFinanced > 0 ? Math.round((expectedProfit / trackedFinanced) * 1000) : 0;
  var profitDenom = expectedProfit > 0 ? expectedProfit : 1;
  var profitSegments = [
    {
      key: "realized",
      label: "Realized (cost-recovered)",
      amount: costFirstRealizedProfit,
      pct: expectedProfit > 0 ? Math.round((costFirstRealizedProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((costFirstRealizedProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: "#0D9488"
    },
    {
      key: "accrued",
      label: "Pro-rata earned (active)",
      amount: activeProRataProfit,
      pct: expectedProfit > 0 ? Math.round((activeProRataProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((activeProRataProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: "#16A34A"
    },
    {
      key: "pending_ontrack",
      label: "Pending (on track)",
      amount: pendingOnTrackProfit,
      pct: expectedProfit > 0 ? Math.round((pendingOnTrackProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((pendingOnTrackProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: "#0284C7"
    },
    {
      key: "pending_overdue",
      label: "Pending (overdue risk)",
      amount: overdueProfitAtRisk,
      pct: expectedProfit > 0 ? Math.round((overdueProfitAtRisk / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((overdueProfitAtRisk / profitDenom) * 100).toFixed(2)) : 0,
      color: "#DC2626"
    }
  ];
  var topProfitDeals = dealProfits
    .slice()
    .sort(function (a, b) {
      if (b.expectedProfit !== a.expectedProfit) return b.expectedProfit - a.expectedProfit;
      return b.proRataEarned - a.proRataEarned;
    })
    .slice(0, 5);
  var profitBreakdown = {
    expectedProfit: expectedProfit,
    proRataProfitEarned: proRataProfitEarned,
    costFirstRealizedProfit: costFirstRealizedProfit,
    activeProRataProfit: activeProRataProfit,
    pendingProfit: pendingProfit,
    pendingOnTrackProfit: pendingOnTrackProfit,
    overdueProfitAtRisk: overdueProfitAtRisk,
    proRataEarnedPct: proRataEarnedPct,
    costFirstRealizedPct: costFirstRealizedPct,
    pendingProfitPct: pendingProfitPct,
    profitShareOfEmiPct: profitShareOfEmiPct,
    profitPerThousandEmi: profitPerThousandEmi,
    periodProfitCollected: periodProfitCollected,
    totalLast6MonthsProfit: totalLast6MonthsProfit,
    profitSegments: profitSegments,
    dealProfits: topProfitDeals
  };

  return {
    totalCustomers: totalCustomers,
    activeCount: activeCount,
    paidCount: paidCount,
    upcomingCount: upcomingCount,
    dueSoonCount: dueSoonCount,
    overdueCount: overdueCount,
    totalFinanced: totalFinanced,
    totalCollected: totalCollected,
    totalRemainingDue: totalRemainingDue,
    totalDueTillToday: totalDueTillToday,
    totalOverdue: totalOverdue,
    totalDueToday: totalDueToday,
    totalFutureDue: totalFutureDue,
    totalMarketPrice: totalMarketPrice,
    dealsWithMarketPrice: dealsWithMarketPrice,
    totalDownPayment: totalDownPayment,
    totalBookValue: totalBookValue,
    totalEmiCharge: totalEmiCharge,
    avgInterestRate: avgInterestRate,
    avgDealSize: avgDealSize,
    collectionPct: collectionPct,
    parPct: parPct,
    portfolioSegments: portfolioSegments,
    statusSegments: statusSegments,
    monthlyCollections: monthlyCollections,
    maxMonthlyCollection: maxMonthlyCollection,
    totalLast6MonthsCollected: totalLast6MonthsCollected,
    monthlyForecast: monthlyForecast,
    maxMonthlyForecast: maxMonthlyForecast,
    totalNext6MonthsExpected: totalNext6MonthsExpected,
    overdueBacklog: overdueBacklog,
    methodBreakdown: methodBreakdown,
    dateRange: dateRange,
    periodSummary: periodSummary,
    dateWindows: dateWindows,
    agingBuckets: agingBuckets,
    agingTotal: agingTotal,
    riskCustomers: riskCustomers,
    topDebtors: topDebtors,
    investmentSummary: investmentSummary,
    buyingSummary: buyingSummary,
    profitBreakdown: profitBreakdown,
    collectionsTimeline: collectionsTimeline,
    currentCollectionTimelineIdx: currentCollectionTimelineIdx,
    avgMonthlyCollectionNonZero: avgMonthlyCollectionNonZero,
    forecastTimeline: forecastTimeline,
    currentForecastTimelineIdx: currentForecastTimelineIdx
  };
}

function normalizeBdPhone(raw) {
  var ascii = String(raw || "").replace(/[\u09E6-\u09EF]/g, function (ch) {
    return String(ch.charCodeAt(0) - 0x09E6);
  });
  var cleaned = ascii.trim().replace(/[\s\-()./]/g, "");
  if (!cleaned) return null;
  var hadPlus = cleaned.charAt(0) === "+";
  var digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (!hadPlus && /^00\d{10,}$/.test(digits)) {
    digits = digits.slice(2);
    hadPlus = true;
  }
  // 880 + 10 digits (e.g. 8801712345678 or +8801712345678)
  if (/^880\d{10}$/.test(digits)) {
    return { wa: digits, tel: "+" + digits, display: "0" + digits.slice(3) };
  }
  // 8800 + 10 digits (accidental extra 0 after 880)
  if (/^8800\d{10}$/.test(digits)) {
    var core14 = digits.slice(4);
    return { wa: "880" + core14, tel: "+880" + core14, display: "0" + core14 };
  }
  // 88 + 10 digits starting with 1 (missing 0 after 88)
  if (/^881\d{9}$/.test(digits)) {
    var core12 = digits.slice(2);
    return { wa: "880" + core12, tel: "+880" + core12, display: "0" + core12 };
  }
  // 0 + 10 digits = 11 digits (e.g. 01712345678, +01712345678)
  if (/^0\d{10}$/.test(digits)) {
    return { wa: "88" + digits, tel: "+88" + digits, display: digits };
  }
  // 10 digits without leading 0 (e.g. 1712345678 when Google Sheets strips leading 0)
  if (!hadPlus && /^\d{10}$/.test(digits)) {
    return { wa: "880" + digits, tel: "+880" + digits, display: "0" + digits };
  }
  // Explicit non-BD international number
  if (hadPlus) {
    return { wa: digits, tel: "+" + digits, display: "+" + digits };
  }
  return { wa: digits, tel: "+" + digits, display: digits };
}

function getReceiptStrings(lang) {
  if (lang === "bn") {
    return {
      lang: "bn",
      receiptTitle: "পেমেন্ট রসিদ",
      statementTitle: "কাস্টমার বকেয়া বিবরণী",
      passbookTitle: "কিস্তি পাসবুক",
      receiptSubtitle: "কিস্তি জমার রসিদ",
      statementSubtitle: "কাস্টমার বাকি ও পরিশোধ বিবরণী",
      passbookSubtitle: "কিস্তি পাসবুক ও সময়সূচী",
      reminderHeader: "কিস্তি তাগাদা",
      greeting: "আসসালামু আলাইকুম",
      overdueLine: "বকেয়া কিস্তি",
      daysUnit: "দিন",
      upcomingLine: "আসন্ন কিস্তি",
      dueWord: "তারিখ",
      reminderFooter: "অনুগ্রহ করে দ্রুত পরিশোধ করুন। ধন্যবাদ!",
      date: "তারিখ",
      customer: "ক্রেতা",
      phone: "মোবাইল",
      item: "পণ্য",
      paidAmount: "জমার পরিমাণ",
      method: "মাধ্যম",
      paymentDate: "জমার তারিখ",
      note: "নোট",
      saleDate: "বিক্রির তারিখ",
      plan: "মেয়াদ",
      monthsUnit: "মাস",
      marketPrice: "নগদ মূল্য",
      totalEmiPrice: "মোট মূল্য (কিস্তিসহ)",
      downPayment: "ডাউন পেমেন্ট",
      totalDue: "মোট কিস্তি",
      totalPaid: "মোট জমা",
      currentDue: "আজ পর্যন্ত বকেয়া",
      remainingDue: "মোট অবশিষ্ট বাকি",
      nextDue: "পরবর্তী কিস্তি",
      onWord: "তারিখ",
      emiSchedule: "কিস্তির সময়সূচী",
      colNo: "#",
      colDueDate: "তারিখ",
      colEmi: "কিস্তি",
      colPaid: "জমা",
      colStatus: "অবস্থা",
      recentPayments: "সাম্প্রতিক জমা",
      paymentHistory: "জমার ইতিহাস",
      noPayments: "এখনও কোনো টাকা জমা হয়নি।",
      paid: "পরিশোধিত",
      partial: "আংশিক",
      overdue: "বকেয়া",
      dueToday: "আজকে বাকি",
      upcoming: "আসন্ন",
      stampPaid: "সম্পূর্ণ পরিশোধিত",
      stampOverdue: "বকেয়া আছে",
      stampActive: "চলমান",
      signature: "দোকানের স্বাক্ষর ও সিল",
      thankYou: "ধন্যবাদ!"
    };
  }
  return {
    lang: "en",
    receiptTitle: "Payment receipt",
    statementTitle: "Customer ledger receipt",
    passbookTitle: "EMI Passbook",
    receiptSubtitle: "Installment Payment Receipt",
    statementSubtitle: "Customer Due Statement",
    passbookSubtitle: "Installment Passbook & Schedule",
    reminderHeader: "Installment Reminder",
    greeting: "Assalamu Alaikum",
    overdueLine: "Overdue amount",
    daysUnit: "days",
    upcomingLine: "Upcoming EMI",
    dueWord: "Due",
    reminderFooter: "Please pay at your earliest convenience. Thank you!",
    date: "Date",
    customer: "Customer",
    phone: "Phone",
    item: "Item",
    paidAmount: "Paid amount",
    method: "Method",
    paymentDate: "Payment date",
    note: "Note",
    saleDate: "Sale date",
    plan: "Plan",
    monthsUnit: "months",
    marketPrice: "Market price",
    totalEmiPrice: "Total price (with EMI)",
    downPayment: "Down payment",
    totalDue: "Total due",
    totalPaid: "Total paid",
    currentDue: "Current due (till today)",
    remainingDue: "Remaining due",
    nextDue: "Next due",
    onWord: "on",
    emiSchedule: "EMI Schedule",
    colNo: "#",
    colDueDate: "Due Date",
    colEmi: "EMI",
    colPaid: "Paid",
    colStatus: "Status",
    recentPayments: "Recent payments",
    paymentHistory: "Payment history",
    noPayments: "No payments recorded yet.",
    paid: "Paid",
    partial: "Partial",
    overdue: "Overdue",
    dueToday: "Due today",
    upcoming: "Upcoming",
    stampPaid: "PAID OFF",
    stampOverdue: "OVERDUE",
    stampActive: "ACTIVE",
    signature: "Authorized signature",
    thankYou: "Thank you!"
  };
}

function getCustomerTotalEmiPrice(customer) {
  if (!customer) return 0;
  var dp = Math.max(0, Math.round(Number(customer.downPayment) || 0));
  var due = Math.max(0, Math.round(Number(customer.totalDue) || 0));
  return dp + due;
}

function buildReceiptFilename(shopName, mode, customerName, dateIso) {
  function slug(val, fallback) {
    var s = String(val || "")
      .trim()
      .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!s) return fallback;
    return s.slice(0, 32).replace(/-+$/g, "") || fallback;
  }
  var modeLabel = mode === "passbook" ? "passbook" : (mode === "payment" ? "receipt" : "statement");
  var datePart = formatShortDate(dateIso || todayIso()).replace(/\//g, "-");
  return slug(shopName, "shop") + "_" + modeLabel + "_" + slug(customerName, "customer") + "_" + datePart + ".jpg";
}

function formatReceiptText(opts) {
  var shopName = (opts.shopName || "Shohag Shop").trim();
  var customer = opts.customer;
  var ledger = opts.ledger;
  var payment = opts.payment;
  var mode = opts.mode || "ledger";
  var refDate = opts.today || todayIso();
  var s = getReceiptStrings(opts.lang);
  var lines = [];

  if (mode === "reminder") {
    lines.push("*" + shopName + "* — " + s.reminderHeader);
    lines.push(s.greeting + " " + customer.name + ",");
    lines.push(s.item + ": " + customer.product);
    if (ledger.overdueAmount > 0) {
      lines.push(s.overdueLine + ": ৳ " + formatTaka(ledger.overdueAmount) + " (" + ledger.overdueDays + " " + s.daysUnit + ")");
    } else if (ledger.nextDue) {
      lines.push(s.upcomingLine + ": ৳ " + formatTaka(ledger.nextDue.due) + " (" + s.dueWord + ": " + formatShortDate(ledger.nextDue.dueDate) + ")");
    }
    lines.push(s.remainingDue + ": ৳ " + formatTaka(ledger.remainingDue));
    lines.push(s.reminderFooter);
    return lines.join("\n");
  }

  lines.push("*" + shopName + "*");
  lines.push(mode === "payment" ? s.receiptSubtitle : (mode === "passbook" ? s.passbookSubtitle : s.statementSubtitle));
  lines.push(s.date + ": " + formatShortDate(refDate));
  if (mode === "passbook") {
    var stampLabel = ledger.remainingDue === 0
      ? s.stampPaid
      : (ledger.overdueAmount > 0 ? s.stampOverdue : s.stampActive);
    lines.push(s.colStatus + ": " + stampLabel);
  }
  lines.push("------------------------");
  lines.push(s.customer + ": " + customer.name);
  if (customer.phone) {
    var fmtPhone = normalizeBdPhone(customer.phone);
    lines.push(s.phone + ": " + (fmtPhone ? fmtPhone.display : customer.phone));
  }
  lines.push(s.item + ": " + customer.product);
  if (mode === "passbook") {
    lines.push(s.saleDate + ": " + formatShortDate(customer.saleDate) + " (" + customer.months + " " + s.monthsUnit + ")");
    if (Number(customer.marketPrice) > 0) lines.push(s.marketPrice + ": ৳ " + formatTaka(customer.marketPrice));
    var totalEmiPrice = getCustomerTotalEmiPrice(customer);
    if (totalEmiPrice > 0) lines.push(s.totalEmiPrice + ": ৳ " + formatTaka(totalEmiPrice));
    if (Number(customer.downPayment) > 0) lines.push(s.downPayment + ": ৳ " + formatTaka(customer.downPayment));
  }
  lines.push("------------------------");

  if (mode === "payment" && payment) {
    lines.push(s.paidAmount + ": ৳ " + formatTaka(payment.amount));
    lines.push(s.paymentDate + ": " + formatShortDate(payment.paymentDate));
    if (payment.note) lines.push(s.note + ": " + payment.note);
    lines.push("------------------------");
  }

  lines.push(s.totalDue + ": ৳ " + formatTaka(customer.totalDue));
  lines.push(s.totalPaid + ": ৳ " + formatTaka(ledger.totalPaid));
  if (mode === "passbook" && ledger.dueTillToday > 0) {
    lines.push(s.currentDue + ": ৳ " + formatTaka(ledger.dueTillToday));
  }
  lines.push(s.remainingDue + ": ৳ " + formatTaka(ledger.remainingDue));
  if (ledger.nextDue) {
    lines.push(s.nextDue + ": ৳ " + formatTaka(ledger.nextDue.due) + " (" + formatShortDate(ledger.nextDue.dueDate) + ")");
  }

  if (mode === "passbook" && Array.isArray(ledger.schedule) && ledger.schedule.length) {
    lines.push("------------------------");
    lines.push(s.emiSchedule + ":");
    for (var i = 0; i < ledger.schedule.length; i++) {
      var row = ledger.schedule[i];
      var mark = row.state === "paid" ? "✓" : (row.state === "partial" ? "◐" : "○");
      var stLabel = row.state === "paid"
        ? s.paid
        : (row.state === "partial"
            ? s.partial
            : (row.isOverdue ? s.overdue : (row.isDueToday ? s.dueToday : s.upcoming)));
      lines.push(
        mark + " " + row.index + ". " + formatShortDate(row.dueDate) +
        " · " + s.colEmi + " ৳ " + formatTaka(row.expected) +
        " · " + s.colPaid + " ৳ " + formatTaka(row.paid || 0) +
        " (" + stLabel + ")"
      );
    }
  }

  if (mode !== "payment") {
    var payList = Array.isArray(ledger.paymentsDesc) ? ledger.paymentsDesc : [];
    if (mode === "passbook") {
      lines.push("------------------------");
      lines.push(s.paymentHistory + ":");
      if (payList.length) {
        for (var j = 0; j < payList.length; j++) {
          var p = payList[j];
          var pLine = formatShortDate(p.paymentDate) + ": ৳ " + formatTaka(p.amount);
          if (p.note) pLine += " — " + p.note;
          lines.push(pLine);
        }
      } else {
        lines.push(s.noPayments);
      }
    } else if (payList.length) {
      lines.push("------------------------");
      lines.push(s.recentPayments + ":");
      var recentLimit = Math.min(5, payList.length);
      for (var k = 0; k < recentLimit; k++) {
        var rp = payList[k];
        var rpLine = formatShortDate(rp.paymentDate) + ": ৳ " + formatTaka(rp.amount);
        if (rp.note) rpLine += " — " + rp.note;
        lines.push(rpLine);
      }
    }
  }

  lines.push("------------------------");
  lines.push(s.thankYou);
  return lines.join("\n");
}

function createDemoDataset(refToday) {
  var t = refToday || todayIso();
  var nowIso = t + "T10:00:00.000Z";

  function makeDemoCustomer(id, name, phone, product, address, notes, totalDue, months, lmonthPct, saleDate, firstDueDate, marketPrice, downPayment, interestRate, buyingPrice) {
    var sched = buildInstallmentSchedule({ totalDue: totalDue, months: months, firstDueDate: firstDueDate, lmonthPct: lmonthPct });
    return {
      id: id,
      name: name,
      phone: phone,
      product: product,
      address: address,
      notes: notes,
      buyingPrice: buyingPrice !== undefined ? buyingPrice : "",
      marketPrice: marketPrice,
      downPayment: downPayment,
      interestRate: interestRate,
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
      addDaysIso(addMonthsIso(t, -1), -12),
      30000,
      6500,
      19,
      26500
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
      addDaysIso(addMonthsIso(t, -2), -5),
      56000,
      11700,
      22,
      49500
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
      t,
      20500,
      5000,
      16,
      ""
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
      addDaysIso(addMonthsIso(t, -1), 3),
      35000,
      8100,
      19,
      28000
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
      addMonthsIso(t, -2),
      17000,
      4000,
      15,
      15000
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
  var APP_VERSION = "v2.2.3";
  var APP_RELEASE_DATE = "20/12/2026";
  var DEFAULT_SHEET_URL = "https://script.google.com/macros/s/AKfycbxaKWKI9L3ZMWthUbEU9442ZjP3uO9zZVFnWTBF93QZ37Y7587YEUFvw95UXDVYU-cSpQ/exec";
  var IS_LOCAL_HOST = (function () {
    try {
      var h = String(window.location && window.location.hostname || "").toLowerCase();
      var proto = String(window.location && window.location.protocol || "").toLowerCase();
      return proto === "file:" || h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]" || h.endsWith(".local");
    } catch (e) {
      return false;
    }
  })();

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
    LANG: "shohag_due_lang",
    INSTALL_SEEN: "shohag_due_install_prompt_seen",
    PIN_VERIFIED_DATE: "shohag_due_pin_verified_date",
    PIN_EXPIRES_ON: "shohag_due_pin_expires_on",
    PIN_TIER: "shohag_due_pin_tier",
    VERIFIED_PIN: "shohag_due_verified_pin",
    DEMO_APP_PIN: "shohag_due_demo_app_pin"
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
    var onBeforeUnmount = Vue.onBeforeUnmount;

    createApp({
      setup: function () {
        var today = ref(todayIso());
        var isOnline = ref(typeof navigator !== "undefined" ? navigator.onLine : true);

        var savedSettings = safeReadJson(STORAGE_KEYS.SETTINGS, {});
        var settings = reactive(Object.assign({
          shopName: "Shohag Shop",
          defaultLmonthPct: 75,
          sheetUrl: DEFAULT_SHEET_URL,
          sheetPin: ""
        }, savedSettings));
        if (!String(settings.sheetUrl || "").trim()) {
          settings.sheetUrl = DEFAULT_SHEET_URL;
        }

        var initialMode = (function () {
          if (!IS_LOCAL_HOST) return "live";
          try {
            var stored = localStorage.getItem(STORAGE_KEYS.MODE);
            if (stored === "demo" || stored === "live") return stored;
          } catch (e) {}
          return settings.sheetUrl ? "live" : "demo";
        })();
        var appMode = ref(initialMode);

        // Scrub any cached live data so live records always come from Google Sheets only
        try {
          localStorage.removeItem(STORAGE_KEYS.LIVE_CUSTOMERS);
          localStorage.removeItem(STORAGE_KEYS.LIVE_PAYMENTS);
          localStorage.removeItem(STORAGE_KEYS.LIVE_QUEUE);
          localStorage.removeItem("shohag_due_customers_v1");
          localStorage.removeItem("shohag_due_payments_v1");
          if (!IS_LOCAL_HOST) {
            localStorage.removeItem(STORAGE_KEYS.DEMO_CUSTOMERS);
            localStorage.removeItem(STORAGE_KEYS.DEMO_PAYMENTS);
          }
        } catch (e) {}

        // Seed demo storage on local dev hosts only
        var demoCustomers = ref([]);
        var demoPayments = ref([]);
        if (IS_LOCAL_HOST) {
          var savedDemoCust = safeReadJson(STORAGE_KEYS.DEMO_CUSTOMERS, null);
          var savedDemoPay = safeReadJson(STORAGE_KEYS.DEMO_PAYMENTS, null);
          if (!Array.isArray(savedDemoCust) || savedDemoCust.length === 0) {
            var seed = createDemoDataset(today.value);
            demoCustomers.value = seed.customers;
            demoPayments.value = seed.payments;
            safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, seed.customers);
            safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, seed.payments);
          } else {
            demoCustomers.value = savedDemoCust;
            demoPayments.value = Array.isArray(savedDemoPay) ? savedDemoPay : [];
            var demoRefMap = {};
            createDemoDataset(today.value).customers.forEach(function (dc) { demoRefMap[dc.id] = dc; });
            var demoUpdated = false;
            demoCustomers.value.forEach(function (c) {
              var refCust = demoRefMap[c.id];
              if (!refCust) return;
              ["buyingPrice", "marketPrice", "downPayment", "interestRate"].forEach(function (field) {
                if ((c[field] === undefined || c[field] === null || c[field] === "") && refCust[field] !== undefined && refCust[field] !== "") {
                  c[field] = refCust[field];
                  demoUpdated = true;
                }
              });
            });
            if (demoUpdated) {
              safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, demoCustomers.value);
            }
          }
          watch(demoCustomers, function (val) { safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, val); }, { deep: true });
          watch(demoPayments, function (val) { safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, val); }, { deep: true });
        }

        // Live data stays strictly in memory and always loads from Google Sheets
        var liveCustomers = ref([]);
        var livePayments = ref([]);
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
          { id: "stats", label: "Stats", icon: "bi bi-bar-chart-line" },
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

        // Receipt, Passbook & WhatsApp Language (EN / BN)
        var lang = ref((function () {
          try {
            var s = localStorage.getItem(STORAGE_KEYS.LANG);
            return s === "bn" ? "bn" : "en";
          } catch (e) {
            return "en";
          }
        })());
        var langOptions = [
          { value: "en", label: "English" },
          { value: "bn", label: "বাংলা" }
        ];
        var receiptStrings = computed(function () {
          return getReceiptStrings(lang.value);
        });
        function setLang(code) {
          lang.value = code === "bn" ? "bn" : "en";
          try { localStorage.setItem(STORAGE_KEYS.LANG, lang.value); } catch (e) {}
        }

        // Dialog refs
        var syncDialogRef = ref(null);
        var customerDialogRef = ref(null);
        var paymentDialogRef = ref(null);
        var detailDialogRef = ref(null);
        var receiptDialogRef = ref(null);
        var installDialogRef = ref(null);
        var custNameInputRef = ref(null);
        var custProductInputRef = ref(null);
        var custBuyingPriceInputRef = ref(null);
        var custTotalDueInputRef = ref(null);
        var payAmountInputRef = ref(null);
        var importFileRef = ref(null);

        // Stats Chart.js canvas & timeline refs (instances live outside Vue reactive proxies)
        var investmentChartRef = ref(null);
        var collectionsChartRef = ref(null);
        var forecastChartRef = ref(null);
        var healthChartRef = ref(null);
        var profitSplitChartRef = ref(null);
        var proRataTrendChartRef = ref(null);
        var agingChartRef = ref(null);
        var colViewportRef = ref(null);
        var forViewportRef = ref(null);
        var chartInstances = {
          investment: null,
          collections: null,
          forecast: null,
          health: null,
          profitSplit: null,
          proRataTrend: null,
          aging: null
        };

        // Form states
        var customerForm = reactive({
          id: "",
          name: "",
          phone: "",
          product: "",
          address: "",
          notes: "",
          showRefFields: true,
          buyingPrice: "",
          marketPrice: "",
          downPayment: "",
          interestRate: "",
          totalDue: "",
          months: 6,
          lmonthPct: 75,
          saleDate: todayIso(),
          firstDueDate: addMonthsIso(todayIso(), 1),
          firstDueTouched: false,
          scheduleRows: [],
          showScheduleEditor: false,
          scheduleCustomized: false,
          importBoxOpen: false,
          importCodeText: "",
          importError: "",
          importSuccess: "",
          planLocked: true
        });
        var customerErrors = reactive({ name: "", product: "", totalDue: "", schedule: "" });

        var paymentTargetId = ref("");
        var paymentForm = reactive({
          id: "",
          originalAmount: 0,
          createdAt: "",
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

        // PIN Security
        function safeReadStr(key) {
          try { return localStorage.getItem(key) || ""; } catch (e) { return ""; }
        }
        function safeWriteStr(key, val) {
          try {
            if (val) localStorage.setItem(key, String(val));
            else localStorage.removeItem(key);
          } catch (e) {}
        }

        var pinVerifiedDate = ref(safeReadStr(STORAGE_KEYS.PIN_VERIFIED_DATE));
        var pinExpiresOn = ref(safeReadStr(STORAGE_KEYS.PIN_EXPIRES_ON));
        var pinTier = ref(safeReadStr(STORAGE_KEYS.PIN_TIER));
        var verifiedPin = ref(safeReadStr(STORAGE_KEYS.VERIFIED_PIN));
        if (!pinExpiresOn.value && pinVerifiedDate.value === today.value && verifiedPin.value) {
          pinExpiresOn.value = pinVerifiedDate.value;
          pinTier.value = "daily";
          safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, pinExpiresOn.value);
          safeWriteStr(STORAGE_KEYS.PIN_TIER, "daily");
        }

        var pinInput = ref("");
        var pinError = ref("");
        var pinChecking = ref(false);
        var showLoginPin = ref(false);
        var newAppPin = ref("");
        var pinSaving = ref(false);
        var saving = ref(false);
        var loadingLive = ref(false);

        var isUnlocked = computed(function () {
          return Boolean(verifiedPin.value) && Boolean(pinExpiresOn.value) && today.value <= pinExpiresOn.value;
        });

        var pinStatusText = computed(function () {
          if (!isUnlocked.value) return "Locked";
          return "Unlocked";
        });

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

        var statsDatePresets = [
          { id: "all", label: "All time" },
          { id: "today", label: "Today" },
          { id: "7d", label: "7 days" },
          { id: "30d", label: "30 days" },
          { id: "this_month", label: "This month" },
          { id: "last_month", label: "Last month" },
          { id: "this_year", label: "This year" },
          { id: "custom", label: "Custom" }
        ];
        var statsRangePreset = ref("all");
        var statsCustomFrom = ref("");
        var statsCustomTo = ref("");

        function selectStatsPreset(presetId) {
          statsRangePreset.value = presetId;
          if (presetId === "custom") {
            if (!statsCustomFrom.value && !statsCustomTo.value) {
              statsCustomFrom.value = addDaysIso(today.value, -29);
              statsCustomTo.value = today.value;
            }
          } else {
            var resolved = resolveStatsDateRange(presetId, "", "", today.value);
            statsCustomFrom.value = resolved.from;
            statsCustomTo.value = resolved.to;
          }
        }

        function onStatsCustomDateInput() {
          statsRangePreset.value = "custom";
        }

        function resetStatsDateRange() {
          selectStatsPreset("all");
        }

        var businessStats = computed(function () {
          return computeBusinessStats(ledgers.value, activePayments.value, today.value, {
            preset: statsRangePreset.value,
            from: statsCustomFrom.value,
            to: statsCustomTo.value
          });
        });

        var statsSubTabs = [
          { id: "overview", label: "Overview", icon: "bi bi-speedometer2" },
          { id: "profit", label: "Profit", icon: "bi bi-graph-up-arrow" },
          { id: "cashflow", label: "Cashflow", icon: "bi bi-bar-chart-line" },
          { id: "risk", label: "Risk", icon: "bi bi-shield-exclamation" }
        ];
        var statsSubTab = ref("overview");

        var colChartStyle = ref("bar");
        var colChartZoom = ref("6m");
        var forChartStyle = ref("bar");
        var forChartZoom = ref("6m");
        var selectedCollectionYm = ref("");
        var selectedForecastYm = ref("");
        var colViewportWidth = ref(480);
        var forViewportWidth = ref(480);
        var colVisibleMeta = reactive({ rangeLabel: "", total: 0, count: 0, canLeft: false, canRight: false });
        var forVisibleMeta = reactive({ rangeLabel: "", dueTotal: 0, paidTotal: 0, count: 0, canLeft: false, canRight: false });
        var dragState = { active: false, which: "", startX: 0, startScrollLeft: 0, moved: false, justDraggedUntil: 0 };
        var scrollRaf = { col: 0, for: 0 };
        var hasAutoScrolledStats = { col: false, for: false };

        function computeTimelineWidthCss(count, zoom, viewportW) {
          if (zoom === "all" || count <= 1) return "100%";
          var visibleSlots = zoom === "12m" ? 12 : 6;
          var baseW = Math.max(300, Number(viewportW) || 480);
          var slotPx = Math.max(zoom === "12m" ? 44 : 68, Math.floor(baseW / visibleSlots));
          return Math.max(baseW, count * slotPx) + "px";
        }

        var colCanvasWidthCss = computed(function () {
          var tl = businessStats.value.collectionsTimeline || [];
          return computeTimelineWidthCss(tl.length, colChartZoom.value, colViewportWidth.value);
        });

        var forCanvasWidthCss = computed(function () {
          var fl = businessStats.value.forecastTimeline || [];
          return computeTimelineWidthCss(fl.length, forChartZoom.value, forViewportWidth.value);
        });

        var selectedCollectionMonth = computed(function () {
          var tl = businessStats.value.collectionsTimeline || [];
          if (tl.length === 0) return null;
          if (selectedCollectionYm.value) {
            for (var i = 0; i < tl.length; i++) {
              if (tl[i].ym === selectedCollectionYm.value) return tl[i];
            }
          }
          var fallbackIdx = businessStats.value.currentCollectionTimelineIdx;
          return tl[fallbackIdx] || tl[tl.length - 1] || null;
        });

        var selectedForecastMonth = computed(function () {
          var fl = businessStats.value.forecastTimeline || [];
          if (fl.length === 0) return null;
          if (selectedForecastYm.value) {
            for (var i = 0; i < fl.length; i++) {
              if (fl[i].ym === selectedForecastYm.value) return fl[i];
            }
          }
          var fallbackIdx = businessStats.value.currentForecastTimelineIdx;
          return fl[fallbackIdx] || fl[0] || null;
        });

        function updateVisibleTimelineMeta(which) {
          var isCol = which === "col";
          var vp = isCol ? colViewportRef.value : forViewportRef.value;
          var list = isCol ? (businessStats.value.collectionsTimeline || []) : (businessStats.value.forecastTimeline || []);
          var meta = isCol ? colVisibleMeta : forVisibleMeta;
          if (!list.length) {
            meta.rangeLabel = "";
            if (isCol) { meta.total = 0; meta.count = 0; }
            else { meta.dueTotal = 0; meta.paidTotal = 0; meta.count = 0; }
            meta.canLeft = false;
            meta.canRight = false;
            return;
          }
          var scrollLeft = vp ? vp.scrollLeft : 0;
          var clientW = vp ? vp.clientWidth : 0;
          var scrollW = vp ? vp.scrollWidth : 0;
          var zoom = isCol ? colChartZoom.value : forChartZoom.value;
          var startIdx = 0;
          var endIdx = list.length - 1;
          if (zoom !== "all" && scrollW > clientW + 4 && clientW > 0) {
            startIdx = Math.max(0, Math.min(list.length - 1, Math.floor((scrollLeft / scrollW) * list.length)));
            endIdx = Math.max(startIdx, Math.min(list.length - 1, Math.ceil(((scrollLeft + clientW) / scrollW) * list.length) - 1));
          }
          var sumAmt = 0;
          var sumPaid = 0;
          var sumCount = 0;
          for (var i = startIdx; i <= endIdx; i++) {
            if (isCol) {
              sumAmt += list[i].amount || 0;
              sumCount += list[i].count || 0;
            } else {
              sumAmt += list[i].expected || 0;
              sumPaid += list[i].paidAmount || 0;
              sumCount += list[i].installments || 0;
            }
          }
          meta.rangeLabel = startIdx === endIdx
            ? list[startIdx].fullLabel
            : (list[startIdx].shortWithYear + " – " + list[endIdx].shortWithYear);
          if (isCol) {
            meta.total = sumAmt;
            meta.count = sumCount;
          } else {
            meta.dueTotal = sumAmt;
            meta.paidTotal = sumPaid;
            meta.count = sumCount;
          }
          meta.canLeft = Boolean(vp && scrollLeft > 6);
          meta.canRight = Boolean(vp && scrollW > clientW + 6 && (scrollLeft + clientW) < (scrollW - 6));
        }

        function onTimelineScroll(which) {
          if (scrollRaf[which]) cancelAnimationFrame(scrollRaf[which]);
          scrollRaf[which] = requestAnimationFrame(function () {
            scrollRaf[which] = 0;
            updateVisibleTimelineMeta(which);
          });
        }

        function panTimeline(which, dir) {
          var vp = which === "col" ? colViewportRef.value : forViewportRef.value;
          if (!vp) return;
          var step = Math.max(180, Math.round(vp.clientWidth * 0.65));
          vp.scrollBy({ left: dir * step, behavior: "smooth" });
        }

        function jumpTimelineToday(which, smooth) {
          var isCol = which === "col";
          var vp = isCol ? colViewportRef.value : forViewportRef.value;
          var stats = businessStats.value;
          var list = isCol ? (stats.collectionsTimeline || []) : (stats.forecastTimeline || []);
          if (!list.length) return;
          var idx = isCol ? stats.currentCollectionTimelineIdx : stats.currentForecastTimelineIdx;
          if (idx < 0 || idx >= list.length) idx = isCol ? list.length - 1 : 0;
          if (isCol) selectedCollectionYm.value = list[idx].ym;
          else selectedForecastYm.value = list[idx].ym;

          if (!vp) return;
          var targetLeft = 0;
          if (vp.scrollWidth > vp.clientWidth) {
            if (isCol) {
              targetLeft = Math.max(0, Math.round(((idx + 1) / list.length) * vp.scrollWidth) - vp.clientWidth);
            } else {
              targetLeft = Math.max(0, Math.round((idx / list.length) * vp.scrollWidth));
            }
          }
          if (smooth && typeof vp.scrollTo === "function") {
            vp.scrollTo({ left: targetLeft, behavior: "smooth" });
          } else {
            vp.scrollLeft = targetLeft;
          }
          updateVisibleTimelineMeta(which);
        }

        function setTimelineZoom(which, zoom) {
          if (which === "col") colChartZoom.value = zoom;
          else forChartZoom.value = zoom;
          nextTick(function () {
            if (which === "col") renderCollectionsChart(true);
            else renderForecastChart(true);
            nextTick(function () {
              jumpTimelineToday(which, false);
            });
          });
        }

        function onTimelinePointerDown(which, e) {
          if (!e || e.pointerType !== "mouse" || e.button !== 0) return;
          var vp = which === "col" ? colViewportRef.value : forViewportRef.value;
          if (!vp || vp.scrollWidth <= vp.clientWidth) return;
          dragState.active = true;
          dragState.which = which;
          dragState.startX = e.clientX;
          dragState.startScrollLeft = vp.scrollLeft;
          dragState.moved = false;
        }

        function onTimelinePointerMove(e) {
          if (!dragState.active || !e) return;
          var vp = dragState.which === "col" ? colViewportRef.value : forViewportRef.value;
          if (!vp) return;
          var dx = e.clientX - dragState.startX;
          if (Math.abs(dx) > 5) dragState.moved = true;
          if (dragState.moved) {
            vp.scrollLeft = dragState.startScrollLeft - dx;
          }
        }

        function onTimelinePointerUp() {
          if (!dragState.active) return;
          if (dragState.moved) {
            dragState.justDraggedUntil = Date.now() + 180;
          }
          dragState.active = false;
          dragState.moved = false;
        }

        function onTimelineWheel(which, e) {
          var vp = which === "col" ? colViewportRef.value : forViewportRef.value;
          if (!vp || vp.scrollWidth <= vp.clientWidth) return;
          if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            vp.scrollLeft += e.deltaY;
          }
        }

        function jumpToStatusFilter(filterKey) {
          filter.value = filterKey || "all";
          activeTab.value = "customers";
        }

        function destroyChartKeys(keys) {
          (keys || []).forEach(function (k) {
            if (chartInstances[k]) {
              try { chartInstances[k].destroy(); } catch (e) {}
              chartInstances[k] = null;
            }
          });
        }

        function destroyStatsCharts() {
          destroyChartKeys(["investment", "collections", "forecast", "health", "profitSplit", "proRataTrend", "aging"]);
        }

        function getChartPalette() {
          var isDark = resolvedTheme.value === "dark";
          if (isDark) {
            return {
              ink: "#F1F5F9",
              inkMuted: "#B0BEC5",
              grid: "rgba(148, 163, 184, 0.16)",
              surface: "#232F3E",
              tooltipBg: "#0F172A",
              tooltipText: "#F8FAFC",
              tooltipBorder: "#334155",
              profit: "#4ADE80",
              profitSoft: "rgba(74, 222, 128, 0.42)",
              accent: "#38BDF8",
              accentSoft: "rgba(56, 189, 248, 0.42)",
              warn: "#FBBF24",
              warnBg: "rgba(251, 191, 36, 0.85)",
              danger: "#F87171",
              slate: "#94A3B8",
              teal: "#2DD4BF"
            };
          }
          return {
            ink: "#0F1B33",
            inkMuted: "#475569",
            grid: "rgba(15, 27, 51, 0.08)",
            surface: "#FFFFFF",
            tooltipBg: "#0F1B33",
            tooltipText: "#FFFFFF",
            tooltipBorder: "#1E293B",
            profit: "#16A34A",
            profitSoft: "rgba(22, 163, 74, 0.42)",
            accent: "#0284C7",
            accentSoft: "rgba(2, 132, 199, 0.42)",
            warn: "#D97706",
            warnBg: "rgba(217, 119, 6, 0.88)",
            danger: "#DC2626",
            slate: "#64748B",
            teal: "#0D9488"
          };
        }

        function upsertChart(key, canvasEl, config) {
          if (chartInstances[key]) {
            try { chartInstances[key].destroy(); } catch (e) {}
            chartInstances[key] = null;
          }
          if (!canvasEl || !canvasEl.isConnected) return;
          chartInstances[key] = new window.Chart(canvasEl, config);
        }

        function getChartCommon(animate) {
          var palette = getChartPalette();
          var prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          var animDuration = (animate === false || prefersReduced) ? 0 : 240;
          var commonFont = { family: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif', size: 11 };
          var commonTooltip = {
            backgroundColor: palette.tooltipBg,
            titleColor: palette.tooltipText,
            bodyColor: palette.tooltipText,
            footerColor: palette.tooltipText,
            borderColor: palette.tooltipBorder,
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8
          };
          return {
            palette: palette,
            animDuration: animDuration,
            commonFont: commonFont,
            commonTooltip: commonTooltip
          };
        }

        function makeBarValueLabelPlugin(palette) {
          return {
            id: "barValueLabelPlugin",
            afterDatasetsDraw: function (chart) {
              if (!chart || chart.config.type !== "bar") return;
              var cCtx = chart.ctx;
              var metaList = chart.data.datasets.map(function (_ds, idx) { return chart.getDatasetMeta(idx); });
              if (!metaList.length) return;
              var firstVisibleMeta = metaList.find(function (m) { return !m.hidden && m.data && m.data.length > 0; });
              if (!firstVisibleMeta) return;
              var pointCount = firstVisibleMeta.data.length;
              cCtx.save();
              cCtx.fillStyle = palette.ink;
              cCtx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
              cCtx.textAlign = "center";
              cCtx.textBaseline = "bottom";
              for (var i = 0; i < pointCount; i++) {
                var sum = 0;
                var topY = chart.chartArea ? chart.chartArea.bottom : 200;
                var xPos = 0;
                var barW = 0;
                for (var d = 0; d < metaList.length; d++) {
                  var m = metaList[d];
                  if (m.hidden || !m.data || !m.data[i]) continue;
                  var val = Number(chart.data.datasets[d].data[i]) || 0;
                  if (val > 0) {
                    sum += val;
                    var el = m.data[i];
                    if (el.y < topY) topY = el.y;
                    xPos = el.x;
                    if (el.width > barW) barW = el.width;
                  }
                }
                if (sum > 0 && barW >= 20) {
                  cCtx.fillText("৳" + formatCompactTaka(sum), xPos, Math.max(12, topY - 4));
                }
              }
              cCtx.restore();
            }
          };
        }

        function makeAvgLinePlugin(palette, avgVal, labelText) {
          return {
            id: "avgLinePlugin",
            afterDraw: function (chart) {
              if (!avgVal || avgVal <= 0 || !chart.scales || !chart.scales.y || !chart.chartArea) return;
              var yPx = chart.scales.y.getPixelForValue(avgVal);
              if (yPx < chart.chartArea.top || yPx > chart.chartArea.bottom) return;
              var cCtx = chart.ctx;
              cCtx.save();
              cCtx.strokeStyle = palette.inkMuted;
              cCtx.globalAlpha = 0.55;
              cCtx.setLineDash([4, 4]);
              cCtx.lineWidth = 1.25;
              cCtx.beginPath();
              cCtx.moveTo(chart.chartArea.left, yPx);
              cCtx.lineTo(chart.chartArea.right, yPx);
              cCtx.stroke();
              cCtx.globalAlpha = 0.85;
              cCtx.fillStyle = palette.inkMuted;
              cCtx.font = '600 10px "Plus Jakarta Sans", system-ui, sans-serif';
              cCtx.textAlign = "right";
              cCtx.textBaseline = "bottom";
              cCtx.fillText(labelText, chart.chartArea.right - 4, Math.max(chart.chartArea.top + 10, yPx - 3));
              cCtx.restore();
            }
          };
        }

        function renderHealthChart(animate) {
          if (typeof window.Chart !== "function") return;
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || statsSubTab.value !== "overview" || !stats || stats.totalCustomers === 0) {
            destroyChartKeys(["health"]);
            return;
          }
          var cfg = getChartCommon(animate);
          var palette = cfg.palette;
          var activeSegs = (stats.statusSegments || []).filter(function (seg) { return seg.count > 0; });
          if (activeSegs.length === 0) {
            destroyChartKeys(["health"]);
            return;
          }
          upsertChart("health", healthChartRef.value, {
            type: "doughnut",
            data: {
              labels: activeSegs.map(function (seg) { return seg.label; }),
              datasets: [{
                data: activeSegs.map(function (seg) { return seg.count; }),
                backgroundColor: activeSegs.map(function (seg) { return seg.color; }),
                borderWidth: 2,
                borderColor: palette.surface,
                hoverOffset: 4
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: "68%",
              animation: { duration: cfg.animDuration },
              onClick: function (_evt, elements) {
                if (elements && elements.length > 0) {
                  var seg = activeSegs[elements[0].index];
                  if (seg) jumpToStatusFilter(seg.filterKey);
                }
              },
              plugins: {
                legend: { display: false },
                tooltip: Object.assign({}, cfg.commonTooltip, {
                  callbacks: {
                    label: function (ctx) {
                      var seg = activeSegs[ctx.dataIndex];
                      return " " + seg.label + ": " + seg.count + " (" + seg.pct + "%)";
                    }
                  }
                })
              }
            }
          });
        }

        function renderProfitCharts(animate) {
          if (typeof window.Chart !== "function") return;
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || statsSubTab.value !== "profit" || !stats || stats.totalCustomers === 0) {
            destroyChartKeys(["investment", "profitSplit", "proRataTrend"]);
            return;
          }
          var cfg = getChartCommon(animate);
          var palette = cfg.palette;
          var commonFont = cfg.commonFont;
          var commonTooltip = cfg.commonTooltip;
          var inv = stats.investmentSummary;
          var pb = stats.profitBreakdown;
          var mcList = stats.monthlyCollections || [];

          if (inv && inv.dealsWithMarketPrice > 0) {
            upsertChart("investment", investmentChartRef.value, {
              type: "bar",
              data: {
                labels: ["Cash Value Sold", "Capital Invested", "Cash Returned", "Expected Return", "Expected Profit"],
                datasets: [{
                  label: "Amount (BDT)",
                  data: [
                    inv.totalMarketPrice,
                    inv.totalPrincipalInvested,
                    inv.cashReturnedOnTracked,
                    inv.totalExpectedReturn,
                    inv.expectedProfit
                  ],
                  backgroundColor: [palette.slate, palette.warnBg, palette.profit, palette.accent, palette.teal],
                  borderRadius: 6,
                  barThickness: 20
                }]
              },
              options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: cfg.animDuration },
                plugins: {
                  legend: { display: false },
                  tooltip: Object.assign({}, commonTooltip, {
                    callbacks: {
                      label: function (ctx) {
                        return " ৳ " + formatTaka(ctx.parsed.x);
                      }
                    }
                  })
                },
                scales: {
                  x: {
                    beginAtZero: true,
                    grid: { color: palette.grid },
                    border: { display: false },
                    ticks: {
                      color: palette.inkMuted,
                      font: commonFont,
                      callback: function (val) { return "৳ " + formatCompactTaka(val); }
                    }
                  },
                  y: {
                    grid: { display: false },
                    border: { display: false },
                    ticks: {
                      color: palette.ink,
                      font: { family: commonFont.family, size: 11, weight: "600" }
                    }
                  }
                }
              }
            });
          } else {
            destroyChartKeys(["investment"]);
          }

          if (inv && inv.dealsWithMarketPrice > 0 && pb) {
            var activeProfitSegs = (pb.profitSegments || []).filter(function (seg) { return seg.amount > 0; });
            if (activeProfitSegs.length > 0) {
              upsertChart("profitSplit", profitSplitChartRef.value, {
                type: "doughnut",
                data: {
                  labels: activeProfitSegs.map(function (seg) { return seg.label; }),
                  datasets: [{
                    data: activeProfitSegs.map(function (seg) { return seg.amount; }),
                    backgroundColor: activeProfitSegs.map(function (seg) { return seg.color; }),
                    borderWidth: 2,
                    borderColor: palette.surface,
                    hoverOffset: 5
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: "66%",
                  animation: { duration: cfg.animDuration },
                  plugins: {
                    legend: { display: false },
                    tooltip: Object.assign({}, commonTooltip, {
                      callbacks: {
                        label: function (ctx) {
                          var seg = activeProfitSegs[ctx.dataIndex];
                          return " " + seg.label + ": ৳ " + formatTaka(seg.amount) + " (" + seg.pct + "%)";
                        }
                      }
                    })
                  }
                }
              });
            } else {
              destroyChartKeys(["profitSplit"]);
            }

            upsertChart("proRataTrend", proRataTrendChartRef.value, {
              type: "bar",
              data: {
                labels: mcList.map(function (m) { return m.shortLabel; }),
                datasets: [
                  {
                    label: "Principal Recovered",
                    data: mcList.map(function (m) { return m.principalCollected || 0; }),
                    backgroundColor: palette.accentSoft,
                    borderColor: palette.accent,
                    borderWidth: 1,
                    borderRadius: 4,
                    stack: "emi",
                    yAxisID: "y",
                    order: 2
                  },
                  {
                    label: "Pro-Rata Profit",
                    data: mcList.map(function (m) { return m.profitCollected || 0; }),
                    backgroundColor: palette.profit,
                    borderRadius: 4,
                    stack: "emi",
                    yAxisID: "y",
                    order: 2
                  },
                  {
                    type: "line",
                    label: "Cumulative Profit",
                    data: mcList.map(function (m) { return m.cumulativeProfit || 0; }),
                    borderColor: palette.teal,
                    backgroundColor: palette.teal,
                    borderWidth: 2.5,
                    pointRadius: 3.5,
                    pointHoverRadius: 5,
                    tension: 0.32,
                    fill: false,
                    yAxisID: "y1",
                    order: 1
                  }
                ]
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: cfg.animDuration },
                plugins: {
                  legend: {
                    position: "bottom",
                    labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
                  },
                  tooltip: Object.assign({}, commonTooltip, {
                    mode: "index",
                    intersect: false,
                    callbacks: {
                      title: function (items) {
                        var idx = items && items[0] ? items[0].dataIndex : -1;
                        return (idx >= 0 && mcList[idx]) ? mcList[idx].fullLabel : "";
                      },
                      label: function (ctx) {
                        return " " + ctx.dataset.label + ": ৳ " + formatTaka(ctx.parsed.y);
                      },
                      footer: function (items) {
                        var idx = items && items[0] ? items[0].dataIndex : -1;
                        var row = idx >= 0 ? mcList[idx] : null;
                        if (!row) return "";
                        var trackedMonth = (row.principalCollected || 0) + (row.profitCollected || 0);
                        if (trackedMonth <= 0) return "";
                        var sharePct = Number(((row.profitCollected / trackedMonth) * 100).toFixed(1));
                        return "Profit share: " + sharePct + "% of month's tracked EMI";
                      }
                    }
                  })
                },
                scales: {
                  x: {
                    stacked: true,
                    grid: { display: false },
                    border: { color: palette.grid },
                    ticks: { color: palette.inkMuted, font: commonFont }
                  },
                  y: {
                    stacked: true,
                    beginAtZero: true,
                    grid: { color: palette.grid },
                    border: { display: false },
                    ticks: {
                      color: palette.inkMuted,
                      font: commonFont,
                      callback: function (val) { return "৳ " + formatCompactTaka(val); }
                    }
                  },
                  y1: {
                    position: "right",
                    beginAtZero: true,
                    grid: { drawOnChartArea: false },
                    border: { display: false },
                    ticks: {
                      color: palette.teal,
                      font: commonFont,
                      callback: function (val) { return "৳ " + formatCompactTaka(val); }
                    }
                  }
                }
              }
            });
          } else {
            destroyChartKeys(["profitSplit", "proRataTrend"]);
          }
        }

        function renderCollectionsChart(animate) {
          if (typeof window.Chart !== "function") return;
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || statsSubTab.value !== "cashflow" || !stats || stats.totalCustomers === 0) {
            destroyChartKeys(["collections"]);
            return;
          }
          if (colViewportRef.value && colViewportRef.value.clientWidth > 0) {
            var cW = colViewportRef.value.clientWidth;
            if (Math.abs(cW - colViewportWidth.value) > 2) {
              colViewportWidth.value = cW;
              nextTick(function () { renderCollectionsChart(animate); });
              return;
            }
          }
          var cfg = getChartCommon(animate);
          var palette = cfg.palette;
          var commonFont = cfg.commonFont;
          var commonTooltip = cfg.commonTooltip;
          var colTl = stats.collectionsTimeline || [];
          var selColMonth = selectedCollectionMonth.value;
          var selColYm = selColMonth ? selColMonth.ym : "";
          var targetType = colChartStyle.value === "line" ? "line" : "bar";

          // Update selection colors/radii in-place without rebuilding when animate === false
          var existing = chartInstances.collections;
          if (animate === false && existing && existing.canvas === collectionsChartRef.value && existing.config.type === targetType) {
            if (targetType === "line" && existing.data.datasets[0]) {
              existing.data.datasets[0].pointRadius = colTl.map(function (m) { return m.ym === selColYm ? 5 : (m.amount > 0 ? 3 : 1.5); });
              existing.data.datasets[0].pointBackgroundColor = colTl.map(function (m) { return m.ym === selColYm ? palette.accent : palette.profit; });
            } else if (existing.data.datasets.length >= 2) {
              existing.data.datasets[0].backgroundColor = colTl.map(function (m) { return m.ym === selColYm ? palette.profit : palette.profitSoft; });
              existing.data.datasets[0].borderWidth = colTl.map(function (m) { return m.ym === selColYm ? 1.5 : 0; });
              existing.data.datasets[1].backgroundColor = colTl.map(function (m) { return m.ym === selColYm ? palette.accent : palette.accentSoft; });
              existing.data.datasets[1].borderWidth = colTl.map(function (m) { return m.ym === selColYm ? 1.5 : 0; });
            }
            existing.update("none");
            return;
          }

          var colPlugins = [makeAvgLinePlugin(palette, stats.avgMonthlyCollectionNonZero, "Avg")];
          if (colChartStyle.value === "bar") colPlugins.push(makeBarValueLabelPlugin(palette));

          var colDatasets = colChartStyle.value === "line"
            ? [{
                label: "Total Collected",
                data: colTl.map(function (m) { return m.amount; }),
                borderColor: palette.profit,
                backgroundColor: palette.profitSoft,
                borderWidth: 2.5,
                fill: true,
                tension: 0.32,
                pointRadius: colTl.map(function (m) { return m.ym === selColYm ? 5 : (m.amount > 0 ? 3 : 1.5); }),
                pointHoverRadius: 6,
                pointBackgroundColor: colTl.map(function (m) { return m.ym === selColYm ? palette.accent : palette.profit; })
              }]
            : [
                {
                  label: "Collected",
                  data: colTl.map(function (m) { return m.amount; }),
                  backgroundColor: colTl.map(function (m) {
                    return m.ym === selColYm ? palette.profit : palette.profitSoft;
                  }),
                  borderColor: palette.profit,
                  borderWidth: colTl.map(function (m) { return m.ym === selColYm ? 1.5 : 0; }),
                  borderRadius: 4,
                  maxBarThickness: 36
                }
              ];

          upsertChart("collections", collectionsChartRef.value, {
            type: targetType,
            plugins: colPlugins,
            data: {
              labels: colTl.map(function (m) { return m.shortWithYear; }),
              datasets: colDatasets
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 18 } },
              animation: { duration: cfg.animDuration },
              onClick: function (_evt, elements) {
                if (Date.now() < dragState.justDraggedUntil) return;
                if (elements && elements.length > 0 && colTl[elements[0].index]) {
                  selectedCollectionYm.value = colTl[elements[0].index].ym;
                }
              },
              plugins: {
                legend: {
                  position: "bottom",
                  labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
                },
                tooltip: Object.assign({}, commonTooltip, {
                  mode: "index",
                  intersect: false,
                  callbacks: {
                    title: function (items) {
                      var idx = items && items[0] ? items[0].dataIndex : -1;
                      var row = idx >= 0 ? colTl[idx] : null;
                      if (!row) return "";
                      return row.fullLabel + (row.isCurrentMonth ? " (Current)" : "");
                    },
                    label: function (ctx) {
                      return " " + ctx.dataset.label + ": ৳ " + formatTaka(ctx.parsed.y);
                    },
                    footer: function (items) {
                      var idx = items && items[0] ? items[0].dataIndex : -1;
                      var row = idx >= 0 ? colTl[idx] : null;
                      if (!row) return "";
                      var lines = ["Total: ৳ " + formatTaka(row.amount) + " (" + row.count + " " + (row.count === 1 ? "payment" : "payments") + ")"];
                      if (row.profitCollected > 0) {
                        lines.push("Est. Profit: ৳ " + formatTaka(row.profitCollected));
                      }
                      if (row.prevMonthDeltaPct !== null) {
                        lines.push("vs prev month: " + (row.prevMonthDeltaPct >= 0 ? "+" : "") + row.prevMonthDeltaPct + "%");
                      }
                      return lines;
                    }
                  }
                })
              },
              scales: {
                x: {
                  stacked: colChartStyle.value === "bar",
                  grid: { display: false },
                  border: { color: palette.grid },
                  ticks: {
                    autoSkip: colChartZoom.value === "all",
                    maxRotation: 0,
                    color: function (ctx) {
                      var row = colTl[ctx.index];
                      if (row && row.isCurrentMonth) return palette.accent;
                      if (row && row.ym === selColYm) return palette.ink;
                      return palette.inkMuted;
                    },
                    font: function (ctx) {
                      var row = colTl[ctx.index];
                      var isBold = row && (row.isCurrentMonth || row.ym === selColYm);
                      return { family: commonFont.family, size: 10.5, weight: isBold ? "700" : "500" };
                    }
                  }
                },
                y: {
                  stacked: colChartStyle.value === "bar",
                  beginAtZero: true,
                  suggestedMax: stats.avgMonthlyCollectionNonZero > 0 ? Math.round(stats.avgMonthlyCollectionNonZero * 1.2) : undefined,
                  grid: { color: palette.grid },
                  border: { display: false },
                  ticks: {
                    color: palette.inkMuted,
                    font: commonFont,
                    callback: function (val) { return "৳ " + formatCompactTaka(val); }
                  }
                }
              }
            }
          });

          nextTick(function () {
            if (!hasAutoScrolledStats.col && colViewportRef.value && colViewportRef.value.clientWidth > 0) {
              hasAutoScrolledStats.col = true;
              jumpTimelineToday("col", false);
            } else {
              updateVisibleTimelineMeta("col");
            }
          });
        }

        function renderForecastChart(animate) {
          if (typeof window.Chart !== "function") return;
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || statsSubTab.value !== "cashflow" || !stats || stats.totalCustomers === 0) {
            destroyChartKeys(["forecast"]);
            return;
          }
          if (forViewportRef.value && forViewportRef.value.clientWidth > 0) {
            var fW = forViewportRef.value.clientWidth;
            if (Math.abs(fW - forViewportWidth.value) > 2) {
              forViewportWidth.value = fW;
              nextTick(function () { renderForecastChart(animate); });
              return;
            }
          }
          var cfg = getChartCommon(animate);
          var palette = cfg.palette;
          var commonFont = cfg.commonFont;
          var commonTooltip = cfg.commonTooltip;
          var forTl = stats.forecastTimeline || [];
          var selForMonth = selectedForecastMonth.value;
          var selForYm = selForMonth ? selForMonth.ym : "";
          var targetType = forChartStyle.value === "line" ? "line" : "bar";

          var existing = chartInstances.forecast;
          if (animate === false && existing && existing.canvas === forecastChartRef.value && existing.config.type === targetType) {
            if (targetType === "line" && existing.data.datasets[0]) {
              existing.data.datasets[0].pointRadius = forTl.map(function (m) { return m.ym === selForYm ? 5 : (m.expected > 0 ? 3 : 1.5); });
            } else if (existing.data.datasets.length >= 3) {
              existing.data.datasets[0].borderWidth = forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; });
              existing.data.datasets[1].borderWidth = forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; });
              existing.data.datasets[2].backgroundColor = forTl.map(function (m) { return m.ym === selForYm ? palette.accent : palette.accentSoft; });
              existing.data.datasets[2].borderWidth = forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; });
            }
            existing.update("none");
            return;
          }

          var forPlugins = forChartStyle.value === "bar" ? [makeBarValueLabelPlugin(palette)] : [];

          var forDatasets = forChartStyle.value === "line"
            ? [
                {
                  label: "Remaining Due",
                  data: forTl.map(function (m) { return m.expected; }),
                  borderColor: palette.accent,
                  backgroundColor: palette.accentSoft,
                  borderWidth: 2.5,
                  fill: true,
                  tension: 0.3,
                  pointRadius: forTl.map(function (m) { return m.ym === selForYm ? 5 : (m.expected > 0 ? 3 : 1.5); }),
                  pointHoverRadius: 6
                },
                {
                  label: "Already Paid",
                  data: forTl.map(function (m) { return m.paidAmount; }),
                  borderColor: palette.profit,
                  backgroundColor: "transparent",
                  borderDash: [4, 3],
                  borderWidth: 2,
                  tension: 0.3,
                  pointRadius: 2.5
                }
              ]
            : [
                {
                  label: "Paid",
                  data: forTl.map(function (m) { return m.paidAmount; }),
                  backgroundColor: palette.profitSoft,
                  borderColor: palette.profit,
                  borderWidth: forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; }),
                  borderRadius: 4,
                  maxBarThickness: 36
                },
                {
                  label: "Overdue",
                  data: forTl.map(function (m) { return m.overdueAmount; }),
                  backgroundColor: "rgba(220, 38, 38, 0.78)",
                  borderColor: palette.danger,
                  borderWidth: forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; }),
                  borderRadius: 4,
                  maxBarThickness: 36
                },
                {
                  label: "Upcoming",
                  data: forTl.map(function (m) { return m.upcomingAmount; }),
                  backgroundColor: forTl.map(function (m) {
                    return m.ym === selForYm ? palette.accent : palette.accentSoft;
                  }),
                  borderColor: palette.accent,
                  borderWidth: forTl.map(function (m) { return m.ym === selForYm ? 1.5 : 0; }),
                  borderRadius: 4,
                  maxBarThickness: 36
                }
              ];

          upsertChart("forecast", forecastChartRef.value, {
            type: targetType,
            plugins: forPlugins,
            data: {
              labels: forTl.map(function (m) { return m.shortWithYear; }),
              datasets: forDatasets
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 18 } },
              animation: { duration: cfg.animDuration },
              onClick: function (_evt, elements) {
                if (Date.now() < dragState.justDraggedUntil) return;
                if (elements && elements.length > 0 && forTl[elements[0].index]) {
                  selectedForecastYm.value = forTl[elements[0].index].ym;
                }
              },
              plugins: {
                legend: {
                  position: "bottom",
                  labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
                },
                tooltip: Object.assign({}, commonTooltip, {
                  mode: "index",
                  intersect: false,
                  callbacks: {
                    title: function (items) {
                      var idx = items && items[0] ? items[0].dataIndex : -1;
                      var row = idx >= 0 ? forTl[idx] : null;
                      if (!row) return "";
                      return row.fullLabel + (row.isCurrentMonth ? " (Current)" : "");
                    },
                    label: function (ctx) {
                      return " " + ctx.dataset.label + ": ৳ " + formatTaka(ctx.parsed.y);
                    },
                    footer: function (items) {
                      var idx = items && items[0] ? items[0].dataIndex : -1;
                      var row = idx >= 0 ? forTl[idx] : null;
                      if (!row) return "";
                      var lines = [
                        "Scheduled Total: ৳ " + formatTaka(row.scheduledTotal),
                        "Remaining Due: ৳ " + formatTaka(row.expected) + " (" + row.installments + " unpaid / " + row.totalInstallments + " EMIs)"
                      ];
                      if (row.collectionEfficiencyPct !== null) {
                        lines.push("Collection efficiency: " + row.collectionEfficiencyPct + "%");
                      }
                      return lines;
                    }
                  }
                })
              },
              scales: {
                x: {
                  stacked: forChartStyle.value === "bar",
                  grid: { display: false },
                  border: { color: palette.grid },
                  ticks: {
                    autoSkip: forChartZoom.value === "all",
                    maxRotation: 0,
                    color: function (ctx) {
                      var row = forTl[ctx.index];
                      if (row && row.isCurrentMonth) return palette.accent;
                      if (row && row.ym === selForYm) return palette.ink;
                      return palette.inkMuted;
                    },
                    font: function (ctx) {
                      var row = forTl[ctx.index];
                      var isBold = row && (row.isCurrentMonth || row.ym === selForYm);
                      return { family: commonFont.family, size: 10.5, weight: isBold ? "700" : "500" };
                    }
                  }
                },
                y: {
                  stacked: forChartStyle.value === "bar",
                  beginAtZero: true,
                  grid: { color: palette.grid },
                  border: { display: false },
                  ticks: {
                    color: palette.inkMuted,
                    font: commonFont,
                    callback: function (val) { return "৳ " + formatCompactTaka(val); }
                  }
                }
              }
            }
          });

          nextTick(function () {
            if (!hasAutoScrolledStats.for && forViewportRef.value && forViewportRef.value.clientWidth > 0) {
              hasAutoScrolledStats.for = true;
              jumpTimelineToday("for", false);
            } else {
              updateVisibleTimelineMeta("for");
            }
          });
        }

        function renderAgingChart(animate) {
          if (typeof window.Chart !== "function") return;
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || statsSubTab.value !== "risk" || !stats || stats.agingTotal <= 0) {
            destroyChartKeys(["aging"]);
            return;
          }
          var cfg = getChartCommon(animate);
          var palette = cfg.palette;
          var buckets = stats.agingBuckets || [];
          upsertChart("aging", agingChartRef.value, {
            type: "bar",
            data: {
              labels: buckets.map(function (b) { return b.label; }),
              datasets: [{
                label: "Overdue Amount (BDT)",
                data: buckets.map(function (b) { return b.amount; }),
                backgroundColor: [palette.warnBg, "#EA580C", palette.danger, "#991B1B"],
                borderRadius: 6,
                barThickness: 20
              }]
            },
            options: {
              indexAxis: "y",
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: cfg.animDuration },
              plugins: {
                legend: { display: false },
                tooltip: Object.assign({}, cfg.commonTooltip, {
                  callbacks: {
                    label: function (ctx) {
                      var b = buckets[ctx.dataIndex];
                      var extra = b ? " (" + b.count + " EMIs · " + b.pct + "%)" : "";
                      return " ৳ " + formatTaka(ctx.parsed.x) + extra;
                    }
                  }
                })
              },
              scales: {
                x: {
                  beginAtZero: true,
                  grid: { color: palette.grid },
                  border: { display: false },
                  ticks: {
                    color: palette.inkMuted,
                    font: cfg.commonFont,
                    callback: function (val) { return "৳ " + formatCompactTaka(val); }
                  }
                },
                y: {
                  grid: { display: false },
                  border: { display: false },
                  ticks: {
                    color: palette.ink,
                    font: { family: cfg.commonFont.family, size: 11, weight: "600" }
                  }
                }
              }
            }
          });
        }

        function renderActiveStatsSubTab(animate) {
          var stats = businessStats.value;
          if (!isUnlocked.value || activeTab.value !== "stats" || !stats || stats.totalCustomers === 0) {
            destroyStatsCharts();
            return;
          }
          var sub = statsSubTab.value;
          if (sub !== "overview") destroyChartKeys(["health"]);
          if (sub !== "profit") destroyChartKeys(["investment", "profitSplit", "proRataTrend"]);
          if (sub !== "cashflow") destroyChartKeys(["collections", "forecast"]);
          if (sub !== "risk") destroyChartKeys(["aging"]);

          if (sub === "overview") {
            renderHealthChart(animate);
          } else if (sub === "profit") {
            renderProfitCharts(animate);
          } else if (sub === "cashflow") {
            renderCollectionsChart(animate);
            renderForecastChart(animate);
          } else if (sub === "risk") {
            renderAgingChart(animate);
          }
        }

        var statsResizeTimer = null;
        function onStatsWindowResize() {
          if (statsResizeTimer) clearTimeout(statsResizeTimer);
          statsResizeTimer = setTimeout(function () {
            if (activeTab.value !== "stats" || statsSubTab.value !== "cashflow" || !isUnlocked.value) return;
            var colChanged = false;
            var forChanged = false;
            if (colViewportRef.value && colViewportRef.value.clientWidth > 0 && Math.abs(colViewportRef.value.clientWidth - colViewportWidth.value) > 2) {
              colViewportWidth.value = colViewportRef.value.clientWidth;
              colChanged = true;
            }
            if (forViewportRef.value && forViewportRef.value.clientWidth > 0 && Math.abs(forViewportRef.value.clientWidth - forViewportWidth.value) > 2) {
              forViewportWidth.value = forViewportRef.value.clientWidth;
              forChanged = true;
            }
            if (colChanged) nextTick(function () { renderCollectionsChart(false); });
            else updateVisibleTimelineMeta("col");
            if (forChanged) nextTick(function () { renderForecastChart(false); });
            else updateVisibleTimelineMeta("for");
          }, 150);
        }

        watch(
          function () {
            return [activeTab.value, statsSubTab.value, isUnlocked.value, businessStats.value, resolvedTheme.value];
          },
          function () {
            nextTick(function () { renderActiveStatsSubTab(true); });
          },
          { flush: "post" }
        );

        watch(
          function () { return [colChartStyle.value, colChartZoom.value]; },
          function () { nextTick(function () { renderCollectionsChart(true); }); },
          { flush: "post" }
        );

        watch(
          function () { return selectedCollectionYm.value; },
          function () { nextTick(function () { renderCollectionsChart(false); }); },
          { flush: "post" }
        );

        watch(
          function () { return [forChartStyle.value, forChartZoom.value]; },
          function () { nextTick(function () { renderForecastChart(true); }); },
          { flush: "post" }
        );

        watch(
          function () { return selectedForecastYm.value; },
          function () { nextTick(function () { renderForecastChart(false); }); },
          { flush: "post" }
        );

        async function copyStatsSnapshot() {
          var s = businessStats.value;
          var inv = s.investmentSummary || {};
          var bs = s.buyingSummary || {};
          var pb = s.profitBreakdown || {};
          var shopName = (settings.shopName || "Shohag Shop").trim();
          var lines = [
            "*" + shopName + "* — EMI Stats Snapshot (" + formatShortDate(today.value) + ")",
            "Mode: " + modeLabel.value + " | Customers: " + s.totalCustomers + " (" + s.activeCount + " active, " + s.paidCount + " paid off)",
            "Remaining Due: ৳ " + formatTaka(s.totalRemainingDue) + " | Due Till Today: ৳ " + formatTaka(s.totalDueTillToday),
            "Overdue: ৳ " + formatTaka(s.totalOverdue) + " (" + s.overdueCount + " accts, PAR " + s.parPct + "%)",
            s.dateRange.label + " Collected: ৳ " + formatTaka(s.periodSummary.collectedAmount) + " (" + s.periodSummary.collectedCount + " payments)"
          ];
          if (bs.dealsWithBuyingPrice > 0) {
            lines.push(
              "Internal Buying Cost (" + bs.dealsWithBuyingPrice + "/" + s.totalCustomers + " tracked): Cost ৳ " + formatTaka(bs.totalBuyingCost) +
              " | True Profit ৳ " + formatTaka(bs.totalTrueExpectedProfit) + " (ROI +" + bs.trueRoiPct + "%)"
            );
          }
          if (inv.dealsWithMarketPrice > 0) {
            lines.push(
              "Investment & Profit (" + inv.dealsWithMarketPrice + " tracked): Market ৳ " + formatTaka(inv.totalMarketPrice) +
              " | Invested ৳ " + formatTaka(inv.totalPrincipalInvested) +
              " | Cash Returned ৳ " + formatTaka(inv.cashReturnedOnTracked) + " (" + inv.capitalRecoveredPct + "%)"
            );
            lines.push(
              "Expected Profit: ৳ " + formatTaka(pb.expectedProfit) + " (ROI +" + inv.roiPct + "%)" +
              " | Pro-Rata Earned: ৳ " + formatTaka(pb.proRataProfitEarned) +
              " | Realized: ৳ " + formatTaka(pb.costFirstRealizedProfit)
            );
            if (inv.projectedBreakEven) {
              lines.push("Est. Break-Even: ~" + inv.projectedBreakEven.months + "m (" + inv.projectedBreakEven.targetLabel + ")");
            }
          }
          var text = lines.join("\n");
          try {
            await navigator.clipboard.writeText(text);
          } catch (e) {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          showToast("Stats summary copied", "success");
        }

        function exportStatsCsv() {
          function csvCell(v) {
            var str = String(v === null || v === undefined ? "" : v);
            return '"' + str.replace(/"/g, '""') + '"';
          }
          var s = businessStats.value;
          var inv = s.investmentSummary || {};
          var bs = s.buyingSummary || {};
          var pb = s.profitBreakdown || {};
          var rows = [
            ["Section", "Metric / Customer", "Value / Item", "Extra", "Notes"],
            ["Summary", "As of", formatShortDate(today.value), modeLabel.value, settings.shopName || "Shohag Shop"],
            ["Summary", "Total Customers", s.totalCustomers, s.activeCount + " active", s.paidCount + " paid off"],
            ["Summary", "Total Remaining Due", s.totalRemainingDue, "Collection Rate " + s.collectionPct + "%", ""],
            ["Summary", "Due Till Today", s.totalDueTillToday, "Overdue " + s.totalOverdue, "PAR " + s.parPct + "%"],
            ["Summary", "Date Range (" + s.dateRange.label + ") Collected", s.periodSummary.collectedAmount, s.periodSummary.collectedCount + " payments", "Est profit " + (pb.periodProfitCollected || 0)],
            ["Summary", "Cash Value Sold (Market)", inv.totalMarketPrice || 0, (inv.dealsWithMarketPrice || 0) + " tracked deals", ""],
            ["Summary", "Capital Invested", inv.totalPrincipalInvested || 0, "Cash returned " + (inv.cashReturnedOnTracked || 0), (inv.capitalRecoveredPct || 0) + "% recovered"],
            ["Summary", "Expected EMI Profit", pb.expectedProfit || 0, "ROI +" + (inv.roiPct || 0) + "%", "Pro-rata earned " + (pb.proRataProfitEarned || 0) + ", Realized " + (pb.costFirstRealizedProfit || 0)],
            ["Summary (Internal)", "Total Buying Cost", bs.totalBuyingCost || 0, (bs.dealsWithBuyingPrice || 0) + " tracked deals", (bs.missingBuyingPriceCount || 0) + " missing"],
            ["Summary (Internal)", "True Expected Profit", bs.totalTrueExpectedProfit || 0, "True ROI +" + (bs.trueRoiPct || 0) + "%", "Margin " + (bs.totalRetailMargin || 0) + " + EMI " + (bs.totalEmiChargeOnBuying || 0)],
            [],
            ["Customer", "Phone", "Item", "Overdue Days", "Remaining Due"]
          ];
          ledgers.value.forEach(function (l) {
            rows.push([
              l.customer.name,
              l.customer.phone || "",
              l.customer.product || "",
              l.overdueDays || 0,
              l.remainingDue || 0
            ]);
          });
          var csv = rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
          var blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "shohag-stats-" + today.value + ".csv";
          a.click();
          URL.revokeObjectURL(url);
          showToast("Stats CSV exported", "success");
        }

        onBeforeUnmount(function () {
          destroyStatsCharts();
          window.removeEventListener("resize", onStatsWindowResize);
          if (statsResizeTimer) clearTimeout(statsResizeTimer);
          if (scrollRaf.col) cancelAnimationFrame(scrollRaf.col);
          if (scrollRaf.for) cancelAnimationFrame(scrollRaf.for);
        });

        var customerFilterCounts = computed(function () {
          var t = today.value;
          var list = ledgers.value;
          var keys = ["all", "active", "overdue", "due_today", "due_week", "due_month", "paid", "missing_buying"];
          var counts = Object.create(null);
          keys.forEach(function (k) { counts[k] = 0; });
          for (var i = 0; i < list.length; i++) {
            for (var kIdx = 0; kIdx < keys.length; kIdx++) {
              var k = keys[kIdx];
              if (matchesCustomerFilter(list[i], k, t)) counts[k]++;
            }
          }
          return counts;
        });

        var filteredLedgers = computed(function () {
          var q = searchQuery.value.trim().toLowerCase();
          var list = ledgers.value.filter(function (item) {
            if (!matchesCustomerFilter(item, filter.value, today.value)) return false;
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
          if (!settings.sheetUrl) return "mode-dot-live-pending";
          return "mode-dot-live-ok";
        });

        var previewTotalDue = computed(function () {
          return Math.max(0, Math.round(parseNumInput(customerForm.totalDue)));
        });

        var previewBuyingProfit = computed(function () {
          var bpRaw = String(customerForm.buyingPrice || "").trim();
          var bp = bpRaw !== "" ? Math.max(0, Math.round(parseNumInput(bpRaw))) : 0;
          if (bp <= 0) return null;
          var dp = Math.max(0, Math.round(parseNumInput(customerForm.downPayment)));
          var mp = Math.max(0, Math.round(parseNumInput(customerForm.marketPrice)));
          var due = previewTotalDue.value;
          var totalEmiPrice = dp + due;
          var totalProfit = totalEmiPrice - bp;
          var retailMargin = mp > 0 ? (mp - bp) : null;
          var emiCharge = mp > 0 ? Math.max(0, due - Math.max(0, mp - dp)) : null;
          return {
            buyingPrice: bp,
            totalEmiPrice: totalEmiPrice,
            totalProfit: totalProfit,
            retailMargin: retailMargin,
            emiCharge: emiCharge
          };
        });

        var missingBuyingPriceLedgers = computed(function () {
          return ledgers.value.filter(function (l) {
            return !(Number(l.customer && l.customer.buyingPrice) > 0);
          });
        });

        var previewScheduleSummary = computed(function () {
          var rows = customerForm.scheduleRows;
          if (Array.isArray(rows) && rows.length > 0) {
            return {
              typical: Math.max(0, Math.round(Number(rows[0].expected) || 0)),
              last: Math.max(0, Math.round(Number(rows[rows.length - 1].expected) || 0)),
              total: rows.reduce(function (s, r) { return s + Math.max(0, Math.round(Number(r.expected) || 0)); }, 0)
            };
          }
          var totalDue = previewTotalDue.value;
          var months = Math.max(1, Math.round(Number(customerForm.months) || 1));
          var sched = buildInstallmentSchedule({
            totalDue: totalDue,
            months: months,
            firstDueDate: customerForm.firstDueDate || today.value,
            lmonthPct: customerForm.lmonthPct
          });
          return {
            typical: sched[0] ? sched[0].expected : 0,
            last: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
            total: totalDue
          };
        });

        var paymentTargetLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === paymentTargetId.value; }) || null;
        });

        var previewRemainingAfterPayment = computed(function () {
          if (!paymentTargetLedger.value) return 0;
          var amt = Math.max(0, Math.round(parseNumInput(paymentForm.amount)));
          var basePaid = paymentTargetLedger.value.totalPaid - (paymentForm.id ? paymentForm.originalAmount : 0);
          return Math.max(0, paymentTargetLedger.value.customer.totalDue - (basePaid + amt));
        });

        var detailLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === detailCustomerId.value; }) || null;
        });

        var detailDealInfo = computed(function () {
          if (!detailLedger.value) return null;
          var c = detailLedger.value.customer;
          var marketPrice = Math.max(0, Math.round(Number(c.marketPrice) || 0));
          var buyingPrice = Math.max(0, Math.round(Number(c.buyingPrice) || 0));
          var downPayment = Math.max(0, Math.round(Number(c.downPayment) || 0));
          var hasRate = c.interestRate !== "" && c.interestRate !== undefined && c.interestRate !== null && Number.isFinite(Number(c.interestRate));
          var interestRate = hasRate ? Number(c.interestRate) : "";
          var downPct = marketPrice > 0 && downPayment > 0 ? Math.round((downPayment / marketPrice) * 100) : 0;
          var principal = marketPrice > 0 ? Math.max(0, marketPrice - downPayment) : 0;
          var charge = marketPrice > 0 ? Math.max(0, c.totalDue - principal) : 0;
          var totalPrice = marketPrice > 0 ? downPayment + c.totalDue : 0;
          var retailMargin = (buyingPrice > 0 && marketPrice > 0) ? (marketPrice - buyingPrice) : null;
          var trueTotalProfit = buyingPrice > 0 ? ((downPayment + c.totalDue) - buyingPrice) : null;
          var hasCustomSchedule = Array.isArray(c.customSchedule) && c.customSchedule.length > 0;
          return {
            marketPrice: marketPrice,
            buyingPrice: buyingPrice,
            hasBuyingPrice: buyingPrice > 0,
            retailMargin: retailMargin,
            trueTotalProfit: trueTotalProfit,
            downPayment: downPayment,
            downPct: downPct,
            principal: principal,
            charge: charge,
            totalPrice: totalPrice,
            hasRate: hasRate,
            interestRate: interestRate,
            hasCustomSchedule: hasCustomSchedule
          };
        });

        var receiptLedger = computed(function () {
          return ledgers.value.find(function (l) { return l.customer.id === receiptState.customerId; }) || null;
        });

        var receiptExporting = ref(false);

        var whatsAppReceiptUrl = computed(function () {
          if (!receiptLedger.value) return "#";
          var pInfo = normalizeBdPhone(receiptLedger.value.customer.phone);
          if (!pInfo) return "#";
          var text = formatReceiptText({
            shopName: settings.shopName,
            customer: receiptLedger.value.customer,
            ledger: receiptLedger.value,
            payment: receiptState.payment,
            mode: receiptState.mode,
            lang: lang.value,
            today: today.value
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

        function resetDialogScroll(dlg) {
          nextTick(function () {
            if (!dlg) return;
            var body = dlg.querySelector(".dialog-body");
            if (body) body.scrollTop = 0;
          });
        }

        function closeDialog(refName) {
          var map = {
            syncDialogRef: syncDialogRef.value,
            customerDialogRef: customerDialogRef.value,
            paymentDialogRef: paymentDialogRef.value,
            detailDialogRef: detailDialogRef.value,
            receiptDialogRef: receiptDialogRef.value,
            installDialogRef: installDialogRef.value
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
            mode: "reminder",
            lang: lang.value
          });
          return "https://wa.me/" + pInfo.wa + "?text=" + encodeURIComponent(text);
        }

        // Customer Form Actions
        function syncScheduleRowsFromParams() {
          var months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)));
          var firstDue = customerForm.firstDueDate || today.value;
          var sched = buildInstallmentSchedule({
            totalDue: previewTotalDue.value,
            months: months,
            firstDueDate: firstDue,
            lmonthPct: customerForm.lmonthPct
          });
          customerForm.scheduleRows = sched.map(function (r) {
            return { dueDate: r.dueDate, expected: r.expected };
          });
          customerErrors.schedule = "";
        }

        function resetScheduleToAuto() {
          customerForm.scheduleCustomized = false;
          syncScheduleRowsFromParams();
        }

        function onScheduleCellAmountInput() {
          customerForm.scheduleCustomized = true;
          customerErrors.schedule = "";
          var sum = customerForm.scheduleRows.reduce(function (s, r) {
            return s + Math.max(0, Math.round(Number(r.expected) || 0));
          }, 0);
          customerForm.totalDue = String(sum);
          clearCustomerError("totalDue");
        }

        function onScheduleCellDateInput() {
          customerForm.scheduleCustomized = true;
        }

        watch(
          function () {
            return [customerForm.totalDue, customerForm.months, customerForm.lmonthPct, customerForm.firstDueDate];
          },
          function () {
            if (!customerForm.scheduleCustomized) {
              syncScheduleRowsFromParams();
            } else if (customerForm.scheduleRows.length !== Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)))) {
              // If user explicitly changes month count while customized, adjust row count preserving existing cells
              var targetMonths = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)));
              var firstDue = customerForm.firstDueDate || today.value;
              var nextRows = [];
              for (var i = 0; i < targetMonths; i++) {
                var prev = customerForm.scheduleRows[i];
                nextRows.push({
                  dueDate: (prev && prev.dueDate) ? prev.dueDate : addMonthsIso(firstDue, i),
                  expected: prev ? Math.max(0, Math.round(Number(prev.expected) || 0)) : 0
                });
              }
              customerForm.scheduleRows = nextRows;
              var sum = nextRows.reduce(function (s, r) { return s + r.expected; }, 0);
              customerForm.totalDue = String(sum);
            }
          }
        );

        function recalcFromCashPrice() {
          var market = Math.max(0, parseNumInput(customerForm.marketPrice));
          var down = Math.max(0, parseNumInput(customerForm.downPayment));
          var rate = Math.max(0, parseNumInput(customerForm.interestRate));
          var rem = Math.max(0, market - down);
          var total = Math.round(rem + rem * (rate / 100));
          customerForm.scheduleCustomized = false;
          customerForm.totalDue = String(total);
          clearCustomerError("totalDue");
          syncScheduleRowsFromParams();
        }

        function applyEmiCode(rawText) {
          var decoded = decodeEmiCode(rawText);
          if (!decoded) {
            customerForm.importSuccess = "";
            customerForm.importError = "Invalid EMI code. Copy the full EMI1:... code from the Calculator app.";
            return false;
          }
          customerForm.importError = "";
          customerForm.importBoxOpen = false;
          customerForm.importCodeText = "";

          customerForm.marketPrice = decoded.marketPrice !== "" ? String(decoded.marketPrice) : "";
          customerForm.downPayment = decoded.downPayment !== "" ? String(decoded.downPayment) : "";
          customerForm.interestRate = decoded.interestRate !== "" ? String(decoded.interestRate) : "";
          customerForm.showRefFields = true;

          customerForm.months = decoded.months;
          customerForm.lmonthPct = decoded.lmonthPct;
          customerForm.scheduleCustomized = true;
          customerForm.totalDue = String(decoded.totalDue);

          var firstDue = customerForm.firstDueDate || addMonthsIso(customerForm.saleDate || today.value, 1);
          if (decoded.scheduleAmounts) {
            customerForm.scheduleRows = decoded.scheduleAmounts.map(function (amt, idx) {
              return { dueDate: addMonthsIso(firstDue, idx), expected: amt };
            });
          } else {
            var sched = buildInstallmentSchedule({
              totalDue: decoded.totalDue,
              months: decoded.months,
              firstDueDate: firstDue,
              typicalEmi: decoded.typicalEmi,
              lastEmi: decoded.lastEmi,
              lmonthPct: decoded.lmonthPct
            });
            customerForm.scheduleRows = sched.map(function (r) {
              return { dueDate: r.dueDate, expected: r.expected };
            });
          }
          customerForm.showScheduleEditor = true;
          customerForm.planLocked = true;
          clearCustomerError("totalDue");
          customerErrors.schedule = "";
          customerForm.importSuccess = "Imported ৳ " + formatTaka(decoded.totalDue) + " (" + decoded.months + " months" +
            (decoded.interestRate !== "" ? " · " + decoded.interestRate + "% rate" : "") + ") from EMI code.";
          return true;
        }

        function testImportCode() {
          var sampleCode = encodeEmiCode({
            v: 1,
            mp: 50000,
            dp: 10000,
            rem: 40000,
            rate: 19,
            chg: 7600,
            tp: 57600,
            due: 47600,
            m: 6,
            lp: 75,
            typ: 8278,
            lst: 6210,
            sch: [8278, 8278, 8278, 8278, 8278, 6210]
          });
          applyEmiCode(sampleCode);
        }

        async function grabClipboardCode() {
          customerForm.importError = "";
          if (!navigator.clipboard || !navigator.clipboard.readText) {
            customerForm.importBoxOpen = true;
            return;
          }
          try {
            var text = await navigator.clipboard.readText();
            if (!applyEmiCode(text)) {
              customerForm.importBoxOpen = true;
              customerForm.importCodeText = String(text || "").trim();
            }
          } catch (e) {
            customerForm.importBoxOpen = true;
            customerForm.importError = "Clipboard access blocked — paste the code below and tap Apply.";
          }
        }

        function applyManualImportCode() {
          applyEmiCode(customerForm.importCodeText);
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
            showRefFields: true,
            buyingPrice: "",
            marketPrice: "",
            downPayment: "",
            interestRate: "",
            totalDue: "",
            months: 6,
            lmonthPct: settings.defaultLmonthPct ?? 75,
            saleDate: t,
            firstDueDate: addMonthsIso(t, 1),
            firstDueTouched: false,
            scheduleRows: [],
            showScheduleEditor: false,
            scheduleCustomized: false,
            importBoxOpen: false,
            importCodeText: "",
            importError: "",
            importSuccess: "",
            planLocked: true
          });
          syncScheduleRowsFromParams();
          customerErrors.name = "";
          customerErrors.product = "";
          customerErrors.totalDue = "";
          customerErrors.schedule = "";
          customerDialogRef.value.showModal();
          resetDialogScroll(customerDialogRef.value);
          nextTick(function () { if (custNameInputRef.value) custNameInputRef.value.focus(); });
        }

        function openEditCustomerDialog(c, focusBuyingPrice) {
          closeDialog("detailDialogRef");
          var hasCustom = Array.isArray(c.customSchedule) && c.customSchedule.length > 0;
          var builtSched = buildInstallmentSchedule({
            totalDue: c.totalDue,
            months: c.months,
            firstDueDate: c.firstDueDate || today.value,
            typicalEmi: c.typicalEmi,
            lastEmi: c.lastEmi,
            lmonthPct: c.lmonthPct,
            customSchedule: c.customSchedule
          });
          var defaultSched = buildInstallmentSchedule({
            totalDue: c.totalDue,
            months: c.months,
            firstDueDate: c.firstDueDate || today.value,
            lmonthPct: c.lmonthPct
          });
          var differsFromDefault = hasCustom || builtSched.some(function (r, idx) {
            return !defaultSched[idx] || r.expected !== defaultSched[idx].expected || r.dueDate !== defaultSched[idx].dueDate;
          });
          var hasRef = (c.marketPrice !== undefined && c.marketPrice !== "" && c.marketPrice !== null) ||
                       (c.downPayment !== undefined && c.downPayment !== "" && c.downPayment !== null) ||
                       (c.interestRate !== undefined && c.interestRate !== "" && c.interestRate !== null);

          Object.assign(customerForm, {
            id: c.id,
            name: c.name,
            phone: c.phone,
            product: c.product,
            address: c.address,
            notes: c.notes,
            showRefFields: true,
            buyingPrice: c.buyingPrice !== "" && c.buyingPrice !== undefined && c.buyingPrice !== null ? String(c.buyingPrice) : "",
            marketPrice: c.marketPrice !== "" && c.marketPrice !== undefined && c.marketPrice !== null ? String(c.marketPrice) : "",
            downPayment: c.downPayment !== "" && c.downPayment !== undefined && c.downPayment !== null ? String(c.downPayment) : "",
            interestRate: c.interestRate !== "" && c.interestRate !== undefined && c.interestRate !== null ? String(c.interestRate) : "",
            totalDue: String(c.totalDue),
            months: c.months,
            lmonthPct: c.lmonthPct,
            saleDate: c.saleDate || today.value,
            firstDueDate: c.firstDueDate || addMonthsIso(today.value, 1),
            firstDueTouched: true,
            scheduleRows: builtSched.map(function (r) { return { dueDate: r.dueDate, expected: r.expected }; }),
            showScheduleEditor: differsFromDefault,
            scheduleCustomized: differsFromDefault,
            importBoxOpen: false,
            importCodeText: "",
            importError: "",
            importSuccess: "",
            planLocked: true
          });
          customerErrors.name = "";
          customerErrors.product = "";
          customerErrors.totalDue = "";
          customerErrors.schedule = "";
          customerDialogRef.value.showModal();
          resetDialogScroll(customerDialogRef.value);
          nextTick(function () {
            if (focusBuyingPrice && custBuyingPriceInputRef.value) {
              custBuyingPriceInputRef.value.scrollIntoView({ block: "center", behavior: "smooth" });
              custBuyingPriceInputRef.value.focus();
            } else if (custNameInputRef.value) {
              custNameInputRef.value.focus();
            }
          });
        }

        function openEditCustomerById(customerId, focusBuyingPrice) {
          var target = activeCustomers.value.find(function (c) { return c.id === customerId; });
          if (target) openEditCustomerDialog(target, focusBuyingPrice);
        }

        function openNextMissingBuyingPrice() {
          if (missingBuyingPriceLedgers.value.length > 0) {
            openEditCustomerDialog(missingBuyingPriceLedgers.value[0].customer, true);
          }
        }

        async function saveCustomer() {
          validateCustomerField("name");
          validateCustomerField("product");
          validateCustomerField("totalDue");
          customerErrors.schedule = "";

          if (customerErrors.name) {
            if (custNameInputRef.value) custNameInputRef.value.focus();
            return;
          }
          if (customerErrors.product) {
            if (custProductInputRef.value) custProductInputRef.value.focus();
            return;
          }
          if (customerErrors.totalDue) {
            customerForm.planLocked = false;
            nextTick(function () { if (custTotalDueInputRef.value) custTotalDueInputRef.value.focus(); });
            return;
          }

          var nowIso = new Date().toISOString();
          var list = activeCustomers.value;
          var existing = customerForm.id ? list.find(function (c) { return c.id === customerForm.id; }) : null;
          var months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 6)));
          var lmonthPct = Math.min(100, Math.max(0, Number(customerForm.lmonthPct ?? 75)));

          var cleanRows = customerForm.scheduleRows.map(function (r, idx) {
            return {
              dueDate: r.dueDate || addMonthsIso(customerForm.firstDueDate || today.value, idx),
              expected: Math.max(0, Math.round(Number(r.expected) || 0))
            };
          });
          var totalDue = customerForm.scheduleCustomized && cleanRows.length > 0
            ? cleanRows.reduce(function (s, r) { return s + r.expected; }, 0)
            : Math.round(parseNumInput(customerForm.totalDue));

          if (totalDue <= 0) {
            customerErrors.totalDue = "Enter a total due amount greater than 0.";
            customerForm.planLocked = false;
            nextTick(function () { if (custTotalDueInputRef.value) custTotalDueInputRef.value.focus(); });
            return;
          }

          var sched = customerForm.scheduleCustomized && cleanRows.length === months
            ? cleanRows
            : buildInstallmentSchedule({
                totalDue: totalDue,
                months: months,
                firstDueDate: customerForm.firstDueDate || today.value,
                lmonthPct: lmonthPct
              });

          var bpRaw = String(customerForm.buyingPrice || "").trim();
          var mpRaw = String(customerForm.marketPrice || "").trim();
          var dpRaw = String(customerForm.downPayment || "").trim();
          var rateRaw = String(customerForm.interestRate || "").trim();

          var record = {
            id: existing ? existing.id : generateId(appMode.value === "demo" ? "demo_cust" : "cust"),
            name: customerForm.name.trim(),
            phone: customerForm.phone.trim(),
            product: customerForm.product.trim(),
            address: customerForm.address.trim(),
            notes: customerForm.notes.trim(),
            buyingPrice: bpRaw !== "" ? Math.max(0, Math.round(parseNumInput(bpRaw))) : "",
            marketPrice: mpRaw !== "" ? Math.max(0, Math.round(parseNumInput(mpRaw))) : "",
            downPayment: dpRaw !== "" ? Math.max(0, Math.round(parseNumInput(dpRaw))) : "",
            interestRate: rateRaw !== "" ? Math.max(0, parseNumInput(rateRaw)) : "",
            totalDue: totalDue,
            months: months,
            typicalEmi: sched[0] ? sched[0].expected : 0,
            lastEmi: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
            lmonthPct: lmonthPct,
            customSchedule: customerForm.scheduleCustomized ? cleanRows : null,
            saleDate: customerForm.saleDate || today.value,
            firstDueDate: customerForm.firstDueDate || addMonthsIso(today.value, 1),
            createdAt: existing ? existing.createdAt : nowIso,
            updatedAt: nowIso
          };

          if (appMode.value === "live" || !IS_LOCAL_HOST) {
            if (saving.value) return;
            saving.value = true;
            try {
              await callAppsScript({ action: "upsertCustomer", customer: record });
              if (existing) {
                var idx = list.findIndex(function (c) { return c.id === existing.id; });
                list.splice(idx, 1, record);
                showToast("Customer updated", "success");
              } else {
                list.unshift(record);
                showToast("Customer added", "success");
              }
              closeDialog("customerDialogRef");
              if (filter.value === "missing_buying" && missingBuyingPriceLedgers.value.length === 0) {
                filter.value = "all";
              }
            } catch (err) {
              showToast("Could not save to Google Sheet: " + (err && err.message ? err.message : err), "error");
            } finally {
              saving.value = false;
            }
            return;
          }

          if (existing) {
            var idxDemo = list.findIndex(function (c) { return c.id === existing.id; });
            list.splice(idxDemo, 1, record);
            showToast("Customer updated", "success");
          } else {
            list.unshift(record);
            showToast("Customer added", "success");
          }
          closeDialog("customerDialogRef");
          if (filter.value === "missing_buying" && missingBuyingPriceLedgers.value.length === 0) {
            filter.value = "all";
          }
        }

        async function deleteCustomer(customerId) {
          if (appMode.value === "live" || !IS_LOCAL_HOST) {
            if (saving.value) return;
            saving.value = true;
            try {
              await callAppsScript({ action: "deleteCustomer", customerId: customerId });
              confirmDeleteCustomerId.value = null;
              activeCustomers.value = activeCustomers.value.filter(function (c) { return c.id !== customerId; });
              activePayments.value = activePayments.value.filter(function (p) { return p.customerId !== customerId; });
              closeDialog("detailDialogRef");
              showToast("Customer deleted", "info");
            } catch (err) {
              showToast("Could not delete from Google Sheet: " + (err && err.message ? err.message : err), "error");
            } finally {
              saving.value = false;
            }
            return;
          }
          confirmDeleteCustomerId.value = null;
          activeCustomers.value = activeCustomers.value.filter(function (c) { return c.id !== customerId; });
          activePayments.value = activePayments.value.filter(function (p) { return p.customerId !== customerId; });
          closeDialog("detailDialogRef");
          showToast("Customer deleted", "info");
        }

        // Payment Actions
        function openPaymentDialog(customerId) {
          var ledger = ledgers.value.find(function (l) { return l.customer.id === customerId; });
          if (!ledger) return;
          paymentTargetId.value = customerId;
          paymentForm.id = "";
          paymentForm.originalAmount = 0;
          paymentForm.createdAt = "";
          paymentForm.amount = ledger.suggestedAmount > 0 ? String(ledger.suggestedAmount) : String(ledger.remainingDue);
          paymentForm.paymentDate = today.value;
          paymentForm.method = "Cash";
          paymentForm.note = "";
          paymentForm.openReceipt = false;
          paymentError.value = "";
          paymentDialogRef.value.showModal();
          resetDialogScroll(paymentDialogRef.value);
          nextTick(function () { if (payAmountInputRef.value) payAmountInputRef.value.focus(); });
        }

        function openEditPaymentDialog(payment, fromDetail) {
          if (!payment || !payment.id) return;
          if (fromDetail) closeDialog("detailDialogRef");
          paymentTargetId.value = payment.customerId;
          paymentForm.id = payment.id;
          paymentForm.originalAmount = Math.max(0, Math.round(Number(payment.amount) || 0));
          paymentForm.createdAt = payment.createdAt || new Date().toISOString();
          paymentForm.amount = String(paymentForm.originalAmount);
          paymentForm.paymentDate = payment.paymentDate || today.value;
          paymentForm.method = payment.method || "Cash";
          paymentForm.note = payment.note || "";
          paymentForm.openReceipt = false;
          paymentError.value = "";
          paymentDialogRef.value.showModal();
          resetDialogScroll(paymentDialogRef.value);
          nextTick(function () { if (payAmountInputRef.value) payAmountInputRef.value.focus(); });
        }

        function openPaymentFromDetail(customerId) {
          closeDialog("detailDialogRef");
          openPaymentDialog(customerId);
        }

        async function savePayment() {
          var amt = Math.round(parseNumInput(paymentForm.amount));
          if (amt <= 0) {
            paymentError.value = "Enter an amount greater than 0.";
            if (payAmountInputRef.value) payAmountInputRef.value.focus();
            return;
          }
          var isEdit = Boolean(paymentForm.id);
          var record = {
            id: isEdit ? paymentForm.id : generateId(appMode.value === "demo" ? "demo_pay" : "pay"),
            customerId: paymentTargetId.value,
            amount: amt,
            paymentDate: paymentForm.paymentDate || today.value,
            method: paymentForm.method || "Cash",
            note: paymentForm.note.trim(),
            createdAt: isEdit ? (paymentForm.createdAt || new Date().toISOString()) : new Date().toISOString()
          };
          var openRcpt = paymentForm.openReceipt;

          function commitLocalPayment() {
            if (isEdit) {
              var idx = activePayments.value.findIndex(function (p) { return p.id === record.id; });
              if (idx >= 0) activePayments.value.splice(idx, 1, record);
              else activePayments.value.push(record);
            } else {
              activePayments.value.push(record);
            }
          }

          if (appMode.value === "live" || !IS_LOCAL_HOST) {
            if (saving.value) return;
            saving.value = true;
            try {
              await callAppsScript({ action: "addPayment", payment: record });
              commitLocalPayment();
              closeDialog("paymentDialogRef");
              if (openRcpt) {
                openReceiptDialog(record.customerId, record, "payment");
              } else {
                showToast((isEdit ? "Updated ৳ " : "Saved ৳ ") + formatTaka(amt) + " payment", "success", record.customerId, record);
              }
            } catch (err) {
              showToast("Could not save to Google Sheet: " + (err && err.message ? err.message : err), "error");
            } finally {
              saving.value = false;
            }
            return;
          }
          commitLocalPayment();
          closeDialog("paymentDialogRef");
          if (openRcpt) {
            openReceiptDialog(record.customerId, record, "payment");
          } else {
            showToast((isEdit ? "Updated ৳ " : "Saved ৳ ") + formatTaka(amt) + " payment", "success", record.customerId, record);
          }
        }

        async function deletePayment(paymentId) {
          if (appMode.value === "live" || !IS_LOCAL_HOST) {
            if (saving.value) return;
            saving.value = true;
            try {
              await callAppsScript({ action: "deletePayment", paymentId: paymentId });
              confirmDeletePaymentId.value = null;
              activePayments.value = activePayments.value.filter(function (p) { return p.id !== paymentId; });
              showToast("Payment removed", "info");
            } catch (err) {
              showToast("Could not remove payment from Google Sheet: " + (err && err.message ? err.message : err), "error");
            } finally {
              saving.value = false;
            }
            return;
          }
          confirmDeletePaymentId.value = null;
          activePayments.value = activePayments.value.filter(function (p) { return p.id !== paymentId; });
          showToast("Payment removed", "info");
        }

        // Detail & Receipt Dialogs
        function openDetailDialog(customerId) {
          detailCustomerId.value = customerId;
          detailTab.value = "schedule";
          confirmDeleteCustomerId.value = null;
          confirmDeletePaymentId.value = null;
          detailDialogRef.value.showModal();
          resetDialogScroll(detailDialogRef.value);
        }

        function openReceiptDialog(customerId, payment, mode) {
          var hasCustomer = activeCustomers.value.some(function (c) { return c.id === customerId; });
          if (!hasCustomer) {
            showToast("Customer record no longer exists", "warning");
            return;
          }
          receiptState.customerId = customerId;
          receiptState.payment = payment || null;
          receiptState.mode = mode || (payment ? "payment" : "ledger");
          receiptDialogRef.value.showModal();
          resetDialogScroll(receiptDialogRef.value);
        }

        async function copyReceipt() {
          if (!receiptLedger.value) return;
          var text = formatReceiptText({
            shopName: settings.shopName,
            customer: receiptLedger.value.customer,
            ledger: receiptLedger.value,
            payment: receiptState.payment,
            mode: receiptState.mode,
            lang: lang.value,
            today: today.value
          });
          var copyMsg = receiptState.mode === "passbook"
            ? "Full passbook copied"
            : (receiptState.mode === "payment" ? "Receipt copied" : "Statement copied");
          try {
            await navigator.clipboard.writeText(text);
            showToast(copyMsg, "success");
          } catch (e) {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            showToast(copyMsg, "success");
          }
        }

        function canvasToBlob(canvas, mimeType, quality) {
          return new Promise(function (resolve, reject) {
            if (!canvas || typeof canvas.toBlob !== "function") {
              reject(new Error("Canvas image export not supported"));
              return;
            }
            canvas.toBlob(function (blob) {
              if (blob) resolve(blob);
              else reject(new Error("Could not generate image"));
            }, mimeType, quality);
          });
        }

        function triggerBlobDownload(blob, filename) {
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        }

        async function renderReceiptToCanvas(opts) {
          if (document.fonts && document.fonts.ready) {
            try { await document.fonts.ready; } catch (e) {}
          }
          var shopName = (opts.shopName || "Shohag Shop").trim();
          var customer = opts.customer;
          var ledger = opts.ledger;
          var payment = opts.payment;
          var mode = opts.mode || "ledger";
          var refDate = opts.today || todayIso();
          var s = getReceiptStrings(opts.lang);
          var fontFamily = "'Plus Jakarta Sans', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, sans-serif";

          var W = 480;
          var scale = 2;
          var M = 18;
          var cardX = M;
          var cardY = M;
          var cardW = W - M * 2;
          var P = 18;
          var x0 = cardX + P;
          var x1 = cardX + cardW - P;
          var contentW = cardW - P * 2;

          var measureCanvas = document.createElement("canvas");
          var mctx = measureCanvas.getContext("2d");

          function setFont(ctx, weight, size) {
            ctx.font = weight + " " + size + "px " + fontFamily;
          }

          function wrapText(text, maxWidth, weight, size) {
            var raw = String(text === undefined || text === null ? "" : text);
            if (!raw) return [""];
            setFont(mctx, weight, size);
            var out = [];
            var paragraphs = raw.split(/\r?\n/);
            for (var pi = 0; pi < paragraphs.length; pi++) {
              var words = paragraphs[pi].split(/\s+/).filter(Boolean);
              if (!words.length) { out.push(""); continue; }
              var line = "";
              for (var wi = 0; wi < words.length; wi++) {
                var word = words[wi];
                var test = line ? (line + " " + word) : word;
                if (mctx.measureText(test).width <= maxWidth) {
                  line = test;
                } else {
                  if (line) out.push(line);
                  if (mctx.measureText(word).width <= maxWidth) {
                    line = word;
                  } else {
                    var chunk = "";
                    for (var ci = 0; ci < word.length; ci++) {
                      var chTest = chunk + word[ci];
                      if (chunk && mctx.measureText(chTest).width > maxWidth) {
                        out.push(chunk);
                        chunk = word[ci];
                      } else {
                        chunk = chTest;
                      }
                    }
                    line = chunk;
                  }
                }
              }
              if (line) out.push(line);
            }
            return out.length ? out : [""];
          }

          function roundRectPath(ctx, x, y, w, h, r) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
          }

          var ops = [];
          var y = cardY + P;

          function pushDivider() {
            y += 10;
            var dy = y;
            ops.push(function (ctx) {
              ctx.save();
              ctx.strokeStyle = "#C7D2E3";
              ctx.lineWidth = 1;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(x0, dy);
              ctx.lineTo(x1, dy);
              ctx.stroke();
              ctx.restore();
            });
            y += 10;
          }

          function pushKvRow(label, value, rowOpts) {
            rowOpts = rowOpts || {};
            var lSize = rowOpts.labelSize || 13;
            var vSize = rowOpts.valueSize || 13;
            var lWeight = rowOpts.labelWeight || 400;
            var vWeight = rowOpts.valueWeight || 400;
            var lColor = rowOpts.labelColor || "#0F1B33";
            var vColor = rowOpts.valueColor || "#0F1B33";
            var lineH = rowOpts.lineH || Math.round(Math.max(lSize, vSize) * 1.42);
            var padTop = rowOpts.padTop || 2;
            var padBot = rowOpts.padBot || 3;

            setFont(mctx, lWeight, lSize);
            var labelW = mctx.measureText(String(label)).width;
            var maxValW = Math.max(120, contentW - Math.min(labelW, contentW * 0.55) - 12);
            var vLines = wrapText(value, maxValW, vWeight, vSize);

            y += padTop;
            var sy = y;
            ops.push(function (ctx) {
              ctx.textBaseline = "top";
              setFont(ctx, lWeight, lSize);
              ctx.fillStyle = lColor;
              ctx.textAlign = "left";
              ctx.fillText(String(label), x0, sy);

              setFont(ctx, vWeight, vSize);
              ctx.fillStyle = vColor;
              ctx.textAlign = "right";
              for (var i = 0; i < vLines.length; i++) {
                ctx.fillText(vLines[i], x1, sy + i * lineH);
              }
            });
            y += Math.max(1, vLines.length) * lineH + padBot;
          }

          // Header + optional status stamp
          var stampText = "";
          var stampColor = "#0369A1";
          var stampBg = "#E0F2FE";
          var stampBoxW = 0;
          if (mode === "passbook") {
            if (ledger.remainingDue === 0) {
              stampText = s.stampPaid;
              stampColor = "#15803D";
              stampBg = "#DCFCE7";
            } else if (ledger.overdueAmount > 0) {
              stampText = s.stampOverdue;
              stampColor = "#B91C1C";
              stampBg = "#FEE2E2";
            } else {
              stampText = s.stampActive;
              stampColor = "#0369A1";
              stampBg = "#E0F2FE";
            }
            setFont(mctx, 700, 10.5);
            stampBoxW = Math.ceil(mctx.measureText(stampText).width) + 18;
          }

          var headerTextMaxW = stampBoxW ? (contentW - stampBoxW - 10) : contentW;
          var shopLines = wrapText(shopName, headerTextMaxW, 700, 17);
          var subtitleText = mode === "payment" ? s.receiptSubtitle : (mode === "passbook" ? s.passbookSubtitle : s.statementSubtitle);
          var subLines = wrapText(subtitleText, headerTextMaxW, 400, 12);
          var headerStartY = y;

          if (stampText) {
            ops.push(function (ctx) {
              var sx = x1 - stampBoxW;
              var sy = headerStartY + 2;
              var sh = 22;
              ctx.save();
              roundRectPath(ctx, sx, sy, stampBoxW, sh, 6);
              ctx.fillStyle = stampBg;
              ctx.fill();
              ctx.strokeStyle = stampColor;
              ctx.lineWidth = 1.5;
              ctx.stroke();
              setFont(ctx, 700, 10.5);
              ctx.fillStyle = stampColor;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(stampText, sx + stampBoxW / 2, sy + sh / 2 + 0.5);
              ctx.restore();
            });
          }

          var hy = y;
          ops.push(function (ctx) {
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            var cy = hy;
            setFont(ctx, 700, 17);
            ctx.fillStyle = "#0F1B33";
            for (var i = 0; i < shopLines.length; i++) {
              ctx.fillText(shopLines[i], x0, cy);
              cy += 22;
            }
            setFont(ctx, 400, 12);
            ctx.fillStyle = "#52607A";
            for (var j = 0; j < subLines.length; j++) {
              ctx.fillText(subLines[j], x0, cy);
              cy += 17;
            }
            setFont(ctx, 400, 11.5);
            ctx.fillStyle = "#52607A";
            ctx.fillText(s.date + ": " + formatShortDate(refDate), x0, cy + 1);
          });
          y += shopLines.length * 22 + subLines.length * 17 + 18;

          pushDivider();

          // Customer details
          pushKvRow(s.customer, customer.name, { valueWeight: 700 });
          if (customer.phone) {
            var fmtCanvasPhone = normalizeBdPhone(customer.phone);
            pushKvRow(s.phone, fmtCanvasPhone ? fmtCanvasPhone.display : customer.phone);
          }
          pushKvRow(s.item, customer.product);
          if (mode === "passbook") {
            pushKvRow(
              s.saleDate,
              formatShortDate(customer.saleDate) + " · " + customer.months + " " + s.monthsUnit,
              { labelSize: 12, valueSize: 12, labelColor: "#52607A", valueColor: "#52607A" }
            );
            if (Number(customer.marketPrice) > 0) {
              pushKvRow(
                s.marketPrice,
                "৳ " + formatTaka(customer.marketPrice),
                { labelSize: 12, valueSize: 12, labelColor: "#52607A", valueColor: "#52607A" }
              );
            }
            var totalEmiPrice = getCustomerTotalEmiPrice(customer);
            if (totalEmiPrice > 0) {
              pushKvRow(
                s.totalEmiPrice,
                "৳ " + formatTaka(totalEmiPrice),
                { labelSize: 12, valueSize: 12, labelWeight: 600, valueWeight: 600, labelColor: "#0F1B33", valueColor: "#0F1B33" }
              );
            }
            if (Number(customer.downPayment) > 0) {
              pushKvRow(
                s.downPayment,
                "৳ " + formatTaka(customer.downPayment),
                { labelSize: 12, valueSize: 12, labelColor: "#52607A", valueColor: "#52607A" }
              );
            }
          }

          pushDivider();

          // Payment block (payment mode)
          if (mode === "payment" && payment) {
            pushKvRow(s.paidAmount, "৳ " + formatTaka(payment.amount), { valueWeight: 700 });
            pushKvRow(s.paymentDate, formatShortDate(payment.paymentDate));
            if (payment.note) pushKvRow(s.note, payment.note);
            pushDivider();
          }

          // Totals block
          pushKvRow(s.totalDue, "৳ " + formatTaka(customer.totalDue));
          pushKvRow(s.totalPaid, "৳ " + formatTaka(ledger.totalPaid));
          if (mode === "passbook" && ledger.dueTillToday > 0) {
            pushKvRow(
              s.currentDue,
              "৳ " + formatTaka(ledger.dueTillToday),
              { labelWeight: 600, valueWeight: 600, labelColor: "#B91C1C", valueColor: "#B91C1C" }
            );
          }
          pushKvRow(
            s.remainingDue,
            "৳ " + formatTaka(ledger.remainingDue),
            { labelSize: 15, valueSize: 15, labelWeight: 700, valueWeight: 700, padTop: 5, padBot: 4 }
          );
          if (ledger.nextDue) {
            pushKvRow(
              s.nextDue,
              "৳ " + formatTaka(ledger.nextDue.due) + " (" + formatShortDate(ledger.nextDue.dueDate) + ")",
              { labelSize: 12, valueSize: 12, labelColor: "#52607A", valueColor: "#52607A" }
            );
          }

          // Full EMI Schedule table (passbook mode)
          if (mode === "passbook" && Array.isArray(ledger.schedule) && ledger.schedule.length) {
            pushDivider();
            var schedTitleY = y;
            ops.push(function (ctx) {
              setFont(ctx, 700, 12);
              ctx.fillStyle = "#0F1B33";
              ctx.textAlign = "left";
              ctx.textBaseline = "top";
              ctx.fillText(s.emiSchedule, x0, schedTitleY);
            });
            y += 20;

            var colNoX = x0 + 4;
            var colDateX = x0 + 28;
            var colEmiX = x0 + 204;
            var colPaidX = x0 + 292;
            var colStatX = x1 - 4;

            var hdrY = y;
            var hdrH = 22;
            ops.push(function (ctx) {
              ctx.fillStyle = "#F1F5F9";
              ctx.fillRect(x0, hdrY, contentW, hdrH);
              ctx.strokeStyle = "#CBD5E1";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x0, hdrY + hdrH);
              ctx.lineTo(x1, hdrY + hdrH);
              ctx.stroke();

              setFont(ctx, 600, 10.5);
              ctx.fillStyle = "#52607A";
              ctx.textBaseline = "middle";
              var mid = hdrY + hdrH / 2 + 0.5;
              ctx.textAlign = "left";
              ctx.fillText(s.colNo, colNoX, mid);
              ctx.fillText(s.colDueDate, colDateX, mid);
              ctx.textAlign = "right";
              ctx.fillText(s.colEmi, colEmiX, mid);
              ctx.fillText(s.colPaid, colPaidX, mid);
              ctx.fillText(s.colStatus, colStatX, mid);
            });
            y += hdrH;

            for (var si = 0; si < ledger.schedule.length; si++) {
              (function (row, idx) {
                var ry = y;
                var rh = 24;
                var stText = row.state === "paid"
                  ? s.paid
                  : (row.isOverdue
                      ? s.overdue
                      : (row.state === "partial"
                          ? s.partial
                          : (row.isDueToday ? s.dueToday : s.upcoming)));
                var stColor = row.state === "paid"
                  ? "#15803D"
                  : (row.isOverdue ? "#B91C1C" : ((row.state === "partial" || row.isDueToday) ? "#B45309" : "#52607A"));

                ops.push(function (ctx) {
                  if (idx % 2 === 1) {
                    ctx.fillStyle = "#F8FAFC";
                    ctx.fillRect(x0, ry, contentW, rh);
                  }
                  ctx.strokeStyle = "#E2E8F0";
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.moveTo(x0, ry + rh);
                  ctx.lineTo(x1, ry + rh);
                  ctx.stroke();

                  setFont(ctx, 400, 11.5);
                  ctx.fillStyle = "#0F1B33";
                  ctx.textBaseline = "middle";
                  var mid = ry + rh / 2 + 0.5;
                  ctx.textAlign = "left";
                  ctx.fillText(String(row.index), colNoX, mid);
                  ctx.fillText(formatShortDate(row.dueDate), colDateX, mid);
                  ctx.textAlign = "right";
                  ctx.fillText("৳" + formatTaka(row.expected), colEmiX, mid);
                  ctx.fillText("৳" + formatTaka(row.paid || 0), colPaidX, mid);
                  setFont(ctx, 600, 11);
                  ctx.fillStyle = stColor;
                  ctx.fillText(stText, colStatX, mid);
                });
                y += rh;
              })(ledger.schedule[si], si);
            }
          }

          // Payment History section
          if (mode !== "payment") {
            var payList = Array.isArray(ledger.paymentsDesc) ? ledger.paymentsDesc : [];
            if (payList.length) {
              pushDivider();
              var phTitleY = y;
              var phTitle = mode === "passbook" ? s.paymentHistory : s.recentPayments;
              ops.push(function (ctx) {
                setFont(ctx, 700, 12);
                ctx.fillStyle = "#0F1B33";
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText(phTitle, x0, phTitleY);
              });
              y += 20;

              var displayPayments = mode === "passbook" ? payList : payList.slice(0, 5);
              for (var pi = 0; pi < displayPayments.length; pi++) {
                (function (p) {
                  pushKvRow(
                    formatShortDate(p.paymentDate),
                    "৳ " + formatTaka(p.amount),
                    { labelSize: 12, valueSize: 12, padTop: 2, padBot: p.note ? 1 : 3 }
                  );
                  if (p.note) {
                    var noteLines = wrapText(p.note, contentW, 400, 10.5);
                    var ny = y;
                    ops.push(function (ctx) {
                      setFont(ctx, 400, 10.5);
                      ctx.fillStyle = "#52607A";
                      ctx.textAlign = "left";
                      ctx.textBaseline = "top";
                      for (var ni = 0; ni < noteLines.length; ni++) {
                        ctx.fillText(noteLines[ni], x0, ny + ni * 14);
                      }
                    });
                    y += noteLines.length * 14 + 3;
                  }
                })(displayPayments[pi]);
              }
            } else if (mode === "passbook") {
              pushDivider();
              var npY = y;
              ops.push(function (ctx) {
                setFont(ctx, 400, 12);
                ctx.fillStyle = "#52607A";
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText(s.noPayments, x0, npY);
              });
              y += 18;
            }
          }

          pushDivider();

          // Footer
          if (mode === "passbook") {
            y += 26;
            var fy = y;
            ops.push(function (ctx) {
              ctx.save();
              ctx.strokeStyle = "#94A3B8";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x0, fy);
              ctx.lineTo(x0 + 148, fy);
              ctx.stroke();

              setFont(ctx, 400, 11.5);
              ctx.fillStyle = "#52607A";
              ctx.textBaseline = "top";
              ctx.textAlign = "left";
              ctx.fillText(s.signature, x0, fy + 5);
              ctx.textAlign = "right";
              ctx.fillText(s.thankYou, x1, fy + 5);
              ctx.restore();
            });
            y += 22;
          } else {
            var ty = y + 2;
            ops.push(function (ctx) {
              setFont(ctx, 400, 12);
              ctx.fillStyle = "#52607A";
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              ctx.fillText(s.thankYou, W / 2, ty);
            });
            y += 20;
          }

          var cardH = (y + P) - cardY;
          var totalH = cardY + cardH + M;

          var canvas = document.createElement("canvas");
          canvas.width = W * scale;
          canvas.height = totalH * scale;
          var ctx = canvas.getContext("2d");
          ctx.scale(scale, scale);

          // Solid white outer background (avoids black JPEG alpha artifacts)
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, W, totalH);

          // Card outline matching .printable-receipt
          ctx.save();
          roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.strokeStyle = "#96A6C4";
          ctx.lineWidth = 1.2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();

          for (var oi = 0; oi < ops.length; oi++) {
            ops[oi](ctx);
          }

          return canvas;
        }

        async function downloadReceiptJpg() {
          if (!receiptLedger.value || receiptExporting.value) return;
          receiptExporting.value = true;
          try {
            var canvas = await renderReceiptToCanvas({
              shopName: settings.shopName,
              customer: receiptLedger.value.customer,
              ledger: receiptLedger.value,
              payment: receiptState.payment,
              mode: receiptState.mode,
              lang: lang.value,
              today: today.value
            });
            var jpgBlob = await canvasToBlob(canvas, "image/jpeg", 0.94);
            var filename = buildReceiptFilename(
              settings.shopName,
              receiptState.mode,
              receiptLedger.value.customer.name,
              today.value
            );
            triggerBlobDownload(jpgBlob, filename);
            var msg = receiptState.mode === "passbook"
              ? "Passbook JPG saved"
              : (receiptState.mode === "payment" ? "Receipt JPG saved" : "Statement JPG saved");
            showToast(msg, "success");
          } catch (err) {
            showToast("Failed to save JPG: " + (err && err.message ? err.message : err), "error");
          } finally {
            receiptExporting.value = false;
          }
        }

        async function shareReceiptImage() {
          if (!receiptLedger.value || receiptExporting.value) return;
          receiptExporting.value = true;
          try {
            var s = getReceiptStrings(lang.value);
            var mode = receiptState.mode;
            var title = mode === "payment" ? s.receiptTitle : (mode === "passbook" ? s.passbookTitle : s.statementTitle);
            var customer = receiptLedger.value.customer;
            var caption = (settings.shopName || "Shohag Shop") + " — " + title + " (" + customer.name + ")";
            var canvas = await renderReceiptToCanvas({
              shopName: settings.shopName,
              customer: customer,
              ledger: receiptLedger.value,
              payment: receiptState.payment,
              mode: mode,
              lang: lang.value,
              today: today.value
            });
            var jpgBlob = await canvasToBlob(canvas, "image/jpeg", 0.94);
            var filename = buildReceiptFilename(settings.shopName, mode, customer.name, today.value);
            var canShareFiles = false;
            var file = null;
            if (typeof File === "function" && navigator.share && navigator.canShare) {
              try {
                file = new File([jpgBlob], filename, { type: "image/jpeg" });
                canShareFiles = Boolean(navigator.canShare({ files: [file] }));
              } catch (e) {
                canShareFiles = false;
              }
            }
            if (canShareFiles && file) {
              try {
                await navigator.share({ files: [file], title: title, text: caption });
                showToast("Image shared", "success");
              } catch (shareErr) {
                if (!shareErr || shareErr.name !== "AbortError") {
                  triggerBlobDownload(jpgBlob, filename);
                  showToast("JPG saved — attach it in WhatsApp", "info");
                }
              }
              return;
            }

            // Desktop / unsupported Web Share fallback
            triggerBlobDownload(jpgBlob, filename);
            var copiedImage = false;
            if (typeof ClipboardItem === "function" && navigator.clipboard && typeof navigator.clipboard.write === "function") {
              try {
                var pngBlob = await canvasToBlob(canvas, "image/png");
                await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
                copiedImage = true;
              } catch (clipErr) {
                copiedImage = false;
              }
            }
            var pInfo = normalizeBdPhone(customer.phone);
            if (pInfo) {
              window.open("https://wa.me/" + pInfo.wa, "_blank", "noopener,noreferrer");
            }
            showToast(
              copiedImage
                ? "JPG saved & image copied — paste (Ctrl+V) or attach in WhatsApp"
                : "JPG saved — attach it in WhatsApp",
              "success"
            );
          } catch (err) {
            showToast("Failed to share image: " + (err && err.message ? err.message : err), "error");
          } finally {
            receiptExporting.value = false;
          }
        }

        function printReceipt() {
          return downloadReceiptJpg();
        }

        // Google Sheets Sync Engine (Active ONLY in Live Sync mode; strictly online-only)
        async function callAppsScript(payload, pinOverride) {
          if (!isOnline.value) {
            throw new Error("Offline — internet connection required.");
          }
          var url = settings.sheetUrl.trim();
          if (!url) throw new Error("Google Sheets URL not configured");
          var pinToSend = (pinOverride !== undefined && pinOverride !== null)
            ? pinOverride
            : (verifiedPin.value || settings.sheetPin || "");
          var body = Object.assign({}, payload, { pin: pinToSend });
          var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
          var timer = controller ? setTimeout(function () { controller.abort(); }, 20000) : null;
          var res;
          try {
            res = await fetch(url, {
              method: "POST",
              mode: "cors",
              redirect: "follow",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify(body),
              signal: controller ? controller.signal : undefined
            });
          } catch (fetchErr) {
            if (fetchErr && fetchErr.name === "AbortError") {
              throw new Error("Server timed out — please try again.");
            }
            throw fetchErr;
          } finally {
            if (timer) clearTimeout(timer);
          }
          if (!res.ok) throw new Error("HTTP " + res.status);
          var data = await res.json();
          if (!data || !data.ok) {
            var msg = (data && data.error) || "Apps Script returned an error";
            if (msg.toLowerCase().includes("invalid pin")) {
              pinVerifiedDate.value = "";
              pinExpiresOn.value = "";
              pinTier.value = "";
              verifiedPin.value = "";
              settings.sheetPin = "";
              settingsDraft.sheetPin = "";
              safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, "");
              safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, "");
              safeWriteStr(STORAGE_KEYS.PIN_TIER, "");
              safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, "");
              safeWriteJson(STORAGE_KEYS.SETTINGS, {
                shopName: settings.shopName,
                defaultLmonthPct: settings.defaultLmonthPct,
                sheetUrl: settings.sheetUrl,
                sheetPin: ""
              });
            }
            throw new Error(msg);
          }
          return data;
        }

        function applyPinUnlock(code, auth) {
          var isMaster = Boolean(auth && auth.pinType === "master");
          var expires = isMaster ? addMonthsIso(today.value, 1) : today.value;
          pinExpiresOn.value = expires;
          pinTier.value = isMaster ? "master" : "daily";
          pinVerifiedDate.value = today.value;
          verifiedPin.value = code;
          settings.sheetPin = code;
          settingsDraft.sheetPin = code;
          safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, pinVerifiedDate.value);
          safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, expires);
          safeWriteStr(STORAGE_KEYS.PIN_TIER, pinTier.value);
          safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, code);
          safeWriteJson(STORAGE_KEYS.SETTINGS, {
            shopName: settings.shopName,
            defaultLmonthPct: settings.defaultLmonthPct,
            sheetUrl: settings.sheetUrl,
            sheetPin: settings.sheetPin
          });
          return { isMaster: isMaster, expires: expires };
        }

        async function unlockWithPin() {
          var code = String(pinInput.value || "").trim();
          if (!code) {
            pinError.value = "Enter PIN";
            return;
          }
          pinError.value = "";
          pinChecking.value = true;
          try {
            var auth = { pinType: "daily", unlockDays: 1 };
            if (appMode.value === "live" || !IS_LOCAL_HOST) {
              if (!settings.sheetUrl) throw new Error("Google Sheets URL not configured");
              var data = await callAppsScript({ action: "sync" }, code);
              if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
              if (Array.isArray(data.payments)) livePayments.value = data.payments;
              applyRemoteSettings(data);
              if (data.auth) auth = data.auth;
            } else {
              var expectedDaily = safeReadStr(STORAGE_KEYS.DEMO_APP_PIN) || "1234";
              var expectedMaster = "9999";
              if (code === expectedMaster) {
                auth = { pinType: "master", unlockDays: 30 };
              } else if (code === expectedDaily) {
                auth = { pinType: "daily", unlockDays: 1 };
              } else {
                throw new Error("Invalid PIN. Please enter the correct PIN.");
              }
            }
            applyPinUnlock(code, auth);
            pinInput.value = "";
            showLoginPin.value = false;
            showToast("Unlocked", "success");
            nextTick(function () {
              checkUrlHashImport();
              maybeShowFirstTimeInstallPopup(800);
            });
          } catch (err) {
            pinError.value = String(err && err.message ? err.message : "Invalid PIN");
          } finally {
            pinChecking.value = false;
          }
        }

        function lockNow() {
          pinVerifiedDate.value = "";
          pinExpiresOn.value = "";
          pinTier.value = "";
          verifiedPin.value = "";
          settings.sheetPin = "";
          settingsDraft.sheetPin = "";
          pinInput.value = "";
          pinError.value = "";
          showLoginPin.value = false;
          safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, "");
          safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, "");
          safeWriteStr(STORAGE_KEYS.PIN_TIER, "");
          safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, "");
          safeWriteJson(STORAGE_KEYS.SETTINGS, {
            shopName: settings.shopName,
            defaultLmonthPct: settings.defaultLmonthPct,
            sheetUrl: settings.sheetUrl,
            sheetPin: ""
          });
          ["detailDialogRef", "customerDialogRef", "paymentDialogRef", "receiptDialogRef", "installDialogRef"].forEach(closeDialog);
          if (appMode.value === "live" || !IS_LOCAL_HOST) {
            liveCustomers.value = [];
            livePayments.value = [];
          }
        }

        async function updateAppPin() {
          var pinStr = String(newAppPin.value || "").trim();
          if (!/^\d{4,8}$/.test(pinStr)) {
            showToast("Enter a 4 to 8 digit PIN", "warning");
            return;
          }
          pinSaving.value = true;
          try {
            if (appMode.value === "live" && settings.sheetUrl) {
              var data = await callAppsScript({ action: "saveSettings", appPin: pinStr });
              applyRemoteSettings(data);
            } else {
              safeWriteStr(STORAGE_KEYS.DEMO_APP_PIN, pinStr);
            }
            if (pinTier.value !== "master") {
              verifiedPin.value = pinStr;
              settings.sheetPin = pinStr;
              settingsDraft.sheetPin = pinStr;
              pinVerifiedDate.value = today.value;
              pinExpiresOn.value = today.value;
              safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, pinVerifiedDate.value);
              safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, pinExpiresOn.value);
              safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, pinStr);
              safeWriteJson(STORAGE_KEYS.SETTINGS, {
                shopName: settings.shopName,
                defaultLmonthPct: settings.defaultLmonthPct,
                sheetUrl: settings.sheetUrl,
                sheetPin: pinStr
              });
            }
            newAppPin.value = "";
            showToast("App PIN updated", "success");
          } catch (err) {
            showToast("Failed to update PIN: " + (err && err.message ? err.message : err), "error");
          } finally {
            pinSaving.value = false;
          }
        }

        function applyRemoteSettings(data) {
          if (data && data.settings && data.settings.shopName) {
            settings.shopName = String(data.settings.shopName).trim() || settings.shopName;
            settingsDraft.shopName = settings.shopName;
            safeWriteJson(STORAGE_KEYS.SETTINGS, {
              shopName: settings.shopName,
              defaultLmonthPct: settings.defaultLmonthPct,
              sheetUrl: settings.sheetUrl,
              sheetPin: settings.sheetPin
            });
          }
        }

        async function syncNow(showFeedback) {
          if (appMode.value !== "live" || !settings.sheetUrl || syncState.syncing) return;
          syncState.syncing = true;
          syncState.lastError = "";
          try {
            var data = await callAppsScript({ action: "sync" });
            if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
            if (Array.isArray(data.payments)) livePayments.value = data.payments;
            applyRemoteSettings(data);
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
          if (!IS_LOCAL_HOST) return;
          appMode.value = "demo";
          closeDialog("syncDialogRef");
          showToast("Switched to Test Data mode", "info");
        }

        function resetDemoData() {
          if (!IS_LOCAL_HOST) return;
          var seed = createDemoDataset(today.value);
          demoCustomers.value = seed.customers;
          demoPayments.value = seed.payments;
          showToast("Test Data reset to defaults", "info");
        }

        async function switchToLiveMode() {
          appMode.value = "live";
          if (!settings.sheetUrl) {
            showToast("Paste your Google Sheet Web App URL to connect", "info");
            nextTick(function () {
              var urlEl = document.getElementById("syncUrlInput");
              if (urlEl) urlEl.focus();
            });
            return;
          }
          if (!isOnline.value) {
            showToast("Offline — internet connection required for Live Sync", "warning");
            return;
          }
          await syncNow(true);
          if (!syncState.lastError) closeDialog("syncDialogRef");
        }

        async function connectAndSyncSheet() {
          persistSettingsFromDraft();
          appMode.value = "live";
          var pinToTry = String(settingsDraft.sheetPin || verifiedPin.value || "").trim();
          if (pinToTry) {
            syncState.syncing = true;
            syncState.lastError = "";
            try {
              var data = await callAppsScript({ action: "sync" }, pinToTry);
              if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
              if (Array.isArray(data.payments)) livePayments.value = data.payments;
              applyRemoteSettings(data);
              applyPinUnlock(pinToTry, data.auth);
              syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              closeDialog("syncDialogRef");
              showToast("Synced with Google Sheets", "success");
            } catch (err) {
              syncState.lastError = String(err && err.message ? err.message : err);
              showToast("Sync failed: " + syncState.lastError, "error");
            } finally {
              syncState.syncing = false;
            }
          } else {
            lockNow();
            closeDialog("syncDialogRef");
            showToast("Sheet connected — unlock with PIN", "info");
          }
        }

        function disconnectSheet() {
          settingsDraft.sheetUrl = "";
          settingsDraft.sheetPin = "";
          syncState.lastError = "";
          syncState.lastSyncedAt = "";
          persistSettingsFromDraft();
          liveCustomers.value = [];
          livePayments.value = [];
          lockNow();
          showToast("Disconnected Google Sheet", "info");
        }

        function useDefaultSheet() {
          settingsDraft.sheetUrl = DEFAULT_SHEET_URL;
          return connectAndSyncSheet();
        }

        async function saveShopPreferences() {
          var nextName = (settingsDraft.shopName || "Shohag Shop").trim();
          var nextPct = Math.min(100, Math.max(0, Number(settingsDraft.defaultLmonthPct ?? 75)));
          if ((appMode.value === "live" || !IS_LOCAL_HOST) && settings.sheetUrl && isUnlocked.value) {
            if (saving.value) return;
            saving.value = true;
            try {
              var data = await callAppsScript({ action: "saveSettings", shopName: nextName });
              applyRemoteSettings(data);
            } catch (err) {
              showToast("Could not save to Google Sheet: " + (err && err.message ? err.message : err), "error");
              saving.value = false;
              return;
            } finally {
              saving.value = false;
            }
          }
          settings.shopName = nextName;
          settingsDraft.shopName = nextName;
          settings.defaultLmonthPct = nextPct;
          safeWriteJson(STORAGE_KEYS.SETTINGS, {
            shopName: settings.shopName,
            defaultLmonthPct: settings.defaultLmonthPct,
            sheetUrl: settings.sheetUrl,
            sheetPin: settings.sheetPin
          });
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
          reader.onload = async function () {
            try {
              var parsed = JSON.parse(String(reader.result || "{}"));
              if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.payments)) {
                throw new Error("Invalid backup format");
              }
              if (appMode.value === "live" || !IS_LOCAL_HOST) {
                saving.value = true;
                try {
                  var data = await callAppsScript({
                    action: "bulkPush",
                    customers: parsed.customers,
                    payments: parsed.payments
                  });
                  if (Array.isArray(data.customers)) liveCustomers.value = data.customers;
                  if (Array.isArray(data.payments)) livePayments.value = data.payments;
                  applyRemoteSettings(data);
                  showToast("Imported " + parsed.customers.length + " customers to Google Sheet", "success");
                } finally {
                  saving.value = false;
                }
              } else {
                activeCustomers.value = parsed.customers;
                activePayments.value = parsed.payments;
                showToast("Imported " + parsed.customers.length + " customers into " + modeLabel.value, "success");
              }
            } catch (err) {
              showToast("Import failed: " + (err && err.message ? err.message : "Could not import backup file"), "error");
            } finally {
              e.target.value = "";
            }
          };
          reader.readAsText(file);
        }

        // PWA Install
        var isIosBrowser = (function () {
          try {
            return /iphone|ipad|ipod/i.test(String(navigator.userAgent || "")) && !window.MSStream;
          } catch (e) {
            return false;
          }
        })();

        function isRunningStandalone() {
          try {
            return Boolean(
              (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
              window.navigator.standalone === true
            );
          } catch (e) {
            return false;
          }
        }

        function hasSeenInstallPrompt() {
          try {
            return Boolean(localStorage.getItem(STORAGE_KEYS.INSTALL_SEEN));
          } catch (e) {
            return false;
          }
        }

        function markInstallPromptSeen() {
          try {
            localStorage.setItem(STORAGE_KEYS.INSTALL_SEEN, "1");
          } catch (e) {}
        }

        function maybeShowFirstTimeInstallPopup(delayMs) {
          if (!isUnlocked.value || isRunningStandalone() || hasSeenInstallPrompt()) return;
          setTimeout(function () {
            if (!isUnlocked.value || isRunningStandalone() || hasSeenInstallPrompt()) return;
            var dlg = installDialogRef.value;
            if (!dlg || dlg.open) return;
            if (document.querySelector("dialog[open]")) return;
            dlg.showModal();
          }, delayMs || 600);
        }

        async function triggerInstall() {
          var promptEvent = window.__deferredInstallPrompt;
          closeDialog("installDialogRef");
          if (!promptEvent) return;
          promptEvent.prompt();
          await promptEvent.userChoice;
          window.__deferredInstallPrompt = null;
          canInstall.value = false;
          markInstallPromptSeen();
        }

        function dismissInstallBanner() {
          markInstallPromptSeen();
          closeDialog("installDialogRef");
        }

        function refreshTodayDate() {
          var nowDate = todayIso();
          if (nowDate !== today.value) {
            today.value = nowDate;
          }
        }

        function checkUrlHashImport() {
          var h = String(window.location.hash || "");
          if (!h.startsWith("#emi=")) return;
          var rawCode = decodeURIComponent(h.slice(5));
          try {
            history.replaceState(null, "", window.location.pathname + window.location.search);
          } catch (e) {}
          activeTab.value = "customers";
          openNewCustomerDialog();
          applyEmiCode(rawCode);
        }

        onMounted(async function () {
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

          document.addEventListener("wheel", function () {
            var el = document.activeElement;
            if (el && el.tagName === "INPUT" && el.type === "number") el.blur();
          }, { passive: true });

          window.addEventListener("beforeinstallprompt", function (e) {
            e.preventDefault();
            window.__deferredInstallPrompt = e;
            canInstall.value = true;
            maybeShowFirstTimeInstallPopup(600);
          });

          window.addEventListener("appinstalled", function () {
            canInstall.value = false;
            window.__deferredInstallPrompt = null;
            markInstallPromptSeen();
            closeDialog("installDialogRef");
          });

          document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "visible") refreshTodayDate();
          });
          window.addEventListener("focus", refreshTodayDate);
          window.addEventListener("resize", onStatsWindowResize, { passive: true });

          window.addEventListener("online", function () {
            isOnline.value = true;
            if (isUnlocked.value && appMode.value === "live" && settings.sheetUrl) syncNow(false);
          });
          window.addEventListener("offline", function () {
            isOnline.value = false;
          });

          if (isUnlocked.value && appMode.value === "live" && settings.sheetUrl) {
            loadingLive.value = true;
            try {
              await syncNow(false);
            } finally {
              loadingLive.value = false;
            }
          }

          if (isUnlocked.value) {
            if (window.__deferredInstallPrompt) {
              maybeShowFirstTimeInstallPopup(600);
            } else if (isIosBrowser && !isRunningStandalone()) {
              maybeShowFirstTimeInstallPopup(1200);
            }
          }

          window.addEventListener("hashchange", function () {
            if (isUnlocked.value) checkUrlHashImport();
          });
          if (isUnlocked.value) checkUrlHashImport();
          nextTick(function () { renderActiveStatsSubTab(true); });
        });

        return {
          APP_VERSION: APP_VERSION,
          APP_RELEASE_DATE: APP_RELEASE_DATE,
          isLocalDev: IS_LOCAL_HOST,
          today: today,
          isOnline: isOnline,
          appMode: appMode,
          modeLabel: modeLabel,
          modeDotClass: modeDotClass,
          settings: settings,
          settingsDraft: settingsDraft,
          showPin: showPin,
          pinInput: pinInput,
          pinError: pinError,
          pinChecking: pinChecking,
          showLoginPin: showLoginPin,
          newAppPin: newAppPin,
          pinSaving: pinSaving,
          saving: saving,
          loadingLive: loadingLive,
          isUnlocked: isUnlocked,
          pinStatusText: pinStatusText,
          unlockWithPin: unlockWithPin,
          lockNow: lockNow,
          updateAppPin: updateAppPin,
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
          customerFilterCounts: customerFilterCounts,
          filteredLedgers: filteredLedgers,
          overdueLedgers: overdueLedgers,
          dueSoonLedgers: dueSoonLedgers,
          activePayments: activePayments,
          enrichedPayments: enrichedPayments,
          metrics: metrics,
          collectionPct: collectionPct,
          statsDatePresets: statsDatePresets,
          statsRangePreset: statsRangePreset,
          statsCustomFrom: statsCustomFrom,
          statsCustomTo: statsCustomTo,
          selectStatsPreset: selectStatsPreset,
          onStatsCustomDateInput: onStatsCustomDateInput,
          resetStatsDateRange: resetStatsDateRange,
          businessStats: businessStats,
          statsSubTabs: statsSubTabs,
          statsSubTab: statsSubTab,
          colChartStyle: colChartStyle,
          colChartZoom: colChartZoom,
          forChartStyle: forChartStyle,
          forChartZoom: forChartZoom,
          colViewportRef: colViewportRef,
          forViewportRef: forViewportRef,
          colCanvasWidthCss: colCanvasWidthCss,
          forCanvasWidthCss: forCanvasWidthCss,
          colVisibleMeta: colVisibleMeta,
          forVisibleMeta: forVisibleMeta,
          selectedCollectionMonth: selectedCollectionMonth,
          selectedForecastMonth: selectedForecastMonth,
          onTimelineScroll: onTimelineScroll,
          panTimeline: panTimeline,
          jumpTimelineToday: jumpTimelineToday,
          setTimelineZoom: setTimelineZoom,
          onTimelinePointerDown: onTimelinePointerDown,
          onTimelinePointerMove: onTimelinePointerMove,
          onTimelinePointerUp: onTimelinePointerUp,
          onTimelineWheel: onTimelineWheel,
          formatCompactTaka: formatCompactTaka,
          jumpToStatusFilter: jumpToStatusFilter,
          defaultSheetUrl: DEFAULT_SHEET_URL,
          syncState: syncState,
          canInstall: canInstall,
          isIosBrowser: isIosBrowser,
          toastElRef: toastElRef,
          toast: toast,
          themeMode: themeMode,
          systemTheme: systemTheme,
          resolvedTheme: resolvedTheme,
          themeOptions: themeOptions,
          applyThemeChoice: applyThemeChoice,
          toggleTheme: toggleTheme,
          lang: lang,
          langOptions: langOptions,
          setLang: setLang,
          receiptStrings: receiptStrings,
          syncDialogRef: syncDialogRef,
          customerDialogRef: customerDialogRef,
          paymentDialogRef: paymentDialogRef,
          detailDialogRef: detailDialogRef,
          receiptDialogRef: receiptDialogRef,
          installDialogRef: installDialogRef,
          custNameInputRef: custNameInputRef,
          custProductInputRef: custProductInputRef,
          custBuyingPriceInputRef: custBuyingPriceInputRef,
          custTotalDueInputRef: custTotalDueInputRef,
          payAmountInputRef: payAmountInputRef,
          importFileRef: importFileRef,
          investmentChartRef: investmentChartRef,
          collectionsChartRef: collectionsChartRef,
          forecastChartRef: forecastChartRef,
          healthChartRef: healthChartRef,
          profitSplitChartRef: profitSplitChartRef,
          proRataTrendChartRef: proRataTrendChartRef,
          agingChartRef: agingChartRef,
          copyStatsSnapshot: copyStatsSnapshot,
          exportStatsCsv: exportStatsCsv,
          customerForm: customerForm,
          customerErrors: customerErrors,
          previewTotalDue: previewTotalDue,
          previewBuyingProfit: previewBuyingProfit,
          missingBuyingPriceLedgers: missingBuyingPriceLedgers,
          previewScheduleSummary: previewScheduleSummary,
          paymentForm: paymentForm,
          paymentError: paymentError,
          paymentTargetLedger: paymentTargetLedger,
          previewRemainingAfterPayment: previewRemainingAfterPayment,
          detailLedger: detailLedger,
          detailDealInfo: detailDealInfo,
          detailTab: detailTab,
          confirmDeleteCustomerId: confirmDeleteCustomerId,
          confirmDeletePaymentId: confirmDeletePaymentId,
          receiptState: receiptState,
          receiptLedger: receiptLedger,
          receiptExporting: receiptExporting,
          whatsAppReceiptUrl: whatsAppReceiptUrl,
          formatTaka: formatTaka,
          formatShortDate: formatShortDate,
          getCustomerTotalEmiPrice: getCustomerTotalEmiPrice,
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
          disconnectSheet: disconnectSheet,
          useDefaultSheet: useDefaultSheet,
          saveShopPreferences: saveShopPreferences,
          syncNow: syncNow,
          openNewCustomerDialog: openNewCustomerDialog,
          openEditCustomerDialog: openEditCustomerDialog,
          openEditCustomerById: openEditCustomerById,
          openNextMissingBuyingPrice: openNextMissingBuyingPrice,
          resetScheduleToAuto: resetScheduleToAuto,
          onScheduleCellAmountInput: onScheduleCellAmountInput,
          onScheduleCellDateInput: onScheduleCellDateInput,
          grabClipboardCode: grabClipboardCode,
          applyManualImportCode: applyManualImportCode,
          testImportCode: testImportCode,
          recalcFromCashPrice: recalcFromCashPrice,
          onSaleDateChange: onSaleDateChange,
          validateCustomerField: validateCustomerField,
          clearCustomerError: clearCustomerError,
          saveCustomer: saveCustomer,
          deleteCustomer: deleteCustomer,
          openPaymentDialog: openPaymentDialog,
          openEditPaymentDialog: openEditPaymentDialog,
          openPaymentFromDetail: openPaymentFromDetail,
          savePayment: savePayment,
          deletePayment: deletePayment,
          openDetailDialog: openDetailDialog,
          openReceiptDialog: openReceiptDialog,
          openToastReceipt: openToastReceipt,
          copyReceipt: copyReceipt,
          downloadReceiptJpg: downloadReceiptJpg,
          shareReceiptImage: shareReceiptImage,
          printReceipt: printReceipt,
          exportJsonBackup: exportJsonBackup,
          importJsonBackup: importJsonBackup,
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
