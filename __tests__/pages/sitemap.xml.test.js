jest.mock('@/blog.config', () => ({
  __esModule: true,
  default: {
    NOTION_PAGE_ID: 'notion-page-id',
    LINK: 'https://blog.example.com',
    LANG: 'zh-CN'
  }
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultValue, notionConfig) =>
    notionConfig?.[key] || defaultValue
  )
}))

jest.mock('@/lib/db/SiteDataApi', () => ({
  fetchGlobalAllData: jest.fn()
}))

import playbookData from '@/data/seo-playbook-12.json'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import {
  buildDynamicSitemapFields,
  buildSitemapXml
} from '@/lib/utils/dynamicSitemap'

describe('runtime sitemap', () => {
  const oldSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
  const oldLink = process.env.NEXT_PUBLIC_LINK

  beforeEach(() => {
    fetchGlobalAllData.mockClear()
    fetchGlobalAllData.mockResolvedValue({
      siteInfo: { link: 'https://notion.example.com' },
      NOTION_CONFIG: { LINK: 'https://notion.example.com' },
      allPages: [
        {
          slug: 'article/published',
          status: 'Published',
          publishDay: '2026-12-01'
        },
        {
          slug: 'article/protected',
          status: 'Published',
          password: 'protected',
          publishDay: '2026-12-02'
        }
      ]
    })
  })

  afterAll(() => {
    if (oldSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
    else process.env.NEXT_PUBLIC_SITE_MODE = oldSiteMode
    if (oldLink === undefined) delete process.env.NEXT_PUBLIC_LINK
    else process.env.NEXT_PUBLIC_LINK = oldLink
  })

  it('matches the SEO static sitemap and uses the canonical deployment domain', async () => {
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://seo.example.com/'
    const fields = await buildDynamicSitemapFields()
    const urls = fields.map(field => field.loc)
    expect(urls).toEqual([
      'https://seo.example.com',
      ...playbookData.lessons.map(
        lesson => `https://seo.example.com/playbook/${lesson.slug}`
      )
    ])
    expect(fields[0].lastmod).toBe(new Date().toISOString().slice(0, 10))
    expect(
      fields.slice(1).every(field => field.lastmod === playbookData.updatedAt)
    ).toBe(true)
    expect(urls).not.toContain('https://notion.example.com/article/published')
    expect(fetchGlobalAllData).not.toHaveBeenCalled()
  })

  it('keeps commercial starter sitemaps limited to the canonical home page', async () => {
    process.env.NEXT_PUBLIC_SITE_MODE = 'starter'
    process.env.NEXT_PUBLIC_LINK = 'https://starter.example.com'

    expect((await buildDynamicSitemapFields()).map(field => field.loc)).toEqual([
      'https://starter.example.com'
    ])
    expect(fetchGlobalAllData).not.toHaveBeenCalled()
  })

  it('includes default-mode lesson routes alongside published Notion pages', async () => {
    delete process.env.NEXT_PUBLIC_SITE_MODE
    process.env.NEXT_PUBLIC_LINK = 'https://blog.example.com'

    const urls = (await buildDynamicSitemapFields()).map(field => field.loc)
    expect(urls).toContain('https://notion.example.com/article/published')
    expect(urls).not.toContain('https://notion.example.com/article/protected')
    expect(urls).toContain(
      `https://notion.example.com/playbook/${playbookData.lessons[0].slug}`
    )
    expect(fetchGlobalAllData).toHaveBeenCalledTimes(1)
  })

  it('escapes XML content in the generated sitemap', () => {
    const xml = buildSitemapXml([
      { loc: 'https://example.com/a?x=1&y=2', priority: '0.8' }
    ])

    expect(xml).toContain('https://example.com/a?x=1&amp;y=2')
    expect(xml).toContain('<priority>0.8</priority>')
  })
})
