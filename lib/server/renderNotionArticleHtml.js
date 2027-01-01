import BLOG from '@/blog.config'
import { buildNotionFileApiUrl, buildNotionFileProxyUrl } from '@/components/NotionFile'
import NotionLink from '@/components/NotionLink'
import {
  cleanBlocksForRender,
  proxyNotionVideoUrls
} from '@/lib/db/notion/prepareBlocksForRender'
import { siteConfig } from '@/lib/config'
import { mapImgUrl } from '@/lib/db/notion/mapImage'
import {
  isNotionAssetProxyUrl,
  isNotionHostedAssetSource
} from '@/lib/notionAssetUrl'
import {
  collectContentImageMeta,
  resolveNotionImageDimensions
} from '@/lib/notionImageMeta'
import React, { createContext, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server.node'
import { NotionRenderer, Text } from 'react-notion-x'

const LONG_ARTICLE_BLOCK_THRESHOLD = 300
const LONG_ARTICLE_PRISM_BLOCK_LIMIT = 12
const SECTION_CHUNK_MIN_CHILDREN = 60
const SECTION_CHUNK_INITIAL_UNWRAPPED = 10
const SECTION_CHUNK_SIZE = 12
const HTML_VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
])
const STATIC_IMAGE_WIDTH_BREAKPOINTS = [360, 480, 720, 1080]
const INTERACTIVE_BLOCK_TYPES = new Set([
  'collection_view',
  'collection_view_page',
  'tweet',
  'pdf',
  'button'
])

const PRISM_LANGUAGE_ALIASES = {
  'c++': 'cpp',
  'c#': 'csharp',
  'f#': 'fsharp',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  js: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  tsx: 'tsx',
  py: 'python',
  yml: 'yaml',
  md: 'markdown',
  dockerfile: 'docker',
  'objective-c': 'objectivec',
  asm: 'nasm',
  assembly: 'nasm',
  'plain text': 'plain',
  plaintext: 'plain',
  text: 'plain'
}

let prismInstance = null
let prismLoader = null
const attemptedPrismLanguages = new Set()

let katexInstance = null
let katexInitialized = false

function getPrism() {
  if (prismInstance) return prismInstance
  try {
    prismInstance = require('prismjs')
    prismLoader = require('prismjs/components/index')
  } catch {
    prismInstance = null
    prismLoader = null
  }
  return prismInstance
}

function getKatex() {
  if (katexInitialized) return katexInstance
  katexInitialized = true
  try {
    katexInstance = require('katex')
    try {
      require('katex/contrib/mhchem')
    } catch {
      // Optional chemistry extension
    }
  } catch {
    katexInstance = null
  }
  return katexInstance
}

function normalizePrismLanguage(rawLanguage, defaultLanguage = 'typescript') {
  const normalized = String(rawLanguage || defaultLanguage)
    .trim()
    .toLowerCase()
  return PRISM_LANGUAGE_ALIASES[normalized] || normalized || 'plain'
}

function highlightCodeWithPrism(code, language) {
  if (!code || !language || language === 'plain' || language === 'mermaid') {
    return null
  }
  const Prism = getPrism()
  if (!Prism) return null

  if (!Prism.languages[language] && !attemptedPrismLanguages.has(language)) {
    attemptedPrismLanguages.add(language)
    if (typeof prismLoader === 'function') {
      try {
        prismLoader([language])
      } catch {
        // Unsupported language grammar; fall back to plain escaped code
      }
    }
  }

  const grammar = Prism.languages[language]
  if (!grammar) return null

  try {
    return Prism.highlight(code, grammar, language)
  } catch {
    return null
  }
}

function getNotionValue(record) {
  if (!record) return undefined
  if (record.value) return getNotionValue(record.value)
  return record.id ? record : undefined
}

function getNotionCodeText(block) {
  const title = block?.properties?.title
  if (!Array.isArray(title)) return ''
  return title
    .map(segment => (Array.isArray(segment) ? segment[0] : segment))
    .filter(value => value !== undefined && value !== null)
    .join('')
}

function getPlainText(value) {
  if (!Array.isArray(value)) return ''
  return value
    .map(segment => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('')
    .trim()
}

function replaceImageWidthParam(imageSrc, width, appendWidth = false) {
  const hasWidthParam =
    imageSrc && (imageSrc.includes('width=') || imageSrc.includes('w='))
  if (!imageSrc || (!hasWidthParam && !appendWidth)) {
    return imageSrc
  }
  try {
    const isRelative = imageSrc.startsWith('/') && !imageSrc.startsWith('//')
    const url = new URL(
      imageSrc,
      isRelative ? 'https://notionnext.local' : undefined
    )
    const widthParam = url.searchParams.has('width')
      ? 'width'
      : url.searchParams.has('w')
        ? 'w'
        : null
    if (!widthParam && !appendWidth) return imageSrc
    url.searchParams.set(widthParam || 'width', String(width))
    return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.toString()
  } catch {
    return imageSrc
      .replace(/width=\d+/, `width=${width}`)
      .replace(/w=\d+/, `w=${width}`)
  }
}

function buildCompactArticleSrcSet(imageSrc, maxWidth = 1080) {
  if (!imageSrc || (!imageSrc.includes('width=') && !imageSrc.includes('w='))) {
    return undefined
  }
  const cap = Number.isFinite(Number(maxWidth)) && Number(maxWidth) > 0
    ? Math.round(Number(maxWidth))
    : 1080
  const widths = STATIC_IMAGE_WIDTH_BREAKPOINTS.filter(w => w <= cap)
  if (widths.length === 0 || cap - widths[widths.length - 1] > 60) {
    widths.push(cap)
  }
  return widths
    .map(w => `${replaceImageWidthParam(imageSrc, w)} ${w}w`)
    .join(', ')
}

function hasImageInLeadingBlocks(blockMap, pageId, maxTopBlocks = 8) {
  const blocks = blockMap?.block
  if (!blocks) return false
  const rootRecord =
    (pageId && blocks[pageId]) ||
    Object.values(blocks).find(entry => getNotionValue(entry)?.type === 'page')
  const rootValue = getNotionValue(rootRecord)
  const topIds = Array.isArray(rootValue?.content)
    ? rootValue.content.slice(0, maxTopBlocks)
    : []

  const stack = [...topIds]
  const seen = new Set()
  let visited = 0
  while (stack.length > 0 && visited < 32) {
    const id = stack.shift()
    if (!id || seen.has(id)) continue
    seen.add(id)
    visited += 1
    const val = getNotionValue(blocks[id])
    if (!val) continue
    if (val.type === 'image') return true
    if (Array.isArray(val.content) && val.content.length > 0) {
      stack.push(...val.content.slice(0, 4))
    }
  }
  return false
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

function buildInternalPageUrlMap(linkPages = []) {
  const map = new Map()
  for (const page of linkPages) {
    if (!page?.href) continue
    const rawId = page.short_id || (page.id ? String(page.id).replace(/-/g, '') : '')
    if (!rawId) continue
    const normalizedHref = String(page.href).startsWith('/')
      ? page.href
      : `/${page.href}`
    map.set(rawId.toLowerCase(), normalizedHref)
  }
  return map
}

function hasInlineEquationFormatting(block) {
  const title = block?.properties?.title
  if (!Array.isArray(title)) return false
  return title.some(
    segment =>
      Array.isArray(segment) &&
      Array.isArray(segment[1]) &&
      segment[1].some(fmt => Array.isArray(fmt) && fmt[0] === 'e')
  )
}

/**
 * Check whether a Notion blockMap can be rendered to zero-hydration static HTML
 * on the server without losing any interactive behavior.
 */
export function canRenderStaticNotionHtml(blockMap) {
  if (!blockMap?.block) return false

  const blocks = Object.values(blockMap.block)
  if (blocks.length === 0) return false

  for (const entry of blocks) {
    const value = getNotionValue(entry)
    if (!value) continue
    if (INTERACTIVE_BLOCK_TYPES.has(value.type)) return false
    if (
      value.type === 'embed' &&
      (value.format?.embed_variant === 'html_artifact' ||
        value.format?.embed_variant === 'notion_tabs')
    ) {
      return false
    }
  }

  return true
}

const ServerRenderContext = createContext(null)

function ServerNotionImage({ width, height, style, sizes, alt, src, loading, ...rest }) {
  const ctx = useContext(ServerRenderContext)
  if (!src) return null

  const metaDims = ctx?.imageMeta?.dims?.[src]
  const { width: finalWidth, height: finalHeight } =
    resolveNotionImageDimensions(width, height, metaDims)
  const roundedWidth =
    Number(finalWidth) > 0 ? Math.round(Number(finalWidth)) : undefined
  const roundedHeight =
    Number(finalHeight) > 0 ? Math.round(Number(finalHeight)) : undefined
  const hasRealDimensions = Boolean(roundedWidth && roundedHeight)
  const isFirstImage = Boolean(
    ctx?.imageMeta?.prioritizeFirst &&
      (ctx.imageIndex === 0 || (ctx?.imageMeta?.first && src === ctx.imageMeta.first))
  )

  const maxWidth = Number(ctx?.imageCompressWidth) || 1080
  const targetWidth = hasRealDimensions
    ? Math.min(roundedWidth, maxWidth)
    : maxWidth
  const appendWidth = isNotionAssetProxyUrl(
    src,
    ctx?.notionHost || BLOG.NOTION_HOST
  )
  const optimizedSrc = replaceImageWidthParam(src, targetWidth, appendWidth)
  const srcSet = buildCompactArticleSrcSet(optimizedSrc, targetWidth)
  const imageSizes = sizes || '(min-width: 768px) 720px, 100vw'
  const fallbackWidth = Math.min(720, maxWidth)
  const fallbackHeight = Math.round((fallbackWidth * 2) / 3)
  const attrWidth = hasRealDimensions ? roundedWidth : fallbackWidth
  const attrHeight = hasRealDimensions ? roundedHeight : fallbackHeight

  ctx.imageIndex += 1
  if (isFirstImage && !ctx.firstImage) {
    ctx.firstImage = {
      src: optimizedSrc,
      ...(srcSet ? { srcSet } : {}),
      sizes: imageSizes
    }
  }
  const cleanAlt = (alt || '').trim()
  const resolvedAlt =
    cleanAlt && cleanAlt !== 'notion image' && cleanAlt !== 'Lazy loaded image'
      ? cleanAlt
      : `${ctx.fallbackTitle} #${ctx.imageIndex}`

  const mergedStyle = {
    width: '100%',
    height: 'auto',
    ...(hasRealDimensions
      ? { aspectRatio: `${roundedWidth} / ${roundedHeight}` }
      : { containIntrinsicSize: `${fallbackWidth}px ${fallbackHeight}px` }),
    ...style,
    objectFit: 'contain'
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      src={optimizedSrc}
      srcSet={srcSet}
      sizes={imageSizes}
      data-src={src}
      alt={resolvedAlt}
      width={attrWidth}
      height={attrHeight}
      loading={isFirstImage ? 'eager' : loading || 'lazy'}
      fetchPriority={isFirstImage ? 'high' : undefined}
      decoding='async'
      referrerPolicy='no-referrer'
      style={mergedStyle}
    />
  )
}

function ServerNotionCode({ block, defaultLanguage = 'typescript', className }) {
  const ctx = useContext(ServerRenderContext)
  const content = getNotionCodeText(block)
  const rawLanguage = block?.properties?.language?.[0]?.[0] || defaultLanguage
  const language = normalizePrismLanguage(rawLanguage, defaultLanguage)
  const caption = block?.properties?.caption

  if (language === 'mermaid') {
    ctx.hasMermaid = true
  } else {
    ctx.hasCode = true
  }

  ctx.codeBlockIndex += 1
  const shouldHighlight =
    !ctx.isLongArticle || ctx.codeBlockIndex <= LONG_ARTICLE_PRISM_BLOCK_LIMIT
  const highlighted = shouldHighlight
    ? highlightCodeWithPrism(content, language)
    : null

  return (
    <>
      <pre
        className={`notion-code language-${language}${className ? ` ${className}` : ''}`}
        tabIndex={0}>
        <div className='notion-code-copy'>
          <button
            type='button'
            className='notion-code-copy-button'
            aria-label='Copy code'>
            ⧉
          </button>
        </div>
        {highlighted !== null ? (
          <code
            className={`language-${language}`}
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        ) : (
          <code className={`language-${language}`}>{content}</code>
        )}
      </pre>
      {caption && (
        <figcaption className='notion-asset-caption'>
          <Text value={caption} block={block} />
        </figcaption>
      )}
    </>
  )
}

function ServerNotionEquation({ block, math, inline = false }) {
  const ctx = useContext(ServerRenderContext)
  const expression = math || getPlainText(block?.properties?.title)
  if (!expression) return null

  ctx.hasEquation = true
  const katex = getKatex()
  let rendered = null
  if (katex) {
    try {
      rendered = katex.renderToString(expression, {
        displayMode: !inline,
        output: 'html',
        throwOnError: false,
        strict: false
      })
    } catch {
      rendered = null
    }
  }

  const equationClass = `notion-equation ${
    inline ? 'notion-equation-inline' : 'notion-equation-block'
  }`

  if (rendered !== null) {
    return (
      <span
        role='math'
        aria-label={expression}
        className={equationClass}
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
    )
  }

  return (
    <span role='math' aria-label={expression} className={equationClass}>
      {expression}
    </span>
  )
}

function ServerNotionQuote({ block, children }) {
  const title = block?.properties?.title
  return (
    <blockquote className='notion-quote'>
      {title && <ServerNotionText value={title} />}
      {children}
    </blockquote>
  )
}

function ServerNotionText({ value }) {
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

function ServerNotionFile({ block, className }) {
  const ctx = useContext(ServerRenderContext)
  const source = block?.properties?.source?.[0]?.[0]
  const title = getPlainText(block?.properties?.title) || 'File'
  const size = getPlainText(block?.properties?.size)
  const isHostedFile = isNotionHostedAssetSource(source)
  const proxyHref = isHostedFile
    ? buildNotionFileProxyUrl({
        id: block?.id,
        source,
        notionHost: ctx?.notionHost || BLOG.NOTION_HOST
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

  if (!href) return null

  return (
    <div className={['notion-file', className].filter(Boolean).join(' ')}>
      <NotionLink
        className='notion-file-link'
        href={href}
        data-notion-file-fallback={proxyHref && fallbackHref ? fallbackHref : undefined}>
        <svg
          className='notion-file-icon'
          viewBox='0 0 30 30'
          aria-hidden='true'
          focusable='false'>
          <path d='M22,8v12c0,3.866-3.134,7-7,7s-7-3.134-7-7V8c0-2.762,2.238-5,5-5s5,2.238,5,5v12c0,1.657-1.343,3-3,3s-3-1.343-3-3V8h-2v12c0,2.762,2.238,5,5,5s5-2.238,5-5V8c0-3.866-3.134-7-7-7S6,4.134,6,8v12c0,4.971,4.029,9,9,9s9-4.029,9-9V8H22z' />
        </svg>
        <div className='notion-file-info'>
          <div className='notion-file-title'>{title}</div>
          {size && <div className='notion-file-size'>{size}</div>}
        </div>
        <span className='notion-file-action' aria-hidden='true'>
          <svg
            className='notion-file-action-icon'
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
          <span>下载</span>
        </span>
      </NotionLink>
    </div>
  )
}

function ServerNotionEmbed({ block }) {
  const ctx = useContext(ServerRenderContext)
  const source =
    ctx?.recordMap?.signed_urls?.[block?.id] ||
    block?.format?.display_source ||
    block?.properties?.source?.[0]?.[0]

  if (typeof source !== 'string' || !source || source.startsWith('attachment:')) {
    return null
  }

  const configuredHeight = Number(block?.format?.block_height)
  const height = Number.isFinite(configuredHeight) && configuredHeight > 0 ? configuredHeight : 480
  const title = block?.properties?.title?.[0]?.[0] || 'iframe embed'

  return (
    <figure className='notion-asset-wrapper notion-asset-wrapper-embed'>
      <div style={{ height, position: 'relative' }}>
        <iframe
          className='notion-asset-object-fit'
          src={source}
          title={title}
          frameBorder='0'
          loading='lazy'
          scrolling='auto'
          allowFullScreen
        />
      </div>
    </figure>
  )
}

const SERVER_RENDERER_COMPONENTS = {
  Code: ServerNotionCode,
  Embed: ServerNotionEmbed,
  Equation: ServerNotionEquation,
  File: ServerNotionFile,
  Image: ServerNotionImage,
  Link: NotionLink,
  Quote: ServerNotionQuote
}

/**
 * Ensure rendered article headings (`<h2>`..`<h6>`) never skip a heading level
 * downward relative to the page `<h1>` while preserving visual CSS classes
 * (`notion-h1`..`notion-h4`) and `data-id` attributes.
 */
export function normalizeHeadingHierarchy(html, initialLevel = 1) {
  if (typeof html !== 'string' || !/<h[2-6]\b/i.test(html)) return html

  let prevLevel = initialLevel
  const openStack = []

  return html.replace(/<(\/?)h([2-6])\b([^>]*)>/gi, (match, slash, rawLevel, attrs) => {
    const level = Number(rawLevel)
    if (!slash) {
      const normalized = Math.min(level, prevLevel + 1)
      prevLevel = normalized
      openStack.push(normalized)
      return `<h${normalized}${attrs}>`
    }
    const closingLevel = openStack.length > 0 ? openStack.pop() : level
    return `</h${closingLevel}>`
  })
}

/**
 * Fix invalid list structures produced by react-notion-x when a Notion list
 * item has indented non-list children (e.g. `<pre>` code blocks or `<div class="notion-text">`):
 * react-notion-x wraps those non-list children in a nested `<ol>`/`<ul>`, which
 * violates HTML/axe `list` rules because `<ol>`/`<ul>` may only contain `<li>`.
 */
export function normalizeInvalidListChildren(html) {
  if (typeof html !== 'string' || (!html.includes('<ol') && !html.includes('<ul'))) {
    return html
  }

  // Tokenize tags and text, then repair lists recursively from innermost to outermost.
  function repairRange(input) {
    let result = ''
    let i = 0

    while (i < input.length) {
      const lt = input.indexOf('<', i)
      if (lt === -1) {
        result += input.slice(i)
        break
      }
      if (lt > i) {
        result += input.slice(i, lt)
      }

      if (input.startsWith('<!--', lt)) {
        const endComment = input.indexOf('-->', lt + 4)
        if (endComment === -1) {
          result += input.slice(lt)
          break
        }
        result += input.slice(lt, endComment + 3)
        i = endComment + 3
        continue
      }

      const tagEnd = findHtmlTagEnd(input, lt)
      if (tagEnd === -1) {
        result += input.slice(lt)
        break
      }

      const openTag = input.slice(lt, tagEnd + 1)
      const tagMatch = /^<(ol|ul)\b[^>]*>$/i.exec(openTag)
      if (!tagMatch) {
        result += openTag
        i = tagEnd + 1
        continue
      }

      const listTag = tagMatch[1].toLowerCase()
      const closeInfo = findMatchingCloseTag(input, tagEnd + 1, listTag)
      if (!closeInfo) {
        result += openTag
        i = tagEnd + 1
        continue
      }

      const innerRaw = input.slice(tagEnd + 1, closeInfo.closeStart)
      const innerRepaired = repairRange(innerRaw)
      const directChildren = splitDirectChildren(innerRepaired)
      const elementChildren = directChildren.filter(child => child.isElement)
      const hasLi = elementChildren.some(child => child.tagName === 'li')
      const hasInvalidChild = elementChildren.some(
        child =>
          child.tagName !== 'li' &&
          child.tagName !== 'script' &&
          child.tagName !== 'template'
      )

      if (!hasInvalidChild) {
        result += `${openTag}${innerRepaired}</${listTag}>`
      } else if (!hasLi) {
        result += `<div class="notion-list-nested">${innerRepaired}</div>`
      } else {
        const rebuilt = []
        for (const child of directChildren) {
          if (!child.isElement) {
            if (child.raw.trim()) {
              rebuilt.push(`<li style="list-style:none">${child.raw}</li>`)
            } else {
              rebuilt.push(child.raw)
            }
          } else if (
            child.tagName === 'li' ||
            child.tagName === 'script' ||
            child.tagName === 'template'
          ) {
            rebuilt.push(child.raw)
          } else if (
            rebuilt.length > 0 &&
            rebuilt[rebuilt.length - 1].endsWith('</li>')
          ) {
            rebuilt[rebuilt.length - 1] =
              rebuilt[rebuilt.length - 1].slice(0, -5) + child.raw + '</li>'
          } else {
            rebuilt.push(`<li style="list-style:none">${child.raw}</li>`)
          }
        }
        result += `${openTag}${rebuilt.join('')}</${listTag}>`
      }

      i = closeInfo.closeEnd
    }

    return result
  }

  return repairRange(html)
}

function findHtmlTagEnd(html, startIndex) {
  let j = startIndex + 1
  let quote = null
  while (j < html.length) {
    const ch = html[j]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return j
    }
    j += 1
  }
  return -1
}

function findMatchingCloseTag(html, startIndex, targetTag) {
  let i = startIndex
  let depth = 1
  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) return null
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4)
      if (endComment === -1) return null
      i = endComment + 3
      continue
    }
    const gt = findHtmlTagEnd(html, lt)
    if (gt === -1) return null
    const rawTag = html.slice(lt + 1, gt).trim()
    const isClose = rawTag.startsWith('/')
    const isSelfClose = rawTag.endsWith('/')
    const tagName = (isClose ? rawTag.slice(1) : rawTag)
      .split(/[\s/>]/)[0]
      .toLowerCase()
    if (tagName === targetTag && !isSelfClose) {
      if (isClose) {
        depth -= 1
        if (depth === 0) {
          return { closeStart: lt, closeEnd: gt + 1 }
        }
      } else {
        depth += 1
      }
    }
    i = gt + 1
  }
  return null
}

