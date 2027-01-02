import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { resolvePostProps } from '@/lib/db/SiteDataApi'
import { getPageContentText } from '@/lib/db/notion/getPageContentText'
import { compileStaticArticleProps } from '@/lib/server/renderNotionArticleHtml'
import { buildSitemapLoc, normalizeSitemapBaseUrl } from '@/lib/sitemap-utils'
import {
  buildArticleMarkdown,
  htmlToMarkdownLite
} from '@/lib/utils/articleToMarkdown'

function parseSlugSegments(rawSlug) {
  const cleaned = String(rawSlug || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
  if (!cleaned || cleaned.length > 300) return null
  const segments = cleaned.split('/').filter(Boolean)
  if (segments.length === 0) return null
  return {
    prefix: segments[0],
    slug: segments[1],
    suffix: segments.slice(2)
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).send('Method Not Allowed')
  }

  const rawSlug = Array.isArray(req.query?.slug)
    ? req.query.slug[0]
    : req.query?.slug
  const parsed = parseSlugSegments(rawSlug)
  if (!parsed) {
    return res.status(400).send('Missing or invalid slug parameter')
  }

  const locale =
    (Array.isArray(req.query?.locale) ? req.query.locale[0] : req.query?.locale) ||
    req.locale ||
    BLOG.LANG

  try {
    const resolved = await resolvePostProps({
      prefix: parsed.prefix,
      slug: parsed.slug,
      suffix: parsed.suffix,
      locale,
      from: 'markdown-api',
      metadataOnly: req.method === 'HEAD'
    })

    const post = resolved?.post
    if (!post) {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
      return res.status(404).send('Article not found')
    }

    if (
      !['Post', 'Page'].includes(post.type) ||
      (post.status && !['Published', 'Invisible'].includes(post.status))
    ) {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
      return res.status(404).send('Article not found')
    }

    // 加密文章不公开导出 Markdown
    if (post.password) {
      res.setHeader('Cache-Control', 'private, no-store, max-age=0')
      return res.status(403).send('Protected article cannot be exported')
    }

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
    res.setHeader(
      'Cache-Control',
      'public, s-maxage=3600, stale-while-revalidate=86400'
    )
    res.setHeader('X-Robots-Tag', 'noindex, follow')
    if (req.method === 'HEAD') {
      return res.status(200).end()
    }

    const compiled = compileStaticArticleProps(resolved)
    const compiledPost = compiled?.post || post

    let bodyMarkdown = ''
    if (compiledPost.articleHtml) {
      bodyMarkdown = htmlToMarkdownLite(compiledPost.articleHtml)
    } else if (post.blockMap) {
      bodyMarkdown = getPageContentText(post, post.blockMap) || ''
    }

    const baseUrl = normalizeSitemapBaseUrl(
      siteConfig('LINK', resolved?.siteInfo?.link || BLOG.LINK, resolved?.NOTION_CONFIG)
    )
    const cleanSlug = String(post.slug || '').replace(/^\/+/, '')
    const normalizedLocale = String(locale || BLOG.LANG).trim()
    const hasLocalePrefix =
      normalizedLocale &&
      (cleanSlug === normalizedLocale ||
        cleanSlug.startsWith(`${normalizedLocale}/`))
    const localizedSlug =
      normalizedLocale !== BLOG.LANG && cleanSlug && !hasLocalePrefix
        ? `${encodeURIComponent(normalizedLocale)}/${cleanSlug}`
        : cleanSlug
    const pageUrl =
      buildSitemapLoc({ baseUrl, slug: localizedSlug }) ||
      (baseUrl ? `${baseUrl}/${localizedSlug}` : '')

    const markdown = buildArticleMarkdown({
      title: Array.isArray(post.title) ? post.title.join(' ') : post.title,
      url: pageUrl,
      summary: post.summary,
      category: post.category,
      tags: Array.isArray(post.tags)
        ? post.tags
        : Array.isArray(post.tagItems)
          ? post.tagItems.map(item => item?.name).filter(Boolean)
          : [],
      publishDay: post.publishDay,
      lastEditedDay: post.lastEditedDay,
      bodyMarkdown
    })

    return res.status(200).send(markdown)
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).send('Markdown export temporarily unavailable')
  }
}
