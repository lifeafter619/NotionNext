import React from 'react'
import { render, fireEvent } from '@testing-library/react'

jest.mock('react-notion-x', () => ({
  Text: ({ value }) => (Array.isArray(value) ? value.map(s => s?.[0] || '').join('') : null),
  NotionRenderer: ({ recordMap, components }) => {
    const blocks = Object.values(recordMap?.block || {}).map(b => b?.value || b)
    const Code = components?.Code
    const Equation = components?.Equation
    return React.createElement(
      'article',
      { className: 'notion notion-page' },
      blocks.map(block => {
        if (!block) return null
        if (block.type === 'text') {
          return React.createElement(
            'div',
            { key: block.id, className: 'notion-text' },
            block.properties?.title?.[0]?.[0] || ''
          )
        }
        if (block.type === 'code' && Code) {
          return React.createElement(Code, { key: block.id, block })
        }
        if (block.type === 'equation' && Equation) {
          return React.createElement(Equation, { key: block.id, block, inline: false })
        }
        return null
      })
    )
  }
}))

import {
  canRenderStaticNotionHtml,
  chunkNotionArticleHtml,
  compileStaticArticleProps,
  normalizeHeadingHierarchy,
  normalizeInvalidListChildren,
  renderNotionArticleHtml
} from '@/lib/server/renderNotionArticleHtml'
import NotionLink, { isCrawlableNotionHref } from '@/components/NotionLink'
import NotionPage from '@/components/NotionPage'
import { ImageViewerProvider } from '@/lib/ImageViewerContext'

