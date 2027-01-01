import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import SmartLink from './HeoLink'
import CONFIG from '../config'

function getPostHref(post) {
  if (post?.href) return post.href
  if (!post?.slug) return '#'

  const rawSlug = String(post.slug)
  if (/^https?:\/\//i.test(rawSlug)) return rawSlug

  const subPath = siteConfig('SUB_PATH', '') || ''
  const slug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug}`
  return `${subPath}${slug}` || '/'
}

function getPostTitle(post) {
  const title = post?.title
  if (Array.isArray(title)) return title.filter(Boolean).join(' ') || '未命名'
  if (typeof title === 'string' || typeof title === 'number') {
    return String(title).trim() || '未命名'
  }
  return '未命名'
}

/**
 * 关联推荐文章
 * @param {prev,next} param0
 * @returns
 */
export default function PostRecommend({ recommendPosts, siteInfo }) {
  const { locale } = useGlobal()
  const posts = Array.isArray(recommendPosts)
    ? recommendPosts.filter(post => post?.href || post?.slug)
    : []

  if (
    !siteConfig('HEO_ARTICLE_RECOMMEND', null, CONFIG) ||
    posts.length === 0
  ) {
    return <></>
  }

  return (
    <div className='pt-8'>
      {/* 推荐文章 */}
      <div className=' mb-2 px-1 flex flex-nowrap justify-between'>
        <div className='dark:text-gray-300 text-lg font-bold'>
          <i className='mr-2 fas fa-thumbs-up' />
          {locale.COMMON.RELATE_POSTS}
        </div>
      </div>

      {/* 文章列表 */}

      <div className='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4'>
        {posts.map((post, index) => {
          const headerImage = post?.pageCoverThumbnail
            ? post?.pageCoverThumbnail
            : siteInfo?.pageCover
          const href = getPostHref(post)
          const title = getPostTitle(post)

          return (
            <SmartLink
              key={post?.id || post?.slug || index}
              title={title}
              href={href}
              passHref
              className='heo-post-cover heo-surface heo-surface-interactive flex cursor-pointer overflow-hidden rounded-2xl'>
              <div className='h-full w-full relative group bg-zinc-200 dark:bg-zinc-900'>
                <div className='flex items-end w-full h-full p-3.5'>
                  <div className='z-10 text-sm sm:text-base font-medium text-white line-clamp-2 leading-snug tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] select-none'>
                    {title}
                  </div>
                </div>
                {headerImage && (
                  <LazyImage
                    src={headerImage}
                    alt={title}
                    width={505}
                    height={220}
                    sizes='(min-width: 720px) 33vw, 100vw'
                    className='absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transform transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]'
                  />
                )}
                <div className='inset-0 absolute bg-gradient-to-t from-black/80 via-black/30 to-transparent group-hover:from-black/85 transition-opacity duration-300' />
              </div>
            </SmartLink>
          )
        })}
      </div>
    </div>
  )
}
