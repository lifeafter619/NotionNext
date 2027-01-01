import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import notionAPI from '@/lib/db/notion/getNotionAPI'
import { isNotionHostedAssetSource } from '@/lib/notionAssetUrl'

const MAX_REDIRECTS = 3
const SIGNED_URL_CACHE_TTL_MS = 15 * 60 * 1000
const SIGNED_URL_CACHE_MAX_ENTRIES = 200
const signedUrlCache = new Map()
export const config = {
  api: {
    responseLimit: false
  }
}

function createReadableStream(reader) {
  return new Readable({
    read() {
      reader
        .read()
        .then(({ done, value }) => {
          if (done) {
            this.push(null)
          } else {
            this.push(Buffer.from(value))
          }
        })
        .catch(error => {
          this.destroy(error)
        })
    },
    // 客户端中断（视频拖动进度条会产生大量随即中止的 Range 请求）时，
    // 必须取消上游 reader，否则连接会一直挂到上游传输完毕。
    destroy(error, callback) {
      Promise.resolve(reader.cancel())
        .catch(() => {})
        .then(() => callback(error))
    }
  })
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const id = getSingleQueryValue(req.query.id)
  const source = getSingleQueryValue(req.query.source)
  const filename = getSingleQueryValue(req.query.filename)

  if (!id || !source) {
    return res.status(400).json({ error: 'Missing id or source parameter' })
  }

  if (id.invalid || source.invalid || filename?.invalid) {
    return res.status(400).json({ error: 'Invalid query parameter' })
  }

  try {
    const normalizedSource = normalizeNotionFileSource(source.value)
    if (!isRefreshableNotionFileSource(normalizedSource)) {
      return res.status(400).json({ error: 'Unsupported source parameter' })
    }

    const signedUrl = await getFreshSignedUrl(id.value, normalizedSource)
    const targetUrl = new URL(signedUrl)
    const validation = validateAllowedFileUrl(targetUrl)
    if (!validation.ok) {
      return res
        .status(validation.error === 'Domain not allowed' ? 403 : 400)
        .json({ error: validation.error })
    }

    const isHeadRequest = req.method === 'HEAD'
    const upstreamHeaders = getUpstreamFileHeaders(req.headers)
    // Notion's signed endpoint may reject HEAD. Probe one byte with GET and
    // synthesize a normal HEAD response, matching the Worker behavior.
    if (isHeadRequest) upstreamHeaders.Range = 'bytes=0-0'

    const response = await fetchAllowedFile(targetUrl, upstreamHeaders)
    if (!response.ok) {
      return res
        .status(response.status)
        .json({ error: `Upstream error: ${response.statusText}` })
    }

    const contentType =
      response.headers.get('content-type') || 'application/octet-stream'
    const contentRange = response.headers.get('content-range')
    const contentLength = isHeadRequest
      ? getTotalContentLength(contentRange) ||
        response.headers.get('content-length')
      : response.headers.get('content-length')
    const finalFilename = normalizeFilename(
      filename?.value,
      inferFilename(normalizedSource) || inferFilename(signedUrl) || 'download'
    )

    res.status(isHeadRequest ? 200 : response.status)
    res.setHeader('Content-Type', contentType)
    if (contentLength) res.setHeader('Content-Length', contentLength)
    copyResponseHeader(response.headers, res, 'Accept-Ranges')
    if (!isHeadRequest) {
      copyResponseHeader(response.headers, res, 'Content-Range')
    }
    copyResponseHeader(response.headers, res, 'ETag')
    copyResponseHeader(response.headers, res, 'Last-Modified')
    res.setHeader('Content-Disposition', getContentDisposition(finalFilename))
    res.setHeader('Cache-Control', 'private, no-store, max-age=0')

    if (isHeadRequest) {
      if (response.body) {
        await response.body.cancel().catch(() => {})
      }
      return res.end()
    }

    if (response.body) {
      await pipeline(createReadableStream(response.body.getReader()), res)
    } else {
      res.end()
    }
  } catch (error) {
    if (res.headersSent || res.destroyed || res.writableEnded) {
      console.error('[notion-file] download stream failed:', error)
      if (!res.destroyed && typeof res.destroy === 'function') {
        res.destroy(error)
      }
      return
    }
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message })
    }
    console.error('[notion-file] download failed:', error)
    return res.status(500).json({ error: 'Failed to download file' })
  }
}

