import BLOG from '@/blog.config'
import playbookData from '@/data/seo-playbook-12.json'
import { siteConfig, siteConfigBoolean } from '@/lib/config'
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
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const link = normalizeSitemapBaseUrl(
    (siteMode ? process.env.NEXT_PUBLIC_LINK : null) ||
      siteConfig('LINK', siteInfo?.link || BLOG.LINK, NOTION_CONFIG)
  )
  const title = cleanSingleLine(
    (siteMode === 'seo' ? 'Tangly SEO & GEO Lab' : siteInfo?.title) ||
      siteConfig('TITLE', 'NotionNext', NOTION_CONFIG),
    120
  )
  const description = cleanSingleLine(
    (siteMode === 'seo'
      ? 'AI 时代独立站实时体检舱与《2026 SEO & GEO 实战 12 讲》交互式手册。'
      : siteInfo?.description) ||
      siteConfig('DESCRIPTION', '', NOTION_CONFIG),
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
    if (siteConfigBoolean('ENABLE_RSS', true, NOTION_CONFIG)) {
      lines.push(`- RSS Feed: ${link}/rss/feed.xml`)
    }
    lines.push('', '## Navigation')
    lines.push(`- [Home](${link}): Main site entry point`)
    lines.push(`- [Archive](${link}/archive): Complete chronological archive`)
    lines.push(`- [Categories](${link}/category): Browse posts by category`)
    lines.push(`- [Tags](${link}/tag): Browse posts by tag`)
    lines.push(`- [Sitemap](${link}/sitemap.xml): XML sitemap of all public URLs`)
    if (siteConfigBoolean('ENABLE_RSS', true, NOTION_CONFIG)) {
      lines.push(`- [RSS Feed](${link}/rss/feed.xml): Full-content syndication feed`)
    }
  }

  const sourcePages =
    siteMode === 'seo'
      ? (Array.isArray(playbookData.lessons) ? playbookData.lessons : []).map(
          lesson => ({
            title: lesson.title,
            slug: `playbook/${lesson.slug}`,
            status: 'Published',
            type: 'Page',
            category: lesson.moduleTitle,
            tags: lesson.tags,
            summary: lesson.summary,
            lastEditedDay: playbookData.updatedAt
          })
        )
      : allPages
  const publishedPosts = (Array.isArray(sourcePages) ? sourcePages : [])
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

export async function getServerSideProps({ res }) {
  const content = buildLlmsTxt({
    siteInfo: {
      title: siteConfig('TITLE', 'NotionNext'),
      description: siteConfig('DESCRIPTION', ''),
      link: siteConfig('LINK', BLOG.LINK)
    },
    allPages: []
  })

  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=3600, stale-while-revalidate=86400'
  )
  res.write(content)
  res.end()

  return {
    props: {}
  }
}

const LlmsTxt = () => null
export default LlmsTxt
