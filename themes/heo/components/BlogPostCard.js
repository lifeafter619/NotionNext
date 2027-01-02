import LazyImage from '@/components/LazyImage'
import NotionIcon from './NotionIcon'
import { siteConfig } from '@/lib/config'
import { warmArticleCover } from '@/lib/utils/warmArticleAssets'
import { memo } from 'react'
import SmartLink from './HeoLink'
import CONFIG from '../config'
import TagItemMini from './TagItemMini'

// 不在卡片外层叠加 paint containment，避免悬停时四周边框与阴影被裁切
const OFFSCREEN_CARD_STYLE = undefined

/**
 * 卡片封面的渲染预设（宽高与 sizes）。
 * BlogPostListScroll 预热后续分页封面时也使用同一预设，
 * 保证预热的 URL 与卡片真实渲染时选中的候选完全一致。
 */
export function getPostCardCoverPreset(twoCols) {
  return twoCols
    ? {
        width: 1010,
        height: 440,
        sizes:
          '(min-width: 1536px) 43vw, (min-width: 720px) 42vw, calc(100vw - 2.5rem)'
      }
    : {
        width: 505,
        height: 220,
        sizes: '(min-width: 720px) 42vw, calc(100vw - 2.5rem)'
      }
}

export function hasVisiblePostCardCover(post, siteInfo) {
  const showPreview =
    siteConfig('HEO_POST_LIST_PREVIEW', null, CONFIG) && post?.blockMap
  const fallbackPageCover =
    post &&
    !post.pageCoverThumbnail &&
    siteConfig('HEO_POST_LIST_COVER_DEFAULT', null, CONFIG)
      ? siteInfo?.pageCover
      : null

  return Boolean(
    siteConfig('HEO_POST_LIST_COVER', null, CONFIG) &&
      (post?.pageCoverThumbnail || fallbackPageCover) &&
      !showPreview
  )
}

