import BLOG from '@/blog.config'
import { HashTag } from '@/components/HeroIcons'
import LazyImage, { adjustImgSize } from '@/components/LazyImage'
import NotionIcon from '@/components/NotionIcon'
import PageAiActions from '@/components/PageAiActions'
import WordCount from '@/components/WordCount'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { formatDateFmt } from '@/lib/utils/formatDate'
import Head from 'next/head'
import {
  ARTICLE_COVER_MAX_WIDTH,
  ARTICLE_COVER_SIZES
} from '@/lib/utils/warmArticleAssets'
import SmartLink from './HeoLink'
import WavesArea from './WavesArea'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useRef, useState } from 'react'

const COVER_LOAD_TIMEOUT_MS = 1500
const MIN_ARTICLE_FONT_SIZE = 15
const MAX_ARTICLE_FONT_SIZE = 26
const DEFAULT_ARTICLE_FONT_SIZE = 19
const ARTICLE_FONT_SIZE_STORAGE_KEY = 'heo-article-font-size'

function clampArticleFontSize(value) {
  const num = Math.round(Number(value))
  if (!Number.isFinite(num)) return DEFAULT_ARTICLE_FONT_SIZE
  return Math.min(MAX_ARTICLE_FONT_SIZE, Math.max(MIN_ARTICLE_FONT_SIZE, num))
}

function applyArticleFontSizeToDom(val) {
  if (typeof document === 'undefined') return
  const size = clampArticleFontSize(val)
  const article = document.getElementById('notion-article')
  if (!article) return

  article.style.setProperty('--heo-article-font-size', `${size}px`)
  article.style.fontSize = `${size}px`
  const notionElements = article.querySelectorAll('.notion')
  notionElements.forEach(element => {
    element.style.fontSize = `${size}px`
  })
}

function getResourceOrigin(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.origin
      : null
  } catch {
    return null
  }
}

function getPostText(value, fallback = '') {
  if (Array.isArray(value)) return value.filter(Boolean).join(' ') || fallback
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim() || fallback
  }
  return fallback
}

/**
 * 文章页头（Vercel 建筑感网格 + 柔和封面氛围光 + 磨砂玻璃元数据控件，去掉 500px inset shadow 重绘）
 */
