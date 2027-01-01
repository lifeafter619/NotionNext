jest.mock('@/lib/cache/cache_manager', () => ({
  getOrSetDataWithCache: jest.fn()
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, fallback, config) => config?.[key] ?? fallback)
}))

jest.mock('notion-utils', () => ({
  idToUuid: jest.fn(id => id)
}))

jest.mock('@/lib/db/notion/getAllCategories', () => ({
  getAllCategories: jest.fn(() => [])
}))

jest.mock('@/lib/db/notion/getAllPageIds', () => jest.fn(() => []))

jest.mock('@/lib/db/notion/getAllTags', () => ({
  getAllTags: jest.fn(() => [])
}))

jest.mock('@/lib/db/notion/getNotionConfig', () => ({
  getConfigMapFromConfigPage: jest.fn(() => ({}))
}))

jest.mock('@/lib/db/notion/getPageProperties', () => ({
  __esModule: true,
  default: jest.fn(),
  adjustPageProperties: jest.fn()
}))

jest.mock('@/lib/db/notion/getPostBlocks', () => ({
  fetchInBatches: jest.fn(() => ({})),
  fetchNotionPageBlocks: jest.fn(() => ({})),
  formatNotionBlock: jest.fn(block => block)
}))

jest.mock('@/lib/db/notion/mapImage', () => ({
  compressImage: jest.fn(),
  mapImgUrl: jest.fn()
}))

jest.mock('@/lib/db/notion/normalizeUtil', () => ({
  normalizeNotionMetadata: jest.fn(() => ({ type: 'collection_view_page' })),
  normalizeCollection: jest.fn(() => ({})),
  normalizeSchema: jest.fn(() => ({})),
  normalizePageBlock: jest.fn(() => null)
}))

jest.mock('@/lib/db/notion/getNotionPost', () => ({
  fetchPageFromNotion: jest.fn()
}))

jest.mock('@/lib/utils/post', () => ({
  processPostData: jest.fn()
}))

jest.mock('@/lib/utils/notion.util', () => ({
  adapterNotionBlockMap: jest.fn(blockMap => blockMap)
}))

jest.mock('@/lib/utils/pinnedPosts', () => ({
  sortPinnedPostsByLatestUpdate: jest.fn(pages => pages)
}))

jest.mock('@/lib/db/notion/memberDataSource', () => ({
  fetchMembersFromOfficialAPI: jest.fn(() => [])
}))

const { getOrSetDataWithCache } = require('@/lib/cache/cache_manager')
const { fetchNotionPageBlocks } = require('@/lib/db/notion/getPostBlocks')
const { processPostData } = require('@/lib/utils/post')
const {
  restoreCompactBlockMapForRender
} = require('@/lib/db/notion/cleanBlockMapForClient')
const { fetchGlobalAllData, resolvePostProps } = require('@/lib/db/SiteDataApi')

