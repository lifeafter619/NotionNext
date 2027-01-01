import { useEffect, useState } from 'react'
import NotionLink from '@/components/NotionLink'
import BLOG from '@/blog.config'
import { isNotionHostedAssetSource } from '@/lib/notionAssetUrl'
import {
  triggerNotionFileDownload,
  warmNotionFileProxy
} from '@/lib/utils/fileDownload'

const DEFAULT_NOTION_HOST = 'https://www.notion.so'

export function buildNotionFileDownloadUrl({
  id,
  source,
  filename,
  notionHost = BLOG.NOTION_HOST
}) {
  if (!source) return null
  if (!isNotionHostedFileSource(source)) return source
  if (!id) return null

  return (
    buildNotionFileProxyUrl({ id, source, notionHost }) ||
    buildNotionFileApiUrl({ id, source, filename })
  )
}

export function buildNotionFileApiUrl({ id, source, filename }) {
  if (!source || !id) return null

  const params = new URLSearchParams()
  params.set('id', id)
  params.set('source', source)
  if (filename) params.set('filename', filename)
  return `/api/notion-file?${params.toString()}`
}

export function buildNotionFileProxyUrl({ id, source, notionHost }) {
  if (!source || !id || !notionHost) return null

  try {
    const proxyUrl = new URL(notionHost)
    if (proxyUrl.origin === DEFAULT_NOTION_HOST) return null

    const sourceUrl = source.startsWith('attachment:') ? null : new URL(source)
    if (sourceUrl && sourceUrl.pathname.startsWith('/signed/')) {
      return new URL(
        sourceUrl.pathname + sourceUrl.search,
        proxyUrl.origin
      ).toString()
    }

    if (source.startsWith('attachment:') || isNotionHostedFileSource(source)) {
      const signedPath = `/signed/${encodeURIComponent(source)}`
      const signedUrl = new URL(signedPath, proxyUrl.origin)
      signedUrl.searchParams.set('table', 'block')
      signedUrl.searchParams.set('id', id)
      return signedUrl.toString()
    }
  } catch {
    return null
  }

  return null
}

export default function NotionFile({ block, className }) {
  const source = block?.properties?.source?.[0]?.[0]
  const title = getPlainText(block?.properties?.title) || 'File'
  const size = getPlainText(block?.properties?.size)
  const isHostedFile = isNotionHostedFileSource(source)
  const proxyHref = isHostedFile
    ? buildNotionFileProxyUrl({
        id: block?.id,
        source,
        notionHost: BLOG.NOTION_HOST
      })
    : null
  const fallbackHref = isHostedFile
    ? buildNotionFileApiUrl({
        id: block?.id,
        source,
        filename: title
      })
    : source
  const href = proxyHref || fallbackHref
  const [resolvedHref, setResolvedHref] = useState(href)
  const [isReady, setIsReady] = useState(!proxyHref)

  useEffect(() => {
    setResolvedHref(href)
    setIsReady(!proxyHref)
    if (!proxyHref || typeof window === 'undefined') return undefined

    let active = true
    let idleId = null
    let timerId = null

    const prepare = () => {
      void warmNotionFileProxy(proxyHref, fallbackHref).then(status => {
        if (!active) return
        setResolvedHref(
          status === 'ok' || !fallbackHref ? proxyHref : fallbackHref
        )
        setIsReady(true)
      })
    }

    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(prepare, { timeout: 800 })
    } else {
      timerId = window.setTimeout(prepare, 150)
    }

    return () => {
      active = false
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [href, proxyHref, fallbackHref])

  if (!href) return null

  return (
    <div className={['notion-file', className].filter(Boolean).join(' ')}>
      <NotionLink
        className='notion-file-link'
        href={resolvedHref || href}
        data-notion-file-ready={isReady ? 'true' : undefined}
        onMouseEnter={
          proxyHref && !isReady
            ? () => void warmNotionFileProxy(proxyHref, fallbackHref)
            : undefined
        }
        onFocus={
          proxyHref && !isReady
            ? () => void warmNotionFileProxy(proxyHref, fallbackHref)
            : undefined
        }
        onClick={
          proxyHref && !isReady
            ? event =>
                probeNotionFileProxy({
                  event,
                  proxyHref,
                  fallbackHref
                })
            : undefined
        }>
        <FileIcon className='notion-file-icon' />
        <div className='notion-file-info'>
          <div className='notion-file-title'>{title}</div>
          {size && <div className='notion-file-size'>{size}</div>}
        </div>
        <span className='notion-file-action' aria-hidden='true'>
          <DownloadArrowIcon className='notion-file-action-icon' />
          <span>下载</span>
        </span>
      </NotionLink>
    </div>
  )
}

async function probeNotionFileProxy({ event, proxyHref, fallbackHref }) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  event.preventDefault()
  await triggerNotionFileDownload({
    proxyHref,
    fallbackHref,
    element: event.currentTarget
  })
}

function isNotionHostedFileSource(source) {
  return isNotionHostedAssetSource(source)
}

function getPlainText(value) {
  if (!Array.isArray(value)) return ''

  return value
    .map(segment => {
      if (!Array.isArray(segment)) return ''
      return typeof segment[0] === 'string' ? segment[0] : ''
    })
    .join('')
    .trim()
}

function DownloadArrowIcon(props) {
  return (
    <svg
      {...props}
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
      focusable='false'>
      <path d='M12 4v11' />
      <path d='m7 11 5 5 5-5' />
      <path d='M5 20h14' />
    </svg>
  )
}

function FileIcon(props) {
  return (
    <svg {...props} viewBox='0 0 30 30' aria-hidden='true' focusable='false'>
      <path d='M22,8v12c0,3.866-3.134,7-7,7s-7-3.134-7-7V8c0-2.762,2.238-5,5-5s5,2.238,5,5v12c0,1.657-1.343,3-3,3s-3-1.343-3-3V8h-2v12c0,2.762,2.238,5,5,5s5-2.238,5-5V8c0-3.866-3.134-7-7-7S6,4.134,6,8v12c0,4.971,4.029,9,9,9s9-4.029,9-9V8H22z' />
    </svg>
  )
}
