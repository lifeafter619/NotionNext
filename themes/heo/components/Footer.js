import { BeiAnGongAn } from '@/components/BeiAnGongAn'
import CopyRightDate from '@/components/CopyRightDate'
import PoweredBy from '@/components/PoweredBy'
import { siteConfig } from '@/lib/config'
import SocialButton from './SocialButton'
import SmartLink from './HeoLink'

/**
 * 页脚（Vercel 风格极细分隔线 + 克制留白 + 安全区适配）
 */
const Footer = () => {
  const BEI_AN = siteConfig('BEI_AN')
  const BEI_AN_LINK = siteConfig('BEI_AN_LINK')
  const BIO = siteConfig('BIO')
  const reserveMusicPlayerSpace =
    siteConfig('MUSIC_PLAYER') && siteConfig('MUSIC_PLAYER_VISIBLE')
  return (
    <footer
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 220px' }}
      className='relative flex-shrink-0 mt-14 border-t border-black/[0.07] dark:border-white/[0.08] bg-[var(--heo-color-card)] dark:bg-[var(--heo-color-bg-dark)] justify-center text-center w-full leading-6 text-zinc-600 dark:text-zinc-400 text-sm'>
      {/* 社交按钮 */}
      <div className='max-w-[92rem] mx-auto px-4 sm:px-6 py-8'>
        <SocialButton />
      </div>

      {/* 底部页面信息 */}
      <div
        id='footer-bottom'
        className={`w-full border-t border-black/[0.06] dark:border-white/[0.07] bg-[var(--heo-color-card-muted)]/60 dark:bg-[var(--heo-color-card-dark)]/70 ${
          reserveMusicPlayerSpace
            ? 'pb-20'
            : 'pb-[max(1rem,env(safe-area-inset-bottom))]'
        }`}>
        <div className='max-w-[92rem] mx-auto min-h-16 flex flex-col lg:flex-row justify-between items-center gap-3 px-4 sm:px-6 py-4'>
          <div id='footer-bottom-left' className='text-center lg:text-start space-y-0.5'>
            <PoweredBy />
            <div className='flex flex-wrap justify-center lg:justify-start items-center gap-x-1.5 text-xs sm:text-sm'>
              <CopyRightDate />
              <SmartLink
                href='/about'
                className='font-semibold text-zinc-800 dark:text-zinc-200 hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)] hover:underline transition-colors'>
                {siteConfig('AUTHOR')}
              </SmartLink>
              {BIO && (
                <span className='text-zinc-600 dark:text-zinc-300'>
                  · {BIO}
                </span>
              )}
            </div>
          </div>

          <div
            id='footer-bottom-right'
            className='flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm'>
            {BEI_AN && (
              <span className='inline-flex items-center gap-1'>
                <i aria-hidden='true' className='fas fa-shield-alt text-xs opacity-70' />
                <a
                  href={BEI_AN_LINK || 'https://icp.gov.moe/20225199.html'}
                  target='_blank'
                  rel='noreferrer'
                  className='hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors'>
                  {siteConfig('BEI_AN')}
                </a>
              </span>
            )}
            <BeiAnGongAn />

            <span className='hidden busuanzi_container_site_pv tabular-nums'>
              <i aria-hidden='true' className='fas fa-eye' />
              <span className='px-1 busuanzi_value_site_pv'> </span>
            </span>
            <span className='hidden busuanzi_container_site_uv tabular-nums'>
              <i aria-hidden='true' className='fas fa-users' />
              <span className='px-1 busuanzi_value_site_uv'> </span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer
