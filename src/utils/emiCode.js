export function encodeEmiCode(payload) {
  const json = JSON.stringify(payload)
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(json)
    let bin = ''
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return `EMI1:${btoa(bin)}`
  }
  if (typeof Buffer !== 'undefined') {
    return `EMI1:${Buffer.from(json, 'utf8').toString('base64')}`
  }
  throw new Error('Base64 encoding unavailable')
}

export function decodeEmiCode(raw) {
  let str = String(raw || '').trim()
  if (!str) return null
  if (str.startsWith('EMI1:')) str = str.slice(5).trim()
  if (!str) return null
  try {
    let json = ''
    if (str.startsWith('{')) {
      json = str
    } else {
      const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
      if (typeof atob === 'function' && typeof TextDecoder !== 'undefined') {
        const bin = atob(b64)
        const bytes = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        json = new TextDecoder().decode(bytes)
      } else if (typeof Buffer !== 'undefined') {
        json = Buffer.from(b64, 'base64').toString('utf8')
      }
    }
    const obj = JSON.parse(json)
    if (!obj || typeof obj !== 'object') return null

    const sch = Array.isArray(obj.sch)
      ? obj.sch.map((v) => Math.max(0, Math.round(Number(v) || 0)))
      : null
    const months = Math.max(1, Math.min(24, Math.round(Number(obj.m || (sch ? sch.length : 0)) || 0)))
    const dueFromSch = sch ? sch.reduce((s, v) => s + v, 0) : 0
    const totalDue = Math.max(0, Math.round(Number(obj.due !== undefined ? obj.due : dueFromSch) || 0))
    if (totalDue <= 0 || months <= 0) return null

    return {
      v: Number(obj.v) || 1,
      marketPrice:
        obj.mp !== undefined && obj.mp !== '' ? Math.max(0, Math.round(Number(obj.mp) || 0)) : '',
      downPayment:
        obj.dp !== undefined && obj.dp !== '' ? Math.max(0, Math.round(Number(obj.dp) || 0)) : '',
      remaining: Math.max(0, Math.round(Number(obj.rem) || 0)),
      interestRate:
        obj.rate !== undefined && obj.rate !== '' && Number.isFinite(Number(obj.rate))
          ? Number(obj.rate)
          : '',
      charge: Math.max(0, Math.round(Number(obj.chg) || 0)),
      totalPrice: Math.max(0, Math.round(Number(obj.tp) || 0)),
      totalDue,
      months,
      lmonthPct:
        obj.lp !== undefined && Number.isFinite(Number(obj.lp))
          ? Math.min(100, Math.max(0, Number(obj.lp)))
          : 75,
      typicalEmi: Math.max(0, Math.round(Number(obj.typ) || 0)),
      lastEmi: Math.max(0, Math.round(Number(obj.lst) || 0)),
      scheduleAmounts: sch && sch.length === months ? sch : null
    }
  } catch {
    return null
  }
}
