/**
 * Format ISO / SQL datetime strings (e.g. "2026-12-08T13:52:07.186") as "2026-12-08 13:52:07".
 */
export function formatDateTime(raw?: string | null, includeSeconds = true): string {
  if (!raw) return '--'
  const normalized = raw.trim().replace('T', ' ')
  const clean = normalized.replace(/\.\d+.*$/, '').replace(/(Z|[+-]\d{2}:?\d{2})$/, '')
  return includeSeconds ? clean.slice(0, 19) : clean.slice(0, 16)
}

/**
 * Parse a backend SQL / ISO datetime string into epoch milliseconds, returning null when invalid.
 */
export function parseServerDateTime(raw?: string | null): number | null {
  if (!raw) return null
  const ms = new Date(raw.trim().replace(' ', 'T')).getTime()
  return Number.isNaN(ms) ? null : ms
}

/**
 * Format remaining seconds as HH:MM:SS or MM:SS countdown string.
 */
export function formatCountdown(totalSeconds: number, includeHours = true): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  if (!includeHours) {
    const mins = Math.floor(safe / 60)
    const secs = safe % 60
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
