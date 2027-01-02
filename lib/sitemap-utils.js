const isAbsoluteHttpUrl = value =>
  typeof value === 'string' && /^(https?:\/\/|\/\/[^/])/i.test(value.trim())

const WINDOWS_INVALID_PATH_CHARS = /[<>:"/\\|?*%\u0000-\u001f]/g

export function encodeStaticRouteSegment(value) {
  let segment = String(value || '').replace(WINDOWS_INVALID_PATH_CHARS, char =>
    char === '*' ? '%2A' : encodeURIComponent(char)
  )
  segment = segment.replace(/[ .]+$/g, suffix =>
    [...suffix]
      .map(char => (char === '.' ? '%2E' : encodeURIComponent(char)))
      .join('')
  )
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment)) {
    segment = `%${segment.charCodeAt(0).toString(16)}${segment.slice(1)}`
  }
  return segment
}

export function decodeStaticRouteSegment(value) {
  const segment = String(value || '')
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function encodeStaticRoutePathname(pathname) {
  return String(pathname || '')
    .split('/')
    .map(segment => encodeURIComponent(encodeStaticRouteSegment(segment)))
    .join('/')
}

export function encodeStaticRouteHref(href) {
  if (typeof href === 'object' && href && typeof href.pathname === 'string') {
    return { ...href, pathname: encodeStaticRouteHref(href.pathname) }
  }
  if (typeof href !== 'string' || href.startsWith('#')) return href

  const originMatch = href.match(/^((?:https?:)?\/\/[^/?#]+)/i)
  const origin = originMatch?.[1] || ''
  const remaining = href.slice(origin.length)
  const suffixIndex = remaining.search(/[?#]/)
  const pathname = suffixIndex < 0 ? remaining : remaining.slice(0, suffixIndex)
  const suffix = suffixIndex < 0 ? '' : remaining.slice(suffixIndex)
  if (!pathname) return href

  const encodedPathname = pathname
    .split('/')
    .map(segment => {
      if (!segment || segment === '.' || segment === '..') return segment
      return encodeURIComponent(
        encodeStaticRouteSegment(decodeStaticRouteSegment(segment))
      )
    })
    .join('/')
  return `${origin}${encodedPathname}${suffix}`
}

export const normalizeSitemapBaseUrl = link => {
  if (typeof link !== 'string') return ''
  return link.trim().replace(/\/+$/, '')
}

export const normalizeSitemapLocale = locale => {
  if (!locale) return ''
  const value = String(locale).trim()
  if (!value) return ''
  return value.startsWith('/') ? value : `/${value}`
}

export const toSitemapDateString = (
  dateInput,
  fallbackDate = new Date().toISOString().split('T')[0]
) => {
  const date = new Date(dateInput)
  if (Number.isNaN(date.getTime())) {
    return fallbackDate
  }
  return date.toISOString().split('T')[0]
}

export const buildSitemapLoc = ({ baseUrl, locale = '', slug } = {}) => {
  const normalizedBaseUrl = normalizeSitemapBaseUrl(baseUrl)
  if (!normalizedBaseUrl) return null

  const normalizedLocale = normalizeSitemapLocale(locale)

  if (slug === undefined || slug === null || slug === '') {
    return `${normalizedBaseUrl}${normalizedLocale}`
  }

  const rawSlug = String(slug).trim()
  if (!rawSlug || rawSlug === '#') {
    return null
  }

  if (isAbsoluteHttpUrl(rawSlug)) {
    try {
      const targetUrl = new URL(rawSlug, normalizedBaseUrl)
      const siteUrl = new URL(normalizedBaseUrl)

      // sitemap 仅收录本站链接，避免外链混入
      if (targetUrl.hostname !== siteUrl.hostname) {
        return null
      }

      // 过滤指向首页的纯锚点 URL（如 https://example.com/#team）
      if (
        targetUrl.hash &&
        (targetUrl.pathname === '/' || targetUrl.pathname === '')
      ) {
        return null
      }

      targetUrl.hash = ''
      return targetUrl.toString().replace(/\/+$/, '')
    } catch (error) {
      return null
    }
  }

  const normalizedSlug = rawSlug.replace(/^\/+/, '')
  if (!normalizedSlug) {
    return `${normalizedBaseUrl}${normalizedLocale}`
  }
  if (normalizedSlug.startsWith('#')) {
    return null
  }

  const slugWithoutHash = normalizedSlug.split('#')[0].replace(/\/+$/, '')
  if (!slugWithoutHash) {
    return null
  }

  const safeSlug =
    process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true'
      ? encodeStaticRoutePathname(slugWithoutHash)
      : slugWithoutHash
  return `${normalizedBaseUrl}${normalizedLocale}/${safeSlug}`
}

export const normalizeSiteUrl = normalizeSitemapBaseUrl

export const createSiteUrl = (baseUrl, slug) =>
  buildSitemapLoc({ baseUrl, slug })
