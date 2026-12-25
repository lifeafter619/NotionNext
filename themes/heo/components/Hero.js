// import Image from 'next/image'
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
 * 顶部英雄区
 * 左右布局，
 * 左侧：banner组
 * 右侧：今日卡牌遮罩
 * @returns
 */
const Hero = props => {
  const HEO_HERO_REVERSE = siteConfig('HEO_HERO_REVERSE', false, CONFIG)
  return (
    <div
      id='hero-wrapper'
      className='recent-top-post-group w-full overflow-hidden select-none px-5 mb-4'>
      <div
        id='hero'
        style={{ zIndex: 1 }}
        className={`${HEO_HERO_REVERSE ? 'xl:flex-row-reverse' : ''}
           recent-post-top rounded-[12px] 2xl:px-5 recent-top-post-group max-w-[86rem] overflow-hidden w-full mx-auto flex-row flex-nowrap flex relative`}>
        {/* 左侧banner组 */}
        <BannerGroup {...props} />

        {/* 中间留白 */}
        <div className='px-1.5 h-full'></div>

        {/* 右侧置顶文章组 */}
        <TopGroup {...props} />
      </div>
    </div>
  )
}

/**
 * 英雄区左侧banner组
 * @returns
 */
function BannerGroup(props) {
  return (
    // 左侧英雄区
    <div
      id='bannerGroup'
      className='flex flex-col justify-between flex-none xl:flex-1 mr-2 max-w-[42rem] snap-start'>
      {/* 动图 */}
      <Banner {...props} />
      {/* 导航分类 */}
      <GroupMenu />
    </div>
  )
}

/**
 * 英雄区左上角banner动图
 * @returns
 */
