#!/usr/bin/env node
/**
 * 部署后自动向搜索引擎提交 Sitemap 中的最新 URL
 *
 * 支持通道（按环境变量自动启用，未配置则跳过）：
 *   1. Bing Webmaster URL Submission API  —— 配置 BING_API_KEY
 *   2. IndexNow (Bing / Yandex / AI 搜索)  —— 配置 INDEXNOW_KEY（并确保站点根目录可访问 /<INDEXNOW_KEY>.txt）
 *   3. 百度普通收录 API 推送               —— 配置 BAIDU_PUSH_TOKEN
 *
 * 环境变量：
 *   SITE_URL          目标站点，默认取 URL 或 https://619.pp.ua
 *   BING_API_KEY      Bing Webmaster Tools API Key
 *   INDEXNOW_KEY      IndexNow Key（8~128 位字母/数字/连字符）
 *   BAIDU_PUSH_TOKEN  百度搜索资源平台 API 提交 token
 *   SEO_SUBMIT_LIMIT  单次最多提交的 URL 数量，默认 100（按 lastmod 倒序优先最新页面）
 *   DRY_RUN           设为 1 或 true 时仅拉取并打印将提交的 URL，不发起推送请求
 *
 * 用法：node scripts/submit-seo.mjs
 */

import { pathToFileURL } from 'node:url'

const DEFAULT_SITE_URL = 'https://619.pp.ua'
const REQUEST_TIMEOUT_MS = 20 * 1000
const USER_AGENT =
  'NotionNext-SEO-Submit/1.0 (+https://github.com/lifeafter619/NotionNext)'

