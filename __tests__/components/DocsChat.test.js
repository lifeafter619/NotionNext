import { render } from '@testing-library/react'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultVal) => {
    if (key === 'AI_CHAT_API') return '/api/ai-chat'
    if (key === 'AI_CHAT_TITLE') return 'AI 助手'
    if (key === 'AI_CHAT_WELCOME') return '欢迎'
    return defaultVal ?? null
  })
}))

import DocsChat, { sanitizeChatPath } from '@/components/DocsChat'

describe('DocsChat', () => {
  it('sanitizes the current route before it is sent to the server', () => {
    expect(sanitizeChatPath('/guide/start?preview=1')).toBe('/guide/start')
    expect(sanitizeChatPath('/guide/start#section')).toBe('/guide/start')
    expect(sanitizeChatPath('https://evil.example')).toBe('/')
    expect(sanitizeChatPath('')).toBe('/')
  })

  it('pads fixed floating container and panel for mobile safe-area-inset-bottom', () => {
    const { unmount } = render(<DocsChat />)
    const styleTags = Array.from(document.head.querySelectorAll('style'))
    const cssText = styleTags
      .map(tag => {
        const sheetRules = tag.sheet?.cssRules
          ? Array.from(tag.sheet.cssRules)
              .map(rule => rule.cssText)
              .join('\n')
          : ''
        return `${tag.textContent || ''}\n${sheetRules}`
      })
      .join('\n')

    unmount()

    expect(cssText).toContain('env(safe-area-inset-bottom')
    expect(cssText).toContain('env(safe-area-inset-right')
  })
})
