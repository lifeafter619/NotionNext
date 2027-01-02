/**
 * @jest-environment node
 */
import React from 'react'
import { renderToString } from 'react-dom/server'
import Loadable from 'next/dist/shared/lib/loadable.shared-runtime'
import {
  REGISTERED_THEMES,
  createThemeLayoutWrapper,
  getResolvedThemeConfigSync
} from '@/themes/themeRegistry'
import { isThemeQueryAllowed, resolveActiveTheme } from '@/themes/theme'

const actualDynamic = jest.requireActual('next/dynamic')

describe('themeRegistry & SSR direct render contracts', () => {
  it('registers only the active blog theme', () => {
    expect(REGISTERED_THEMES).toEqual(['heo'])
  })

  it('enforces unified ?theme= gating and precedence across app and layout', () => {
    delete process.env.NEXT_PUBLIC_SITE_MODE
    expect(isThemeQueryAllowed({ THEME_SWITCH: false })).toBe(false)
    expect(isThemeQueryAllowed({ THEME_SWITCH: true })).toBe(true)
    expect(isThemeQueryAllowed({ THEME_SWITCH: 'true' })).toBe(true)

    expect(
      resolveActiveTheme({
        asPath: '/?theme=hexo',
        notionConfig: { THEME: 'editorial', THEME_SWITCH: false },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')

    expect(
      resolveActiveTheme({
        asPath: '/?theme=hexo',
        notionConfig: { THEME: 'editorial', THEME_SWITCH: true },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')

    expect(
      resolveActiveTheme({
        asPath: '/?theme=nonexistent-theme',
        notionConfig: { THEME: 'TANGLY,magzine', THEME_SWITCH: true },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')

    expect(
      resolveActiveTheme({
        asPath: '/?theme=HEO',
        notionConfig: { THEME: 'editorial', THEME_SWITCH: true },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')

    process.env.NEXT_PUBLIC_THEME_SWITCH = 'false'
    delete process.env.NEXT_PUBLIC_SITE_MODE
    expect(isThemeQueryAllowed({ THEME_SWITCH: true })).toBe(false)
    expect(
      resolveActiveTheme({
        asPath: '/?theme=hexo',
        notionConfig: { THEME: 'editorial', THEME_SWITCH: true },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')
    delete process.env.NEXT_PUBLIC_THEME_SWITCH

    process.env.NEXT_PUBLIC_SITE_MODE = 'blog'
    expect(isThemeQueryAllowed({ THEME_SWITCH: true })).toBe(false)
    expect(
      resolveActiveTheme({
        asPath: '/?theme=hexo',
        notionConfig: { THEME: 'editorial', THEME_SWITCH: true },
        fallbackTheme: 'simple'
      })
    ).toBe('heo')
  })

  it('renders full HTML without skeleton after Loadable.preloadAll() and caches THEME_CONFIG', async () => {
    let seenProps = null
    const mockThemeModule = {
      THEME_CONFIG: { TEST_KEY: 'ssr-ready' },
      LayoutBase: ({ children }) => <div id='theme-mock'>{children}</div>,
      LayoutIndex: props => {
        seenProps = props
        return <h1>SSR Real Heading</h1>
      }
    }

    const Base = actualDynamic(
      () =>
        Promise.resolve(mockThemeModule).then(
          createThemeLayoutWrapper('__ssr_test_theme__', 'LayoutBase', () => null)
        ),
      { ssr: true }
    )
    const Page = actualDynamic(
      () =>
        Promise.resolve(mockThemeModule).then(
          createThemeLayoutWrapper('__ssr_test_theme__', null, () => null)
        ),
      {
        ssr: true,
        loading: () => <div data-loading-theme='mock'>skeleton</div>
      }
    )

    await Loadable.preloadAll()

    const html = renderToString(
      <Base>
        <Page __layoutName='LayoutIndex' title='Hello' />
      </Base>
    )

    expect(html).toContain('id="theme-mock"')
    expect(html).toContain('<h1>SSR Real Heading</h1>')
    expect(html).not.toContain('data-loading-theme=')
    expect(seenProps).toEqual({ title: 'Hello' })
    expect(seenProps).not.toHaveProperty('__layoutName')
    expect(getResolvedThemeConfigSync('__ssr_test_theme__')).toEqual({
      TEST_KEY: 'ssr-ready'
    })
  })

  it('defaults an unfixed theme slot to its base layout', () => {
    const LayoutBase = ({ children }) => <main>{children}</main>
    const Slot = createThemeLayoutWrapper('slot-test', null, () => null)({
      LayoutBase
    })

    expect(renderToString(<Slot>Body</Slot>)).toBe('<main>Body</main>')
  })
})
