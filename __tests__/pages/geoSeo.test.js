jest.mock('@/lib/db/SiteDataApi', () => ({
  fetchGlobalAllData: jest.fn()
}))

import {
  generateBreadcrumbStructuredData,
  generateStructuredData
} from '@/components/SEO'
import playbookData from '@/data/seo-playbook-12.json'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { buildLlmsTxt } from '@/pages/llms.txt'
import {
  buildRobotsTxt,
  getServerSideProps as getRobotsServerSideProps
} from '@/pages/robots.txt'
import { getServerSideProps as getLlmsServerSideProps } from '@/pages/llms.txt'

describe('GEO & SEO enhancements', () => {
  it('generates clean RFC-compliant robots.txt with AI crawler directives and llms.txt reference', () => {
    const robots = buildRobotsTxt('https://619.pp.ua/')

    expect(robots).not.toMatch(/^[ \t]+User-agent:/m)
    expect(robots).toContain('User-agent: *')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).not.toContain('Disallow: /*?*theme=*')
    expect(robots).not.toContain('Disallow: /*?*keyword=*')
    expect(robots).not.toContain('Disallow: /search?*')
    expect(robots).toContain('User-agent: OAI-SearchBot')
    expect(robots).toContain('User-agent: GPTBot')
    expect(robots).toContain('User-agent: PerplexityBot')
    expect(robots).toContain('User-agent: Claude-SearchBot')
    expect(robots).toContain('User-agent: ClaudeBot')
    expect(robots).toContain('User-agent: Google-Extended')
    expect(robots).toContain('User-agent: Bingbot')
    const aiCrawlerGroup = robots
      .split(/\r?\n\s*\r?\n/)
      .find(group => group.includes('User-agent: OAI-SearchBot'))
    expect(aiCrawlerGroup).toContain('User-agent: PerplexityBot')
    expect(aiCrawlerGroup).toContain('User-agent: Claude-SearchBot')
    expect(aiCrawlerGroup).toContain('Disallow: /api/')
    expect(aiCrawlerGroup).not.toContain('Disallow: /search?*')
    expect(robots).toContain('Sitemap: https://619.pp.ua/sitemap.xml')
    expect(robots).toContain('# LLMs: https://619.pp.ua/llms.txt')
  })

  it('generates llmstxt.org compliant markdown index filtering out private and draft posts', () => {
    const llms = buildLlmsTxt({
      siteInfo: {
        title: '619 Blog',
        description: 'Tech and life notes',
        link: 'https://619.pp.ua/'
      },
      NOTION_CONFIG: {
        LINK: 'https://619.pp.ua/',
        AUTHOR: '619',
        LANG: 'zh-CN'
      },
      allPages: [
        {
          title: 'Long Article Perf Guide',
          slug: 'article/long-perf',
          status: 'Published',
          type: 'Post',
          category: 'Engineering',
          tags: ['Next.js', 'Perf'],
          summary: 'How to avoid freezing on long articles.',
          lastEditedDay: '2026-12-23'
        },
        {
          title: 'Secret Post',
          slug: 'article/secret',
          status: 'Published',
          type: 'Post',
          password: 'encrypted'
        },
        {
          title: 'Draft Post',
          slug: 'article/draft',
          status: 'Draft',
          type: 'Post'
        }
      ]
    })

    expect(llms).toContain('# 619 Blog')
    expect(llms).toContain('> Tech and life notes')
    expect(llms).toContain('## Engineering')
    expect(llms).toContain(
      '- [Long Article Perf Guide](https://619.pp.ua/article/long-perf) (2026-12-23) [Next.js, Perf]: How to avoid freezing on long articles.'
    )
    expect(llms).not.toContain('Secret Post')
    expect(llms).not.toContain('Draft Post')
  })

  it('does not list an RSS feed when the site disables RSS', () => {
    const llms = buildLlmsTxt({
      siteInfo: { title: '619 Blog', link: 'https://619.pp.ua/' },
      NOTION_CONFIG: { LINK: 'https://619.pp.ua/', ENABLE_RSS: false },
      allPages: []
    })

    expect(llms).not.toContain('RSS Feed:')
  })

  it('uses the canonical deployment domain and lists local SEO playbook pages', () => {
    const oldSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
    const oldLink = process.env.NEXT_PUBLIC_LINK
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://seo.example.com/'

    try {
      const llms = buildLlmsTxt({
        siteInfo: {
          title: 'Stale Notion title',
          description: 'Stale Notion description',
          link: 'https://notion.example.com'
        },
        NOTION_CONFIG: { LINK: 'https://notion.example.com' },
        allPages: [
          {
            title: 'Notion-only page',
            slug: 'article/private-to-seo-site',
            status: 'Published',
            type: 'Post'
          }
        ]
      })

      expect(llms).toContain('# Tangly SEO & GEO Lab')
      expect(llms).toContain('- URL: https://seo.example.com')
      expect(llms).toContain(
        `- [${playbookData.lessons[0].title}](https://seo.example.com/playbook/${playbookData.lessons[0].slug})`
      )
      expect(llms).not.toContain('Stale Notion title')
      expect(llms).not.toContain('Notion-only page')
    } finally {
      if (oldSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = oldSiteMode
      if (oldLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = oldLink
    }
  })

  it('uses the explicit SEO deployment domain and skips Notion for runtime robots.txt', async () => {
    const oldSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
    const oldLink = process.env.NEXT_PUBLIC_LINK
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://canonical.example.com/'
    fetchGlobalAllData.mockClear()
    const chunks = []
    const res = {
      setHeader: jest.fn(),
      write: value => chunks.push(value),
      end: jest.fn()
    }

    try {
      await getRobotsServerSideProps({ res })
      expect(chunks.join('')).toContain(
        'Sitemap: https://canonical.example.com/sitemap.xml'
      )
      expect(res.setHeader).toHaveBeenCalledWith(
        'Cache-Control',
        'public, s-maxage=86400, stale-while-revalidate=600'
      )
      expect(fetchGlobalAllData).not.toHaveBeenCalled()
    } finally {
      if (oldSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = oldSiteMode
      if (oldLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = oldLink
    }
  })

  it('keeps robots.txt and llms.txt fast without fetching Notion', async () => {
    const oldSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
    const oldLink = process.env.NEXT_PUBLIC_LINK
    delete process.env.NEXT_PUBLIC_SITE_MODE
    process.env.NEXT_PUBLIC_LINK = 'https://deployment.example.com/'
    fetchGlobalAllData.mockClear()
    fetchGlobalAllData.mockRejectedValue(
      new Error('llms.txt should not fetch Notion at request time')
    )

    const makeResponse = () => {
      const chunks = []
      return {
        chunks,
        res: {
          setHeader: jest.fn(),
          write: value => chunks.push(value),
          end: jest.fn()
        }
      }
    }

    try {
      const robotsResponse = makeResponse()
      await getRobotsServerSideProps({ res: robotsResponse.res })
      expect(robotsResponse.chunks.join('')).toContain(
        'Sitemap: https://deployment.example.com/sitemap.xml'
      )
      expect(fetchGlobalAllData).not.toHaveBeenCalled()

      const llmsResponse = makeResponse()
      await getLlmsServerSideProps({ res: llmsResponse.res })
      const llmsText = llmsResponse.chunks.join('')
      expect(llmsText).toContain('- URL:')
      expect(llmsText).toMatch(/- \[Home\]\(https?:\/\/[^)]+\)/)
      expect(llmsText).toMatch(/- \[Sitemap\]\(https?:\/\/[^)]+\/sitemap\.xml\)/)
      expect(llmsText).not.toContain('notion.example.com')
      expect(llmsResponse.res.setHeader).toHaveBeenCalledWith(
        'Cache-Control',
        'public, s-maxage=3600, stale-while-revalidate=86400'
      )
      expect(fetchGlobalAllData).not.toHaveBeenCalled()
    } finally {
      if (oldSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = oldSiteMode
      if (oldLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = oldLink
    }
  })

  it('does not fetch Notion pages to render SEO-mode llms.txt', async () => {
    const oldSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
    const oldLink = process.env.NEXT_PUBLIC_LINK
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://seo.example.com/'
    fetchGlobalAllData.mockClear()
    const chunks = []
    const res = {
      setHeader: jest.fn(),
      write: value => chunks.push(value),
      end: jest.fn()
    }

    try {
      await getLlmsServerSideProps({ res })
      expect(chunks.join('')).toContain(
        `https://seo.example.com/playbook/${playbookData.lessons[0].slug}`
      )
      expect(fetchGlobalAllData).not.toHaveBeenCalled()
    } finally {
      if (oldSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = oldSiteMode
      if (oldLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = oldLink
    }
  })

  it('enriches BlogPosting with wordCount, timeRequired, inLanguage and generates BreadcrumbList', () => {
    const postSchema = generateStructuredData(
      {
        type: 'Post',
        title: 'Deep Dive',
        description: 'Summary',
        language: 'zh-CN',
        wordCount: 3500,
        readTime: 12,
        category: 'Engineering',
        tags: ['SEO', 'GEO']
      },
      { title: '619 Blog', icon: '/icon.png' },
      'https://619.pp.ua/article/deep-dive',
      'https://619.pp.ua/cover.png',
      '619',
      'https://619.pp.ua'
    )

    expect(postSchema).toMatchObject({
      '@type': 'BlogPosting',
      inLanguage: 'zh-CN',
      isAccessibleForFree: true,
      wordCount: 3500,
      timeRequired: 'PT12M'
    })

    const breadcrumb = generateBreadcrumbStructuredData(
      { title: 'Deep Dive', category: 'Engineering' },
      '619 Blog',
      'https://619.pp.ua/article/deep-dive',
      'https://619.pp.ua'
    )

    expect(breadcrumb).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '619 Blog',
          item: 'https://619.pp.ua'
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Engineering',
          item: 'https://619.pp.ua/category/Engineering'
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Deep Dive',
          item: 'https://619.pp.ua/article/deep-dive'
        }
      ]
    })
  })
})
