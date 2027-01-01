/** @jest-environment node */
import fs from 'fs'
import os from 'os'
import path from 'path'
import { pruneTransientNotionDataCache } from '@/lib/build/notionCache'

describe('pruneTransientNotionDataCache', () => {
  let dataDir

  beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notion-cache-prune-'))
  })

  afterEach(() => {
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  it('keeps versioned blocks and fresh unversioned blocks, pruning stale derived data', () => {
    const now = Date.now()
    const entries = [
      ['versioned', '0:page_block_post_1768628892041', now - 90 * 86400000],
      ['fresh-root', '0:page_block_site-root', now - 2 * 60 * 60 * 1000],
      ['stale-root', '0:page_block_old-root', now - 25 * 60 * 60 * 1000],
      ['derived', '0:global_data_default_site', now]
    ]

    for (const [name, key, updatedAt] of entries) {
      fs.writeFileSync(
        path.join(dataDir, `${name}.json`),
        JSON.stringify({ key, updatedAt, expireTime: null, value: {} })
      )
    }

    expect(pruneTransientNotionDataCache(dataDir, now)).toEqual({
      removed: 2,
      kept: 2
    })
    expect(fs.readdirSync(dataDir).sort()).toEqual([
      'fresh-root.json',
      'versioned.json'
    ])
  })

  it('does not keep an expired unversioned page block', () => {
    const now = Date.now()
    fs.writeFileSync(
      path.join(dataDir, 'expired.json'),
      JSON.stringify({
        key: 'page_block_site-root',
        updatedAt: now,
        expireTime: now - 1,
        value: {}
      })
    )

    expect(pruneTransientNotionDataCache(dataDir, now)).toEqual({
      removed: 1,
      kept: 0
    })
  })
})
