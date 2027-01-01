import { NextRequest, NextResponse } from 'next/server'
import { checkStrIsNotionId, getLastPartOfUrl } from '@/lib/utils'
import { idToUuid } from 'notion-utils'
import BLOG from './blog.config'

/**
 * 轻量边缘代理：公共页面 CDN 缓存头、临时参数 noindex 与可选 UUID 重定向。
 */
export const config = {
  matcher: ['/((?!.*\\..*|_next).*)', '/']
}

// 浏览器与未知代理：只允许 5 分钟
const PUBLIC_PAGE_CACHE_CONTROL =
  'public, max-age=300, stale-while-revalidate=86400'
// Vercel 边缘：每次部署自动失效，可安全缓存 24 小时；该头被 Vercel 消费，不会下发
const VERCEL_CDN_CACHE_CONTROL =
  'public, s-maxage=86400, stale-while-revalidate=604800'
// 第三方边缘 CDN（如香港 CDN / RFC 9213 CDN-Cache-Control）与 Cloudflare 边缘：
// 感知不到 Vercel 的重新部署，HTML 缓存过久会继续引用旧构建的 /_next/static/<buildId>/ 资源，
// 因此设为 5 分钟强缓存 + 24 小时 stale-while-revalidate，兼顾回源命中率与部署时效。
const CLOUDFLARE_CDN_CACHE_CONTROL =
  'public, s-maxage=300, stale-while-revalidate=86400'
const GENERIC_CDN_CACHE_CONTROL =
  'public, s-maxage=300, stale-while-revalidate=86400'

const NON_PUBLIC_PAGE_ROOTS = new Set(['api', 'trpc', '_next'])

let redirectJsonPromise: Promise<Record<string, string>> | null = null

function getRouteRoot(pathname: string) {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) return ''
  const firstSegment = segments[0] || ''
  if (NON_PUBLIC_PAGE_ROOTS.has(firstSegment)) return firstSegment
  return segments[1] || firstSegment
}

function shouldCachePublicPage(req: NextRequest) {
  const method = req.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') return false

  if (NON_PUBLIC_PAGE_ROOTS.has(getRouteRoot(req.nextUrl.pathname)))
    return false

  if (req.headers.get('authorization')) return false

  const cookie = req.headers.get('cookie') || ''
  return (
    !cookie.includes('__prerender_bypass') &&
    !cookie.includes('__next_preview_data')
  )
}

function withPublicPageCache(req: NextRequest, response: NextResponse) {
  if (
    req.nextUrl.searchParams.has('theme') ||
    req.nextUrl.searchParams.has('keyword')
  ) {
    response.headers.set('X-Robots-Tag', 'noindex, follow')
  }

  if (shouldCachePublicPage(req)) {
    response.headers.set('Cache-Control', PUBLIC_PAGE_CACHE_CONTROL)
    response.headers.set('Vercel-CDN-Cache-Control', VERCEL_CDN_CACHE_CONTROL)
    response.headers.set(
      'Cloudflare-CDN-Cache-Control',
      CLOUDFLARE_CDN_CACHE_CONTROL
    )
    response.headers.set('CDN-Cache-Control', GENERIC_CDN_CACHE_CONTROL)
  }
  return response
}

const getUuidRedirect = async (req: NextRequest) => {
  const enabled =
    BLOG.UUID_REDIRECT === true ||
    ['true', '1', 'yes', 'on'].includes(
      String(BLOG.UUID_REDIRECT).trim().toLowerCase()
    )
  if (!enabled) return null

  let lastPart = getLastPartOfUrl(req.nextUrl.pathname) as string
  if (!lastPart || !checkStrIsNotionId(lastPart)) return null
  lastPart = idToUuid(lastPart)

  if (!redirectJsonPromise) {
    redirectJsonPromise = fetch(`${req.nextUrl.origin}/redirect.json`)
      .then(async response => {
        if (!response.ok) throw new Error(`redirect.json: ${response.status}`)
        return (await response.json()) as Record<string, string>
      })
      .catch(error => {
        redirectJsonPromise = null
        console.error('Error fetching static redirect map:', error)
        return {}
      })
  }

  const redirectJson = await redirectJsonPromise
  if (!redirectJson[lastPart]) return null

  const redirectToUrl = req.nextUrl.clone()
  redirectToUrl.pathname = '/' + redirectJson[lastPart]
  return NextResponse.redirect(redirectToUrl, 308)
}

export default async function proxy(req: NextRequest) {
  const redirect = await getUuidRedirect(req)
  if (redirect) return redirect
  return withPublicPageCache(req, NextResponse.next())
}
