const NOTION_ORIGIN = 'https://www.notion.so'
const WALINE_EMOJI_ORIGIN = 'https://unpkg.com'
const PROXY_VERSION = 'v12'

// 图床直读路由前缀：/f/<key> 直接返回 R2 桶中手动上传的对象
const R2_FILE_ROUTE_PREFIX = '/f/'

// 防盗链白名单：只允许这些域名引用图床资源。命中规则：
// - 请求无 Referer（站点设了 no-referrer、或用户直接打开图片链接）→ 放行；
// - 请求的 Referer 主机等于白名单域名，或是其子域名 → 放行；
// - 其余一律 403。
// NotionNext 默认把图片请求设为 referrerPolicy: 'no-referrer'，因此本站请求
// 永远不带 Referer，会落在「无 Referer → 放行」分支，无需改动站点代码。
// 可通过环境变量 ALLOWED_DOMAINS（逗号分隔）覆盖/扩展；未设置时使用下面的默认值。
const DEFAULT_ALLOWED_DOMAINS = [
  '619.pp.ua',
  '66619.pp.ua',
  '66619.eu.org',
  '619-project.eu.org',
  // 微信/QQ 分享外链会先经其跳转确认页（weixin110.qq.com / c.pc.qq.com），
  // 随后浏览器带着该页的 Referer 访问目标链接，必须放行 qq.com 全系子域，
  // 否则微信里点开直链一律 403。
  'qq.com',
  'localhost',
  '127.0.0.1'
]

// Notion uploaded assets have stable, ID-based URLs. Cache immutable assets
// for 1 year in both browsers and edge so repeat visitors pay 0 network RTT.
const IMMUTABLE_EDGE_TTL = 60 * 60 * 24 * 365
const IMMUTABLE_BROWSER_TTL = 60 * 60 * 24 * 365
const MUTABLE_EDGE_TTL = 60 * 60 * 24 * 30
const MUTABLE_BROWSER_TTL = 60 * 60 * 24

// Cap what a single asset may occupy in the R2 persistence layer so a few
// large videos cannot exhaust the free 10 GB storage tier. Range-streamed
// video bypasses storage anyway; this only bounds rare full downloads.
const R2_MAX_OBJECT_BYTES = 100 * 1024 * 1024
// Chunked image/JSON responses from Notion often omit Content-Length.
// Buffer up to 15 MB asynchronously in waitUntil so they still persist in R2.
const R2_UNKNOWN_LENGTH_MAX_BYTES = 15 * 1024 * 1024

// Canonical width ladder for /image/ requests. Snapping fractional or slightly
// varying widths (e.g. 692.9896, 693, 720 -> 720) onto a compact ladder collapses
// duplicate L1/R2 entries and eliminates cold Notion origin misses.
const CANONICAL_IMAGE_WIDTHS = [
  160, 192, 240, 320, 360, 480, 640, 720, 960, 1080, 1440, 1920, 2560, 3840
]
// Query parameters that Notion's /image/ endpoint ignores completely; keeping
// them in the cache key fragments L1 and R2 across identical image bytes.
const STRIPPED_NOTION_IMAGE_PARAMS = new Set([
  't',
  'cache',
  'quality',
  'q',
  'fmt',
  'fm',
  'auto'
])

const UPSTREAM_IMAGE_TIMEOUT_MS = 15000
const UPSTREAM_FILE_TIMEOUT_MS = 30000

// A fixed format preference maximizes cache sharing between browsers. Notion
// currently returns WebP for the site's image URLs while keeping the original
// image dimensions and quality parameters intact.
const IMAGE_ACCEPT = 'image/avif,image/webp,image/*,*/*;q=0.8'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36'

// Keep the response small and preserve only headers useful to <img>, range
// handling, and browser revalidation. Cloudflare adds its own cache headers.
const FORWARDED_RESPONSE_HEADERS = [
  'accept-ranges',
  'content-encoding',
  'content-disposition',
  'content-length',
  'content-range',
  'content-type',
  'etag',
  'last-modified'
]

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Expose-Headers':
    'Accept-Ranges, Content-Disposition, Content-Length, Content-Range, Content-Type, ETag, Last-Modified',
  'Timing-Allow-Origin': '*'
}

