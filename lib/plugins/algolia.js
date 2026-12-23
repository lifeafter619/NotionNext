import BLOG from '@/blog.config'
import algoliasearch from 'algoliasearch'
import { getPageContentText } from '@/lib/db/notion/getPageContentText'
import { hasAlgoliaAdminConfig } from '@/lib/plugins/algoliaConfig'

const ALLOWED_INDEX_TYPES = new Set(['Post', 'Page'])
const DELETE_BATCH_SIZE = 500
const DEFAULT_MAX_DELETE_RATIO = 0.5
const MIN_REMOTE_COUNT_FOR_RATIO_GUARD = 10

let algoliaClient = null
let algoliaIndex = null
let activeCredentialKey = ''

/**
 * 构建当前 Algolia 凭据指纹，便于配置变更或测试重连
 */
const getCredentialKey = () =>
  `${BLOG.ALGOLIA_APP_ID || ''}::${BLOG.ALGOLIA_ADMIN_APP_KEY || ''}::${BLOG.ALGOLIA_INDEX || ''}`

/**
 * 初始化全局 Algolia 客户端和索引（凭据不完整时安全跳过）
 */
const initAlgolia = () => {
  if (!hasAlgoliaAdminConfig(BLOG)) {
    algoliaClient = null
    algoliaIndex = null
    activeCredentialKey = ''
    return { client: null, index: null }
  }

  const credentialKey = getCredentialKey()
  if (!algoliaClient || !algoliaIndex || activeCredentialKey !== credentialKey) {
    algoliaClient = algoliasearch(
      BLOG.ALGOLIA_APP_ID,
      BLOG.ALGOLIA_ADMIN_APP_KEY
    )
    algoliaIndex = algoliaClient.initIndex(BLOG.ALGOLIA_INDEX)
    activeCredentialKey = credentialKey
  }
  return { client: algoliaClient, index: algoliaIndex }
}

initAlgolia()

/**
 * 判断页面是否为 Notion 拉取失败生成的 EmptyData 占位项
 * @param {*} post
 * @returns {boolean}
 */
const isEmptyDataPlaceholder = post =>
  Boolean(post) && (post.slug === 'oops' || String(post.id) === '1')

/**
 * 判断文章是否允许进入 Algolia 公开检索索引
 * 仅允许无密码、状态为 Published 且类型为 Post/Page（或未指定类型）的非占位条目
 * @param {*} post
 * @returns {boolean}
 */
export const isIndexableAlgoliaPost = post => {
  if (!post || !post.id || isEmptyDataPlaceholder(post)) {
    return false
  }
  if (post.password) {
    return false
  }
  if (post.status !== 'Published') {
    return false
  }
  if (post.type && !ALLOWED_INDEX_TYPES.has(post.type)) {
    return false
  }
  return true
}

const waitAlgoliaTask = async task => {
  if (task && typeof task.wait === 'function') {
    return await task.wait()
  }
  return await task
}

