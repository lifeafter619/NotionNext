import { ArrowRightCircle } from '@/components/HeroIcons'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { parseJsonWithFallback } from '@/lib/utils'
import CONFIG from '../config'
import Swipe from './Swipe'

/**
 * 通知横幅（Vercel 风格极细边框 + 柔和浮层投影）
 */
export function NoticeBar() {
  let notices = siteConfig('HEO_NOTICE_BAR', null, CONFIG)
  const noticeInterval = siteConfig('HEO_NOTICE_BAR_INTERVAL', 3000, CONFIG)
  const configuredInterval =
    typeof noticeInterval === 'number' || typeof noticeInterval === 'string'
      ? Number(noticeInterval)
      : NaN
  const interval =
    Number.isFinite(configuredInterval) &&
    configuredInterval > 0 &&
    configuredInterval <= 2147483647
      ? configuredInterval
      : 3000
  const { locale } = useGlobal()
  if (typeof notices === 'string') {
    notices = parseJsonWithFallback(notices, [], Array.isArray)
  }
  if (!Array.isArray(notices)) {
    notices = []
  }
  notices = notices.filter(notice => notice?.title)

  if (notices.length === 0) {
    return <></>
  }

  return (
    <div className='max-w-[92rem] w-full mx-auto flex h-12 mb-4 px-4 sm:px-5 lg:px-6'>
      <div className='heo-surface heo-surface-interactive group cursor-pointer dark:text-zinc-100 rounded-xl min-w-0 w-full h-full flex items-center justify-between px-4 sm:px-5 gap-3'>
        <span className='shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[var(--heo-color-card-muted)] dark:bg-white/[0.08] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-zinc-700 dark:text-zinc-200 whitespace-nowrap'>
          <span
            aria-hidden='true'
            className='h-1.5 w-1.5 rounded-full bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)]'
          />
          {locale.COMMON.NOW}
        </span>
        <div className='min-w-0 flex-1 h-full text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)] flex justify-center items-center transition-colors'>
          <Swipe items={notices} interval={interval} />
        </div>
        <div
          className='shrink-0 text-zinc-400 group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] group-hover:translate-x-0.5 transition-[color,transform] duration-200'
          aria-hidden='true'>
          <ArrowRightCircle className='w-5 h-5' />
        </div>
      </div>
    </div>
  )
}