async function getFreshSignedUrl(blockId, source) {
  const useCache = process.env.NODE_ENV !== 'test'
  const cacheKey = `${blockId}::${source}`
  if (useCache) {
    const cached = signedUrlCache.get(cacheKey)
    if (cached && Date.now() < cached.expiresAt) {
      return cached.url
    }
    if (cached) signedUrlCache.delete(cacheKey)
  }

  const { signedUrls } = await notionAPI.getSignedFileUrls([
    {
      permissionRecord: {
        table: 'block',
        id: blockId
      },
      url: source
    }
  ])

  const signedUrl = signedUrls?.[0]
  if (!signedUrl || typeof signedUrl !== 'string') {
    const error = new Error('Unable to refresh file URL')
    error.statusCode = 502
    throw error
  }

  if (useCache) {
    if (signedUrlCache.size >= SIGNED_URL_CACHE_MAX_ENTRIES) {
      const oldestKey = signedUrlCache.keys().next().value
      if (oldestKey) signedUrlCache.delete(oldestKey)
    }
    signedUrlCache.set(cacheKey, {
      url: signedUrl,
      expiresAt: Date.now() + SIGNED_URL_CACHE_TTL_MS
    })
  }

  return signedUrl
}

async function fetchAllowedFile(initialUrl, headers = {}) {
  let currentUrl = initialUrl

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    const response = await fetch(currentUrl.toString(), {
      redirect: 'manual',
      headers
    })

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return response
    }

    const location = response.headers.get('location')
    if (!location) return response

    const nextUrl = new URL(location, currentUrl)
    const validation = validateAllowedFileUrl(nextUrl)
    if (!validation.ok) {
      const error = new Error(validation.error)
      error.statusCode = validation.error === 'Domain not allowed' ? 403 : 400
      throw error
    }
    currentUrl = nextUrl
  }

  const error = new Error('Too many redirects')
  error.statusCode = 400
  throw error
}

function getUpstreamFileHeaders(requestHeaders = {}) {
  const headers = {}
  const range = requestHeaders.range
  const ifRange = requestHeaders['if-range']
  if (typeof range === 'string' && range) headers.Range = range
  if (typeof ifRange === 'string' && ifRange) headers['If-Range'] = ifRange
  return headers
}

function copyResponseHeader(sourceHeaders, res, name) {
  const value = sourceHeaders.get(name)
  if (value) res.setHeader(name, value)
}

function getTotalContentLength(contentRange) {
  return contentRange?.match(/\/([0-9]+)$/)?.[1] || null
}

function getSingleQueryValue(value) {
  if (value == null) return null
  if (Array.isArray(value)) return { invalid: true }
  if (typeof value !== 'string') return { invalid: true }

  const trimmed = value.trim()
  return trimmed ? { value: trimmed } : null
}

export function normalizeNotionFileSource(source) {
  if (typeof source !== 'string') return ''

  try {
    const url = new URL(source)
    const hostname = url.hostname.toLowerCase()
    if (
      (hostname === 'notion.so' || hostname === 'www.notion.so') &&
      url.pathname.startsWith('/signed/')
    ) {
      const encodedSource = url.pathname.slice('/signed/'.length)
      return decodeURIComponent(encodedSource)
    }
  } catch {
    // Non-URL attachment sources are valid and handled below.
  }

  return source
}

function isRefreshableNotionFileSource(source) {
  if (source.startsWith('attachment:')) return true

  try {
    const url = new URL(source)
    return validateAllowedFileUrl(url).ok
  } catch {
    return false
  }
}

function validateAllowedFileUrl(targetUrl) {
  if (targetUrl.protocol !== 'https:') {
    return { ok: false, error: 'Protocol not allowed' }
  }

  if (!isNotionHostedAssetSource(targetUrl.toString())) {
    return { ok: false, error: 'Domain not allowed' }
  }
  return { ok: true }
}

function inferFilename(source) {
  if (!source || typeof source !== 'string') return ''

  if (source.startsWith('attachment:')) {
    const parts = source.split(':')
    return parts.slice(2).join(':') || ''
  }

  try {
    const url = new URL(source)
    return decodeURIComponent(
      url.pathname.split('/').filter(Boolean).pop() || ''
    )
  } catch {
    return ''
  }
}

function normalizeFilename(filename, fallback) {
  const value = (filename || fallback || 'download')
    .replace(/[\r\n"]/g, '')
    .replace(/[\\/]/g, '_')
    .trim()

  return value || 'download'
}

function getContentDisposition(filename) {
  const asciiName = filename.replace(/[^\x20-\x7e]/g, '_')
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}