const chunkArray = (items, size) => {
  const chunks = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

const deleteObjectIdsInBatches = async (index, ids) => {
  const deletedIds = []
  for (const chunk of chunkArray(ids, DELETE_BATCH_SIZE)) {
    await waitAlgoliaTask(index.deleteObjects(chunk))
    deletedIds.push(...chunk)
  }
  return deletedIds
}

const listRemoteObjectIds = async index => {
  const ids = new Set()
  await index.browseObjects({
    query: '',
    attributesToRetrieve: ['objectID'],
    batch: hits => {
      if (!Array.isArray(hits)) return
      for (const hit of hits) {
        if (hit?.objectID) {
          ids.add(String(hit.objectID))
        }
      }
    }
  })
  return Array.from(ids)
}

/**
 * 覆盖Algolia索引
 * 清空所有数据并重新上传，避免残留数据
 * @param {*} posts
 */
const overwriteAlgoliaSearch = async posts => {
  if (!posts || posts.length === 0) return
  const { index } = initAlgolia()
  if (!index) return

  const objects = []
  for (const post of posts) {
    // 过滤掉没有 slug 或状态不是 Published 的文章
    if (!post.slug || post.status !== 'Published') continue

    const fullContent =
      post.content && typeof post.content === 'string'
        ? post.content
        : getPageContentText(post, post.blockMap)
    const chunks = splitString(fullContent, 2000) // 按2000字符分块

    chunks.forEach((chunk, chunkIdx) => {
      objects.push({
        objectID: `${post.id}-${chunkIdx}`,
        title: post.title,
        category: post.category,
        tags: post.tags,
        pageCover: post.pageCover,
        pageCoverThumbnail: post.pageCoverThumbnail,
        slug: post.slug,
        summary: post.summary,
        lastEditedDate: post.lastEditedDate,
        createdTime: post.createdTime,
        publishDate: post.publishDate || post.createdTime,
        lastIndexDate: new Date(),
        createdTimestamp: getValidTimestamp(post.createdTime),
        lastEditedTimestamp: getValidTimestamp(post.lastEditedDate),
        content: chunk,
        chunkIndex: chunkIdx
      })
    })
  }

  try {
    await index.replaceAllObjects(objects).wait()
    console.log('Algolia索引重置成功，共索引', objects.length, '个分块')
  } catch (error) {
    if (isBuildTimeCredentialError(error)) {
      console.warn('Algolia凭据不可用，已跳过构建期索引更新:', error)
      return
    }
    if (isTemporaryIndexQuotaError(error)) {
      console.warn(
        'Algolia原子替换因临时索引配额失败，改用清空后批量写入索引:',
        error
      )
      try {
        await index.clearObjects().wait()
        await index.saveObjects(objects).wait()
        console.log('Algolia索引重置成功，共索引', objects.length, '个分块')
      } catch (fallbackError) {
        if (isBuildTimeCredentialError(fallbackError)) {
          console.warn(
            'Algolia凭据不可用，已跳过构建期索引更新:',
            fallbackError
          )
          return
        }
        throw fallbackError
      }
      return
    }
    console.error('Algolia索引重置失败:', error)
    throw error
  }
}

function isTemporaryIndexQuotaError(error) {
  const message = error?.message || ''
  return /too many indices/i.test(message)
}

function isBuildTimeCredentialError(error) {
  if (process.env.npm_lifecycle_event !== 'build') return false
  const message = error?.message || ''
  return (
    error?.status === 401 ||
    error?.status === 403 ||
    /invalid application-id|invalid api key|api key/i.test(message)
  )
}

/**
 * 生成全文索引
 * @param {*} param0
 */
const generateAlgoliaSearch = async ({ allPages, force = false } = {}) => {
  const tasks = (allPages || [])
    .filter(isIndexableAlgoliaPost)
    .map(p => uploadDataToAlgolia(p, { force }))
  return await Promise.all(tasks)
}

const isMultiSourceNotionPageId = notionPageId =>
  String(notionPageId || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean).length > 1

const resolveMaxDeleteRatio = (optionValue, envValue) => {
  let chosen
  for (const candidate of [optionValue, envValue]) {
    if (candidate === undefined || candidate === null) continue
    if (typeof candidate === 'string' && candidate.trim() === '') continue
    chosen = typeof candidate === 'string' ? candidate.trim() : candidate
    break
  }
  if (chosen === undefined) return DEFAULT_MAX_DELETE_RATIO
  const parsed = Number(chosen)
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 1
    ? parsed
    : DEFAULT_MAX_DELETE_RATIO
}

/**
 * 检查并将无效/已下架/已删除文章从 Algolia 中清理
 * @param {*} props
 * @param {*} options
 */
export const checkDataFromAlgolia = async (props, options = {}) => {
  const index = options.index || initAlgolia().index
  if (!index) {
    return { skipped: true, reason: 'missing-config', deletedIds: [] }
  }

  const allPages = Array.isArray(props?.allPages) ? props.allPages : []
  const validPages = allPages.filter(isIndexableAlgoliaPost)
  const validIds = new Set(validPages.map(p => String(p.id)))

  // 防呆 1：Notion 拉取失败返回空列表或 EmptyData('oops') 时，严禁执行差集清理，防止误清全站索引
  if (
    allPages.length === 0 ||
    validIds.size === 0 ||
    allPages.every(isEmptyDataPlaceholder)
  ) {
    console.warn(
      '[Algolia] 跳过清理：未检测到有效公开页面（疑似 Notion 数据异常或 EmptyData），已阻止误清索引'
    )
    return { skipped: true, reason: 'empty-or-invalid-source', deletedIds: [] }
  }

  const explicitInvalidIds = Array.from(
    new Set(
      allPages
        .filter(
          p => p?.id && !isEmptyDataPlaceholder(p) && !isIndexableAlgoliaPost(p)
        )
        .map(p => String(p.id))
    )
  )

  // 防呆 2：多语言/多 Notion 库时单次构建只携带当前 locale 的 allPages，默认不做跨库全量差集删除
  const notionPageId = String(options.notionPageId ?? BLOG.NOTION_PAGE_ID ?? '')
  if (isMultiSourceNotionPageId(notionPageId) && !options.allowFullPrune) {
    console.warn(
      '[Algolia] 检测到多库/多语言 NOTION_PAGE_ID，跳过全量差集清理，仅清理当前页表中的显式失效项'
    )
    if (explicitInvalidIds.length === 0) {
      return {
        skippedFullPrune: true,
        reason: 'multi-source-notion-id',
        deletedIds: []
      }
    }
    try {
      const existingInvalidIds = []
      if (typeof index.getObjects === 'function') {
        const res = await index.getObjects(explicitInvalidIds, {
          attributesToRetrieve: ['objectID']
        })
        for (const item of res?.results || []) {
          if (item?.objectID) existingInvalidIds.push(String(item.objectID))
        }
      } else {
        for (const id of explicitInvalidIds) {
          try {
            const existed = await index.getObject(id)
            if (existed) existingInvalidIds.push(id)
          } catch (_) {
            // 不存在则忽略
          }
        }
      }
      const deletedIds =
        existingInvalidIds.length > 0
          ? await deleteObjectIdsInBatches(index, existingInvalidIds)
          : []
      return {
        skippedFullPrune: true,
        reason: 'multi-source-notion-id',
        deletedIds
      }
    } catch (error) {
      console.error('[Algolia] 多库局部清理异常', error)
      return {
        skippedFullPrune: true,
        reason: 'multi-source-notion-id',
        error: error.message,
        deletedIds: []
      }
    }
  }

  try {
    const remoteIds = await listRemoteObjectIds(index)
    const staleIds = remoteIds.filter(id => !validIds.has(id))

    if (staleIds.length === 0) {
      return {
        skipped: false,
        staleCount: 0,
        remoteCount: remoteIds.length,
        deletedIds: []
      }
    }

    // 防呆 3：高删除比例熔断，防止源配置变更或异常截断导致大规模误删
    const maxDeleteRatio = resolveMaxDeleteRatio(
      options.maxDeleteRatio,
      process.env.ALGOLIA_PRUNE_MAX_RATIO
    )

    if (
      remoteIds.length >= MIN_REMOTE_COUNT_FOR_RATIO_GUARD &&
      staleIds.length / remoteIds.length > maxDeleteRatio &&
      !options.force
    ) {
      console.warn(
        `[Algolia] 熔断中止：待删除记录占比过高 (${staleIds.length}/${remoteIds.length})，请先使用 scripts/algolia/prune-index.mjs 审计后人工清理`
      )
      return {
        aborted: true,
        reason: 'delete-ratio-exceeded',
        staleCount: staleIds.length,
        remoteCount: remoteIds.length,
        deletedIds: []
      }
    }

    const deletedIds = await deleteObjectIdsInBatches(index, staleIds)
    console.log(
      `[Algolia] 已清理 ${deletedIds.length} 条下架/失效索引（线上总数 ${remoteIds.length} -> ${remoteIds.length - deletedIds.length}）`
    )
    return {
      aborted: false,
      staleCount: staleIds.length,
      remoteCount: remoteIds.length,
      deletedIds
    }
  } catch (error) {
    console.error('[Algolia] 索引对账清理异常', error)
    return { error: error.message, deletedIds: [] }
  }
}

/**
 * 上传数据
 * 根据上次修改文章日期和上次更新索引数据判断是否需要更新 algolia 索引
 */
const uploadDataToAlgolia = async (post, options = {}) => {
  if (!isIndexableAlgoliaPost(post)) {
    return null
  }
  const index = options.index || initAlgolia().index
  if (!index) {
    return null
  }

  let existed
  let needUpdateIndex = Boolean(options.force)
  if (!needUpdateIndex) {
    try {
      existed = await index.getObject(post.id)
    } catch (_) {
      // 通常是不存在索引
    }

    if (!existed || !existed?.lastEditedDate || !existed?.lastIndexDate) {
      needUpdateIndex = true
    } else {
      const lastEditedDate = new Date(post.lastEditedDate)
      const lastIndexDate = new Date(existed.lastIndexDate)
      if (lastEditedDate.getTime() > lastIndexDate.getTime()) {
        needUpdateIndex = true
      }
    }
  }

  if (needUpdateIndex) {
    const record = {
      objectID: post.id,
      title: post.title,
      category: post.category,
      tags: post.tags,
      pageCover: post.pageCover,
      pageCoverThumbnail: post.pageCoverThumbnail,
      slug: post.slug,
      summary: post.summary,
      lastEditedDate: post.lastEditedDate,
      createdTime: post.createdTime,
      publishDate: post.publishDate || post.createdTime,
      lastIndexDate: new Date(),
      createdTimestamp: getValidTimestamp(post.createdTime),
      lastEditedTimestamp: getValidTimestamp(post.lastEditedDate),
      content: truncate(
        post.content && typeof post.content === 'string'
          ? post.content
          : getPageContentText(post, post.blockMap),
        5000
      )
    }
    try {
      const res = await waitAlgoliaTask(index.saveObject(record))
      console.log('Algolia索引更新', res)
      return res
    } catch (err) {
      console.log('Algolia异常', err)
    }
  }
  return null
}

/**
 * 获取有效的时间戳
 * 验证日期字符串并返回时间戳，无效则返回0
 * @param {*} dateStr
 * @returns {number}
 */
function getValidTimestamp(dateStr) {
  if (!dateStr) return 0
  try {
    const date = new Date(dateStr)
    const timestamp = date.getTime()
    // 检查是否为有效日期（NaN检查）
    return isNaN(timestamp) ? 0 : timestamp
  } catch {
    return 0
  }
}

/**
 * 字符串分块
 * @param {*} str
 * @param {*} chunkSize
 * @returns
 */
function splitString(str, chunkSize) {
  if (!str) return []
  const chunks = []
  for (let i = 0; i < str.length; i += chunkSize) {
    chunks.push(str.substring(i, i + chunkSize))
  }
  return chunks
}

/**
 * 限制内容字节数 (保留此函数以防其他地方调用，但此处主要使用 splitString)
 * @param {*} str
 * @param {*} maxBytes
 * @returns
 */
function truncate(str, maxBytes) {
  let count = 0
  let result = ''
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i)
    if (code <= 0x7f) {
      count += 1
    } else if (code <= 0x7ff) {
      count += 2
    } else if (code <= 0xffff) {
      count += 3
    } else {
      count += 4
    }
    if (count <= maxBytes) {
      result += str[i]
    } else {
      break
    }
  }
  return result
}

export { uploadDataToAlgolia, generateAlgoliaSearch, overwriteAlgoliaSearch }
