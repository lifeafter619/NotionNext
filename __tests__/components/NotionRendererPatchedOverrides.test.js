/** @jest-environment node */

import { execFileSync } from 'child_process'

const renderFileOverrideScript = `
  import React from 'react'
  import { renderToStaticMarkup } from 'react-dom/server'
  import { NotionRenderer } from 'react-notion-x'

  const pageId = '00000000000000000000000000000001'
  const fileId = '00000000000000000000000000000002'
  const record = value => ({ value })
  const recordMap = {
    block: {
      [pageId]: record({
        id: pageId,
        type: 'page',
        parent_id: 'root',
        content: [fileId],
        properties: { title: [['Page']] },
        format: {}
      }),
      [fileId]: record({
        id: fileId,
        type: 'file',
        parent_id: pageId,
        properties: {
          title: [['private.pdf']],
          source: [['https://files.example/private.pdf']]
        }
      })
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    signed_urls: {}
  }
  const FileOverride = () => React.createElement('output', null, 'custom-file')
  process.stdout.write(
    renderToStaticMarkup(
      React.createElement(NotionRenderer, {
        recordMap,
        rootPageId: pageId,
        components: { File: FileOverride }
      })
    )
  )
`

const renderNestedListScript = `
  import React from 'react'
  import { renderToStaticMarkup } from 'react-dom/server'
  import { NotionRenderer } from 'react-notion-x'

  const ids = ['00000000000000000000000000000001', '00000000000000000000000000000002', '00000000000000000000000000000003']
  const record = value => ({ value })
  const [pageId, listId, nestedListId] = ids
  const recordMap = {
    block: {
      [pageId]: record({ id: pageId, type: 'page', parent_id: 'root', content: [listId], properties: { title: [['Page']] }, format: {} }),
      [listId]: record({ id: listId, type: 'bulleted_list', parent_id: pageId, content: [nestedListId], properties: { title: [['Parent item']] }, format: {} }),
      [nestedListId]: record({ id: nestedListId, type: 'bulleted_list', parent_id: listId, properties: { title: [['Child item']] }, format: {} })
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    signed_urls: {}
  }
  process.stdout.write(
    renderToStaticMarkup(React.createElement(NotionRenderer, { recordMap, rootPageId: pageId }))
  )
`

const renderHeadingIndentScript = `
  import React from 'react'
  import { renderToStaticMarkup } from 'react-dom/server'
  import { NotionRenderer } from 'react-notion-x'

  const ids = ['00000000000000000000000000000011', '00000000000000000000000000000012', '00000000000000000000000000000013', '00000000000000000000000000000014']
  const [pageId, h1Id, h2Id, h3Id] = ids
  const record = value => ({ value })
  const heading = (id, type, title) => record({ id, type, parent_id: pageId, properties: { title: [[title]] } })
  const recordMap = {
    block: {
      [pageId]: record({ id: pageId, type: 'page', parent_id: 'root', content: [h1Id, h2Id, h3Id, h2Id], properties: { title: [['Page']] }, format: {} }),
      [h1Id]: heading(h1Id, 'header', 'First'),
      [h2Id]: heading(h2Id, 'sub_header', 'Second'),
      [h3Id]: heading(h3Id, 'sub_sub_header', 'Third')
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    signed_urls: {}
  }
  process.stdout.write(renderToStaticMarkup(React.createElement(NotionRenderer, { recordMap, rootPageId: pageId })))
`

const renderPageAsideScript = `
  import React from 'react'
  import { renderToStaticMarkup } from 'react-dom/server'
  import { NotionRenderer } from 'react-notion-x'

  const pageId = '00000000000000000000000000000021'
  const headingId = '00000000000000000000000000000022'
  const record = value => ({ value })
  const recordMap = {
    block: {
      [pageId]: record({ id: pageId, type: 'page', parent_id: 'root', content: [headingId], properties: { title: [['Page']] }, format: {} }),
      [headingId]: record({ id: headingId, type: 'header', parent_id: pageId, properties: { title: [['Section']] } })
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    signed_urls: {}
  }
  process.stdout.write(renderToStaticMarkup(React.createElement(NotionRenderer, {
    recordMap,
    rootPageId: pageId,
    fullPage: true,
    showTableOfContents: true,
    minTableOfContentsItems: 1
  })))
`

describe('patched Notion renderer behavior', () => {
  it('uses the configured file renderer for downloads', () => {
    const markup = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', renderFileOverrideScript],
      { encoding: 'utf8' }
    )

    expect(markup).toContain('custom-file')
    expect(markup).not.toContain('https://files.example/private.pdf')
  })

  it('uses an article landmark for standalone page content', () => {
    const markup = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', renderFileOverrideScript],
      { encoding: 'utf8' }
    )

    expect(markup).toMatch(/<article class="notion /)
    expect(markup).not.toMatch(/<main class="notion /)
  })

  it('nests a child list inside its parent list item', () => {
    const markup = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', renderNestedListScript],
      { encoding: 'utf8' }
    )

    expect(markup).toMatch(/<li>Parent item<ul[^>]*><li>Child item<\/li><\/ul><\/li>/)
  })

  it('preserves heading indentation while reusing one page table of contents', () => {
    const markup = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', renderHeadingIndentScript],
      { encoding: 'utf8' }
    )

    expect(markup).toContain('notion-h-indent-0')
    expect(markup).toContain('notion-h-indent-1')
    expect(markup).toContain('notion-h-indent-2')
  })

  it('keeps the full-page table of contents after moving its state to the aside', () => {
    const markup = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', renderPageAsideScript],
      { encoding: 'utf8' }
    )

    expect(markup).toContain('class="notion-aside"')
    expect(markup).toContain('class="notion-table-of-contents"')
    expect(markup).toContain('Section')
  })

  it('returns an empty id when notion-utils receives an absent UUID', () => {
    const result = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        "const { uuidToId } = await import('notion-utils'); process.stdout.write(uuidToId(undefined))"
      ],
      { encoding: 'utf8' }
    )

    expect(result).toBe('')
  })
})
