/** @jest-environment node */
const mockGetObject = jest.fn()
const mockGetObjects = jest.fn()
const mockSaveObject = jest.fn()
const mockDeleteObjects = jest.fn()
const mockBrowseObjects = jest.fn()
const mockReplaceAllWait = jest.fn()
const mockReplaceAllObjects = jest.fn(() => ({
  wait: mockReplaceAllWait
}))
const mockClearObjectsWait = jest.fn()
const mockClearObjects = jest.fn(() => ({
  wait: mockClearObjectsWait
}))
const mockSaveObjectsWait = jest.fn()
const mockSaveObjects = jest.fn(() => ({
  wait: mockSaveObjectsWait
}))

jest.mock('@/blog.config', () => ({
  __esModule: true,
  default: {
    ALGOLIA_APP_ID: 'test-app',
    ALGOLIA_ADMIN_APP_KEY: 'test-admin-key',
    ALGOLIA_INDEX: 'test-index',
    NOTION_PAGE_ID: 'single-database-id'
  }
}))
jest.mock('algoliasearch', () =>
  jest.fn(() => ({
    initIndex: jest.fn(() => ({
      getObject: (...args) => mockGetObject(...args),
      getObjects: (...args) => mockGetObjects(...args),
      saveObject: (...args) => mockSaveObject(...args),
      deleteObjects: (...args) => mockDeleteObjects(...args),
      browseObjects: (...args) => mockBrowseObjects(...args),
      replaceAllObjects: (...args) => mockReplaceAllObjects(...args),
      clearObjects: (...args) => mockClearObjects(...args),
      saveObjects: (...args) => mockSaveObjects(...args)
    }))
  }))
)
jest.mock('@/lib/db/notion/getPageContentText', () => ({
  getPageContentText: jest.fn(() => 'body text')
}))

import mockBlogConfig from '@/blog.config'
import {
  checkDataFromAlgolia,
  generateAlgoliaSearch,
  isIndexableAlgoliaPost,
  overwriteAlgoliaSearch,
  uploadDataToAlgolia
} from '@/lib/plugins/algolia'

const makePublishedPost = (id, overrides = {}) => ({
  id,
  title: `Post ${id}`,
  slug: `post-${id}`,
  status: 'Published',
  type: 'Post',
  lastEditedDate: '2026-12-01T00:00:00.000Z',
  blockMap: { block: {} },
  ...overrides
})

const makeWaitable = result => ({
  wait: jest.fn().mockResolvedValue(result)
})

beforeEach(() => {
  jest.clearAllMocks()
  mockReplaceAllWait.mockReset()
  mockClearObjectsWait.mockReset()
  mockSaveObjectsWait.mockReset()
  Object.assign(mockBlogConfig, {
    ALGOLIA_APP_ID: 'test-app',
    ALGOLIA_ADMIN_APP_KEY: 'test-admin-key',
    ALGOLIA_INDEX: 'test-index',
    NOTION_PAGE_ID: 'single-database-id'
  })
  mockGetObject.mockRejectedValue(new Error('not found'))
  mockGetObjects.mockResolvedValue({ results: [] })
  mockSaveObject.mockImplementation(record =>
    makeWaitable({ objectID: record.objectID })
  )
  mockDeleteObjects.mockImplementation(ids => makeWaitable({ objectIDs: ids }))
  mockBrowseObjects.mockResolvedValue(undefined)
})

describe('isIndexableAlgoliaPost', () => {
  test('accepts published Post and Page entries without password', () => {
    expect(isIndexableAlgoliaPost(makePublishedPost('p1'))).toBe(true)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('pg1', { type: 'Page' }))
    ).toBe(true)
  })

  test('rejects EmptyData oops placeholder, passworded, non-Published, and non-content types', () => {
    expect(isIndexableAlgoliaPost(null)).toBe(false)
    expect(isIndexableAlgoliaPost(makePublishedPost('1'))).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { slug: 'oops' }))
    ).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { password: 'secret' }))
    ).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { status: 'Invisible' }))
    ).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { status: 'Draft' }))
    ).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { type: 'Menu' }))
    ).toBe(false)
    expect(
      isIndexableAlgoliaPost(makePublishedPost('x', { type: 'Config' }))
    ).toBe(false)
  })
})