describe('fetchGlobalAllData cache sanitization', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('rebuilds links from a legacy cache and keeps the notice readable', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    const aboutId = '22345678-1234-5678-1234-123456789abc'
    const post = { id: postId, slug: 'post', href: '/post', type: 'Post', status: 'Published' }
    const about = { id: aboutId, slug: 'about', href: '/about', type: 'Page', status: 'Published' }
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: { THEME: 'editorial', CUSTOM_RIGHT_CLICK_CONTEXT_MENU: false },
      allPages: [post, about],
      allNavPages: [post],
      allLinkPages: [about],
      notice: {
        id: 'notice',
        blockMap: {
          block: {
            notice: { value: { id: 'notice', type: 'page', content: ['line'] } },
            line: { value: { id: 'line', type: 'text', parent_id: 'notice', properties: { title: [['News']] } } }
          }
        }
      }
    })
    fetchNotionPageBlocks.mockResolvedValue({
      block: { [postId]: { value: { id: postId, type: 'page', content: [] } } }
    })
    const result = await resolvePostProps({ slug: 'post', locale: 'zh-CN' })
    expect(result.allNavPages).toEqual([])
    expect(result.allLinkPages).toEqual([
      { short_id: '1234-1234-123456789abc', href: '/post' },
      { short_id: '5678-1234-123456789abc', href: '/about' }
    ])
    expect(restoreCompactBlockMapForRender(result.notice.blockMap).block.line.value.properties.title).toEqual([['News']])
  })

  it('sanitizes customMenu even when global site data comes from cache', async () => {
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: {},
      siteInfo: {},
      notice: null,
      allPages: [],
      allMembers: [],
      allEvents: [],
      allNavPages: [],
      latestPosts: [],
      tagOptions: [],
      categoryOptions: [],
      customNav: [],
      postCount: 0,
      customMenu: [
        {
          id: 'menu-1',
          name: 'Menu',
          title: 'Menu title',
          href: '/menu',
          show: true,
          status: 'Published',
          password: 'hashed-password',
          subMenus: [
            {
              id: 'submenu-1',
              name: 'Sub',
              title: 'Sub title',
              href: '/sub',
              show: true,
              password: 'nested-secret'
            }
          ]
        }
      ]
    })

    const result = await fetchGlobalAllData({
      pageId: 'test-page',
      from: 'unit-test',
      locale: 'zh-CN'
    })

    expect(result.customMenu).toEqual([
      {
        id: 'menu-1',
        name: 'Menu',
        title: 'Menu title',
        href: '/menu',
        show: true,
        subMenus: [
          {
            id: 'submenu-1',
            name: 'Sub',
            title: 'Sub title',
            href: '/sub',
            show: true
          }
        ]
      }
    ])
  })

  it('does not warn when legacy cached site data omits optional lists', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: {},
      siteInfo: {},
      notice: null,
      allPages: [],
      allNavPages: [],
      latestPosts: [],
      tagOptions: [],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 0
    })

    await fetchGlobalAllData({
      pageId: 'test-page',
      from: 'unit-test',
      locale: 'zh-CN'
    })

    expect(warnSpy).not.toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  it('sanitizes global post lists even when site data comes from cache', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    const cachedPost = {
      id: postId,
      title: 'Post',
      type: 'Post',
      status: 'Published',
      slug: 'article/post',
      href: '/article/post',
      summary: 'Summary',
      category: 'Category',
      tags: ['tag'],
      password: 'hashed-password',
      content: ['block-1'],
      toc: [{ id: 'block-1' }],
      blockMap: {
        block: {
          'block-1': { value: { id: 'block-1' } }
        }
      }
    }
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: {},
      siteInfo: {},
      notice: null,
      allPages: [cachedPost],
      allMembers: [],
      allEvents: [],
      allNavPages: [cachedPost],
      latestPosts: [cachedPost],
      tagOptions: [{ name: 'tag' }],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 1
    })

    const result = await fetchGlobalAllData({
      pageId: 'test-page',
      from: 'unit-test',
      locale: 'zh-CN'
    })

    for (const post of [result.allPages[0], result.latestPosts[0]]) {
      expect(post).toEqual(
        expect.objectContaining({
          id: postId,
          title: 'Post',
          slug: 'article/post',
          href: '/article/post'
        })
      )
      expect(post.content).toBeUndefined()
      expect(post.toc).toBeUndefined()
      expect(post.blockMap).toBeUndefined()
    }
    // 上游安全契约：默认返回路径统一脱敏，密码摘要打码为 truthy 的 'protected'，
    // 客户端的真值判断（列表过滤/锁标记）不受影响；真实摘要仅在
    // includePasswordHashes=true（详情页/解锁）路径返回
    expect(result.allPages[0].password).toBe('protected')
    // latestPosts 用独立的字段白名单（不含 password），下发前已剥除
    expect(result.latestPosts[0].password).toBeUndefined()

    expect(result.allNavPages[0]).toEqual(
      expect.objectContaining({
        short_id: postId.substring(14),
        title: 'Post',
        slug: 'article/post',
        href: '/article/post'
      })
    )
    expect(result.allNavPages[0].id).toBeUndefined()
    // allNavPages 白名单不含 password，下发前已剥除
    expect(result.allNavPages[0].password).toBeUndefined()
    expect(result.allNavPages[0].content).toBeUndefined()
    expect(result.allNavPages[0].toc).toBeUndefined()
    expect(result.allNavPages[0].blockMap).toBeUndefined()
  })

  it('prunes parent collection records from article block maps before returning props', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: {},
      siteInfo: {},
      notice: null,
      allPages: [
        {
          id: postId,
          title: 'Post',
          type: 'Post',
          status: 'Published',
          slug: 'article/post',
          href: '/article/post'
        }
      ],
      allMembers: [],
      allEvents: [],
      allNavPages: [],
      latestPosts: [],
      tagOptions: [],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 1
    })
    fetchNotionPageBlocks.mockResolvedValue({
      block: {
        [postId]: {
          value: {
            id: postId,
            type: 'page',
            parent_id: 'collection-1',
            content: ['child-1', 'ref-1']
          }
        },
        'child-1': {
          value: {
            id: 'child-1',
            type: 'text',
            parent_id: postId,
            properties: {
              title: [['Body']]
            }
          }
        },
        'ref-1': {
          value: {
            id: 'ref-1',
            type: 'transclusion_reference',
            parent_id: postId,
            format: {
              transclusion_reference_pointer: {
                id: 'source-1'
              }
            }
          }
        },
        'source-1': {
          value: {
            id: 'source-1',
            type: 'transclusion_container',
            parent_id: 'other-page',
            content: ['synced-child']
          }
        },
        'synced-child': {
          value: {
            id: 'synced-child',
            type: 'text',
            parent_id: 'source-1',
            properties: {
              title: [['Synced body']]
            }
          }
        },
        'collection-page': {
          value: {
            id: 'collection-page',
            type: 'collection_view_page',
            parent_id: 'workspace',
            collection_id: 'collection-1',
            view_ids: ['view-1']
          }
        }
      },
      collection: {
        'collection-1': {
          value: {
            id: 'collection-1',
            schema: {
              title: { name: 'Name' }
            }
          }
        }
      },
      collection_view: {
        'view-1': {
          value: {
            id: 'view-1',
            type: 'table'
          }
        }
      },
      collection_query: {
        'collection-1': {
          'view-1': {
            collection_group_results: {
              blockIds: ['irrelevant']
            }
          }
        }
      }
    })

    const result = await resolvePostProps({
      prefix: 'article',
      slug: 'post',
      locale: 'zh-CN'
    })

    expect(result.post.blockMap.__compact_block_ids).toHaveLength(5)
    expect(result.post.blockMap.__compact_block_ids[0]).toMatch(/^~/)
    expect(result.post.blockMap.__compact_block_ids.slice(1)).toEqual([
      'child-1',
      'ref-1',
      'source-1',
      'synced-child'
    ])
    expect(result.post.blockMap.block[postId]).toBeUndefined()

    const restoredBlockMap = restoreCompactBlockMapForRender(
      result.post.blockMap
    )

    expect(restoredBlockMap.block[postId]).toBeDefined()
    expect(restoredBlockMap.block['child-1']).toBeDefined()
    expect(restoredBlockMap.block['ref-1']).toBeDefined()
    expect(restoredBlockMap.block['source-1']).toBeDefined()
    expect(restoredBlockMap.block['synced-child']).toBeDefined()
    expect(restoredBlockMap.block['collection-page']).toBeUndefined()
    expect(restoredBlockMap.collection).toBeUndefined()
    expect(restoredBlockMap.collection_view).toBeUndefined()
    expect(restoredBlockMap.collection_query).toBeUndefined()
  })

  it('does not serialize protected article content or its password digest', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    const password = 'a'.repeat(64)
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: {},
      siteInfo: {},
      notice: null,
      allPages: [
        {
          id: postId,
          title: 'Private post',
          type: 'Post',
          status: 'Published',
          slug: 'article/private',
          href: '/article/private',
          password
        }
      ],
      allMembers: [],
      allEvents: [],
      allNavPages: [],
      allLinkPages: [],
      latestPosts: [],
      tagOptions: [],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 1
    })
    fetchNotionPageBlocks.mockResolvedValue({
      block: {
        [postId]: {
          value: {
            id: postId,
            type: 'page',
            parent_id: 'workspace',
            content: ['private-block']
          }
        },
        'private-block': {
          value: {
            id: 'private-block',
            type: 'text',
            parent_id: postId,
            properties: { title: [['private body']] }
          }
        }
      }
    })
    processPostData.mockImplementation(props => {
      props.post.toc = [{ id: 'private-block', text: 'private heading' }]
    })

    const result = await resolvePostProps({
      prefix: 'article',
      slug: 'private',
      locale: 'zh-CN'
    })

    expect(result.post.password).toBe('protected')
    expect(result.post.blockMap).toBeUndefined()
    expect(result.post.content).toBeUndefined()
    expect(result.post.toc).toBeUndefined()
  })

  it('trims HEO article page lists to fields needed by detail layout', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    const heavyCover =
      'https://www.notion.so/image/attachment%3Acover.png?table=block&id=12345678-1234-1234-1234-123456789abc&width=1080&cache=v2'
    const navPost = {
      id: '22345678-1234-1234-1234-123456789abc',
      short_id: '1234-1234-123456789abc',
      title: 'Nav Post',
      slug: 'article/nav-post',
      href: '/article/nav-post',
      summary: 'Summary that is useful on list pages but not detail nav.',
      category: 'Category',
      tags: ['tag'],
      pageIcon: 'N',
      pageCover: '/nav-cover-original.jpg',
      pageCoverThumbnail: heavyCover,
      lastEditedDate: '2026-01-01T00:00:00.000Z',
      lastEditedDay: '2026-01-01',
      publishDate: 1767225600000,
      ext: {
        rank: 10
      }
    }
    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: { THEME: 'heo' },
      siteInfo: {},
      notice: null,
      allPages: [
        {
          id: postId,
          title: 'Post',
          type: 'Post',
          status: 'Published',
          slug: 'article/post',
          href: '/article/post'
        }
      ],
      allMembers: [],
      allEvents: [],
      allNavPages: [navPost],
      allLinkPages: [navPost],
      latestPosts: [navPost],
      tagOptions: [{ name: 'tag' }],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 1
    })
    fetchNotionPageBlocks.mockResolvedValue({
      block: {
        [postId]: {
          value: {
            id: postId,
            type: 'page',
            parent_id: 'workspace',
            content: []
          }
        }
      }
    })
    processPostData.mockImplementationOnce(props => {
      props.prev = navPost
      props.next = navPost
      props.recommendPosts = [navPost]
      props.post.toc = [
        { id: 'heading-1', type: 'header', text: 'Heading', indentLevel: 0 }
      ]
    })

    const result = await resolvePostProps({
      prefix: 'article',
      slug: 'post',
      locale: 'zh-CN'
    })

    expect(result.allNavPages).toEqual([
      {
        title: 'Nav Post',
        slug: 'article/nav-post',
        href: '/article/nav-post',
        tags: ['tag'],
        lastEditedDate: '2026-01-01T00:00:00.000Z',
        short_id: '1234-1234-123456789abc'
      }
    ])
    expect(result.allLinkPages).toEqual([])
    expect(result.latestPosts).toEqual([
      {
        id: '22345678-1234-1234-1234-123456789abc',
        title: 'Nav Post',
        slug: 'article/nav-post',
        href: '/article/nav-post',
        pageCover: '/nav-cover-original.jpg',
        pageCoverThumbnail: heavyCover,
        lastEditedDay: '2026-01-01'
      }
    ])
    expect(result.recommendPosts).toEqual([
      {
        id: '22345678-1234-1234-1234-123456789abc',
        title: 'Nav Post',
        href: '/article/nav-post',
        pageCoverThumbnail: heavyCover
      }
    ])
    expect(result.prev.pageCoverThumbnail).toBe(heavyCover)
    expect(result.next.pageCoverThumbnail).toBe(heavyCover)
    expect(result.post.toc).toEqual([
      { id: 'heading-1', text: 'Heading', indentLevel: 0 }
    ])
  })

  it('keeps the compact server TOC for long article payloads', async () => {
    const postId = '12345678-1234-1234-1234-123456789abc'
    const block = Object.fromEntries(
      Array.from({ length: 300 }, (_, index) => {
        const id = index === 0 ? postId : `block-${index}`
        return [
          id,
          {
            value: {
              id,
              type: index === 0 ? 'page' : 'paragraph',
              parent_id: index === 0 ? 'workspace' : postId,
              content: []
            }
          }
        ]
      })
    )

    getOrSetDataWithCache.mockResolvedValue({
      NOTION_CONFIG: { THEME: 'heo' },
      siteInfo: {},
      notice: null,
      allPages: [
        {
          id: postId,
          title: 'Post',
          type: 'Post',
          status: 'Published',
          slug: 'article/post',
          href: '/article/post'
        }
      ],
      allMembers: [],
      allEvents: [],
      allNavPages: [],
      allLinkPages: [],
      latestPosts: [],
      tagOptions: [],
      categoryOptions: [],
      customNav: [],
      customMenu: [],
      postCount: 1
    })
    fetchNotionPageBlocks.mockResolvedValue({ block })
    processPostData.mockImplementationOnce(props => {
      props.post.toc = [{ id: 'heading-1', text: 'Heading', indentLevel: 0 }]
    })

    const result = await resolvePostProps({
      prefix: 'article',
      slug: 'post',
      locale: 'zh-CN'
    })

    expect(result.post.blockMap.__compact_block_ids).toHaveLength(300)
    expect(result.post.toc).toEqual([
      { id: 'heading-1', text: 'Heading', indentLevel: 0 }
    ])
  })
})
