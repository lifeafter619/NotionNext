import { ArrowSmallUp } from '@/components/HeroIcons'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * 回顶按钮
 * @returns
 */
export default function ReadingProgress({ title }) {
  const [scrollPercentage, setScrollPercentage] = useState(0)
  const [showToast, setShowToast] = useState(false)
  const [savedScrollY, setSavedScrollY] = useState(0)

  function handleScroll() {
    const scrollTop = window.scrollY || window.pageYOffset || 0
    if (scrollTop <= 0) {
      setScrollPercentage(prev => (prev === 0 ? prev : 0))
      return
    }
    const scrollHeight = document.documentElement.scrollHeight
    const clientHeight = document.documentElement.clientHeight
    const scrollableHeight = scrollHeight - clientHeight
    const rawProgress =
      scrollableHeight > 0 ? (scrollTop / scrollableHeight) * 100 : 0
    const progress = Number.isFinite(rawProgress)
      ? Math.min(100, Math.max(0, Math.floor(rawProgress)))
      : 0

    setScrollPercentage(progress)
  }

  // 监听滚动事件
  useEffect(() => {
    let requestId

    function updateScrollPercentage() {
      handleScroll()
      requestId = null
    }

    function handleAnimationFrame() {
      if (requestId) {
        return
      }
      requestId = requestAnimationFrame(updateScrollPercentage)
    }

    handleScroll()
    window.addEventListener('scroll', handleAnimationFrame, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleAnimationFrame)
      if (requestId) {
        cancelAnimationFrame(requestId)
      }
    }
  }, [])

  const handleScrollTop = () => {
    setSavedScrollY(window.scrollY)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }

  const handleBack = e => {
    e.stopPropagation()
    window.scrollTo({ top: savedScrollY, behavior: 'smooth' })
    setShowToast(false)
  }

  const accessibleTitle = title || '阅读进度'

  return (
    <>
      <button
        type='button'
        disabled={scrollPercentage <= 0}
        tabIndex={scrollPercentage > 0 ? 0 : -1}
        title={accessibleTitle}
        aria-label={`${accessibleTitle}，阅读进度 ${scrollPercentage}%，返回顶部`}
        data-scroll-percentage={scrollPercentage}
        onClick={handleScrollTop}
        className={`${scrollPercentage > 0 ? 'w-9 h-9 opacity-100' : 'w-0 h-0 opacity-0 overflow-hidden'} group cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.1] rounded-full flex justify-center items-center duration-200 transition-[width,height,opacity,background-color]`}>
        <ArrowSmallUp className={'w-4 h-4 hidden group-hover:block'} />
        <div className='group-hover:hidden text-[11px] font-medium tabular-nums flex justify-center items-center rounded-full w-6 h-6 bg-zinc-900 text-white dark:bg-zinc-800 dark:text-zinc-100 dark:ring-1 dark:ring-white/15 shadow-sm'>
          {scrollPercentage < 100 ? (
            scrollPercentage
          ) : (
            <ArrowSmallUp className={'w-3.5 h-3.5'} />
          )}
        </div>
      </button>

      {showToast &&
        createPortal(
          <div className='fixed bottom-20 md:bottom-8 left-0 right-0 mx-auto w-fit max-w-md z-[99] animate-fade-in px-4'>
            <div className='bg-white/95 dark:bg-[#1f1f26]/95 backdrop-blur-md rounded-2xl shadow-[var(--geist-shadow-float)] border border-black/[0.08] dark:border-white/[0.1] px-4 py-3 flex items-center justify-between gap-3 min-w-[280px]'>
              <div className='flex items-center gap-2 flex-1 min-w-0'>
                <svg
                  className='w-5 h-5 text-blue-500 shrink-0 self-start mt-0.5'
                  fill='none'
                  stroke='currentColor'
                  viewBox='0 0 24 24'>
                  <path
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    strokeWidth={2}
                    d='M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z'
                  />
                </svg>
                <div className='flex flex-col text-sm md:text-base text-gray-700 dark:text-gray-300'>
                  <span className='font-bold'>已跳转至：</span>
                  <span className='truncate'>{title}</span>
                </div>
              </div>
              <div className='flex items-center gap-2 shrink-0 self-start mt-0.5'>
                <button
                  type='button'
                  onClick={handleBack}
                  className='px-3 py-1 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap'>
                  回到原位置
                </button>
                <button
                  type='button'
                  aria-label='关闭跳转提示'
                  onClick={e => {
                    e.stopPropagation()
                    setShowToast(false)
                  }}
                  className='p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'>
                  <svg
                    className='w-5 h-5'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'>
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth={2}
                      d='M6 18L18 6M6 6l12 12'
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
