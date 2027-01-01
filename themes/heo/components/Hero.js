import { ArrowSmallRight, PlusSmall } from '@/components/HeroIcons'
import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { warmArticleCover } from '@/lib/utils/warmArticleAssets'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { memo, useEffect, useImperativeHandle, useRef, useState } from 'react'
import CONFIG from '../config'
import { withHeoSubPath } from '../utils/path'

function getPostHref(post) {
  if (post?.href) return withHeoSubPath(post.href)
  if (!post?.slug) return '#'
  const rawSlug = String(post.slug)
  if (/^https?:\/\//i.test(rawSlug)) return rawSlug

  const subPath = siteConfig('SUB_PATH', '') || ''
  const slug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug}`
  return withHeoSubPath(`${subPath}${slug}` || '/')
}

function pushPost(router, post) {
  const href = getPostHref(post)
  if (href && href !== '#') {
    router.push(href)
  }
}

function isLinkablePost(post) {
  return Boolean(post?.href || post?.slug)
}

function getPostTitle(post) {
  const title = post?.title
  if (Array.isArray(title)) return title.filter(Boolean).join(' ') || '未命名'
  if (typeof title === 'string' || typeof title === 'number') {
    return String(title).trim() || '未命名'
  }
  return '未命名'
}

function useDesktopImages() {
  const [showDesktopImages, setShowDesktopImages] = useState(false)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined

    const mediaQuery = window.matchMedia('(min-width: 1280px)')
    const syncVisibility = () => setShowDesktopImages(mediaQuery.matches)
    syncVisibility()

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncVisibility)
      return () => mediaQuery.removeEventListener('change', syncVisibility)
    }

    mediaQuery.addListener?.(syncVisibility)
    return () => mediaQuery.removeListener?.(syncVisibility)
  }, [])

  return showDesktopImages
}

/**
 * 顶部英雄区（保留 Heo 双栏 Bento 骨架，升级 Vercel 质感阴影与无重排交互）
 */
const Hero = props => {
  const HEO_HERO_REVERSE = siteConfig('HEO_HERO_REVERSE', false, CONFIG)
  return (
    <div
      id='hero-wrapper'
      className='recent-top-post-group w-full overflow-x-clip select-none px-4 sm:px-5 lg:px-6 py-1 mb-4'>
      <div
        id='hero'
        style={{ zIndex: 1 }}
        className={`${HEO_HERO_REVERSE ? 'xl:flex-row-reverse' : ''}
           recent-post-top rounded-2xl recent-top-post-group max-w-[92rem] overflow-visible w-full mx-auto flex-row flex-nowrap flex gap-3 relative`}>
        {/* 左侧 banner 组 */}
        <BannerGroup {...props} />

        {/* 右侧置顶文章组 */}
        <TopGroup {...props} />
      </div>
    </div>
  )
}

function BannerGroup(props) {
  return (
    <div
      id='bannerGroup'
      className='flex flex-col justify-between flex-none xl:flex-1 max-w-[46rem] snap-start'>
      <Banner {...props} />
      <GroupMenu />
    </div>
  )
}

function Banner(props) {
  const router = useRouter()
  const { allNavPages = [] } = props
  const navPages = Array.isArray(allNavPages)
    ? allNavPages.filter(post => post?.href || post?.slug)
    : []

  function handleClickBanner() {
    if (navPages.length === 0) return

    const randomIndex = Math.floor(Math.random() * navPages.length)
    pushPost(router, navPages[randomIndex])
  }

  const coverTitle = siteConfig('HEO_HERO_COVER_TITLE', null, CONFIG)

  return (
    <div
      id='banners'
      onClick={handleClickBanner}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          handleClickBanner()
        }
      }}
      role='button'
      tabIndex={0}
      aria-label='随机打开一篇文章'
      className='hidden xl:flex xl:flex-col group h-full heo-surface heo-grid-backdrop rounded-2xl mb-3 relative overflow-hidden cursor-pointer'>
      <div
        id='banner-title'
        className='z-10 flex flex-col absolute top-9 left-9'>
        <div className='text-[2.1rem] font-medium tracking-tight leading-[1.22] mb-3 text-zinc-900 dark:text-zinc-50'>
          {siteConfig('HEO_HERO_TITLE_1', null, CONFIG)}
          <br />
          {siteConfig('HEO_HERO_TITLE_2', null, CONFIG)}
        </div>
        <div className='inline-flex items-center w-fit rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.06] backdrop-blur-sm px-3 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 shadow-[var(--geist-shadow-sm)]'>
          {siteConfig('HEO_HERO_TITLE_3', null, CONFIG)}
        </div>
      </div>

      {/* 斜向滚动的图标 */}
      <TagsGroupBar />

      {/* 遮罩：克制的毛玻璃态 + 平滑位移动效 */}
      <div
        id='banner-cover'
        className='z-20 rounded-2xl overflow-hidden opacity-0 group-hover:opacity-100 duration-300 transition-opacity backdrop-blur-md bg-[#121629]/90 dark:bg-[#14141b]/90 text-white cursor-pointer absolute inset-0 flex justify-start items-center'>
        <div className='ml-10 -translate-x-8 group-hover:translate-x-0 duration-300 transition-transform ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center gap-4'>
          <div className='text-5xl text-white font-medium tracking-tight'>
            {coverTitle}
          </div>
          <div className='text-white/75'>
            <ArrowSmallRight className='w-12 h-12 stroke-[1.75]' />
          </div>
        </div>
      </div>
    </div>
  )
}

const TagsGroupBar = memo(function TagsGroupBar() {
  const showDesktopImages = useDesktopImages()
  const icons = siteConfig('HEO_GROUP_ICONS', null, CONFIG)
  const groupIcons = Array.isArray(icons)
    ? icons.filter(Boolean).concat(icons.filter(Boolean))
    : []

  if (!showDesktopImages) return null

  return (
    <div className='tags-group-all flex -rotate-[26deg] h-full opacity-90'>
      <div className='tags-group-wrapper flex flex-nowrap absolute top-16'>
        {groupIcons?.map((g, index) => {
          return (
            <div key={index} className='tags-group-icon-pair ml-5 select-none'>
              <div
                style={{ background: g.color_1 }}
                className='tags-group-icon w-24 h-24 rounded-2xl flex items-center justify-center text-white text-lg font-bold shadow-[0_6px_18px_-6px_rgba(15,23,42,0.22)] ring-1 ring-black/[0.06]'>
                <LazyImage
                  width={80}
                  height={80}
                  sizes='80px'
                  fetchPriority='low'
                  src={g.img_1}
                  alt={g.title_1}
                  title={g.title_1}
                  className='w-2/3 hidden xl:block'
                />
              </div>
              <div
                style={{ background: g.color_2 }}
                className='tags-group-icon mt-4 w-24 h-24 rounded-2xl flex items-center justify-center text-white text-lg font-bold shadow-[0_6px_18px_-6px_rgba(15,23,42,0.22)] ring-1 ring-black/[0.06]'>
                <LazyImage
                  width={80}
                  height={80}
                  sizes='80px'
                  fetchPriority='low'
                  src={g.img_2}
                  alt={g.title_2}
                  title={g.title_2}
                  className='w-2/3 hidden xl:block'
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
})

/**
 * 英雄区左下角 3 个置顶分类卡：
 * 移除引起布局重排的 xl:hover:w-1/2 宽度动画，改为纯 GPU 位移与精致渐变阴影层次
 */
function GroupMenu() {
  const url_1 = siteConfig('HEO_HERO_CATEGORY_1', {}, CONFIG)?.url || ''
  const title_1 = siteConfig('HEO_HERO_CATEGORY_1', {}, CONFIG)?.title || ''
  const url_2 = siteConfig('HEO_HERO_CATEGORY_2', {}, CONFIG)?.url || ''
  const title_2 = siteConfig('HEO_HERO_CATEGORY_2', {}, CONFIG)?.title || ''
  const url_3 = siteConfig('HEO_HERO_CATEGORY_3', {}, CONFIG)?.url || ''
  const title_3 = siteConfig('HEO_HERO_CATEGORY_3', {}, CONFIG)?.title || ''

  const tileBase =
    'group relative overflow-hidden flex h-20 flex-1 justify-start items-center text-white rounded-2xl border border-white/15 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.28)] transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(15,23,42,0.38)]'

  return (
    <div className='h-[168px] select-none xl:h-20 flex flex-col justify-between gap-2.5 xl:flex-row w-28 sm:w-40 lg:w-48 xl:w-full xl:flex-nowrap xl:gap-3'>
      <SmartLink
        href={url_1 || '#'}
        className={`${tileBase} bg-gradient-to-br from-[#4f65f0] to-[#3b82f6]`}>
        <div className='font-medium text-sm sm:text-base lg:text-lg pl-4 sm:pl-5 relative z-10 tracking-tight'>
          {title_1}
          <span className='block mt-1 w-5 h-0.5 bg-white/75 rounded-full transition-transform duration-200 origin-left group-hover:scale-x-150' />
        </div>
        <div className='hidden lg:block absolute right-4 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] transition-[transform,opacity] scale-125 translate-y-3 rotate-12 opacity-20 group-hover:opacity-45 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i aria-hidden='true' className='fa-solid fa-star text-3xl' />
        </div>
      </SmartLink>

      <SmartLink
        href={url_2 || '#'}
        className={`${tileBase} bg-gradient-to-br from-[#f97316] to-[#ec4899]`}>
        <div className='font-medium text-sm sm:text-base lg:text-lg pl-4 sm:pl-5 relative z-10 tracking-tight'>
          {title_2}
          <span className='block mt-1 w-5 h-0.5 bg-white/75 rounded-full transition-transform duration-200 origin-left group-hover:scale-x-150' />
        </div>
        <div className='hidden lg:block absolute right-4 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] transition-[transform,opacity] scale-125 translate-y-3 rotate-12 opacity-20 group-hover:opacity-45 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i aria-hidden='true' className='fa-solid fa-fire-flame-curved text-3xl' />
        </div>
      </SmartLink>

      <SmartLink
        href={url_3 || '#'}
        className={`${tileBase} hidden xl:flex bg-gradient-to-br from-[#0ea5e9] to-[#14b8a6]`}>
        <div className='font-medium text-lg pl-5 relative z-10 tracking-tight'>
          {title_3}
          <span className='block mt-1 w-5 h-0.5 bg-white/75 rounded-full transition-transform duration-200 origin-left group-hover:scale-x-150' />
        </div>
        <div className='absolute right-4 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] transition-[transform,opacity] scale-125 translate-y-3 rotate-12 opacity-20 group-hover:opacity-45 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i aria-hidden='true' className='fa-solid fa-book-bookmark text-3xl' />
        </div>
      </SmartLink>
    </div>
  )
}

