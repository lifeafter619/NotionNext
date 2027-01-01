import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import {
  stripTransientQueryParamsFromAsPath,
  stripTransientQueryParamsFromUrl
} from '@/lib/utils/stripTransientUrlParams'
import { safeDecodeURIComponent } from '@/lib/utils'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'

const QrCode = dynamic(() => import('@/components/QrCode'), { ssr: false })

// 移动端默认展示「图标 + 名称」药丸，触屏一目了然；
// 桌面端（sm+）默认收起为精致圆钮，悬浮或聚焦时平滑向左右展开显示名称。
const BASE_BUTTON_CLASS =
  'group relative cursor-pointer rounded-full h-9 px-3 gap-1.5 sm:px-2.5 sm:gap-0 sm:hover:px-3.5 sm:hover:gap-1.5 sm:focus-visible:px-3.5 sm:focus-visible:gap-1.5 inline-flex flex-shrink-0 items-center justify-center border border-zinc-200/90 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40'

const EXPANDED_BUTTON_CLASS = 'sm:!px-3.5 sm:!gap-1.5'

const SHARE_ICON_LAYOUT_CLASS =
  '!inline-flex !h-4 !w-4 items-center justify-center leading-none flex-shrink-0'

const SHARE_LABEL_CLASS =
  'overflow-hidden whitespace-nowrap text-xs font-medium leading-none transition-all duration-200 ease-out max-w-[6rem] opacity-100 sm:max-w-0 sm:opacity-0 sm:group-hover:max-w-[6rem] sm:group-hover:opacity-100 sm:group-focus-visible:max-w-[6rem] sm:group-focus-visible:opacity-100'

const EXPANDED_LABEL_CLASS = 'sm:!max-w-[6rem] sm:!opacity-100'

const IMAGE_SHARE_BUTTON_CLASS =
  'group relative cursor-pointer rounded-full h-9 px-3 gap-1.5 sm:px-2.5 sm:gap-0 sm:hover:px-3.5 sm:hover:gap-1.5 sm:focus-visible:px-3.5 sm:focus-visible:gap-1.5 inline-flex flex-shrink-0 items-center justify-center border border-zinc-200/90 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2'

const IMAGE_SHARE_ICON_CLASS = 'h-4 w-4 object-contain flex-shrink-0'

const SHARE_ICON_CLASS = {
  facebook: 'fab fa-facebook-f',
  messenger: 'fab fa-facebook-messenger',
  line: 'fab fa-line',
  reddit: 'fab fa-reddit-alien',
  email: 'fas fa-envelope',
  twitter: 'fab fa-x-twitter',
  telegram: 'fab fa-telegram-plane',
  whatsapp: 'fab fa-whatsapp',
  linkedin: 'fab fa-linkedin-in',
  pinterest: 'fab fa-pinterest-p',
  vkshare: 'fab fa-vk',
  okshare: 'fas fa-share-nodes',
  tumblr: 'fab fa-tumblr',
  livejournal: 'fas fa-book-open',
  mailru: 'fas fa-at',
  viber: 'fab fa-viber',
  workplace: 'fas fa-briefcase',
  weibo: 'fab fa-weibo',
  pocket: 'fas fa-bookmark',
  instapaper: 'fas fa-newspaper',
  hatena: 'fas fa-h',
  threads: 'fas fa-at'
}

const SHARE_HOVER_CLASS = {
  facebook: 'hover:bg-blue-600 hover:border-blue-600 hover:text-white',
  messenger: 'hover:bg-indigo-500 hover:border-indigo-500 hover:text-white',
  line: 'hover:bg-emerald-500 hover:border-emerald-500 hover:text-white',
  reddit: 'hover:bg-orange-500 hover:border-orange-500 hover:text-white',
  email:
    'hover:bg-zinc-900 hover:border-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:border-zinc-100 dark:hover:text-zinc-900',
  twitter:
    'hover:bg-zinc-950 hover:border-zinc-950 hover:text-white dark:hover:bg-zinc-100 dark:hover:border-zinc-100 dark:hover:text-zinc-950',
  telegram: 'hover:bg-sky-500 hover:border-sky-500 hover:text-white',
  whatsapp: 'hover:bg-emerald-600 hover:border-emerald-600 hover:text-white',
  linkedin: 'hover:bg-blue-700 hover:border-blue-700 hover:text-white',
  pinterest: 'hover:bg-red-600 hover:border-red-600 hover:text-white',
  vkshare: 'hover:bg-blue-700 hover:border-blue-700 hover:text-white',
  okshare: 'hover:bg-orange-500 hover:border-orange-500 hover:text-white',
  tumblr: 'hover:bg-slate-700 hover:border-slate-700 hover:text-white',
  livejournal: 'hover:bg-amber-600 hover:border-amber-600 hover:text-white',
  mailru: 'hover:bg-cyan-600 hover:border-cyan-600 hover:text-white',
  viber: 'hover:bg-purple-600 hover:border-purple-600 hover:text-white',
  workplace: 'hover:bg-blue-800 hover:border-blue-800 hover:text-white',
  weibo: 'hover:bg-rose-500 hover:border-rose-500 hover:text-white',
  pocket: 'hover:bg-rose-600 hover:border-rose-600 hover:text-white',
  instapaper: 'hover:bg-zinc-800 hover:border-zinc-800 hover:text-white',
  hatena: 'hover:bg-blue-500 hover:border-blue-500 hover:text-white',
  threads:
    'hover:bg-zinc-900 hover:border-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:border-zinc-100 dark:hover:text-zinc-900'
}