function getPostHref(post) {
  if (post?.href) return post.href
  if (!post?.slug) return '#'

  const rawSlug = String(post.slug)
  if (/^https?:\/\//i.test(rawSlug)) return rawSlug

  const subPath = siteConfig('SUB_PATH', '') || ''
  const slug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug}`
  return `${subPath}${slug}` || '/'
}

function getPostText(value, fallback = '') {
  if (Array.isArray(value)) return value.filter(Boolean).join(' ') || fallback
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim() || fallback
  }
  return fallback
}

const BlogPostCard = ({
  index,
  post,
  showSummary,
  siteInfo,
  className,
  prioritizeCover = true
}) => {
  if (!post) return null

  const showPreview =
    siteConfig('HEO_POST_LIST_PREVIEW', null, CONFIG) && post?.blockMap
  const fallbackPageCover =
    post &&
    !post.pageCoverThumbnail &&
    siteConfig('HEO_POST_LIST_COVER_DEFAULT', null, CONFIG)
      ? siteInfo?.pageCover
      : null
  const pageCoverThumbnail = post?.pageCoverThumbnail || fallbackPageCover
  const showPageCover =
    siteConfig('HEO_POST_LIST_COVER', null, CONFIG) &&
    pageCoverThumbnail &&
    !showPreview

  const POST_TWO_COLS = siteConfig('HEO_HOME_POST_TWO_COLS', true, CONFIG)
  const COVER_HOVER_ENLARGE = siteConfig(
    'HEO_POST_LIST_COVER_HOVER_ENLARGE',
    true,
    CONFIG
  )
  const CROSSOVER_COVER = siteConfig(
    'HEO_POST_LIST_IMG_CROSSOVER',
    false,
    CONFIG
  )
  const reverseCover = CROSSOVER_COVER && index % 2 === 1
  const tagItems = Array.isArray(post?.tagItems)
    ? post.tagItems.filter(tag => tag?.name)
    : []
  const postHref = getPostHref(post)
  const title = getPostText(post?.title, '未命名')
  const summary = getPostText(post?.summary)
  const category = getPostText(post?.category)
  const coverPreset = getPostCardCoverPreset(POST_TWO_COLS)
  const handleWarmArticle = () => warmArticleCover(post)

  const isDefaultStyle = !className
  const containerClass = className
    ? `heo-surface heo-surface-interactive flex flex-col group w-full justify-between overflow-hidden rounded-2xl ${className}`
    : `${POST_TWO_COLS ? '2xl:flex-col 2xl:h-full' : ''} heo-surface heo-surface-interactive flex flex-col md:flex-row ${reverseCover ? 'md:flex-row-reverse' : ''} group w-full justify-between overflow-hidden rounded-2xl`

  return (
    <article
      style={index >= 2 ? OFFSCREEN_CARD_STYLE : undefined}
      className={isDefaultStyle && POST_TWO_COLS ? 'h-full' : undefined}>
      <div data-wow-delay='.2s' className={containerClass}>
        {/* 图片封面 */}
        {showPageCover && (
          <SmartLink
            href={postHref}
            onMouseEnter={handleWarmArticle}
            onTouchStart={handleWarmArticle}
            className={
              (isDefaultStyle && POST_TWO_COLS
                ? ' 2xl:w-full 2xl:self-auto'
                : '') +
              (isDefaultStyle
                ? ' heo-post-cover-card flex-none md:self-center'
                : ' heo-post-cover') +
              ' block w-full md:w-5/12 overflow-hidden cursor-pointer select-none'
            }>
            <LazyImage
              fetchPriority={
                prioritizeCover && pageCoverThumbnail ? 'high' : undefined
              }
              loading={index < 2 || prioritizeCover ? 'eager' : undefined}
              width={coverPreset.width}
              height={coverPreset.height}
              sizes={coverPreset.sizes}
              mobileMaxWidth={480}
              src={pageCoverThumbnail}
              alt={title}
              className={`h-full w-full object-contain object-center ${
                COVER_HOVER_ENLARGE ? 'group-hover:scale-[1.03]' : ''
              } transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]`}
            />
          </SmartLink>
        )}

        {/* 文字区块 */}
        <div
          className={
            (isDefaultStyle && POST_TWO_COLS ? '2xl:p-5 2xl:w-full' : '') +
            ` flex ${isDefaultStyle ? 'p-5 sm:p-6' : 'p-3.5'} flex-col justify-between gap-3 flex-1 w-full${showPageCover ? ' md:w-7/12' : ''}`
          }>
          <header className='space-y-2'>
            {/* 分类徽章 */}
            {category && (
              <div
                className={`flex items-center ${showPreview ? 'justify-center' : 'justify-start'} flex-wrap`}>
                <SmartLink
                  passHref
                  href={`/category/${encodeURIComponent(category)}`}
                  className='inline-flex items-center rounded-full border border-black/[0.06] dark:border-white/[0.08] bg-[var(--heo-color-card-muted)] dark:bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-[var(--geist-border-hover)] hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)] transition-colors cursor-pointer menu-link'>
                  {category}
                </SmartLink>
              </div>
            )}

            {/* 标题和图标 */}
            <SmartLink
              href={postHref}
              passHref
              onMouseEnter={handleWarmArticle}
              onTouchStart={handleWarmArticle}
              className='block group-hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)] dark:group-hover:text-[var(--heo-color-accent)] text-zinc-900 dark:text-zinc-100 line-clamp-2 replace cursor-pointer text-lg sm:text-[1.24rem] font-medium tracking-tight leading-snug transition-colors duration-150'>
              {siteConfig('POST_TITLE_ICON') && (
                <NotionIcon
                  icon={post.pageIcon}
                  size={20}
                  className='heo-icon w-5 h-5 mr-1.5 inline-block align-[-0.18em]'
                />
              )}
              <span className='menu-link'>{title}</span>
            </SmartLink>
          </header>

          {/* 摘要 */}
          {(!showPreview || showSummary) && summary && (
            <p className='line-clamp-2 replace text-zinc-600 dark:text-zinc-400 text-[15px] font-normal leading-relaxed'>
              {summary}
            </p>
          )}

          {/* 标签组 */}
          {tagItems.length > 0 && (
            <div className='flex flex-wrap items-center gap-1.5 pt-1'>
              {tagItems.map(tag => (
                <TagItemMini key={tag.name} tag={tag} />
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

export default memo(BlogPostCard)
