const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const nairaCompact = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Format integer kobo as naira. The API never sends floats for money. */
export function formatNaira(kobo: number, options: { compact?: boolean } = {}): string {
  const value = kobo / 100
  if (options.compact) {
    return nairaCompact.format(value).replace(/K$/, 'k').replace(/M$/, 'm')
  }
  return naira.format(value)
}

/** Plain decimal string, useful for copy-to-clipboard and CSV. */
export function koboToPlain(kobo: number): string {
  const sign = kobo < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(kobo))
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * Parse naira input such as "1,250.50" into integer kobo without floating-point
 * arithmetic. Returns null for invalid or negative input.
 */
export function parseNairaToKobo(input: string): number | null {
  let value = input.trim().replace(/,/g, '')
  if (value.startsWith('₦')) value = value.slice(1).trim()
  if (!value || value.startsWith('-')) return null
  if (!/^\d*(\.\d{0,2})?$/.test(value)) return null

  const [whole = '0', fraction = ''] = value.split('.')
  const nairaPart = whole === '' ? '0' : whole
  if (nairaPart.length > 12) return null
  const fracPart = `${fraction}00`.slice(0, 2)
  const result = Number(nairaPart) * 100 + Number(fracPart)
  return Number.isSafeInteger(result) ? result : null
}

/** Basis points to a human percentage, e.g. 3050 -> "30.5%". */
export function formatBps(bps: number): string {
  const pct = bps / 100
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`
}


const nairaWhole = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
})

/** Format integer kobo as whole naira, e.g. 85000000 -> "₦850,000". */
export function formatNairaWhole(kobo: number): string {
  return nairaWhole.format(kobo / 100)
}
