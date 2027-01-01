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
 * 页头：顶部导航
 * @param {*} param0
 * @returns
 */
const Header = props => {
  // LayoutBase renders PostHeader whenever `post` exists, so the server already
  // knows that the nav overlays #post-bg. Match that geometry during SSR;
  // otherwise hydration changes relative -> fixed and shifts the page by 64px.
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
  // 缓存 #post-bg 节点的引用，避免每次滚动都重新查询 DOM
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

    setActiveIndex(scrollS > prevScrollYRef.current ? 1 : 0)
    prevScrollYRef.current = scrollS
  }, [])

  // 路由变化后重新探测 #post-bg 与初始化导航状态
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
      <style jsx>{`
        @keyframes fade-in-down {
          0% {
            opacity: 0.5;
            transform: translateY(-30%);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes fade-in-up {
          0% {
            opacity: 0.5;
            transform: translateY(30%);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .fade-in-down {
          animation: fade-in-down 0.3s ease-in-out;
        }

        .fade-in-up {
          animation: fade-in-up 0.3s ease-in-out;
        }
      `}</style>

      {/* fixed时留白高度 */}
      {fixedNav && !hasPostBg && <div className='h-16'></div>}

      {/* 顶部导航菜单栏 */}
      <nav
        id='nav'
        className={`z-20 h-16 top-0 w-full duration-300 transition-all
            ${fixedNav ? 'fixed' : 'relative bg-transparent'} 
            ${textWhite ? 'text-white ' : 'text-black dark:text-white'}  
            ${navBgWhite ? 'bg-white dark:bg-[#18171d] shadow' : textWhite ? 'bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-bg-dark)]' : 'bg-transparent'}`}
        style={
          fixedNav
            ? {
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 20,
                height: '4rem'
              }
            : undefined
        }>
        <div className='flex h-full mx-auto justify-between items-center max-w-[86rem] px-4 sm:px-6 gap-3'>
          {/* 左侧logo */}
          <Logo {...props} />

          {/* 中间菜单 */}
          <div
            id='nav-bar-swipe'
            className={`hidden lg:flex flex-grow flex-col items-center justify-center h-full relative w-full`}>
            <div
              className={`absolute transition-all duration-700 ${activeIndex === 0 ? 'opacity-100 mt-0' : '-mt-20 opacity-0 invisible'}`}>
              <MenuListTop {...props} />
            </div>
            <div
              className={`absolute transition-all duration-700 ${activeIndex === 1 ? 'opacity-100 mb-0' : '-mb-20 opacity-0 invisible'}`}>
              <h1 className='font-bold text-center text-light-400 dark:text-gray-400'>
                {siteConfig('AUTHOR') || siteConfig('TITLE')}{' '}
                {siteConfig('BIO') && <>|</>} {siteConfig('BIO')}
              </h1>
            </div>
          </div>

          {/* 右侧固定 */}
          <div className='flex flex-shrink-0 justify-end items-center w-auto lg:min-w-48 gap-1'>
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
              className='flex lg:hidden w-11 justify-center items-center h-11 cursor-pointer rounded-full hover:bg-black hover:bg-opacity-10 transition-colors'
              aria-label='打开菜单'>
              <i aria-hidden='true' className='fas fa-bars' />
            </button>
          </div>

          {/* 右边侧拉抽屉 */}
          {showSlideOver && (
            <SlideOver
              cRef={slideOverRef}
              openSignal={slideOverOpenSignal}
              {...props}
            />
          )}
        </div>
      </nav>
    </>
  )
}

export default Header