function TopGroup(props) {
  const { latestPosts, allNavPages, siteInfo } = props
  const { locale } = useGlobal()
  const todayCardRef = useRef()
  function handleMouseLeave() {
    todayCardRef.current?.coverUp?.()
  }

  const topPosts = getTopPosts({ latestPosts, allNavPages })

  return (
    <div
      id='hero-right-wrapper'
      onMouseLeave={handleMouseLeave}
      className='flex-1 min-w-0 relative snap-start'>
      <div
        id='top-group'
        className='w-full flex gap-3 xl:grid xl:grid-cols-3 xl:gap-3 xl:h-[342px] overflow-x-auto xl:overflow-visible snap-x snap-mandatory pb-1 xl:pb-0'>
        {topPosts?.map((p, index) => {
          const href = getPostHref(p)
          const headerImage = p?.pageCoverThumbnail || siteInfo?.pageCover
          const title = getPostTitle(p)
          const handleWarmArticle = () => warmArticleCover(p)
          return (
            <SmartLink
              href={href}
              key={index}
              onMouseEnter={handleWarmArticle}
              onTouchStart={handleWarmArticle}
              className='block shrink-0 w-full min-w-full sm:w-52 sm:min-w-[13rem] xl:min-w-0 xl:w-full snap-start'>
              <div className='heo-surface heo-surface-interactive cursor-pointer h-[166px] group relative flex flex-col w-full overflow-hidden rounded-2xl dark:text-zinc-100'>
                <div className='heo-post-cover w-full flex-none overflow-hidden bg-[var(--heo-color-card-muted)] dark:bg-[var(--heo-color-card-muted-dark)]'>
                  {headerImage ? (
                    <LazyImage
                      loading={index === 0 ? 'eager' : undefined}
                      fetchPriority='low'
                      width={480}
                      height={210}
                      sizes='(min-width: 1280px) 18vw, (min-width: 640px) 13rem, calc(100vw - 2.5rem)'
                      className='w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]'
                      alt={title}
                      src={headerImage}
                    />
                  ) : (
                    <div className='w-full h-full flex items-center justify-center text-zinc-400'>
                      <i aria-hidden='true' className='fas fa-file-lines text-2xl' />
                    </div>
                  )}
                </div>
                <div className='group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] line-clamp-2 overflow-hidden px-3 py-2 text-[15px] font-medium leading-snug tracking-tight transition-colors duration-150'>
                  {title}
                </div>
                {/* hover 悬浮的 ‘荐’ 徽章 */}
                <div className='opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 duration-200 transition-[opacity,transform] absolute top-2 left-2 bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] text-white dark:text-zinc-950 rounded-full px-2 py-0.5 text-[11px] font-bold shadow-sm'>
                  {locale.COMMON.RECOMMEND_BADGES}
                </div>
              </div>
            </SmartLink>
          )
        })}
      </div>
      <TodayCard cRef={todayCardRef} siteInfo={siteInfo} />
    </div>
  )
}

function getTopPosts({ latestPosts, allNavPages }) {
  const latest = Array.isArray(latestPosts)
    ? latestPosts.filter(isLinkablePost)
    : []
  const navPages = Array.isArray(allNavPages)
    ? allNavPages.filter(isLinkablePost)
    : []
  const recommendTag = siteConfig('HEO_HERO_RECOMMEND_POST_TAG', '', CONFIG)

  if (!recommendTag) {
    return latest.slice(0, 6)
  }

  let sortPosts = []

  if (
    siteConfig('HEO_HERO_RECOMMEND_POST_SORT_BY_UPDATE_TIME', false, CONFIG)
  ) {
    sortPosts = [...navPages].sort((a, b) => {
      const dateA = new Date(a?.lastEditedDate || 0)
      const dateB = new Date(b?.lastEditedDate || 0)
      return dateB - dateA
    })
  } else {
    sortPosts = [...navPages]
  }

  const topPosts = []
  for (const post of sortPosts) {
    if (topPosts.length === 6) {
      break
    }
    if (Array.isArray(post?.tags) && post.tags.includes(recommendTag)) {
      topPosts.push(post)
    }
  }
  return topPosts
}

function TodayCard({ cRef, siteInfo }) {
  const router = useRouter()
  const showDesktopImages = useDesktopImages()
  const link = siteConfig('HEO_HERO_TITLE_LINK', null, CONFIG)
  const { locale } = useGlobal()
  const coverEnable = siteConfig(
    'HEO_HERO_RECOMMEND_COVER_ENABLE',
    true,
    CONFIG
  )
  const [isCoverUp, setIsCoverUp] = useState(coverEnable)

  useImperativeHandle(cRef, () => {
    return {
      coverUp: () => {
        if (coverEnable) {
          setIsCoverUp(true)
        }
      }
    }
  })

  function handleClickShowMore(e) {
    e.stopPropagation()
    setIsCoverUp(false)
  }

  function handleCardClick() {
    if (link) {
      router.push(withHeoSubPath(link))
    }
  }

  if (!coverEnable || !showDesktopImages) {
    return null
  }

  return (
    <div
      id='today-card'
      className={`${
        isCoverUp ? '' : 'pointer-events-none'
      } overflow-hidden absolute hidden xl:flex flex-1 flex-col h-full top-0 w-full rounded-2xl`}>
      <div
        id='card-body'
        className={`${
          isCoverUp
            ? `opacity-100 ${link ? 'cursor-pointer' : 'cursor-default'}`
            : 'opacity-0 transform scale-105 pointer-events-none'
        } shadow-[var(--geist-shadow-card)] border border-white/10 transition-[opacity,transform] duration-200 today-card h-full bg-zinc-950 rounded-2xl relative overflow-hidden flex items-end`}>
        {link && (
          <button
            type='button'
            aria-label='打开推荐文章'
            onClick={handleCardClick}
            className={`${isCoverUp ? '' : 'hidden pointer-events-none'} absolute inset-0 z-20 cursor-pointer`}>
            <span className='sr-only'>打开推荐文章</span>
          </button>
        )}

        <div
          id='today-card-info'
          className='z-30 pointer-events-none flex justify-between w-full relative text-white p-8 items-end bg-gradient-to-t from-black/80 via-black/35 to-transparent pb-9 pt-24'>
          <div className='flex flex-col'>
            <div className='text-xs font-medium uppercase tracking-wider text-white/75 mb-1'>
              {siteConfig('HEO_HERO_TITLE_4', null, CONFIG)}
            </div>
            <div className='text-3xl font-medium tracking-tight'>
              {siteConfig('HEO_HERO_TITLE_5', null, CONFIG)}
            </div>
          </div>
          <button
            type='button'
            onClick={handleClickShowMore}
            className={`${isCoverUp ? '' : 'hidden pointer-events-none'} pointer-events-auto z-10 group flex items-center px-3.5 h-10 justify-center rounded-full border border-white/20 bg-white/15 backdrop-blur-md hover:bg-white/25 transition-colors duration-150 text-sm font-medium`}>
            <PlusSmall
              className='group-hover:rotate-180 duration-300 transition-transform w-5 h-5 mr-1.5 bg-white rounded-full stroke-black'
            />
            <span id='more' className='select-none'>
              {locale.COMMON.RECOMMEND_POSTS}
            </span>
          </button>
        </div>

        <LazyImage
          priority
          loading='eager'
          width={900}
          height={342}
          sizes='(min-width: 1280px) 44rem, 100vw'
          src={siteInfo?.pageCover}
          id='today-card-cover'
          alt='Today Card Cover'
          className={`${
            isCoverUp ? '' : 'pointer-events-none'
          } object-cover cursor-pointer today-card-cover absolute w-full h-full top-0`}
        />
      </div>
    </div>
  )
}

export default Hero
