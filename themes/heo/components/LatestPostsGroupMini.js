import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
// import Image from 'next/image'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'

const getLatestPostKey = (post, index) => {
  if (post?.id) return post.id
  const fallback = post?.slug || post?.href || post?.title || 'latest-post'
  return `${fallback}-${index}`
}

function getPostHref(post, subPath = '') {
  if (post?.href) return post.href
  if (!post?.slug) return '#'

  const rawSlug = String(post.slug)
  if (/^https?:\/\//i.test(rawSlug)) return rawSlug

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
 * 最新文章列表
 * @param posts 所有文章数据
 * @param sliceCount 截取展示的数量 默认6
 * @constructor
 */
export default function LatestPostsGroupMini({ latestPosts, siteInfo }) {
  // 获取当前路径
  const currentPath = useRouter().asPath
  const { locale } = useGlobal()
  const SUB_PATH = siteConfig('SUB_PATH', '')
  const posts = Array.isArray(latestPosts)
    ? latestPosts.filter(post => post?.href || post?.slug)
    : []

  return posts.length > 0 ? (
    <>
      <div className='mb-3 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-nowrap justify-between items-center'>
        <div className='text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
          <i aria-hidden='true' className='mr-2 fas fa-history text-xs text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]' />
          {locale.COMMON.LATEST_POSTS}
        </div>
      </div>
      <div className='space-y-2.5'>
        {posts.map((post, index) => {
          const href = getPostHref(post, SUB_PATH)
          const selected =
            href !== '#' &&
            !/^https?:\/\//i.test(href) &&
            currentPath.split(/[?#]/)[0] === href
          const headerImage =
            post?.pageCoverThumbnail || post?.pageCover || siteInfo?.pageCover
          const title = getPostTitle(post)
          const lastEditedDay =
            typeof post?.lastEditedDay === 'string' ||
            typeof post?.lastEditedDay === 'number'
              ? String(post.lastEditedDay)
              : ''

          return (
            <SmartLink
              key={getLatestPostKey(post, index)}
              title={title}
              href={href}
              passHref
              className='group flex items-center gap-2.5 rounded-xl p-1 -mx-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors'>
              <div className='heo-post-cover w-24 flex-shrink-0 overflow-hidden relative pointer-events-none rounded-lg ring-1 ring-black/[0.06] dark:ring-white/[0.08] bg-[var(--heo-color-card-muted)] dark:bg-[var(--heo-color-card-muted-dark)]'>
                {headerImage ? (
                  <LazyImage
                    src={headerImage}
                    alt={title}
                    width={192}
                    height={84}
                    sizes='96px'
                    className='object-cover object-center w-full h-full transition-transform duration-300 group-hover:scale-105'
                  />
                ) : (
                  <div className='w-full h-full rounded-lg flex items-center justify-center text-zinc-400'>
                    <i aria-hidden='true' className='fas fa-file-lines' />
                  </div>
                )}
              </div>
              <div
                className={`${
                  selected
                    ? 'text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'
                    : 'text-zinc-800 dark:text-zinc-200'
                } text-sm overflow-x-hidden group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] duration-150 w-full cursor-pointer items-center flex transition-colors`}>
                <div className='min-w-0'>
                  <div className='line-clamp-2 font-medium leading-snug menu-link'>
                    {title}
                  </div>
                  {lastEditedDay && (
                    <div className='text-xs text-zinc-400 dark:text-zinc-500 mt-0.5 tabular-nums'>
                      {lastEditedDay}
                    </div>
                  )}
                </div>
              </div>
            </SmartLink>
          )
        })}
      </div>
    </>
  ) : null
}