// cf-cache-status values that mean the response body came from Cloudflare's
// cache rather than a live origin round trip.
const CACHE_HIT_STATUSES = ['HIT', 'STALE', 'UPDATING', 'REVALIDATED']

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const routeKind = getRouteKind(url.pathname)

    if (!routeKind) {
      return textResponse(request, 404, 'Not found')
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse(request, 405, 'Method not allowed', {
        Allow: 'GET, HEAD'
      })
    }

    // 防盗链：/image、/signed、/images 和 Waline emoji 路由统一校验 Referer。
    // 本站图片请求不带 Referer（no-referrer），故直接放行；第三方站点把图嵌到
    // 自己页面时，Referer 会是其自身域名，被白名单拒绝。
    // /f/ 是分享下载用途的图床直读路由，跳过校验：微信/QQ 等跳转确认页会带着
    // 自身 Referer 访问目标链接，下载分享链接不应因此 403。
    if (routeKind !== 'r2-file' && !isRefererAllowed(request, env)) {
      return textResponse(request, 403, 'Hotlinking not allowed')
    }

    const policy = getCachePolicy(url, routeKind)
    const canonicalUrl = canonicalizeAssetUrl(url, routeKind)
    const upstreamUrl = createUpstreamUrl(canonicalUrl)
    const hasRange = request.headers.has('range')
    const isHead = request.method === 'HEAD'
    const isFileHeadProbe = routeKind === 'file' && isHead
    const isPartialRequest =
      routeKind === 'file' && (hasRange || isFileHeadProbe)

    // Both GET and HEAD (without Range) can read from L1 and R2; only full GET
    // responses write back into cache storage.
    const canReadCache = (request.method === 'GET' || isHead) && !hasRange
    const wantsStoredResponse = request.method === 'GET' && !hasRange

    // Layer 1: the per-colo Cache API — fastest, fully Worker-controlled, and
    // identical on every plan. Only validated asset responses are ever stored.
    const edgeCache = canReadCache ? getEdgeCache() : null
    const edgeCacheKey = edgeCache ? createEdgeCacheKey(canonicalUrl) : null
    if (edgeCache) {
      let cached = null
      try {
        cached = await edgeCache.match(edgeCacheKey)
      } catch (_) {}
      if (cached) {
        const headers = new Headers(cached.headers)
        const cachedKey =
          routeKind === 'r2-file'
            ? safeDecode(url.pathname.slice(R2_FILE_ROUTE_PREFIX.length))
            : ''
        const l1Disposition = resolveDownloadDisposition(
          url,
          routeKind,
          cachedKey,
          headers.get('content-disposition')
        )
        if (l1Disposition) {
          headers.set('Content-Disposition', l1Disposition)
        }
        headers.set('Cache-Control', browserCacheControl(policy))
        headers.set('X-Notion-Image-Proxy-Edge-Cache', 'HIT')
        headers.set('Server-Timing', 'cache;desc="L1-HIT"')
        if (isNotModified(request.headers, headers)) {
          if (cached.body) await cached.body.cancel()
          return new Response(null, { status: 304, headers })
        }
        if (isHead) {
          if (cached.body) await cached.body.cancel()
          return new Response(null, { status: cached.status, headers })
        }
        return new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers
        })
      }
    }

    // 图床直读路由：绕过 Notion 上游逻辑，直接读取 R2 中的上传文件。
    // 放在 L1 之后，重复请求仍由本机房缓存直接返回。
    if (routeKind === 'r2-file') {
      return serveBucketFile(request, env, ctx, url, policy, {
        edgeCache: wantsStoredResponse ? edgeCache : null,
        edgeCacheKey: wantsStoredResponse ? edgeCacheKey : null
      })
    }

    // Layer 2: R2 persistence — global and durable. A colo that has never
    // seen an asset reads it from R2 in ~50-100ms instead of going back to
    // Notion in seconds, then repopulates its local Cache API copy.
    // Also serve Range (206 Partial Content) requests for /signed/ files from
    // R2 when already persisted so multi-thread / resumable downloads never
    // fall back to Notion S3.
    const canReadR2 = canReadCache || (routeKind === 'file' && hasRange)
    const bucket = canReadR2 ? getAssetBucket(env) : null
    const r2KeyInfo =
      bucket || policy.immutable ? await createR2KeyInfo(canonicalUrl) : null
    const r2Key = bucket ? r2KeyInfo?.key : null
    const fallbackEtag = r2KeyInfo ? `"nip-${r2KeyInfo.hash.slice(0, 16)}"` : null

    if (bucket && r2Key) {
      if (routeKind === 'file' && hasRange) {
        const rangeResponse = await tryRespondRangeFromR2(
          bucket,
          r2Key,
          request,
          policy,
          fallbackEtag,
          url,
          routeKind
        )
        if (rangeResponse) return rangeResponse
      } else if (isHead && typeof bucket.head === 'function') {
        let headObj = null
        try {
          headObj = await bucket.head(r2Key)
        } catch (_) {}
        if (headObj) {
          return respondHeadFromR2(
            headObj,
            request,
            policy,
            fallbackEtag,
            url,
            routeKind
          )
        }
      } else if (!isHead) {
        let stored = null
        try {
          stored = await bucket.get(r2Key)
        } catch (_) {}
        if (stored) {
          return respondFromR2(stored, request, policy, {
            edgeCache,
            edgeCacheKey,
            ctx,
            fallbackEtag,
            url,
            routeKind
          })
        }
      }
    }

    const upstreamHeaders = {
      Accept:
        routeKind === 'image' || routeKind === 'waline-emoji-image'
          ? IMAGE_ACCEPT
          : routeKind === 'waline-emoji-info'
            ? 'application/json'
            : '*/*',
      'User-Agent': USER_AGENT
    }
    if (routeKind === 'file') {
      copyRequestHeader(request.headers, upstreamHeaders, 'Range')
      copyRequestHeader(request.headers, upstreamHeaders, 'If-Range')
    }
    if (isFileHeadProbe) upstreamHeaders.Range = 'bytes=0-0'

    const timeoutMs =
      routeKind === 'file' ? UPSTREAM_FILE_TIMEOUT_MS : UPSTREAM_IMAGE_TIMEOUT_MS
    let upstreamResponse
    try {
      // Layer 3: fetch() subrequest caching (benefits from Tiered Cache when
      // enabled for the zone). cacheTtlByStatus overrides Notion's private/
      // no-store headers for 2xx while preventing 4xx/5xx from sticking in L3.
      const cfOptions = isPartialRequest
        ? { cacheEverything: false, cacheTtl: -1 }
        : {
            cacheEverything: true,
            cacheTtlByStatus: {
              '200-299': policy.edgeTtl,
              '400-599': 0
            }
          }
      const fetchInit = {
        // Notion's signed file endpoint rejects HEAD. Fetch one byte instead,
        // then synthesize a standards-compatible HEAD response below.
        method: isFileHeadProbe ? 'GET' : request.method,
        redirect: 'follow',
        headers: upstreamHeaders,
        cf: cfOptions
      }
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        fetchInit.signal = AbortSignal.timeout(timeoutMs)
      }
      upstreamResponse = await fetch(upstreamUrl, fetchInit)
    } catch (error) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      return proxyErrorResponse(
        request,
        isTimeout ? 504 : 502,
        getUpstreamFailureMessage(routeKind)
      )
    }

    let upstreamCacheStatus =
      upstreamResponse.headers.get('cf-cache-status') || 'UNKNOWN'
    let validation = validateUpstreamResponse(upstreamResponse, routeKind)

    // Self-heal a poisoned subrequest cache entry: if a cached response turns
    // out to be invalid (an upstream error stored before it could be vetted),
    // bypass the cache once and use the live answer instead. Real, uncached
    // upstream errors are not retried, so failures are never amplified.
    if (
      !validation.isValidAsset &&
      !isPartialRequest &&
      CACHE_HIT_STATUSES.includes(upstreamCacheStatus)
    ) {
      if (upstreamResponse.body) await upstreamResponse.body.cancel()
      try {
        const retryInit = {
          method: request.method,
          redirect: 'follow',
          headers: upstreamHeaders,
          cf: { cacheEverything: false, cacheTtl: -1 }
        }
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
          retryInit.signal = AbortSignal.timeout(timeoutMs)
        }
        upstreamResponse = await fetch(upstreamUrl, retryInit)
      } catch (error) {
        const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError'
        return proxyErrorResponse(
          request,
          isTimeout ? 504 : 502,
          getUpstreamFailureMessage(routeKind)
        )
      }
      upstreamCacheStatus = 'BYPASS-RETRY'
      validation = validateUpstreamResponse(upstreamResponse, routeKind)
    }

    // Never turn an upstream error page into a cacheable asset response.
    if (!validation.isValidAsset) {
      const status = upstreamResponse.ok ? 502 : upstreamResponse.status
      if (upstreamResponse.body) await upstreamResponse.body.cancel()
      const message = upstreamResponse.ok
        ? getInvalidUpstreamMessage(routeKind)
        : getUpstreamFailureMessage(routeKind)
      return proxyErrorResponse(request, status, message)
    }

    const headers = copyAssetHeaders(upstreamResponse.headers)
    const resolvedDisposition = resolveDownloadDisposition(
      url,
      routeKind,
      '',
      headers.get('content-disposition')
    )
    if (resolvedDisposition) {
      headers.set('Content-Disposition', resolvedDisposition)
    }
    if (!headers.has('etag') && fallbackEtag && !isPartialRequest) {
      headers.set('ETag', fallbackEtag)
    }
    headers.set('Cache-Control', browserCacheControl(policy))

    // This controls Workers Caching when it is enabled for the Worker, without
    // exposing the longer edge TTL to browsers or downstream caches.
    headers.set('Cloudflare-CDN-Cache-Control', edgeCacheControl(policy))
    if (isPartialRequest) {
      headers.set('Cache-Control', 'no-store, max-age=0')
      headers.set('Cloudflare-CDN-Cache-Control', 'no-store')
    }
    if (isFileHeadProbe) normalizeFileHeadHeaders(headers)
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('X-Notion-Image-Proxy', PROXY_VERSION)
    Object.entries(CORS_HEADERS).forEach(([name, value]) => {
      headers.set(name, value)
    })

    headers.set('X-Notion-Image-Proxy-Origin-Cache', upstreamCacheStatus)
    headers.set('Server-Timing', `cache;desc="ORIGIN-${upstreamCacheStatus}"`)

    // Honor browser validators without transferring an unchanged image again.
    // We intentionally compare against the cached upstream representation after
    // fixing Accept, so the validator always refers to the same image format.
    if (
      request.method === 'GET' &&
      !hasRange &&
      isNotModified(request.headers, headers)
    ) {
      if (upstreamResponse.body) await upstreamResponse.body.cancel()
      return new Response(null, { status: 304, headers })
    }

    // The body from fetch() may already be compressed. encodeBody: manual keeps
    // Cloudflare from applying Content-Encoding a second time while streaming;
    // unencoded formats remain eligible for normal edge compression.
    const encodeBody = headers.has('content-encoding') ? 'manual' : 'automatic'
    if (isHead && upstreamResponse.body) {
      await upstreamResponse.body.cancel()
    }

    // Store the validated response. Encoded bodies are skipped so stored bytes
    // always match their headers, and only complete 200 responses are ever
    // stored — errors and ranges never enter any cache layer.
    const storableUpstream =
      wantsStoredResponse &&
      upstreamResponse.status === 200 &&
      !isFileHeadProbe &&
      !headers.has('content-encoding') &&
      Boolean(upstreamResponse.body)

    if (storableUpstream) {
      let clientBody = upstreamResponse.body

      if (edgeCache && edgeCacheKey) {
        const [nextClientBody, cacheBody] = clientBody.tee()
        clientBody = nextClientBody
        const cachePut = edgeCache
          .put(
            edgeCacheKey,
            new Response(cacheBody, {
              status: 200,
              headers: coloCacheHeaders(headers, policy)
            })
          )
          .catch(() => {})
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(cachePut)
        }
      }

      const contentLength = Number(headers.get('content-length'))
      const hasKnownLength =
        Number.isFinite(contentLength) &&
        contentLength > 0 &&
        contentLength <= R2_MAX_OBJECT_BYTES
      const canBufferUnknownLength =
        !headers.has('content-length') && routeKind !== 'file'

      if (bucket && r2Key && (hasKnownLength || canBufferUnknownLength)) {
        const [nextClientBody, r2Body] = clientBody.tee()
        clientBody = nextClientBody
        const r2Put = hasKnownLength
          ? putInR2(bucket, r2Key, r2Body, contentLength, headers)
          : putUnknownLengthInR2(bucket, r2Key, r2Body, headers)
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(r2Put)
        }
      }

      headers.set('X-Notion-Image-Proxy-Edge-Cache', 'MISS')
      return new Response(clientBody, {
        status: 200,
        statusText: upstreamResponse.statusText,
        headers,
        encodeBody
      })
    }

    if (wantsStoredResponse) {
      headers.set('X-Notion-Image-Proxy-Edge-Cache', 'MISS')
    }

    return new Response(isHead ? null : upstreamResponse.body, {
      status: isFileHeadProbe ? 200 : upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers,
      encodeBody
    })
  }
}

