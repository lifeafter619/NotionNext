import LazyImage from '@/components/LazyImage'
import { useGlobal } from '@/lib/global'
import SmartLink from '../components/HeoLink'
import PageHeaderCard from '../components/PageHeaderCard'
import CONFIG from '../config'
import {
  formatDate,
  getFiniteNumber,
  getPostHref,
  getSearchText
} from './helpers'

const LayoutCategoryIndex = props => {
  const { categoryOptions, categoryPreviewPosts, allPages } = props
  const { locale } = useGlobal()
  const safeCategoryOptions = Array.isArray(categoryOptions)
    ? categoryOptions.filter(category => category?.name)
    : []
  const safePreviewPosts = Array.isArray(categoryPreviewPosts)
    ? categoryPreviewPosts
    : Array.isArray(allPages)
      ? allPages
      : []

  const getPostsByCategory = categoryName =>
    safePreviewPosts.filter(
      p => p?.category === categoryName && p?.status === 'Published'
    )

  return (
    <div id='category-outer-wrapper' className='mt-8 px-5 md:px-0'>
      <PageHeaderCard
        icon='fas fa-folder-open'
        title={locale.COMMON.CATEGORY}
        subtitle={`共 ${safeCategoryOptions.length} 个分类`}
      />

      <div className='grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-8'>
        {safeCategoryOptions.map((category, index) => {
          const posts = getPostsByCategory(category.name)
          const cover = posts.find(p => p?.pageCoverThumbnail)
            ?.pageCoverThumbnail
          return (
            <CategoryCard
              key={category.name}
              category={category}
              cover={cover}
              prioritize={index < 4}
            />
          )
        })}
      </div>

      <div id='category-list' className='space-y-10'>
        {safeCategoryOptions.map(category => {
          const posts = getPostsByCategory(category.name).slice(0, 4)

          if (!posts || posts.length === 0) return null

          return (
            <div
              key={category.name}
              className='wow fadeInUp bg-white dark:bg-[#1e1e1e] rounded-2xl p-6 border dark:border-gray-600 hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] transition-colors duration-300'>
              <div className='flex items-center justify-between mb-6 gap-3'>
                <div className='flex items-center gap-3 min-w-0'>
                  <h2 className='text-xl font-extrabold dark:text-white truncate'>
                    {category.name}
                  </h2>
                  <span className='flex-shrink-0 px-2 py-0.5 rounded-full bg-[#f1f3f8] dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-400'>
                    {getFiniteNumber(category?.count, 0)} 篇
                  </span>
                </div>
                <SmartLink
                  href={`/category/${encodeURIComponent(category.name)}`}
                  className='flex-shrink-0 text-sm font-bold text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)] hover:underline flex items-center gap-1'>
                  查看全部 <i className='fas fa-arrow-right text-xs' />
                </SmartLink>
              </div>

              <div className='space-y-4'>
                {posts?.map((post, index) => (
                  <CategoryPostCard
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

const CategoryCard = ({ category, cover, prioritize }) => {
  if (!category?.name) return null
  const count = getFiniteNumber(category?.count, 0)

  return (
    <SmartLink
      href={`/category/${encodeURIComponent(category.name)}`}
      className='wow fadeInUp group relative block heo-post-cover rounded-xl overflow-hidden border dark:border-gray-600 bg-[#f1f3f8] dark:bg-gray-800 hover:border-[var(--heo-color-border)] dark:hover:border-[var(--heo-color-border-dark)] hover:shadow-lg transition-all duration-300'>
      {cover ? (
        <>
          <LazyImage
            priority={prioritize}
            width={480}
            height={210}
            sizes='(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw'
            src={cover}
            alt={category.name}
            className='absolute inset-0 h-full w-full object-cover object-center group-hover:scale-105 transition-transform duration-500'
          />
          <div className='absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent' />
          <div className='absolute bottom-0 left-0 right-0 p-4'>
            <div className='font-extrabold text-lg text-white truncate'>
              {category.name}
            </div>
            <div className='text-xs text-white opacity-80 mt-0.5'>
              {count} 篇文章
            </div>
          </div>
        </>
      ) : (
        <div className='absolute inset-0 flex flex-col items-center justify-center p-4'>
          <i className='fas fa-folder text-2xl text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)] mb-2' />
          <div className='font-extrabold text-black dark:text-gray-100 truncate w-full text-center'>
            {category.name}
          </div>
          <div className='text-xs text-gray-600 dark:text-gray-400 mt-0.5'>
            {count} 篇文章
          </div>
        </div>
      )}
    </SmartLink>
  )
}

const CategoryPostCard = ({ post, index, siteInfo }) => {
  if (!post) return null

  const showCover = post?.pageCoverThumbnail || siteInfo?.pageCover
  const postHref = getPostHref(post)
  const postTags = Array.isArray(post?.tags)
    ? post.tags.map(tag => getSearchText(tag)).filter(Boolean)
    : []
  const createdDate = formatDate(post?.createdTime)
  const title = getSearchText(post?.title) || '未命名'
  const summary = getSearchText(post?.summary)

  return (
    <SmartLink href={postHref}>
      <article className='flex flex-col md:flex-row gap-4 p-4 rounded-xl hover:bg-[#f1f3f8] dark:hover:bg-gray-800/60 transition-all duration-300 group cursor-pointer'>
        {showCover && (
          <div className='heo-post-cover w-full md:w-64 flex-shrink-0 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800'>
            <LazyImage
              priority={index === 0}
              width={480}
              height={210}
              sizes='(min-width: 720px) 16rem, 100vw'
              src={post?.pageCoverThumbnail || siteInfo?.pageCover}
              alt={title}
              className='w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500'
            />
          </div>
        )}
        <div className='flex-1 flex flex-col justify-between py-1'>
          <div>
            <h3 className='text-lg font-bold text-gray-800 dark:text-gray-100 group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] transition-colors leading-relaxed'>
              {title}
            </h3>
            {summary && (
              <p className='text-gray-600 dark:text-gray-400 text-sm mt-2 line-clamp-2 leading-relaxed'>
                {summary}
              </p>
            )}
          </div>
          <div className='flex items-center gap-4 mt-3 text-xs text-gray-500 dark:text-gray-500'>
            {createdDate && (
              <span className='flex items-center gap-1'>
                <i className='fas fa-calendar-alt'></i>
                {createdDate}
              </span>
            )}
            {postTags.length > 0 && (
              <span className='flex items-center gap-1'>
                <i className='fas fa-tags'></i>
                {postTags.slice(0, 3).join(' / ')}
              </span>
            )}
          </div>
        </div>
      </article>
    </SmartLink>
  )
}

export default LayoutCategoryIndex
export { LayoutCategoryIndex, CONFIG as THEME_CONFIG }
