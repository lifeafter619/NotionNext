import { ArrowRightCircle } from '@/components/HeroIcons'
import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { useState } from 'react'
import CONFIG from '../config'
import Announcement from './Announcement'

export function normalizeInfoCardGreetings(value) {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean)
  }

  if (typeof value !== 'string') {
    return []
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return []
  }

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed.replace(/'/g, '"'))
      return normalizeInfoCardGreetings(parsed)
    } catch {
      return trimmed
        .slice(1, -1)
        .split(',')
        .map(item => item.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    }
  }

  return [trimmed]
}

export function shouldUseInfoCardBlurAvatar(isSlugPage, avatarBlurEnabled) {
  return Boolean(isSlugPage && avatarBlurEnabled)
}

function resolveInfoCardLinkLabel(url, icon, fallback) {
  const iconStr = String(icon || '').toLowerCase()
  const urlStr = String(url || '').toLowerCase()
  if (iconStr.includes('github') || urlStr.includes('github.com')) return 'GitHub'
  if (iconStr.includes('envelope') || urlStr.startsWith('mailto:')) return 'Email'
  if (iconStr.includes('rss') || urlStr.includes('rss') || urlStr.includes('feed')) return 'RSS'
  if (iconStr.includes('twitter') || iconStr.includes('x-twitter')) return 'X / Twitter'
  if (iconStr.includes('telegram')) return 'Telegram'
  if (iconStr.includes('bilibili')) return 'Bilibili'
  if (iconStr.includes('user') || urlStr.includes('/about')) return '关于我'
  return fallback
}

/**
 * 社交信息卡（保留 Heo 活力主色，升级 Vercel 细腻高光描边与层次阴影）
 */
