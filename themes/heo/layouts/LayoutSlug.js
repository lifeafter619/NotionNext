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
    window.addEventListener('notionnext:article-search', handleArticleSearch)
    return () =>
      window.removeEventListener(
        'notionnext:article-search',
        handleArticleSearch
      )
  }, [])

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

  useEffect(() => {
    if (!postIdentity) return
    if (typeof IntersectionObserver !== 'function') {
      setRecommendedPostId(postIdentity)
      return
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          setRecommendedPostId(postIdentity)
          observer.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '500px' }
    )
    const target = document.getElementById('article-end-observer')
    if (target) {
      observer.observe(target)
    }
    return () => observer.disconnect()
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
              <section className='p-5 sm:p-6 justify-center mx-auto'>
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
              <div id='post-comments' className='px-5'>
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
