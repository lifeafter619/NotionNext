import BLOG from '@/blog.config'
import { generateRssContent, getRssLocales } from '@/lib/utils/rssFeed'

const RSS_FORMATS = {
  xml: ['xml', 'application/rss+xml; charset=utf-8'],
  atom: ['atomXml', 'application/atom+xml; charset=utf-8'],
  json: ['json', 'application/json; charset=utf-8']
}

export function getLocalizedRssParams() {
  const localizedLocales = getRssLocales()
    .filter(locale => locale !== BLOG.LANG)
    .map(prefix => ({ prefix }))

  return localizedLocales.length > 0
    ? localizedLocales
    : [{ prefix: BLOG.LANG }]
}

export async function getRssResponse(format, locale = BLOG.LANG) {
  const [contentKey, contentType] = RSS_FORMATS[format] || RSS_FORMATS.xml
  try {
    const content = await generateRssContent({ locale })
    const body = content?.[contentKey]
    if (!body) {
      return new Response(JSON.stringify({ message: 'RSS feed not available' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      })
    }

    return new Response(body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600'
      }
    })
  } catch (error) {
    console.error('[RSS route] Error generating feed:', error)
    return new Response(JSON.stringify({ message: 'Failed to generate RSS feed' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    })
  }
}