describe('uploadDataToAlgolia & generateAlgoliaSearch', () => {
  test('skips Invisible, Draft, encrypted and Menu records', async () => {
    await generateAlgoliaSearch({
      allPages: [
        makePublishedPost('keep-1'),
        makePublishedPost('inv-1', { status: 'Invisible' }),
        makePublishedPost('draft-1', { status: 'Draft' }),
        makePublishedPost('lock-1', { password: 'hash' }),
        makePublishedPost('menu-1', { type: 'Menu' })
      ]
    })

    expect(mockSaveObject).toHaveBeenCalledTimes(1)
    expect(mockSaveObject.mock.calls[0][0].objectID).toBe('keep-1')
  })

  test('skips safely when Algolia config is missing', async () => {
    mockBlogConfig.ALGOLIA_ADMIN_APP_KEY = null
    const res = await uploadDataToAlgolia(makePublishedPost('keep-1'))
    expect(res).toBeNull()
    expect(mockSaveObject).not.toHaveBeenCalled()
  })
})

describe('checkDataFromAlgolia', () => {
  test('skips safely when Algolia config is incomplete', async () => {
    mockBlogConfig.ALGOLIA_ADMIN_APP_KEY = ''
    const res = await checkDataFromAlgolia({
      allPages: [makePublishedPost('a')]
    })
    expect(res).toEqual({
      skipped: true,
      reason: 'missing-config',
      deletedIds: []
    })
    expect(mockBrowseObjects).not.toHaveBeenCalled()
    expect(mockDeleteObjects).not.toHaveBeenCalled()
  })

  test('aborts pruning on empty allPages or EmptyData oops fallback', async () => {
    const emptyRes = await checkDataFromAlgolia({ allPages: [] })
    expect(emptyRes).toEqual({
      skipped: true,
      reason: 'empty-or-invalid-source',
      deletedIds: []
    })

    const oopsRes = await checkDataFromAlgolia({
      allPages: [{ id: 1, slug: 'oops', status: 'Published', type: 'Post' }]
    })
    expect(oopsRes).toEqual({
      skipped: true,
      reason: 'empty-or-invalid-source',
      deletedIds: []
    })
    expect(mockBrowseObjects).not.toHaveBeenCalled()
    expect(mockDeleteObjects).not.toHaveBeenCalled()
  })

  test('deletes removed, Draft, and Invisible records by diffing browseObjects', async () => {
    mockBrowseObjects.mockImplementation(({ batch }) => {
      batch([
        { objectID: 'pub-1' },
        { objectID: 'pub-2' },
        { objectID: 'deleted-old-1' },
        { objectID: 'inv-1' },
        { objectID: 'menu-1' }
      ])
      return Promise.resolve()
    })

    const res = await checkDataFromAlgolia({
      allPages: [
        makePublishedPost('pub-1'),
        makePublishedPost('pub-2'),
        makePublishedPost('inv-1', { status: 'Invisible' }),
        makePublishedPost('menu-1', { type: 'Menu' })
      ]
    })

    expect(mockDeleteObjects).toHaveBeenCalledTimes(1)
    expect(mockDeleteObjects).toHaveBeenCalledWith([
      'deleted-old-1',
      'inv-1',
      'menu-1'
    ])
    expect(res.deletedIds).toEqual(['deleted-old-1', 'inv-1', 'menu-1'])
  })

  test('protects multi-language NOTION_PAGE_ID builds from cross-locale full pruning', async () => {
    mockBlogConfig.NOTION_PAGE_ID = 'zh-id,en:en-id'
    mockGetObjects.mockResolvedValue({
      results: [{ objectID: 'inv-1' }, null]
    })

    const res = await checkDataFromAlgolia({
      allPages: [
        makePublishedPost('pub-1'),
        makePublishedPost('inv-1', { status: 'Invisible' })
      ]
    })

    expect(res.skippedFullPrune).toBe(true)
    expect(res.deletedIds).toEqual(['inv-1'])
    expect(mockBrowseObjects).not.toHaveBeenCalled()
    expect(mockDeleteObjects).toHaveBeenCalledWith(['inv-1'])
  })

  test('aborts when stale ratio exceeds maxDeleteRatio unless force=true', async () => {
    const remoteHits = Array.from({ length: 12 }, (_, idx) => ({
      objectID: `id-${idx}`
    }))
    mockBrowseObjects.mockImplementation(({ batch }) => {
      batch(remoteHits)
      return Promise.resolve()
    })

    const pages = [makePublishedPost('id-0'), makePublishedPost('id-1')]

    const aborted = await checkDataFromAlgolia({ allPages: pages })
    expect(aborted).toEqual({
      aborted: true,
      reason: 'delete-ratio-exceeded',
      staleCount: 10,
      remoteCount: 12,
      deletedIds: []
    })
    expect(mockDeleteObjects).not.toHaveBeenCalled()

    const forced = await checkDataFromAlgolia(
      { allPages: pages },
      { force: true }
    )
    expect(forced.aborted).toBe(false)
    expect(forced.deletedIds).toHaveLength(10)
  })

  test('treats trailing comma in NOTION_PAGE_ID as a single source', async () => {
    mockBlogConfig.NOTION_PAGE_ID = 'single-database-id,'
    mockBrowseObjects.mockImplementation(({ batch }) => {
      batch([{ objectID: 'pub-1' }, { objectID: 'stale-1' }])
      return Promise.resolve()
    })

    const res = await checkDataFromAlgolia({
      allPages: [makePublishedPost('pub-1')]
    })
    expect(res.skippedFullPrune).toBeUndefined()
    expect(res.deletedIds).toEqual(['stale-1'])
    expect(mockBrowseObjects).toHaveBeenCalledTimes(1)
  })

  test('falls back to default maxDeleteRatio when ALGOLIA_PRUNE_MAX_RATIO is empty or out of bounds', async () => {
    const remoteHits = Array.from({ length: 10 }, (_, idx) => ({
      objectID: `id-${idx}`
    }))
    mockBrowseObjects.mockImplementation(({ batch }) => {
      batch(remoteHits)
      return Promise.resolve()
    })
    const originalEnv = process.env.ALGOLIA_PRUNE_MAX_RATIO
    const twoStalePages = Array.from({ length: 8 }, (_, idx) =>
      makePublishedPost(`id-${idx}`)
    )
    const sixStalePages = Array.from({ length: 4 }, (_, idx) =>
      makePublishedPost(`id-${idx}`)
    )

    try {
      for (const badValue of ['', '   ', '0', '-0.5', '50', 'abc']) {
        jest.clearAllMocks()
        process.env.ALGOLIA_PRUNE_MAX_RATIO = badValue

        const allowed = await checkDataFromAlgolia({ allPages: twoStalePages })
        expect(allowed.aborted).toBe(false)
        expect(allowed.deletedIds).toEqual(['id-8', 'id-9'])

        const aborted = await checkDataFromAlgolia({ allPages: sixStalePages })
        expect(aborted.aborted).toBe(true)
        expect(aborted.reason).toBe('delete-ratio-exceeded')
      }
    } finally {
      if (originalEnv === undefined) {
        delete process.env.ALGOLIA_PRUNE_MAX_RATIO
      } else {
        process.env.ALGOLIA_PRUNE_MAX_RATIO = originalEnv
      }
    }
  })

  test('deletes more than 500 stale records in 500-item batches', async () => {
    const keep = Array.from({ length: 700 }, (_, idx) =>
      makePublishedPost(`keep-${idx}`)
    )
    const remoteHits = [
      ...keep.map(p => ({ objectID: p.id })),
      ...Array.from({ length: 620 }, (_, idx) => ({ objectID: `stale-${idx}` }))
    ]
    mockBrowseObjects.mockImplementation(({ batch }) => {
      batch(remoteHits)
      return Promise.resolve()
    })

    const res = await checkDataFromAlgolia({ allPages: keep })
    expect(mockDeleteObjects).toHaveBeenCalledTimes(2)
    expect(mockDeleteObjects.mock.calls[0][0]).toHaveLength(500)
    expect(mockDeleteObjects.mock.calls[1][0]).toHaveLength(120)
    expect(res.deletedIds).toHaveLength(620)
  })

  test('returns error object cleanly when browseObjects throws', async () => {
    mockBrowseObjects.mockRejectedValue(new Error('network timeout'))
    const res = await checkDataFromAlgolia({
      allPages: [makePublishedPost('pub-1')]
    })
    expect(res).toEqual({ error: 'network timeout', deletedIds: [] })
    expect(mockDeleteObjects).not.toHaveBeenCalled()
  })
})

