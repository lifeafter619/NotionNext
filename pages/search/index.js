import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { fetchNotionPageBlocks as getPage } from '@/lib/db/notion/getPostBlocks'
import { prunePagePropsForRoute } from '@/lib/db/pagePropsPruner'
import { DynamicLayout } from '@/themes/theme'
import { useRouter } from 'next/router'
import { overwriteAlgoliaSearch } from '@/lib/plugins/algolia'
import { getPageContentText } from '@/lib/db/notion/getPageContentText'
import { hasAlgoliaAdminConfig } from '@/lib/plugins/algoliaConfig'
import { idToUuid } from 'notion-utils'
import { adapterNotionBlockMap } from '@/lib/utils/notion.util'
import { useEffect, useMemo, useState } from 'react'

const MAX_SEARCH_SNIPPETS = 3

function normalizeSearchKeyword(keyword) {
  const value = Array.isArray(keyword) ? keyword.join(' ') : keyword
  return String(value || '')
    .trim()
    .toLowerCase()
}

function joinSearchField(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(' ')
  return value ? String(value) : ''
}

function getSearchSnippets(bodyContent, lowerBodyContent, searchKeyword) {
  const results = []
  let index = lowerBodyContent.indexOf(searchKeyword)

  while (index > -1 && results.length < MAX_SEARCH_SNIPPETS) {
    const start = Math.max(0, index - 50)
    const end = Math.min(bodyContent.length, index + 150)
    results.push(bodyContent.slice(start, end))
    index = lowerBodyContent.indexOf(
      searchKeyword,
      index + searchKeyword.length
    )
  }

  return results
}

/**
 * 搜索路由
 * 支持搜索标题、摘要、标签、分类以及文章内容
 * @param {*} props
 * @returns
 */
