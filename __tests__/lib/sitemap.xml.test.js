import fs from 'fs'
import { generateSitemapXml } from '@/lib/utils/sitemap.xml'
import { siteConfig } from '@/lib/config'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultVal, extendConfig = {}) => {
    if (key === 'LINK' && extendConfig?.LINK) {
      return extendConfig.LINK
    }
    return defaultVal
  })
}))

describe('generateSitemapXml', () => {
  beforeEach(() => {
    siteConfig.mockClear()
  })

  it('does not generate invalid duplicated-domain URLs for external links', () => {
    const writeSpy = jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation(() => {})

    generateSitemapXml({
      NOTION_CONFIG: {
        LINK: 'https://example.com/'
      },
      allPages: [
        {
          slug: '/hello-world',
          status: 'Published',
          publishDay: '2026-02-20'
        },
        {
          slug: 'https://external.com/landing',
          status: 'Published',
          publishDay: '2026-02-20'
        },
        {
          slug: 'https://example.com/internal/page',
          status: 'Published',
          publishDay: 'invalid-date'
        }
      ]
    })

    expect(writeSpy).toHaveBeenCalledTimes(2)

    const xml = writeSpy.mock.calls[0][1]
    expect(xml).toContain('<loc>https://example.com/hello-world</loc>')
    expect(xml).toContain('<loc>https://example.com/internal/page</loc>')
    expect(xml).not.toContain('<loc>https://external.com/landing</loc>')
    expect(xml).not.toContain(
      'https://example.com/https://external.com/landing'
    )
    expect(xml).not.toContain('Invalid Date')

    writeSpy.mockRestore()
  })

  it('uses the configured Notion domain when no site mode is set', () => {
    const previousMode = process.env.NEXT_PUBLIC_SITE_MODE
    const previousLink = process.env.NEXT_PUBLIC_LINK
    const writeSpy = jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation(() => {})

    delete process.env.NEXT_PUBLIC_SITE_MODE
    process.env.NEXT_PUBLIC_LINK = 'https://deployment.example.com/'

    try {
      generateSitemapXml({
        NOTION_CONFIG: { LINK: 'https://notion.example.com' },
        allPages: []
      })

      const xml = writeSpy.mock.calls[0][1]
      expect(xml).toContain('<loc>https://notion.example.com</loc>')
      expect(xml).not.toContain('https://deployment.example.com')
    } finally {
      if (previousMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = previousMode
      if (previousLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = previousLink
      writeSpy.mockRestore()
    }
  })

  it('keeps noindex order lookup pages out of commercial sitemaps', () => {
    const previousMode = process.env.NEXT_PUBLIC_SITE_MODE
    const previousLink = process.env.NEXT_PUBLIC_LINK
    const writeSpy = jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation(() => {})

    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://seo.example.com'

    try {
      generateSitemapXml({ allPages: [], NOTION_CONFIG: {} })
      const xml = writeSpy.mock.calls[0][1]

      expect(xml).toContain('https://seo.example.com/playbook/')
      expect(xml).not.toContain('/orders/lookup')
    } finally {
      if (previousMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
      else process.env.NEXT_PUBLIC_SITE_MODE = previousMode
      if (previousLink === undefined) delete process.env.NEXT_PUBLIC_LINK
      else process.env.NEXT_PUBLIC_LINK = previousLink
      writeSpy.mockRestore()
    }
  })
})