function splitDirectChildren(html) {
  const children = []
  let i = 0
  let depth = 0
  let start = 0
  let currentTag = ''

  while (i < html.length) {
    if (html[i] === '<') {
      if (html.startsWith('<!--', i)) {
        const endComment = html.indexOf('-->', i + 4)
        if (endComment === -1) break
        if (depth === 0) {
          if (i > start) {
            children.push({ isElement: false, raw: html.slice(start, i) })
          }
          children.push({ isElement: false, raw: html.slice(i, endComment + 3) })
          start = endComment + 3
        }
        i = endComment + 3
        continue
      }

      const gt = findHtmlTagEnd(html, i)
      if (gt === -1) break
      const rawTag = html.slice(i + 1, gt).trim()
      const isClose = rawTag.startsWith('/')
      const isSelfClose = rawTag.endsWith('/')
      const tagName = (isClose ? rawTag.slice(1) : rawTag)
        .split(/[\s/>]/)[0]
        .toLowerCase()

      if (isClose) {
        depth -= 1
        if (depth === 0) {
          children.push({
            isElement: true,
            tagName: currentTag,
            raw: html.slice(start, gt + 1)
          })
          start = gt + 1
          currentTag = ''
        }
      } else if (isSelfClose || HTML_VOID_TAGS.has(tagName)) {
        if (depth === 0) {
          if (i > start) {
            children.push({ isElement: false, raw: html.slice(start, i) })
          }
          children.push({
            isElement: true,
            tagName,
            raw: html.slice(i, gt + 1)
          })
          start = gt + 1
        }
      } else {
        if (depth === 0) {
          if (i > start) {
            children.push({ isElement: false, raw: html.slice(start, i) })
          }
          start = i
          currentTag = tagName
        }
        depth += 1
      }
      i = gt + 1
    } else {
      i += 1
    }
  }

  if (start < html.length) {
    children.push({ isElement: false, raw: html.slice(start) })
  }
  return children
}

