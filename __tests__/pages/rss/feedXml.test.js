/** @jest-environment node */

import { dynamic, GET, revalidate } from '@/app/rss/feed.xml/route'
import { GET as getAtom } from '@/app/rss/atom.xml/route'
import { GET as getJson } from '@/app/rss/feed.json/route'
import { GET as getLocalizedFeed } from '@/app/[prefix]/rss/feed.xml/route'
import { getLocalizedRssParams } from '@/lib/utils/rssResponse'
import { generateRssContent, getRssLocales } from '@/lib/utils/rssFeed'

jest.mock('@/lib/utils/rssFeed', () => ({
  generateRssContent: jest.fn(),
  getRssLocales: jest.fn(() => ['zh-CN', 'en'])
}))

describe('/rss/feed.xml', () => {
  it('statically generates and serves the reliable runtime feed', async () => {
    generateRssContent.mockResolvedValue({ xml: '<rss>ok</rss>' })
    const response = await GET()

    expect(dynamic).toBe('force-static')
    expect(revalidate).toBe(600)
    expect(generateRssContent).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe(
      'application/rss+xml; charset=utf-8'
    )
    expect(await response.text()).toBe('<rss>ok</rss>')
  })

  it('serves the linked Atom and JSON feeds', async () => {
    generateRssContent.mockResolvedValue({
      xml: '<rss>ok</rss>',
      atomXml: '<feed>ok</feed>',
      json: '{"ok":true}'
    })

    const atom = await getAtom()
    const json = await getJson()

    expect(atom.headers.get('content-type')).toBe(
      'application/atom+xml; charset=utf-8'
    )
    expect(await atom.text()).toBe('<feed>ok</feed>')
    expect(json.headers.get('content-type')).toBe(
      'application/json; charset=utf-8'
    )
    expect(await json.text()).toBe('{"ok":true}')
  })

  it('statically serves the requested locale feed route', async () => {
    generateRssContent.mockResolvedValue({ xml: '<rss lang="en">ok</rss>' })
    const response = await getLocalizedFeed(null, {
      params: Promise.resolve({ prefix: 'en' })
    })

    expect(generateRssContent).toHaveBeenCalledWith({ locale: 'en' })
    expect(await response.text()).toBe('<rss lang="en">ok</rss>')
  })

  it('generates static params only for non-default locales', () => {
    expect(getLocalizedRssParams()).toEqual([{ prefix: 'en' }])
  })

  it('generates a default-locale alias when no additional locale is configured', () => {
    getRssLocales.mockReturnValue(['zh-CN'])

    expect(getLocalizedRssParams()).toEqual([{ prefix: 'zh-CN' }])

    getRssLocales.mockReturnValue(['zh-CN', 'en'])
  })
})
