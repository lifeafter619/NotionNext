import BLOG from '@/blog.config'
import {
  generateRssContent,
  normalizeRssLocale
} from '@/lib/utils/rssFeed'

/**
 * In-memory RSS cache to avoid regenerating on every request.
 * Survives across ISR revalidations within the same serverless instance.
 */
const rssCache = new Map()
const rssInFlight = new Map()

const CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes

function isCacheFresh(cache) {
  return cache?.xml && Date.now() - cache.updatedAt < CACHE_TTL_MS
}

async function getCachedRss(locale) {
  const cache = rssCache.get(locale)
  if (isCacheFresh(cache)) return cache

  let pending = rssInFlight.get(locale)
  if (!pending) {
    pending = generateRssContent({ locale })
      .then(content => {
        if (content) {
          rssCache.set(locale, { ...content, updatedAt: Date.now() })
        }
        return rssCache.get(locale) || cache
      })
      .catch(error => {
        if (cache) return cache
        throw error
      })
      .finally(() => rssInFlight.delete(locale))
    rssInFlight.set(locale, pending)
  }

  return pending
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' })
  }

  try {
    const locale = normalizeRssLocale(req.query.locale || req.locale || BLOG.LANG)
    const cache = await getCachedRss(locale)

    if (!cache?.xml) {
      return res.status(503).json({ message: 'RSS feed not available' })
    }

    const format = req.query.format || 'rss'

    res.setHeader(
      'Cache-Control',
      'public, s-maxage=600, stale-while-revalidate=3600'
    )

    if (format === 'atom') {
      res.setHeader('Content-Type', 'application/atom+xml; charset=utf-8')
      return res.status(200).send(cache.atomXml)
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      return res.status(200).send(cache.json)
    }

    // Default: RSS 2.0
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    return res.status(200).send(cache.xml)
  } catch (error) {
    console.error('[RSS API] Error generating feed:', error)
    return res.status(500).json({ message: 'Failed to generate RSS feed' })
  }
}
