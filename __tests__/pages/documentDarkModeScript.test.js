import MyDocument, { darkModeScript } from '@/pages/_document'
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

  it('does not preload the full Font Awesome solid font', () => {
    const markup = renderToStaticMarkup(new MyDocument().render())

    expect(markup).not.toContain('fa-solid-900.woff2')
  })

  it('activates Font Awesome only after the window load event', () => {
    const markup = renderToStaticMarkup(new MyDocument().render())

    const activationScript = markup
      .split('<script>')
      .find(chunk => chunk.includes("getElementById('font-awesome-css')"))
    expect(activationScript).toBeDefined()
    expect(activationScript).toContain("addEventListener('load'")
    expect(activationScript).not.toContain('requestAnimationFrame')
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
