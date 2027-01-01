import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import replaceSearchResult from '@/components/Mark'

function normalizeKeyword(keyword) {
  const value = Array.isArray(keyword) ? keyword[0] : keyword
  if (!value) return ''

  try {
    return decodeURIComponent(String(value)).trim()
  } catch {
    return String(value).trim()
  }
}

function getKeywordFromAsPath(asPath) {
  if (!asPath || !asPath.includes('?')) return ''

  const queryString = asPath.split('?')[1]?.split('#')[0]
  if (!queryString) return ''

  return normalizeKeyword(new URLSearchParams(queryString).get('keyword'))
}

function clearSearchHighlights() {
  const highlights = document.querySelectorAll('.search-highlight')
  highlights.forEach(el => {
    const text = document.createTextNode(el.textContent || '')
    el.replaceWith(text)
  })
}

/**
 * 文章内搜索关键词高亮导航组件（通用版本）
 * 从搜索结果跳转过来时，悬浮显示一个可拖拽的导航面板
 * 支持快速跳转到匹配位置
 *
 * 使用方法：在文章页面组件中引入并放置即可
 * import SearchHighlightNav from '@/components/SearchHighlightNav'
 * <SearchHighlightNav />
 */
export default function SearchHighlightNav({ initialKeyword = '' } = {}) {
  const router = useRouter()
  const [eventKeyword, setEventKeyword] = useState(() =>
    normalizeKeyword(initialKeyword)
  )
  const keyword =
    eventKeyword ||
    normalizeKeyword(router.query.keyword) ||
    getKeywordFromAsPath(router.asPath)
  const [matchCount, setMatchCount] = useState(0)
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0)
  const [isVisible, setIsVisible] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const handleArticleSearch = event => {
      setEventKeyword(normalizeKeyword(event.detail?.keyword))
    }

    window.addEventListener('notionnext:article-search', handleArticleSearch)
    return () => {
      window.removeEventListener(
        'notionnext:article-search',
        handleArticleSearch
      )
    }
  }, [])

  useEffect(() => {
    setEventKeyword('')
  }, [router.asPath])

  // 跳转到指定匹配
  const scrollToMatch = useCallback(index => {
    const highlights = document.querySelectorAll('.search-highlight')
    if (highlights.length === 0 || index < 0 || index >= highlights.length)
      return

    const target = highlights[index]

    // 移除其他高亮的选中状态
    highlights.forEach(el => el.classList.remove('ring-4', 'ring-red-500'))
    // 添加当前选中状态
    target.classList.add('ring-4', 'ring-red-500')

    // 滚动到视图中心
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setCurrentMatchIndex(index)
  }, [])

  // 初始化高亮
  useEffect(() => {
    let cancelled = false
    let retryTimer = null

    clearSearchHighlights()
    setMatchCount(0)
    setCurrentMatchIndex(0)

    if (!keyword) {
      setIsVisible(false)
      return
    }

    setIsVisible(true)

    // 延迟执行以确保内容已渲染
    const initHighlight = () => {
      if (cancelled) return

      // 等待文章内容加载
      const article = document.getElementById('notion-article')
      if (!article) {
        retryTimer = setTimeout(initHighlight, 500)
        return
      }

      replaceSearchResult({
        doms: article,
        search: keyword,
        target: {
          element: 'span',
          className:
            'search-highlight bg-yellow-300 dark:bg-yellow-600 text-black dark:text-white px-1 rounded border-b-2 border-red-500 cursor-pointer'
        }
      })
        .then(() => {
          if (cancelled) return

          // 统计匹配数量
          const highlights = document.querySelectorAll('.search-highlight')

          setMatchCount(highlights.length)

          if (highlights.length > 0) {
            // 自动跳转到第一个
            scrollToMatch(0)
          }
        })
        .catch(e => {
          console.error('SearchHighlightNav: replaceSearchResult failed', e)
        })
    }

    // 稍微延迟等待页面水合
    const timer = setTimeout(initHighlight, 1000)

    return () => {
      cancelled = true
      // 清理定时器
      clearTimeout(timer)
      clearTimeout(retryTimer)
    }
  }, [keyword, scrollToMatch])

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

  // 监听输入框变化，直接跳转
  const handleInputChange = e => {
    const val = parseInt(e.target.value)
    if (!isNaN(val) && val >= 1 && val <= matchCount) {
      scrollToMatch(val - 1)
    }
  }

  const handleClose = useCallback(() => {
    setIsVisible(false)
    setEventKeyword('')
    // 移除 URL 中的 keyword 参数，但保留其他参数
    const { pathname, query } = router
    const { keyword: _keyword, ...otherQuery } = query
    router.replace({ pathname, query: otherQuery }, undefined, {
      shallow: true
    })

    // 移除高亮样式
    clearSearchHighlights()
  }, [router])

  // 拖拽逻辑
  const [position, setPosition] = useState({ x: 20, y: 100 }) // x: right, y: top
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

    // Right: 鼠标右移 (clientX 增加) -> right 值应减小
    const deltaX = dragStartMouseRef.current.x - e.clientX

    // Top: 鼠标下移 (clientY 增加) -> top 值应增加
    // 注意：CSS top 属性增加意味着向下移动，鼠标 y 增加也意味着向下移动。
    // 所以 deltaY = e.clientY - dragStartMouseRef.current.y 是移动的距离，应该直接加到 initialTop 上
    const deltaY = e.clientY - dragStartMouseRef.current.y

    let newX = initialDragPosRef.current.x + deltaX
    let newY = initialDragPosRef.current.y + deltaY

    // 边界检查
    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight
    const navWidth = containerRef.current
      ? containerRef.current.offsetWidth
      : 224
    const navHeight = containerRef.current
      ? containerRef.current.offsetHeight
      : 200

    // 限制在屏幕内
    const maxRight = windowWidth - navWidth
    const maxTop = windowHeight - navHeight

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
      // 输入框（评论、面板内数字输入等）中的按键不能被快捷键拦截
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
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        right: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: 90
      }}
      className='bg-white dark:bg-[#1e1e1e] shadow-lg border border-gray-200 dark:border-gray-700 rounded-xl p-3 flex flex-col gap-3 w-56 transition-shadow duration-300 hover:shadow-xl'>
      {/* 拖拽手柄 */}
      <div
        onMouseDown={handleMouseDown}
        className='flex justify-between items-center cursor-move border-b border-gray-100 dark:border-gray-700/50 pb-2 mb-1 select-none'>
        <span className='text-sm font-bold text-indigo-600 dark:text-yellow-500 pointer-events-none flex items-center gap-1.5'>
          <i className='fas fa-search-location'></i>
          内容定位
        </span>
        <button
          onClick={handleClose}
          onMouseDown={e => e.stopPropagation()} // 防止点击关闭时触发拖拽
          className='text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors w-6 h-6 flex items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-gray-800'
          title='关闭 (ESC)'>
          <i className='fas fa-times'></i>
        </button>
      </div>

      {matchCount > 0 ? (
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
              onClick={handlePrev}
              className='flex-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-yellow-500 text-gray-700 dark:text-gray-200 py-1.5 px-2 rounded-lg text-sm transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-1 group'
              title='上一个 (↑ / P)'>
              <i className='fas fa-chevron-up text-xs text-gray-400 group-hover:text-blue-500 dark:group-hover:text-yellow-500'></i>
              上一个
            </button>
            <button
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
  )
}
