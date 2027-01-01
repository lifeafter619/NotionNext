import BLOG from '@/blog.config'
import { HashTag } from '@/components/HeroIcons'
import LazyImage, { adjustImgSize } from '@/components/LazyImage'
import NotionIcon from '@/components/NotionIcon'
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
import { useEffect, useRef } from 'react'

const COVER_LOAD_TIMEOUT_MS = 1500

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
  const pendingFontSizeRef = useRef(null)
  const fontSizeFrameRef = useRef(null)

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

  const updateArticleFontSize = value => {
    pendingFontSizeRef.current = value
    if (fontSizeFrameRef.current) return

    fontSizeFrameRef.current = window.requestAnimationFrame(() => {
      fontSizeFrameRef.current = null
      const val = pendingFontSizeRef.current
      const article = document.getElementById('notion-article')
      if (!article) return

      article.style.fontSize = `${val}px`
      const notionElements = article.querySelectorAll('.notion')
      notionElements.forEach(element => {
        element.style.fontSize = `${val}px`
      })
    })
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
              <div className='flex items-center justify-center gap-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-md px-3 py-0.5 w-fit'>
                <i aria-hidden='true' className='fa-solid fa-font text-[10px] opacity-80' />
                <input
                  type='range'
                  min='15'
                  max='26'
                  defaultValue='19'
                  step='1'
                  aria-label='调节正文字体大小'
                  className='w-32 h-11 cursor-pointer accent-white lg:w-20 lg:h-5'
                  onChange={e => {
                    updateArticleFontSize(e.target.value)
                  }}
                />
                <i aria-hidden='true' className='fa-solid fa-font text-xs opacity-90' />
              </div>

              {/* 文章内搜索框 */}
              <div className='flex items-center justify-center w-full sm:w-auto'>
                <div className='relative group'>
                  <input
                    type='text'
                    placeholder='在文中搜索...'
                    aria-label='在文中搜索'
                    className='w-60 h-11 lg:h-8 lg:w-36 lg:focus:w-48 max-w-[calc(100vw-3rem)] transition-[width,background-color,border-color] duration-200 pl-3.5 pr-12 lg:pr-8 py-2 text-base lg:text-xs appearance-none bg-white/10 focus:bg-white/15 border border-white/20 focus:border-white/40 backdrop-blur-md rounded-full outline-none text-white placeholder:text-white/60'
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        searchInArticle(e.target.value)
                      }
                    }}
                  />
                  <button
                    type='button'
                    aria-label='在文中搜索'
                    className='fa-solid fa-magnifying-glass absolute right-0 lg:right-1 top-1/2 -translate-y-1/2 w-11 h-11 lg:w-6 lg:h-6 flex items-center justify-center text-white/80 hover:text-white text-sm md:text-xs cursor-pointer transition-colors'
                    onClick={e => {
                      const input = e.currentTarget.previousElementSibling
                      searchInArticle(input.value)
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
