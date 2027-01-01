import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { getListByPage } from '@/lib/utils'
import { useCallback, useEffect, useRef, useState } from 'react'
import CONFIG from '../config'
import BlogPostCard, { hasVisiblePostCardCover } from './BlogPostCard'
import BlogPostListEmpty from './BlogPostListEmpty'

/**
 * 博客列表滚动分页
 * 优先使用 IntersectionObserver 监听底部哨兵（零滚动布局回流）；
 * 在不支持 IntersectionObserver 的环境回退至 passive scroll + rAF。
 */
const BlogPostListScroll = ({
  posts = [],
  currentSearch,
  showSummary = siteConfig('HEO_POST_LIST_SUMMARY', null, CONFIG),
  siteInfo,
  prioritizeFirstCover = true
}) => {
  const { locale, NOTION_CONFIG } = useGlobal()
  const [page, updatePage] = useState(1)
  const POSTS_PER_PAGE = siteConfig('POSTS_PER_PAGE', 12, NOTION_CONFIG)
  const safePosts = Array.isArray(posts) ? posts.filter(Boolean) : []
  const postsToShow = getListByPage(safePosts, page, POSTS_PER_PAGE)
  const priorityCoverIndex = prioritizeFirstCover
    ? postsToShow.findIndex(post => hasVisiblePostCardCover(post, siteInfo))
    : -1
  const targetRef = useRef(null)
  const sentinelRef = useRef(null)
  const isLoadingRef = useRef(false)
  const rafRef = useRef(null)

  useEffect(() => {
    updatePage(1)
  }, [posts])

  let hasMore = false
  if (safePosts.length > 0) {
    hasMore = page * POSTS_PER_PAGE < safePosts.length
  }

  const handleGetMore = useCallback(() => {
    if (!hasMore || isLoadingRef.current) return
    isLoadingRef.current = true
    updatePage(prev => prev + 1)
    setTimeout(() => {
      isLoadingRef.current = false
    }, 100)
  }, [hasMore])

  const scrollTrigger = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
    }

    rafRef.current = requestAnimationFrame(() => {
      if (!targetRef.current) return

      const rect = targetRef.current.getBoundingClientRect()
      const triggerPoint = window.innerHeight + 200

      if (rect.bottom <= triggerPoint) {
        handleGetMore()
      }
    })
  }, [handleGetMore])

  useEffect(() => {
    if (!hasMore) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      return undefined
    }

    if (
      typeof IntersectionObserver === 'function' &&
      sentinelRef.current
    ) {
      const observer = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) {
            handleGetMore()
          }
        },
        { rootMargin: '240px 0px' }
      )
      observer.observe(sentinelRef.current)
      return () => observer.disconnect()
    }

    window.addEventListener('scroll', scrollTrigger, { passive: true })
    return () => {
      window.removeEventListener('scroll', scrollTrigger)
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [hasMore, handleGetMore, scrollTrigger])

  const POST_TWO_COLS = siteConfig('HEO_HOME_POST_TWO_COLS', true, CONFIG)

  if (!postsToShow || postsToShow.length === 0) {
    return <BlogPostListEmpty currentSearch={currentSearch} />
  }

  return (
    <div id='container' ref={targetRef} className='w-full'>
      {/* 文章列表 */}
      <div
        className={`${POST_TWO_COLS ? 'grid grid-cols-1 2xl:grid-cols-2' : 'grid grid-cols-1'} gap-4 md:gap-5`}>
        {postsToShow.map((post, index) => (
          <BlogPostCard
            key={post?.id || post?.slug || index}
            index={index}
            post={post}
            showSummary={showSummary}
            siteInfo={siteInfo}
            prioritizeCover={index === priorityCoverIndex}
          />
        ))}
      </div>

      {/* 更多按钮 & 哨兵 */}
      <div ref={sentinelRef} className='mt-6 mb-2'>
        <button
          type='button'
          disabled={!hasMore}
          onClick={handleGetMore}
          className={`w-full py-3.5 text-center text-sm font-medium rounded-xl border transition-[background-color,border-color,color,box-shadow] duration-150 ${
            hasMore
              ? 'cursor-pointer border-black/[0.08] bg-[var(--heo-color-card)] text-zinc-700 shadow-[var(--geist-shadow-sm)] hover:border-black/20 hover:text-zinc-950 hover:shadow-[var(--geist-shadow-card)] dark:border-white/[0.09] dark:bg-[var(--heo-color-card-dark)] dark:text-zinc-300 dark:hover:border-white/20 dark:hover:text-white'
              : 'cursor-default border-transparent bg-transparent text-zinc-400 dark:text-zinc-500'
          }`}>
          {hasMore ? locale.COMMON.MORE : `${locale.COMMON.NO_MORE}`}
        </button>
      </div>
    </div>
  )
}

export default BlogPostListScroll
