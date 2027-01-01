import LazyImage from '@/components/LazyImage'
import { useGlobal } from '@/lib/global'
import { useState } from 'react'
import SmartLink from '../components/HeoLink'
import PageHeaderCard from '../components/PageHeaderCard'
import CONFIG from '../config'
import {
  formatDate,
  getFiniteNumber,
  getPostHref,
  getSearchText,
  postHasTag
} from './helpers'

const LayoutTagIndex = props => {
  const { tagOptions, allPages, tagPreviewPostsByTag } = props
  const { locale } = useGlobal()
  const safeTagOptions = Array.isArray(tagOptions)
    ? tagOptions.filter(tag => tag?.name)
    : []
  const safeAllPages = Array.isArray(allPages) ? allPages : []
  const [selectedTag, setSelectedTag] = useState(
    /** @type {string | null} */ (null)
  )
  const getPreviewPostsByTag = tagName => {
    const previewPosts = tagPreviewPostsByTag?.[tagName]
    if (Array.isArray(previewPosts)) return previewPosts.filter(Boolean)

    return (
      safeAllPages.filter(
        p => postHasTag(p, tagName) && p?.status === 'Published'
      ) || []
    )
  }

  const selectedPosts = selectedTag
    ? getPreviewPostsByTag(selectedTag).slice(0, 8)
    : []

  const sortedTagOptions = [...safeTagOptions].sort(
    (a, b) => getFiniteNumber(b?.count, 0) - getFiniteNumber(a?.count, 0)
  )

  return (
    <div id='tag-outer-wrapper' className='px-5 mt-8 md:px-0'>
      <PageHeaderCard
        icon='fas fa-tags'
        title={locale.COMMON.TAGS}
        subtitle={`共 ${safeTagOptions.length} 个标签`}
      />

      <div className='wow fadeInUp bg-white dark:bg-[#1e1e1e] rounded-2xl p-6 border dark:border-gray-600 hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] transition-colors duration-300 mb-8'>
        <div className='flex flex-wrap gap-2'>
          {sortedTagOptions.map(tag => {
            const count = getFiniteNumber(tag?.count, 0)
            const isSelected = selectedTag === tag.name

            return (
              <button
                key={tag.name}
                onClick={() => setSelectedTag(isSelected ? null : tag.name)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-all duration-200 ${
                  isSelected
                    ? 'bg-indigo-600 dark:bg-yellow-600 text-white border-transparent shadow-md scale-105'
                    : 'bg-[#f1f3f8] dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-transparent hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)]'
                }`}>
                #{tag.name}
                <sup className='ml-1 text-xs opacity-70'>{count}</sup>
              </button>
            )
          })}
        </div>
      </div>

      {selectedTag && selectedPosts.length > 0 && (
        <div className='bg-white dark:bg-[#1e1e1e] rounded-2xl p-6 border dark:border-gray-600 mb-8 animate-fade-in'>
          <div className='flex items-center justify-between mb-6 gap-3'>
            <h2 className='text-xl font-extrabold dark:text-white flex items-center gap-2 min-w-0'>
              <span className='flex-shrink-0 px-3 py-1 bg-indigo-600 dark:bg-yellow-600 text-white rounded-full text-sm'>
                #{selectedTag}
              </span>
              <span className='truncate'>的相关文章</span>
            </h2>
            <SmartLink
              href={'/tag/' + encodeURIComponent(selectedTag)}
              className='flex-shrink-0 text-sm font-bold text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)] hover:underline flex items-center gap-1'>
              查看全部 <i className='fas fa-arrow-right text-xs' />
            </SmartLink>
          </div>
          <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
            {selectedPosts.map((post, index) => (
              <TagPostCard
                key={post?.id || post?.slug || index}
                post={post}
                index={index}
                siteInfo={props.siteInfo}
              />
            ))}
          </div>
        </div>
      )}

      <div id='tag-list' className='space-y-8'>
        {safeTagOptions.slice(0, 10).map(tag => {
          const posts = getPreviewPostsByTag(tag.name).slice(0, 3)

          if (!posts || posts.length === 0) return null

          return (
            <div
              key={tag.name}
              className='wow fadeInUp bg-white dark:bg-[#1e1e1e] rounded-2xl p-6 border dark:border-gray-600 hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] transition-colors duration-300'>
              <div className='flex items-center justify-between mb-5 gap-3'>
                <div className='flex items-center gap-3 min-w-0'>
                  <h2 className='text-xl font-extrabold dark:text-white truncate'>
                    #{tag.name}
                  </h2>
                  <span className='flex-shrink-0 px-2 py-0.5 rounded-full bg-[#f1f3f8] dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-400'>
                    {getFiniteNumber(tag?.count, 0)} 篇
                  </span>
                </div>
                <SmartLink
                  href={`/tag/${encodeURIComponent(tag.name)}`}
                  className='flex-shrink-0 text-sm font-bold text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)] hover:underline flex items-center gap-1'>
                  查看全部 <i className='fas fa-arrow-right text-xs' />
                </SmartLink>
              </div>

              <div className='grid grid-cols-1 md:grid-cols-3 gap-4'>
                {posts?.map((post, index) => (
                  <TagPostCard
                    key={post?.id || post?.slug || index}
                    post={post}
                    index={index}
                    siteInfo={props.siteInfo}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const TagPostCard = ({ post, index, siteInfo }) => {
  if (!post) return null

  const showCover = post?.pageCoverThumbnail || siteInfo?.pageCover
  const postHref = getPostHref(post)
  const createdDate = formatDate(post?.createdTime)
  const title = getSearchText(post?.title) || '未命名'
  const summary = getSearchText(post?.summary)
  const category = getSearchText(post?.category)

  return (
    <SmartLink href={postHref}>
      <article className='group cursor-pointer rounded-xl overflow-hidden border dark:border-gray-700 hover:shadow-lg hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] transition-all duration-300'>
        {showCover && (
          <div className='heo-post-cover w-full overflow-hidden bg-gray-100 dark:bg-gray-800'>
            <LazyImage
              priority={index === 0}
              width={480}
              height={210}
              sizes='(min-width: 720px) 33vw, 100vw'
              src={post?.pageCoverThumbnail || siteInfo?.pageCover}
              alt={title}
              className='w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500'
            />
          </div>
        )}
        <div className='p-4'>
          <h3 className='font-bold text-gray-800 dark:text-gray-100 group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] transition-colors leading-relaxed'>
            {title}
          </h3>
          {summary && (
            <p className='text-gray-600 dark:text-gray-400 text-sm mt-2 line-clamp-2'>
              {summary}
            </p>
          )}
          <div className='flex items-center gap-3 mt-3 text-xs text-gray-500 dark:text-gray-500'>
            {createdDate && (
              <span className='flex items-center gap-1'>
                <i className='fas fa-calendar-alt'></i>
                {createdDate}
              </span>
            )}
            {category && (
              <span className='flex items-center gap-1'>
                <i className='fas fa-folder'></i>
                {category}
              </span>
            )}
          </div>
        </div>
      </article>
    </SmartLink>
  )
}

export default LayoutTagIndex
export { LayoutTagIndex, CONFIG as THEME_CONFIG }
