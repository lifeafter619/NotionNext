/**
 * 将文章/页面 DOM 或静态 HTML 转换为干净、对 AI / LLM 友好的 Markdown，
 * 并提供主流国内外 AI 平台的跳转链接与提示词构建器（参考 Mintlify 上下文菜单）。
 */

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'BUTTON',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'IFRAME'
])

const SKIP_SELECTORS = [
  '.notion-code-copy-button',
  '.notion-code-copy-tooltip',
  '.notion-hash-link',
  '.notion-page-icon-inline',
  '[data-ai-ignore="true"]'
]

const MAX_CLIPBOARD_MARKDOWN_CHARS = 24000
const MAX_URL_PROMPT_CHARS = 1400

function normalizeInlineWhitespace(text) {
  return String(text || '').replace(/\s+/g, ' ')
}

function cleanBlockSpacing(markdown) {
  return String(markdown || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function shouldSkipElement(el) {
  if (!el || el.nodeType !== 1) return false
  if (SKIP_TAGS.has(el.tagName)) return true
  if (el.getAttribute?.('aria-hidden') === 'true' && !el.querySelector?.('code, pre')) {
    return true
  }
  if (typeof el.matches === 'function') {
    for (const selector of SKIP_SELECTORS) {
      if (el.matches(selector)) return true
    }
  }
  return false
}

function detectCodeLanguage(preEl, codeEl) {
  const candidates = [
    codeEl?.getAttribute?.('class') || '',
    preEl?.getAttribute?.('class') || '',
    preEl?.getAttribute?.('data-language') || '',
    codeEl?.getAttribute?.('data-language') || ''
  ]
  for (const raw of candidates) {
    const match = raw.match(/(?:^|\s)language-([a-z0-9+#._-]+)/i)
    if (match?.[1] && match[1].toLowerCase() !== 'none') {
      return match[1].toLowerCase()
    }
  }
  return ''
}

function extractCodeText(preEl) {
  const codeEl = preEl.querySelector?.('code') || preEl
  const clone = codeEl.cloneNode(true)
  clone
    .querySelectorAll?.(
      '.line-numbers-rows, .notion-code-copy-button, .notion-code-copy-tooltip, button'
    )
    .forEach(node => node.remove())
  return (clone.textContent || '').replace(/\n+$/, '')
}

function resolveAbsoluteUrl(href, baseUrl) {
  if (!href) return ''
  const trimmed = String(href).trim()
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('javascript:')) {
    return ''
  }
  try {
    return new URL(
      trimmed,
      baseUrl ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://example.com')
    ).toString()
  } catch {
    return trimmed
  }
}

function serializeTable(tableEl, baseUrl) {
  const rows = Array.from(tableEl.querySelectorAll('tr'))
  if (rows.length === 0) return ''

  const matrix = rows.map(row =>
    Array.from(row.querySelectorAll('th, td')).map(cell =>
      serializeChildren(cell, baseUrl)
        .replace(/\n+/g, ' ')
        .replace(/\|/g, '\\|')
        .trim()
    )
  )

  const colCount = Math.max(...matrix.map(r => r.length), 0)
  if (colCount === 0) return ''

  const padRow = row => {
    const padded = [...row]
    while (padded.length < colCount) padded.push('')
    return `| ${padded.join(' | ')} |`
  }

  const header = padRow(matrix[0])
  const separator = `| ${Array(colCount).fill('---').join(' | ')} |`
  const body = matrix.slice(1).map(padRow)

  return [header, separator, ...body].join('\n')
}

function serializeList(listEl, baseUrl, depth = 0) {
  const isOrdered = listEl.tagName === 'OL'
  const indent = '  '.repeat(depth)
  const items = Array.from(listEl.children).filter(el => el.tagName === 'LI')

  return items
    .map((li, idx) => {
      const checkbox = li.querySelector?.(':scope > input[type="checkbox"]')
      const prefix = checkbox
        ? `- [${checkbox.checked ? 'x' : ' '}] `
        : isOrdered
          ? `${idx + 1}. `
          : '- '

      const parts = []
      const nestedLists = []

      for (const child of Array.from(li.childNodes)) {
        if (
          child.nodeType === 1 &&
          (child.tagName === 'UL' || child.tagName === 'OL')
        ) {
          nestedLists.push(serializeList(child, baseUrl, depth + 1))
        } else {
          parts.push(serializeNode(child, baseUrl, depth))
        }
      }

      const mainText = cleanBlockSpacing(parts.join(''))
        .replace(/\n/g, `\n${indent}  `)
      const line = `${indent}${prefix}${mainText}`
      return nestedLists.length > 0
        ? `${line}\n${nestedLists.join('\n')}`
        : line
    })
    .filter(Boolean)
    .join('\n')
}

function serializeChildren(node, baseUrl, depth = 0) {
  return Array.from(node.childNodes || [])
    .map(child => serializeNode(child, baseUrl, depth))
    .join('')
}

function serializeNode(node, baseUrl, depth = 0) {
  if (!node) return ''
  if (node.nodeType === 3) {
    return normalizeInlineWhitespace(node.nodeValue || '')
  }
  if (node.nodeType !== 1) return ''
  if (shouldSkipElement(node)) return ''

  const tag = node.tagName

  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag.slice(1))
    const text = serializeChildren(node, baseUrl, depth).trim()
    return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : ''
  }

  if (tag === 'PRE') {
    const codeEl = node.querySelector?.('code')
    const lang = detectCodeLanguage(node, codeEl)
    const code = extractCodeText(node)
    return code ? `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n` : ''
  }

  if (tag === 'CODE') {
    const text = (node.textContent || '').trim()
    if (!text) return ''
    const fence = text.includes('`') ? '``' : '`'
    return `${fence}${text}${fence}`
  }

  if (tag === 'STRONG' || tag === 'B') {
    const text = serializeChildren(node, baseUrl, depth).trim()
    return text ? `**${text}**` : ''
  }

  if (tag === 'EM' || tag === 'I') {
    const text = serializeChildren(node, baseUrl, depth).trim()
    return text ? `*${text}*` : ''
  }

  if (tag === 'DEL' || tag === 'S') {
    const text = serializeChildren(node, baseUrl, depth).trim()
    return text ? `~~${text}~~` : ''
  }

  if (tag === 'A') {
    const text = serializeChildren(node, baseUrl, depth).trim()
    const href = resolveAbsoluteUrl(node.getAttribute('href'), baseUrl)
    if (!href) return text
    return text ? `[${text}](${href})` : href
  }

  if (tag === 'IMG') {
    const src = resolveAbsoluteUrl(
      node.getAttribute('data-src') || node.getAttribute('src'),
      baseUrl
    )
    if (!src || src.startsWith('data:')) return ''
    const alt = (node.getAttribute('alt') || '').trim().replace(/\]/g, '\\]')
    return `\n\n![${alt}](${src})\n\n`
  }

  if (tag === 'BR') {
    return '\n'
  }

  if (tag === 'HR') {
    return '\n\n---\n\n'
  }

  if (tag === 'BLOCKQUOTE' || node.classList?.contains('notion-callout')) {
    const inner = cleanBlockSpacing(serializeChildren(node, baseUrl, depth))
    if (!inner) return ''
    const quoted = inner
      .split('\n')
      .map(line => `> ${line}`)
      .join('\n')
    return `\n\n${quoted}\n\n`
  }

  if (tag === 'UL' || tag === 'OL') {
    const listText = serializeList(node, baseUrl, depth)
    return listText ? `\n\n${listText}\n\n` : ''
  }

  if (tag === 'TABLE') {
    const tableText = serializeTable(node, baseUrl)
    return tableText ? `\n\n${tableText}\n\n` : ''
  }

  if (tag === 'DETAILS') {
    const summaryEl = node.querySelector?.('summary')
    const summaryText = summaryEl
      ? serializeChildren(summaryEl, baseUrl, depth).trim()
      : ''
    const rest = Array.from(node.childNodes)
      .filter(child => child !== summaryEl)
      .map(child => serializeNode(child, baseUrl, depth))
      .join('')
    const body = cleanBlockSpacing(rest)
    const parts = [summaryText ? `**${summaryText}**` : '', body].filter(Boolean)
    return parts.length ? `\n\n${parts.join('\n\n')}\n\n` : ''
  }

  if (
    tag === 'P' ||
    tag === 'FIGCAPTION' ||
    node.classList?.contains('notion-text')
  ) {
    const text = serializeChildren(node, baseUrl, depth).trim()
    return text ? `\n\n${text}\n\n` : ''
  }

  return serializeChildren(node, baseUrl, depth)
}

/**
 * 构建文章/页面的 Markdown 头部元信息 + 正文
 */
export function buildArticleMarkdown({
  title,
  url,
  summary,
  category,
  tags,
  publishDay,
  lastEditedDay,
  bodyMarkdown
}) {
  const lines = []
  const safeTitle = String(title || '').trim()
  if (safeTitle) {
    lines.push(`# ${safeTitle}`, '')
  }

  const metaLines = []
  if (url) metaLines.push(`- URL: ${url}`)
  if (category) {
    const cat = Array.isArray(category) ? category.filter(Boolean).join(', ') : category
    if (cat) metaLines.push(`- Category: ${cat}`)
  }
  if (Array.isArray(tags) && tags.length > 0) {
    metaLines.push(`- Tags: ${tags.filter(Boolean).join(', ')}`)
  }
  if (publishDay) metaLines.push(`- Published: ${publishDay}`)
  if (lastEditedDay && lastEditedDay !== publishDay) {
    metaLines.push(`- Updated: ${lastEditedDay}`)
  }

  if (metaLines.length > 0) {
    lines.push(...metaLines, '')
  }

  const safeSummary = String(summary || '').trim()
  if (safeSummary) {
    lines.push(`> ${safeSummary}`, '')
  }

  const body = cleanBlockSpacing(bodyMarkdown)
  if (body) {
    lines.push(body)
  }

  return `${lines.join('\n').trim()}\n`
}

/**
 * 从当前页面的文章 DOM（#notion-article）提取干净的 Markdown。
 */
export function extractArticleMarkdownFromDom({
  post,
  pageUrl,
  containerId = 'notion-article'
} = {}) {
  const url =
    pageUrl ||
    (typeof window !== 'undefined' ? window.location.href.split('#')[0] : '')

  let bodyMarkdown = ''
  if (typeof document !== 'undefined') {
    const container =
      document.getElementById(containerId) ||
      document.querySelector('article') ||
      document.querySelector('main')
    if (container) {
      bodyMarkdown = cleanBlockSpacing(serializeNode(container, url))
    }
  }

  const title = Array.isArray(post?.title)
    ? post.title.filter(Boolean).join(' ')
    : post?.title || (typeof document !== 'undefined' ? document.title : '')

  return buildArticleMarkdown({
    title,
    url,
    summary: post?.summary,
    category: post?.category,
    tags: Array.isArray(post?.tags)
      ? post.tags
      : Array.isArray(post?.tagItems)
        ? post.tagItems.map(t => t?.name).filter(Boolean)
        : [],
    publishDay: post?.publishDay,
    lastEditedDay: post?.lastEditedDay,
    bodyMarkdown
  })
}

/**
 * 服务端静态 HTML -> Markdown 轻量转换器（不依赖 jsdom，供 /api/post/markdown 使用）
 * 支持代码块、标题、表格、有序/无序/任务列表、折叠块（details）、引用、删除线、链接与图片。
 */
export function htmlToMarkdownLite(html) {
  if (!html || typeof html !== 'string') return ''
  let text = html

  // 先提取代码块占位，避免后续行内/块级正则破坏代码内容
  const codeBlocks = []
  text = text.replace(
    /<div class="notion-code-copy-[^"]*"[\s\S]*?<\/div>/gi,
    ''
  )
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '')
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '')
  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, '')

  text = text.replace(
    /<pre([^>]*)>\s*<code([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_, preAttrs, codeAttrs, code) => {
      const combinedAttrs = `${codeAttrs || ''} ${preAttrs || ''}`
      const langMatch =
        combinedAttrs.match(/language-([a-z0-9+#._-]+)/i) ||
        combinedAttrs.match(/data-language="([^"]+)"/i)
      const lang = (langMatch?.[1] || '').toLowerCase()
      const cleaned = decodeHtmlEntities(code.replace(/<[^>]+>/g, '')).trimEnd()
      const token = `\u0000CODEBLOCK_${codeBlocks.length}\u0000`
      codeBlocks.push(
        `\n\n\`\`\`${lang === 'none' ? '' : lang}\n${cleaned}\n\`\`\`\n\n`
      )
      return token
    }
  )

  // 折叠块（details / summary）
  text = text.replace(
    /<details[^>]*>([\s\S]*?)<\/details>/gi,
    (_, inner) => {
      let summaryText = ''
      const body = inner.replace(
        /<summary[^>]*>([\s\S]*?)<\/summary>/i,
        (__, summaryInner) => {
          summaryText = stripTags(summaryInner).trim()
          return ''
        }
      )
      const heading = summaryText ? `**${summaryText}**\n\n` : ''
      return `\n\n${heading}${body}\n\n`
    }
  )

  // 表格转换
  text = text.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => {
    const rowMatches = [...tableInner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    if (rowMatches.length === 0) return ''
    const matrix = rowMatches
      .map(match =>
        [...match[1].matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map(
          cell =>
            convertInlineHtml(cell[1])
              .replace(/\n+/g, ' ')
              .replace(/\|/g, '\\|')
              .trim()
        )
      )
      .filter(row => row.length > 0)

    const colCount = Math.max(...matrix.map(r => r.length), 0)
    if (colCount === 0) return ''

    const padRow = row => {
      const padded = [...row]
      while (padded.length < colCount) padded.push('')
      return `| ${padded.join(' | ')} |`
    }
    const header = padRow(matrix[0])
    const separator = `| ${Array(colCount).fill('---').join(' | ')} |`
    const body = matrix.slice(1).map(padRow)
    return `\n\n${[header, separator, ...body].join('\n')}\n\n`
  })

  // 标题
  for (let level = 1; level <= 6; level += 1) {
    const regex = new RegExp(`<h${level}[^>]*>([\\s\\S]*?)<\\/h${level}>`, 'gi')
    text = text.replace(regex, (_, inner) => {
      const heading = stripTags(inner).trim()
      return heading ? `\n\n${'#'.repeat(level)} ${heading}\n\n` : ''
    })
  }

  // 有序列表（保留序号）
  text = text.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, listInner) => {
    let index = 0
    const items = listInner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, itemInner) => {
      index += 1
      const val = convertInlineHtml(itemInner).trim()
      return val ? `\n${index}. ${val}` : ''
    })
    return `\n\n${items.trim()}\n\n`
  })

  // 引用、无序/任务列表、分割线、段落、换行
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const val = cleanBlockSpacing(convertInlineHtml(inner))
    return val
      ? `\n\n${val.split('\n').map(l => `> ${l}`).join('\n')}\n\n`
      : ''
  })
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    const checkboxMatch = inner.match(/<input[^>]*type=["']checkbox["'][^>]*>/i)
    const checked = checkboxMatch ? /\bchecked\b/i.test(checkboxMatch[0]) : false
    const cleanedInner = checkboxMatch
      ? inner.replace(checkboxMatch[0], '')
      : inner
    const val = convertInlineHtml(cleanedInner).trim()
    if (!val) return ''
    return checkboxMatch
      ? `\n- [${checked ? 'x' : ' '}] ${val}`
      : `\n- ${val}`
  })

  text = convertInlineHtml(text)
  text = text.replace(/<hr[^>]*\/?>/gi, '\n\n---\n\n')
  text = text.replace(/<br[^>]*\/?>/gi, '\n')
  text = text.replace(/<\/(p|div|section|article|tr|figure|figcaption|ul|ol)>/gi, '\n\n')

  text = decodeHtmlEntities(text.replace(/<[^>]+>/g, ''))
  text = text.replace(/\u0000CODEBLOCK_(\d+)\u0000/g, (_, idx) => codeBlocks[Number(idx)] || '')

  return cleanBlockSpacing(text)
}

