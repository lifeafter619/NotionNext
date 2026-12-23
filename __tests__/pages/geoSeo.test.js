jest.mock('@/lib/db/SiteDataApi', () => ({
  fetchGlobalAllData: jest.fn()
}))

import {
  generateBreadcrumbStructuredData,
  generateStructuredData
} from '@/components/SEO'
import { buildLlmsTxt } from '@/pages/llms.txt'
import { buildRobotsTxt } from '@/pages/robots.txt'

describe('GEO & SEO enhancements', () => {
  it('generates clean RFC-compliant robots.txt with AI crawler directives and llms.txt reference', () => {
    const robots = buildRobotsTxt('https://619.pp.ua/')

    expect(robots).not.toMatch(/^[ \t]+User-agent:/m)
    expect(robots).toContain('User-agent: *')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).toContain('Disallow: /*?*theme=*')
    expect(robots).toContain('User-agent: GPTBot')
    expect(robots).toContain('User-agent: PerplexityBot')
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