/**
 * Group offscreen top-level children inside `<article class="... notion-page ...">`
 * into `.notion-section-chunk` wrappers so Chromium evaluates `content-visibility: auto`
 * on ~40 chunk boxes instead of 1,500+ individual leaf blocks.
 */
export function chunkNotionArticleHtml(
  html,
  {
    minChildren = SECTION_CHUNK_MIN_CHILDREN,
    initialUnwrapped = SECTION_CHUNK_INITIAL_UNWRAPPED,
    chunkSize = SECTION_CHUNK_SIZE
  } = {}
) {
  if (typeof html !== 'string') return html

  const articleStart = html.indexOf('<article')
  if (articleStart === -1) return html

  const openEnd = html.indexOf('>', articleStart)
  if (openEnd === -1) return html

  const prefix = html.slice(0, articleStart)
  const openTag = html.slice(articleStart, openEnd + 1)
  if (!openTag.includes('notion-page')) return html

  let i = openEnd + 1
  let depth = 0
  let childStart = -1
  let articleCloseStart = -1
  const children = []

  while (i < html.length) {
    if (html[i] === '<') {
      if (html.startsWith('<!--', i)) {
        const commentEnd = html.indexOf('-->', i + 4)
        if (commentEnd === -1) return html
        i = commentEnd + 3
        continue
      }

      let j = i + 1
      let quote = null
      while (j < html.length) {
        const ch = html[j]
        if (quote) {
          if (ch === quote) quote = null
        } else if (ch === '"' || ch === "'") {
          quote = ch
        } else if (ch === '>') {
          break
        }
        j += 1
      }
      if (j >= html.length) return html

      const rawTag = html.slice(i + 1, j).trim()
      const isClose = rawTag.startsWith('/')
      const isSelfClose = rawTag.endsWith('/')
      const tagName = (isClose ? rawTag.slice(1) : rawTag)
        .split(/[\s/>]/)[0]
        .toLowerCase()

      if (isClose) {
        if (depth === 0 && tagName === 'article') {
          articleCloseStart = i
          break
        }
        depth -= 1
        if (depth < 0) return html
        if (depth === 0 && childStart !== -1) {
          children.push([childStart, j + 1])
          childStart = -1
        }
      } else if (isSelfClose || HTML_VOID_TAGS.has(tagName)) {
        if (depth === 0) {
          children.push([i, j + 1])
        }
      } else {
        if (depth === 0) childStart = i
        depth += 1
      }

      i = j + 1
    } else {
      i += 1
    }
  }

  if (
    articleCloseStart === -1 ||
    depth !== 0 ||
    children.length < minChildren ||
    children.length <= initialUnwrapped
  ) {
    return html
  }

  const parts = [prefix, openTag]
  let cursor = openEnd + 1
  for (let idx = 0; idx < initialUnwrapped; idx += 1) {
    const [, end] = children[idx]
    parts.push(html.slice(cursor, end))
    cursor = end
  }

  for (let idx = initialUnwrapped; idx < children.length; idx += chunkSize) {
    const endIdx = Math.min(idx + chunkSize - 1, children.length - 1)
    const [chunkStart] = children[idx]
    const [, chunkEnd] = children[endIdx]
    if (chunkStart > cursor) {
      parts.push(html.slice(cursor, chunkStart))
    }
    parts.push('<div class="notion-section-chunk">')
    parts.push(html.slice(chunkStart, chunkEnd))
    parts.push('</div>')
    cursor = chunkEnd
  }

  if (cursor < articleCloseStart) {
    parts.push(html.slice(cursor, articleCloseStart))
  }
  parts.push(html.slice(articleCloseStart))

  return parts.join('')
}

