import type { Period } from '../types'

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes())
export const startOfWeek = (d: Date) => {
  const s = startOfDay(d)
  const dow = (s.getDay() + 6) % 7 // Senin = 0
  return addDays(s, -dow)
}
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
export const startOfYear = (d: Date) => new Date(d.getFullYear(), 0, 1)
export const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate()

export interface Range {
  start: Date
  /** eksklusif */
  end: Date
}

export function getRange(period: Period, anchor: Date): Range {
  switch (period) {
    case 'day': {
      const s = startOfDay(anchor)
      return { start: s, end: addDays(s, 1) }
    }
    case 'week': {
      const s = startOfWeek(anchor)
      return { start: s, end: addDays(s, 7) }
    }
    case 'month': {
      const s = startOfMonth(anchor)
      return { start: s, end: new Date(s.getFullYear(), s.getMonth() + 1, 1) }
    }
    case 'year': {
      const s = startOfYear(anchor)
      return { start: s, end: new Date(s.getFullYear() + 1, 0, 1) }
    }
  }
}

export function shiftAnchor(period: Period, anchor: Date, dir: 1 | -1): Date {
  switch (period) {
    case 'day':
      return addDays(anchor, dir)
    case 'week':
      return addDays(anchor, 7 * dir)
    case 'month':
      return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)
    case 'year':
      return new Date(anchor.getFullYear() + dir, 0, 1)
  }
}

export const inRange = (iso: string, r: Range) => {
  const t = new Date(iso).getTime()
  return t >= r.start.getTime() && t < r.end.getTime()
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', opts)
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
const fShort = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const fDayMonth = fmt({ day: 'numeric', month: 'short' })
const fMonthYear = fmt({ month: 'long', year: 'numeric' })
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hour12: false })

/** "Senin, 21 Des 2026" */
export const formatDateLong = (d: Date) => fLong.format(d).replace(/\./g, '')
/** "21 Des 2026" */
export const formatDateShort = (d: Date) => fShort.format(d).replace(/\./g, '')
export const formatDayMonth = (d: Date) => fDayMonth.format(d).replace(/\./g, '')
export const formatMonthYear = (d: Date) => fMonthYear.format(d)
export const formatTime = (d: Date) => fTime.format(d).replace('.', ':')

export function periodLabel(period: Period, anchor: Date): string {
  const r = getRange(period, anchor)
  switch (period) {
    case 'day':
      return formatDateShort(anchor)
    case 'week':
      return `${formatDayMonth(r.start)} – ${formatDayMonth(addDays(r.end, -1))}`
    case 'month':
      return formatMonthYear(anchor)
    case 'year':
      return String(anchor.getFullYear())
  }
}

/** "Hari ini", "Kemarin", atau tanggal lengkap */
export function groupLabel(d: Date, now: Date): string {
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86_400_000)
  const base = formatDateShort(d)
  if (diff === 0) return `Hari ini, ${base}`
  if (diff === 1) return `Kemarin, ${base}`
  return base
}

/** Date -> "yyyy-mm-dd" (zona waktu lokal), untuk <input type="date"> */
export function toDateInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** "yyyy-mm-dd" -> ISO. Jika hari ini, pakai jam sekarang; selain itu pukul 12:00. */
export function dateInputToIso(value: string, now: Date = new Date()): string {
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return now.toISOString()
  const isToday = toDateInput(now) === value
  const date = isToday
    ? new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds())
    : new Date(y, m - 1, d, 12, 0, 0)
  return date.toISOString()
}

export function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number) as [number, number, number]
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}
