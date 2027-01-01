import {
  cleanBlocksForRender,
  DeferredCode,
  isLongArticleBlockMap,
  scheduleDeferredEquationRender
} from '@/components/NotionPage'
import { compactBlockMapForClient } from '@/lib/db/notion/cleanBlockMapForClient'
import { render } from '@testing-library/react'

jest.mock('react-notion-x', () => ({
  NotionRenderer: jest.fn(() => null)
}))

describe('cleanBlocksForRender', () => {
  it('removes unrenderable collection view blocks and parent references', () => {
    const blockMap = {
      block: {
        page: {
          value: {
            id: 'page',
            type: 'page',
            content: ['bad_collection', 'text']
          }
        },
        bad_collection: {
          value: {
            id: 'bad_collection',
            type: 'collection_view',
            view_ids: ['missing_view']
          }
        },
        text: {
          value: {
            id: 'text',
            type: 'text'
          }
        }
      },
      collection: {},
      collection_view: {},
      collection_query: {}
    }

    const cleaned = cleanBlocksForRender(blockMap)

    expect(cleaned.block.bad_collection).toBeUndefined()
    expect(cleaned.block.page.value.content).toEqual(['text'])
  })

  it('keeps collection view blocks when a later view is renderable', () => {
    const blockMap = {
      block: {
        page: {
          value: {
            id: 'page',
            type: 'page',
            content: ['collection']
          }
        },
        collection: {
          value: {
            id: 'collection',
            type: 'collection_view',
            view_ids: ['missing_view', 'valid_view'],
            collection_id: 'collection1'
          }
        }
      },
      collection: {
        collection1: {
          value: {
            id: 'collection1',
            schema: {}
          }
        }
      },
      collection_view: {
        valid_view: {
          value: {
            id: 'valid_view',
            type: 'table',
            format: {
              collection_pointer: {
                id: 'collection1'
              }
            }
          }
        }
      },
      collection_query: {
        collection1: {
          valid_view: {
            collection_group_results: {
              blockIds: []
            }
          }
        }
      }
    }

    const cleaned = cleanBlocksForRender(blockMap)

    expect(cleaned.block.collection).toBeDefined()
    expect(cleaned.block.collection.value.view_ids).toEqual([
      'valid_view',
      'missing_view'
    ])
    expect(cleaned.block.page.value.content).toEqual(['collection'])
  })

  it('restores compact block maps before filtering render blocks', () => {
    const blockMap = {
      block: {
        page: {
          value: {
            id: 'page',
            type: 'page',
            content: ['text']
          }
        },
        text: {
          value: {
            id: 'text',
            type: 'text',
            parent_id: 'page',
            properties: {
              title: [['Body']]
            }
          }
        }
      }
    }

    const compact = compactBlockMapForClient(blockMap)
    expect(compact.__compact_render_safe).toBe(true)
    const cleaned = cleanBlocksForRender(compact)

    expect(cleaned.__compact_block_ids).toBeUndefined()
    expect(cleaned.block.page.value.id).toBe('page')
    expect(cleaned.block.page.value.content).toEqual(['text'])
    expect(cleaned.block.text.value.id).toBe('text')
    expect(cleaned.block.text.value.parent_id).toBe('page')
  })

  it('keeps cleanup enabled when compacted content points to a missing block', () => {
    const compact = compactBlockMapForClient({
      block: {
        page: {
          value: { id: 'page', type: 'page', content: ['missing'] }
        }
      }
    })

    expect(compact.__compact_render_safe).toBe(false)
    expect(cleanBlocksForRender(compact).block.page.value.content).toEqual([])
  })

  it('keeps unchanged block entries and only copies parents that need filtering', () => {
    const page = {
      value: { id: 'page', type: 'page', content: ['text', 'missing'] }
    }
    const text = { value: { id: 'text', type: 'text' } }
    const blockMap = { block: { page, text } }

    const cleaned = cleanBlocksForRender(blockMap)

    expect(cleaned.block.page).not.toBe(page)
    expect(cleaned.block.page.value.content).toEqual(['text'])
    expect(cleaned.block.text).toBe(text)
    expect(page.value.content).toEqual(['text', 'missing'])
  })
})

describe('long article detection', () => {
  it('defers medium-long articles before they become huge on mobile', () => {
    const block = Object.fromEntries(
      Array.from({ length: 300 }, (_, index) => [String(index), { value: {} }])
    )

    expect(isLongArticleBlockMap({ block })).toBe(true)
  })

  it('marks large block maps for lightweight rendering', () => {
    const block = Object.fromEntries(
      Array.from({ length: 1000 }, (_, index) => [String(index), { value: {} }])
    )

    expect(isLongArticleBlockMap({ block })).toBe(true)
  })

  it('keeps regular pages on the normal rendering path', () => {
    expect(isLongArticleBlockMap({ block: { page: { value: {} } } })).toBe(
      false
    )
  })

  it('uses the compact block count without enumerating the block map', () => {
    const compactIds = Array.from({ length: 1000 }, (_, index) => `id-${index}`)

    expect(
      isLongArticleBlockMap({ block: {}, __compact_block_ids: compactIds })
    ).toBe(true)
  })
})

describe('deferred equation scheduling', () => {
  it('mounts no more than one equation per idle callback', () => {
    const originalRequestIdleCallback = window.requestIdleCallback
    const frames = []
    window.requestIdleCallback = callback => {
      frames.push(callback)
      return frames.length
    }

    const first = jest.fn()
    const second = jest.fn()
    const third = jest.fn()
    scheduleDeferredEquationRender(first)
    scheduleDeferredEquationRender(second)
    scheduleDeferredEquationRender(third)

    expect(first).not.toHaveBeenCalled()
    frames.shift()()
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
    expect(third).not.toHaveBeenCalled()

    frames.shift()()
    expect(second).toHaveBeenCalledTimes(1)
    expect(third).not.toHaveBeenCalled()

    frames.shift()()
    expect(third).toHaveBeenCalledTimes(1)
    window.requestIdleCallback = originalRequestIdleCallback
  })
})

describe('deferred code rendering', () => {
  it('keeps long-article code blocks as placeholders before intersection', () => {
    const originalIntersectionObserver = window.IntersectionObserver
    const observe = jest.fn()
    window.IntersectionObserver = jest.fn(() => ({
      observe,
      disconnect: jest.fn()
    }))

    try {
      const { container } = render(
        <DeferredCode block={{ properties: { title: [['line 1\nline 2']] } }} />
      )

      expect(container.querySelector('pre')).toHaveAttribute(
        'aria-busy',
        'true'
      )
      expect(observe).toHaveBeenCalledTimes(1)
    } finally {
      window.IntersectionObserver = originalIntersectionObserver
    }
  })
})
