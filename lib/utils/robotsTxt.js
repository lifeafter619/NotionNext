import BLOG from '@/blog.config'
import { normalizeSitemapBaseUrl } from '@/lib/sitemap-utils'

export function buildRobotsTxt(rawLink) {
  const link = normalizeSitemapBaseUrl(rawLink || BLOG.LINK)
  const lines = [
    '# Default crawler rules',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    '# Search and user-directed AI crawlers',
    'User-agent: OAI-SearchBot',
    'User-agent: GPTBot',
    'User-agent: Bingbot',
    'User-agent: PerplexityBot',
    'User-agent: Claude-SearchBot',
    'User-agent: ClaudeBot',
    'User-agent: Google-Extended',
    'User-agent: ChatGPT-User',
    'User-agent: Perplexity-User',
    'User-agent: Claude-User',
    'Allow: /',
    'Disallow: /api/',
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
