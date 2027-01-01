import dynamic from 'next/dynamic'
import { siteConfig } from '@/lib/config'
import CONFIG from '../config'
import { AnalyticsCard } from './AnalyticsCard'
import Card from './Card'
import LatestPostsGroupMini from './LatestPostsGroupMini'
import TagGroups from './TagGroups'
import TouchMeCard from './TouchMeCard'
import VisitorInfoCard from './VisitorInfoCard'

const HexoRecentComments = dynamic(() => import('./HexoRecentComments'), {
  ssr: false
})
const FaceBookPage = dynamic(
  () =>
    import('@/components/FacebookPage').catch(() => ({
      default: () => null
    })),
  { ssr: false }
)
const Live2D = dynamic(() => import('@/components/Live2D'), { ssr: false })

export default function SideRightDeferred(props) {
  const { tagOptions, currentTag, rightAreaSlot } = props
  const showLatestPosts = siteConfig(
    'HEO_WIDGET_LATEST_POSTS',
    true,
    CONFIG
  )
  const showAnalytics = siteConfig('HEO_WIDGET_ANALYTICS', true, CONFIG)
  const showRecentComments = Boolean(siteConfig('COMMENT_WALINE_SERVER_URL'))
  const sortedTags = tagOptions?.slice(0, 60) || []

  return (
    <>
      <VisitorInfoCard />

      {showRecentComments && <HexoRecentComments />}

      {showLatestPosts && (
        <div className='heo-surface rounded-2xl lg:p-5 p-4 hidden lg:block dark:text-zinc-100'>
          <LatestPostsGroupMini {...props} />
        </div>
      )}

      {rightAreaSlot}
      <FaceBookPage />
      <Live2D />

      <Card className='dark:text-zinc-100'>
        <div className='mb-3 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between'>
          <div className='text-sm font-medium tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-2'>
            <i
              aria-hidden='true'
              className='fas fa-tags text-xs text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'
            />
            <span>标签词云</span>
          </div>
          {sortedTags.length > 0 && (
            <span className='text-[11px] text-zinc-400 tabular-nums'>
              {sortedTags.length}
            </span>
          )}
        </div>
        <TagGroups tags={sortedTags} currentTag={currentTag} cloud />
        {showAnalytics && (
          <>
            <hr className='my-4 border-black/[0.06] dark:border-white/[0.08]' />
            <AnalyticsCard {...props} />
          </>
        )}
      </Card>

      <TouchMeCard />
    </>
  )
}
