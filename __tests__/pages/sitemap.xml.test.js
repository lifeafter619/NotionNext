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

jest.mock('next-sitemap', () => ({
  getServerSideSitemap: jest.fn((ctx, fields) => ({ props: { fields } }))
}))

import playbookData from '@/data/seo-playbook-12.json'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { getServerSideSitemap } from 'next-sitemap'
import { getServerSideProps } from '@/pages/sitemap.xml'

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
        }
      ]
    })
    getServerSideSitemap.mockClear()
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
    const setHeader = jest.fn()

    await getServerSideProps({ res: { setHeader } })

    expect(setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'public, s-maxage=3600, stale-while-revalidate=59'
    )
    const fields = getServerSideSitemap.mock.calls[0][1]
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

    await getServerSideProps({ res: { setHeader: jest.fn() } })

    expect(getServerSideSitemap.mock.calls[0][1].map(field => field.loc)).toEqual([
      'https://starter.example.com'
    ])
    expect(fetchGlobalAllData).not.toHaveBeenCalled()
  })

  it('includes default-mode lesson routes alongside published Notion pages', async () => {
    delete process.env.NEXT_PUBLIC_SITE_MODE
    process.env.NEXT_PUBLIC_LINK = 'https://blog.example.com'

    await getServerSideProps({ res: { setHeader: jest.fn() } })

    const urls = getServerSideSitemap.mock.calls[0][1].map(field => field.loc)
    expect(urls).toContain('https://notion.example.com/article/published')
    expect(urls).toContain(
      `https://notion.example.com/playbook/${playbookData.lessons[0].slug}`
    )
    expect(fetchGlobalAllData).toHaveBeenCalledTimes(1)
  })
})