export function normalizeSiteUrl(raw) {
  const value = String(raw || '').trim() || DEFAULT_SITE_URL
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`
  return withProtocol.replace(/\/+$/, '')
}

export function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(String(value ?? '').trim(), 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function parseSitemapXml(xml, siteUrl) {
  const normalizedSite = normalizeSiteUrl(siteUrl)
  const targetHost = new URL(normalizedSite).hostname
  const entries = []
  const childSitemaps = []

  for (const match of String(xml || '').matchAll(
    /<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi
  )) {
    const loc = match[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/i)?.[1]?.trim()
    if (loc) childSitemaps.push(loc)
  }

  for (const match of String(xml || '').matchAll(
    /<url\b[^>]*>([\s\S]*?)<\/url>/gi
  )) {
    const block = match[1]
    const rawLoc = block.match(/<loc>\s*([^<]+?)\s*<\/loc>/i)?.[1]?.trim()
    if (!rawLoc) continue
    const lastmod =
      block.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/i)?.[1]?.trim() || ''
    try {
      const parsed = new URL(rawLoc, normalizedSite)
      if (parsed.hostname !== targetHost) continue
      const cleanPath = parsed.pathname.replace(/\/+$/, '') || ''
      entries.push({
        loc: `${normalizedSite}${cleanPath}`,
        lastmod
      })
    } catch {
      // Ignore malformed URLs
    }
  }

  return { entries, childSitemaps }
}

export function selectUrlsForSubmission(entries, limit = 100) {
  const dedup = new Map()
  for (const entry of entries || []) {
    if (!entry?.loc) continue
    const existing = dedup.get(entry.loc)
    if (!existing || String(entry.lastmod || '') > String(existing.lastmod || '')) {
      dedup.set(entry.loc, {
        loc: entry.loc,
        lastmod: String(entry.lastmod || '')
      })
    }
  }

  return [...dedup.values()]
    .sort((a, b) => {
      if (b.lastmod !== a.lastmod) return b.lastmod.localeCompare(a.lastmod)
      return a.loc.localeCompare(b.loc)
    })
    .slice(0, limit)
    .map(item => item.loc)
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        ...(options.headers || {})
      }
    })
    const text = await res.text()
    return { res, text }
  } finally {
    clearTimeout(timer)
  }
}

export async function collectSitemapEntries(siteUrl, fetcher = fetchWithTimeout) {
  const rootSitemapUrl = `${normalizeSiteUrl(siteUrl)}/sitemap.xml`
  const { res, text } = await fetcher(rootSitemapUrl)
  if (!res.ok) {
    throw new Error(`Failed to fetch ${rootSitemapUrl}: HTTP ${res.status}`)
  }

  const parsed = parseSitemapXml(text, siteUrl)
  const entries = [...parsed.entries]

  for (const childUrl of parsed.childSitemaps) {
    try {
      const child = await fetcher(childUrl)
      if (child.res.ok) {
        entries.push(...parseSitemapXml(child.text, siteUrl).entries)
      }
    } catch (error) {
      console.warn(`[seo-submit] child sitemap failed (${childUrl}): ${error.message}`)
    }
  }

  return entries
}

export function selectRotatingBatch(urls, batchSize, nowMs = Date.now()) {
  if (!Array.isArray(urls) || urls.length === 0 || batchSize <= 0) return []
  if (batchSize >= urls.length) return [...urls]

  const dayIndex = Math.floor(nowMs / 86400000)
  const start = (dayIndex * batchSize) % urls.length
  const batch = []
  for (let i = 0; i < batchSize; i++) {
    batch.push(urls[(start + i) % urls.length])
  }
  return batch
}

export function parseBingRemainingQuota(text) {
  try {
    const parsed = JSON.parse(text)
    const d = parsed?.d
    if (d && typeof d === 'object') {
      const candidates = [d.DailyQuota, d.MonthlyQuota].filter(
        v => typeof v === 'number' && Number.isFinite(v) && v >= 0
      )
      if (candidates.length > 0) return Math.min(...candidates)
    }
  } catch {
    // Ignore non-JSON bodies
  }

  const match = String(text || '').match(
    /Quota remaining for today:\s*(\d+)/i
  )
  if (match) return Number.parseInt(match[1], 10)
  return null
}

export async function submitToBing({
  siteUrl,
  urls,
  apiKey,
  fetcher = fetchWithTimeout,
  nowMs = Date.now()
}) {
  const normalizedSite = `${normalizeSiteUrl(siteUrl)}/`
  const quotaEndpoint = `https://ssl.bing.com/webmaster/api.svc/json/GetUrlSubmissionQuota?siteUrl=${encodeURIComponent(normalizedSite)}&apikey=${encodeURIComponent(apiKey)}`
  const submitEndpoint = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlbatch?apikey=${encodeURIComponent(apiKey)}`

  let targetUrls = [...urls]
  let quotaNote = ''

  try {
    const quotaResp = await fetcher(quotaEndpoint, { method: 'GET' })
    if (quotaResp.res.ok) {
      const remaining = parseBingRemainingQuota(quotaResp.text)
      if (remaining === 0) {
        return {
          channel: 'bing',
          ok: true,
          status: 200,
          detail: 'skipped (quota remaining: 0)'
        }
      }
      if (typeof remaining === 'number' && remaining < targetUrls.length) {
        targetUrls = selectRotatingBatch(targetUrls, remaining, nowMs)
        quotaNote = ` [batch ${targetUrls.length}/${urls.length}, quota=${remaining}]`
      }
    }
  } catch {
    // Proceed directly to SubmitUrlbatch if quota pre-check fails
  }

  const postBatch = async batch =>
    fetcher(submitEndpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        siteUrl: normalizedSite,
        urlList: batch
      })
    })

  let { res, text } = await postBatch(targetUrls)

  if (!res.ok && res.status === 400) {
    const remaining = parseBingRemainingQuota(text)
    if (remaining === 0) {
      return {
        channel: 'bing',
        ok: true,
        status: 200,
        detail: 'skipped (quota remaining: 0)'
      }
    }
    if (typeof remaining === 'number' && remaining < targetUrls.length) {
      targetUrls = selectRotatingBatch(urls, remaining, nowMs)
      quotaNote = ` [batch ${targetUrls.length}/${urls.length}, quota=${remaining}]`
      ;({ res, text } = await postBatch(targetUrls))
    }
  }

  return {
    channel: 'bing',
    ok: res.ok,
    status: res.status,
    detail: `${text.slice(0, 300)}${quotaNote}`.trim()
  }
}

export async function submitToIndexNow({ siteUrl, urls, key, fetcher = fetchWithTimeout }) {
  const normalizedSite = normalizeSiteUrl(siteUrl)
  const host = new URL(normalizedSite).hostname
  const keyLocation = `${normalizedSite}/${key}.txt`

  const verify = await fetcher(keyLocation)
  if (!verify.res.ok || verify.text.trim() !== key) {
    return {
      channel: 'indexnow',
      ok: false,
      status: verify.res.status,
      detail: `Key file verification failed at ${keyLocation}`
    }
  }

  const { res, text } = await fetcher('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host,
      key,
      keyLocation,
      urlList: urls
    })
  })
  return {
    channel: 'indexnow',
    ok: res.ok,
    status: res.status,
    detail: text.slice(0, 300)
  }
}

export async function submitToBaidu({ siteUrl, urls, token, fetcher = fetchWithTimeout }) {
  const endpoint = `http://data.zz.baidu.com/urls?site=${encodeURIComponent(normalizeSiteUrl(siteUrl))}&token=${encodeURIComponent(token)}`
  const { res, text } = await fetcher(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'text/plain; charset=utf-8' },
    body: urls.join('\n')
  })
  return {
    channel: 'baidu',
    ok: res.ok,
    status: res.status,
    detail: text.slice(0, 300)
  }
}

