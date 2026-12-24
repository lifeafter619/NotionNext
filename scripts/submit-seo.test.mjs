import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeSiteUrl,
  parseSitemapXml,
  selectUrlsForSubmission,
  selectRotatingBatch,
  parseBingRemainingQuota,
  submitToBing,
  submitToIndexNow,
  submitToBaidu
} from './submit-seo.mjs'

test('normalizeSiteUrl strips trailing slashes and adds https when missing', () => {
  assert.equal(normalizeSiteUrl('https://619.pp.ua///'), 'https://619.pp.ua')
  assert.equal(normalizeSiteUrl('619.pp.ua/'), 'https://619.pp.ua')
  assert.equal(normalizeSiteUrl(''), 'https://619.pp.ua')
})

test('parseSitemapXml filters foreign hosts and extracts urlset and sitemapindex', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <urlset>
    <url><loc>https://619.pp.ua/</loc><lastmod>2026-12-20</lastmod></url>
    <url><loc>https://619.pp.ua/article/a</loc><lastmod>2026-12-24</lastmod></url>
    <url><loc>https://other.example.com/article/b</loc><lastmod>2026-12-24</lastmod></url>
  </urlset>`

  const { entries, childSitemaps } = parseSitemapXml(xml, 'https://619.pp.ua')
  assert.deepEqual(childSitemaps, [])
  assert.deepEqual(entries, [
    { loc: 'https://619.pp.ua', lastmod: '2026-12-20' },
    { loc: 'https://619.pp.ua/article/a', lastmod: '2026-12-24' }
  ])
})

test('selectUrlsForSubmission deduplicates and prioritizes newest lastmod', () => {
  const urls = selectUrlsForSubmission(
    [
      { loc: 'https://619.pp.ua/old', lastmod: '2025-01-01' },
      { loc: 'https://619.pp.ua/new', lastmod: '2026-12-24' },
      { loc: 'https://619.pp.ua/new', lastmod: '2026-12-01' },
      { loc: 'https://619.pp.ua/mid', lastmod: '2026-06-01' }
    ],
    2
  )

  assert.deepEqual(urls, ['https://619.pp.ua/new', 'https://619.pp.ua/mid'])
})

test('selectRotatingBatch rotates URLs across consecutive UTC days', () => {
  const urls = ['u0', 'u1', 'u2', 'u3', 'u4']
  const day0 = 0
  const day1 = 86400000
  const day2 = 2 * 86400000

  assert.deepEqual(selectRotatingBatch(urls, 2, day0), ['u0', 'u1'])
  assert.deepEqual(selectRotatingBatch(urls, 2, day1), ['u2', 'u3'])
  assert.deepEqual(selectRotatingBatch(urls, 2, day2), ['u4', 'u0'])
  assert.deepEqual(selectRotatingBatch(urls, 10, day0), urls)
})

test('parseBingRemainingQuota parses both quota API JSON and ErrorCode 8 message', () => {
  assert.equal(
    parseBingRemainingQuota('{"d":{"DailyQuota":10,"MonthlyQuota":100}}'),
    10
  )
  assert.equal(
    parseBingRemainingQuota('{"d":{"DailyQuota":10,"MonthlyQuota":3}}'),
    3
  )
  assert.equal(
    parseBingRemainingQuota(
      '{"ErrorCode":8,"Message":"ERROR!!! Quota remaining for today: 7, Submitted: 53"}'
    ),
    7
  )
  assert.equal(parseBingRemainingQuota('{"d":null}'), null)
})

test('submitToBing posts expected JSON payload to Bing URL Submission API', async () => {
  const calls = []
  const mockFetcher = async (url, options) => {
    calls.push({ url, options })
    return { res: { ok: true, status: 200 }, text: '{"d":null}' }
  }

  const result = await submitToBing({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua', 'https://619.pp.ua/article/a'],
    apiKey: 'test-bing-key',
    fetcher: mockFetcher
  })

  assert.equal(result.ok, true)
  const submitCall = calls.find(c => /SubmitUrlbatch/.test(c.url))
  assert.ok(submitCall)
  assert.match(submitCall.url, /SubmitUrlbatch\?apikey=test-bing-key/)
  assert.deepEqual(JSON.parse(submitCall.options.body), {
    siteUrl: 'https://619.pp.ua/',
    urlList: ['https://619.pp.ua', 'https://619.pp.ua/article/a']
  })
})

test('submitToBing trims batch to remaining quota from GetUrlSubmissionQuota', async () => {
  const calls = []
  const mockFetcher = async (url, options) => {
    calls.push({ url, options })
    if (/GetUrlSubmissionQuota/.test(url)) {
      return {
        res: { ok: true, status: 200 },
        text: '{"d":{"DailyQuota":2,"MonthlyQuota":100}}'
      }
    }
    return { res: { ok: true, status: 200 }, text: '{"d":null}' }
  }

  const result = await submitToBing({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua/a', 'https://619.pp.ua/b', 'https://619.pp.ua/c'],
    apiKey: 'test-bing-key',
    fetcher: mockFetcher,
    nowMs: 0
  })

  assert.equal(result.ok, true)
  const submitCall = calls.find(c => /SubmitUrlbatch/.test(c.url))
  assert.deepEqual(JSON.parse(submitCall.options.body).urlList, [
    'https://619.pp.ua/a',
    'https://619.pp.ua/b'
  ])
})

test('submitToBing skips cleanly when daily quota is 0', async () => {
  const calls = []
  const mockFetcher = async (url, options) => {
    calls.push({ url, options })
    return {
      res: { ok: true, status: 200 },
      text: '{"d":{"DailyQuota":0,"MonthlyQuota":100}}'
    }
  }

  const result = await submitToBing({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua/a'],
    apiKey: 'test-bing-key',
    fetcher: mockFetcher
  })

  assert.equal(result.ok, true)
  assert.match(result.detail, /quota remaining: 0/)
  assert.equal(calls.length, 1)
})

test('submitToBing retries with smaller batch when SubmitUrlbatch reports remaining quota', async () => {
  const calls = []
  const mockFetcher = async (url, options) => {
    calls.push({ url, options })
    if (/GetUrlSubmissionQuota/.test(url)) {
      return { res: { ok: false, status: 500 }, text: 'error' }
    }
    const payload = JSON.parse(options.body)
    if (payload.urlList.length > 2) {
      return {
        res: { ok: false, status: 400 },
        text: '{"ErrorCode":8,"Message":"ERROR!!! Quota remaining for today: 2, Submitted: 3"}'
      }
    }
    return { res: { ok: true, status: 200 }, text: '{"d":null}' }
  }

  const result = await submitToBing({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua/a', 'https://619.pp.ua/b', 'https://619.pp.ua/c'],
    apiKey: 'test-bing-key',
    fetcher: mockFetcher,
    nowMs: 0
  })

  assert.equal(result.ok, true)
  const submitCalls = calls.filter(c => /SubmitUrlbatch/.test(c.url))
  assert.equal(submitCalls.length, 2)
  assert.deepEqual(JSON.parse(submitCalls[1].options.body).urlList, [
    'https://619.pp.ua/a',
    'https://619.pp.ua/b'
  ])
})

test('submitToIndexNow verifies key file before submitting URLs', async () => {
  const calls = []
  const mockFetcher = async (url, options = {}) => {
    calls.push({ url, options })
    if (url.endsWith('/abc12345.txt')) {
      return { res: { ok: true, status: 200 }, text: 'abc12345\n' }
    }
    return { res: { ok: true, status: 200 }, text: '' }
  }

  const result = await submitToIndexNow({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua/article/a'],
    key: 'abc12345',
    fetcher: mockFetcher
  })

  assert.equal(result.ok, true)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://619.pp.ua/abc12345.txt')
  assert.equal(calls[1].url, 'https://api.indexnow.org/indexnow')
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    host: '619.pp.ua',
    key: 'abc12345',
    keyLocation: 'https://619.pp.ua/abc12345.txt',
    urlList: ['https://619.pp.ua/article/a']
  })
})

test('submitToBaidu posts newline-delimited URLs to Baidu endpoint', async () => {
  let captured = null
  const mockFetcher = async (url, options) => {
    captured = { url, options }
    return { res: { ok: true, status: 200 }, text: '{"success":2,"remain":98}' }
  }

  const result = await submitToBaidu({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua', 'https://619.pp.ua/article/a'],
    token: 'baidu-token',
    fetcher: mockFetcher
  })

  assert.equal(result.ok, true)
  assert.match(captured.url, /data\.zz\.baidu\.com\/urls\?site=https%3A%2F%2F619\.pp\.ua&token=baidu-token/)
  assert.equal(captured.options.body, 'https://619.pp.ua\nhttps://619.pp.ua/article/a')
})
