import { adjustImgSize, buildResponsiveSrcSet } from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import dynamic from 'next/dynamic'
import Head from 'next/head'
import {
  getPostCardCoverPreset,
  hasVisiblePostCardCover
} from '../components/BlogPostCard'
import BlogPostListPage from '../components/BlogPostListPage'
import CategoryBar from '../components/CategoryBar'
import CONFIG from '../config'

const BlogPostListScroll = dynamic(
  () => import('../components/BlogPostListScroll'),
  { ssr: true }
)

const LayoutPostList = props => {
  const { posts, siteInfo } = props
  const postListStyle = siteConfig('POST_LIST_STYLE')
  const twoCols = siteConfig('HEO_HOME_POST_TWO_COLS', true, CONFIG)
  const firstCoverPost = Array.isArray(posts)
    ? posts.find(p => hasVisiblePostCardCover(p, siteInfo))
    : null
  const lcpRawSrc =
    firstCoverPost?.pageCoverThumbnail ||
    (siteConfig('HEO_POST_LIST_COVER_DEFAULT', null, CONFIG)
      ? siteInfo?.pageCover
      : null)
  const coverPreset = getPostCardCoverPreset(twoCols)
  const desktopHref = lcpRawSrc
    ? adjustImgSize(lcpRawSrc, coverPreset.width) || lcpRawSrc
    : null
  const desktopSrcSet = desktopHref
    ? buildResponsiveSrcSet(desktopHref, coverPreset.width)
    : undefined
  const mobileHref = lcpRawSrc ? adjustImgSize(lcpRawSrc, 480) || lcpRawSrc : null
  const mobileSrcSet = mobileHref
    ? buildResponsiveSrcSet(mobileHref, 480)
    : undefined

  return (
    <div id='post-outer-wrapper' className='px-5 md:px-0'>
      {desktopHref && (
        <Head>
          {mobileSrcSet && (
            <link
              key='list-lcp-cover-mobile'
              rel='preload'
              as='image'
              href={mobileHref}
              imageSrcSet={mobileSrcSet}
              imageSizes={coverPreset.sizes}
              media='(max-width: 720px) and (max-resolution: 1.99dppx)'
              fetchPriority='high'
            />
          )}
          <link
            key='list-lcp-cover-desktop'
            rel='preload'
            as='image'
            href={desktopHref}
            imageSrcSet={desktopSrcSet}
            imageSizes={coverPreset.sizes}
            media={
              mobileSrcSet
                ? '(min-width: 721px), (min-resolution: 2dppx)'
                : undefined
            }
            fetchPriority='high'
          />
        </Head>
      )}
      <CategoryBar {...props} />
      {postListStyle === 'page' ? (
        <BlogPostListPage {...props} />
      ) : (
        <BlogPostListScroll {...props} />
      )}
    </div>
  )
}

const LayoutIndex = props => (
  <>
    <h1 className='sr-only'>{props.siteInfo?.title || 'Home'}</h1>
    <LayoutPostList {...props} />
  </>
)

export default LayoutPostList
export { LayoutIndex, LayoutPostList, CONFIG as THEME_CONFIG }