function convertInlineHtml(html) {
  let text = String(html || '')
  // 图片与链接
  text = text.replace(
    /<img[^>]*?alt="([^"]*)"[^>]*?src="([^"]*)"[^>]*>/gi,
    (_, alt, src) => `\n\n![${decodeHtmlEntities(alt)}](${src})\n\n`
  )
  text = text.replace(
    /<img[^>]*?src="([^"]*)"[^>]*?alt="([^"]*)"[^>]*>/gi,
    (_, src, alt) => `\n\n![${decodeHtmlEntities(alt)}](${src})\n\n`
  )
  text = text.replace(
    /<a[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_, href, inner) => {
      const label = stripTags(inner).trim()
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) {
        return label
      }
      return label ? `[${label}](${href})` : href
    }
  )
  // 行内代码与样式
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => {
    const code = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim()
    if (!code) return ''
    const fence = code.includes('`') ? '``' : '`'
    return `${fence}${code}${fence}`
  })
  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => {
    const val = stripTags(inner).trim()
    return val ? `**${val}**` : ''
  })
  text = text.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => {
    const val = stripTags(inner).trim()
    return val ? `*${val}*` : ''
  })
  text = text.replace(/<(del|s)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => {
    const val = stripTags(inner).trim()
    return val ? `~~${val}~~` : ''
  })
  return text
}