function Banner(props) {
  const router = useRouter()
  const { allNavPages = [] } = props
  const navPages = Array.isArray(allNavPages)
    ? allNavPages.filter(post => post?.href || post?.slug)
    : []
  /**
   * 随机跳转文章
   */
  function handleClickBanner() {
    if (navPages.length === 0) return

    const randomIndex = Math.floor(Math.random() * navPages.length)
    pushPost(router, navPages[randomIndex])
  }

  // 遮罩文字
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
      className='hidden xl:flex xl:flex-col group h-full bg-[var(--heo-color-card)] dark:bg-[var(--heo-color-card-dark)] rounded-xl border dark:border-gray-700 mb-3 relative overflow-hidden'>
      <div
        id='banner-title'
        className='z-10 flex flex-col absolute top-10 left-10'>
        <div className='text-4xl font-bold mb-3  dark:text-white'>
          {siteConfig('HEO_HERO_TITLE_1', null, CONFIG)}
          <br />
          {siteConfig('HEO_HERO_TITLE_2', null, CONFIG)}
        </div>
        <div className='text-xs text-gray-600  dark:text-gray-200'>
          {siteConfig('HEO_HERO_TITLE_3', null, CONFIG)}
        </div>
      </div>

      {/* 斜向滚动的图标 */}
      <TagsGroupBar />

      {/* 遮罩 */}
      <div
        id='banner-cover'
        style={{ backdropFilter: 'blur(15px)' }}
        className={
          'z-20 rounded-xl overflow-hidden opacity-0 group-hover:opacity-100 duration-300 transition-all bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] dark:text-white cursor-pointer absolute w-full h-full top-0 flex justify-start items-center'
        }>
        <div className='ml-12 -translate-x-32 group-hover:translate-x-0 duration-300 transition-all ease-in'>
          <div className='text-7xl text-white font-extrabold'>{coverTitle}</div>
          <div className='-ml-3 text-gray-300'>
            <ArrowSmallRight className={'w-24 h-24 stroke-2'} />
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * 图标滚动标签组
 * 英雄区左上角banner条中斜向滚动的图标
 */
const TagsGroupBar = memo(function TagsGroupBar() {
  const showDesktopImages = useDesktopImages()
  const icons = siteConfig('HEO_GROUP_ICONS', null, CONFIG)
  const groupIcons = Array.isArray(icons)
    ? icons.filter(Boolean).concat(icons.filter(Boolean))
    : []

  if (!showDesktopImages) return null

  return (
    <div className='tags-group-all flex -rotate-[30deg] h-full'>
      <div className='tags-group-wrapper flex flex-nowrap absolute top-16'>
        {groupIcons?.map((g, index) => {
          return (
            <div key={index} className='tags-group-icon-pair ml-6 select-none'>
              <div
                style={{ background: g.color_1 }}
                className={
                  'tags-group-icon w-28 h-28 rounded-3xl flex items-center justify-center text-white text-lg font-bold shadow-md'
                }>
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
                className={
                  'tags-group-icon  mt-5 w-28 h-28 rounded-3xl flex items-center justify-center text-white text-lg font-bold shadow-md'
                }>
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
 * 英雄区左下角3个指定分类按钮
 * @returns
 */
function GroupMenu() {
  const url_1 = siteConfig('HEO_HERO_CATEGORY_1', {}, CONFIG)?.url || ''
  const title_1 = siteConfig('HEO_HERO_CATEGORY_1', {}, CONFIG)?.title || ''
  const url_2 = siteConfig('HEO_HERO_CATEGORY_2', {}, CONFIG)?.url || ''
  const title_2 = siteConfig('HEO_HERO_CATEGORY_2', {}, CONFIG)?.title || ''
  const url_3 = siteConfig('HEO_HERO_CATEGORY_3', {}, CONFIG)?.url || ''
  const title_3 = siteConfig('HEO_HERO_CATEGORY_3', {}, CONFIG)?.title || ''

  return (
    <div className='h-[165px] select-none xl:h-20 flex flex-col justify-between xl:space-y-0 xl:flex-row w-28 lg:w-48 xl:w-full xl:flex-nowrap xl:space-x-3'>
      <SmartLink
        href={url_1 || '#'}
        className='group relative overflow-hidden bg-gradient-to-r from-blue-500 to-blue-400 flex h-20 justify-start items-center text-white rounded-xl xl:hover:w-1/2 xl:w-1/3 transition-all duration-500 ease-in'>
        <div className='font-bold lg:text-lg  pl-5 relative -mt-2'>
          {title_1}
          <span className='absolute -bottom-0.5 left-5 w-5 h-0.5 bg-white rounded-full'></span>
        </div>
        <div className='hidden lg:block absolute right-6  duration-700 ease-in-out transition-all scale-[2] translate-y-6 rotate-12 opacity-20 group-hover:opacity-80 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i className='fa-solid fa-star text-4xl'></i>
        </div>
      </SmartLink>
      <SmartLink
        href={url_2 || '#'}
        className='group relative overflow-hidden bg-gradient-to-r from-red-500 to-yellow-500 flex h-20 justify-start items-center text-white rounded-xl xl:hover:w-1/2 xl:w-1/3 transition-all duration-500 ease-in'>
        <div className='font-bold lg:text-lg pl-5 relative -mt-2'>
          {title_2}
          <span className='absolute -bottom-0.5 left-5 w-5 h-0.5 bg-white rounded-full'></span>
        </div>
        <div className='hidden lg:block absolute right-6  duration-700 ease-in-out transition-all scale-[2] translate-y-6 rotate-12 opacity-20 group-hover:opacity-80 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i className='fa-solid fa-fire-flame-curved text-4xl'></i>
        </div>
      </SmartLink>
      {/* 第三个标签在小屏上不显示 */}
      <SmartLink
        href={url_3 || '#'}
        className='group relative overflow-hidden bg-gradient-to-r from-teal-300 to-cyan-300 hidden h-20 xl:flex justify-start items-center text-white rounded-xl xl:hover:w-1/2 xl:w-1/3 transition-all duration-500 ease-in'>
        <div className='font-bold text-lg pl-5 relative -mt-2'>
          {title_3}
          <span className='absolute -bottom-0.5 left-5 w-5 h-0.5 bg-white rounded-full'></span>
        </div>
        <div className='absolute right-6 duration-700 ease-in-out transition-all scale-[2] translate-y-6 rotate-12 opacity-20 group-hover:opacity-80 group-hover:scale-100 group-hover:translate-y-0 group-hover:rotate-0'>
          <i className='fa-solid fa-book-bookmark text-4xl '></i>
        </div>
      </SmartLink>
    </div>
  )
}

/**
 * 置顶文章区域
 */
function TopGroup(props) {
  const { latestPosts, allNavPages, siteInfo } = props
  const { locale } = useGlobal()
  const todayCardRef = useRef()
  function handleMouseLeave() {
    todayCardRef.current?.coverUp?.()
  }

  // 获取置顶推荐文章
  const topPosts = getTopPosts({ latestPosts, allNavPages })
  const todayCardHasCover = Boolean(
    siteConfig('HEO_HERO_RECOMMEND_COVER_ENABLE', true, CONFIG) &&
      siteInfo?.pageCover
  )

  return (
    <div
      id='hero-right-wrapper'
      onMouseLeave={handleMouseLeave}
      className='flex-1 min-w-0 relative snap-start'>
      {/* 置顶推荐文章 */}
      <div
        id='top-group'
        className='w-full flex space-x-3 xl:space-x-0 xl:grid xl:grid-cols-3 xl:gap-3 xl:h-[342px] overflow-x-auto xl:overflow-visible snap-x snap-mandatory pb-1 xl:pb-0'>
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
              <div className='cursor-pointer h-[164px] group relative flex flex-col w-full overflow-hidden shadow bg-white dark:bg-black dark:text-white rounded-xl'>
                {headerImage ? (
                  <LazyImage
                    priority={index === 0 && !todayCardHasCover}
                    loading={index === 0 ? 'eager' : undefined}
                    width={505}
                    height={220}
                    sizes='(min-width: 1280px) 18vw, (min-width: 640px) 13rem, calc(100vw - 2.5rem)'
                    className='heo-post-cover w-full flex-none object-cover object-center'
                    alt={title}
                    src={headerImage}
                  />
                ) : (
                  <div className='heo-post-cover w-full flex-none bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400'>
                    <i className='fas fa-file-lines text-2xl' />
                  </div>
                )}
                <div className='group-hover:text-indigo-600 dark:group-hover:text-yellow-600 line-clamp-2 overflow-hidden m-2 font-semibold'>
                  {title}
                </div>
                {/* hover 悬浮的 ‘荐’ 字 */}
                <div className='opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0 duration-200 transition-all absolute -top-2 -left-2 bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] text-[var(--heo-color-primary-text)] rounded-xl overflow-hidden pr-2 pb-2 pl-4 pt-4 text-xs'>
                  {locale.COMMON.RECOMMEND_BADGES}
                </div>
              </div>
            </SmartLink>
          )
        })}
      </div>
      {/* 一个大的跳转文章卡片 */}
      <TodayCard cRef={todayCardRef} siteInfo={siteInfo} />
    </div>
  )
}

/**
 * 获取推荐置顶文章
 */
function getTopPosts({ latestPosts, allNavPages }) {
  const latest = Array.isArray(latestPosts)
    ? latestPosts.filter(isLinkablePost)
    : []
  const navPages = Array.isArray(allNavPages)
    ? allNavPages.filter(isLinkablePost)
    : []
  const recommendTag = siteConfig('HEO_HERO_RECOMMEND_POST_TAG', '', CONFIG)

  // 默认展示最近更新
  if (!recommendTag) {
    return latest.slice(0, 6)
  }

  // 显示包含‘推荐’标签的文章
  let sortPosts = []

  // 排序方式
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
    // 查找标签
    if (Array.isArray(post?.tags) && post.tags.includes(recommendTag)) {
      topPosts.push(post)
    }
  }
  return topPosts
}

/**
 * 英雄区右侧，今日卡牌
 * @returns
 */
function TodayCard({ cRef, siteInfo }) {
  const router = useRouter()
  const showDesktopImages = useDesktopImages()
  const link = siteConfig('HEO_HERO_TITLE_LINK', null, CONFIG)
  const { locale } = useGlobal()
  // 获取遮罩控制配置
  const coverEnable = siteConfig(
    'HEO_HERO_RECOMMEND_COVER_ENABLE',
    true,
    CONFIG
  )
  // 卡牌是否盖住下层，如果配置为false则默认不盖住
  const [isCoverUp, setIsCoverUp] = useState(coverEnable)

  /**
   * 外部可以调用此方法
   */
  useImperativeHandle(cRef, () => {
    return {
      coverUp: () => {
        if (coverEnable) {
          setIsCoverUp(true)
        }
      }
    }
  })

  /**
   * 查看更多
   * @param {*} e
   */
  function handleClickShowMore(e) {
    e.stopPropagation()
    setIsCoverUp(false)
  }

  /**
   * 点击卡片跳转的链接
   * @param {*} e
   */
  function handleCardClick() {
    if (link) {
      router.push(withHeoSubPath(link))
    }
  }

  // 如果配置为不显示遮罩，则不渲染TodayCard
  if (!coverEnable || !showDesktopImages) {
    return null
  }

  return (
    <div
      id='today-card'
      className={`${
        isCoverUp ? ' ' : 'pointer-events-none'
      } overflow-hidden absolute hidden xl:flex flex-1 flex-col h-full top-0 w-full`}>
      <div
        id='card-body'
        className={`${
          isCoverUp
            ? `opacity-100 ${link ? 'cursor-pointer' : 'cursor-default'}`
            : 'opacity-0 transform scale-110 pointer-events-none'
        } shadow transition-all duration-200 today-card h-full bg-black rounded-xl relative overflow-hidden flex items-end`}>
        {link && (
          <button
            type='button'
            aria-label='打开推荐文章'
            onClick={handleCardClick}
            className={`${isCoverUp ? '' : 'hidden pointer-events-none'} absolute inset-0 z-20 cursor-pointer`}>
            <span className='sr-only'>打开推荐文章</span>
          </button>
        )}

        {/* 卡片文字信息 */}
        <div
          id='today-card-info'
          className='z-30 pointer-events-none flex justify-between w-full relative text-white p-10 items-end bg-gradient-to-t from-black/70 to-transparent pb-12 pt-24'>
          <div className='flex flex-col drop-shadow-md'>
            <div className='text-xs font-light'>
              {siteConfig('HEO_HERO_TITLE_4', null, CONFIG)}
            </div>
            <div className='text-3xl font-bold'>
              {siteConfig('HEO_HERO_TITLE_5', null, CONFIG)}
            </div>
          </div>
          {/* 查看更多的按钮 */}
          <button
            type='button'
            onClick={handleClickShowMore}
            className={`${isCoverUp ? '' : 'hidden pointer-events-none'} pointer-events-auto z-10 group flex items-center px-3 h-10 justify-center rounded-3xl
            glassmorphism transition-colors duration-100 `}>
            <PlusSmall
              className={
                'group-hover:rotate-180 duration-500 transition-all w-6 h-6 mr-2 bg-white rounded-full stroke-black'
              }
            />
            <span id='more' className='select-none'>
              {locale.COMMON.RECOMMEND_POSTS}
            </span>
          </button>
        </div>

        {/* 封面图 */}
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
            isCoverUp ? '' : ' pointer-events-none'
          } duration-1000 object-cover cursor-pointer today-card-cover absolute w-full h-full top-0`}
        />
      </div>
    </div>
  )
}

export default Hero