export default function PostHeader({ post, siteInfo, isDarkMode, lock }) {
  const { setOnLoading } = useGlobal()
  const router = useRouter()
  const headerImage = post?.pageCover ? post.pageCover : siteInfo?.pageCover
  const headerImageOrigin = getResourceOrigin(
    adjustImgSize(headerImage, ARTICLE_COVER_MAX_WIDTH) || headerImage
  )
  const documentPreconnectedOrigin = getResourceOrigin(BLOG.NOTION_HOST)
  const shouldPreconnectHeaderImage = Boolean(
    headerImageOrigin && headerImageOrigin !== documentPreconnectedOrigin
  )
  const pendingFontSizeRef = useRef(DEFAULT_ARTICLE_FONT_SIZE)
  const persistedFontSizeRef = useRef(DEFAULT_ARTICLE_FONT_SIZE)
  const fontSizeFrameRef = useRef(null)
  const rangeInputRef = useRef(null)
  const searchInputRef = useRef(null)
  const isArticleSearchComposingRef = useRef(false)
  const [fontSize, setFontSize] = useState(DEFAULT_ARTICLE_FONT_SIZE)

  const postId = post?.id

  useEffect(() => {
    if (!postId || typeof window === 'undefined') return
    let saved = DEFAULT_ARTICLE_FONT_SIZE
    try {
      const raw = window.localStorage.getItem(ARTICLE_FONT_SIZE_STORAGE_KEY)
      if (raw !== null) {
        saved = clampArticleFontSize(raw)
      }
    } catch {
      saved = DEFAULT_ARTICLE_FONT_SIZE
    }
    pendingFontSizeRef.current = saved
    persistedFontSizeRef.current = saved
    setFontSize(saved)
    if (saved !== DEFAULT_ARTICLE_FONT_SIZE) {
      applyArticleFontSizeToDom(saved)
    }
  }, [postId])

  const persistArticleFontSize = useCallback(() => {
    const size = pendingFontSizeRef.current
    if (persistedFontSizeRef.current === size) return

    try {
      window.localStorage.setItem(ARTICLE_FONT_SIZE_STORAGE_KEY, String(size))
      persistedFontSizeRef.current = size
    } catch {
      // ignore storage errors in private mode
    }
  }, [])

  const updateArticleFontSize = useCallback(value => {
    const nextSize = clampArticleFontSize(value)
    if (pendingFontSizeRef.current === nextSize) return

    setFontSize(nextSize)
    pendingFontSizeRef.current = nextSize

    if (fontSizeFrameRef.current) return

    let fired = false
    const frameId = window.requestAnimationFrame(() => {
      fired = true
      fontSizeFrameRef.current = null
      applyArticleFontSizeToDom(pendingFontSizeRef.current)
    })
    if (!fired) {
      fontSizeFrameRef.current = frameId
    }
  }, [])

  const updateFontSizeFromClientX = useCallback(
    clientX => {
      const input = rangeInputRef.current
      if (!input || !Number.isFinite(clientX)) return
      const rect = input.getBoundingClientRect()
      if (!rect.width) return
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      const rawValue =
        MIN_ARTICLE_FONT_SIZE +
        ratio * (MAX_ARTICLE_FONT_SIZE - MIN_ARTICLE_FONT_SIZE)
      updateArticleFontSize(rawValue)
    },
    [updateArticleFontSize]
  )

  useEffect(() => {
    if (!post) return

    if (!headerImage) {
      setOnLoading(false)
      return
    }

    const timer = setTimeout(() => {
      setOnLoading(false)
    }, COVER_LOAD_TIMEOUT_MS)

    return () => clearTimeout(timer)
  }, [headerImage, post, setOnLoading])

  useEffect(() => {
    return () => {
      if (fontSizeFrameRef.current) {
        window.cancelAnimationFrame(fontSizeFrameRef.current)
      }
    }
  }, [])

  if (!post) {
    return <></>
  }

  const ANALYTICS_BUSUANZI_ENABLE = siteConfig('ANALYTICS_BUSUANZI_ENABLE')
  const tagItems = Array.isArray(post?.tagItems)
    ? post.tagItems.filter(tag => tag?.name)
    : []
  const title = getPostText(post?.title, '未命名')
  const category = getPostText(post?.category)
  const publishDay = getPostText(post?.publishDay)
  const lastEditedDay = getPostText(post?.lastEditedDay)

  const handleCoverLoad = () => {
    setOnLoading(false)
  }

  const handleCoverError = () => {
    setOnLoading(false)
  }

  const searchInArticle = value => {
    const keyword = value?.trim()
    if (!keyword) {
      return
    }

    searchInputRef.current?.blur?.()

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('notionnext:article-search', {
          detail: { keyword }
        })
      )
    }

    router.push(
      {
        pathname: router.pathname,
        query: {
          ...router.query,
          keyword
        }
      },
      undefined,
      { shallow: true }
    )
  }

  return (
    <>
      {shouldPreconnectHeaderImage && (
        <Head>
          <link rel='preconnect' href={headerImageOrigin} />
        </Head>
      )}
      <div
        id='post-bg'
        className='md:mb-0 -mb-5 w-full relative md:flex-shrink-0 overflow-hidden z-10'
        style={{
          '--heo-post-bg-accent': isDarkMode
            ? 'var(--heo-color-bg-dark)'
            : '#141b38'
        }}>
        <div
          className='relative w-full pt-24 pb-16 md:min-h-[26rem] md:pt-28 md:pb-24 lg:pt-28 lg:pb-28 flex justify-center items-center bg-gradient-to-br from-[#11162b] via-[#1a244f] to-[#263882] dark:from-[#0f0f14] dark:via-[#15151e] dark:to-[#1c1b24]'>
          {/* 细腻建筑感网格底纹 */}
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 heo-hero-grid opacity-80'
          />

          {/* 柔和文章封面氛围光（低像素 160x90 + 轻量遮罩，零重绘） */}
          <div
            id='post-cover-wrapper'
            style={{ filter: 'blur(24px)' }}
            className='pointer-events-none absolute inset-0 opacity-30 scale-110'>
            <LazyImage
              id='post-cover'
              loading='eager'
              fetchPriority='low'
              width={160}
              height={90}
              sizes={ARTICLE_COVER_SIZES}
              className='w-full h-full object-cover max-h-[50rem] min-w-[50vw] min-h-[20rem]'
              src={headerImage}
              onLoad={handleCoverLoad}
              onError={handleCoverError}
            />
          </div>

          {/* 柔和暗角渐变，保证所有封面下文字都满足 WCAG AAA 对比度 */}
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1020]/75 via-[#11162b]/35 to-transparent dark:from-[#18171d]/85 dark:via-[#121218]/45'
          />

          {/* 文章文字描述 */}
          <div
            id='post-info'
            className='relative z-10 flex flex-col space-y-3 md:space-y-4 w-full max-w-[92rem] px-4 sm:px-6'>
            {/* 分类 + 标签 */}
            <div className='flex justify-center md:justify-start items-center flex-wrap gap-2.5'>
              {category && (
                <SmartLink
                  href={`/category/${encodeURIComponent(category)}`}
                  className='min-w-0 [overflow-wrap:anywhere]'>
                  <div className='cursor-pointer text-xs sm:text-sm font-semibold px-3 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-md text-white hover:bg-white hover:text-zinc-950 transition-colors duration-150 shadow-sm'>
                    {category}
                  </div>
                </SmartLink>
              )}

              {tagItems.length > 0 && (
                <div className='hidden md:flex items-center flex-nowrap overflow-x-auto gap-1.5'>
                  {tagItems.map((tag, index) => (
                    <SmartLink
                      key={index}
                      href={`/tag/${encodeURIComponent(tag.name)}`}
                      passHref
                      className='cursor-pointer inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-white/85 hover:text-white hover:bg-white/10 transition-colors duration-150 whitespace-nowrap'>
                      <HashTag className='text-white/60 stroke-2 mr-0.5 w-3 h-3' />
                      {tag.name + (tag.count ? `(${tag.count})` : '')}
                    </SmartLink>
                  ))}
                </div>
              )}
            </div>

            {/* 文章主标题 h1 */}
            <h1 className='w-full max-w-5xl [overflow-wrap:anywhere] mx-auto md:mx-0 font-medium tracking-tight text-2xl sm:text-3xl lg:text-[2.6rem] leading-tight md:leading-[1.24] flex items-center justify-center md:justify-start text-center md:text-left text-white break-words'>
              {siteConfig('POST_TITLE_ICON') && (
                <NotionIcon icon={post.pageIcon} />
              )}
              <span>{title}</span>
            </h1>

            {/* 标题底部补充信息 */}
            <section className='flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm justify-center md:justify-start pt-1 text-white/85 font-normal leading-7'>
              <div className='flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 min-w-0 tabular-nums'>
                {!lock && (
                  <div className='whitespace-nowrap'>
                    <WordCount
                      wordCount={post.wordCount}
                      readTime={post.readTime}
                    />
                  </div>
                )}
                {post?.type !== 'Page' && (
                  <SmartLink
                    href={`/archive#${formatDateFmt(post?.publishDate, 'yyyy-MM')}`}
                    passHref
                    className='cursor-pointer hover:text-white hover:underline whitespace-nowrap'>
                    <i aria-hidden='true' className='fa-regular fa-calendar mr-1 opacity-75' />
                    {publishDay}
                  </SmartLink>
                )}

                <div className='whitespace-nowrap'>
                  <i aria-hidden='true' className='fa-regular fa-calendar-check mr-1 opacity-75' />
                  {lastEditedDay}
                </div>
              </div>

              {/* 阅读统计 */}
              {ANALYTICS_BUSUANZI_ENABLE && (
                <div className='busuanzi_container_page_pv whitespace-nowrap tabular-nums'>
                  <i aria-hidden='true' className='fa-solid fa-fire-flame-curved mr-1 opacity-75' />
                  <span className='mr-2 busuanzi_value_page_pv' />
                </div>
              )}

              {/* 字体大小调节 */}
              <div className='flex items-center justify-center gap-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md px-2 py-0.5 w-fit select-none'>
                <button
                  type='button'
                  aria-label='减小正文字体'
                  disabled={fontSize <= MIN_ARTICLE_FONT_SIZE}
                  onClick={() => {
                    updateArticleFontSize(fontSize - 1)
                    persistArticleFontSize()
                  }}
                  className='flex h-8 w-8 lg:h-6 lg:w-6 items-center justify-center rounded-full text-white/85 hover:bg-white/15 active:bg-white/25 disabled:opacity-35 transition-colors cursor-pointer'>
                  <i aria-hidden='true' className='fa-solid fa-font text-[10px]' />
                </button>
                <input
                  ref={rangeInputRef}
                  type='range'
                  min={MIN_ARTICLE_FONT_SIZE}
                  max={MAX_ARTICLE_FONT_SIZE}
                  value={fontSize}
                  step='1'
                  aria-label='调节正文字体大小'
                  aria-valuetext={`${fontSize}px`}
                  className='heo-font-slider w-28 h-11 lg:w-20 lg:h-6 cursor-pointer touch-none select-none'
                  onInput={e => updateArticleFontSize(e.currentTarget.value)}
                  onChange={e => updateArticleFontSize(e.currentTarget.value)}
                  onPointerUp={persistArticleFontSize}
                  onPointerCancel={persistArticleFontSize}
                  onKeyUp={persistArticleFontSize}
                  onBlur={persistArticleFontSize}
                  onTouchStart={e => {
                    const touch = e.touches?.[0]
                    if (touch) updateFontSizeFromClientX(touch.clientX)
                  }}
                  onTouchMove={e => {
                    const touch = e.touches?.[0]
                    if (touch) {
                      e.preventDefault()
                      updateFontSizeFromClientX(touch.clientX)
                    }
                  }}
                  onTouchEnd={persistArticleFontSize}
                  onTouchCancel={persistArticleFontSize}
                />
                <button
                  type='button'
                  aria-label='增大正文字体'
                  disabled={fontSize >= MAX_ARTICLE_FONT_SIZE}
                  onClick={() => {
                    updateArticleFontSize(fontSize + 1)
                    persistArticleFontSize()
                  }}
                  className='flex h-8 w-8 lg:h-6 lg:w-6 items-center justify-center rounded-full text-white/90 hover:bg-white/15 active:bg-white/25 disabled:opacity-35 transition-colors cursor-pointer'>
                  <i aria-hidden='true' className='fa-solid fa-font text-xs' />
                </button>
                <span className='pr-1.5 text-[11px] font-medium tabular-nums text-white/75'>
                  {fontSize}px
                </span>
              </div>

              {/* AI 友好操作：一键复制 Markdown / 在豆包、DeepSeek、ChatGPT、Claude 等打开 */}
              {!lock && (
                <PageAiActions
                  post={post}
                  locale={router.locale}
                  variant='header'
                />
              )}

              {/* 文章内搜索框 */}
              <div className='flex items-center justify-center w-full sm:w-auto'>
                <div className='relative group'>
                  <input
                    ref={searchInputRef}
                    type='text'
                    inputMode='search'
                    enterKeyHint='search'
                    placeholder='在文中搜索...'
                    aria-label='在文中搜索'
                    className='w-60 h-11 lg:h-8 lg:w-36 lg:focus:w-48 max-w-[calc(100vw-3rem)] transition-[width,background-color,border-color] duration-200 pl-3.5 pr-12 lg:pr-8 py-2 text-base lg:text-xs appearance-none bg-white/10 focus:bg-white/15 border border-white/20 focus:border-white/40 backdrop-blur-md rounded-full outline-none text-white placeholder:text-white/60'
                    onCompositionStart={() => {
                      isArticleSearchComposingRef.current = true
                    }}
                    onCompositionEnd={() => {
                      isArticleSearchComposingRef.current = false
                    }}
                    onKeyDown={e => {
                      if (
                        e.key === 'Enter' &&
                        !e.nativeEvent?.isComposing &&
                        !isArticleSearchComposingRef.current &&
                        e.nativeEvent?.keyCode !== 229
                      ) {
                        e.preventDefault()
                        searchInArticle(e.currentTarget.value)
                      }
                    }}
                  />
                  <button
                    type='button'
                    aria-label='在文中搜索'
                    className='fa-solid fa-magnifying-glass absolute right-0 lg:right-1 top-1/2 -translate-y-1/2 w-11 h-11 lg:w-6 lg:h-6 flex items-center justify-center text-white/80 hover:text-white text-sm md:text-xs cursor-pointer transition-colors'
                    onClick={() => {
                      searchInArticle(searchInputRef.current?.value || '')
                    }}>
                    <span className='sr-only'>在文中搜索</span>
                  </button>
                </div>
              </div>
            </section>
          </div>

          <WavesArea />
        </div>
      </div>
    </>
  )
}
