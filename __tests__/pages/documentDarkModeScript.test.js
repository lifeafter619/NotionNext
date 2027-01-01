import MyDocument, { darkModeScript } from '@/pages/_document'
import BLOG from '@/blog.config'
import { renderToStaticMarkup } from 'react-dom/server.node'

jest.mock('next/document', () => {
  const React = require('react')
  class Document extends React.Component {}
  return {
    __esModule: true,
    default: Document,
    Html: ({ children, ...props }) =>
      React.createElement('html', props, children),
    Head: ({ children }) => React.createElement('head', null, children),
    Main: () => React.createElement('main'),
    NextScript: () => React.createElement('script')
  }
})

describe('document dark mode bootstrap script', () => {
  afterEach(() => {
    jest.restoreAllMocks()
    document.documentElement.className = ''
  })

  it('applies a theme class even when localStorage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })

    expect(() => {
      eval(darkModeScript)
    }).not.toThrow()
    expect(document.documentElement.classList.length).toBeGreaterThan(0)
  })

  it('applies no-referrer before any image resources are loaded', () => {
    const markup = renderToStaticMarkup(new MyDocument().render())

    expect(markup).toContain('<meta name="referrer" content="no-referrer"/>')
  })

  it('preloads the local subset fonts used by the first layout', () => {
    const markup = renderToStaticMarkup(new MyDocument().render())

    expect(markup).toContain('fa-solid-900.woff2')
    expect(markup).toContain('fa-regular-400.woff2')
    expect(markup).toContain('fa-brands-400.woff2')
    expect(markup).toContain('as="font" type="font/woff2"')
    expect(markup).toMatch(/fa-solid-900\.woff2" fetchPriority="high"/)
    expect(markup).toMatch(/fa-regular-400\.woff2" fetchPriority="high"/)
    expect(markup).toMatch(/fa-brands-400\.woff2" fetchPriority="low"/)
    expect(markup).toContain('crossorigin="anonymous"')
  })

  it('loads Font Awesome CSS without blocking the first layout', () => {
    const markup = renderToStaticMarkup(new MyDocument().render())

    expect(markup).toContain(
      `rel="preload" as="style" href="${BLOG.FONT_AWESOME}"`
    )
    expect(markup).toContain("getElementById('font-awesome-css')")
    expect(markup).toContain(
      `<noscript><link rel="stylesheet" href="${BLOG.FONT_AWESOME}"/></noscript>`
    )
  })

  it('activates explicitly configured web fonts only after the window load event', () => {
    const oldFontUrl = process.env.NEXT_PUBLIC_FONT_URL

    try {
      process.env.NEXT_PUBLIC_FONT_URL = 'https://example.com/font.css'
      jest.resetModules()
      const { default: DocumentWithWebFont } = require('@/pages/_document')
      const { renderToStaticMarkup: render } = require('react-dom/server.node')
      const markup = render(new DocumentWithWebFont().render())

      const activationScript = markup
        .split('<script>')
        .find(chunk => chunk.includes("getElementById('web-font-css-"))
      expect(activationScript).toBeDefined()
      expect(activationScript).toContain("addEventListener('load'")
      expect(activationScript).toContain('requestIdleCallback')
      expect(activationScript).not.toContain('requestAnimationFrame')
    } finally {
      if (oldFontUrl === undefined) delete process.env.NEXT_PUBLIC_FONT_URL
      else process.env.NEXT_PUBLIC_FONT_URL = oldFontUrl
      jest.resetModules()
    }
  })
})
