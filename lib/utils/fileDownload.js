const FILE_PROXY_PROBE_TIMEOUT_MS = 3500
const PROBE_CACHE_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 100
const PREPARE_CONCURRENCY = 2

const probeResultCache = new Map()
const inFlightProbes = new Map()
const warmedFallbacks = new Set()

function readCachedProbe(proxyHref) {
  const entry = probeResultCache.get(proxyHref)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    probeResultCache.delete(proxyHref)
    return null
  }
  return entry.status
}

function writeCachedProbe(proxyHref, status) {
  if (probeResultCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = probeResultCache.keys().next().value
    if (oldestKey) probeResultCache.delete(oldestKey)
  }
  probeResultCache.set(proxyHref, {
    status,
    expiresAt: Date.now() + PROBE_CACHE_TTL_MS
  })
}

/**
 * 预探测 Worker 直链是否可用，若不可用则顺带预热兜底 /api/notion-file 的签名 URL 缓存。
 */
export function warmNotionFileProxy(proxyHref, fallbackHref) {
  if (!proxyHref || typeof fetch !== 'function') return Promise.resolve('fallback')

  const cached = readCachedProbe(proxyHref)
  if (cached) return Promise.resolve(cached)

  const existing = inFlightProbes.get(proxyHref)
  if (existing) return existing

  const promise = (async () => {
    const controller = new AbortController()
    const timeout = setTimeout(
      () => controller.abort(),
      FILE_PROXY_PROBE_TIMEOUT_MS
    )
    try {
      const response = await fetch(proxyHref, {
        method: 'HEAD',
        signal: controller.signal
      })
      const status = response.ok ? 'ok' : 'fallback'
      writeCachedProbe(proxyHref, status)
      if (status === 'fallback' && fallbackHref && !warmedFallbacks.has(fallbackHref)) {
        warmedFallbacks.add(fallbackHref)
        void fetch(fallbackHref, { method: 'HEAD' }).catch(() => {})
      }
      return status
    } catch {
      writeCachedProbe(proxyHref, 'fallback')
      if (fallbackHref && !warmedFallbacks.has(fallbackHref)) {
        warmedFallbacks.add(fallbackHref)
        void fetch(fallbackHref, { method: 'HEAD' }).catch(() => {})
      }
      return 'fallback'
    } finally {
      clearTimeout(timeout)
      inFlightProbes.delete(proxyHref)
    }
  })()

  inFlightProbes.set(proxyHref, promise)
  return promise
}

/**
 * 进入文章后在空闲时段批量预热页面内全部直链文件：
 * 提前完成可用性探测并把 href 切到最优直链，访客真正点击时 0ms 直接拉起下载。
 */
export function prepareArticleFileLinks(rootElement) {
  if (!rootElement || typeof rootElement.querySelectorAll !== 'function') {
    return () => {}
  }

  const links = Array.from(
    rootElement.querySelectorAll('a.notion-file-link[data-notion-file-fallback]')
  )
  if (links.length === 0) return () => {}

  let cancelled = false
  let cursor = 0

  const runNext = async () => {
    while (!cancelled && cursor < links.length) {
      const link = links[cursor++]
      if (link.getAttribute('data-notion-file-ready')) continue

      const proxyHref =
        link.getAttribute('data-notion-file-proxy') || link.getAttribute('href')
      const fallbackHref = link.getAttribute('data-notion-file-fallback')
      if (!proxyHref) continue

      link.setAttribute('data-notion-file-proxy', proxyHref)
      const status = await warmNotionFileProxy(proxyHref, fallbackHref)
      if (cancelled) return

      if (status === 'ok' || !fallbackHref) {
        link.setAttribute('href', proxyHref)
        link.setAttribute('data-notion-file-ready', 'proxy')
      } else {
        link.setAttribute('href', fallbackHref)
        link.setAttribute('data-notion-file-ready', 'fallback')
      }
    }
  }

  const workerCount = Math.min(PREPARE_CONCURRENCY, links.length)
  for (let i = 0; i < workerCount; i++) {
    void runNext()
  }

  return () => {
    cancelled = true
  }
}

/**
 * 触发站内直链下载：
 * - 若已预热就绪，0ms 直接跳转最优直链；
 * - 否则复用进行中的探测，并设置 aria-busy 防止重复点击。
 */
export async function triggerNotionFileDownload({
  proxyHref,
  fallbackHref,
  element
}) {
  if (!proxyHref) {
    if (fallbackHref) window.location.assign(fallbackHref)
    return
  }

  if (element?.getAttribute?.('aria-busy') === 'true') return

  const cached = readCachedProbe(proxyHref)
  if (cached === 'ok') {
    window.location.assign(proxyHref)
    return
  }
  if (cached === 'fallback' && fallbackHref) {
    window.location.assign(fallbackHref)
    return
  }

  element?.setAttribute?.('aria-busy', 'true')
  try {
    const status = await warmNotionFileProxy(proxyHref, fallbackHref)
    const finalHref = status === 'ok' || !fallbackHref ? proxyHref : fallbackHref
    element?.setAttribute?.('href', finalHref)
    element?.setAttribute?.(
      'data-notion-file-ready',
      status === 'ok' || !fallbackHref ? 'proxy' : 'fallback'
    )
    window.location.assign(finalHref)
  } finally {
    element?.removeAttribute?.('aria-busy')
  }
}
