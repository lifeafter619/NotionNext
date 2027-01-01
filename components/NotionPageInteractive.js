import { mapImgUrl } from '@/lib/db/notion/mapImage'
import NotionEmbed from '@/components/NotionEmbed'
import NotionLink from '@/components/NotionLink'
import NotionButton from '@/components/NotionButton'
import NotionFile from '@/components/NotionFile'
import { DeferredCode, DeferredEquation } from '@/components/NotionDeferredBlocks'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { NotionRenderer } from 'react-notion-x'

const Code = dynamic(
  () => import('./NotionCode').then(module => module.NotionCode),
  { ssr: false }
)

const Equation = dynamic(
  () =>
    import('@/components/Equation').then(async m => {
      await import('@/lib/plugins/mhchem')
      return m.Equation
    }),
  { ssr: false }
)

const Pdf = dynamic(() => import('@/components/Pdf').then(m => m.Pdf), {
  ssr: false
})

const TweetEmbed = dynamic(() => import('react-tweet-embed'), {
  ssr: false
})

const Collection = dynamic(() => import('@/components/NotionCollection'), {
  ssr: true
})

const Modal = dynamic(
  () => import('react-notion-x/build/third-party/modal').then(m => m.Modal),
  { ssr: false }
)

const Tweet = ({ id }) => <TweetEmbed tweetId={id} />

const NotionQuote = ({ block, children }) => {
  const title = block?.properties?.title
  return (
    <blockquote className='notion-quote'>
      {title && <NotionText value={title} />}
      {children}
    </blockquote>
  )
}

const NotionText = ({ value }) => {
  if (!Array.isArray(value)) return null
  return value.map((segment, i) => {
    if (!Array.isArray(segment) || !segment[0]) return null
    const [text, formats] = segment
    let element = <>{text}</>
    if (Array.isArray(formats)) {
      for (const fmt of formats) {
        const type = Array.isArray(fmt) ? fmt[0] : fmt
        if (type === 'b') element = <strong>{element}</strong>
        else if (type === 'i') element = <em>{element}</em>
        else if (type === 's') element = <s>{element}</s>
        else if (type === 'c') element = <code>{element}</code>
        else if (type === 'a') {
          element = <a href={getSafeNotionHref(fmt?.[1])}>{element}</a>
        }
      }
    }
    return <span key={i}>{element}</span>
  })
}

function getSafeNotionHref(value) {
  if (typeof value !== 'string') return '#'
  if (value.startsWith('/') || value.startsWith('#')) return value
  try {
    const url = new URL(value)
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)
      ? value
      : '#'
  } catch {
    return '#'
  }
}

const mapPageUrl = id => '/' + id.replace(/-/g, '')

export default function NotionPageInteractive({
  recordMap,
  isLongArticle,
  ImageComponent
}) {
  const rendererComponents = useMemo(
    () => ({
      Button: NotionButton,
      Code: isLongArticle ? DeferredCode : Code,
      Collection,
      Embed: NotionEmbed,
      Equation: isLongArticle ? DeferredEquation : Equation,
      File: NotionFile,
      Image: ImageComponent,
      Link: NotionLink,
      Modal,
      Pdf,
      Quote: NotionQuote,
      Tweet
    }),
    [isLongArticle, ImageComponent]
  )

  return (
    <NotionRenderer
      recordMap={recordMap}
      mapPageUrl={mapPageUrl}
      mapImageUrl={mapImgUrl}
      forceCustomImages
      components={rendererComponents}
    />
  )
}
