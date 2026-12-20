import { computed, reactive, ref } from 'vue'
import { copyTextToClipboard, triggerBlobDownload } from '../utils/browser.js'
import { DEFAULT_SHOP_NAME } from '../utils/constants.js'
import { normalizeBdPhone } from '../utils/format.js'
import {
  buildReceiptFilename,
  formatReceiptText,
  getReceiptStrings
} from '../utils/receipt.js'
import {
  canvasToBlob,
  renderReceiptToCanvas
} from '../utils/receiptCanvas.js'

export function createReceiptStore({
  today,
  settings,
  lang,
  activeCustomers,
  ledgers,
  dialogRefs,
  resetDialogScroll,
  showToast
}) {
  const receiptState = reactive({
    customerId: '',
    payment: null,
    mode: 'ledger'
  })
  const receiptExporting = ref(false)

  const receiptLedger = computed(
    () => ledgers.value.find((l) => l.customer.id === receiptState.customerId) || null
  )

  const whatsAppReceiptUrl = computed(() => {
    if (!receiptLedger.value) return '#'
    const pInfo = normalizeBdPhone(receiptLedger.value.customer.phone)
    if (!pInfo) return '#'
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: receiptLedger.value.customer,
      ledger: receiptLedger.value,
      payment: receiptState.payment,
      mode: receiptState.mode,
      lang: lang.value,
      today: today.value
    })
    return `https://wa.me/${pInfo.wa}?text=${encodeURIComponent(text)}`
  })

  function whatsAppReminderUrl(item) {
    const pInfo = normalizeBdPhone(item.customer.phone)
    if (!pInfo) return '#'
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: item.customer,
      ledger: item,
      mode: 'reminder',
      lang: lang.value
    })
    return `https://wa.me/${pInfo.wa}?text=${encodeURIComponent(text)}`
  }

  function openReceiptDialog(customerId, payment = null, mode = null) {
    const hasCustomer = activeCustomers.value.some((c) => c.id === customerId)
    if (!hasCustomer) {
      showToast('Customer record no longer exists', 'warning')
      return
    }
    receiptState.customerId = customerId
    receiptState.payment = payment || null
    receiptState.mode = mode || (payment ? 'payment' : 'ledger')
    dialogRefs.receipt?.showModal()
    resetDialogScroll(dialogRefs.receipt)
  }

  async function copyReceipt() {
    if (!receiptLedger.value) return
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: receiptLedger.value.customer,
      ledger: receiptLedger.value,
      payment: receiptState.payment,
      mode: receiptState.mode,
      lang: lang.value,
      today: today.value
    })
    const copyMsg =
      receiptState.mode === 'passbook'
        ? 'Full passbook copied'
        : receiptState.mode === 'payment'
          ? 'Receipt copied'
          : 'Statement copied'
    await copyTextToClipboard(text)
    showToast(copyMsg, 'success')
  }

  async function downloadReceiptJpg() {
    if (!receiptLedger.value || receiptExporting.value) return
    receiptExporting.value = true
    try {
      const canvas = await renderReceiptToCanvas({
        shopName: settings.shopName,
        customer: receiptLedger.value.customer,
        ledger: receiptLedger.value,
        payment: receiptState.payment,
        mode: receiptState.mode,
        lang: lang.value,
        today: today.value
      })
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94)
      const filename = buildReceiptFilename(
        settings.shopName,
        receiptState.mode,
        receiptLedger.value.customer.name,
        today.value
      )
      triggerBlobDownload(jpgBlob, filename)
      const msg =
        receiptState.mode === 'passbook'
          ? 'Passbook JPG saved'
          : receiptState.mode === 'payment'
            ? 'Receipt JPG saved'
            : 'Statement JPG saved'
      showToast(msg, 'success')
    } catch (err) {
      showToast(`Failed to save JPG: ${err?.message || err}`, 'error')
    } finally {
      receiptExporting.value = false
    }
  }

  async function shareReceiptImage() {
    if (!receiptLedger.value || receiptExporting.value) return
    receiptExporting.value = true
    try {
      const s = getReceiptStrings(lang.value)
      const mode = receiptState.mode
      const title =
        mode === 'payment' ? s.receiptTitle : mode === 'passbook' ? s.passbookTitle : s.statementTitle
      const customer = receiptLedger.value.customer
      const caption = `${settings.shopName || DEFAULT_SHOP_NAME} — ${title} (${customer.name})`
      const canvas = await renderReceiptToCanvas({
        shopName: settings.shopName,
        customer,
        ledger: receiptLedger.value,
        payment: receiptState.payment,
        mode,
        lang: lang.value,
        today: today.value
      })
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94)
      const filename = buildReceiptFilename(settings.shopName, mode, customer.name, today.value)
      let canShareFiles = false
      let file = null
      if (typeof File === 'function' && navigator.share && navigator.canShare) {
        try {
          file = new File([jpgBlob], filename, { type: 'image/jpeg' })
          canShareFiles = Boolean(navigator.canShare({ files: [file] }))
        } catch {
          canShareFiles = false
        }
      }
      if (canShareFiles && file) {
        try {
          await navigator.share({ files: [file], title, text: caption })
          showToast('Image shared', 'success')
        } catch (shareErr) {
          if (!shareErr || shareErr.name !== 'AbortError') {
            triggerBlobDownload(jpgBlob, filename)
            showToast('JPG saved — attach it in WhatsApp', 'info')
          }
        }
        return
      }

      triggerBlobDownload(jpgBlob, filename)
      let copiedImage = false
      if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
        try {
          const pngBlob = await canvasToBlob(canvas, 'image/png')
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
          copiedImage = true
        } catch {
          copiedImage = false
        }
      }
      const pInfo = normalizeBdPhone(customer.phone)
      let popupBlocked = false
      if (pInfo) {
        const waWin = window.open(`https://wa.me/${pInfo.wa}`, '_blank', 'noopener,noreferrer')
        popupBlocked = !waWin
      }
      showToast(
        copiedImage
          ? popupBlocked
            ? 'JPG saved & image copied — open WhatsApp and paste (Ctrl+V)'
            : 'JPG saved & image copied — paste (Ctrl+V) or attach in WhatsApp'
          : popupBlocked
            ? 'JPG saved — open WhatsApp and attach it'
            : 'JPG saved — attach it in WhatsApp',
        'success'
      )
    } catch (err) {
      showToast(`Failed to share image: ${err?.message || err}`, 'error')
    } finally {
      receiptExporting.value = false
    }
  }

  return {
    receiptState,
    receiptExporting,
    receiptLedger,
    whatsAppReceiptUrl,
    whatsAppReminderUrl,
    openReceiptDialog,
    copyReceipt,
    downloadReceiptJpg,
    shareReceiptImage
  }
}
