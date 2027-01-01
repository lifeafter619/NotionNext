import { siteConfigBoolean } from '@/lib/config'
import dynamic from 'next/dynamic'

const ShareButtons = dynamic(() => import('@/components/ShareButtons'), {
  ssr: false
})

/**
 * 分享栏
 * @param {} param0
 * @returns
 */
const ShareBar = ({ post, className }) => {
  if (
    !siteConfigBoolean('POST_SHARE_BAR_ENABLE') ||
    !post ||
    post?.type !== 'Post'
  ) {
    return <></>
  }

  return (
    <div className='my-5 overflow-visible rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'>
      <div className='inline-flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-500 dark:text-zinc-400 select-none shrink-0'>
        <svg
          className='w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden='true'>
          <circle cx='18' cy='5' r='3' />
          <circle cx='6' cy='12' r='3' />
          <circle cx='18' cy='19' r='3' />
          <line x1='8.59' y1='13.51' x2='15.42' y2='17.49' />
          <line x1='15.41' y1='6.51' x2='8.59' y2='10.49' />
        </svg>
        <span>分享文章</span>
      </div>
      <div
        className={`flex w-full sm:w-auto flex-wrap items-center gap-2 gap-y-2 ${className || 'justify-start sm:justify-end'}`}>
        <ShareButtons post={post} />
      </div>
    </div>
  )
}
export default ShareBar
