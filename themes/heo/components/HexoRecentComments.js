import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { Sanitizer } from '@/lib/utils/validation'
import SmartLink from './HeoLink'
import { useEffect, useState } from 'react'
import Card from './Card'

const RECENT_COMMENTS_TIMEOUT_MS = 6000

function stripHtmlPreview(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatCommentDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${m}-${d}`
}

/**
 * 侧边栏最近评论卡片（直接请求 Waline REST API，避免把 @waline/client 整包打进侧边栏）
 */
const HexoRecentComments = () => {
  const [comments, updateComments] = useState([])
  const [onLoading, changeLoading] = useState(true)
  const { locale } = useGlobal()
  const serverURL = String(
    siteConfig('COMMENT_WALINE_SERVER_URL') || ''
  ).replace(/\/+$/, '')

  useEffect(() => {
    if (!serverURL) {
      changeLoading(false)
      return undefined
    }

    let active = true
    const controller = new AbortController()
    const timeoutId = setTimeout(
      () => controller.abort(),
      RECENT_COMMENTS_TIMEOUT_MS
    )

    fetch(`${serverURL}/api/comment?type=recent&count=5`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    })
      .then(res => (res.ok ? res.json() : []))
      .then(payload => {
        if (!active) return
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : []
        updateComments(
          list.filter(comment => comment?.objectId && comment?.url)
        )
      })
      .catch(() => {
        if (active) updateComments([])
      })
      .finally(() => {
        clearTimeout(timeoutId)
        if (active) changeLoading(false)
      })

    return () => {
      active = false
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [serverURL])

  if (!serverURL) return null
  if (!onLoading && comments.length === 0) return null

  return (
    <Card className='dark:text-zinc-100'>
      <div className='mb-3 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between'>
        <div className='text-sm font-medium tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-2'>
          <i
            aria-hidden='true'
            className='fas fa-comments text-xs text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'
          />
          <span>{locale?.COMMON?.RECENT_COMMENTS || '最新评论'}</span>
        </div>
        {comments.length > 0 && (
          <span className='text-[11px] text-zinc-400 tabular-nums'>
            {comments.length}
          </span>
        )}
      </div>

      {onLoading ? (
        <div className='space-y-2.5 animate-pulse' aria-hidden='true'>
          {[0, 1, 2].map(i => (
            <div key={i} className='space-y-1.5'>
              <div className='h-3 w-full rounded bg-black/[0.06] dark:bg-white/[0.08]' />
              <div className='h-2.5 w-1/2 rounded bg-black/[0.04] dark:bg-white/[0.05]' />
            </div>
          ))}
        </div>
      ) : (
        <div className='space-y-2.5'>
          {comments.map(comment => {
            const safeHtml = Sanitizer.sanitizeXss(comment.comment || '')
            const fallbackText = stripHtmlPreview(safeHtml)
            const nick = comment.nick || '访客'
            const dateLabel = formatCommentDate(
              comment.insertedAt || comment.time
            )
            return (
              <SmartLink
                key={comment.objectId}
                href={{
                  pathname: comment.url,
                  hash: comment.objectId,
                  query: { target: 'comment' }
                }}
                className='group block rounded-xl p-2 -mx-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors'>
                <div
                  className='text-zinc-700 dark:text-zinc-300 text-xs sm:text-[13px] leading-relaxed waline-recent-content wl-content group-hover:text-zinc-950 dark:group-hover:text-white transition-colors'
                  dangerouslySetInnerHTML={{
                    __html: safeHtml || fallbackText
                  }}
                />
                <div className='mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400 dark:text-zinc-500'>
                  <span className='truncate font-medium text-zinc-500 dark:text-zinc-400 group-hover:text-[var(--heo-color-primary)] dark:group-hover:text-[var(--heo-color-accent)] transition-colors'>
                    {nick}
                  </span>
                  {dateLabel && (
                    <span className='shrink-0 tabular-nums'>{dateLabel}</span>
                  )}
                </div>
              </SmartLink>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export default HexoRecentComments
