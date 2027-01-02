import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { getPwaConfig, resolvePwaThemeColors } from '@/lib/pwa'
import { createSiteUrl, normalizeSiteUrl } from '@/lib/sitemap-utils'
import { isHttpLink } from '@/lib/utils'
import Head from 'next/head'
import { useRouter } from 'next/router'

export const serializeStructuredData = data =>
  JSON.stringify(data).replace(/</g, '\\u003c')

const resolveBrandSiteInfo = (siteInfo, siteMode) => {
  if (siteMode === 'seo') {
    return {
      ...siteInfo,
      title: 'Tangly SEO & GEO Lab',
      description:
        '30 秒同步检测独立站技术 SEO 漏水点与 ChatGPT/Gemini/Perplexity AI 引用就绪度（GEO），配套《2026 SEO & GEO 实战 12 讲》边学边测。'
    }
  }
  if (siteMode === 'starter') {
    return {
      ...siteInfo,
      title: 'Tangly Launchpad · 一人公司商业工场',
      description:
        '3 分钟推演一人公司 MVP 商业闭环与三级定价，严选交付 Tangly OS 商业官网套件、深度 SEO/GEO 体检包与 1v1 架构诊断。'
    }
  }
  return siteInfo
}

/**
 * 页面的Head头，有用于SEO
 * @param {*} param0
 * @returns
 */
