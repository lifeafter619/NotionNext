/**
 * @jest-environment node
 */
import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'

describe('siteConfig', () => {
  const originalPostListStyle = BLOG.POST_LIST_STYLE
  const originalSiteMode = process.env.NEXT_PUBLIC_SITE_MODE
  const originalLink = process.env.NEXT_PUBLIC_LINK

  afterEach(() => {
    BLOG.POST_LIST_STYLE = originalPostListStyle
    if (originalSiteMode === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE
    else process.env.NEXT_PUBLIC_SITE_MODE = originalSiteMode
    if (originalLink === undefined) delete process.env.NEXT_PUBLIC_LINK
    else process.env.NEXT_PUBLIC_LINK = originalLink
  })

  it('uses BLOG/env config before caller default for server-only keys', () => {
    BLOG.POST_LIST_STYLE = 'scroll'

    expect(siteConfig('POST_LIST_STYLE', 'page', {})).toBe('scroll')
  })

  it('keeps extend config higher priority than BLOG/env config', () => {
    BLOG.POST_LIST_STYLE = 'scroll'

    expect(siteConfig('POST_LIST_STYLE', 'page', { POST_LIST_STYLE: 'page' })).toBe(
      'page'
    )
  })

  it('reads inner page parent path toggle from Notion Config', () => {
    expect(
      siteConfig('INNER_PAGE_URL_PARENT_PATH', false, {
        INNER_PAGE_URL_PARENT_PATH: 'true'
      })
    ).toBe(true)
  })

  it('uses the deployment link in commercial site modes', () => {
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = 'https://seo.example.com/'

    expect(siteConfig('LINK', 'https://fallback.example.com')).toBe(
      'https://seo.example.com/'
    )
  })

  it('falls back when a commercial site mode has an empty deployment link', () => {
    process.env.NEXT_PUBLIC_SITE_MODE = 'seo'
    process.env.NEXT_PUBLIC_LINK = '  '

    expect(siteConfig('LINK', 'https://fallback.example.com')).toBe(BLOG.LINK)
  })
})
