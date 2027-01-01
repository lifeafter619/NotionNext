import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import dynamic from 'next/dynamic'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import Footer from '../components/Footer'
import Header from '../components/Header'
import { NoticeBar } from '../components/NoticeBar'
import CONFIG from '../config'
import { Style } from '../style'

const Hero = dynamic(() => import('../components/Hero'), { ssr: true })
const PostHeader = dynamic(() => import('../components/PostHeader'), {
  ssr: true
})
const SideRight = dynamic(() => import('../components/SideRight'), {
  ssr: false
})
const LoadingCover = dynamic(() => import('@/components/LoadingCover'), {
  ssr: false
})

const DESKTOP_SIDEBAR_MIN_WIDTH = 1280

const LayoutBase = props => {
  const { children, slotTop, className, post } = props
  const { fullWidth, isDarkMode } = useGlobal()
  const router = useRouter()
  const [showSideRight, setShowSideRight] = useState(false)
  const showHomeBanner =
    siteConfig('HEO_HOME_BANNER_ENABLE', true, CONFIG) !== false
  const announcementImage = props.notice?.articleMeta?.firstImage?.src || null

  useEffect(() => {
    if (router.route === '/404') {
      setShowSideRight(false)
      return undefined
    }

    const syncByWidth = () => {
      setShowSideRight(window.innerWidth >= DESKTOP_SIDEBAR_MIN_WIDTH)
    }

    syncByWidth()

    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(
        `(min-width: ${DESKTOP_SIDEBAR_MIN_WIDTH}px)`
      )
      const handleChange = event => setShowSideRight(event.matches)
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleChange)
        return () => mql.removeEventListener('change', handleChange)
      }
      mql.addListener?.(handleChange)
      return () => mql.removeListener?.(handleChange)
    }

    let resizeRafId = null
    const handleResize = () => {
      if (resizeRafId !== null) return
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = null
        syncByWidth()
      })
    }
    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.removeEventListener('resize', handleResize)
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId)
      }
    }
  }, [router.route])

  const headerSlot = (
    <header>
      <Header {...props} />

      {router.route === '/' ? (
        <>
          <NoticeBar />
          {showHomeBanner && <Hero {...props} />}
        </>
      ) : null}
      {post ? <PostHeader {...props} isDarkMode={isDarkMode} /> : null}
    </header>
  )

  const slotRight =
    router.route === '/404' || !showSideRight ? null : <SideRight {...props} />

  const maxWidth = fullWidth ? 'max-w-[98rem] mx-auto' : 'max-w-[92rem]'
  const HEO_HERO_BODY_REVERSE = siteConfig(
    'HEO_HERO_BODY_REVERSE',
    false,
    CONFIG
  )
  const HEO_LOADING_COVER = siteConfig('HEO_LOADING_COVER', true, CONFIG)
  const HEO_ANIMATE_ON_SCROLL = siteConfig(
    'HEO_ANIMATE_ON_SCROLL',
    false,
    CONFIG
  )

  useEffect(() => {
    if (HEO_ANIMATE_ON_SCROLL) {
      import('@/lib/plugins/wow').then(({ loadWowJS }) => loadWowJS())
    }
  }, [HEO_ANIMATE_ON_SCROLL])

  return (
    <div
      id='theme-heo'
      className={`${siteConfig('FONT_STYLE')} bg-[var(--heo-color-bg)] dark:bg-[var(--heo-color-bg-dark)] h-full min-h-screen flex flex-col scroll-smooth selection:bg-[#0070f3]/15 selection:text-[#0060df] dark:selection:bg-[#52a8ff]/25 dark:selection:text-[#7cc0ff]`}>
      {router.route !== '/404' && announcementImage && (
        <Head>
          <link
            rel='preload'
            as='image'
            href={announcementImage}
            media='(min-width: 1280px)'
            fetchPriority='low'
          />
        </Head>
      )}
      <Style />

      {headerSlot}

      <main
        id='wrapper-outer'
        className={`flex-grow w-full ${maxWidth} mx-auto relative sm:px-5 lg:px-6 ${post ? 'pt-6 md:pt-8' : 'pt-2'}`}>
        <div
          id='container-inner'
          className={`${HEO_HERO_BODY_REVERSE ? 'flex-row-reverse' : ''} w-full mx-auto lg:flex items-start justify-center relative z-10`}>
          <div className={`flex-1 min-w-0 w-full h-auto ${className || ''}`}>
            {slotTop}
            {children}
          </div>

          {router.route !== '/404' && (
            <>
              <div className='hidden min-[1280px]:block min-[1280px]:w-6 flex-shrink-0' />

              <div
                id='sideRightSlot'
                className='hidden min-[1280px]:block h-full w-72 flex-shrink-0'>
                {showSideRight && slotRight}
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />

      {HEO_LOADING_COVER && <LoadingCover />}
    </div>
  )
}

export default LayoutBase
export { LayoutBase, CONFIG as THEME_CONFIG }
