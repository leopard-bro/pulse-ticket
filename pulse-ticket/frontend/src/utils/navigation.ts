import type { LocationQueryValue } from 'vue-router'
import type { UserRole } from '@/types/auth'

/**
 * Extracts a safe internal in-app path from a query parameter (`from` / `redirect`).
 * Rejects protocol-relative URLs (`//evil.com`), external schemes, and `/login` loops.
 */
export function normalizeSafeInternalPath(
  raw: LocationQueryValue | LocationQueryValue[] | string | undefined
): string | null {
  const val = Array.isArray(raw) ? raw[0] : raw
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
  if (trimmed === '/login' || trimmed.startsWith('/login?')) return null
  return trimmed
}

/**
 * Resolves the post-login landing path while verifying role eligibility
 * so a normal tourist is never bounced into `/admin` and rejected with a toast error.
 */
export function resolvePostLoginRoute(
  rawRedirect: LocationQueryValue | LocationQueryValue[] | string | undefined,
  role?: UserRole | string
): string {
  const safe = normalizeSafeInternalPath(rawRedirect)
  if (safe) {
    const requiresAdmin = safe === '/admin' || safe.startsWith('/admin/') || safe.startsWith('/admin#') || safe.startsWith('/admin?')
    if (!requiresAdmin || role === 'ADMIN') {
      return safe
    }
  }
  return role === 'ADMIN' ? '/admin' : '/'
}

/**
 * Resolves the safe return destination when exiting a sub-flow (e.g. 3D Virtual Tour or Cashier).
 */
export function resolveSafeBackPath(
  rawFrom: LocationQueryValue | LocationQueryValue[] | string | undefined,
  fallback: string
): string {
  return normalizeSafeInternalPath(rawFrom) || fallback
}

/**
 * Returns a human-friendly back button label based on the resolved return path.
 */
export function resolveBackLabel(backPath: string, defaultLabel = '返回'): string {
  if (backPath === '/' || backPath.startsWith('/?')) return '返回展馆大厅'
  if (backPath.startsWith('/orders')) return '返回我的门票'
  if (backPath.startsWith('/spots/')) return '返回场馆详情'
  if (backPath.startsWith('/admin')) return '返回运营台'
  return defaultLabel
}
