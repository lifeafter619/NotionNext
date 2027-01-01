import SmartLink from './HeoLink'
import { useRouter } from 'next/router'

/**
 * 标签组 / 词云图（cloud=true 时按文章数动态计算字号与视觉权重）
 */
const TagGroups = ({ tags, className, cloud = false }) => {
  const router = useRouter()
  const { tag: currentTag } = router.query
  const safeTags = Array.isArray(tags) ? tags.filter(tag => tag?.name) : []
  if (safeTags.length === 0) return <></>

  let minCount = Infinity
  let maxCount = 0
  if (cloud) {
    for (const tag of safeTags) {
      const c = Number(tag?.count) || 1
      if (c < minCount) minCount = c
      if (c > maxCount) maxCount = c
    }
    if (!Number.isFinite(minCount)) minCount = 1
    if (maxCount < minCount) maxCount = minCount
  }

  return (
    <div id='tags-group' className='flex flex-wrap items-center gap-1.5'>
      {safeTags.map((tag, index) => {
        const selected = currentTag === tag.name
        const count = Number(tag?.count) || 1
        const ratio =
          cloud && maxCount > minCount
            ? Math.log1p(count - minCount) / Math.log1p(maxCount - minCount)
            : 0
        const cloudFontSize = cloud ? `${(0.75 + ratio * 0.32).toFixed(3)}rem` : undefined
        const isHot = cloud && ratio >= 0.65

        return (
          <SmartLink
            passHref
            key={index}
            href={`/tag/${encodeURIComponent(tag.name)}`}
            className='cursor-pointer inline-block whitespace-nowrap'>
            <div
              style={cloudFontSize ? { fontSize: cloudFontSize } : undefined}
              className={`${className || ''} ${
                selected
                  ? 'text-white dark:text-zinc-950 bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] border-transparent shadow-sm'
                  : isHot
                    ? 'bg-[var(--heo-color-primary)]/10 dark:bg-[var(--heo-color-accent)]/15 text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)] border-[var(--heo-color-primary)]/20 dark:border-[var(--heo-color-accent)]/25 hover:bg-[var(--heo-color-primary)] dark:hover:bg-[var(--heo-color-accent)] hover:text-white dark:hover:text-zinc-950'
                    : 'bg-[var(--heo-color-card-muted)] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 border-black/[0.05] dark:border-white/[0.08] hover:border-[var(--geist-border-hover)] hover:bg-[var(--heo-color-primary)] dark:hover:bg-[var(--heo-color-accent)] hover:text-white dark:hover:text-zinc-950'
              } ${cloud ? 'min-h-7 px-2.5 py-0.5' : 'min-h-8 px-2.5 py-1 text-sm'} flex items-center border rounded-lg font-medium duration-150 transition-[background-color,border-color,color]`}>
              <span>{tag.name}</span>
              {tag.count ? (
                <sup className='relative ml-1 text-[10px] opacity-70 tabular-nums'>
                  {tag.count}
                </sup>
              ) : null}
            </div>
          </SmartLink>
        )
      })}
    </div>
  )
}

export default TagGroups
