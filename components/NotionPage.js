import { siteConfig } from '@/lib/config'
import BLOG from '@/blog.config'
import { compressImage } from '@/lib/db/notion/mapImage'
import {
  isBrowser,
  loadExternalResource,
  getImageSrc,
  safeLocalStorageGet
} from '@/lib/utils'
import { useImageViewerContext } from '@/lib/ImageViewerContext'
import { blockMapHasCode } from '@/lib/db/notion/cleanBlockMapForClient'
import {
  cleanBlocksForRender,
  proxyNotionVideoUrls
} from '@/lib/db/notion/prepareBlocksForRender'
import LazyImage from '@/components/LazyImage'
import { retryNotionAssetElement } from '@/lib/notionAssetFallback'
import {
  bindNotionHashScrollHandler,
  scrollToNotionHeading
} from '@/lib/utils/notionHashScroll'
import {
  collectContentImageMeta,
  resolveNotionImageDimensions
} from '@/lib/notionImageMeta'
import {
  prepareArticleFileLinks,
  triggerNotionFileDownload,
  warmNotionFileProxy
} from '@/lib/utils/fileDownload'
import dynamic from 'next/dynamic'
import Head from 'next/head'
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useState
} from 'react'

export {
  cleanBlocksForRender,
  proxyNotionVideoUrls
} from '@/lib/db/notion/prepareBlocksForRender'
export {
  DeferredCode,
  DeferredEquation,
  scheduleDeferredEquationRender
} from '@/components/NotionDeferredBlocks'
export { getOriginalNotionImageSource } from '@/lib/notionAssetUrl'
export { collectContentImageMeta, resolveNotionImageDimensions }

const NotionImageMetaContext = createContext(null)
const LONG_ARTICLE_BLOCK_THRESHOLD = 300

// Cache captured SSR article HTML across client-side back/forward navigations
// when __NEXT_DATA__ stripped post.articleHtml to eliminate wire duplication.
const ssrArticleHtmlCache = new Map()

export const isLongArticleBlockMap = blockMap => {
  const compactBlockIds = blockMap?.__compact_block_ids
  const blockCount = Array.isArray(compactBlockIds)
    ? compactBlockIds.length
    : Object.keys(blockMap?.block || {}).length
  return blockCount >= LONG_ARTICLE_BLOCK_THRESHOLD
}

const ReadingPositionSaver = dynamic(
  () => import('@/components/ReadingPositionSaver'),
  { ssr: false }
)
const NotionPageStyles = dynamic(
  () => import('@/components/NotionPageStyles'),
  { ssr: true, loading: () => null }
)
const NotionKatexStyles = dynamic(
  () => import('@/components/NotionKatexStyles'),
  { ssr: true, loading: () => null }
)
const NotionPageInteractive = dynamic(
  () => import('@/components/NotionPageInteractive'),
  { ssr: true }
)
const OriginalityProof = dynamic(() => import('./OriginalityProof'), {
  ssr: true
})
const PrismMac = dynamic(() => import('@/components/PrismMac'), {
  ssr: false
})
const AdEmbed = dynamic(
  () => import('@/components/GoogleAdsense').then(m => m.AdEmbed),
  { ssr: true }
)

function resolveStaticArticleHtml(post, bodyId) {
  if (typeof post?.articleHtml === 'string' && post.articleHtml.length > 0) {
    if (post.id) ssrArticleHtmlCache.set(post.id, post.articleHtml)
    return post.articleHtml
  }
  if (post?.id && ssrArticleHtmlCache.has(post.id)) {
    return ssrArticleHtmlCache.get(post.id)
  }
  if (typeof document !== 'undefined' && post?.__ssrArticleHtml) {
    const el = document.getElementById(bodyId)
    if (el) {
      const html = el.innerHTML
      if (post.id && html) ssrArticleHtmlCache.set(post.id, html)
      return html
    }
  }
  return null
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()
}

async function probeStaticFileLink(proxyHref, fallbackHref, element) {
  await triggerNotionFileDownload({ proxyHref, fallbackHref, element })
}

/**
 * 整个站点的核心组件
 * 优先走零水合服务端静态 HTML 渲染（0 KB react-notion-x 客户端包体）；
 * 含交互数据库 / 公告 / 解锁后正文时按需降级至 NotionPageInteractive。
 */
