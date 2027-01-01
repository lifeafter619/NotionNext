import { siteConfig } from '@/lib/config'
import SmartLink from './HeoLink'
import CONFIG from '../config'

/**
 * 交流频道卡片（精致渐变 + 极细描边 + 柔和投影）
 */
export default function TouchMeCard() {
  if (!siteConfig('HEO_SOCIAL_CARD', true, CONFIG)) {
    return <></>
  }
  return (
    <div className='relative h-28 text-white flex flex-col group overflow-hidden rounded-2xl'>
      <SmartLink
        href={siteConfig('HEO_SOCIAL_CARD_URL', null, CONFIG)}
        className='h-full w-full block'>
        <div className='relative h-full w-full p-5 rounded-2xl bg-gradient-to-br from-[#4f65f0] to-[#3b52df] dark:from-[#b47b04] dark:to-[#926204] border border-white/15 shadow-[0_10px_26px_-10px_rgba(79,101,240,0.42)] dark:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.75)] overflow-hidden transition-transform duration-200 group-hover:-translate-y-0.5'>
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 heo-hero-grid opacity-50'
          />
          {/* 默认显示内容 */}
          <div className='h-full relative z-10 flex flex-col justify-center group-hover:opacity-0 transition-opacity duration-200'>
            <h2 className='font-medium text-xl tracking-tight leading-tight'>
              {siteConfig('HEO_SOCIAL_CARD_TITLE_1', null, CONFIG)}
            </h2>
            <h3 className='pt-1 text-xs sm:text-sm text-white/85'>
              {siteConfig('HEO_SOCIAL_CARD_TITLE_2', null, CONFIG)}
            </h3>
          </div>

          {/* 悬停态提示 */}
          <div className='absolute inset-0 bg-[#121629]/85 dark:bg-[#14141b]/90 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-20'>
            <div className='font-bold text-base tracking-tight text-center flex items-center gap-2'>
              <span>{siteConfig('HEO_SOCIAL_CARD_TITLE_3', null, CONFIG)}</span>
              <i aria-hidden='true' className='fas fa-arrow-right text-xs' />
            </div>
          </div>
        </div>
      </SmartLink>
    </div>
  )
}
