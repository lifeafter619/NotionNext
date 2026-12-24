import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildRobotsTxt,
  buildCommercialSitemapUrls,
  buildLlmsTxt,
  buildSecurityHeaders,
  mergeCustomRedirectsText,
  parseCustomRedirects
} from './prepare-site-export.mjs'

test('export robots leaves parameter noindex signals crawlable and declares the sitemap', () => {
  const robots = buildRobotsTxt('https://starter.tangly1024.com')

  assert.match(robots, /User-agent: OAI-SearchBot/)
  assert.match(robots, /User-agent: PerplexityBot/)
  assert.match(robots, /User-agent: Claude-SearchBot/)
  assert.match(robots, /Disallow: \/api\//)
  assert.doesNotMatch(robots, /Disallow: .*\?theme=/i)
  assert.doesNotMatch(robots, /Disallow: .*keyword=/i)
  assert.doesNotMatch(robots, /Disallow: \/orders\/lookup/)
  assert.match(robots, /Sitemap: https:\/\/starter\.tangly1024\.com\/sitemap\.xml/)
  assert.match(robots, /# LLMs: https:\/\/starter\.tangly1024\.com\/llms\.txt/)
})

test('commercial sitemaps only list indexable landing and lesson pages', () => {
  const seoUrls = buildCommercialSitemapUrls(
    'seo',
    'https://seo.example.com/',
    [{ slug: 'lesson-one' }],
    '2026-12-24',
    '2026-12-12'
  )
  const starterUrls = buildCommercialSitemapUrls(
    'starter',
    'https://starter.example.com',
    [],
    '2026-12-23'
  )

  assert.deepEqual(seoUrls.map(({ loc }) => loc), [
    'https://seo.example.com',
    'https://seo.example.com/playbook/lesson-one'
  ])
  assert.deepEqual(seoUrls.map(({ lastmod }) => lastmod), [
    '2026-12-24',
    '2026-12-12'
  ])
  assert.deepEqual(starterUrls.map(({ loc }) => loc), [
    'https://starter.example.com'
  ])
  assert.equal(buildCommercialSitemapUrls('blog', 'https://blog.example.com', [], '2026-12-23'), null)
})

test('opt-in security headers & custom redirects produce nothing when unset', () => {
  assert.deepEqual(parseCustomRedirects(''), [])
  assert.deepEqual(parseCustomRedirects('   '), [])
  assert.equal(buildSecurityHeaders({}), '')
  assert.equal(buildSecurityHeaders({ EXPORT_SECURITY_HEADERS: 'false' }), '')
})

test('parseCustomRedirects parses fragment URLs, defaults status to 302, and rejects malformed lines', () => {
  const input = [
    '# comment line',
    '/website-diagnosis https://store.example.com/#diagnosis?type=website 302',
    '/starter https://store.example.com/',
    '/risk-lab https://risk.example.com/ 301',
    'no-leading-slash https://example.com 302',
    '/bad-status https://example.com 200',
    '/bad-target javascript:alert(1) 302'
  ].join('; ')

  const parsed = parseCustomRedirects(input)
  assert.deepEqual(parsed, [
    {
      source: '/website-diagnosis',
      target: 'https://store.example.com/#diagnosis?type=website',
      status: '302'
    },
    {
      source: '/starter',
      target: 'https://store.example.com/',
      status: '302'
    },
    {
      source: '/risk-lab',
      target: 'https://risk.example.com/',
      status: '301'
    }
  ])

  const merged = mergeCustomRedirectsText(parsed, '/price / 301\n/starter /old 301\n')
  assert.match(merged, /\/website-diagnosis https:\/\/store\.example\.com\/#diagnosis\?type=website 302/)
  assert.match(merged, /\/price \/ 301/)
  assert.doesNotMatch(merged, /\/starter \/old 301/)
})

test('buildSecurityHeaders emits HSTS, nosniff, Referrer-Policy, XFO, and strips newline injection', () => {
  const headers = buildSecurityHeaders({
    EXPORT_SECURITY_HEADERS: 'true',
    EXPORT_X_FRAME_OPTIONS: 'DENY',
    EXPORT_CSP_POLICY: "default-src 'self';\nframe-ancestors 'none'"
  })

  assert.match(headers, /Strict-Transport-Security: max-age=31536000; includeSubDomains/)
  assert.match(headers, /X-Content-Type-Options: nosniff/)
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/)
  assert.match(headers, /X-Frame-Options: DENY/)
  assert.match(headers, /Content-Security-Policy: default-src 'self'; frame-ancestors 'none'/)
})

test('starter llms.txt references Creem and 6 curated offerings cleanly', () => {
  const txt = buildLlmsTxt('starter', 'https://starter.tangly1024.com')
  assert.match(txt, /6 款严选标准化数字商品/)
  assert.match(txt, /\$149/)
  assert.match(txt, /\$19\/月/)
  assert.match(txt, /Creem 自动化履约模板/)
  assert.doesNotMatch(txt, /Lemon Squeezy/i)
})

test('docs llms.txt emits NotionNext manual portal links without blog fallback or Lemon Squeezy copy', () => {
  const txt = buildLlmsTxt('docs', 'https://docs.tangly1024.com')
  assert.match(txt, /NotionNext 官方帮助手册/)
  assert.match(txt, /https:\/\/docs\.tangly1024\.com\//)
  assert.match(txt, /https:\/\/notionnext\.tangly1024\.com/)
  assert.match(txt, /https:\/\/starter\.tangly1024\.com/)
  assert.doesNotMatch(txt, /Blog Matrix/i)
  assert.doesNotMatch(txt, /Lemon Squeezy/i)
})
