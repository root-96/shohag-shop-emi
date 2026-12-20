import { computed, nextTick, reactive, ref } from 'vue'
import { IS_LOCAL_HOST } from '../utils/constants.js'
import { todayIso } from '../utils/date.js'
import { formatTaka, generateId, parseNumInput } from '../utils/format.js'

export function createPaymentsStore({
  today,
  appMode,
  activePayments,
  customerById,
  ledgers,
  saving,
  dialogRefs,
  inputRefs,
  resetDialogScroll,
  closeDialog,
  callAppsScript,
  showToast,
  openReceiptDialog
}) {
  const paymentSearchQuery = ref('')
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
  const paymentError = ref('')
  const confirmDeletePaymentId = ref(null)

  const enrichedPayments = computed(() => {
    const q = paymentSearchQuery.value.trim().toLowerCase()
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

    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'addPayment', payment: record })
        commitLocalPayment()
      } catch (err) {
        showToast(`Could not save to Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    commitLocalPayment()
  }

  async function deletePayment(paymentId) {
    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'deletePayment', paymentId })
        confirmDeletePaymentId.value = null
        activePayments.value = activePayments.value.filter((p) => p.id !== paymentId)
        showToast('Payment removed', 'info')
      } catch (err) {
        showToast(`Could not remove payment from Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    confirmDeletePaymentId.value = null
    activePayments.value = activePayments.value.filter((p) => p.id !== paymentId)
    showToast('Payment removed', 'info')
  }

  return {
    paymentSearchQuery,
    enrichedPayments,
    paymentTargetId,
    paymentForm,
    paymentError,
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
