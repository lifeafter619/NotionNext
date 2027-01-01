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
const fontAwesomeSubsetRoot = BLOG.FONT_AWESOME?.endsWith(
  '/vendor/fontawesome-subset/css/all.min.css'
)
  ? BLOG.FONT_AWESOME.slice(0, -'/css/all.min.css'.length)
  : null
const fontAwesomeSubsetPreloads = fontAwesomeSubsetRoot
  ? ['fa-solid-900.woff2', 'fa-regular-400.woff2', 'fa-brands-400.woff2'].map(
      file => `${fontAwesomeSubsetRoot}/webfonts/${file}`
    )
  : []
const corsPreconnectOrigins = [
  ...new Set(
    [...fontUrls.map(getUrlOrigin), getUrlOrigin(BLOG.FONT_AWESOME)].filter(
      Boolean
    )
  )
]
const imagePreconnectOrigins = [
  ...new Set(
    [getUrlOrigin(BLOG.NOTION_HOST), getUrlOrigin(BLOG.BLOG_FAVICON)].filter(
      origin => origin && !corsPreconnectOrigins.includes(origin)
    )
  )
]

// Strip post.articleHtml from the SSR <script id="__NEXT_DATA__"> payload so
// initial HTML never sends the rendered article body twice. /_next/data/*.json
// keeps post.articleHtml intact for client-side SPA navigation.
const SlimNextScript =
  typeof NextScript === 'function' && NextScript.prototype?.render
    ? class SlimNextScript extends NextScript {
        render() {
          const originalNextData = this.context?.__NEXT_DATA__
          const pageProps = originalNextData?.props?.pageProps
          const post = pageProps?.post
          if (
            post &&
            typeof post.articleHtml === 'string' &&
            post.articleHtml.length > 0
          ) {
            const { articleHtml: _stripped, ...slimPost } = post
            slimPost.__ssrArticleHtml = true
            const prevContext = this.context
            this.context = {
              ...prevContext,
              __NEXT_DATA__: {
                ...originalNextData,
                props: {
                  ...originalNextData.props,
                  pageProps: {
                    ...pageProps,
                    post: slimPost
                  }
                }
              }
            }
            try {
              return super.render()
            } finally {
              this.context = prevContext
            }
          }
          return super.render()
        }
      }
    : NextScript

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
          {imagePreconnectOrigins.map(origin => (
            <link key={`preconnect-${origin}`} rel='preconnect' href={origin} />
          ))}
          {corsPreconnectOrigins.map(origin => (
            <link
              key={`preconnect-cors-${origin}`}
              rel='preconnect'
              href={origin}
              crossOrigin='anonymous'
            />
          ))}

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

          {/* Load icon styles without blocking the article's first paint. */}
          {BLOG.FONT_AWESOME && (
            <>
              {fontAwesomeSubsetPreloads.map(url => (
                <link
                  key={`font-awesome-preload-${url}`}
                  rel='preload'
                  as='font'
                  type='font/woff2'
                  href={url}
                  fetchPriority={
                    url.endsWith('fa-brands-400.woff2') ? 'low' : 'high'
                  }
                  crossOrigin='anonymous'
                />
              ))}
              <link
                id='font-awesome-css'
                rel='preload'
                as='style'
                href={BLOG.FONT_AWESOME}
              />
              <script
                dangerouslySetInnerHTML={{
                  __html:
                    "(function(){var l=document.getElementById('font-awesome-css');if(!l)return;var a=function(){if(l.rel!=='stylesheet')l.rel='stylesheet'};if(window.performance&&performance.getEntriesByName&&performance.getEntriesByName(l.href).length>0){a();return}l.addEventListener('load',a,{once:true});setTimeout(a,500)})()"
                }}
              />
              <noscript>
                <link rel='stylesheet' href={BLOG.FONT_AWESOME} />
              </noscript>
              <style
                dangerouslySetInnerHTML={{
                  __html:
                    '.fa,.fas,.far,.fab,.fa-solid,.fa-regular,.fa-brands{display:inline-flex;width:1.25em;min-width:1.25em;height:1em;align-items:center;justify-content:center;text-align:center;line-height:1}'
                }}
              />
            </>
          )}

          {/* 预先设置深色模式，避免闪烁 */}
          <script dangerouslySetInnerHTML={{ __html: darkModeScript }} />
        </Head>

        <body>
          <Main />
          <SlimNextScript />
        </body>
      </Html>
    )
  }
}

export default MyDocument
