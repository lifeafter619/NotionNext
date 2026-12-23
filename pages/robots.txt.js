import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { normalizeSitemapBaseUrl } from '@/lib/sitemap-utils'

export function buildRobotsTxt(rawLink) {
  const link = normalizeSitemapBaseUrl(rawLink || BLOG.LINK)
  const lines = [
    '# Default crawler rules',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /*?*theme=*',
    'Disallow: /*?*keyword=*',
    'Disallow: /search?*',
    '',
    '# GEO: Welcome AI search & citation crawlers',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    ''
  ]

  if (link) {
    lines.push(
      `Host: ${link}`,
      `Sitemap: ${link}/sitemap.xml`,
      `# LLMs: ${link}/llms.txt`,
      ''
    )
  }

  return lines.join('\n')
}

export async function getServerSideProps({ res, locale }) {
  const from = 'robots.txt'
  const props = await fetchGlobalAllData({ from, locale })

  const { siteInfo, NOTION_CONFIG } = props
  const link = siteConfig('LINK', siteInfo?.link || BLOG.LINK, NOTION_CONFIG)
  const content = buildRobotsTxt(link)

  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  // Cache for 1 day
  res.setHeader(
    'Cache-Control',
    'public, max-age=86400, stale-while-revalidate=600'
  )
  res.write(content)
  res.end()

  return {
    props: {}
  }
}

const RobotsTxt = () => null
export default RobotsTxt
