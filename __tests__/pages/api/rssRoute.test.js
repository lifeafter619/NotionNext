/** @jest-environment node */

jest.mock('@/blog.config', () => ({
  __esModule: true,
  default: { LANG: 'zh-CN' }
}))
jest.mock('@/lib/utils/rssFeed', () => ({
  generateRssContent: jest.fn(async ({ locale }) => ({
    xml: `<rss lang="${locale}" />`,
    atomXml: `<feed lang="${locale}" />`,
    json: `{"lang":"${locale}"}`
  })),
  normalizeRssLocale: jest.fn(locale => locale || 'zh-CN')
}))

import handler from '@/pages/api/rss'
import { generateRssContent } from '@/lib/utils/rssFeed'

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    send(body) {
      this.body = body
      return this
    },
    json(body) {
      this.body = body
      return this
    }
  }
}

describe('/api/rss locale cache', () => {
  it('keeps localized feed responses separate in the process cache', async () => {
    const english = createResponse()
    const chinese = createResponse()

    await handler({ method: 'GET', query: { locale: 'en' } }, english)
    await handler({ method: 'GET', query: { locale: 'zh-CN' } }, chinese)

    expect(english.body).toBe('<rss lang="en" />')
    expect(chinese.body).toBe('<rss lang="zh-CN" />')
    expect(generateRssContent).toHaveBeenNthCalledWith(1, { locale: 'en' })
    expect(generateRssContent).toHaveBeenNthCalledWith(2, { locale: 'zh-CN' })
  })

  it('shares one generation across simultaneous requests for a locale', async () => {
    generateRssContent.mockClear()
    let finishGeneration
    generateRssContent.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishGeneration = resolve
        })
    )
    const first = createResponse()
    const second = createResponse()

    const firstRequest = handler({ method: 'GET', query: { locale: 'fr' } }, first)
    const secondRequest = handler({ method: 'GET', query: { locale: 'fr' } }, second)

    expect(generateRssContent).toHaveBeenCalledTimes(1)
    finishGeneration({ xml: '<rss lang="fr" />' })
    await Promise.all([firstRequest, secondRequest])

    expect(first.body).toBe('<rss lang="fr" />')
    expect(second.body).toBe('<rss lang="fr" />')
  })

  it('serves the last good feed if regeneration fails after expiry', async () => {
    const dateNow = jest.spyOn(Date, 'now').mockReturnValue(1000000)
    const first = createResponse()
    const stale = createResponse()
    generateRssContent.mockResolvedValueOnce({
      xml: '<rss lang="stale-test" />'
    })
    generateRssContent.mockRejectedValueOnce(new Error('Notion unavailable'))

    try {
      await handler({ method: 'GET', query: { locale: 'stale-test' } }, first)
      dateNow.mockReturnValue(1000000 + 10 * 60 * 1000 + 1)
      await handler({ method: 'GET', query: { locale: 'stale-test' } }, stale)
    } finally {
      dateNow.mockRestore()
    }

    expect(stale.statusCode).toBe(200)
    expect(stale.body).toBe('<rss lang="stale-test" />')
  })
})
