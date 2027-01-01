import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { isBrowser } from '@/lib/utils'
import usePreserveReadingPositionOnResize from '@/hooks/usePreserveReadingPositionOnResize'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import CONFIG from '../config'
import { isHeoCommentServiceConfigured } from '../utils/commentEnabled'
import { withHeoSubPath } from '../utils/path'

const FloatTocButton = dynamic(() => import('../components/FloatTocButton'), {
  ssr: false
})

const Comment = dynamic(() => import('@/components/Comment'), { ssr: false })
const ShareBar = dynamic(() => import('@/components/ShareBar'), { ssr: false })
const NotionPage = dynamic(() => import('@/components/NotionPage'), {
  ssr: true
})
const PostAdjacent = dynamic(() => import('../components/PostAdjacent'), {
  ssr: false
})
const PostCopyright = dynamic(() => import('../components/PostCopyright'), {
  ssr: false
})
const PostRecommend = dynamic(() => import('../components/PostRecommend'), {
  ssr: false
})
const PostLock = dynamic(
  () => import('../components/PostLock').then(m => m.PostLock),
  { ssr: true }
)
const SearchHighlightNav = dynamic(
  () => import('@/components/SearchHighlightNav'),
  { ssr: false }
)
const ArticleExpirationNotice = dynamic(
  () => import('@/components/ArticleExpirationNotice'),
  { ssr: true }
)
const AISummary = dynamic(() => import('@/components/AISummary'), {
  ssr: false
})
const WWAds = dynamic(() => import('@/components/WWAds'), { ssr: false })
const AdSlot = dynamic(
  () => import('@/components/GoogleAdsense').then(module => module.AdSlot),
  { ssr: false }
)

