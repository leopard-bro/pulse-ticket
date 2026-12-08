export const WEEKDAY_NAMES: Record<string, string> = {
  '1': '周一',
  '2': '周二',
  '3': '周三',
  '4': '周四',
  '5': '周五',
  '6': '周六',
  '7': '周日'
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Format local Date object as YYYY-MM-DD (avoids UTC shift from toISOString()).
 */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/**
 * Return local YYYY-MM-DD string shifted by offsetDays from base date.
 */
export function plusLocalDays(offsetDays: number, base = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays)
  return formatLocalDate(d)
}

/**
 * Parse YYYY-MM-DD strictly in local timezone.
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

/**
 * Format ISO / SQL datetime strings (e.g. "2026-12-08T13:52:07.186") as "2026-12-08 13:52:07".
 */
export function formatDateTime(raw?: string | null, includeSeconds = true): string {
  if (!raw) return '--'
  const normalized = raw.trim().replace('T', ' ')
  // Strip fractional seconds and trailing timezone markers (Z / +08:00)
  const clean = normalized.replace(/\.\d+.*$/, '').replace(/(Z|[+-]\d{2}:?\d{2})$/, '')
  return includeSeconds ? clean.slice(0, 19) : clean.slice(0, 16)
}

/**
 * Format comma-separated ISO weekday digits (1=Mon..7=Sun) as "周一闭馆" or "全年开放".
 */
export function formatClosedDays(closedDays?: string | null): string {
  if (!closedDays || !closedDays.trim()) return '全年开放'
  return (
    closedDays
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => WEEKDAY_NAMES[d] || `周${d}`)
      .join('、') + '闭馆'
  )
}

/**
 * Format comma-separated ISO weekday digits as "周一、周二" or "无" (for admin dropdowns).
 */
export function formatClosedDaysLabel(closedDays?: string | null): string {
  if (!closedDays || !closedDays.trim()) return '无'
  return closedDays
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => WEEKDAY_NAMES[d] || `周${d}`)
    .join('、')
}

/**
 * Get ISO weekday number (1=Monday .. 7=Sunday) for a YYYY-MM-DD local date string.
 */
export function getIsoWeekday(dateStr: string): number {
  const day = parseLocalDate(dateStr).getDay()
  return day === 0 ? 7 : day
}

/**
 * Check whether dateStr falls on one of the spot's closed weekdays.
 */
export function isClosedWeekday(dateStr: string, closedDays?: string | null): boolean {
  if (!closedDays || !closedDays.trim()) return false
  const closedSet = new Set(
    closedDays
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean)
  )
  return closedSet.has(String(getIsoWeekday(dateStr)))
}

/**
 * Return concise display labels for date-picker pills.
 */
export function getDateMeta(dateStr: string): {
  shortDate: string
  weekday: string
  relativeTag: string
} {
  const isoDay = String(getIsoWeekday(dateStr))
  const weekday = WEEKDAY_NAMES[isoDay] || ''
  const parts = dateStr.split('-')
  const shortDate = parts.length === 3 ? `${parts[1]}-${parts[2]}` : dateStr

  const today = plusLocalDays(0)
  const tomorrow = plusLocalDays(1)
  const dayAfter = plusLocalDays(2)

  let relativeTag = ''
  if (dateStr === today) relativeTag = '今天'
  else if (dateStr === tomorrow) relativeTag = '明天'
  else if (dateStr === dayAfter) relativeTag = '后天'

  return { shortDate, weekday, relativeTag }
}

/**
 * Enumerate every YYYY-MM-DD from startDate through endDate (inclusive).
 */
export function listDateRange(startDate: string, endDate: string): string[] {
  const start = parseLocalDate(startDate)
  const end = parseLocalDate(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return []
  }
  const result: string[] = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  let guard = 0
  while (cursor <= end && guard < 60) {
    result.push(formatLocalDate(cursor))
    cursor.setDate(cursor.getDate() + 1)
    guard++
  }
  return result
}
