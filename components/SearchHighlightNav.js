import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import replaceSearchResult from '@/components/Mark'

function normalizeKeyword(keyword) {
  const value = Array.isArray(keyword) ? keyword[0] : keyword
  if (!value) return ''
  return String(value).trim()
}

function getPathnameFromAsPath(asPath) {
  if (!asPath || typeof asPath !== 'string') return ''
  return asPath.split('?')[0].split('#')[0]
}

function getKeywordFromAsPath(asPath) {
  if (!asPath || !asPath.includes('?')) return ''

  const queryString = asPath.split('?')[1]?.split('#')[0]
  if (!queryString) return ''

  return normalizeKeyword(new URLSearchParams(queryString).get('keyword'))
}

function clearSearchHighlights() {
  if (typeof document === 'undefined') return
  const highlights = document.querySelectorAll('.search-highlight')
  const touchedParents = new Set()
  highlights.forEach(el => {
    if (el.parentNode) touchedParents.add(el.parentNode)
    const text = document.createTextNode(el.textContent || '')
    el.replaceWith(text)
  })
  touchedParents.forEach(parent => {
    if (typeof parent.normalize === 'function') {
      parent.normalize()
    }
  })
}

const HIGHLIGHT_CLASS =
  'search-highlight bg-yellow-300 dark:bg-yellow-600 text-black dark:text-white px-0.5 rounded border-b-2 border-red-500 cursor-pointer scroll-mt-24'
const ACTIVE_HIGHLIGHT_CLASSES = [
  'ring-2',
  'ring-red-500',
  'bg-amber-400',
  'dark:bg-amber-500'
]
const MAX_ARTICLE_WAIT_RETRIES = 15

/**
 * 文章内搜索关键词高亮导航组件
 * - 移动端：底部悬浮搜索定位条（支持直接修改关键词、上一个/下一个大触控按钮、匹配计数）
 * - 桌面端：可拖拽悬浮内容定位卡片
 */