function stripTags(value) {
  return decodeHtmlEntities(String(value || '').replace(/<[^>]+>/g, ''))
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
}

/**
 * 构建带提示词的 AI 提问文本
 */
export function buildAiPrompt({ title, url, markdownUrl, markdown, includeContent = false }) {
  const safeTitle = String(title || '这篇文章').trim()
  const refUrl = markdownUrl || url || ''
  const header = refUrl
    ? `请阅读并分析这篇技术文章《${safeTitle}》（原文链接：${refUrl}），帮我提炼核心观点与关键细节，并准备好回答我接下来的问题。`
    : `请阅读并分析这篇文章《${safeTitle}》，帮我提炼核心观点与关键细节，并准备好回答我接下来的问题。`

  if (!includeContent || !markdown) {
    return header.slice(0, MAX_URL_PROMPT_CHARS)
  }

  const trimmedMarkdown =
    markdown.length > MAX_CLIPBOARD_MARKDOWN_CHARS
      ? `${markdown.slice(0, MAX_CLIPBOARD_MARKDOWN_CHARS)}\n\n...(正文已截断)`
      : markdown

  return `${header}\n\n---\n\n${trimmedMarkdown}`
}

/**
 * 主流国内外 AI 平台配置
 * - copyMarkdownFirst: true 表示同时将“提示词 + Markdown 正文”复制到剪贴板，
 *   确保在不支持 URL 自动填充或无法抓取外链的国内平台也能一键粘贴提问。
 */
