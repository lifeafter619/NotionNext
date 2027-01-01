/**
 * @jest-environment node
 */

const originalLifecycleEvent = process.env.npm_lifecycle_event

async function loadBuildCacheManager(cacheGeneration = '0') {
  const existingExitListeners = new Set(process.listeners('exit'))
  const cachedValues = new Map()
  const emptyCache = {
    getCache: jest.fn(async key => cachedValues.get(key) ?? null),
    setCache: jest.fn(async (key, value) => cachedValues.set(key, value)),
    delCache: jest.fn(async () => {})
  }

  jest.resetModules()
  jest.doMock('@/blog.config', () => ({
    __esModule: true,
    default: {
      ENABLE_CACHE: true,
      REDIS_URL: '',
      isProd: true
    }
  }))
  jest.doMock('@/lib/cache/local_file_cache', () => ({
    __esModule: true,
    default: emptyCache
  }))
  jest.doMock('@/lib/cache/memory_cache', () => ({
    __esModule: true,
    default: emptyCache
  }))
  jest.doMock('@/lib/cache/redis_cache', () => ({
    __esModule: true,
    default: emptyCache
  }))
  jest.doMock('@/lib/cache/file_lock', () => ({
    withFileLock: jest.fn(async (_key, fn) => fn())
  }))
  jest.doMock('@/lib/cache/invalidation', () => ({
    getCacheGeneration: jest.fn(async () => cacheGeneration),
    rotateCacheGeneration: jest.fn(async () => cacheGeneration)
  }))

  const cacheManager = await import('@/lib/cache/cache_manager')
  const cleanup = () => {
    process
      .listeners('exit')
      .filter(listener => !existingExitListeners.has(listener))
      .forEach(listener => process.off('exit', listener))
  }
  return { ...cacheManager, cachedValues, cleanup }
}

describe('cache manager build failures', () => {
  beforeEach(() => {
    process.env.npm_lifecycle_event = 'build'
  })

  afterEach(() => {
    if (originalLifecycleEvent === undefined) {
      delete process.env.npm_lifecycle_event
    } else {
      process.env.npm_lifecycle_event = originalLifecycleEvent
    }
  })

  it('does not create an unhandled rejection while clearing an inflight load', async () => {
    const { getOrSetDataWithCache, cleanup } = await loadBuildCacheManager()
    const unhandled = jest.fn()
    process.on('unhandledRejection', unhandled)

    try {
      await expect(
        getOrSetDataWithCache('failed-build-key', async () => {
          throw new Error('loader failed')
        })
      ).rejects.toThrow('loader failed')
      await new Promise(resolve => setImmediate(resolve))

      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandled)
      cleanup()
    }
  })

  it('reuses a legacy versioned page block cache before generation rotation', async () => {
    const { getOrSetDataWithCache, cachedValues, cleanup } =
      await loadBuildCacheManager()
    const key = 'page_block_post-id_1768628892041'
    const cachedPage = { block: { cached: true } }
    cachedValues.set(key, cachedPage)
    const fetchPage = jest.fn(async () => ({ block: { fetched: true } }))

    try {
      await expect(getOrSetDataWithCache(key, fetchPage)).resolves.toBe(
        cachedPage
      )
      expect(fetchPage).not.toHaveBeenCalled()
      expect(cachedValues.get(`0:${key}`)).toBe(cachedPage)
    } finally {
      cleanup()
    }
  })

  it('keeps the unversioned site page cache fresh', async () => {
    const { getOrSetDataWithCache, cachedValues, cleanup } =
      await loadBuildCacheManager()
    const key = 'page_block_site-root'
    cachedValues.set(key, { block: { stale: true } })
    const freshPage = { block: { fresh: true } }
    const fetchPage = jest.fn(async () => freshPage)

    try {
      await expect(getOrSetDataWithCache(key, fetchPage)).resolves.toBe(
        freshPage
      )
      expect(fetchPage).toHaveBeenCalledTimes(1)
    } finally {
      cleanup()
    }
  })

  it('does not reuse legacy cache entries after generation rotation', async () => {
    const generation = 'c0a801ed-b877-46cf-9a6a-7f4c9dbfacf0'
    const { getOrSetDataWithCache, cachedValues, cleanup } =
      await loadBuildCacheManager(generation)
    const key = 'page_block_post-id_1768628892041'
    cachedValues.set(key, { block: { stale: true } })
    const freshPage = { block: { fresh: true } }
    const fetchPage = jest.fn(async () => freshPage)

    try {
      await expect(getOrSetDataWithCache(key, fetchPage)).resolves.toBe(
        freshPage
      )
      expect(fetchPage).toHaveBeenCalledTimes(1)
    } finally {
      cleanup()
    }
  })
})
