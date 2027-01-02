const MAX_PREFETCHED_ROUTES = 120
const prefetchedRoutes = new Set()

export function shouldSkipPrefetch() {
  if (typeof window === 'undefined') return true
  const connection =
    navigator.connection ||
    navigator.mozConnection ||
    navigator.webkitConnection
  if (connection) {
    if (connection.saveData) return true
    if (String(connection.effectiveType || '').includes('2g')) return true
  }
  return false
}

export function normalizePrefetchHref(href) {
  if (!href) return null
  if (typeof href === 'string') {
    const trimmed = href.trim()
    if (!trimmed || trimmed.startsWith('#')) return null
    if (/^(https?:|mailto:|tel:|sms:|javascript:|data:|vbscript:)/i.test(trimmed)) {
      return null
    }
    return trimmed.split('#')[0] || '/'
  }
  if (typeof href === 'object' && typeof href.pathname === 'string') {
    const pathname = href.pathname.trim()
    if (!pathname || pathname.startsWith('#')) return null
    const params = new URLSearchParams()
    if (href.query && typeof href.query === 'object') {
      Object.entries(href.query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params.set(key, String(value))
        }
      })
    }
    const search = params.toString()
    return search ? `${pathname}?${search}` : pathname
  }
  return null
}

/**
 * 意图驱动的路由预取：
 * - 自动跳过省流模式（Save-Data）与 2g 弱网；
 * - 跳过当前页、外链与纯锚点；
 * - 会话内去重（有上限防内存增长）。
 */
export function prefetchRoute(router, href) {
  if (!router || typeof router.prefetch !== 'function') return false
  if (shouldSkipPrefetch()) return false

  const target = normalizePrefetchHref(href)
  if (!target) return false

  const currentPath =
    typeof router.asPath === 'string' ? router.asPath.split('#')[0] : ''
  if (currentPath && target === currentPath) return false

  if (prefetchedRoutes.has(target)) return false
  if (prefetchedRoutes.size >= MAX_PREFETCHED_ROUTES) {
    const firstKey = prefetchedRoutes.values().next().value
    if (firstKey !== undefined) {
      prefetchedRoutes.delete(firstKey)
    }
  }
  prefetchedRoutes.add(target)

  try {
    const result = router.prefetch(target)
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        prefetchedRoutes.delete(target)
      })
    }
    return true
  } catch {
    prefetchedRoutes.delete(target)
    return false
  }
}

export const __routePrefetchTestHooks = {
  reset() {
    prefetchedRoutes.clear()
  },
  size() {
    return prefetchedRoutes.size
  }
}