function getEdgeCache() {
  try {
    return typeof caches !== 'undefined' && caches?.default
      ? caches.default
      : null
  } catch (_) {
    return null
  }
}

function getAssetBucket(env) {
  return env && env.ASSET_BUCKET ? env.ASSET_BUCKET : null
}

function snapCanonicalWidth(rawWidth) {
  const parsed = Number(rawWidth)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  const clamped = Math.min(3840, Math.max(16, Math.ceil(parsed)))
  for (const step of CANONICAL_IMAGE_WIDTHS) {
    if (clamped <= step) return String(step)
  }
  return String(CANONICAL_IMAGE_WIDTHS[CANONICAL_IMAGE_WIDTHS.length - 1])
}

/**
 * Normalize query order and collapse no-op / fractional parameters on Notion
 * /image/ URLs so L1 Cache API, R2, and upstream subrequest caches all share
 * one canonical entry per asset+width.
 */
function canonicalizeAssetUrl(url, routeKind) {
  const normalized = new URL(url.toString())
  normalized.hash = ''

  if (routeKind === 'image' && normalized.pathname.startsWith('/image/')) {
    for (const param of STRIPPED_NOTION_IMAGE_PARAMS) {
      normalized.searchParams.delete(param)
    }
    if (normalized.searchParams.has('width')) {
      const snapped = snapCanonicalWidth(normalized.searchParams.get('width'))
      if (snapped) normalized.searchParams.set('width', snapped)
      else normalized.searchParams.delete('width')
    }
  }

  if (routeKind === 'r2-file' || routeKind === 'file') {
    normalized.searchParams.delete('download')
    normalized.searchParams.delete('filename')
  }

  normalized.searchParams.sort()
  return normalized
}