/**
 * Render a Notion article blockMap to pre-highlighted, pre-math-rendered,
 * compact static HTML on the server so clients never hydrate react-notion-x
 * or download 300KB+ blockMap JSON.
 */
export function renderNotionArticleHtml(
  post,
  {
    notionHost = BLOG.NOTION_HOST,
    imageCompressWidth = BLOG.IMAGE_COMPRESS_WIDTH || 1080,
    linkPages = [],
    siteTitle = ''
  } = {}
) {
  if (!post?.blockMap) return null

  const cleaned = proxyNotionVideoUrls(
    cleanBlocksForRender(post.blockMap),
    notionHost
  )
  if (!canRenderStaticNotionHtml(cleaned)) return null

  const blockEntries = Object.values(cleaned.block || {})
  const blockCount = blockEntries.length
  const isLongArticle = blockCount >= LONG_ARTICLE_BLOCK_THRESHOLD

  let hasCode = false
  let hasMermaid = false
  let hasEquation = false
  for (const entry of blockEntries) {
    const value = getNotionValue(entry)
    if (!value) continue
    if (value.type === 'code') {
      const lang = normalizePrismLanguage(value.properties?.language?.[0]?.[0])
      if (lang === 'mermaid') hasMermaid = true
      else hasCode = true
    } else if (value.type === 'equation' || hasInlineEquationFormatting(value)) {
      hasEquation = true
    }
  }

  const hasLeadingImage = hasImageInLeadingBlocks(cleaned, post.id, 8)
  const imageMeta = {
    ...collectContentImageMeta(cleaned, post.id),
    prioritizeFirst: !isLongArticle || hasLeadingImage
  }

  const pageUrlMap = buildInternalPageUrlMap(linkPages)
  const mapPageUrl = id => {
    const shortId = String(id || '').replace(/-/g, '').toLowerCase()
    return pageUrlMap.get(shortId) || `/${shortId}`
  }

  const ctx = {
    recordMap: cleaned,
    notionHost,
    imageCompressWidth,
    imageMeta,
    fallbackTitle: post.title
      ? `${post.title} 配图`
      : `${siteTitle || '文章'} 配图`,
    imageIndex: 0,
    firstImage: null,
    codeBlockIndex: 0,
    isLongArticle,
    hasCode,
    hasMermaid,
    hasEquation
  }

  const isCustomWorkerProxy =
    typeof notionHost === 'string' &&
    /^https?:\/\//i.test(notionHost) &&
    !/notion\.(?:so|site)$/i.test(new URL(notionHost).hostname)

  const mapArticleImageUrl = (rawUrl, block) => {
    if (!rawUrl) return ''
    // The custom Cloudflare Worker strictly rejects third-party URLs wrapped in
    // /image/<external> with 404 (e.g. bookmark favicons like github.com/favicon.ico).
    // Pass non-Notion external URLs directly so browsers load them cleanly without 404s.
    if (
      isCustomWorkerProxy &&
      /^https?:\/\//i.test(rawUrl) &&
      !isNotionHostedAssetSource(rawUrl) &&
      !rawUrl.startsWith(notionHost)
    ) {
      return rawUrl
    }
    return mapImgUrl(rawUrl, block)
  }

  const rawHtml = renderToStaticMarkup(
    <ServerRenderContext.Provider value={ctx}>
      <NotionRenderer
        recordMap={cleaned}
        mapPageUrl={mapPageUrl}
        mapImageUrl={mapArticleImageUrl}
        forceCustomImages
        components={SERVER_RENDERER_COMPONENTS}
      />
    </ServerRenderContext.Provider>
  )
  const normalizedHtml = normalizeInvalidListChildren(
    normalizeHeadingHierarchy(rawHtml)
  )
  const html = chunkNotionArticleHtml(normalizedHtml)

  return {
    html,
    meta: {
      blockCount,
      hasCode: ctx.hasCode,
      hasMermaid: ctx.hasMermaid,
      hasEquation: ctx.hasEquation,
      ...(ctx.firstImage ? { firstImage: ctx.firstImage } : {})
    }
  }
}

