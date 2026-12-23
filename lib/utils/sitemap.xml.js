import BLOG from '@/blog.config'
import fs from 'fs'
import path from 'path'
import { siteConfig } from '../config'
import {
  buildSitemapLoc,
  normalizeSitemapBaseUrl,
  toSitemapDateString
} from '../sitemap-utils'
/**
 * 生成站点地图
 * @param {*} param0
 */
export function generateSitemapXml({ allPages, NOTION_CONFIG }) {
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const link = normalizeSitemapBaseUrl(
    (siteMode ? process.env.NEXT_PUBLIC_LINK : null) ||
      siteConfig('LINK', BLOG.LINK, NOTION_CONFIG)
  )
  const dateNow = toSitemapDateString(new Date())

  if (siteMode === 'seo') {
    let lessons = []
    try {
      const p = path.resolve(process.cwd(), 'data', 'seo-playbook-12.json')
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'))
        lessons = Array.isArray(parsed.lessons) ? parsed.lessons : []
      }
    } catch {}
    const seoUrls = [
      { loc: buildSitemapLoc({ baseUrl: link }), lastmod: dateNow, changefreq: 'daily', priority: 1.0 },
      { loc: buildSitemapLoc({ baseUrl: link, slug: 'orders/lookup' }), lastmod: dateNow, changefreq: 'weekly' },
      ...lessons.map(l => ({
        loc: buildSitemapLoc({ baseUrl: link, slug: `playbook/${l.slug}` }),
        lastmod: dateNow,
        changefreq: 'weekly'
      }))
    ].filter(item => Boolean(item?.loc))
    const xml = createSitemapXml(seoUrls)
    try {
      fs.writeFileSync('sitemap.xml', xml)
      fs.writeFileSync('./public/sitemap.xml', xml)
    } catch {}
    return
  }

  if (siteMode === 'starter') {
    const starterUrls = [
      { loc: buildSitemapLoc({ baseUrl: link }), lastmod: dateNow, changefreq: 'daily', priority: 1.0 },
      { loc: buildSitemapLoc({ baseUrl: link, slug: 'orders/lookup' }), lastmod: dateNow, changefreq: 'weekly' }
    ].filter(item => Boolean(item?.loc))
    const xml = createSitemapXml(starterUrls)
    try {
      fs.writeFileSync('sitemap.xml', xml)
      fs.writeFileSync('./public/sitemap.xml', xml)
    } catch {}
    return
  }
  const urls = [
    {
      loc: buildSitemapLoc({ baseUrl: link }),
      lastmod: dateNow,
      changefreq: 'daily',
      priority: 1.0
    },
    {
      loc: buildSitemapLoc({ baseUrl: link, slug: 'archive' }),
      lastmod: dateNow,
      changefreq: 'daily',
      priority: 1.0
    },
    {
      loc: buildSitemapLoc({ baseUrl: link, slug: 'category' }),
      lastmod: dateNow,
      changefreq: 'daily'
    },
    {
      loc: buildSitemapLoc({ baseUrl: link, slug: 'tag' }),
      lastmod: dateNow,
      changefreq: 'daily'
    }
  ].filter(item => Boolean(item?.loc))
  // 循环页面生成
  allPages
    ?.filter(post => post?.status === 'Published')
    ?.forEach(post => {
      const loc = buildSitemapLoc({
        baseUrl: link,
        slug: post?.slug
      })
      if (!loc) return

      urls.push({
        loc,
        lastmod: toSitemapDateString(
          post?.lastEditedDay || post?.lastEditedDate || post?.publishDay,
          dateNow
        ),
        changefreq: 'weekly',
        priority: 0.8
      })
    })
  const xml = createSitemapXml(urls)
  try {
    fs.writeFileSync('sitemap.xml', xml)
    fs.writeFileSync('./public/sitemap.xml', xml)
  } catch (error) {
    console.warn('无法写入文件', error)
  }
}

/**
 * 生成站点地图
 * @param {*} urls
 * @returns
 */
function createSitemapXml(urls) {
  let urlsXml = ''
  urls.forEach(u => {
    const priorityTag =
      u.priority !== undefined && u.priority !== null
        ? `\n    <priority>${escapeXml(u.priority)}</priority>`
        : ''
    urlsXml += `<url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${u.changefreq}</changefreq>${priorityTag}
    </url>
    `
  })

  return `
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
    xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"
    xmlns:xhtml="http://www.w3.org/1999/xhtml"
    xmlns:mobile="http://www.google.com/schemas/sitemap-mobile/1.0"
    xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
    ${urlsXml}
    </urlset>
    `
}

/**
 * XML 特殊字符转义；slug 中的 & 等字符不转义会导致整个 sitemap 校验失败
 */
function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