function inferSignedFileFilename(url) {
  if (!url?.pathname?.startsWith('/signed/')) return ''
  const decoded = safeDecode(url.pathname.slice('/signed/'.length))
  if (!decoded) return ''

  if (decoded.startsWith('attachment:')) {
    const parts = decoded.split(':')
    return parts.slice(2).join(':') || ''
  }

  try {
    const parsed = new URL(decoded)
    return safeDecode(parsed.pathname.split('/').filter(Boolean).pop() || '')
  } catch (_) {
    return ''
  }
}

function hasCleanAttachmentDisposition(existingDisposition) {
  if (!existingDisposition) return false
  const lower = existingDisposition.toLowerCase()
  if (!lower.includes('attachment')) return false
  const hasFilenameParam =
    /filename\*\s*=\s*utf-8''[^;\s]+/i.test(existingDisposition) ||
    /filename\s*=\s*"?[^";\r\n]+"?/i.test(existingDisposition)
  if (!hasFilenameParam) return false

  const filenameMatch = existingDisposition.match(
    /filename\s*=\s*"?([^";\r\n]+)"?/i
  )
  const rawName = filenameMatch?.[1]?.trim() || ''
  if (!rawName) return true
  if (/^attachment[:_]/i.test(rawName)) return false
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\.[a-z0-9]+)?$/i.test(
      rawName
    )
  ) {
    return false
  }
  return true
}

