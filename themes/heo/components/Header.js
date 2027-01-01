import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useRef, useState } from 'react'
import DarkModeButton from './DarkModeButton'
import Logo from './Logo'
import { MenuListTop } from './MenuListTop'
import RandomPostButton from './RandomPostButton'
import ReadingProgress from './ReadingProgress'
import SearchButton from './SearchButton'
import dynamic from 'next/dynamic'
import CONFIG from '../config'

const SlideOver = dynamic(() => import('./SlideOver'), { ssr: false })

/**
 * 页头：顶部导航（Vercel 风格磨砂玻璃 + 1px 底边线 + 纯 GPU 位移切换）
 */
const Header = props => {
  const initiallyOverPostCover = Boolean(props.post)
  const [fixedNav, setFixedNav] = useState(initiallyOverPostCover)
  const [textWhite, setTextWhite] = useState(initiallyOverPostCover)
  const [navBgWhite, setBgWhite] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [hasPostBg, setHasPostBg] = useState(initiallyOverPostCover)
  const [showSlideOver, setShowSlideOver] = useState(false)
  const [slideOverOpenSignal, setSlideOverOpenSignal] = useState(0)

  const router = useRouter()
  const showDarkMode = siteConfig('HEO_WIDGET_DARK_MODE', true, CONFIG)
  const showReadingProgress = siteConfig('HEO_WIDGET_TO_TOP', true, CONFIG)
  const slideOverRef = useRef()
  const postBgRef = useRef(null)
  const prevScrollYRef = useRef(0)
  const tickingRef = useRef(false)
  const animationFrameRef = useRef(null)

  const toggleMenuOpen = () => {
    if (slideOverRef?.current?.toggleSlideOvers) {
      slideOverRef.current.toggleSlideOvers()
      return
    }
    setShowSlideOver(true)
    setSlideOverOpenSignal(signal => signal + 1)
  }

  const applyScrollState = useCallback(() => {
    const scrollS = window.scrollY

    if (scrollS <= 1) {
      setFixedNav(Boolean(postBgRef.current))
      setBgWhite(false)
      setTextWhite(Boolean(postBgRef.current))
    } else {
      setFixedNav(true)
      setTextWhite(false)
      setBgWhite(true)
    }

    setActiveIndex(scrollS > prevScrollYRef.current && scrollS > 64 ? 1 : 0)
    prevScrollYRef.current = scrollS
  }, [])

  useEffect(() => {
    postBgRef.current = document.querySelector('#post-bg')
    setHasPostBg(!!postBgRef.current)
    applyScrollState()
  }, [router.asPath, applyScrollState])

  useEffect(() => {
    const handleScroll = () => {
      if (tickingRef.current) return

      tickingRef.current = true
      animationFrameRef.current = window.requestAnimationFrame(() => {
        applyScrollState()
        tickingRef.current = false
        animationFrameRef.current = null
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (animationFrameRef.current) {
        window.cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
      }
      tickingRef.current = false
    }
  }, [applyScrollState])

  return (
    <>
      {/* fixed 时留白高度 */}
      {fixedNav && !hasPostBg && <div className='h-16' />}

      {/* 顶部导航菜单栏 */}
      <nav
        id='nav'
        className={`z-40 h-16 top-0 w-full transition-[background-color,border-color,box-shadow,color] duration-200
            ${fixedNav ? 'fixed' : 'relative'}
            ${textWhite ? 'text-white' : 'text-zinc-900 dark:text-zinc-100'}
            ${
              navBgWhite
                ? 'bg-white/80 dark:bg-[#18171d]/80 backdrop-blur-md backdrop-saturate-150 border-b border-black/[0.07] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                : textWhite
                  ? 'bg-[#121629]/85 dark:bg-[#121218]/85 backdrop-blur-sm border-b border-white/[0.08]'
                  : 'bg-transparent border-b border-transparent'
            }`}
        style={
          fixedNav
            ? {
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 40,
                height: '4rem'
              }
            : undefined
        }>
        <div className='flex h-full mx-auto justify-between items-center max-w-[92rem] px-4 sm:px-6 gap-3'>
          {/* 左侧 logo */}
          <Logo {...props} />

          {/* 中间菜单：overflow-visible 保证下拉菜单不被裁剪，纯 GPU transform/opacity 切换 */}
          <div
            id='nav-bar-swipe'
            className='hidden lg:flex flex-grow items-center justify-center h-full relative w-full overflow-visible'>
            <div
              className={`absolute inset-x-0 flex justify-center transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                activeIndex === 0
                  ? 'opacity-100 translate-y-0 visible pointer-events-auto'
                  : 'opacity-0 -translate-y-4 invisible pointer-events-none'
              }`}>
              <MenuListTop {...props} />
            </div>
            <div
              className={`absolute inset-x-0 flex justify-center transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                activeIndex === 1
                  ? 'opacity-100 translate-y-0 visible pointer-events-auto'
                  : 'opacity-0 translate-y-4 invisible pointer-events-none'
              }`}>
              <span className='text-sm font-medium tracking-tight text-zinc-700 dark:text-zinc-300 truncate max-w-md'>
                {siteConfig('AUTHOR') || siteConfig('TITLE')}{' '}
                {siteConfig('BIO') && (
                  <span className='mx-1.5 opacity-40'>/</span>
                )}{' '}
                <span className='font-normal opacity-80'>
                  {siteConfig('BIO')}
                </span>
              </span>
            </div>
          </div>

          {/* 右侧固定操作组 */}
          <div className='flex flex-shrink-0 justify-end items-center w-auto lg:min-w-48 gap-1.5'>
            <RandomPostButton {...props} />
            <SearchButton {...props} />
            {!siteConfig('THEME_SWITCH') && showDarkMode && (
              <div className='hidden md:block'>
                <DarkModeButton {...props} />
              </div>
            )}
            {showReadingProgress && (
              <ReadingProgress title={props.post?.title || '阅读进度'} />
            )}

            {/* 移动端菜单按钮 */}
            <button
              type='button'
              onClick={toggleMenuOpen}
              className='flex lg:hidden w-10 h-10 justify-center items-center cursor-pointer rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors'
              aria-label='打开菜单'>
              <i aria-hidden='true' className='fas fa-bars text-sm' />
            </button>
          </div>
        </div>
      </nav>

      {/* 右边侧拉抽屉（置于 nav 外并通过 Portal 挂载到 body，避免 nav 的 backdrop-filter 截断 fixed 定位） */}
      {showSlideOver && (
        <SlideOver
          cRef={slideOverRef}
          openSignal={slideOverOpenSignal}
          {...props}
        />
      )}
    </>
  )
}

export default Header
