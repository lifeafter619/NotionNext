import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeSiteUrl,
  parseSitemapXml,
  selectUrlsForSubmission,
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

test('submitToBing posts expected JSON payload to Bing URL Submission API', async () => {
  let captured = null
  const mockFetcher = async (url, options) => {
    captured = { url, options }
    return { res: { ok: true, status: 200 }, text: '{"d":null}' }
  }

  const result = await submitToBing({
    siteUrl: 'https://619.pp.ua',
    urls: ['https://619.pp.ua', 'https://619.pp.ua/article/a'],
    apiKey: 'test-bing-key',
    fetcher: mockFetcher
  })

  assert.equal(result.ok, true)
  assert.match(captured.url, /SubmitUrlbatch\?apikey=test-bing-key/)
  assert.deepEqual(JSON.parse(captured.options.body), {
    siteUrl: 'https://619.pp.ua/',
    urlList: ['https://619.pp.ua', 'https://619.pp.ua/article/a']
  })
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
