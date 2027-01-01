import BLOG from '@/blog.config'
import { buildNotionFileProxyUrl } from '@/components/NotionFile'
import {
  isCompactBlockMapRenderSafe,
  restoreCompactBlockMapForRender
} from '@/lib/db/notion/cleanBlockMapForClient'

function getNotionValue(record) {
  if (!record) return undefined
  if (record.value) return getNotionValue(record.value)
  return record.id ? record : undefined
}

function getCollectionId(blockValue, blockMap, collectionViewId) {
  const directCollectionId =
    blockValue.collection_id || blockValue.format?.collection_pointer?.id

  if (directCollectionId) return directCollectionId

  const collectionView = getNotionValue(
    blockMap.collection_view?.[collectionViewId]
  )
  return collectionView?.format?.collection_pointer?.id || null
}

function findRenderableCollectionViewId(blockValue, blockMap) {
  const viewIds = Array.isArray(blockValue.view_ids) ? blockValue.view_ids : []

  return (
    viewIds.find(viewId => {
      if (!viewId) return false

      const collectionId = getCollectionId(blockValue, blockMap, viewId)
      if (!collectionId) return false

      return (
        getNotionValue(blockMap.collection?.[collectionId]) &&
        getNotionValue(blockMap.collection_view?.[viewId]) &&
        blockMap.collection_query?.[collectionId]?.[viewId]
      )
    }) || null
  )
}

function isUnrenderableCollectionView(blockValue, blockMap) {
  if (blockValue?.type !== 'collection_view') return false
  return !findRenderableCollectionViewId(blockValue, blockMap)
}

function normalizeRenderableBlock(block, blockMap) {
  if (block?.value?.type !== 'collection_view') return block

  const renderableViewId = findRenderableCollectionViewId(block.value, blockMap)
  if (!renderableViewId || block.value.view_ids?.[0] === renderableViewId) {
    return block
  }

  return {
    ...block,
    value: {
      ...block.value,
      view_ids: [
        renderableViewId,
        ...block.value.view_ids.filter(viewId => viewId !== renderableViewId)
      ]
    }
  }
}

export function cleanBlocksForRender(blockMap) {
  const restoredBlockMap = restoreCompactBlockMapForRender(blockMap)
  if (isCompactBlockMapRenderSafe(blockMap)) return restoredBlockMap
  const sourceBlocks = restoredBlockMap.block || {}

  let requiresCleanup = false
  for (const block of Object.values(sourceBlocks)) {
    const value = getNotionValue(block)
    if (
      !value?.id ||
      isUnrenderableCollectionView(value, restoredBlockMap) ||
      (value.type === 'collection_view' &&
        value.view_ids?.[0] !==
          findRenderableCollectionViewId(value, restoredBlockMap)) ||
      (Array.isArray(value.content) &&
        value.content.some(childId => !sourceBlocks[childId]?.value?.id))
    ) {
      requiresCleanup = true
      break
    }
  }

  if (!requiresCleanup) return restoredBlockMap

  const cleanedBlocks = {}
  const removedBlockIds = new Set()

  for (const id of Object.keys(sourceBlocks)) {
    const block = sourceBlocks[id]
    const normalizedBlock = normalizeRenderableBlock(block, restoredBlockMap)
    if (
      !normalizedBlock?.value?.id ||
      isUnrenderableCollectionView(normalizedBlock.value, restoredBlockMap)
    ) {
      removedBlockIds.add(id)
      continue
    }

    cleanedBlocks[id] = normalizedBlock
  }

  for (const id of Object.keys(cleanedBlocks)) {
    const block = cleanedBlocks[id]
    const content = block.value.content
    if (!Array.isArray(content)) continue

    const hasInvalidContent = content.some(
      cid => !cleanedBlocks[cid]?.value?.id
    )
    if (!hasInvalidContent) continue

    cleanedBlocks[id] = {
      ...block,
      value: {
        ...block.value,
        content: content.filter(cid => {
          if (cleanedBlocks[cid]?.value?.id) return true
          removedBlockIds.add(cid)
          return false
        })
      }
    }
  }

  if (removedBlockIds.size && process.env.NODE_ENV === 'development') {
    console.warn('Removed invalid blocks:', Array.from(removedBlockIds))
  }

  return {
    ...restoredBlockMap,
    block: cleanedBlocks
  }
}

export function proxyNotionVideoUrls(blockMap, notionHost = BLOG.NOTION_HOST) {
  if (!blockMap?.block || !blockMap?.signed_urls) return blockMap

  let signedUrls = blockMap.signed_urls

  for (const entry of Object.values(blockMap.block)) {
    const block = getNotionValue(entry)
    if (!['video', 'audio'].includes(block?.type) || !block.id) continue

    const stableSource =
      block.properties?.source?.[0]?.[0] || block.format?.display_source
    const proxyUrl = buildNotionFileProxyUrl({
      id: block.id,
      source: stableSource,
      notionHost
    })
    if (!proxyUrl || proxyUrl === signedUrls[block.id]) continue

    if (signedUrls === blockMap.signed_urls) {
      signedUrls = { ...blockMap.signed_urls }
    }
    signedUrls[block.id] = proxyUrl
  }

  return signedUrls === blockMap.signed_urls
    ? blockMap
    : { ...blockMap, signed_urls: signedUrls }
}