export function InfoCard(props) {
  const { siteInfo, notice } = props
  const router = useRouter()
  const isSlugPage = router.pathname.indexOf('/[prefix]') === 0
  const url1 = siteConfig('HEO_INFO_CARD_URL1', null, CONFIG)
  const icon1 = siteConfig('HEO_INFO_CARD_ICON1', null, CONFIG)
  const label1 =
    siteConfig('HEO_INFO_CARD_LABEL1', null, CONFIG) ||
    resolveInfoCardLinkLabel(url1, icon1, '个人主页')
  const url2 = siteConfig('HEO_INFO_CARD_URL2', null, CONFIG)
  const icon2 = siteConfig('HEO_INFO_CARD_ICON2', null, CONFIG)
  const label2 =
    siteConfig('HEO_INFO_CARD_LABEL2', null, CONFIG) ||
    resolveInfoCardLinkLabel(url2, icon2, '社交主页')
  const orcidUrl = siteConfig('CONTACT_ORCID')
  const orcidIcon = siteConfig(
    'HEO_INFO_CARD_ICON_ORCID',
    'fab fa-orcid',
    CONFIG
  )
  const csdnUrl = siteConfig('CONTACT_CSDN')
  const csdnIcon = siteConfig('HEO_INFO_CARD_ICON_CSDN', 'fab fa-csdn', CONFIG)
  const juejinUrl = siteConfig('CONTACT_JUEJIN')
  const juejinIcon = siteConfig(
    'HEO_INFO_CARD_ICON_JUEJIN',
    'fab fa-juejin',
    CONFIG
  )
  const avatarBlurEnabled = siteConfig(
    'HEO_INFO_CARD_AVATAR_BLUR',
    false,
    CONFIG
  )
  const useBlurAvatar = shouldUseInfoCardBlurAvatar(
    isSlugPage,
    avatarBlurEnabled
  )

  const iconBtnClass =
    'w-9 h-9 rounded-full flex items-center justify-center bg-white/15 hover:bg-white hover:text-zinc-950 dark:bg-black/20 dark:hover:bg-zinc-950 dark:hover:text-white border border-white/15 transition-colors duration-150'

  return (
    <div className='rounded-2xl p-5 bg-gradient-to-br from-[#4f65f0] via-[#485ce8] to-[#3a4bd8] dark:from-[#b47b04] dark:via-[#a16c04] dark:to-[#855804] text-white flex flex-col w-72 overflow-hidden relative border border-white/15 shadow-[0_12px_30px_-10px_rgba(79,101,240,0.45)] dark:shadow-[0_12px_32px_-10px_rgba(0,0,0,0.75)]'>
      {/* 极细顶部高光氛围 */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent'
      />

      {/* 第一行：问候语 + 头像 */}
      <div className='flex justify-between items-start relative z-10'>
        <GreetingsWords />
        <div
          className={`${
            useBlurAvatar
              ? 'absolute right-0 -mt-6 -mr-4 hover:opacity-0 hover:scale-125 blur'
              : 'cursor-default pointer-events-none'
          } justify-center items-center flex dark:text-gray-100 transform transition-all duration-200`}>
          <LazyImage
            src={siteConfig('BLOG_FAVICON') || siteInfo?.icon}
            className='rounded-full ring-2 ring-white/25 shadow-sm'
            width={useBlurAvatar ? 100 : 32}
            height={useBlurAvatar ? 100 : 32}
            sizes={useBlurAvatar ? '100px' : '32px'}
            alt={siteConfig('AUTHOR')}
          />
        </div>
      </div>

      <h2 className='text-2xl font-medium tracking-tight mt-3.5 relative z-10'>
        {siteConfig('AUTHOR')}
      </h2>

      {/* 公告栏 */}
      <div className='relative z-10 my-2 text-sm text-white/90'>
        <Announcement post={notice} style={{ color: 'white !important' }} />
      </div>

      <div className='flex flex-wrap gap-2.5 justify-between items-center mt-2 relative z-10'>
        <div className='flex flex-wrap gap-2'>
          {url1 && (
            <SmartLink
              href={url1}
              title={label1}
              aria-label={label1}
              className={iconBtnClass}>
              <i aria-hidden='true' className={icon1} />
            </SmartLink>
          )}
          {url2 && (
            <SmartLink
              href={url2}
              title={label2}
              aria-label={label2}
              className={iconBtnClass}>
              <i aria-hidden='true' className={icon2} />
            </SmartLink>
          )}
          {orcidUrl && (
            <SmartLink
              href={orcidUrl}
              title='ORCID'
              aria-label='ORCID'
              className={iconBtnClass}>
              <i aria-hidden='true' className={orcidIcon} />
            </SmartLink>
          )}
          {csdnUrl && (
            <SmartLink
              href={csdnUrl}
              title='CSDN'
              aria-label='CSDN'
              className={iconBtnClass}>
              <i aria-hidden='true' className={csdnIcon} />
            </SmartLink>
          )}
          {juejinUrl && (
            <SmartLink
              href={juejinUrl}
              title='稀土掘金'
              aria-label='稀土掘金'
              className={iconBtnClass}>
              <i aria-hidden='true' className={juejinIcon} />
            </SmartLink>
          )}
        </div>
        <MoreButton />
      </div>
    </div>
  )
}

function MoreButton() {
  const url3 = siteConfig('HEO_INFO_CARD_URL3', null, CONFIG)
  const text3 = siteConfig('HEO_INFO_CARD_TEXT3', null, CONFIG)
  if (!url3) {
    return <></>
  }
  return (
    <SmartLink href={url3}>
      <div className='group bg-white/15 border border-white/15 hover:bg-white hover:text-zinc-950 dark:bg-black/20 dark:hover:bg-zinc-950 dark:hover:text-white flex items-center transition-colors duration-150 py-1.5 px-3 rounded-full space-x-1 text-sm'>
        <ArrowRightCircle className='w-5 h-5 transition-transform duration-150 group-hover:translate-x-0.5' />
        <div className='font-semibold'>{text3}</div>
      </div>
    </SmartLink>
  )
}

function GreetingsWords() {
  const greetings = normalizeInfoCardGreetings(
    siteConfig('HEO_INFOCARD_GREETINGS', null, CONFIG)
  )
  const [greeting, setGreeting] = useState(greetings[0])
  if (greetings.length === 0) {
    return null
  }
  const handleChangeGreeting = () => {
    const randomIndex = Math.floor(Math.random() * greetings.length)
    setGreeting(greetings[randomIndex])
  }

  return (
    <button
      type='button'
      aria-label='切换问候语'
      onClick={handleChangeGreeting}
      className='select-none cursor-pointer py-1 px-2.5 bg-white/15 border border-white/15 hover:bg-white hover:text-zinc-950 dark:bg-amber-300 dark:text-gray-950 dark:hover:text-white dark:hover:bg-zinc-950 text-xs font-medium rounded-full duration-200 transition-colors'>
      {greeting}
    </button>
  )
}