const SEO = props => {
  const { children, siteInfo, post, NOTION_CONFIG } = props
  const PATH = siteConfig('PATH')
  const LINK = normalizeSiteUrl(
    (process.env.NEXT_PUBLIC_SITE_MODE ? process.env.NEXT_PUBLIC_LINK : null) ||
      siteConfig('LINK', siteInfo?.link, NOTION_CONFIG)
  )
  const SUB_PATH = siteConfig('SUB_PATH', '')
  const rssSubPath = String(SUB_PATH || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
  const rssUrl = createSiteUrl(
    rssSubPath ? `${LINK}/${rssSubPath}` : LINK,
    'rss/feed.xml'
  )
  let url = PATH?.length ? createSiteUrl(LINK, SUB_PATH) || LINK : LINK
  let image
  const router = useRouter()
  const globalState = useGlobal() || {}
  const isDarkMode = Boolean(globalState.isDarkMode)
  const activeTheme = globalState.theme
  const themeConfig = globalState.THEME_CONFIG
  const meta = getSEOMeta(props, router, globalState.locale)
  // 字体 CSS 由 _document.js 以 preload + requestIdleCallback 方式加载；
  // 此处仅探测 Google Fonts 以按需输出 dns-prefetch / preconnect 提示
  const webFontUrl = siteConfig('FONT_URL')
  const hasGoogleFontsUrl = containsGoogleFontsUrl(webFontUrl)

  // SEO关键词
  const KEYWORDS = siteConfig('KEYWORDS')
  let keywords = meta?.tags || KEYWORDS
  if (post?.tags && post?.tags?.length > 0) {
    keywords = post?.tags?.join(',')
  }
  if (meta) {
    const cleanMetaSlug = String(meta.slug || '').split('#')[0].split('?')[0]
    url = createSiteUrl(url, cleanMetaSlug) || url
    image = getAbsoluteImageUrl(meta.image || '/bg_image.jpg', LINK)
  }
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const isStandaloneCommercialMode = siteMode === 'seo' || siteMode === 'starter'
  const ENABLE_RSS = !isStandaloneCommercialMode && siteConfig('ENABLE_RSS')
  const resolvedSiteInfo = resolveBrandSiteInfo(siteInfo, siteMode)
  const canonicalUrl = String(url || LINK).split('#')[0].split('?')[0].replace(/\/+$/, '') || LINK
  const routerSearchParams = new URL(
    String(router?.asPath || '/'),
    'https://notionnext.local'
  ).searchParams
  const routerQuery = router?.query || {}
  const hasThemeQueryParam =
    Object.prototype.hasOwnProperty.call(routerQuery, 'theme') ||
    routerSearchParams.has('theme')
  const hasKeywordQueryParam =
    Object.prototype.hasOwnProperty.call(routerQuery, 'keyword') ||
    routerSearchParams.has('keyword')
  const robotsContent = hasThemeQueryParam || hasKeywordQueryParam
    ? 'noindex, follow'
    : meta?.robots || 'follow, index, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
  const TITLE = resolvedSiteInfo?.title || siteConfig('TITLE')
  const title = meta?.title || TITLE
  const description = meta?.description || `${resolvedSiteInfo?.description || ''}`
  const type = meta?.type === 'Post' ? 'article' : meta?.type || 'website'
  const language = router?.locale || siteConfig('LANG', 'zh-CN', NOTION_CONFIG)
  const lang = String(language).replace('-', '_') // Facebook OpenGraph 要 zh_CN 這樣的格式才抓得到語言
  const category = Array.isArray(meta?.category)
    ? meta?.category?.[0]
    : meta?.category || KEYWORDS // section 主要是像是 category 這樣的分類，Facebook 用這個來抓連結的分類
  const favicon = siteConfig('BLOG_FAVICON')
  const BACKGROUND_DARK = siteConfig('BACKGROUND_DARK', '', NOTION_CONFIG)

  const SEO_BAIDU_SITE_VERIFICATION = siteConfig(
    'SEO_BAIDU_SITE_VERIFICATION',
    null,
    NOTION_CONFIG
  )

  const SEO_GOOGLE_SITE_VERIFICATION = siteConfig(
    'SEO_GOOGLE_SITE_VERIFICATION',
    null,
    NOTION_CONFIG
  )

  const BLOG_FAVICON = siteConfig('BLOG_FAVICON', null, NOTION_CONFIG)
  const pwaEnabled = siteConfig('PWA_ENABLE', false, NOTION_CONFIG)
  const pwaConfig = pwaEnabled
    ? getPwaConfig({ siteInfo, notionConfig: NOTION_CONFIG })
    : null
  const chromeColors = resolvePwaThemeColors({
    themeId: activeTheme,
    notionConfig: NOTION_CONFIG,
    themeConfig,
    fallbackLight: pwaEnabled ? pwaConfig?.themeColor : '#ffffff',
    fallbackDark: BACKGROUND_DARK
  })
  const metaThemeColor = isDarkMode
    ? chromeColors.dark
    : pwaEnabled
      ? pwaConfig.themeColor
      : chromeColors.light

  const COMMENT_WEBMENTION_ENABLE = siteConfig(
    'COMMENT_WEBMENTION_ENABLE',
    null,
    NOTION_CONFIG
  )

  const COMMENT_WEBMENTION_HOSTNAME = siteConfig(
    'COMMENT_WEBMENTION_HOSTNAME',
    null,
    NOTION_CONFIG
  )
  const COMMENT_WEBMENTION_AUTH = siteConfig(
    'COMMENT_WEBMENTION_AUTH',
    null,
    NOTION_CONFIG
  )

  const FACEBOOK_PAGE = siteConfig('FACEBOOK_PAGE', null, NOTION_CONFIG)
  const TWITTER_SITE = siteConfig('TWITTER_SITE', '', NOTION_CONFIG)
  const TWITTER_CREATOR = siteConfig('TWITTER_CREATOR', '', NOTION_CONFIG)

  const AUTHOR = siteConfig('AUTHOR')
  return (
    <Head>
      <link rel='icon' href={favicon} />
      <title>{title}</title>
      <meta key='theme-color' name='theme-color' content={metaThemeColor} />
      <meta
        key='color-scheme'
        name='color-scheme'
        content={isDarkMode ? 'dark' : 'light'}
      />
      <meta
        key='viewport'
        name='viewport'
        content='width=device-width, initial-scale=1.0, maximum-scale=5.0, minimum-scale=1.0, viewport-fit=cover'
      />
      <meta name='robots' content={robotsContent} />
      <meta charSet='UTF-8' />
      <meta name='format-detection' content='telephone=no' />
      <meta name='mobile-web-app-capable' content='yes' />
      <meta name='apple-mobile-web-app-capable' content='yes' />
      <meta
        key='apple-mobile-web-app-status-bar-style'
        name='apple-mobile-web-app-status-bar-style'
        content={isDarkMode ? 'black' : 'default'}
      />
      <meta name='apple-mobile-web-app-title' content={title} />
      {pwaEnabled && (
        <>
          <link rel='manifest' href='/manifest.json' />
          <meta name='application-name' content={pwaConfig.name} />
          <link rel='apple-touch-icon' href={pwaConfig.icon} />
        </>
      )}

      {/* 搜索引擎验证 */}
      {SEO_GOOGLE_SITE_VERIFICATION && (
        <meta
          name='google-site-verification'
          content={SEO_GOOGLE_SITE_VERIFICATION}
        />
      )}
      {SEO_BAIDU_SITE_VERIFICATION && (
        <meta
          name='baidu-site-verification'
          content={SEO_BAIDU_SITE_VERIFICATION}
        />
      )}

      {/* 基础SEO元数据 */}
      {router.route !== '/404' && <link rel='canonical' href={canonicalUrl} />}
      {/* RSS 自动发现：浏览器地址栏与阅读器依赖此声明 */}
      {ENABLE_RSS && rssUrl && (
        <link
          rel='alternate'
          type='application/rss+xml'
          title={`${TITLE} RSS`}
          href={rssUrl}
        />
      )}
      {/* GEO: LLM 站内索引发现 */}
      {LINK && (
        <link
          rel='alternate'
          type='text/plain'
          title={`${TITLE} LLMs.txt`}
          href={createSiteUrl(LINK, 'llms.txt')}
        />
      )}
      {/* AI 友好：单篇文章 / 页面 Markdown 源码自动发现 */}
      {LINK &&
        post?.slug &&
        !post?.password &&
        process.env.NEXT_PUBLIC_STATIC_EXPORT !== 'true' && (
        <link
          rel='alternate'
          type='text/markdown'
          title={`${title} (Markdown)`}
          href={createSiteUrl(
            LINK,
            `api/post/markdown?slug=${encodeURIComponent(String(post.slug))}&locale=${encodeURIComponent(router.locale || '')}`
          )}
        />
      )}
      <meta name='keywords' content={keywords} />
      <meta name='description' content={description} />
      <meta name='author' content={AUTHOR} />
      <meta name='generator' content='NotionNext' />

      {/* 语言和地区 */}
      <meta httpEquiv='content-language' content={language} />
      <meta name='geo.region' content={siteConfig('GEO_REGION', 'CN')} />
      <meta name='geo.country' content={siteConfig('GEO_COUNTRY', 'CN')} />
      {/* Open Graph 元数据 */}
      <meta property='og:locale' content={lang} />
      <meta property='og:title' content={title} />
      <meta property='og:description' content={description} />
      <meta property='og:url' content={canonicalUrl} />
      <meta property='og:image' content={image} />
      <meta property='og:image:width' content='1200' />
      <meta property='og:image:height' content='630' />
      <meta property='og:image:alt' content={title} />
      <meta property='og:site_name' content={TITLE} />
      <meta property='og:type' content={type} />

      {/* Twitter Card 元数据 */}
      <meta name='twitter:card' content='summary_large_image' />
      {TWITTER_SITE && <meta name='twitter:site' content={TWITTER_SITE} />}
      {TWITTER_CREATOR && (
        <meta name='twitter:creator' content={TWITTER_CREATOR} />
      )}
      <meta name='twitter:title' content={title} />
      <meta name='twitter:description' content={description} />
      <meta name='twitter:image' content={image} />
      <meta name='twitter:image:alt' content={title} />

      {BLOG_FAVICON && BLOG_FAVICON !== favicon && (
        <link rel='shortcut icon' href={BLOG_FAVICON} />
      )}

      {COMMENT_WEBMENTION_ENABLE && (
        <>
          <link
            rel='webmention'
            href={`https://webmention.io/${COMMENT_WEBMENTION_HOSTNAME}/webmention`}
          />
          <link
            rel='pingback'
            href={`https://webmention.io/${COMMENT_WEBMENTION_HOSTNAME}/xmlrpc`}
          />
          {COMMENT_WEBMENTION_AUTH && (
            <link href={COMMENT_WEBMENTION_AUTH} rel='me' />
          )}
        </>
      )}

      {/* 文章特定元数据 */}
      {meta?.type === 'Post' && (
        <>
          {meta.publishTime && (
            <meta
              property='article:published_time'
              content={meta.publishTime}
            />
          )}
          {meta.modifiedTime && (
            <meta
              property='article:modified_time'
              content={meta.modifiedTime}
            />
          )}
          <meta property='article:author' content={AUTHOR} />
          <meta property='article:section' content={category} />
          <meta property='article:tag' content={keywords} />
          {FACEBOOK_PAGE && (
            <meta property='article:publisher' content={FACEBOOK_PAGE} />
          )}
        </>
      )}

      {/* 结构化数据 */}
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{
          __html: serializeStructuredData(
            generateStructuredData(
              { ...meta, language },
              siteInfo,
              canonicalUrl,
              image,
              AUTHOR,
              LINK
            )
          )
        }}
      />
      {meta?.type === 'Post' && (
        <script
          type='application/ld+json'
          dangerouslySetInnerHTML={{
            __html: serializeStructuredData(
              generateBreadcrumbStructuredData(meta, TITLE, canonicalUrl, LINK)
            )
          }}
        />
      )}

      {/* DNS预取和预连接 */}
      {hasGoogleFontsUrl && (
        <link rel='dns-prefetch' href='//fonts.googleapis.com' />
      )}
      {siteConfig('ANALYTICS_GOOGLE_ID', null, NOTION_CONFIG) && (
        <>
          <link rel='dns-prefetch' href='//www.google-analytics.com' />
          <link rel='dns-prefetch' href='//www.googletagmanager.com' />
        </>
      )}
      {hasGoogleFontsUrl && (
        <link
          rel='preconnect'
          href='https://fonts.gstatic.com'
          crossOrigin='anonymous'
        />
      )}

      {children}
    </Head>
  )
}

/**
 * 生成结构化数据
 * @param {*} meta
 * @param {*} siteInfo
 * @param {*} url
 * @param {*} image
 * @param {*} author
 * @returns
 */
export const generateStructuredData = (
  meta,
  siteInfo,
  url,
  image,
  author,
  siteUrl
) => {
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const resolvedBrandInfo = resolveBrandSiteInfo(siteInfo, siteMode)
  const brandTitle = resolvedBrandInfo?.title
  const brandDescription = resolvedBrandInfo?.description
  const baseData = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: brandTitle,
    description: brandDescription,
    url: siteUrl,
    ...(meta?.language ? { inLanguage: meta.language } : {}),
    author: {
      '@type': 'Person',
      name: author,
      ...(siteUrl ? { url: siteUrl } : {})
    },
    publisher: {
      '@type': 'Organization',
      name: brandTitle,
      logo: {
        '@type': 'ImageObject',
        url: getAbsoluteImageUrl(siteInfo?.icon, siteUrl)
      }
    },
    ...(siteUrl
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: `${normalizeSiteUrl(siteUrl)}/search?s={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        }
      : {})
  }

  // 如果是文章页面，添加文章结构化数据
  if (meta?.type === 'Post') {
    const wordCount = Number(meta?.wordCount)
    const readTime = Number(meta?.readTime)
    return {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: meta.title,
      description: meta.description,
      image: image,
      url: url,
      ...(meta?.language ? { inLanguage: meta.language } : {}),
      isAccessibleForFree: meta?.passwordProtected !== true,
      datePublished: meta.publishTime,
      dateModified: meta.modifiedTime || meta.publishTime,
      author: {
        '@type': 'Person',
        name: author,
        ...(siteUrl ? { url: siteUrl } : {})
      },
      publisher: {
        '@type': 'Organization',
        name: siteInfo?.title,
        logo: {
          '@type': 'ImageObject',
          url: getAbsoluteImageUrl(siteInfo?.icon, siteUrl)
        }
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': url
      },
      keywords: meta.tags?.join(', '),
      articleSection: meta.category,
      ...(Number.isFinite(wordCount) && wordCount > 0 ? { wordCount } : {}),
      ...(Number.isFinite(readTime) && readTime > 0
        ? { timeRequired: `PT${Math.max(1, Math.round(readTime))}M` }
        : {})
    }
  }

  return baseData
}

/**
 * 生成文章面包屑结构化数据（SEO 富摘要 + GEO 层级语义）
 */
export const generateBreadcrumbStructuredData = (
  meta,
  siteTitle,
  articleUrl,
  siteUrl
) => {
  const normalizedSiteUrl = normalizeSiteUrl(siteUrl)
  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: siteTitle || 'Home',
      item: normalizedSiteUrl
    }
  ]

  const category = Array.isArray(meta?.category)
    ? meta.category[0]
    : meta?.category
  if (category) {
    items.push({
      '@type': 'ListItem',
      position: items.length + 1,
      name: category,
      item: createSiteUrl(
        normalizedSiteUrl,
        `category/${encodeURIComponent(category)}`
      )
    })
  }

  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: meta?.title || articleUrl,
    item: articleUrl
  })

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items
  }
}

const containsGoogleFontsUrl = fontUrl => {
  const urls = Array.isArray(fontUrl) ? fontUrl : [fontUrl]

  return urls.filter(Boolean).some(url => {
    try {
      return new URL(url).hostname === 'fonts.googleapis.com'
    } catch {
      return false
    }
  })
}

const getAbsoluteImageUrl = (image, siteUrl) => {
  if (typeof image !== 'string') return ''

  const rawImage = image.trim()
  if (!rawImage) return ''
  if (isHttpLink(rawImage) || rawImage.startsWith('data:')) {
    return rawImage
  }

  return createSiteUrl(siteUrl, rawImage) || rawImage
}

const getIsoTime = value => {
  if (!value) return undefined

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined

  return date.toISOString()
}

/**
 * 获取SEO信息
 * @param {*} props
 * @param {*} router
 */
const getSEOMeta = (props, router, locale) => {
  const { post, siteInfo, tag, category, page } = props
  const keyword = router?.query?.keyword || router?.query?.s

  const TITLE = siteConfig('TITLE')
  switch (router.route) {
    case '/': {
      const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
      if (siteMode === 'seo') {
        return {
          title: 'Tangly SEO & GEO Lab | AI 时代独立站实时体检舱与 12 讲实战手册',
          description:
            '30 秒同步检测独立站技术 SEO 漏水点与 ChatGPT/Gemini/Perplexity AI 引用就绪度（GEO），配套《2026 SEO & GEO 实战 12 讲》边学边测。',
          image: `${siteInfo?.pageCover || '/images/default.png'}`,
          slug: '',
          type: 'website'
        }
      }
      if (siteMode === 'starter') {
        return {
          title: 'Tangly Launchpad · 一人公司商业工场 | 3 分钟 MVP 沙盒与商业官网套件',
          description:
            '3 分钟推演一人公司 MVP 商业闭环与三级定价，严选交付 Tangly OS 商业官网套件、深度 SEO/GEO 体检包与 1v1 架构诊断。',
          image: `${siteInfo?.pageCover || '/images/default.png'}`,
          slug: '',
          type: 'website'
        }
      }
      return {
        title: `${siteInfo?.title} | ${siteInfo?.description}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: '',
        type: 'website'
      }
    }
    case '/archive':
      return {
        title: `${locale.NAV.ARCHIVE} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'archive',
        type: 'website'
      }
    case '/page/[page]':
      return {
        title: `${page} | Page | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'page/' + page,
        type: 'website'
      }
    case '/category/[category]':
      return {
        title: `${category} | ${locale.COMMON.CATEGORY} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        slug: 'category/' + category,
        image: `${siteInfo?.pageCover}`,
        type: 'website'
      }
    case '/category/[category]/page/[page]':
      return {
        title: `${category} | ${locale.COMMON.CATEGORY} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        slug: 'category/' + category,
        image: `${siteInfo?.pageCover}`,
        type: 'website'
      }
    case '/tag/[tag]':
    case '/tag/[tag]/page/[page]':
      return {
        title: `${tag} | ${locale.COMMON.TAGS} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'tag/' + tag,
        type: 'website'
      }
    case '/search':
      return {
        title: `${keyword || ''}${keyword ? ' | ' : ''}${locale.NAV.SEARCH} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'search',
        robots: 'noindex, follow',
        type: 'website'
      }
    case '/search/[keyword]':
    case '/search/[keyword]/page/[page]':
      return {
        title: `${keyword || ''}${keyword ? ' | ' : ''}${locale.NAV.SEARCH} | ${siteInfo?.title}`,
        description: TITLE,
        image: `${siteInfo?.pageCover}`,
        slug: 'search/' + (keyword || ''),
        robots: 'noindex, follow',
        type: 'website'
      }
    case '/playbook/[slug]':
      return {
        title: post
          ? `${post?.title} | Tangly SEO & GEO Lab`
          : 'Tangly SEO & GEO Lab',
        description: post?.summary || siteInfo?.description,
        type: 'Post',
        slug: post?.slug
          ? String(post.slug).replace(/^\/+/, '').startsWith('playbook/')
            ? String(post.slug).replace(/^\/+/, '')
            : `playbook/${String(post.slug).replace(/^\/+/, '')}`
          : 'playbook',
        image: post?.pageCoverThumbnail || `${siteInfo?.pageCover}`,
        category: post?.moduleTitle || post?.category || 'SEO & GEO 实战',
        tags: post?.tags || ['SEO', 'GEO', 'llms.txt', 'NotionNext'],
        publishDay: post?.publishDay,
        lastEditedDay: post?.lastEditedDay
      }
    case '/orders/lookup': {
      const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
      const brandName =
        siteMode === 'seo'
          ? 'Tangly SEO & GEO Lab'
          : siteMode === 'starter'
            ? 'Tangly Launchpad'
            : siteInfo?.title || 'Tangly 1024'
      return {
        title: `已购订单与交付提取中心 | ${brandName}`,
        description: '凭订单邮箱或提取凭证码自助找回已购报告、Credits 额度与商业源码套件。',
        image: `${siteInfo?.pageCover || '/images/default.png'}`,
        slug: 'orders/lookup',
        robots: 'noindex, follow',
        type: 'website'
      }
    }
    case '/404': {
      const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
      const resolvedBrandTitle = resolveBrandSiteInfo(siteInfo, siteMode)?.title
      return {
        title: `${resolvedBrandTitle} | ${locale.NAV.PAGE_NOT_FOUND}`,
        image: `${siteInfo?.pageCover}`,
        robots: 'noindex, nofollow'
      }
    }
    case '/tag':
      return {
        title: `${locale.COMMON.TAGS} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'tag',
        type: 'website'
      }
    case '/category':
      return {
        title: `${locale.COMMON.CATEGORY} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'category',
        type: 'website'
      }
    default:
      const category = Array.isArray(post?.category)
        ? post?.category?.[0]
        : post?.category
      return {
        title: post
          ? `${post?.title} | ${siteInfo?.title}`
          : `${siteInfo?.title} | loading`,
        description: post?.summary,
        type: post?.type,
        slug: post?.slug,
        image: post?.pageCoverThumbnail || `${siteInfo?.pageCover}`,
        category,
        tags: post?.tags,
        publishDay: post?.publishDay,
        lastEditedDay: post?.lastEditedDay,
        wordCount: post?.wordCount,
        readTime: post?.readTime,
        passwordProtected: Boolean(post?.password),
        publishTime:
          getIsoTime(post?.publishDate) || getIsoTime(post?.date?.start_date),
        modifiedTime: getIsoTime(post?.lastEditedTime || post?.lastEditedDate)
      }
  }
}

export default SEO
