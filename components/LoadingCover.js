'use client'
import { useGlobal } from '@/lib/global'
import { useEffect, useRef, useState } from 'react'

// 快速跳转不闪烁：路由切换在 300ms 内完成则不显示任何指示
const SHOW_DELAY_MS = 300

/**
 * Vercel 风格顶部极细进度条 + 轻量可取消提示。
 * 全程仅动画 transform/opacity（0 重绘、0 布局抖动），不遮挡导航与页脚。
 */
export default function LoadingCover() {
  const { onLoading, setOnLoading } = useGlobal()
  const [isVisible, setIsVisible] = useState(false)
  const delayTimerRef = useRef(null)

  useEffect(() => {
    if (onLoading) {
      delayTimerRef.current = setTimeout(
        () => setIsVisible(true),
        SHOW_DELAY_MS
      )
    } else {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current)
        delayTimerRef.current = null
      }
      setIsVisible(false)
    }
    return () => {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current)
        delayTimerRef.current = null
      }
    }
  }, [onLoading])

  if (typeof window === 'undefined' || !isVisible) {
    return null
  }

  return (
    <div id='loading-cover' className='pointer-events-none fixed inset-x-0 top-0 z-50'>
      {/* 顶部极细渐变流光进度条 */}
      <div className='h-[2px] w-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08]'>
        <div
          className='h-full w-1/2 origin-left bg-gradient-to-r from-transparent via-[#0070f3] to-zinc-950 dark:via-[#52a8ff] dark:to-white animate-pulse'
          style={{
            transform: 'translateX(50%)'
          }}
        />
      </div>

      {/* 居中微胶囊，点击可手动关闭 */}
      <div className='mt-20 flex justify-center'>
        <button
          type='button'
          aria-label='取消加载提示'
          onClick={() => setOnLoading(false)}
          className='pointer-events-auto inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.16)] backdrop-blur-md transition-opacity duration-150 hover:text-zinc-950 dark:border-white/15 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:text-white'>
          <span
            aria-hidden='true'
            className='h-2 w-2 rounded-full bg-[#0070f3] dark:bg-[#52a8ff] animate-pulse'
          />
          <span>加载中</span>
        </button>
      </div>
    </div>
  )
}
