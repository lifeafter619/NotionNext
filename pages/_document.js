import BLOG from '@/blog.config'
import { resolvePwaThemeColors } from '@/lib/pwa'
import Document, { Head, Html, Main, NextScript } from 'next/document'

const normalizeResourceList = value => {
  if (!value) return []
  if (Array.isArray(value)) return value.filter(Boolean)
  return [value].filter(Boolean)
}

const getUrlOrigin = value => {
  if (!value || String(value).startsWith('/')) return null
  try {
    return new URL(value).origin
  } catch (_) {
    return null
  }
}

const initialChromeColors = resolvePwaThemeColors({
  themeId: BLOG.THEME,
  notionConfig: BLOG,
  fallbackLight: '#ffffff',
  fallbackDark: BLOG.BACKGROUND_DARK || '#000000'
})

// 预先设置深色模式的脚本内容
export const darkModeScript = `
(function() {
  var savedMode = null
  try {
    savedMode = localStorage.getItem('darkMode')
  } catch (e) {}

  var prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches

  var normalizeMode = function(value) {
    if (value === true || value === 'true' || value === 'dark') return 'dark'
    if (value === false || value === 'false' || value === 'light') return 'light'
    if (value === 'auto' || value === 'system') return 'system'
    return null
  }

  var queryMode = normalizeMode(
    new URLSearchParams(window.location.search).get('mode')
  )
  var defaultAppearance = normalizeMode(${JSON.stringify(
    BLOG.APPEARANCE || 'system'
  )}) || 'system'
  var appearanceMode =
    queryMode || normalizeMode(savedMode) || defaultAppearance
  var shouldBeDark =
    appearanceMode === 'dark' ||
    (appearanceMode === 'system' && prefersDark)

  var mode = shouldBeDark ? 'dark' : 'light'
  var bgColor = shouldBeDark ? '${initialChromeColors.dark}' : '${initialChromeColors.light}'
  var root = document.documentElement

  // 立即设置 html 元素的类与色板，防止首屏白闪
  root.classList.remove('dark', 'light')
  root.classList.add(mode)
  root.style.colorScheme = mode
  root.style.backgroundColor = bgColor

  var syncHeadMeta = function(name, content) {
    if (!document.head) return
    var meta = document.head.querySelector('meta[name="' + name + '"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', name)
      document.head.appendChild(meta)
    }
    if (meta.hasAttribute('media')) {
      meta.removeAttribute('media')
    }
    meta.setAttribute('content', content)
  }

  syncHeadMeta('theme-color', bgColor)
  syncHeadMeta('color-scheme', mode)
})()
`

// 获取字体URL列表
const fontUrls = normalizeResourceList(BLOG.FONT_URL)
const resourceOrigins = [
  getUrlOrigin(BLOG.NOTION_HOST),
  'https://images.unsplash.com',
  ...fontUrls.map(getUrlOrigin),
  getUrlOrigin(BLOG.FONT_AWESOME),
  getUrlOrigin(BLOG.BLOG_FAVICON)
].filter(Boolean)
const preconnectOrigins = [...new Set(resourceOrigins)]

class MyDocument extends Document {
  static async getInitialProps(ctx) {
    const initialProps = await Document.getInitialProps(ctx)
    return { ...initialProps }
  }

  render() {
    return (
      <Html lang={BLOG.LANG}>
        <Head>
          {/* Keep image requests domain-agnostic and compatible with CDNs that
              enable generic hotlink protection. */}
          <meta name='referrer' content='no-referrer' />
          {preconnectOrigins.map(origin => (
            <link key={`preconnect-${origin}`} rel='preconnect' href={origin} />
          ))}
          <link rel='dns-prefetch' href='//images.unsplash.com' />

          {/* 网页字体在 load 后的空闲时段启用：首屏先用系统字体，
              避免中文字体子集与 LCP 图片争抢带宽。 */}
          {fontUrls.map((url, index) => (
            <link
              key={`font-css-${index}`}
              id={`web-font-css-${index}`}
              rel='preload'
              as='style'
              href={url}
            />
          ))}
          {fontUrls.length > 0 && (
            <>
              <script
                dangerouslySetInnerHTML={{
                  __html:
                    "(function(){var a=function(){for(var i=0;;i++){var l=document.getElementById('web-font-css-'+i);if(!l)break;l.rel='stylesheet'}};var s=function(){if(window.requestIdleCallback){requestIdleCallback(a,{timeout:3000})}else{setTimeout(a,1500)}};if(document.readyState==='complete'){s()}else{window.addEventListener('load',s,{once:true})}})()"
                }}
              />
              <noscript>
                {fontUrls.map((url, index) => (
                  <link
                    key={`font-noscript-${index}`}
                    rel='stylesheet'
                    href={url}
                  />
                ))}
              </noscript>
            </>
          )}

          {/* Font Awesome 使用本地子集，并在自身 CSS 到达后立即启用。 */}
          {BLOG.FONT_AWESOME && (
            <>
              <style
                dangerouslySetInnerHTML={{
                  __html:
                    '.fa,.fas,.far,.fab,.fa-solid,.fa-regular,.fa-brands{display:inline-flex;width:1.25em;min-width:1.25em;height:1em;align-items:center;justify-content:center;text-align:center;line-height:1}'
                }}
              />
              <link
                id='font-awesome-css'
                rel='preload'
                as='style'
                href={BLOG.FONT_AWESOME}
              />
              <script
                dangerouslySetInnerHTML={{
                  __html:
                    "(function(){var l=document.getElementById('font-awesome-css');if(!l)return;var a=function(){l.rel='stylesheet'};l.addEventListener('load',a,{once:true});setTimeout(a,500)})()"
                }}
              />
              <noscript>
                <link rel='stylesheet' href={BLOG.FONT_AWESOME} />
              </noscript>
            </>
          )}

          {/* 预先设置深色模式，避免闪烁 */}
          <script dangerouslySetInnerHTML={{ __html: darkModeScript }} />
        </Head>

        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    )
  }
}

export default MyDocument