export default function SearchHighlightNav({ initialKeyword = '' } = {}) {
  const router = useRouter()
  const [eventKeyword, setEventKeyword] = useState(() =>
    normalizeKeyword(initialKeyword)
  )
  const [searchNonce, setSearchNonce] = useState(0)
  const urlKeyword =
    normalizeKeyword(router.query.keyword) || getKeywordFromAsPath(router.asPath)
  const keyword = eventKeyword || urlKeyword

  const [mobileInput, setMobileInput] = useState(keyword)
  const [matchCount, setMatchCount] = useState(0)
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0)
  const [isSearching, setIsSearching] = useState(Boolean(keyword))
  const [isVisible, setIsVisible] = useState(Boolean(keyword))

  const containerRef = useRef(null)
  const mobileInputRef = useRef(null)
  const hasUserSearchRef = useRef(Boolean(initialKeyword))
  const prevPathnameRef = useRef(getPathnameFromAsPath(router.asPath))

  useEffect(() => {
    const normalized = normalizeKeyword(initialKeyword)
    if (normalized) {
      hasUserSearchRef.current = true
      setEventKeyword(normalized)
      setSearchNonce(n => n + 1)
    } else {
      hasUserSearchRef.current = false
    }
  }, [initialKeyword])

  useEffect(() => {
    const handleArticleSearch = event => {
      const next = normalizeKeyword(event.detail?.keyword)
      if (!next) return
      hasUserSearchRef.current = true
      setEventKeyword(next)
      setSearchNonce(n => n + 1)
    }

    window.addEventListener('notionnext:article-search', handleArticleSearch)
    return () => {
      window.removeEventListener(
        'notionnext:article-search',
        handleArticleSearch
      )
    }
  }, [])

  // 仅在真正切换到另一篇文章路径时重置关键词，避免 shallow 更新 ?keyword= 时误清空
  useEffect(() => {
    const nextPathname = getPathnameFromAsPath(router.asPath)
    if (prevPathnameRef.current !== nextPathname) {
      prevPathnameRef.current = nextPathname
      setEventKeyword('')
    }
  }, [router.asPath])

  useEffect(() => {
    setMobileInput(keyword)
  }, [keyword])

  // 跳转到指定匹配
  const scrollToMatch = useCallback(index => {
    const highlights = document.querySelectorAll('.search-highlight')
    if (highlights.length === 0 || index < 0 || index >= highlights.length)
      return

    const target = highlights[index]

    highlights.forEach(el => el.classList.remove(...ACTIVE_HIGHLIGHT_CLASSES))
    target.classList.add(...ACTIVE_HIGHLIGHT_CLASSES)

    const articleChunk = target.closest('.notion-section-chunk')
    if (articleChunk) {
      articleChunk.scrollIntoView({ behavior: 'auto', block: 'start' })
      window.requestAnimationFrame(() => {
        if (target.isConnected) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      })
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    setCurrentMatchIndex(index)
  }, [])

  // 初始化高亮（文章已就绪时立即执行，未就绪时短间隔重试）
  useEffect(() => {
    let cancelled = false
    let retryTimer = null
    let rafId = null
    let retries = 0

    clearSearchHighlights()
    setMatchCount(0)
    setCurrentMatchIndex(0)

    if (!keyword) {
      setIsSearching(false)
      setIsVisible(false)
      return undefined
    }

    setIsVisible(true)
    setIsSearching(true)

    const runHighlight = () => {
      if (cancelled) return

      const article = document.getElementById('notion-article')
      const hasText = Boolean(article && article.textContent?.trim())
      if (!hasText) {
        if (retries < MAX_ARTICLE_WAIT_RETRIES) {
          retries += 1
          retryTimer = setTimeout(runHighlight, 150)
          return
        }
        setIsSearching(false)
        return
      }

      replaceSearchResult({
        doms: article,
        search: keyword,
        yieldEvery: 120,
        shouldContinue: () => !cancelled,
        target: {
          element: 'span',
          className: HIGHLIGHT_CLASS
        }
      })
        .then(() => {
          if (cancelled) return
          const highlights = document.querySelectorAll('.search-highlight')
          setMatchCount(highlights.length)
          setIsSearching(false)

          if (highlights.length > 0) {
            if (
              hasUserSearchRef.current ||
              !article.querySelector('.notion-section-chunk')
            ) {
              scrollToMatch(0)
            } else {
              highlights[0].classList.add(...ACTIVE_HIGHLIGHT_CLASSES)
            }
          }
        })
        .catch(e => {
          if (!cancelled) {
            setIsSearching(false)
          }
          console.error('SearchHighlightNav: replaceSearchResult failed', e)
        })
    }

    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      rafId = window.requestAnimationFrame(runHighlight)
    } else {
      retryTimer = setTimeout(runHighlight, 0)
    }

    return () => {
      cancelled = true
      if (rafId && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId)
      }
      clearTimeout(retryTimer)
    }
  }, [keyword, searchNonce, scrollToMatch])

  const submitKeyword = useCallback(
    rawValue => {
      const next = normalizeKeyword(rawValue)
      if (!next) return
      hasUserSearchRef.current = true
      mobileInputRef.current?.blur?.()
      setEventKeyword(next)
      setSearchNonce(n => n + 1)

      router.replace(
        {
          pathname: router.pathname,
          query: {
            ...router.query,
            keyword: next
          }
        },
        undefined,
        { shallow: true }
      )
    },
    [router]
  )

  const handleNext = useCallback(() => {
    if (matchCount < 1) return
    const nextIndex = (currentMatchIndex + 1) % matchCount
    scrollToMatch(nextIndex)
  }, [currentMatchIndex, matchCount, scrollToMatch])

  const handlePrev = useCallback(() => {
    if (matchCount < 1) return
    const prevIndex = (currentMatchIndex - 1 + matchCount) % matchCount
    scrollToMatch(prevIndex)
  }, [currentMatchIndex, matchCount, scrollToMatch])

  const handleInputChange = e => {
    const val = parseInt(e.target.value, 10)
    if (!Number.isNaN(val) && val >= 1 && val <= matchCount) {
      scrollToMatch(val - 1)
    }
  }

  const handleClose = useCallback(() => {
    setIsVisible(false)
    setIsSearching(false)
    setEventKeyword('')

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('notionnext:article-search-close'))
    }

    const { pathname, query } = router
    const { keyword: _keyword, ...otherQuery } = query
    router.replace({ pathname, query: otherQuery }, undefined, {
      shallow: true
    })

    clearSearchHighlights()
  }, [router])

  // 桌面端拖拽逻辑
  const [position, setPosition] = useState({ x: 20, y: 100 })
  const isDragging = useRef(false)
  const dragStartMouseRef = useRef({ x: 0, y: 0 })
  const initialDragPosRef = useRef({ x: 0, y: 0 })
  const dragHandlersRef = useRef({ mouseMove: null, mouseUp: null })

  const removeDragListeners = useCallback(() => {
    const { mouseMove, mouseUp } = dragHandlersRef.current
    if (mouseMove) {
      document.removeEventListener('mousemove', mouseMove)
    }
    if (mouseUp) {
      document.removeEventListener('mouseup', mouseUp)
    }
    dragHandlersRef.current = { mouseMove: null, mouseUp: null }
  }, [])

  const handleMouseMove = useCallback(e => {
    if (!isDragging.current) return
    e.preventDefault()

    const deltaX = dragStartMouseRef.current.x - e.clientX
    const deltaY = e.clientY - dragStartMouseRef.current.y

    let newX = initialDragPosRef.current.x + deltaX
    let newY = initialDragPosRef.current.y + deltaY

    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight
    const navWidth = containerRef.current
      ? containerRef.current.offsetWidth
      : 224
    const navHeight = containerRef.current
      ? containerRef.current.offsetHeight
      : 200

    const maxRight = Math.max(0, windowWidth - navWidth)
    const maxTop = Math.max(0, windowHeight - navHeight)

    newX = Math.max(0, Math.min(newX, maxRight))
    newY = Math.max(0, Math.min(newY, maxTop))

    setPosition({ x: newX, y: newY })
  }, [])

  const handleMouseUp = useCallback(() => {
    isDragging.current = false
    removeDragListeners()
  }, [removeDragListeners])

  const handleMouseDown = e => {
    isDragging.current = true
    dragStartMouseRef.current = { x: e.clientX, y: e.clientY }
    initialDragPosRef.current = { x: position.x, y: position.y }

    removeDragListeners()
    dragHandlersRef.current = {
      mouseMove: handleMouseMove,
      mouseUp: handleMouseUp
    }
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  useEffect(() => {
    if (!isVisible) {
      removeDragListeners()
    }
  }, [isVisible, removeDragListeners])

  useEffect(() => {
    return () => {
      removeDragListeners()
    }
  }, [removeDragListeners])

  // 键盘快捷键支持
  useEffect(() => {
    if (!isVisible) return

    const isEditableTarget = target =>
      target instanceof Element &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)

    const handleKeyDown = e => {
      if (isEditableTarget(e.target)) return
      if (e.key === 'Escape') {
        handleClose()
      } else if (e.key === 'ArrowDown' || e.key === 'n') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowUp' || e.key === 'p') {
        e.preventDefault()
        handlePrev()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isVisible, handleClose, handleNext, handlePrev])

  if (!isVisible) return null

  return (
    <>
      {/* 移动端：原生风格底部搜索与定位条 */}
      <div
        role='region'
        aria-label='文中搜索与定位'
        className='md:hidden fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[90]'>
        <div className='flex items-center gap-1.5 rounded-2xl border border-black/10 bg-white/95 px-2.5 py-2 shadow-[0_10px_30px_rgba(15,23,42,0.18)] backdrop-blur-md dark:border-white/15 dark:bg-[#1c1c22]/95'>
          <form
            className='flex min-w-0 flex-1 items-center gap-1.5 rounded-xl bg-black/[0.04] px-2.5 py-1.5 dark:bg-white/[0.08]'
            onSubmit={e => {
              e.preventDefault()
              submitKeyword(mobileInput)
            }}>
            <i
              aria-hidden='true'
              className='fa-solid fa-magnifying-glass text-xs text-zinc-400 shrink-0'
            />
            <input
              ref={mobileInputRef}
              type='search'
              enterKeyHint='search'
              value={mobileInput}
              onChange={e => setMobileInput(e.target.value)}
              placeholder='文中搜索...'
              aria-label='修改文中搜索关键词'
              className='min-w-0 flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none dark:text-zinc-100'
            />
            <span className='shrink-0 text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400'>
              {isSearching
                ? '...'
                : matchCount > 0
                  ? `${currentMatchIndex + 1}/${matchCount}`
                  : '无结果'}
            </span>
          </form>

          <div className='flex items-center gap-1 shrink-0'>
            <button
              type='button'
              onClick={handlePrev}
              disabled={matchCount < 1 || isSearching}
              aria-label='上一个匹配'
              className='flex h-10 w-10 items-center justify-center rounded-xl border border-black/[0.08] bg-white text-zinc-700 active:scale-95 disabled:opacity-35 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition'>
              <i aria-hidden='true' className='fas fa-chevron-up text-xs' />
            </button>
            <button
              type='button'
              onClick={handleNext}
              disabled={matchCount < 1 || isSearching}
              aria-label='下一个匹配'
              className='flex h-10 w-10 items-center justify-center rounded-xl border border-black/[0.08] bg-white text-zinc-700 active:scale-95 disabled:opacity-35 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition'>
              <i aria-hidden='true' className='fas fa-chevron-down text-xs' />
            </button>
            <button
              type='button'
              onClick={handleClose}
              aria-label='关闭内容定位'
              className='flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-black/[0.05] active:scale-95 dark:text-zinc-400 dark:hover:bg-white/[0.08] transition'>
              <i aria-hidden='true' className='fas fa-times text-sm' />
            </button>
          </div>
        </div>
      </div>

      {/* 桌面端：可拖拽悬浮内容定位卡片 */}
      <div
        ref={containerRef}
        style={{
          position: 'fixed',
          right: `${position.x}px`,
          top: `${position.y}px`,
          zIndex: 90
        }}
        className='hidden md:flex bg-white dark:bg-[#1e1e1e] shadow-lg border border-gray-200 dark:border-gray-700 rounded-xl p-3 flex-col gap-3 w-56 transition-shadow duration-300 hover:shadow-xl'>
        {/* 拖拽手柄 */}
        <div
          onMouseDown={handleMouseDown}
          className='flex justify-between items-center cursor-move border-b border-gray-100 dark:border-gray-700/50 pb-2 mb-1 select-none'>
          <span className='text-sm font-bold text-indigo-600 dark:text-yellow-500 pointer-events-none flex items-center gap-1.5'>
            <i className='fas fa-search-location'></i>
            内容定位
          </span>
          <button
            type='button'
            onClick={handleClose}
            onMouseDown={e => e.stopPropagation()}
            className='text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors w-6 h-6 flex items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-gray-800'
            title='关闭 (ESC)'>
            <i className='fas fa-times'></i>
          </button>
        </div>

        {isSearching ? (
          <div className='text-xs text-gray-500 dark:text-gray-400 text-center py-2'>
            正在搜索 &quot;{keyword}&quot;...
          </div>
        ) : matchCount > 0 ? (
          <>
            <div className='text-xs text-gray-600 dark:text-gray-300 text-center'>
              关键词{' '}
              <span className='font-bold text-blue-600 dark:text-yellow-500'>
                &quot;{keyword}&quot;
              </span>
              <span className='mx-1'>|</span>共{' '}
              <span className='font-bold'>{matchCount}</span> 处
            </div>

            <div className='flex justify-between gap-2'>
              <button
                type='button'
                onClick={handlePrev}
                className='flex-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-yellow-500 text-gray-700 dark:text-gray-200 py-1.5 px-2 rounded-lg text-sm transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-1 group'
                title='上一个 (↑ / P)'>
                <i className='fas fa-chevron-up text-xs text-gray-400 group-hover:text-blue-500 dark:group-hover:text-yellow-500'></i>
                上一个
              </button>
              <button
                type='button'
                onClick={handleNext}
                className='flex-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-yellow-500 text-gray-700 dark:text-gray-200 py-1.5 px-2 rounded-lg text-sm transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-1 group'
                title='下一个 (↓ / N)'>
                下一个
                <i className='fas fa-chevron-down text-xs text-gray-400 group-hover:text-blue-500 dark:group-hover:text-yellow-500'></i>
              </button>
            </div>

            <div className='flex items-center justify-center gap-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg py-1.5 px-2 border border-gray-100 dark:border-gray-800'>
              <span className='text-xs text-gray-500'>第</span>
              <input
                type='number'
                min='1'
                max={matchCount}
                value={currentMatchIndex + 1}
                onChange={handleInputChange}
                className='w-12 text-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded text-sm font-medium text-blue-600 dark:text-yellow-500 focus:outline-none focus:border-blue-500 dark:focus:border-yellow-500 focus:ring-1 focus:ring-blue-500 dark:focus:ring-yellow-500 transition-colors py-0.5'
              />
              <span className='text-xs text-gray-500'>/ {matchCount} 处</span>
            </div>

            {/* 快捷键提示 */}
            <div className='text-xs text-gray-400 dark:text-gray-500 text-center border-t border-gray-100 dark:border-gray-800 pt-2'>
              <kbd className='px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs'>
                ↑
              </kbd>
              <kbd className='px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs mx-1'>
                ↓
              </kbd>
              导航
              <span className='mx-2'>|</span>
              <kbd className='px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs'>
                ESC
              </kbd>
              关闭
            </div>
          </>
        ) : (
          <div className='text-xs text-gray-600 dark:text-gray-300 text-center leading-5'>
            <div className='font-bold text-blue-600 dark:text-yellow-500 break-words'>
              &quot;{keyword}&quot;
            </div>
            <span>未找到匹配</span>
          </div>
        )}
      </div>
    </>
  )
}