export const AI_PLATFORMS = [
  {
    id: 'doubao',
    name: '豆包',
    description: '在豆包中打开并粘贴正文提问',
    group: 'cn',
    copyMarkdownFirst: true,
    buildUrl: prompt =>
      `https://www.doubao.com/chat/?q=${encodeURIComponent(prompt)}`
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    description: '在 DeepSeek 中打开并粘贴正文提问',
    group: 'cn',
    copyMarkdownFirst: true,
    buildUrl: prompt =>
      `https://chat.deepseek.com/?q=${encodeURIComponent(prompt)}`
  },
  {
    id: 'kimi',
    name: 'Kimi',
    description: '在 Kimi 中打开并粘贴正文提问',
    group: 'cn',
    copyMarkdownFirst: true,
    buildUrl: prompt =>
      `https://kimi.moonshot.cn/?q=${encodeURIComponent(prompt)}`
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    description: '在 ChatGPT 中带提示词直接提问',
    group: 'global',
    copyMarkdownFirst: false,
    buildUrl: prompt => `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`
  },
  {
    id: 'claude',
    name: 'Claude',
    description: '在 Claude 中带提示词直接提问',
    group: 'global',
    copyMarkdownFirst: false,
    buildUrl: prompt =>
      `https://claude.ai/new?q=${encodeURIComponent(prompt)}`
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    description: '在 Perplexity 中结合联网搜索提问',
    group: 'global',
    copyMarkdownFirst: false,
    buildUrl: prompt =>
      `https://www.perplexity.ai/search/new?q=${encodeURIComponent(prompt)}`
  }
]