const NotionPage = ({ post, className, contentId = 'notion-article' }) => {
  const POST_DISABLE_GALLERY_CLICK = siteConfig('POST_DISABLE_GALLERY_CLICK')
  const POST_DISABLE_DATABASE_CLICK = siteConfig('POST_DISABLE_DATABASE_CLICK')
  const SPOILER_TEXT_TAG = siteConfig('SPOILER_TEXT_TAG')
  const IMAGE_ZOOM_IN_WIDTH = siteConfig('IMAGE_ZOOM_IN_WIDTH', 1200)
  const READING_PROGRESS_SAVE = siteConfig('READING_PROGRESS_SAVE', true)
  const ADSENSE_GOOGLE_ID = siteConfig('ADSENSE_GOOGLE_ID')

  const { openViewer } = useImageViewerContext()
  const staticBodyId = `${contentId}-body`
  const staticHtml = resolveStaticArticleHtml(post, staticBodyId)
  const isStaticMode = typeof staticHtml === 'string' && staticHtml.length > 0
  const articleMeta = post?.articleMeta

  const hasCode = useMemo(() => {
    if (articleMeta) return Boolean(articleMeta.hasCode || articleMeta.hasMermaid)
    return blockMapHasCode(post?.blockMap || post)
  }, [articleMeta, post])

  const hasEquation = Boolean(articleMeta?.hasEquation)
  const hasMermaid = Boolean(articleMeta?.hasMermaid)

  const isLongArticle = useMemo(() => {
    if (articleMeta && Number.isFinite(articleMeta.blockCount)) {
      return articleMeta.blockCount >= LONG_ARTICLE_BLOCK_THRESHOLD
    }
    return isLongArticleBlockMap(post?.blockMap || post)
  }, [articleMeta, post])

  // 静态模式下 Prism 已在构建期高亮，仅当文章含 Mermaid 时才按需加载客户端增强
  const needsClientPrism = isStaticMode ? hasMermaid : hasCode && !isLongArticle
  const [showPrismEnhancements, setShowPrismEnhancements] = useState(false)

  useEffect(() => {
    if (!needsClientPrism) {
      setShowPrismEnhancements(false)
      return undefined
    }

    let idleId = null
    const timerId = setTimeout(() => setShowPrismEnhancements(true), 1500)
    if (typeof window !== 'undefined' && window.requestIdleCallback) {
      clearTimeout(timerId)
      idleId = window.requestIdleCallback(
        () => setShowPrismEnhancements(true),
        { timeout: 1500 }
      )
    }

    return () => {
      clearTimeout(timerId)
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
    }
  }, [needsClientPrism])

  // 统一事件委托：代码复制、图片灯箱、文件代理兜底
  const handleArticleClick = useCallback(
    e => {
      const target = e.target

      // 1. 静态代码块一键复制
      const copyButton = target?.closest?.('.notion-code-copy-button')
      if (copyButton && isStaticMode) {
        e.preventDefault()
        e.stopPropagation()
        const pre = copyButton.closest('pre.notion-code')
        const codeText = pre?.querySelector('code')?.textContent || ''
        void copyTextToClipboard(codeText)
          .then(() => {
            const wrapper = copyButton.parentElement
            if (!wrapper) return
            let tooltip = wrapper.querySelector('.notion-code-copy-tooltip')
            if (!tooltip) {
              tooltip = document.createElement('div')
              tooltip.className = 'notion-code-copy-tooltip'
              tooltip.innerHTML = '<div>Copied</div>'
              wrapper.appendChild(tooltip)
            }
            window.setTimeout(() => tooltip?.remove(), 1200)
          })
          .catch(() => {})
        return
      }

      // 2. 静态文件代理点击探测回退（若进入文章时已预热就绪，直接放行原生 0ms 下载）
      const fileLink = target?.closest?.('a.notion-file-link[data-notion-file-fallback]')
      if (
        fileLink &&
        isStaticMode &&
        !e.defaultPrevented &&
        e.button === 0 &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        !e.altKey
      ) {
        if (fileLink.getAttribute('data-notion-file-ready')) {
          return
        }
        const proxyHref =
          fileLink.getAttribute('data-notion-file-proxy') ||
          fileLink.getAttribute('href')
        const fallbackHref = fileLink.getAttribute('data-notion-file-fallback')
        if (proxyHref && fallbackHref) {
          e.preventDefault()
          void probeStaticFileLink(proxyHref, fallbackHref, fileLink)
          return
        }
      }

      // 3. 图片灯箱放大
      if (target?.tagName === 'IMG' && target.closest('.notion-asset-wrapper')) {
        e.preventDefault()
        e.stopPropagation()

        const article = document.getElementById(contentId)
        let allImages = Array.from(
          article?.querySelectorAll('.notion-asset-wrapper img') || []
        )

        const sideRight = document.getElementById('sideRight')
        const sideBar = document.getElementById('sideBar')
        allImages = allImages.filter(img => {
          if (sideRight && sideRight.contains(img)) return false
          if (sideBar && sideBar.contains(img)) return false
          return true
        })

        const imageList = allImages.map(img => {
          const src = getImageSrc(img)
          let highResSrc = src
          try {
            const urlObj = new URL(src)
            urlObj.searchParams.delete('width')
            urlObj.searchParams.delete('height')
            urlObj.searchParams.delete('quality')
            urlObj.searchParams.delete('fmt')
            urlObj.searchParams.delete('fm')
            urlObj.searchParams.delete('crop')
            urlObj.searchParams.delete('fit')
            if (src.includes('unsplash.com')) {
              urlObj.searchParams.set('q', '100')
            }
            highResSrc = urlObj.toString()
          } catch {
            // ignore
          }
          return {
            src,
            alt: img.getAttribute('alt') || '',
            highResSrc
          }
        })

        const currentSrc = getImageSrc(target)
        let currentIndex = imageList.findIndex(item => item.src === currentSrc)
        if (currentIndex === -1) {
          currentIndex = imageList.findIndex(
            item => item.highResSrc === currentSrc
          )
        }
        if (currentIndex === -1) currentIndex = 0

        openViewer(imageList, currentIndex)
      }
    },
    [contentId, isStaticMode, openViewer]
  )

  useEffect(() => {
    autoScrollToHash()
  }, [])

  useEffect(() => {
    return bindNotionHashScrollHandler()
  }, [post])

  useEffect(() => {
    if (!isBrowser) return

    const article = document.getElementById(contentId)
    if (!article) return

    const handleArticleMediaError = event => {
      retryNotionArticleAsset(event.target, BLOG.NOTION_HOST)
    }

    article.addEventListener('error', handleArticleMediaError, true)
    return () => {
      article.removeEventListener('error', handleArticleMediaError, true)
    }
  }, [contentId, post])

  // 进入文章后在空闲时段预先把站内附件直链准备好，访客点击即可 0ms 下载
  useEffect(() => {
    if (!isBrowser || !isStaticMode) return undefined
    const root = document.getElementById(contentId)
    if (!root) return undefined

    let cancelPrepare = () => {}
    let idleId = null
    let timerId = null

    const run = () => {
      cancelPrepare = prepareArticleFileLinks(root)
    }

    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(run, { timeout: 800 })
    } else {
      timerId = window.setTimeout(run, 150)
    }

    return () => {
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
      cancelPrepare()
    }
  }, [contentId, isStaticMode, post?.id])

  // 静态模式下 alt 已在服务端生成，跳过客户端 DOM 扫描
  useEffect(() => {
    if (!isBrowser || isStaticMode) return
    const applyFallbackAlts = () => {
      const root = document.getElementById(contentId)
      if (!root) return
      const fallbackTitle = post?.title
        ? `${post.title} 配图`
        : `${siteConfig('TITLE') || '文章'} 配图`
      const imgs = root.querySelectorAll('img')
      imgs.forEach((img, idx) => {
        const currentAlt = (img.getAttribute('alt') || '').trim()
        if (
          !currentAlt ||
          currentAlt === 'notion image' ||
          currentAlt === 'Lazy loaded image'
        ) {
          img.setAttribute('alt', `${fallbackTitle} #${idx + 1}`)
        }
      })
    }

    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(applyFallbackAlts, {
        timeout: 2000
      })
      return () => window.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(applyFallbackAlts, 300)
    return () => window.clearTimeout(timer)
  }, [contentId, isStaticMode, post?.title, post?.id])

  useEffect(() => {
    if (isStaticMode) return undefined
    let cleanupGalleryImg = () => {}

    if (POST_DISABLE_GALLERY_CLICK) {
      cleanupGalleryImg = processGalleryImg(openViewer, IMAGE_ZOOM_IN_WIDTH)
    }

    if (POST_DISABLE_DATABASE_CLICK) {
      processDisableDatabaseUrl()
    }

    return () => {
      cleanupGalleryImg()
    }
  }, [
    isStaticMode,
    post,
    POST_DISABLE_GALLERY_CLICK,
    POST_DISABLE_DATABASE_CLICK,
    openViewer,
    IMAGE_ZOOM_IN_WIDTH
  ])

  useEffect(() => {
    if (SPOILER_TEXT_TAG) {
      import('lodash/escapeRegExp').then(escapeRegExp => {
        Promise.all([
          loadExternalResource('/js/spoilerText.js', 'js'),
          loadExternalResource('/css/spoiler-text.css', 'css')
        ]).then(() => {
          window.textToSpoiler &&
            window.textToSpoiler(escapeRegExp.default(SPOILER_TEXT_TAG))
        })
      })
    }

    if (isStaticMode) return undefined

    const timer = setTimeout(() => {
      const elements = document.querySelectorAll(
        '.notion-collection-page-properties'
      )
      elements?.forEach(element => {
        element?.remove()
      })
    }, 1000)

    return () => clearTimeout(timer)
  }, [isStaticMode, post, SPOILER_TEXT_TAG])

  const cleanBlockMap = useMemo(() => {
    if (isStaticMode) return null
    return post?.blockMap
      ? proxyNotionVideoUrls(
          cleanBlocksForRender(post.blockMap),
          BLOG.NOTION_HOST
        )
      : post?.blockMap
  }, [isStaticMode, post?.blockMap])

  const enableReadingPosition = useMemo(() => {
    return shouldEnableReadingPositionSaver(post, READING_PROGRESS_SAVE)
  }, [post, READING_PROGRESS_SAVE])

  // Only load ReadingPositionSaver immediately when a saved position exists;
  // on fresh visits, defer loading until the reader scrolls past 80px.
  const [mountReadingSaver, setMountReadingSaver] = useState(false)
  useEffect(() => {
    if (!enableReadingPosition || !post?.id) {
      setMountReadingSaver(false)
      return undefined
    }
    if (safeLocalStorageGet(`reading-position-${post.id}`) || window.scrollY > 80) {
      setMountReadingSaver(true)
      return undefined
    }
    setMountReadingSaver(false)
    const onScroll = () => {
      if (window.scrollY > 80) {
        window.removeEventListener('scroll', onScroll)
        setMountReadingSaver(true)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [enableReadingPosition, post?.id])

  const imageMeta = useMemo(
    () =>
      isStaticMode
        ? null
        : {
            ...collectContentImageMeta(cleanBlockMap, post?.id),
            prioritizeFirst: contentId === 'notion-article' && !isLongArticle
          },
    [cleanBlockMap, contentId, isLongArticle, isStaticMode, post?.id]
  )

  const articleClassName = [
    'mx-auto overflow-hidden',
    className,
    isLongArticle && 'notion-article--long'
  ]
    .filter(Boolean)
    .join(' ')

  const hasInteractiveBlocks = Boolean(
    !isStaticMode &&
      cleanBlockMap?.block &&
      Object.keys(cleanBlockMap.block).length > 0
  )

  return (
    <>
      {contentId === 'notion-article' && articleMeta?.firstImage?.src && (
        <Head>
          <link
            key='article-lcp-image'
            rel='preload'
            as='image'
            href={articleMeta.firstImage.src}
            imageSrcSet={articleMeta.firstImage.srcSet}
            imageSizes={articleMeta.firstImage.sizes}
            fetchPriority='high'
          />
        </Head>
      )}
      <div
        id={contentId}
        className={articleClassName}
        onPointerOver={e => {
          if (!isStaticMode) return
          const fileLink = e.target?.closest?.(
            'a.notion-file-link[data-notion-file-fallback]'
          )
          if (!fileLink || fileLink.getAttribute('data-notion-file-ready')) return
          const proxyHref =
            fileLink.getAttribute('data-notion-file-proxy') ||
            fileLink.getAttribute('href')
          const fallbackHref = fileLink.getAttribute('data-notion-file-fallback')
          if (proxyHref) void warmNotionFileProxy(proxyHref, fallbackHref)
        }}
        onClick={handleArticleClick}>
        {(isStaticMode || hasInteractiveBlocks) && <NotionPageStyles />}
        {hasEquation && <NotionKatexStyles />}

        {isStaticMode ? (
          <div
            id={staticBodyId}
            dangerouslySetInnerHTML={{ __html: staticHtml }}
          />
        ) : (
          hasInteractiveBlocks && (
            <NotionImageMetaContext.Provider value={imageMeta}>
              <NotionPageInteractive
                recordMap={cleanBlockMap}
                isLongArticle={isLongArticle}
                ImageComponent={NotionImage}
              />
            </NotionImageMetaContext.Provider>
          )
        )}

        {ADSENSE_GOOGLE_ID && <AdEmbed />}
        {post?.originalityProof && (
          <OriginalityProof proof={post.originalityProof} />
        )}
        {needsClientPrism && showPrismEnhancements && <PrismMac />}
      </div>
      {enableReadingPosition && mountReadingSaver && (
        <ReadingPositionSaver postId={post?.id} enabled />
      )}
    </>
  )
}

export function NotionImage({ width, height, style, sizes, ...rest }) {
  const imageMeta = useContext(NotionImageMetaContext)
  const metaDims = imageMeta?.dims?.[rest.src]
  const { width: finalWidth, height: finalHeight } =
    resolveNotionImageDimensions(width, height, metaDims)
  const hasRealDimensions = Number(finalWidth) > 0 && Number(finalHeight) > 0
  const isFirstImage = Boolean(
    imageMeta?.prioritizeFirst &&
      imageMeta?.first &&
      rest.src === imageMeta.first
  )
  const mergedStyle = {
    width: '100%',
    height: 'auto',
    objectFit: 'contain',
    ...(hasRealDimensions
      ? { aspectRatio: `${finalWidth} / ${finalHeight}` }
      : {}),
    ...style,
    objectFit: 'contain'
  }

  const imageSizes = sizes || '(min-width: 768px) 720px, 100vw'

  return (
    <LazyImage
      {...rest}
      width={finalWidth || undefined}
      height={finalHeight || undefined}
      loading={isFirstImage ? 'eager' : rest.loading}
      fetchPriority={isFirstImage ? 'high' : undefined}
      style={mergedStyle}
      sizes={imageSizes}
      referrerPolicy='no-referrer'
    />
  )
}

function shouldEnableReadingPositionSaver(post, enabled) {
  if (!enabled || !isBrowser || !post?.id) return false

  const currentPath = getNormalizedCurrentPath()
  const normalizedPostId = String(post.id)
  const candidates = [
    post.slug,
    post.href,
    normalizedPostId,
    normalizedPostId.replace(/-/g, '')
  ]
    .filter(Boolean)
    .map(normalizePathCandidate)
    .filter(Boolean)

  return candidates.some(candidate => currentPath.includes(candidate))
}

function getNormalizedCurrentPath() {
  try {
    return decodeURIComponent(window.location.pathname).toLowerCase()
  } catch {
    return window.location.pathname.toLowerCase()
  }
}

function normalizePathCandidate(value) {
  return String(value)
    .split('?')[0]
    .split('#')[0]
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
}

const processDisableDatabaseUrl = () => {
  if (isBrowser) {
    const links = document.querySelectorAll('.notion-table a')
    for (const e of links) {
      e.removeAttribute('href')
    }
  }
}

const processGalleryImg = (openViewer, imageZoomWidth) => {
  if (!isBrowser) return () => {}

  const cleanupListeners = []
  const timer = setTimeout(() => {
    const imgList = document?.querySelectorAll(
      '.notion-collection-card-cover img'
    )
    if (imgList) {
      for (let i = 0; i < imgList.length; i++) {
        const img = imgList[i]
        if (img.dataset.notionNextGalleryBound === 'true') continue

        const handleClick = e => {
          e.preventDefault()
          e.stopPropagation()
          const src = getImageSrc(img)
          const highResSrc = compressImage(src, imageZoomWidth)
          const alt = img.getAttribute('alt') || ''
          openViewer([{ src, alt, highResSrc }], 0)
        }

        img.dataset.notionNextGalleryBound = 'true'
        img.style.cursor = 'zoom-in'
        img.addEventListener('click', handleClick)
        cleanupListeners.push(() => {
          img.removeEventListener('click', handleClick)
          delete img.dataset.notionNextGalleryBound
        })
      }
    }

    const cards = document.getElementsByClassName('notion-collection-card')
    for (const e of cards) {
      e.removeAttribute('href')
    }
  }, 800)

  return () => {
    clearTimeout(timer)
    cleanupListeners.forEach(cleanup => cleanup())
  }
}

const autoScrollToHash = () => {
  setTimeout(() => {
    const hash = window?.location?.hash
    if (hash && hash.length > 0) {
      scrollToNotionHeading(hash)
    }
  }, 180)
}

export function retryImageWithProxyFallback(
  img,
  notionHost = BLOG.NOTION_HOST
) {
  return retryNotionAssetElement(img, { kind: 'image', notionHost })
}

export function retryNotionArticleAsset(target, notionHost = BLOG.NOTION_HOST) {
  const tagName = target?.tagName
  if (tagName === 'IMG') {
    if (target.dataset.notionNextFallbackManaged === 'true') return false
    return retryImageWithProxyFallback(target, notionHost)
  }

  if (tagName === 'VIDEO' || tagName === 'AUDIO') {
    return retryNotionAssetElement(target, { kind: 'media', notionHost })
  }

  return false
}

export default memo(NotionPage)
