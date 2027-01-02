import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { prefetchRoute } from '@/lib/utils/routePrefetch'
import { warmArticleCover } from '@/lib/utils/warmArticleAssets'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { useEffect, useState, useRef, useCallback } from 'react'
import CONFIG from '../config'
import LazyImage from '@/components/LazyImage'

function getAdjacentHref(post) {
  if (post?.href) return post.href
  if (!post?.slug) return '#'
  const rawSlug = String(post.slug)
  if (/^https?:\/\//i.test(rawSlug)) return rawSlug

  const subPath = siteConfig('SUB_PATH', '') || ''
  const slug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug}`
  return `${subPath}${slug}` || '/'
}

function getPostTitle(post) {
  const title = post?.title
  if (Array.isArray(title)) return title.filter(Boolean).join(' ') || '未命名'
  if (typeof title === 'string' || typeof title === 'number') {
    return String(title).trim() || '未命名'
  }
  return '未命名'
}

/**
 * 上一篇，下一篇文章
 * @param {prev,next} param0
 * @returns
 */
export default function PostAdjacent({ prev, next }) {
  const [isShow, setIsShow] = useState(false)
  const [isClosed, setIsClosed] = useState(false)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const dragStartRef = useRef({ x: 0, y: 0 })
  const dragBoundsRef = useRef({ minX: -14, maxX: 0, minY: 0, maxY: 10 })
  const positionRef = useRef({ x: 0, y: 0 })
  const nextPostRef = useRef(null)

  const router = useRouter()
  const { locale } = useGlobal()
  const adjacentIdentity = [
    prev?.id || prev?.href || prev?.slug || '',
    next?.id || next?.href || next?.slug || ''
  ].join(':')

  const resetDragStyles = useCallback(
    (updateState = true, element = nextPostRef.current) => {
      if (element) {
        element.style.transform = ''
        element.style.transition = ''
      }
      positionRef.current = { x: 0, y: 0 }
      if (updateState) {
        setPosition({ x: 0, y: 0 })
        setIsDragging(false)
      }
    },
    []
  )

  useEffect(() => {
    setIsShow(false)
    setIsClosed(false)
    resetDragStyles()
  }, [router.asPath, adjacentIdentity, resetDragStyles])

  // 空闲时预取上一篇 / 下一篇文章路由并预热头图，读完切换近乎零等待
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const items = [prev, next].filter(Boolean)
    const targets = items
      .map(item => getAdjacentHref(item))
      .filter(href => href && href !== '#')
    if (targets.length === 0) return undefined

    let idleId = null
    let timerId = null
    const run = () => {
      targets.forEach(href => prefetchRoute(router, href))
      items.forEach(item => warmArticleCover(item))
    }

    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(run, { timeout: 2000 })
    } else {
      timerId = window.setTimeout(run, 300)
    }

    return () => {
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [prev, next, router])

  useEffect(() => {
    const handleResize = () => resetDragStyles()
    const desktopNavigation = nextPostRef.current
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      resetDragStyles(false, desktopNavigation)
    }
  }, [resetDragStyles])

  useEffect(() => {
    if (typeof IntersectionObserver !== 'function') {
      setIsShow(true)
      return
    }

    // 文章到底部时显示下一篇文章推荐
    const articleEnd = document.getElementById('article-end')
    const footerBottom = document.getElementById('footer-bottom')

    const handleIntersect = entries => {
      entries.forEach(entry => {
        if (entry.target === articleEnd) {
          if (entry.isIntersecting) {
            setIsShow(true)
          }
        } else if (entry.target === footerBottom) {
          if (entry.isIntersecting) {
            setIsShow(false)
          }
        }
      })
    }

    const options = {
      root: null,
      rootMargin: '0px',
      threshold: 0.1
    }

    const observer = new IntersectionObserver(handleIntersect, options)
    if (articleEnd) observer.observe(articleEnd)
    if (footerBottom) observer.observe(footerBottom)

    return () => {
      if (articleEnd) observer.unobserve(articleEnd)
      if (footerBottom) observer.unobserve(footerBottom)
      observer.disconnect()
    }
  }, [adjacentIdentity])

  // 拖拽开始时缓存容器边界，避免 mousemove/touchmove 每帧触发同步布局回流
  const captureDragBounds = useCallback(() => {
    const element = nextPostRef.current
    if (!element || typeof window === 'undefined') return
    const elementWidth = element.offsetWidth
    const elementHeight = element.offsetHeight
    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight
    const initialLeft = 24
    const initialBottom = 24
    dragBoundsRef.current = {
      minX: -initialLeft + 10,
      maxX: Math.max(0, windowWidth - initialLeft - elementWidth - 10),
      minY: -(windowHeight - initialBottom - elementHeight),
      maxY: 10
    }
  }, [])

  // 鼠标拖拽开始
  const handleMouseDown = useCallback(
    e => {
      if (e.target.closest('.close-btn') || e.target.closest('a')) return
      e.preventDefault()
      captureDragBounds()
      setIsDragging(true)
      dragStartRef.current = {
        x: e.clientX - positionRef.current.x,
        y: e.clientY - positionRef.current.y
      }
    },
    [captureDragBounds]
  )

  // 触摸开始
  const handleTouchStart = useCallback(
    e => {
      if (e.target.closest('.close-btn') || e.target.closest('a')) return
      captureDragBounds()
      setIsDragging(true)
      dragStartRef.current = {
        x: e.touches[0].clientX - positionRef.current.x,
        y: e.touches[0].clientY - positionRef.current.y
      }
    },
    [captureDragBounds]
  )

  // 拖拽逻辑 (使用全局监听以保证流畅)
  useEffect(() => {
    const handleMove = (clientX, clientY) => {
      if (!isDragging) return

      let newX = clientX - dragStartRef.current.x
      let newY = clientY - dragStartRef.current.y

      // 边界限制：桌面端默认停靠左下角（left-6 bottom-6），避免与右下角悬浮目录/快捷胶囊重叠
      const element = nextPostRef.current
      if (!element) return

      const { minX, maxX, minY, maxY } = dragBoundsRef.current

      if (newX < minX) newX = minX
      if (newX > maxX) newX = maxX

      if (newY < minY) newY = minY
      if (newY > maxY) newY = maxY

      positionRef.current = { x: newX, y: newY }
      element.style.transform = `translate(${newX}px, ${newY}px)`
    }

    const handleMouseMove = e => {
      e.preventDefault()
      handleMove(e.clientX, e.clientY)
    }

    const handleTouchMove = e => {
      e.preventDefault() // 防止滚动
      handleMove(e.touches[0].clientX, e.touches[0].clientY)
    }

    const handleEnd = () => {
      setPosition({ ...positionRef.current })
      setIsDragging(false)
    }

    const handleCancel = () => resetDragStyles()

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleEnd)
      document.addEventListener('touchmove', handleTouchMove, {
        passive: false
      })
      document.addEventListener('touchend', handleEnd)
      document.addEventListener('touchcancel', handleCancel)
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleEnd)
      document.removeEventListener('touchmove', handleTouchMove)
      document.removeEventListener('touchend', handleEnd)
      document.removeEventListener('touchcancel', handleCancel)
    }
  }, [isDragging, resetDragStyles])

  if ((!prev && !next) || !siteConfig('HEO_ARTICLE_ADJACENT', null, CONFIG)) {
    return <></>
  }

  const prevTitle = getPostTitle(prev)
  const nextTitle = getPostTitle(next)

  return (
    <div id='article-end'>
      {/* 移动端 */}
      <section className='md:hidden pt-6 text-zinc-800 items-center text-xs flex flex-col gap-2.5 mx-1'>
        {prev && (
          <SmartLink
            href={getAdjacentHref(prev)}
            passHref
            className='heo-surface rounded-xl cursor-pointer justify-between space-y-1 px-5 py-4 items-start dark:text-zinc-100 flex flex-col w-full min-h-[4.5rem] duration-150'>
            <div className='text-xs font-medium text-zinc-500 dark:text-zinc-400'>
              上一篇
            </div>
            <div className='text-base font-medium tracking-tight line-clamp-2'>
              {prevTitle}
            </div>
          </SmartLink>
        )}
        {next && (
          <SmartLink
            href={getAdjacentHref(next)}
            passHref
            className='heo-surface rounded-xl cursor-pointer justify-between space-y-1 px-5 py-4 items-start dark:text-zinc-100 flex flex-col w-full min-h-[4.5rem] duration-150'>
            <div className='text-xs font-medium text-zinc-500 dark:text-zinc-400'>
              下一篇
            </div>
            <div className='text-base font-medium tracking-tight line-clamp-2'>
              {nextTitle}
            </div>
          </SmartLink>
        )}
      </section>

      {/* 桌面端：停靠左下角，与右下角悬浮目录/快捷栏彻底分离不重叠 */}
      {next && !isClosed && (
        <div
          ref={nextPostRef}
          id='pc-next-post'
          className={`${isShow ? 'opacity-100' : 'translate-y-24 opacity-0'} hidden md:flex fixed z-40 left-6 bottom-6 duration-200 transition-[opacity,transform]`}
          style={{
            cursor: isDragging ? 'grabbing' : 'move',
            touchAction: 'none',
            transition: isDragging ? 'none' : undefined,
            transform:
              position.x || position.y
                ? `translate(${position.x}px, ${position.y}px)`
                : undefined
          }}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}>
          <div className='relative w-80 min-h-24 bg-white/95 dark:bg-[#1f1f26]/95 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] rounded-2xl shadow-[var(--geist-shadow-float)] overflow-hidden flex flex-col'>
            {/* 顶部图片部分 */}
            {next.pageCoverThumbnail && (
              <div className='heo-post-cover w-full relative overflow-hidden group'>
                <LazyImage
                  src={next.pageCoverThumbnail}
                  alt={nextTitle}
                  width={505}
                  height={220}
                  sizes='320px'
                  className='w-full h-full object-cover group-hover:scale-105 transition-transform duration-500'
                />
                <div className='absolute inset-0 bg-gradient-to-t dark:from-black/60 from-transparent pointer-events-none'></div>
              </div>
            )}

            {/* 内容部分 */}
            <div
              className={`p-4 flex flex-col justify-center ${next.pageCoverThumbnail ? '' : 'h-full'}`}>
              {/* 标签 */}
              <div
                className={`text-xs font-bold mb-1 text-gray-500 dark:text-gray-400`}>
                {locale.COMMON.NEXT_POST}
                <i className='fas fa-arrow-right ml-1'></i>
              </div>

              {/* 标题 */}
              <SmartLink
                href={getAdjacentHref(next)}
                className={`line-clamp-2 font-bold text-base leading-tight select-none cursor-pointer hover:text-indigo-600 dark:hover:text-yellow-500 transition-colors text-gray-900 dark:text-gray-100`}>
                {nextTitle}
              </SmartLink>
            </div>

            {/* 关闭按钮 */}
            <button
              type='button'
              aria-label='关闭下一篇推荐'
              className={`close-btn absolute top-2 right-2 z-20 w-6 h-6 flex items-center justify-center rounded-full cursor-pointer transition-colors backdrop-blur-sm ${
                next.pageCoverThumbnail
                  ? 'bg-black/20 hover:bg-black/40 text-white'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-500'
              }`}
              onClick={e => {
                e.stopPropagation()
                setIsClosed(true)
              }}>
              <i aria-hidden='true' className='fas fa-times text-xs'></i>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
