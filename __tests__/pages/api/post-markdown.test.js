jest.mock('@/blog.config', () => ({
  __esModule: true,
  default: { LANG: 'en', LINK: 'https://example.com' }
}))
jest.mock('@/lib/config', () => ({ siteConfig: (_key, fallback) => fallback }))
jest.mock('@/lib/db/SiteDataApi', () => ({
  resolvePostProps: jest.fn()
}))
jest.mock('@/lib/server/renderNotionArticleHtml', () => ({
  compileStaticArticleProps: jest.fn()
}))

import { resolvePostProps } from '@/lib/db/SiteDataApi'
import { compileStaticArticleProps } from '@/lib/server/renderNotionArticleHtml'
import handler from '@/pages/api/post/markdown'

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    send: jest.fn(function (body) {
      this.body = body
      return this
    }),
    end: jest.fn(function () {
      return this
    })
  }
}

describe('/api/post/markdown', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('answers HEAD without compiling the article body', async () => {
    resolvePostProps.mockResolvedValue({
      post: { slug: 'article/demo', type: 'Post', status: 'Published' }
    })
    const res = createResponse()

    await handler({ method: 'HEAD', query: { slug: 'article/demo' } }, res)

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8')
    expect(res.end).toHaveBeenCalledTimes(1)
    expect(resolvePostProps).toHaveBeenCalledWith(
      expect.objectContaining({ metadataOnly: true })
    )
    expect(compileStaticArticleProps).not.toHaveBeenCalled()
  })

  it('does not export a password-protected article', async () => {
    resolvePostProps.mockResolvedValue({
      post: {
        slug: 'article/private',
        type: 'Post',
        status: 'Published',
        password: 'protected'
      }
    })
    const res = createResponse()

    await handler({ method: 'GET', query: { slug: 'article/private' } }, res)

    expect(res.statusCode).toBe(403)
    expect(res.headers['cache-control']).toBe('private, no-store, max-age=0')
    expect(compileStaticArticleProps).not.toHaveBeenCalled()
  })

  it('resolves the request locale and includes it in the Markdown source URL', async () => {
    resolvePostProps.mockResolvedValue({
      post: {
        slug: 'article/demo',
        title: 'Demo',
        type: 'Post',
        status: 'Published'
      },
      siteInfo: { link: 'https://example.com' }
    })
    compileStaticArticleProps.mockReturnValue({
      post: { articleHtml: '<p>Body</p>' }
    })
    const res = createResponse()

    await handler(
      { method: 'GET', query: { slug: 'article/demo' }, locale: 'zh-CN' },
      res
    )

    expect(resolvePostProps).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'zh-CN' })
    )
    expect(res.body).toContain('- URL: https://example.com/zh-CN/article/demo')
  })

  it('supports single-segment page slugs', async () => {
    resolvePostProps.mockResolvedValue({
      post: { slug: 'about', title: 'About', type: 'Page', status: 'Invisible' },
      siteInfo: { link: 'https://example.com' }
    })
    compileStaticArticleProps.mockReturnValue({
      post: { articleHtml: '<p>About this site</p>' }
    })
    const res = createResponse()

    await handler({ method: 'GET', query: { slug: 'about' } }, res)

    expect(resolvePostProps).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: 'about', slug: undefined, suffix: [] })
    )
    expect(res.statusCode).toBe(200)
    expect(res.body).toContain('- URL: https://example.com/about')
  })

  it('does not export content outside published posts or directly accessible pages', async () => {
    resolvePostProps.mockResolvedValue({
      post: { slug: 'member/alice', type: 'Member', status: 'Published' }
    })
    const res = createResponse()

    await handler({ method: 'GET', query: { slug: 'member/alice' } }, res)

    expect(res.statusCode).toBe(404)
    expect(compileStaticArticleProps).not.toHaveBeenCalled()
  })
})