function buildContentDisposition(rawName) {
  const cleanName =
    rawName
      .replace(/[\r\n"]/g, '')
      .replace(/[\\/]/g, '_')
      .trim() || 'download'
  const asciiName = cleanName.replace(/[^\x20-\x7e]/g, '_')
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(cleanName)}`
}

function resolveDownloadDisposition(
  url,
  routeKind,
  fallbackKey = '',
  existingDisposition = ''
) {
  if (routeKind !== 'r2-file' && routeKind !== 'file') return null
  const wantsDownload = url.searchParams.get('download')
  const explicitFilename = url.searchParams.get('filename')
  const explicitRequest =
    wantsDownload === '1' || wantsDownload === 'true' || Boolean(explicitFilename)

  if (explicitRequest) {
    const rawName =
      explicitFilename ||
      (routeKind === 'file' ? inferSignedFileFilename(url) : '') ||
      fallbackKey.split('/').filter(Boolean).pop() ||
      safeDecode(url.pathname.split('/').filter(Boolean).pop() || '') ||
      'download'
    return buildContentDisposition(rawName)
  }

  // For Notion /signed/ file downloads, preserve a clean upstream
  // Content-Disposition when present, and synthesize one from the original
  // attachment/S3 filename whenever upstream omits it or returns a mangled
  // attachment:/UUID name so browsers save the file with its real name.
  if (routeKind === 'file' && !hasCleanAttachmentDisposition(existingDisposition)) {
    const inferred = inferSignedFileFilename(url)
    if (inferred) {
      return buildContentDisposition(inferred)
    }
  }

  return null
}

// Same-normalization as the upstream URL: sorting the query collapses
// semantically identical eyeball URLs onto one Cache API entry.
function createEdgeCacheKey(canonicalUrl) {
  return new Request(canonicalUrl.toString(), { method: 'GET' })
}

// R2 keys hash the normalized path+query (host excluded, so every hostname
// bound to this Worker shares one stored copy). Hashing keeps keys well under
// the 1024-byte R2 limit no matter how long the encoded Notion URL is.
async function createR2KeyInfo(canonicalUrl) {
  const material = new TextEncoder().encode(
    canonicalUrl.pathname + canonicalUrl.search
  )
  const digest = await crypto.subtle.digest('SHA-256', material)
  const hash = [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
  return { hash, key: `v1/${hash}` }
}

function browserCacheControl(policy) {
  return policy.immutable
    ? `public, max-age=${policy.browserTtl}, immutable`
    : `public, max-age=${policy.browserTtl}`
}

function edgeCacheControl(policy) {
  return `public, max-age=${policy.edgeTtl}, stale-while-revalidate=${policy.staleWhileRevalidate}, stale-if-error=${policy.staleIfError}`
}

// The stored colo-cache copy carries s-maxage so the Cache API keeps it for
// the long edge TTL while browsers keep using browserCacheControl().
function coloCacheHeaders(headers, policy) {
  const cacheHeaders = new Headers(headers)
  cacheHeaders.set(
    'Cache-Control',
    `public, s-maxage=${policy.edgeTtl}, max-age=${policy.browserTtl}${policy.immutable ? ', immutable' : ''}`
  )
  cacheHeaders.set('X-Notion-Image-Proxy-Edge-Cache', 'MISS')
  return cacheHeaders
}

function buildForwardedHeaderSnapshot(headers) {
  const snapshot = {}
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    if (name === 'content-encoding' || name === 'content-range') continue
    const value = headers.get(name)
    if (value) snapshot[name] = value
  }
  return snapshot
}

function buildR2PutOptions(headers, explicitLength) {
  const snapshot = buildForwardedHeaderSnapshot(headers)
  if (explicitLength !== undefined) {
    snapshot['content-length'] = String(explicitLength)
  }
  return {
    httpMetadata: {
      contentType: headers.get('content-type') || undefined,
      contentDisposition: headers.get('content-disposition') || undefined
    },
    customMetadata: {
      fwd: JSON.stringify(snapshot)
    }
  }
}

function putInR2(bucket, key, body, contentLength, headers) {
  const options = buildR2PutOptions(headers, contentLength)

  // R2 needs a known body length. FixedLengthStream provides it in the
  // Workers runtime; elsewhere (tests) the stream is passed through as-is.
  if (typeof FixedLengthStream === 'function') {
    const fixed = new FixedLengthStream(contentLength)
    const pipePromise = body.pipeTo(fixed.writable).catch(() => {})
    const putPromise = bucket.put(key, fixed.readable, options).catch(() => {})
    return Promise.all([pipePromise, putPromise])
  }
  return Promise.resolve(bucket.put(key, body, options)).catch(() => {})
}

async function putUnknownLengthInR2(bucket, key, body, headers) {
  try {
    const reader = body.getReader()
    const chunks = []
    let totalBytes = 0

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      totalBytes += value.byteLength
      if (totalBytes > R2_UNKNOWN_LENGTH_MAX_BYTES) {
        await reader.cancel().catch(() => {})
        return
      }
      chunks.push(value)
    }

    if (totalBytes === 0) return

    const merged = new Uint8Array(totalBytes)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }

    await bucket.put(key, merged, buildR2PutOptions(headers, totalBytes))
  } catch (_) {}
}

function buildHeadersFromR2Meta(meta, policy, fallbackEtag) {
  const headers = new Headers()
  try {
    const forwarded = JSON.parse(meta.customMetadata?.fwd || '{}')
    for (const [name, value] of Object.entries(forwarded)) {
      if (typeof value === 'string' && value) headers.set(name, value)
    }
  } catch (_) {}
  if (!headers.has('content-type') && meta.httpMetadata?.contentType) {
    headers.set('Content-Type', meta.httpMetadata.contentType)
  }
  if (meta.size !== undefined && meta.size !== null) {
    headers.set('Content-Length', String(meta.size))
  }
  if (!headers.has('etag')) {
    const etag = meta.httpEtag || fallbackEtag
    if (etag) headers.set('ETag', etag)
  }
  headers.set('Cache-Control', browserCacheControl(policy))
  headers.set('Cloudflare-CDN-Cache-Control', edgeCacheControl(policy))
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Notion-Image-Proxy', PROXY_VERSION)
  Object.entries(CORS_HEADERS).forEach(([name, value]) => {
    headers.set(name, value)
  })
  headers.set('X-Notion-Image-Proxy-Origin-Cache', 'R2')
  headers.set('X-Notion-Image-Proxy-Edge-Cache', 'R2-HIT')
  headers.set('Server-Timing', 'cache;desc="R2-HIT"')
  return headers
}

function respondHeadFromR2(
  meta,
  request,
  policy,
  fallbackEtag,
  url,
  routeKind
) {
  const headers = buildHeadersFromR2Meta(meta, policy, fallbackEtag)
  const disposition = resolveDownloadDisposition(
    url,
    routeKind,
    '',
    headers.get('content-disposition')
  )
  if (disposition) {
    headers.set('Content-Disposition', disposition)
  }
  if (isNotModified(request.headers, headers)) {
    return new Response(null, { status: 304, headers })
  }
  return new Response(null, { status: 200, headers })
}

async function tryRespondRangeFromR2(
  bucket,
  r2Key,
  request,
  policy,
  fallbackEtag,
  url,
  routeKind
) {
  if (typeof bucket.head !== 'function') return null
  let meta = null
  try {
    meta = await bucket.head(r2Key)
  } catch (_) {}
  if (!meta) return null

  const rangeHeader = request.headers.get('range')
  const parsed = parseByteRangeHeader(rangeHeader, meta.size)
  if (parsed?.invalid) {
    return new Response(null, {
      status: 416,
      headers: {
        ...CORS_HEADERS,
        'Content-Range': `bytes */${meta.size}`
      }
    })
  }
  if (!parsed) return null

  let stored = null
  try {
    stored = await bucket.get(r2Key, {
      range: { offset: parsed.offset, length: parsed.length }
    })
  } catch (_) {}
  if (!stored || !stored.body) return null

  const headers = buildHeadersFromR2Meta(stored, policy, fallbackEtag)
  const disposition = resolveDownloadDisposition(
    url,
    routeKind,
    '',
    headers.get('content-disposition')
  )
  if (disposition) {
    headers.set('Content-Disposition', disposition)
  }
  headers.set('Accept-Ranges', 'bytes')
  headers.set('Content-Length', String(parsed.length))
  headers.set(
    'Content-Range',
    `bytes ${parsed.start}-${parsed.end}/${meta.size}`
  )
  headers.set('Cache-Control', 'no-store, max-age=0')
  headers.set('Cloudflare-CDN-Cache-Control', 'no-store')
  return new Response(request.method === 'HEAD' ? null : stored.body, {
    status: 206,
    headers
  })
}

function respondFromR2(
  stored,
  request,
  policy,
  { edgeCache, edgeCacheKey, ctx, fallbackEtag, url, routeKind }
) {
  const headers = buildHeadersFromR2Meta(stored, policy, fallbackEtag)
  const disposition = resolveDownloadDisposition(
    url,
    routeKind,
    '',
    headers.get('content-disposition')
  )
  if (disposition) {
    headers.set('Content-Disposition', disposition)
  }

  if (isNotModified(request.headers, headers)) {
    if (stored.body) {
      Promise.resolve(stored.body.cancel?.()).catch(() => {})
    }
    return new Response(null, { status: 304, headers })
  }

  let clientBody = stored.body
  // Repopulate this colo's Cache API so the next local request is an L1 hit.
  if (edgeCache && edgeCacheKey && clientBody) {
    const [nextClientBody, cacheBody] = clientBody.tee()
    clientBody = nextClientBody
    const cachePut = edgeCache
      .put(
        edgeCacheKey,
        new Response(cacheBody, {
          status: 200,
          headers: coloCacheHeaders(headers, policy)
        })
      )
      .catch(() => {})
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(cachePut)
    }
  }

  return new Response(clientBody, { status: 200, headers })
}

function parseByteRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || !Number.isFinite(totalSize) || totalSize <= 0) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) return null

  const [, startStr, endStr] = match
  let start
  let end

  if (startStr === '' && endStr === '') return null
  if (startStr === '') {
    const suffix = Number(endStr)
    if (!Number.isFinite(suffix) || suffix <= 0) return null
    start = Math.max(0, totalSize - suffix)
    end = totalSize - 1
  } else {
    start = Number(startStr)
    end = endStr === '' ? totalSize - 1 : Math.min(Number(endStr), totalSize - 1)
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return { invalid: true }
  }

  return { offset: start, length: end - start + 1, start, end }
}

// 图床直读：/f/<key> 返回 R2 桶内手动上传的对象。上传通过控制台、
// wrangler 或 S3 兼容 API 完成，本路由只读，不提供写入端点。
// 支持 HEAD 零字节元数据查询与 Range 分片流式播放（206 Partial Content）。
async function serveBucketFile(
  request,
  env,
  ctx,
  url,
  policy,
  { edgeCache, edgeCacheKey }
) {
  const bucket = getAssetBucket(env)
  if (!bucket) {
    return textResponse(request, 404, 'File storage is not configured')
  }

  const key = safeDecode(url.pathname.slice(R2_FILE_ROUTE_PREFIX.length))
  // v1/ 是缓存层的内部命名空间，不通过图床路由暴露
  if (!key || key.startsWith('v1/')) {
    return textResponse(request, 404, 'Not found')
  }

  const rangeHeader = request.headers.get('range')
  const isHead = request.method === 'HEAD'
  const downloadDisposition = resolveDownloadDisposition(url, 'r2-file', key)

  if (isHead && !rangeHeader && typeof bucket.head === 'function') {
    let headObj = null
    try {
      headObj = await bucket.head(key)
    } catch (_) {}
    if (!headObj) {
      return textResponse(request, 404, 'Not found')
    }
    const headers = buildBucketFileHeaders(headObj, key, policy)
    if (downloadDisposition) {
      headers.set('Content-Disposition', downloadDisposition)
    }
    if (isNotModified(request.headers, headers)) {
      return new Response(null, { status: 304, headers })
    }
    return new Response(null, { status: 200, headers })
  }

  let object = null
  let resolvedRange = null
  try {
    if (rangeHeader) {
      // Probe total size first if bucket.head is available so we can validate
      // and pass exact { offset, length } to R2.
      if (typeof bucket.head === 'function') {
        const meta = await bucket.head(key)
        if (!meta) return textResponse(request, 404, 'Not found')
        const parsed = parseByteRangeHeader(rangeHeader, meta.size)
        if (parsed?.invalid) {
          return new Response(null, {
            status: 416,
            headers: {
              ...CORS_HEADERS,
              'Content-Range': `bytes */${meta.size}`
            }
          })
        }
        if (parsed) {
          resolvedRange = parsed
          object = await bucket.get(key, {
            range: { offset: parsed.offset, length: parsed.length }
          })
        } else {
          object = await bucket.get(key)
        }
      } else {
        object = await bucket.get(key, { range: request.headers })
      }
    } else {
      object = await bucket.get(key)
    }
  } catch (_) {}

  if (!object || !object.body) {
    return textResponse(request, 404, 'Not found')
  }

  const headers = buildBucketFileHeaders(object, key, policy)
  if (downloadDisposition) {
    headers.set('Content-Disposition', downloadDisposition)
  }

  if (resolvedRange && object.size !== undefined && object.size !== null) {
    headers.set('Content-Length', String(resolvedRange.length))
    headers.set(
      'Content-Range',
      `bytes ${resolvedRange.start}-${resolvedRange.end}/${object.size}`
    )
    headers.set('Cache-Control', 'no-store, max-age=0')
    headers.set('Cloudflare-CDN-Cache-Control', 'no-store')
    return new Response(isHead ? null : object.body, { status: 206, headers })
  }

  if (isNotModified(request.headers, headers)) {
    Promise.resolve(object.body.cancel?.()).catch(() => {})
    return new Response(null, { status: 304, headers })
  }

  if (isHead) {
    Promise.resolve(object.body.cancel?.()).catch(() => {})
    return new Response(null, { status: 200, headers })
  }

  let clientBody = object.body
  if (edgeCache && edgeCacheKey) {
    const [nextClientBody, cacheBody] = clientBody.tee()
    clientBody = nextClientBody
    const cachePut = edgeCache
      .put(
        edgeCacheKey,
        new Response(cacheBody, {
          status: 200,
          headers: coloCacheHeaders(headers, policy)
        })
      )
      .catch(() => {})
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(cachePut)
    }
  }

  return new Response(clientBody, { status: 200, headers })
}

function buildBucketFileHeaders(object, key, policy) {
  const headers = new Headers()
  headers.set(
    'Content-Type',
    object.httpMetadata?.contentType || guessContentType(key)
  )
  headers.set('Accept-Ranges', 'bytes')
  if (object.size !== undefined && object.size !== null) {
    headers.set('Content-Length', String(object.size))
  }
  if (object.httpEtag) {
    headers.set('ETag', object.httpEtag)
  }
  if (object.httpMetadata?.contentDisposition) {
    headers.set('Content-Disposition', object.httpMetadata.contentDisposition)
  }
  headers.set('Cache-Control', browserCacheControl(policy))
  headers.set('Cloudflare-CDN-Cache-Control', edgeCacheControl(policy))
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Notion-Image-Proxy', PROXY_VERSION)
  Object.entries(CORS_HEADERS).forEach(([name, value]) => {
    headers.set(name, value)
  })
  headers.set('X-Notion-Image-Proxy-Origin-Cache', 'R2-FILE')
  headers.set('X-Notion-Image-Proxy-Edge-Cache', 'MISS')
  headers.set('Server-Timing', 'cache;desc="R2-FILE"')
  return headers
}

function guessContentType(key) {
  const extension = key.slice(key.lastIndexOf('.') + 1).toLowerCase()
  const types = {
    '7z': 'application/x-7z-compressed',
    apk: 'application/vnd.android.package-archive',
    avif: 'image/avif',
    bmp: 'image/bmp',
    csv: 'text/csv; charset=utf-8',
    dmg: 'application/x-apple-diskimage',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    exe: 'application/vnd.microsoft.portable-executable',
    gif: 'image/gif',
    gz: 'application/gzip',
    ico: 'image/x-icon',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    json: 'application/json',
    md: 'text/markdown; charset=utf-8',
    mp3: 'audio/mpeg',
    mp4: 'video/mp4',
    pdf: 'application/pdf',
    png: 'image/png',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    rar: 'application/vnd.rar',
    svg: 'image/svg+xml',
    tar: 'application/x-tar',
    txt: 'text/plain; charset=utf-8',
    wasm: 'application/wasm',
    webm: 'video/webm',
    webp: 'image/webp',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    zip: 'application/zip'
  }
  return types[extension] || 'application/octet-stream'
}

function validateUpstreamResponse(upstreamResponse, routeKind) {
  const contentType = (
    upstreamResponse.headers.get('content-type') || ''
  ).toLowerCase()
  const contentDisposition = (
    upstreamResponse.headers.get('content-disposition') || ''
  ).toLowerCase()
  const isFileResponse =
    [200, 206].includes(upstreamResponse.status) &&
    (!contentType.includes('text/html') ||
      contentDisposition.includes('attachment'))
  const isValidAsset =
    routeKind === 'waline-emoji-info'
      ? upstreamResponse.status === 200 &&
        contentType.includes('application/json')
      : routeKind === 'file'
        ? isFileResponse
        : upstreamResponse.status === 200 && contentType.startsWith('image/')

  return { isValidAsset }
}

function createUpstreamUrl(canonicalUrl) {
  const walineAsset = parseWalineEmojiProxyPath(canonicalUrl.pathname)
  if (walineAsset) {
    return new URL(
      `/@waline/emojis@${walineAsset.version}/${walineAsset.pack}/${walineAsset.filename}`,
      WALINE_EMOJI_ORIGIN
    )
  }

  const upstreamUrl = new URL(
    canonicalUrl.pathname + canonicalUrl.search,
    NOTION_ORIGIN
  )

  // Query order does not change Notion's image result. Sorting it collapses
  // semantically identical URLs onto one cache entry on every Cloudflare plan.
  upstreamUrl.searchParams.sort()
  return upstreamUrl
}

function copyRequestHeader(sourceHeaders, targetHeaders, name) {
  const value = sourceHeaders.get(name)
  if (value) targetHeaders[name] = value
}

function getCachePolicy(url, routeKind) {
  // 图床文件可能被同名覆盖：浏览器与边缘各缓存一天，覆盖后最迟
  // 一天内全网生效；ETag 让浏览器可以低成本重验证。
  if (routeKind === 'r2-file') {
    return {
      immutable: false,
      edgeTtl: 60 * 60 * 24,
      browserTtl: 60 * 60 * 24,
      staleWhileRevalidate: 60 * 60 * 24,
      staleIfError: 60 * 60 * 24 * 30
    }
  }

  const decodedPath = safeDecode(url.pathname)
  const immutable =
    routeKind === 'file' ||
    url.pathname.startsWith('/external/waline-emojis/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/icons/') ||
    decodedPath.includes('/image/attachment:') ||
    /secure\.notion-static\.com|prod-files-secure|notionusercontent\.com|file\.notion\.(?:so|com)/i.test(
      decodedPath
    )

  return {
    immutable,
    edgeTtl: immutable ? IMMUTABLE_EDGE_TTL : MUTABLE_EDGE_TTL,
    browserTtl: immutable ? IMMUTABLE_BROWSER_TTL : MUTABLE_BROWSER_TTL,
    staleWhileRevalidate: 60 * 60 * 24 * 7,
    staleIfError: 60 * 60 * 24 * 30
  }
}

function isNotModified(requestHeaders, responseHeaders) {
  const ifNoneMatch = requestHeaders.get('if-none-match')
  const etag = responseHeaders.get('etag')

  // If-None-Match takes precedence over If-Modified-Since.
  if (ifNoneMatch !== null) {
    if (!etag) return false
    if (ifNoneMatch.trim() === '*') return true

    const normalizedEtag = normalizeWeakEtag(etag)
    return ifNoneMatch
      .split(',')
      .some(value => normalizeWeakEtag(value) === normalizedEtag)
  }

  const ifModifiedSince = requestHeaders.get('if-modified-since')
  const lastModified = responseHeaders.get('last-modified')
  if (!ifModifiedSince || !lastModified) return false

  const requestedTime = Date.parse(ifModifiedSince)
  const modifiedTime = Date.parse(lastModified)
  return (
    Number.isFinite(requestedTime) &&
    Number.isFinite(modifiedTime) &&
    modifiedTime <= requestedTime
  )
}

function normalizeWeakEtag(value) {
  return value.trim().replace(/^W\//i, '')
}

function copyAssetHeaders(sourceHeaders) {
  const headers = new Headers()

  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = sourceHeaders.get(name)
    if (value) headers.set(name, value)
  }

  return headers
}

function normalizeFileHeadHeaders(headers) {
  const contentRange = headers.get('content-range')
  const totalLength = contentRange?.match(/\/([0-9]+)$/)?.[1]
  if (totalLength) headers.set('Content-Length', totalLength)
  headers.delete('Content-Range')
}

function proxyErrorResponse(request, status, message) {
  return textResponse(request, status, message, {
    'Cache-Control': 'no-store, max-age=0',
    'X-Notion-Image-Proxy': PROXY_VERSION,
    'X-Notion-Image-Proxy-Origin-Cache': 'BYPASS',
    ...CORS_HEADERS
  })
}

function textResponse(request, status, message, additionalHeaders = {}) {
  const headers = new Headers({
    'Cache-Control': 'no-store, max-age=0',
    'Content-Type': 'text/plain; charset=UTF-8',
    ...CORS_HEADERS,
    ...additionalHeaders
  })

  return new Response(request.method === 'HEAD' ? null : message, {
    status,
    headers
  })
}

/**
 * 防盗链校验。放行规则：
 * - 无 Referer：站点请求默认 referrerPolicy='no-referrer'，浏览器直接打开图片
 *   链接、或部分隐私设置剥除 Referer 的场景也在此列，一律放行；
 * - 有 Referer 且其主机名命中白名单（精确匹配或为白名单域名的子域名）放行；
 * - 否则拒绝。
 *
 * 白名单来源：环境变量 ALLOWED_DOMAINS（逗号分隔）优先；未配置时回落到
 * DEFAULT_ALLOWED_DOMAINS。未配置时仍按默认白名单校验，而非完全放开，
 * 保证线上默认即受保护。
 */
function isRefererAllowed(request, env) {
  const referer = request.headers.get('Referer')
  if (!referer) return true

  let host
  try {
    host = new URL(referer).hostname
  } catch (_) {
    return false
  }
  if (!host) return false

  const allowed = readAllowedDomains(env)
  return allowed.some(domain => host === domain || host.endsWith(`.${domain}`))
}

function readAllowedDomains(env) {
  const fromEnv = env && env.ALLOWED_DOMAINS ? String(env.ALLOWED_DOMAINS) : ''
  const parsed = fromEnv
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_DOMAINS
}

function getUpstreamFailureMessage(routeKind) {
  if (routeKind.startsWith('waline-emoji-')) {
    return 'Waline emoji request failed'
  }
  return routeKind === 'file'
    ? 'Notion file request failed'
    : 'Image request failed'
}

function getInvalidUpstreamMessage(routeKind) {
  if (routeKind === 'waline-emoji-info') {
    return 'Waline did not return emoji metadata'
  }
  if (routeKind === 'waline-emoji-image') {
    return 'Waline did not return an emoji image'
  }
  return routeKind === 'file'
    ? 'Notion did not return a file'
    : 'Notion did not return an image'
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch (_) {
    return value
  }
}

function getRouteKind(pathname) {
  const walineAsset = parseWalineEmojiProxyPath(pathname)
  if (walineAsset) {
    return walineAsset.filename === 'info.json'
      ? 'waline-emoji-info'
      : 'waline-emoji-image'
  }
  if (
    pathname.startsWith(R2_FILE_ROUTE_PREFIX) &&
    pathname.length > R2_FILE_ROUTE_PREFIX.length
  ) {
    return 'r2-file'
  }
  if (pathname.startsWith('/images/')) return 'image'
  // Notion 内置图标库（callout/按钮块图标），如 /icons/downward_blue.svg。
  // 收紧到 .svg 文件名，避免变成 notion.so 任意路径的开放代理
  if (/^\/icons\/[a-zA-Z0-9_-]+\.svg$/.test(pathname)) return 'image'
  if (
    pathname.startsWith('/image/') &&
    isAllowedWrappedNotionAsset(pathname, '/image/')
  ) {
    return 'image'
  }
  if (
    pathname.startsWith('/signed/') &&
    isAllowedWrappedNotionAsset(pathname, '/signed/')
  ) {
    return 'file'
  }
  return null
}

function parseWalineEmojiProxyPath(pathname) {
  const match = pathname.match(
    /^\/external\/waline-emojis\/(\d+\.\d+\.\d+)\/(qq|tieba|weibo|bilibili)\/(info\.json|[a-zA-Z0-9_-]+\.(?:gif|jpe?g|png|webp))$/
  )
  if (!match) return null
  return { version: match[1], pack: match[2], filename: match[3] }
}

function isAllowedWrappedNotionAsset(pathname, prefix) {
  return isNotionHostedAssetSource(safeDecode(pathname.slice(prefix.length)), 0)
}

function isNotionHostedAssetSource(source, depth) {
  if (typeof source !== 'string' || !source || depth > 2) return false
  if (source.startsWith('attachment:')) return true

  try {
    const url = new URL(source)
    if (url.protocol !== 'https:') return false

    const hostname = url.hostname.toLowerCase()
    const pathname = url.pathname

    if (isDomainOrSubdomain(hostname, 'notionusercontent.com')) return true
    if (isDomainOrSubdomain(hostname, 'secure.notion-static.com')) return true
    if (hostname === 'file.notion.so' || hostname === 'file.notion.com') {
      return true
    }
    if (
      /^prod-files-secure(?:-[a-z0-9]+)?\.s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com$/.test(
        hostname
      )
    ) {
      return true
    }

    if (/^s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com$/.test(hostname)) {
      const decodedPath = safeDecode(pathname).toLowerCase()
      return (
        decodedPath.startsWith('/secure.notion-static.com/') ||
        decodedPath.startsWith('/prod-files-secure/')
      )
    }

    if (isNotionHostname(hostname)) {
      if (pathname.startsWith('/images/')) return true

      const prefix = ['/image/', '/signed/'].find(item =>
        pathname.startsWith(item)
      )
      if (!prefix) return false

      return isNotionHostedAssetSource(
        safeDecode(pathname.slice(prefix.length)),
        depth + 1
      )
    }

    return (
      isDomainOrSubdomain(hostname, 'notion.site') &&
      pathname.startsWith('/images/page-cover/')
    )
  } catch (_) {
    return false
  }
}

function isNotionHostname(hostname) {
  return hostname === 'notion.so' || hostname.endsWith('.notion.so')
}

function isDomainOrSubdomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`)
}