const SHARE_LABELS = {
  facebook: 'Facebook',
  messenger: 'Messenger',
  line: 'LINE',
  reddit: 'Reddit',
  email: '邮件',
  twitter: 'X',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  linkedin: 'LinkedIn',
  pinterest: 'Pinterest',
  weibo: '微博',
  qq: 'QQ',
  wechat: '微信',
  link: '复制链接',
  csdn: 'CSDN',
  juejin: '掘金',
  threads: 'Threads'
}

/**
 * @author https://github.com/txs
 * @param {*} param0
 * @returns
 */
const ShareButtons = ({ post }) => {
  const router = useRouter()
  const [shareUrl, setShareUrl] = useState(
    siteConfig('LINK') + stripTransientQueryParamsFromAsPath(router.asPath)
  )
  const title = post?.title || siteConfig('TITLE')
  const image = post?.pageCover
  const tags = post.tags || []
  const hashTags = tags.map(tag => `#${tag}`).join(',')
  const body =
    post?.title + ' | ' + title + ' ' + shareUrl + ' ' + post?.summary

  const services = siteConfig('POSTS_SHARE_SERVICES')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
  const titleWithSiteInfo = title + ' | ' + siteConfig('TITLE')
  const { locale } = useGlobal()
  const [qrCodeShow, setQrCodeShow] = useState(false)
  const [copied, setCopied] = useState(false)
  const wechatRef = useRef(null)
  const copyTimerRef = useRef(null)

  const copyUrl = () => {
    const decodedUrl = safeDecodeURIComponent(shareUrl)
    try {
      navigator?.clipboard?.writeText(decodedUrl)
    } catch {}
    setCopied(true)
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!qrCodeShow) return undefined
    const handleOutside = event => {
      if (wechatRef.current && !wechatRef.current.contains(event.target)) {
        setQrCodeShow(false)
      }
    }
    const handleEsc = event => {
      if (event.key === 'Escape') setQrCodeShow(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [qrCodeShow])

  const openPopover = () => {
    setQrCodeShow(true)
  }
  const closePopover = () => {
    setQrCodeShow(false)
  }
  const togglePopover = () => {
    setQrCodeShow(prev => !prev)
  }
  const openRedirectShare = base => {
    if (!shareUrl || typeof window === 'undefined') return
    window.open(
      `${base}${encodeURIComponent(shareUrl)}`,
      '_blank',
      'noopener,noreferrer'
    )
  }
  const openShareWindow = url => {
    if (!url || typeof window === 'undefined') return
    window.open(url, '_blank', 'noopener,noreferrer,width=760,height=640')
  }

  const buildShareUrl = service => {
    const encodedUrl = encodeURIComponent(shareUrl)
    const encodedTitle = encodeURIComponent(titleWithSiteInfo)
    const encodedBody = encodeURIComponent(body)
    const encodedImage = encodeURIComponent(image || '')
    const encodedHashTags = encodeURIComponent(hashTags)
    const appId = siteConfig('FACEBOOK_APP_ID') || ''

    switch (service) {
      case 'facebook':
        return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&hashtag=${encodedHashTags}`
      case 'messenger':
        return `https://www.facebook.com/dialog/send?app_id=${appId}&link=${encodedUrl}&redirect_uri=${encodedUrl}`
      case 'line':
        return `https://social-plugins.line.me/lineit/share?url=${encodedUrl}`
      case 'reddit':
        return `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`
      case 'email':
        return `mailto:?subject=${encodedTitle}&body=${encodedBody}`
      case 'twitter':
        return `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}&hashtags=${encodeURIComponent(tags.join(','))}`
      case 'telegram':
        return `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`
      case 'whatsapp':
        return `https://api.whatsapp.com/send?text=${encodeURIComponent(`${titleWithSiteInfo} ${shareUrl}`)}`
      case 'linkedin':
        return `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`
      case 'pinterest':
        return `https://pinterest.com/pin/create/button/?url=${encodedUrl}&media=${encodedImage}&description=${encodedTitle}`
      case 'vkshare':
        return `https://vk.com/share.php?url=${encodedUrl}&image=${encodedImage}`
      case 'okshare':
        return `https://connect.ok.ru/offer?url=${encodedUrl}&title=${encodedTitle}`
      case 'tumblr':
        return `https://www.tumblr.com/widgets/share/tool?canonicalUrl=${encodedUrl}&title=${encodedTitle}&tags=${encodeURIComponent(tags.join(','))}`
      case 'livejournal':
        return `https://www.livejournal.com/update.bml?subject=${encodedTitle}&event=${encodedBody}`
      case 'mailru':
        return `https://connect.mail.ru/share?share_url=${encodedUrl}&title=${encodedTitle}`
      case 'viber':
        return `viber://forward?text=${encodeURIComponent(`${titleWithSiteInfo} ${shareUrl}`)}`
      case 'workplace':
        return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedTitle}`
      case 'weibo':
        return `https://service.weibo.com/share/share.php?url=${encodedUrl}&title=${encodedTitle}&pic=${encodedImage}`
      case 'pocket':
        return `https://getpocket.com/edit?url=${encodedUrl}&title=${encodedTitle}`
      case 'instapaper':
        return `http://www.instapaper.com/edit?url=${encodedUrl}&title=${encodedTitle}`
      case 'hatena':
        return `https://b.hatena.ne.jp/add?mode=confirm&url=${encodedUrl}&title=${encodedTitle}`
      case 'threads':
        return `https://www.threads.net/intent/post?text=${encodeURIComponent(`${titleWithSiteInfo} ${shareUrl}`)}`
      default:
        return null
    }
  }

  const renderCommonShareButton = service => {
    const shareLink = buildShareUrl(service)
    if (!shareLink) return null
    const iconClass = SHARE_ICON_CLASS[service] || 'fas fa-share-alt'
    const hoverClass =
      SHARE_HOVER_CLASS[service] ||
      'hover:bg-zinc-900 hover:border-zinc-900 hover:text-white'
    const label = SHARE_LABELS[service] || service
    return (
      <button
        type='button'
        aria-label={service}
        key={service}
        onClick={() => openShareWindow(shareLink)}
        className={`${BASE_BUTTON_CLASS} ${hoverClass}`}
        title={label}>
        <i className={`${iconClass} ${SHARE_ICON_LAYOUT_CLASS} text-sm`} />
        <span className={SHARE_LABEL_CLASS}>{label}</span>
      </button>
    )
  }

  useEffect(() => {
    // heo 等主题的布局组件在客户端导航时不会重新挂载，
    // 必须跟随路由更新分享地址，否则分享出去的是上一篇文章的链接
    setShareUrl(stripTransientQueryParamsFromUrl(window.location.href))
  }, [router.asPath])

  return (
    <>
      {services.map(singleService => {
        switch (singleService) {
          case 'facebook':
          case 'messenger':
          case 'line':
          case 'reddit':
          case 'email':
          case 'twitter':
          case 'telegram':
          case 'whatsapp':
          case 'linkedin':
          case 'pinterest':
          case 'vkshare':
          case 'okshare':
          case 'tumblr':
          case 'livejournal':
          case 'mailru':
          case 'viber':
          case 'workplace':
          case 'weibo':
          case 'pocket':
          case 'instapaper':
          case 'hatena':
          case 'threads':
            return renderCommonShareButton(singleService)
          case 'qq':
            return (
              <button
                type='button'
                key={singleService}
                className={`${BASE_BUTTON_CLASS} hover:bg-sky-500 hover:border-sky-500 hover:text-white`}
                title={SHARE_LABELS.qq}>
                <a
                  target='_blank'
                  rel='noreferrer'
                  aria-label='Share by QQ'
                  className='inline-flex h-full w-full items-center justify-center leading-none gap-1.5 sm:gap-0 sm:group-hover:gap-1.5 sm:group-focus-visible:gap-1.5'
                  href={`http://connect.qq.com/widget/shareqq/index.html?url=${shareUrl}&sharesource=qzone&title=${title}&desc=${body}`}>
                  <i className={`fab fa-qq ${SHARE_ICON_LAYOUT_CLASS} text-sm`} />
                  <span className={SHARE_LABEL_CLASS}>{SHARE_LABELS.qq}</span>
                </a>
              </button>
            )
          case 'wechat':
            return (
              <div
                ref={wechatRef}
                key={singleService}
                className='relative inline-flex'
                onMouseEnter={openPopover}
                onMouseLeave={closePopover}>
                <button
                  type='button'
                  onClick={togglePopover}
                  aria-label={singleService}
                  aria-expanded={qrCodeShow}
                  className={`${BASE_BUTTON_CLASS} ${
                    qrCodeShow
                      ? `${EXPANDED_BUTTON_CLASS} bg-emerald-600 border-emerald-600 text-white`
                      : 'hover:bg-emerald-600 hover:border-emerald-600 hover:text-white'
                  }`}
                  title={SHARE_LABELS.wechat}>
                  <i
                    className={`fab fa-weixin ${SHARE_ICON_LAYOUT_CLASS} text-sm`}
                  />
                  <span
                    className={`${SHARE_LABEL_CLASS} ${qrCodeShow ? EXPANDED_LABEL_CLASS : ''}`}>
                    {SHARE_LABELS.wechat}
                  </span>
                </button>
                <div
                  id='pop'
                  className={
                    (qrCodeShow
                      ? 'opacity-100 translate-y-0 pointer-events-auto'
                      : 'invisible opacity-0 translate-y-1 pointer-events-none') +
                    ' z-40 absolute bottom-12 left-1/2 -translate-x-1/2 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 shadow-xl p-2.5 transition-all duration-150 text-center'
                  }>
                  <div className='p-1 w-28 h-28 rounded-lg bg-white'>
                    {qrCodeShow && <QrCode value={shareUrl} />}
                  </div>
                  <span className='block text-zinc-700 dark:text-zinc-200 font-medium pt-1.5 text-xs whitespace-nowrap'>
                    {locale.COMMON.SCAN_QR_CODE}
                  </span>
                </div>
              </div>
            )
          case 'link':
            return (
              <button
                type='button'
                aria-label={singleService}
                key={singleService}
                onClick={copyUrl}
                className={`${BASE_BUTTON_CLASS} ${
                  copied
                    ? `${EXPANDED_BUTTON_CLASS} bg-emerald-600 border-emerald-600 text-white dark:bg-emerald-500 dark:border-emerald-500 dark:text-white`
                    : 'hover:bg-zinc-900 hover:border-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:border-zinc-100 dark:hover:text-zinc-900'
                }`}
                title={copied ? locale.COMMON.URL_COPIED : SHARE_LABELS.link}>
                <i
                  className={`${copied ? 'fas fa-check' : 'fas fa-link'} ${SHARE_ICON_LAYOUT_CLASS} text-sm`}
                />
                <span
                  role={copied ? 'status' : undefined}
                  className={`${SHARE_LABEL_CLASS} ${copied ? EXPANDED_LABEL_CLASS : ''}`}>
                  {copied ? '已复制' : SHARE_LABELS.link}
                </span>
              </button>
            )
          case 'csdn':
            return (
              <button
                type='button'
                aria-label={singleService}
                key={singleService}
                onClick={() =>
                  openRedirectShare('https://link.csdn.net/?target=')
                }
                className={`${IMAGE_SHARE_BUTTON_CLASS} hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-400 focus-visible:ring-orange-500/40`}
                title={SHARE_LABELS.csdn}>
                <Image
                  src='/svg/csdn.svg'
                  alt='CSDN'
                  width={20}
                  height={20}
                  className={IMAGE_SHARE_ICON_CLASS}
                  loading='lazy'
                  unoptimized
                />
                <span className={SHARE_LABEL_CLASS}>{SHARE_LABELS.csdn}</span>
              </button>
            )
          case 'juejin':
            return (
              <button
                type='button'
                aria-label={singleService}
                key={singleService}
                onClick={() =>
                  openRedirectShare('https://link.juejin.cn/?target=')
                }
                className={`${IMAGE_SHARE_BUTTON_CLASS} hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 focus-visible:ring-sky-500/40`}
                title={SHARE_LABELS.juejin}>
                <Image
                  src='/svg/juejin.svg'
                  alt='掘金'
                  width={20}
                  height={20}
                  className={IMAGE_SHARE_ICON_CLASS}
                  loading='lazy'
                  unoptimized
                />
                <span className={SHARE_LABEL_CLASS}>{SHARE_LABELS.juejin}</span>
              </button>
            )
          default:
            return <></>
        }
      })}
    </>
  )
}

export default ShareButtons