const Search = props => {
  const { posts } = props
  const [searchIndex, setSearchIndex] = useState(null)

  const router = useRouter()
  const keyword = router?.query?.s

  useEffect(() => {
    if (
      searchIndex ||
      !props.searchIndexUrl ||
      !normalizeSearchKeyword(keyword)
    ) {
      return undefined
    }
    let cancelled = false
    fetch(props.searchIndexUrl)
      .then(response => (response.ok ? response.json() : null))
      .then(index => {
        if (!cancelled && Array.isArray(index)) setSearchIndex(index)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [keyword, props.searchIndexUrl, searchIndex])

  // 使用 useMemo 优化过滤性能，避免每次渲染都重新计算
  const filteredPosts = useMemo(() => {
    const searchKeyword = normalizeSearchKeyword(keyword)
    if (!searchKeyword) return []

    return (searchIndex || posts).reduce((results, post) => {
      const metaContent = [
        post.title,
        post.summary,
        joinSearchField(post.tags),
        joinSearchField(post.category)
      ].join(' ')
      const bodyContent = String(post.content || '')
      const lowerMetaContent = metaContent.toLowerCase()
      const lowerBodyContent = bodyContent.toLowerCase()

      if (
        !lowerMetaContent.includes(searchKeyword) &&
        !lowerBodyContent.includes(searchKeyword)
      ) {
        return results
      }

      results.push({
        ...post,
        results: getSearchSnippets(bodyContent, lowerBodyContent, searchKeyword)
      })
      return results
    }, [])
  }, [keyword, posts, searchIndex])

  const totalCount = filteredPosts.length
  const page = Math.max(1, Number.parseInt(router?.query?.page, 10) || 1)
  const pageSize = Number(siteConfig('POSTS_PER_PAGE', 12, props.NOTION_CONFIG))
  const pagePosts =
    siteConfig('POST_LIST_STYLE', 'page', props.NOTION_CONFIG) === 'scroll'
      ? filteredPosts
      : filteredPosts.slice((page - 1) * pageSize, page * pageSize)
  const newProps = {
    ...props,
    posts: pagePosts,
    postCount: totalCount,
    page,
    keyword: typeof keyword === 'string' ? keyword : ''
  }

  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return <DynamicLayout theme={theme} layoutName='LayoutSearch' {...newProps} />
}

/**
 * 浏览器前端搜索
 * 优化：保留更多字段用于内容搜索
 */
export async function getStaticProps({ locale }) {
  const props = await fetchGlobalAllData({
    from: 'search-props',
    locale
  })
  const { allPages } = props

  const publishedPosts =
    allPages?.filter(
      page =>
        (page.type === 'Post' || page.type === 'Page') &&
        page.status === 'Published'
    ) || []

  // 并发控制函数
  const pMap = async (array, mapper, concurrency = 5) => {
    const results = new Array(array.length)
    const iterator = array.entries()

    const worker = async () => {
      for (const [i, item] of iterator) {
        try {
          results[i] = await mapper(item, i)
        } catch (e) {
          console.error('Task failed', e)
          results[i] = item // Fallback
        }
      }
    }

    const workers = Array(concurrency).fill(null).map(worker)
    await Promise.all(workers)
    return results
  }

  // 优化：使用并发控制获取全文内容，减少构建资源占用
  let validPosts = await pMap(
    publishedPosts,
    async post => {
      // 再次过滤：确保有 id 和 slug；id 必须是字符串（曾出现过数字 id 的脏数据，
      // 会让 notion-utils 的 id.split 抛错并中断整次构建）
      if (!post.id || typeof post.id !== 'string' || !post.slug) {
        if (post?.id !== undefined && typeof post.id !== 'string') {
          console.warn(
            '[search] 跳过脏数据（id 非字符串）:',
            JSON.stringify({
              id: post.id,
              title: post.title,
              slug: post.slug,
              type: post.type,
              status: post.status
            })
          )
        }
        return null
      }
      const newPost = { ...post }
      newPost.summary = newPost.summary || null
      newPost.password = newPost.password || null
      newPost.tags = newPost.tags || null
      newPost.category = newPost.category || null
      newPost.pageCover = newPost.pageCover || null
      newPost.pageCoverThumbnail = newPost.pageCoverThumbnail || null
      newPost.ext = newPost.ext || {}

      // Do not expose protected body text through the public search payload.
      if (newPost.password) {
        newPost.content = null
        delete newPost.blockMap
        return newPost
      }

      // 尝试获取全文内容
      if (!newPost.content && !newPost.blockMap?.rawText) {
        try {
          const rawBlockMap = await getPage(post.id, 'search-index', {
            cacheVersion: post.lastEditedDate
          })
          // Build caches may contain Notion's nested record-map shape
          // ({ value: { value: block } }). Normalize it before reading the
          // root content IDs and passing the map to the text extractor.
          const blockMap = adapterNotionBlockMap(rawBlockMap)
          // 提取blockMap中的content字段(BlockID列表)到post中，以便getPageContentText遍历
          const pId = idToUuid(post.id)
          let contentIds = []
          if (blockMap?.block?.[pId]?.value?.content) {
            contentIds = blockMap.block[pId].value.content
          } else if (blockMap?.block) {
            // 兼容id不一致的情况
            const blockId = Object.keys(blockMap.block).find(
              id => blockMap.block[id]?.value?.type === 'page'
            )
            if (blockId) {
              contentIds = blockMap.block[blockId].value.content
            }
          }
          newPost.content = contentIds
          newPost.content = getPageContentText(newPost, blockMap) || null
          if (!newPost.content && contentIds.length > 0) {
            console.warn('Search index: content is empty for', post.id)
          }
        } catch (e) {
          console.error('Search index fetch failed for', post.id, e)
        }
      } else {
        newPost.content = newPost.content || newPost.blockMap?.rawText || null
      }

      // 清理 blockMap 以减小 JSON 大小
      if (newPost.blockMap) {
        delete newPost.blockMap
      }

      return newPost
    },
    3
  ) // 并发数限制为 3，降低 Vercel 资源压力

  // 过滤掉处理过程中返回 null 的无效文章
  props.posts = validPosts
    .filter(p => p !== null)
    .map(p => {
      return {
        id: p.id,
        slug: p.slug,
        // Next.js 禁止序列化 undefined；个别 Page 类型缺 href 等字段，会让整次构建失败
        href: p.href ?? null,
        title: p.title ?? null,
        summary: p.summary,
        tags: p.tags,
        category: p.category,
        type: p.type ?? null,
        status: p.status ?? null,
        publishDate: p.publishDate ?? null,
        lastEditedDate: p.lastEditedDate ?? null,
        pageCover: p.pageCover,
        pageCoverThumbnail: p.pageCoverThumbnail,
        content: p.content ?? null,
        ext: p.ext
      }
    })

  const searchIndex = validPosts
    .filter(p => p !== null)
    .map(p => ({
      id: p.id,
      slug: p.slug,
      href: p.href ?? null,
      title: p.title ?? null,
      summary: p.summary,
      tags: p.tags,
      category: p.category,
      type: p.type ?? null,
      status: p.status ?? null,
      publishDate: p.publishDate ?? null,
      lastEditedDate: p.lastEditedDate ?? null,
      pageCover: p.pageCover,
      pageCoverThumbnail: p.pageCoverThumbnail,
      content: p.content ?? null,
      ext: p.ext
    }))

  const searchIndexFile = `search-index.${String(locale || 'default').replace(
    /[^a-z0-9_-]/gi,
    '_'
  )}.json`
  if (process.env.NODE_ENV !== 'test') {
    try {
      const fs = require('node:fs')
      const path = require('node:path')
      const publicDir = path.join(process.cwd(), 'public')
      fs.mkdirSync(publicDir, { recursive: true })
      fs.writeFileSync(
        path.join(publicDir, searchIndexFile),
        JSON.stringify(searchIndex)
      )
    } catch (error) {
      console.error('Search index write failed', error)
    }
  }

  props.posts = searchIndex.map(({ content, ...post }) => post)
  props.postCount = props.posts.length
  props.searchIndexUrl = `/${searchIndexFile}`

  // 上传数据到 Algolia
  if (
    hasAlgoliaAdminConfig({
      ALGOLIA_APP_ID: siteConfig('ALGOLIA_APP_ID'),
      ALGOLIA_ADMIN_APP_KEY: siteConfig('ALGOLIA_ADMIN_APP_KEY'),
      ALGOLIA_INDEX: siteConfig('ALGOLIA_INDEX')
    }) &&
    process.env.npm_lifecycle_event === 'build'
  ) {
    await overwriteAlgoliaSearch(props.posts)
  }

  delete props.allPages
  prunePagePropsForRoute(props, { route: 'search' })
  if (props.notice?.blockMap) {
    const { compileStaticNoticeProps } = await import(
      '@/lib/server/renderNotionArticleHtml'
    )
    compileStaticNoticeProps(props)
  }
  return {
    props,
    revalidate: process.env.EXPORT
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}

export default Search