/**
 * Compile the sidebar announcement (`notice.blockMap`) into static HTML so
 * desktop visitors never download react-notion-x just to show a 2-line notice.
 */
export function compileStaticNoticeProps(props) {
  const notice = props?.notice
  if (!notice?.blockMap) return props

  try {
    const rendered = renderNotionArticleHtml(notice, {
      notionHost: siteConfig('NOTION_HOST', BLOG.NOTION_HOST, props.NOTION_CONFIG),
      imageCompressWidth: siteConfig(
        'IMAGE_COMPRESS_WIDTH',
        BLOG.IMAGE_COMPRESS_WIDTH,
        props.NOTION_CONFIG
      ),
      linkPages: [...(props.allNavPages || []), ...(props.allLinkPages || [])],
      siteTitle: props.siteInfo?.title || ''
    })

    if (!rendered?.html) return props

    props.notice = {
      ...notice,
      articleHtml: rendered.html,
      articleMeta: rendered.meta
    }
    delete props.notice.blockMap
  } catch (error) {
    console.warn('[StaticNotion] Notice fallback:', error?.message || error)
  }

  return props
}

/**
 * Compile an article page's blockMap into static HTML during getStaticProps so
 * the client skips shipping blockMap JSON and hydrating react-notion-x.
 */
export function compileStaticArticleProps(props) {
  compileStaticNoticeProps(props)
  const post = props?.post
  if (!post?.blockMap || post.password) return props

  try {
    const rendered = renderNotionArticleHtml(post, {
      notionHost: siteConfig('NOTION_HOST', BLOG.NOTION_HOST, props.NOTION_CONFIG),
      imageCompressWidth: siteConfig(
        'IMAGE_COMPRESS_WIDTH',
        BLOG.IMAGE_COMPRESS_WIDTH,
        props.NOTION_CONFIG
      ),
      linkPages: [...(props.allNavPages || []), ...(props.allLinkPages || [])],
      siteTitle: props.siteInfo?.title || ''
    })

    if (!rendered?.html) return props

    props.post = {
      ...post,
      articleHtml: rendered.html,
      articleMeta: rendered.meta
    }
    delete props.post.blockMap
    if (!props.notice?.blockMap) {
      delete props.allLinkPages
    }
  } catch (error) {
    console.warn('[StaticNotion] Falling back to client renderer:', error?.message || error)
  }

  return props
}
