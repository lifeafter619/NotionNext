import { useGlobal } from '@/lib/global'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MenuListSide } from './MenuListSide'
import TagGroups from './TagGroups'
import { siteConfig } from '@/lib/config'
import CONFIG from '../config'
import DarkModeButton from './DarkModeButton'

/**
 * 侧边抽屉（零外部 UI 库依赖，通过 Portal 挂载到 document.body，避免被 nav 的 backdrop-filter 截断）
 * 移动端的菜单在这里
 */
export default function SlideOver(props) {
  const { cRef, tagOptions, openSignal = 0 } = props
  const [open, setOpen] = useState(() => openSignal > 0)
  const { locale } = useGlobal()
  const router = useRouter()
  const closeBtnRef = useRef(null)
  const prevAsPathRef = useRef(router.asPath)
  const showDarkMode = siteConfig('HEO_WIDGET_DARK_MODE', true, CONFIG)

  const toggleSlideOvers = useCallback(() => {
    setOpen(currentOpen => !currentOpen)
  }, [])

  useImperativeHandle(
    cRef,
    () => ({
      toggleSlideOvers
    }),
    [toggleSlideOvers]
  )

  useEffect(() => {
    if (prevAsPathRef.current !== router.asPath) {
      prevAsPathRef.current = router.asPath
      setOpen(false)
    }
  }, [router.asPath])

  useEffect(() => {
    if (openSignal > 0) {
      setOpen(true)
    }
  }, [openSignal])

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus?.()

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      role='dialog'
      aria-modal='true'
      aria-label='移动端导航菜单'
      className='fixed inset-0 z-[100] flex justify-end'>
      {/* 背景遮罩 */}
      <div
        aria-hidden='true'
        onClick={() => setOpen(false)}
        className='fixed inset-0 bg-black/45 backdrop-blur-sm transition-opacity duration-200'
      />

      {/* 抽屉面板 */}
      <div className='relative z-10 flex h-full h-[100dvh] w-[min(22rem,calc(100vw-2rem))] max-w-md flex-col border-l border-black/10 bg-[var(--heo-color-card)] shadow-[var(--geist-shadow-float)] dark:border-white/10 dark:bg-[var(--heo-color-bg-dark)] pb-[env(safe-area-inset-bottom)]'>
        {/* 抽屉顶栏 */}
        <div className='flex items-center justify-between border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]'>
          <span className='text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {siteConfig('TITLE')}
          </span>
          <button
            ref={closeBtnRef}
            type='button'
            onClick={() => setOpen(false)}
            className='flex h-9 w-9 items-center justify-center rounded-full border border-black/10 text-zinc-600 transition-colors hover:bg-black/[0.05] hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070f3] dark:border-white/15 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
            aria-label='关闭导航菜单'>
            <i aria-hidden='true' className='fa-solid fa-xmark text-sm' />
          </button>
        </div>

        {/* 抽屉内容 */}
        <div className='flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-6 text-zinc-900 dark:text-zinc-100'>
          {showDarkMode && (
            <section className='space-y-2.5'>
              <div className='text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400'>
                {locale?.MENU?.APPEARANCE || '外观模式'}
              </div>
              <DarkModeButton fullWidth />
            </section>
          )}

          <section className='space-y-2.5'>
            <div className='text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400'>
              {locale.COMMON.BLOG}
            </div>
            <div className='grid grid-cols-2 gap-2'>
              <DrawerQuickLink title='主页' url='/' />
              <DrawerQuickLink title='关于' url='/about' />
            </div>
            <MenuListSide {...props} />
          </section>

          <section className='space-y-2.5'>
            <div className='text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400'>
              {locale.COMMON.TAGS}
            </div>
            <TagGroups tags={tagOptions} />
          </section>
        </div>
      </div>
    </div>,
    document.body
  )
}

function DrawerQuickLink({ title, url }) {
  return (
    <SmartLink
      href={url}
      className='flex min-h-11 items-center justify-between rounded-lg border border-black/[0.08] bg-[var(--heo-color-card-muted)] px-3.5 py-2 text-sm font-medium text-zinc-800 transition-[background-color,border-color,color] duration-150 hover:border-black/20 hover:bg-zinc-950 hover:text-white dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-white/25 dark:hover:bg-zinc-100 dark:hover:text-zinc-950'>
      <span>{title}</span>
      <i aria-hidden='true' className='fas fa-arrow-right text-[11px] opacity-60' />
    </SmartLink>
  )
}