describe('Zero-hydration static Notion HTML engine', () => {
  const pageId = '12345678-1234-1234-1234-123456789abc'
  const baseBlockMap = {
    block: {
      [pageId]: {
        value: {
          id: pageId,
          type: 'page',
          content: ['text-1', 'code-1', 'eq-1']
        }
      },
      'text-1': {
        value: {
          id: 'text-1',
          type: 'text',
          parent_id: pageId,
          properties: {
            title: [['Hello static Notion']]
          }
        }
      },
      'code-1': {
        value: {
          id: 'code-1',
          type: 'code',
          parent_id: pageId,
          properties: {
            title: [['def solve():\n  return 42']],
            language: [['python']]
          }
        }
      },
      'eq-1': {
        value: {
          id: 'eq-1',
          type: 'equation',
          parent_id: pageId,
          properties: {
            title: [['E = mc^2']]
          }
        }
      }
    }
  }

  it('pre-highlights code with Prism and pre-renders KaTeX math on the server', () => {
    expect(canRenderStaticNotionHtml(baseBlockMap)).toBe(true)

    const result = renderNotionArticleHtml({
      id: pageId,
      title: 'Test Post',
      blockMap: baseBlockMap
    })

    expect(result).not.toBeNull()
    expect(result.html).toContain('Hello static Notion')
    expect(result.html).toContain('language-python')
    expect(result.html).toContain('token keyword')
    expect(result.html).toContain('class="katex"')
    expect(result.html).toContain('role="math"')
    expect(result.html).not.toContain('role="button"')
    expect(result.meta).toEqual({
      blockCount: 4,
      hasCode: true,
      hasMermaid: false,
      hasEquation: true
    })
  })

  it('falls back to client renderer when interactive collection views exist', () => {
    const dbBlockMap = {
      block: {
        [pageId]: {
          value: {
            id: pageId,
            type: 'page',
            content: ['cv-1']
          }
        },
        'cv-1': {
          value: {
            id: 'cv-1',
            type: 'collection_view',
            parent_id: pageId
          }
        }
      }
    }

    expect(canRenderStaticNotionHtml(dbBlockMap)).toBe(false)
  })

  it('strips post.blockMap in compileStaticArticleProps for public static articles', () => {
    const props = compileStaticArticleProps({
      post: {
        id: pageId,
        title: 'Compiled Post',
        blockMap: baseBlockMap
      },
      allNavPages: [],
      allLinkPages: [{ short_id: '1234', href: '/test' }],
      NOTION_CONFIG: {},
      siteInfo: { title: 'Test Blog' }
    })

    expect(props.post.blockMap).toBeUndefined()
    expect(props.post.articleHtml).toContain('Hello static Notion')
    expect(props.post.articleMeta.hasCode).toBe(true)
    expect(props.allLinkPages).toBeUndefined()
  })

  it('renders static HTML in NotionPage and handles delegated code copy', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const result = renderNotionArticleHtml({
      id: pageId,
      title: 'Copy Test',
      blockMap: baseBlockMap
    })

    const { container } = render(
      <ImageViewerProvider>
        <NotionPage
          post={{
            id: pageId,
            title: 'Copy Test',
            articleHtml: result.html,
            articleMeta: result.meta
          }}
        />
      </ImageViewerProvider>
    )

    expect(container.querySelector('#notion-article-body')).toBeInTheDocument()
    const copyBtn = container.querySelector('.notion-code-copy-button')
    expect(copyBtn).toBeInTheDocument()
    fireEvent.click(copyBtn)
    expect(writeText).toHaveBeenCalledWith('def solve():\n  return 42')
  })

  it('chunks offscreen top-level children in long articles while preserving structure', () => {
    const shortHtml =
      '<article class="notion notion-page"><div class="notion-text">Short</div></article>'
    expect(chunkNotionArticleHtml(shortHtml)).toBe(shortHtml)

    const blocks = [
      '<div class="notion-viewport"></div>',
      '<hr class="notion-hr"/>'
    ]
    for (let i = 0; i < 80; i += 1) {
      blocks.push(
        i % 10 === 0
          ? `<pre class="notion-code"><code class="language-js"><span class="token keyword">const</span> x = ${i}</code></pre>`
          : `<div class="notion-text" data-idx="${i}">Paragraph ${i}</div>`
      )
    }
    const preload = '<link rel="preload" as="image" href="/first-image.webp"/>'
    const longHtml = `${preload}<article class="notion notion-page">${blocks.join('')}</article>`
    const chunked = chunkNotionArticleHtml(longHtml, {
      minChildren: 20,
      initialUnwrapped: 10,
      chunkSize: 36
    })

    const chunkMatches = chunked.match(/<div class="notion-section-chunk">/g) || []
    expect(chunkMatches.length).toBe(2)
    expect(chunked.startsWith(`${preload}<article class="notion notion-page"><div class="notion-viewport"></div><hr class="notion-hr"/>`)).toBe(true)
    expect(chunked.endsWith('</article>')).toBe(true)

    const host = document.createElement('div')
    host.innerHTML = chunked
    const article = host.querySelector('article.notion-page')
    expect(article).not.toBeNull()
    const chunks = article.querySelectorAll(':scope > .notion-section-chunk')
    expect(chunks.length).toBe(2)
    chunks.forEach(chunk => {
      while (chunk.firstChild) article.insertBefore(chunk.firstChild, chunk)
      chunk.remove()
    })
    expect(article.children.length).toBe(82)
    expect(article.querySelector('[data-idx="79"]')?.textContent).toBe('Paragraph 79')
  })

  it('normalizes skipped heading levels sequentially while preserving Notion classes', () => {
    const raw =
      '<article class="notion notion-page"><h3 class="notion-h notion-h2" data-id="a">A</h3><h5 class="notion-h notion-h4" data-id="b">B</h5><h2 class="notion-h notion-h1" data-id="c">C</h2><h5 class="notion-h notion-h4" data-id="d">D</h5></article>'
    const normalized = normalizeHeadingHierarchy(raw)

    expect(normalized).toContain('<h2 class="notion-h notion-h2" data-id="a">A</h2>')
    expect(normalized).toContain('<h3 class="notion-h notion-h4" data-id="b">B</h3>')
    expect(normalized).toContain('<h2 class="notion-h notion-h1" data-id="c">C</h2>')
    expect(normalized).toContain('<h3 class="notion-h notion-h4" data-id="d">D</h3>')
  })

  it('repairs nested lists containing non-li children such as code blocks and text', () => {
    const raw =
      '<ol class="notion-list"><li>Item 1<ol class="notion-list" style="list-style-type:lower-alpha"><pre class="notion-code"><code>x</code></pre><div class="notion-text">Note</div></ol></li></ol>'
    const repaired = normalizeInvalidListChildren(raw)

    expect(repaired).toBe(
      '<ol class="notion-list"><li>Item 1<div class="notion-list-nested"><pre class="notion-code"><code>x</code></pre><div class="notion-text">Note</div></div></li></ol>'
    )
  })

  it('renders non-crawlable placeholder URLs as spans instead of anchors', () => {
    expect(
      isCrawlableNotionHref(
        'http://oa.qinghe.test@%3C%E5%AE%9E%E4%BE%8B%E5%9C%B0%E5%9D%80%3E/drop/%3CID%3E'
      )
    ).toBe(false)
    expect(isCrawlableNotionHref('https://619.pp.ua/about')).toBe(true)
    expect(isCrawlableNotionHref('#section-1')).toBe(true)

    const { container } = render(
      <NotionLink
        className='notion-link'
        href='http://oa.qinghe.test@%3C%E5%AE%9E%E4%BE%8B%E5%9C%B0%E5%9D%80%3E/drop/%3CID%3E'>
        placeholder
      </NotionLink>
    )
    expect(container.querySelector('a')).toBeNull()
    expect(container.querySelector('span.notion-link')?.textContent).toBe('placeholder')
  })
})