export async function main() {
  const siteUrl = normalizeSiteUrl(process.env.SITE_URL || process.env.URL)
  const limit = clampInt(process.env.SEO_SUBMIT_LIMIT, 100, 1, 500)
  const dryRun = /^(1|true)$/i.test(String(process.env.DRY_RUN || '').trim())
  const bingApiKey = String(process.env.BING_API_KEY || '').trim()
  const indexNowKey = String(process.env.INDEXNOW_KEY || '').trim()
  const baiduPushToken = String(process.env.BAIDU_PUSH_TOKEN || '').trim()

  console.log(`[seo-submit] site=${siteUrl} limit=${limit} dryRun=${dryRun}`)

  const entries = await collectSitemapEntries(siteUrl)
  const urls = selectUrlsForSubmission(entries, limit)
  console.log(
    `[seo-submit] collected=${entries.length} selected=${urls.length}`
  )

  if (urls.length === 0) {
    console.warn('[seo-submit] no URLs found in sitemap, exiting.')
    return
  }

  if (dryRun) {
    console.log('[seo-submit] dry-run sample URLs:')
    urls.slice(0, 10).forEach(u => console.log(`  - ${u}`))
    console.log(
      `[seo-submit] configured channels: bing=${Boolean(bingApiKey)} indexnow=${Boolean(indexNowKey)} baidu=${Boolean(baiduPushToken)}`
    )
    return
  }

  const tasks = []
  if (bingApiKey) {
    tasks.push(() => submitToBing({ siteUrl, urls, apiKey: bingApiKey }))
  } else {
    console.log('[seo-submit] bing: skipped (BING_API_KEY not set)')
  }

  if (indexNowKey) {
    tasks.push(() => submitToIndexNow({ siteUrl, urls, key: indexNowKey }))
  } else {
    console.log('[seo-submit] indexnow: skipped (INDEXNOW_KEY not set)')
  }

  if (baiduPushToken) {
    tasks.push(() => submitToBaidu({ siteUrl, urls, token: baiduPushToken }))
  } else {
    console.log('[seo-submit] baidu: skipped (BAIDU_PUSH_TOKEN not set)')
  }

  if (tasks.length === 0) {
    console.log('[seo-submit] no submission channels configured, done.')
    return
  }

  const results = []
  for (const runTask of tasks) {
    try {
      const result = await runTask()
      results.push(result)
      console.log(
        `[seo-submit] ${result.channel}: ${result.ok ? 'OK' : 'FAIL'} (HTTP ${result.status}) ${result.detail}`
      )
    } catch (error) {
      results.push({ channel: 'unknown', ok: false, detail: error.message })
      console.error(`[seo-submit] channel error: ${error.message}`)
    }
  }

  if (results.every(r => !r.ok)) {
    console.error('[seo-submit] all configured channels failed')
    process.exit(1)
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectRun) {
  main().catch(error => {
    console.error(`[seo-submit] fatal: ${error.message}`)
    process.exit(1)
  })
}
