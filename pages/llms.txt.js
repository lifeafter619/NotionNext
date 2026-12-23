import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { buildSitemapLoc, normalizeSitemapBaseUrl } from '@/lib/sitemap-utils'

const MAX_POSTS_IN_LLMS_TXT = 200

function cleanSingleLine(value, maxLength = 220) {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return ''
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}

/**
 * 构建符合 llmstxt.org 规范的 GEO 站点索引文档
 */
export function buildLlmsTxt({ siteInfo, allPages, NOTION_CONFIG }) {
  const link = normalizeSitemapBaseUrl(
    siteConfig('LINK', siteInfo?.link || BLOG.LINK, NOTION_CONFIG)
  )
  const title = cleanSingleLine(
    siteInfo?.title || siteConfig('TITLE', 'NotionNext', NOTION_CONFIG),
    120
  )
  const description = cleanSingleLine(
    siteInfo?.description || siteConfig('DESCRIPTION', '', NOTION_CONFIG),
    300
  )
  const author = cleanSingleLine(
    siteConfig('AUTHOR', BLOG.AUTHOR, NOTION_CONFIG),
    80
  )
  const lang = siteConfig('LANG', BLOG.LANG, NOTION_CONFIG)

  const lines = [`# ${title}`]
  if (description) {
    lines.push('', `> ${description}`)
  }

  lines.push('', '## Site Overview')
  if (link) lines.push(`- URL: ${link}`)
  if (author) lines.push(`- Author: ${author}`)
  if (lang) lines.push(`- Language: ${lang}`)
  if (link) {
    lines.push(`- Sitemap: ${link}/sitemap.xml`)
    lines.push(`- RSS Feed: ${link}/rss/feed.xml`)
  }

  const publishedPosts = (Array.isArray(allPages) ? allPages : [])
    .filter(
      post =>
        post?.status === 'Published' &&
        (post?.type === 'Post' || post?.type === 'Page') &&
        !post?.password &&
        post?.slug &&
        !String(post.slug).startsWith('http') &&
        !String(post.slug).startsWith('#')
    )
    .slice(0, MAX_POSTS_IN_LLMS_TXT)

  const grouped = new Map()
  for (const post of publishedPosts) {
    const category = cleanSingleLine(
      Array.isArray(post.category) ? post.category[0] : post.category,
      60
    ) || 'Articles'
    if (!grouped.has(category)) {
      grouped.set(category, [])
    }
    grouped.get(category).push(post)
  }

  for (const [category, posts] of grouped.entries()) {
    lines.push('', `## ${category}`)
    for (const post of posts) {
      const url = buildSitemapLoc({ baseUrl: link, slug: post.slug })
      if (!url) continue
      const postTitle = cleanSingleLine(post.title || post.slug, 140)
      const summary = cleanSingleLine(post.summary, 180)
      const updated = post.lastEditedDay || post.publishDay || ''
      const tags = Array.isArray(post.tags) && post.tags.length > 0
        ? ` [${post.tags.slice(0, 5).join(', ')}]`
        : ''
      const metaSuffix = [updated ? `(${updated})` : '', tags]
        .filter(Boolean)
        .join('')
      lines.push(
        summary
          ? `- [${postTitle}](${url})${metaSuffix ? ` ${metaSuffix}` : ''}: ${summary}`
          : `- [${postTitle}](${url})${metaSuffix ? ` ${metaSuffix}` : ''}`
      )
    }
  }

  lines.push('')
  return lines.join('\n')
}

export async function getServerSideProps({ res, locale }) {
  const from = 'llms.txt'
  const props = await fetchGlobalAllData({ from, locale })
  const content = buildLlmsTxt(props || {})

  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader(
    'Cache-Control',
    'public, max-age=3600, stale-while-revalidate=86400'
  )
  res.write(content)
  res.end()

  return {
    props: {}
  }
}

const LlmsTxt = () => null
export default LlmsTxt
