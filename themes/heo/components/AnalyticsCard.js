import CONFIG from '../config'
import { siteConfig } from '@/lib/config'

/**
 * 博客统计卡牌（等宽数字对齐 + 清晰层次）
 */
export function AnalyticsCard(props) {
  const targetDate = new Date(siteConfig('HEO_SITE_CREATE_TIME', null, CONFIG))
  const today = new Date()
  const targetTime = targetDate.getTime()
  const diffTime = today.getTime() - targetTime
  const diffDays = Number.isFinite(targetTime)
    ? Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)))
    : 0
  const postCountTitle = siteConfig('HEO_POST_COUNT_TITLE', null, CONFIG)
  const siteTimeTitle = siteConfig('HEO_SITE_TIME_TITLE', null, CONFIG)
  const siteVisitTitle = siteConfig('HEO_SITE_VISIT_TITLE', null, CONFIG)
  const siteVisitorTitle = siteConfig('HEO_SITE_VISITOR_TITLE', null, CONFIG)

  const { postCount } = props
  return (
    <div className='text-sm flex flex-col space-y-2 justify-center px-1 tabular-nums'>
      <div className='flex justify-between items-center'>
        <span className='text-zinc-500 dark:text-zinc-400'>{postCountTitle}</span>
        <span className='font-semibold text-zinc-900 dark:text-zinc-100'>
          {postCount}
        </span>
      </div>
      <div className='flex justify-between items-center'>
        <span className='text-zinc-500 dark:text-zinc-400'>{siteTimeTitle}</span>
        <span className='font-semibold text-zinc-900 dark:text-zinc-100'>
          {diffDays} 天
        </span>
      </div>
      <div className='hidden busuanzi_container_site_pv'>
        <div className='flex justify-between items-center'>
          <span className='text-zinc-500 dark:text-zinc-400'>
            {siteVisitTitle}
          </span>
          <span className='font-semibold text-zinc-900 dark:text-zinc-100 busuanzi_value_site_pv' />
        </div>
      </div>
      <div className='hidden busuanzi_container_site_uv'>
        <div className='flex justify-between items-center'>
          <span className='text-zinc-500 dark:text-zinc-400'>
            {siteVisitorTitle}
          </span>
          <span className='font-semibold text-zinc-900 dark:text-zinc-100 busuanzi_value_site_uv' />
        </div>
      </div>
    </div>
  )
}
