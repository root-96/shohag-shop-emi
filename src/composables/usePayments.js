import { computed, nextTick, reactive, ref } from 'vue'
import { buildCsvBlob, copyTextToClipboard, triggerBlobDownload } from '../utils/browser.js'
import { DEFAULT_SHOP_NAME } from '../utils/constants.js'
import { addDaysIso, formatShortDate, todayIso } from '../utils/date.js'
import { formatTaka, generateId, parseNumInput } from '../utils/format.js'
import { inDateRange, resolveStatsDateRange } from '../utils/statsHelpers.js'

export function createPaymentsStore({
  today,
  appMode,
  settings,
  activePayments,
  customerById,
  ledgers,
  saving,
  dialogRefs,
  inputRefs,
  resetDialogScroll,
  closeDialog,
  runLiveMutation,
  showToast,
  openReceiptDialog
}) {
  const paymentSearchQuery = ref('')
  const paymentDatePreset = ref('all')
  const paymentCustomFrom = ref('')
  const paymentCustomTo = ref('')
  const paymentTargetId = ref('')
  const paymentForm = reactive({
    id: '',
    originalAmount: 0,
    createdAt: '',
    amount: '',
    paymentDate: todayIso(),
    method: 'Cash',
    note: '',
    openReceipt: false
  })
  const paymentBaseline = reactive({
    amount: '',
    paymentDate: '',
    note: ''
  })

  function capturePaymentBaseline() {
    paymentBaseline.amount = paymentForm.amount
    paymentBaseline.paymentDate = paymentForm.paymentDate
    paymentBaseline.note = paymentForm.note
  }

  function isPaymentFieldDirty(field) {
    if (field === 'amount') {
      const curStr = paymentForm.amount === '' || paymentForm.amount === null || paymentForm.amount === undefined
        ? ''
        : String(paymentForm.amount).trim()
      const baseStr = paymentBaseline.amount === '' || paymentBaseline.amount === null || paymentBaseline.amount === undefined
        ? ''
        : String(paymentBaseline.amount).trim()
      if (!curStr && !baseStr) return false
      if (!curStr || !baseStr) return true
      return parseNumInput(curStr) !== parseNumInput(baseStr)
    }
    if (field === 'paymentDate') {
      return String(paymentForm.paymentDate || '') !== String(paymentBaseline.paymentDate || '')
    }
    return String(paymentForm.note || '').trim() !== String(paymentBaseline.note || '').trim()
  }
  const paymentError = ref('')
  const confirmDeletePaymentId = ref(null)

  const paymentDateRange = computed(() =>
    resolveStatsDateRange(
      paymentDatePreset.value,
      paymentCustomFrom.value,
      paymentCustomTo.value,
      today.value
    )
  )

  const hasPaymentFilter = computed(
    () => Boolean(paymentSearchQuery.value.trim()) || paymentDateRange.value.isBounded || paymentDatePreset.value !== 'all'
  )

  function selectPaymentDatePreset(presetId) {
    paymentDatePreset.value = presetId
    if (presetId === 'custom') {
      if (!paymentCustomFrom.value && !paymentCustomTo.value) {
        paymentCustomFrom.value = addDaysIso(today.value, -29)
        paymentCustomTo.value = today.value
      }
    } else {
      const resolved = resolveStatsDateRange(presetId, '', '', today.value)
      paymentCustomFrom.value = resolved.from
      paymentCustomTo.value = resolved.to
    }
  }

  function onPaymentCustomDateInput() {
    paymentDatePreset.value = 'custom'
  }

  function resetPaymentDateRange() {
    selectPaymentDatePreset('all')
  }

  const enrichedPayments = computed(() => {
    const q = paymentSearchQuery.value.trim().toLowerCase()
    const { from, to } = paymentDateRange.value
    return activePayments.value
      .map((p) => {
        const cust = customerById.value[p.customerId]
        return {
          id: p.id,
          customerId: p.customerId,
          amount: p.amount,
          paymentDate: p.paymentDate,
          method: p.method || 'Cash',
          note: p.note || '',
          createdAt: p.createdAt || '',
          customerName: cust ? cust.name : 'Deleted customer',
          product: cust ? cust.product : ''
        }
      })
      .filter((row) => {
        if (!inDateRange(row.paymentDate, from, to)) return false
        if (!q) return true
        return (
          String(row.customerName).toLowerCase().includes(q) ||
          String(row.product).toLowerCase().includes(q) ||
          String(row.note).toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (a.paymentDate !== b.paymentDate) return a.paymentDate > b.paymentDate ? -1 : 1
        return String(a.createdAt) > String(b.createdAt) ? -1 : 1
      })
  })

  const enrichedPaymentsTotal = computed(() =>
    enrichedPayments.value.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  )

  async function copyPaymentsSummary() {
    const rows = enrichedPayments.value
    if (rows.length === 0) return
    const shopName = (settings?.shopName || DEFAULT_SHOP_NAME).trim()
    const rangeLabel = paymentDateRange.value.label
    const lines = [
      `*${shopName}* — Payment Summary`,
      `Range: ${rangeLabel} | Payments: ${rows.length} | Total: ৳ ${formatTaka(enrichedPaymentsTotal.value)}`,
      ''
    ]
    rows.slice(0, 60).forEach((p) => {
      const note = p.note ? ` (${p.note})` : ''
      lines.push(`${formatShortDate(p.paymentDate)} · ${p.customerName} — ৳ ${formatTaka(p.amount)}${note}`)
    })
    if (rows.length > 60) {
      lines.push(`...and ${rows.length - 60} more`)
    }
    await copyTextToClipboard(lines.join('\n'))
    showToast('Payment summary copied', 'success')
  }

  function exportPaymentsCsv() {
    const rows = enrichedPayments.value
    if (rows.length === 0) return
    const csvRows = [
      ['Date', 'Customer', 'Item', 'Note', 'Amount'],
      ...rows.map((p) => [
        formatShortDate(p.paymentDate),
        p.customerName,
        p.product || '',
        p.note || '',
        Number(p.amount) || 0
      ]),
      ['Total', '', '', `${rows.length} payments`, enrichedPaymentsTotal.value]
    ]
    const blob = buildCsvBlob(csvRows)
    const slug = paymentDateRange.value.isBounded ? paymentDatePreset.value : 'all'
    triggerBlobDownload(blob, `payments-${slug}-${today.value}.csv`, 1000)
    showToast('Payments CSV exported', 'success')
  }

  const paymentTargetLedger = computed(
    () => ledgers.value.find((l) => l.customer.id === paymentTargetId.value) || null
  )

  const previewRemainingAfterPayment = computed(() => {
    if (!paymentTargetLedger.value) return 0
    const amt = Math.max(0, Math.round(parseNumInput(paymentForm.amount)))
    const basePaid = paymentTargetLedger.value.totalPaid - (paymentForm.id ? paymentForm.originalAmount : 0)
    return Math.max(0, paymentTargetLedger.value.customer.totalDue - (basePaid + amt))
  })

  function openPaymentDialog(customerId) {
    const ledger = ledgers.value.find((l) => l.customer.id === customerId)
    if (!ledger) return
    paymentTargetId.value = customerId
    paymentForm.id = ''
    paymentForm.originalAmount = 0
    paymentForm.createdAt = ''
    paymentForm.amount =
      ledger.suggestedAmount > 0 ? String(ledger.suggestedAmount) : String(ledger.remainingDue)
    paymentForm.paymentDate = today.value
    paymentForm.method = 'Cash'
    paymentForm.note = ''
    paymentForm.openReceipt = false
    paymentError.value = ''
    capturePaymentBaseline()
    dialogRefs.payment?.showModal()
    resetDialogScroll(dialogRefs.payment)
    nextTick(() => inputRefs.payAmount?.focus())
  }

  function openEditPaymentDialog(payment, fromDetail = false) {
    if (!payment?.id) return
    if (fromDetail) closeDialog('detail')
    paymentTargetId.value = payment.customerId
    paymentForm.id = payment.id
    paymentForm.originalAmount = Math.max(0, Math.round(Number(payment.amount) || 0))
    paymentForm.createdAt = payment.createdAt || new Date().toISOString()
    paymentForm.amount = String(paymentForm.originalAmount)
    paymentForm.paymentDate = payment.paymentDate || today.value
    paymentForm.method = payment.method || 'Cash'
    paymentForm.note = payment.note || ''
    paymentForm.openReceipt = false
    paymentError.value = ''
    capturePaymentBaseline()
    dialogRefs.payment?.showModal()
    resetDialogScroll(dialogRefs.payment)
    nextTick(() => inputRefs.payAmount?.focus())
  }

  function openPaymentFromDetail(customerId) {
    closeDialog('detail')
    openPaymentDialog(customerId)
  }

  async function savePayment() {
    const amt = Math.round(parseNumInput(paymentForm.amount))
    if (amt <= 0) {
      paymentError.value = 'Enter an amount greater than 0.'
      inputRefs.payAmount?.focus()
      return
    }
    const isEdit = Boolean(paymentForm.id)
    const record = {
      id: isEdit ? paymentForm.id : generateId(appMode.value === 'demo' ? 'demo_pay' : 'pay'),
      customerId: paymentTargetId.value,
      amount: amt,
      paymentDate: paymentForm.paymentDate || today.value,
      method: paymentForm.method || 'Cash',
      note: paymentForm.note.trim(),
      createdAt: isEdit ? paymentForm.createdAt || new Date().toISOString() : new Date().toISOString()
    }
    const openRcpt = paymentForm.openReceipt

    const commitLocalPayment = () => {
      if (isEdit) {
        const idx = activePayments.value.findIndex((p) => p.id === record.id)
        if (idx >= 0) activePayments.value.splice(idx, 1, record)
        else activePayments.value.push(record)
      } else {
        activePayments.value.push(record)
      }
      closeDialog('payment')
      if (openRcpt) {
        openReceiptDialog(record.customerId, record, 'payment')
      } else {
        showToast(
          `${isEdit ? 'Updated ৳ ' : 'Saved ৳ '}${formatTaka(amt)} payment`,
          'success',
          record.customerId,
          record
        )
      }
    }

    await runLiveMutation({ action: 'addPayment', payment: record }, commitLocalPayment, 'Could not save to Google Sheet')
  }

  async function deletePayment(paymentId) {
    const commitDelete = () => {
      confirmDeletePaymentId.value = null
      activePayments.value = activePayments.value.filter((p) => p.id !== paymentId)
      showToast('Payment removed', 'info')
    }
    await runLiveMutation({ action: 'deletePayment', paymentId }, commitDelete, 'Could not remove payment from Google Sheet')
  }

  function hasUnsavedPaymentChanges() {
    return ['amount', 'paymentDate', 'note'].some((f) => isPaymentFieldDirty(f))
  }

  return {
    paymentSearchQuery,
    paymentDatePreset,
    paymentCustomFrom,
    paymentCustomTo,
    paymentDateRange,
    hasPaymentFilter,
    enrichedPayments,
    enrichedPaymentsTotal,
    selectPaymentDatePreset,
    onPaymentCustomDateInput,
    resetPaymentDateRange,
    copyPaymentsSummary,
    exportPaymentsCsv,
    paymentTargetId,
    paymentForm,
    paymentError,
    isPaymentFieldDirty,
    hasUnsavedPaymentChanges,
    paymentTargetLedger,
    previewRemainingAfterPayment,
    confirmDeletePaymentId,
    openPaymentDialog,
    openEditPaymentDialog,
    openPaymentFromDetail,
    savePayment,
    deletePayment
  }
}