describe('overwriteAlgoliaSearch', () => {
  const originalLifecycleEvent = process.env.npm_lifecycle_event

  beforeEach(() => {
    process.env.npm_lifecycle_event = originalLifecycleEvent
  })

  afterAll(() => {
    process.env.npm_lifecycle_event = originalLifecycleEvent
  })

  it('rejects when Algolia fails to replace objects', async () => {
    const indexError = new Error('Algolia quota exceeded')
    mockReplaceAllWait.mockRejectedValue(indexError)
    jest.spyOn(console, 'error').mockImplementation(() => {})

    await expect(
      overwriteAlgoliaSearch([
        {
          id: 'post-1',
          slug: 'post-1',
          status: 'Published',
          title: 'Post 1',
          type: 'Post',
          content: 'searchable content'
        }
      ])
    ).rejects.toThrow('Algolia quota exceeded')
  })

  it('falls back to clearing and saving objects when Algolia temporary index quota is exceeded', async () => {
    const quotaError = new Error(
      'Too many indices (11>10), please remove unused indices before pushing more data.'
    )
    mockReplaceAllWait.mockRejectedValue(quotaError)
    mockClearObjectsWait.mockResolvedValue()
    mockSaveObjectsWait.mockResolvedValue()
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    await overwriteAlgoliaSearch([
      {
        id: 'post-1',
        slug: 'post-1',
        status: 'Published',
        title: 'Post 1',
        type: 'Post',
        content: 'searchable content'
      }
    ])

    expect(mockClearObjects).toHaveBeenCalledTimes(1)
    expect(mockSaveObjects).toHaveBeenCalledWith([
      expect.objectContaining({
        objectID: 'post-1-0',
        content: 'searchable content'
      })
    ])
  })

  it('does not fail production builds when Algolia credentials are rejected during fallback indexing', async () => {
    process.env.npm_lifecycle_event = 'build'
    const quotaError = new Error(
      'Too many indices (11>10), please remove unused indices before pushing more data.'
    )
    const credentialsError = Object.assign(
      new Error('Invalid Application-ID or API key'),
      { status: 403 }
    )
    mockReplaceAllWait.mockRejectedValue(quotaError)
    mockClearObjectsWait.mockResolvedValue()
    mockSaveObjectsWait.mockRejectedValue(credentialsError)
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(
      overwriteAlgoliaSearch([
        {
          id: 'post-1',
          slug: 'post-1',
          status: 'Published',
          title: 'Post 1',
          type: 'Post',
          content: 'searchable content'
        }
      ])
    ).resolves.toBeUndefined()
  })

  it('does not fail production builds when Algolia credentials are rejected during replacement indexing', async () => {
    process.env.npm_lifecycle_event = 'build'
    const credentialsError = Object.assign(
      new Error('Invalid Application-ID or API key'),
      { status: 403 }
    )
    mockReplaceAllWait.mockRejectedValue(credentialsError)
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(
      overwriteAlgoliaSearch([
        {
          id: 'post-1',
          slug: 'post-1',
          status: 'Published',
          title: 'Post 1',
          type: 'Post',
          content: 'searchable content'
        }
      ])
    ).resolves.toBeUndefined()
  })
})
