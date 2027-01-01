const fs = require('node:fs')
const path = require('node:path')

const UNVERSIONED_PAGE_BLOCK_MAX_AGE_MS = 24 * 60 * 60 * 1000

function isVersionedPageBlockCacheKey(key) {
  const unscopedKey = String(key || '').replace(/^(?:0|[a-f0-9-]{36}):/i, '')
  return /^page_block_.+_\d{10,}$/.test(unscopedKey)
}

function isFreshUnversionedPageBlockCacheEntry(entry, now) {
  const key = String(entry?.key || '').replace(
    /^(?:0|[a-f0-9-]{36}):/i,
    ''
  )
  const updatedAt = Number(entry?.updatedAt)

  return (
    /^page_block_.+$/.test(key) &&
    !isVersionedPageBlockCacheKey(key) &&
    Number.isFinite(updatedAt) &&
    updatedAt <= now &&
    now - updatedAt <= UNVERSIONED_PAGE_BLOCK_MAX_AGE_MS &&
    !(Number.isFinite(entry?.expireTime) && entry.expireTime <= now)
  )
}

function pruneTransientNotionDataCache(dataDir, now = Date.now()) {
  if (!fs.existsSync(dataDir)) return { removed: 0, kept: 0 }

  let removed = 0
  let kept = 0
  for (const name of fs.readdirSync(dataDir)) {
    if (!name.endsWith('.json')) continue

    const file = path.join(dataDir, name)
    try {
      const entry = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (
        isVersionedPageBlockCacheKey(entry?.key) ||
        isFreshUnversionedPageBlockCacheEntry(entry, now)
      ) {
        kept++
        continue
      }
    } catch {}

    fs.rmSync(file, { force: true })
    removed++
  }

  return { removed, kept }
}

module.exports = { pruneTransientNotionDataCache }
