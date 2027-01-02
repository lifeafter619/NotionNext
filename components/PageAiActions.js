import {
  AI_PLATFORMS,
  buildAiPrompt,
  extractArticleMarkdownFromDom
} from '@/lib/utils/articleToMarkdown'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()
}

function AiPlatformIcon({ id, className = 'w-4 h-4 shrink-0' }) {
  switch (id) {
    case 'doubao':
      // 豆包：圆润蓝紫胶囊豆形 + 灵动光点
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#2E6BFF' />
          <path
            d='M7.5 11.2c0-2.6 2-4.7 4.5-4.7s4.5 2.1 4.5 4.7c0 2.5-1.7 5.3-4.5 5.8-2.8-.5-4.5-3.3-4.5-5.8Z'
            fill='#fff'
          />
          <circle cx='10.3' cy='11.3' r='1.05' fill='#2E6BFF' />
          <circle cx='13.7' cy='11.3' r='1.05' fill='#2E6BFF' />
        </svg>
      )
    case 'deepseek':
      // DeepSeek：深海蓝鲸跃起轮廓
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#4D6BFE' />
          <path
            d='M6.5 13.8c.5-3.2 3-5.6 6.2-5.6 2.1 0 3.7 1.1 4.5 2.5.4-.5 1.1-.8 1.8-.6-.3 1.4-1 2.4-1.7 3 .2 2.4-1.7 4.4-4.7 4.4-3.3 0-6.5-1.4-6.1-3.7Z'
            fill='#fff'
          />
          <circle cx='13.4' cy='11.8' r='1' fill='#4D6BFE' />
        </svg>
      )
    case 'kimi':
      // Kimi：月之暗面极简弯月与 K 标识
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#111827' />
          <path
            d='M8.2 7v10M8.5 12.2 14.8 7M10.8 10.6 15.6 17'
            stroke='#fff'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
          <circle cx='16.5' cy='7.4' r='1.3' fill='#38BDF8' />
        </svg>
      )
    case 'chatgpt':
      // ChatGPT / OpenAI 经典六瓣编织徽标
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#10A37F' />
          <path
            d='M12 6.8a2.7 2.7 0 0 1 2.5 1.7 2.7 2.7 0 0 1 2.5 3.6 2.7 2.7 0 0 1-1.2 3.8 2.7 2.7 0 0 1-3.8 1.3 2.7 2.7 0 0 1-4.2-1.7 2.7 2.7 0 0 1-.8-3.6 2.7 2.7 0 0 1 1.3-3.7A2.7 2.7 0 0 1 12 6.8Z'
            stroke='#fff'
            strokeWidth='1.6'
            strokeLinejoin='round'
          />
          <circle cx='12' cy='12' r='1.8' fill='#fff' />
        </svg>
      )
    case 'claude':
      // Claude / Anthropic 暖陶土星芒徽标
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#D97757' />
          <path
            d='M12 6.3v11.4M6.3 12h11.4M7.9 7.9l8.2 8.2M16.1 7.9l-8.2 8.2'
            stroke='#fff'
            strokeWidth='1.85'
            strokeLinecap='round'
          />
        </svg>
      )
    case 'perplexity':
      // Perplexity 棱镜星标
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <rect x='2' y='2' width='20' height='20' rx='6' fill='#1F8A9C' />
          <path
            d='M12 6.5v11M8 9.2l4 2.8 4-2.8M8 14.8l4-2.8 4 2.8M8 9.2v5.6M16 9.2v5.6'
            stroke='#fff'
            strokeWidth='1.55'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      )
    default:
      return (
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
          <circle cx='12' cy='12' r='9' stroke='currentColor' strokeWidth='1.8' />
        </svg>
      )
  }
}

function CopyIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <rect
        x='9'
        y='9'
        width='11'
        height='11'
        rx='2'
        stroke='currentColor'
        strokeWidth='1.8'
      />
      <path
        d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'
        stroke='currentColor'
        strokeWidth='1.8'
        strokeLinecap='round'
      />
    </svg>
  )
}

function CheckIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <path
        d='m5 12.5 4.5 4.5L19 7.5'
        stroke='currentColor'
        strokeWidth='2.2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  )
}

function ChevronDownIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <path
        d='m6 9 6 6 6-6'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  )
}

function DownloadIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <path
        d='M12 4v11m0 0-4-4m4 4 4-4M5 19h14'
        stroke='currentColor'
        strokeWidth='1.8'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  )
}

function MarkdownFileIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <rect
        x='3'
        y='5'
        width='18'
        height='14'
        rx='2.5'
        stroke='currentColor'
        strokeWidth='1.7'
      />
      <path
        d='M6.5 15V9l2.4 3 2.4-3v6M16 9v5m0 0-1.8-1.8M16 14l1.8-1.8'
        stroke='currentColor'
        strokeWidth='1.6'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  )
}

function ExternalArrowIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}>
      <path
        d='M7 17 17 7M9 7h8v8'
        stroke='currentColor'
        strokeWidth='1.8'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  )
}

const CN_PLATFORMS = AI_PLATFORMS.filter(item => item.group === 'cn')
const GLOBAL_PLATFORMS = AI_PLATFORMS.filter(item => item.group === 'global')

/**
 * Mintlify 风格 AI 友好上下文操作栏：
 * - 一键复制当前文章/页面为干净 Markdown
 * - 下拉菜单支持下载 .md、查看 Markdown 源码、以及带提示词直达豆包 / DeepSeek / Kimi / ChatGPT / Claude / Perplexity
 */
export default function PageAiActions({ post, locale, variant = 'header' }) {
  const [open, setOpen] = useState(false)
  const [statusLabel, setStatusLabel] = useState('')
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 })
  const containerRef = useRef(null)
  const toggleButtonRef = useRef(null)
  const menuRef = useRef(null)
  const statusTimerRef = useRef(null)

  const markdownApiPath =
    process.env.NEXT_PUBLIC_STATIC_EXPORT !== 'true' && post?.slug
      ? `/api/post/markdown?slug=${encodeURIComponent(String(post.slug))}${
          locale ? `&locale=${encodeURIComponent(locale)}` : ''
        }`
    : null

  const flashStatus = useCallback(message => {
    setStatusLabel(message)
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    statusTimerRef.current = setTimeout(() => {
      setStatusLabel('')
    }, 2400)
  }, [])

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    }
  }, [])

  const updateMenuPosition = useCallback(() => {
    const anchor = containerRef.current
    if (!anchor || typeof window === 'undefined') return
    const rect = anchor.getBoundingClientRect()
    const menuWidth = 288
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const menuHeight = Math.min(
      menuRef.current?.scrollHeight || 420,
      Math.max(120, viewportHeight - 24)
    )

    let left = rect.right - menuWidth
    if (left < 12) left = Math.max(12, rect.left)
    if (left + menuWidth > viewportWidth - 12) {
      left = Math.max(12, viewportWidth - menuWidth - 12)
    }

    const spaceBelow = viewportHeight - rect.bottom - 12
    const spaceAbove = rect.top - 12
    const placeAbove = menuHeight > spaceBelow && spaceAbove > spaceBelow
    const maxHeight = Math.max(
      120,
      Math.min(menuHeight, (placeAbove ? spaceAbove : spaceBelow) - 8)
    )
    const top = placeAbove
      ? Math.max(12, rect.top - maxHeight - 8)
      : rect.bottom + 8

    setMenuPosition(current =>
      current.top === top &&
      current.left === left &&
      current.maxHeight === maxHeight
        ? current
        : { top, left, maxHeight }
    )
  }, [])

  useEffect(() => {
    if (!open) return undefined
    updateMenuPosition()

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggleButtonRef.current?.focus?.()
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        return
      }
      const items = menuRef.current
        ? Array.from(menuRef.current.querySelectorAll('[role="menuitem"]'))
        : []
      if (items.length === 0) return
      event.preventDefault()
      const currentIndex = items.indexOf(document.activeElement)
      let nextIndex = 0
      if (event.key === 'ArrowDown') {
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length
      } else if (event.key === 'ArrowUp') {
        nextIndex =
          currentIndex <= 0 ? items.length - 1 : (currentIndex - 1) % items.length
      } else if (event.key === 'End') {
        nextIndex = items.length - 1
      }
      items[nextIndex]?.focus?.()
    }
    const handlePointerDown = event => {
      const target = event.target
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return
      }
      setOpen(false)
    }
    let positionFrame = null
    const handleViewportChange = () => {
      if (typeof window.requestAnimationFrame !== 'function') {
        updateMenuPosition()
        return
      }
      if (positionFrame !== null) return
      positionFrame = window.requestAnimationFrame(() => {
        positionFrame = null
        updateMenuPosition()
      })
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown, { passive: true })
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, { passive: true })

    return () => {
      if (positionFrame !== null) {
        window.cancelAnimationFrame?.(positionFrame)
      }
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange)
    }
  }, [open, updateMenuPosition])

  const getCurrentMarkdown = useCallback(() => {
    const pageUrl =
      typeof window !== 'undefined' ? window.location.href.split('#')[0] : ''
    return extractArticleMarkdownFromDom({ post, pageUrl })
  }, [post])

  const handleCopyMarkdown = useCallback(async () => {
    try {
      const markdown = getCurrentMarkdown()
      await copyText(markdown)
      flashStatus('已复制 Markdown')
      setOpen(false)
    } catch {
      flashStatus('复制失败')
    }
  }, [flashStatus, getCurrentMarkdown])

  const handleDownloadMarkdown = useCallback(() => {
    try {
      const markdown = getCurrentMarkdown()
      const rawName = String(post?.slug || post?.title || 'article')
        .replace(/^\/+|\/+$/g, '')
        .replace(/[\\/:*?"<>|]/g, '-')
      const filename = rawName.endsWith('.md') ? rawName : `${rawName}.md`
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      flashStatus('已开始下载 .md')
      setOpen(false)
    } catch {
      flashStatus('下载失败')
    }
  }, [flashStatus, getCurrentMarkdown, post?.slug, post?.title])

  const handleOpenInPlatform = useCallback(
    async platform => {
      const pageUrl =
        typeof window !== 'undefined' ? window.location.href.split('#')[0] : ''
      const markdownUrl =
        markdownApiPath && typeof window !== 'undefined'
          ? `${window.location.origin}${markdownApiPath}`
          : ''
      const title = Array.isArray(post?.title)
        ? post.title.filter(Boolean).join(' ')
        : post?.title || (typeof document !== 'undefined' ? document.title : '')

      const urlPrompt = buildAiPrompt({
        title,
        url: pageUrl,
        markdownUrl,
        includeContent: false
      })
      const targetUrl = platform.buildUrl(urlPrompt)
      window.open(targetUrl, '_blank', 'noopener,noreferrer')
      setOpen(false)

      if (platform.copyMarkdownFirst) {
        try {
          const markdown = getCurrentMarkdown()
          const fullPrompt = buildAiPrompt({
            title,
            url: pageUrl,
            markdown,
            includeContent: true
          })
          await copyText(fullPrompt)
          flashStatus(`已复制正文并打开 ${platform.name}`)
        } catch {
          flashStatus(`正在打开 ${platform.name}`)
        }
      } else {
        flashStatus(`正在打开 ${platform.name}`)
      }
    },
    [flashStatus, getCurrentMarkdown, markdownApiPath, post?.title]
  )

  const isHeaderVariant = variant === 'header'
  const pillClass = isHeaderVariant
    ? 'bg-white/10 border-white/20 text-white/95 hover:bg-white/15'
    : 'bg-zinc-100/90 dark:bg-zinc-800/90 border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80'
  const dividerClass = isHeaderVariant
    ? 'border-white/20'
    : 'border-zinc-200 dark:border-zinc-700'
  const checkIconClass = isHeaderVariant
    ? 'w-3.5 h-3.5 text-emerald-300'
    : 'w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400'

  const dropdownPortal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role='menu'
            aria-label='AI 友好操作菜单'
            style={{
              position: 'fixed',
              top: `${menuPosition.top}px`,
              left: `${menuPosition.left}px`,
              width: '18rem',
              maxHeight: menuPosition.maxHeight
                ? `${menuPosition.maxHeight}px`
                : 'calc(100vh - 24px)',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              zIndex: 9999
            }}
            className='rounded-2xl border border-black/10 dark:border-white/12 bg-white/95 dark:bg-[#1f1f26]/95 backdrop-blur-xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-1.5 text-zinc-800 dark:text-zinc-100 animate-fade-in'>
            {/* Markdown 操作区 */}
            <div className='px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-zinc-400 dark:text-zinc-500'>
              Markdown 与 AI 友好格式
            </div>

            <button
              type='button'
              role='menuitem'
              onClick={() => {
                void handleCopyMarkdown()
              }}
              className='w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer'>
              <span className='flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'>
                <CopyIcon className='w-3.5 h-3.5' />
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block font-medium'>复制页面为 Markdown</span>
                <span className='block text-[11px] text-zinc-500 dark:text-zinc-400'>
                  可直接粘贴给任意大模型
                </span>
              </span>
            </button>

            <button
              type='button'
              role='menuitem'
              onClick={handleDownloadMarkdown}
              className='w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer'>
              <span className='flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'>
                <DownloadIcon className='w-3.5 h-3.5' />
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block font-medium'>下载 .md 文件</span>
                <span className='block text-[11px] text-zinc-500 dark:text-zinc-400'>
                  保存离线纯文本与元数据
                </span>
              </span>
            </button>

            {markdownApiPath && (
              <a
                role='menuitem'
                href={markdownApiPath}
                target='_blank'
                rel='noopener noreferrer'
                onClick={() => setOpen(false)}
                className='w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer'>
                <span className='flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'>
                  <MarkdownFileIcon className='w-3.5 h-3.5' />
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='block font-medium'>查看 Markdown 源码</span>
                  <span className='block text-[11px] text-zinc-500 dark:text-zinc-400'>
                    纯文本接口（支持 AI 抓取）
                  </span>
                </span>
                <ExternalArrowIcon className='w-3.5 h-3.5 text-zinc-400' />
              </a>
            )}

            <div className='my-1.5 h-px bg-black/[0.06] dark:bg-white/[0.08]' />

            {/* 国内 AI 工具 */}
            <div className='px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-zinc-400 dark:text-zinc-500'>
              国内 AI（自动复制提示词与正文）
            </div>
            {CN_PLATFORMS.map(platform => (
              <button
                key={platform.id}
                type='button'
                role='menuitem'
                onClick={() => {
                  void handleOpenInPlatform(platform)
                }}
                className='w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer'>
                <AiPlatformIcon id={platform.id} className='w-5 h-5 shrink-0' />
                <span className='min-w-0 flex-1'>
                  <span className='block font-medium'>在 {platform.name} 中打开</span>
                  <span className='block text-[11px] text-zinc-500 dark:text-zinc-400 truncate'>
                    {platform.description}
                  </span>
                </span>
                <ExternalArrowIcon className='w-3.5 h-3.5 text-zinc-400' />
              </button>
            ))}

            <div className='my-1.5 h-px bg-black/[0.06] dark:bg-white/[0.08]' />

            {/* 海外 AI 工具 */}
            <div className='px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-zinc-400 dark:text-zinc-500'>
              国际 AI（直带提示词与链接）
            </div>
            {GLOBAL_PLATFORMS.map(platform => (
              <button
                key={platform.id}
                type='button'
                role='menuitem'
                onClick={() => {
                  void handleOpenInPlatform(platform)
                }}
                className='w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer'>
                <AiPlatformIcon id={platform.id} className='w-5 h-5 shrink-0' />
                <span className='min-w-0 flex-1'>
                  <span className='block font-medium'>在 {platform.name} 中打开</span>
                  <span className='block text-[11px] text-zinc-500 dark:text-zinc-400 truncate'>
                    {platform.description}
                  </span>
                </span>
                <ExternalArrowIcon className='w-3.5 h-3.5 text-zinc-400' />
              </button>
            ))}
          </div>,
          document.body
        )
      : null

  return (
    <div ref={containerRef} className='inline-flex items-center'>
      <div
        className={`inline-flex items-center rounded-full border backdrop-blur-md transition-colors overflow-hidden ${pillClass}`}>
        <button
          type='button'
          onClick={() => {
            void handleCopyMarkdown()
          }}
          aria-label='复制页面为 Markdown'
          className='inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap'>
          {statusLabel ? (
            <>
              <CheckIcon className={checkIconClass} />
              <span aria-live='polite'>{statusLabel}</span>
            </>
          ) : (
            <>
              <CopyIcon className='w-3.5 h-3.5 opacity-90' />
              <span>复制 Markdown</span>
            </>
          )}
        </button>

        <button
          ref={toggleButtonRef}
          type='button'
          aria-label='在 AI 工具中打开或导出 Markdown'
          aria-haspopup='menu'
          aria-expanded={open}
          onClick={() => setOpen(prev => !prev)}
          className={`inline-flex items-center justify-center h-8 px-2 border-l ${dividerClass} cursor-pointer transition-colors`}>
          <ChevronDownIcon
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>
      {dropdownPortal}
    </div>
  )
}