const LayoutSlug = props => {
  const { post, lock, validPassword } = props
  const { locale, fullWidth } = useGlobal()
  const postIdentity = post?.id || post?.slug || post?.title
  usePreserveReadingPositionOnResize(postIdentity)
  const [recommendedPostId, setRecommendedPostId] = useState(null)
  const [mountFloatToc, setMountFloatToc] = useState(false)
  const [pendingSearchKeyword, setPendingSearchKeyword] = useState('')
  const showRecommended = Boolean(
    postIdentity && recommendedPostId === postIdentity
  )

  // FloatTocButton is hidden at scrollY === 0 on both mobile and desktop.
  // Defer loading its chunk until the reader actually scrolls so initial
  // article load pays 0 KB JS and 0ms TBT.
  useEffect(() => {
    if (!isBrowser || !post || lock) return undefined
    if (window.scrollY > 40) {
      setMountFloatToc(true)
      return undefined
    }

    const onScroll = () => {
      if (window.scrollY > 40) {
        window.removeEventListener('scroll', onScroll)
        setMountFloatToc(true)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [post, lock])

  // Only load SearchHighlightNav when navigated with ?keyword= or triggered
  // by an in-article search event.
  useEffect(() => {
    if (!isBrowser) return undefined
    const handleArticleSearch = event => {
      const kw = event?.detail?.keyword
      if (kw) setPendingSearchKeyword(String(kw))
    }
    const handleArticleSearchClose = () => {
      setPendingSearchKeyword('')
    }
    window.addEventListener('notionnext:article-search', handleArticleSearch)
    window.addEventListener(
      'notionnext:article-search-close',
      handleArticleSearchClose
    )
    return () => {
      window.removeEventListener(
        'notionnext:article-search',
        handleArticleSearch
      )
      window.removeEventListener(
        'notionnext:article-search-close',
        handleArticleSearchClose
      )
    }
  }, [])

  useEffect(() => {
    setPendingSearchKeyword('')
  }, [postIdentity])

  const commentEnable =
    post?.comment !== 'Hide' && isHeoCommentServiceConfigured()
  const hasWWAds = Boolean(siteConfig('AD_WWADS_ID'))
  const hasAdsense = Boolean(siteConfig('ADSENSE_GOOGLE_ID'))

  const router = useRouter()
  const waiting404 = siteConfig('POST_WAITING_TIME_FOR_404') * 1000
  const shouldMountSearchHighlight = Boolean(
    pendingSearchKeyword ||
      router.query?.keyword ||
      (typeof router.asPath === 'string' && router.asPath.includes('keyword='))
  )

  // 两条路径触发文章底部与评论区挂载（任一满足即可）：
  // 1. 滚动路径：接近文章底部（800px rootMargin）时立即挂载；
  // 2. 闲时路径：window load 完成后在浏览器空闲时段预热挂载，避免用户滑到底部才开始加载评论。
  useEffect(() => {
    if (!postIdentity || !isBrowser) return undefined

    let cancelled = false
    let idleHandle = null
    let fallbackTimer = null
    let observer = null

    const activate = () => {
      if (cancelled) return
      setRecommendedPostId(current =>
        current === postIdentity ? current : postIdentity
      )
      observer?.disconnect()
    }

    if (typeof IntersectionObserver !== 'function') {
      activate()
      return undefined
    }

    observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          activate()
        }
      },
      { threshold: 0.05, rootMargin: '800px' }
    )
    const target = document.getElementById('article-end-observer')
    if (target) {
      observer.observe(target)
    }

    const scheduleIdle = () => {
      if (cancelled) return
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(activate, { timeout: 2500 })
      } else {
        fallbackTimer = window.setTimeout(activate, 1200)
      }
    }

    if (document.readyState === 'complete') {
      scheduleIdle()
    } else {
      window.addEventListener('load', scheduleIdle, { once: true })
    }

    return () => {
      cancelled = true
      observer?.disconnect()
      window.removeEventListener('load', scheduleIdle)
      if (
        idleHandle !== null &&
        typeof window.cancelIdleCallback === 'function'
      ) {
        window.cancelIdleCallback(idleHandle)
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer)
      }
    }
  }, [postIdentity])

  useEffect(() => {
    if (!post) {
      const timer = setTimeout(() => {
        if (isBrowser) {
          const article = document.querySelector(
            '#article-wrapper #notion-article'
          )
          if (!article) {
            router.push(withHeoSubPath('/404'))
          }
        }
      }, waiting404)
      return () => clearTimeout(timer)
    }
  }, [post, router, waiting404])

  return (
    <>
      <div className='article h-full w-full min-w-0 heo-surface rounded-2xl lg:px-4 lg:py-6'>
        {lock && <PostLock validPassword={validPassword} />}

        {!lock && post && (
          <div className='mx-auto md:w-full md:px-5'>
            <article id='article-wrapper'>
              <section className='px-4 py-5 sm:p-6 justify-center mx-auto'>
                <ArticleExpirationNotice post={post} />
                {post.aiSummary && <AISummary aiSummary={post.aiSummary} />}
                {hasWWAds && <WWAds orientation='horizontal' className='w-full' />}
                {post && <NotionPage post={post} />}
                {hasWWAds && <WWAds orientation='horizontal' className='w-full' />}
              </section>

              <div id='article-end-observer' className='h-1' />

              {showRecommended && (
                <div className='animate-fade-in'>
                  <PostAdjacent {...props} />
                  <ShareBar post={post} className='justify-center' />
                  {post?.type === 'Post' && (
                    <div className='px-5'>
                      <PostCopyright {...props} />
                      <PostRecommend {...props} />
                    </div>
                  )}
                </div>
              )}
            </article>

            {fullWidth || !commentEnable || !post ? null : (
              <div
                id='post-comments'
                className='px-4 sm:px-5'
                style={{
                  contentVisibility: 'auto',
                  containIntrinsicSize: '1px 600px'
                }}>
                <div className={`${showRecommended ? '' : 'hidden'}`}>
                  <hr className='my-4 border-dashed' />
                  {hasAdsense && (
                    <div className='py-2'>
                      <AdSlot />
                    </div>
                  )}
                  <div className='duration-200 overflow-x-auto'>
                    <div className='text-2xl dark:text-white'>
                      <i className='fas fa-comment mr-1' />
                      {locale.COMMON.COMMENTS}
                    </div>
                    <Comment frontMatter={post} className='' />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {mountFloatToc && (
        <FloatTocButton
          {...props}
          commentEnabled={Boolean(commentEnable && !fullWidth)}
        />
      )}
      {shouldMountSearchHighlight && (
        <SearchHighlightNav initialKeyword={pendingSearchKeyword} />
      )}
    </>
  )
}

export default LayoutSlug
export { LayoutSlug, CONFIG as THEME_CONFIG }
