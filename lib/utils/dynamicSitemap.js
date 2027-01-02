import BLOG from '@/blog.config'
import playbookData from '@/data/seo-playbook-12.json'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import {
  buildSitemapLoc,
  normalizeSitemapBaseUrl,
  normalizeSitemapLocale,
  toSitemapDateString
} from '@/lib/sitemap-utils'
import { extractLangId, extractLangPrefix } from '@/lib/utils/pageId'

export async function buildDynamicSitemapFields() {
  let fields = []
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const siteIds = String(BLOG.NOTION_PAGE_ID || '')
    .split(',')
    .filter(Boolean)
  const firstSiteId = siteIds[0]
  const isCommercialMode = siteMode === 'seo' || siteMode === 'starter'
  const firstSiteData = firstSiteId && !isCommercialMode
    ? await fetchGlobalAllData({
        pageId: extractLangId(firstSiteId),
        from: 'sitemap.xml'
      })
    : null
  const firstLink = resolveSitemapLink(firstSiteData, siteMode)
  const dateNow = toSitemapDateString(new Date())

  if (siteMode === 'seo' || siteMode === 'starter') {
    fields = buildCommercialSitemapFields(siteMode, firstLink, dateNow)
  } else {
    if (!siteIds.length && firstLink) {
      fields.push({
        loc: buildSitemapLoc({ baseUrl: firstLink }),
        lastmod: dateNow,
        changefreq: 'daily',
        priority: '1.0'
      })
    }

    for (let index = 0; index < siteIds.length; index++) {
      const siteId = siteIds[index]
      const locale = extractLangPrefix(siteId)
      const siteData =
        index === 0
          ? firstSiteData
          : await fetchGlobalAllData({
              pageId: extractLangId(siteId),
              from: 'sitemap.xml'
            })
      fields = fields.concat(
        generateLocalesSitemap(
          resolveSitemapLink(siteData, siteMode),
          siteData?.allPages,
          locale
        )
      )
    }

    if (!siteMode) {
      fields = fields.concat(buildPlaybookSitemapFields(firstLink, dateNow))
    }
  }

  return getUniqueFields(fields)
}

export function buildSitemapXml(fields = []) {
  const content = fields
    .map(field =>
      Object.entries(field)
        .filter(([, value]) => Boolean(value))
        .map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`)
        .join('')
    )
    .map(row => `<url>${row}</url>`)
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:mobile="http://www.google.com/schemas/sitemap-mobile/1.0" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${content}\n</urlset>`
}

function resolveSitemapLink(siteData, siteMode) {
  return normalizeSitemapBaseUrl(
    (siteMode ? process.env.NEXT_PUBLIC_LINK : null) ||
      siteData?.NOTION_CONFIG?.LINK ||
      BLOG.LINK ||
      siteData?.siteInfo?.link
  )
}

function buildCommercialSitemapFields(siteMode, link, dateNow) {
  const home = buildSitemapLoc({ baseUrl: link })
  const fields = home
    ? [{ loc: home, lastmod: dateNow, changefreq: 'daily', priority: '1.0' }]
    : []

  if (siteMode === 'seo') {
    fields.push(...buildPlaybookSitemapFields(link, dateNow))
  }

  return fields
}

function buildPlaybookSitemapFields(link, dateNow) {
  const lastmod = toSitemapDateString(playbookData.updatedAt, dateNow)
  return (Array.isArray(playbookData.lessons) ? playbookData.lessons : [])
    .map(lesson => {
      const loc = buildSitemapLoc({
        baseUrl: link,
        slug: `playbook/${lesson.slug}`
      })
      return loc
        ? { loc, lastmod, changefreq: 'weekly', priority: '0.85' }
        : null
    })
    .filter(Boolean)
}

function generateLocalesSitemap(link, allPages, locale) {
  const normalizedLink = normalizeSitemapBaseUrl(link)
  const normalizedLocale = normalizeSitemapLocale(locale)
  const dateNow = toSitemapDateString(new Date())

  const defaultFields = [
    {
      loc: buildSitemapLoc({
        baseUrl: normalizedLink,
        locale: normalizedLocale
      }),
      lastmod: dateNow,
      changefreq: 'daily',
      priority: '1.0'
    },
    {
      loc: buildSitemapLoc({
        baseUrl: normalizedLink,
        locale: normalizedLocale,
        slug: 'archive'
      }),
      lastmod: dateNow,
      changefreq: 'daily',
      priority: '0.6'
    },
    {
      loc: buildSitemapLoc({
        baseUrl: normalizedLink,
        locale: normalizedLocale,
        slug: 'category'
      }),
      lastmod: dateNow,
      changefreq: 'weekly',
      priority: '0.6'
    },
    {
      loc: buildSitemapLoc({
        baseUrl: normalizedLink,
        locale: normalizedLocale,
        slug: 'tag'
      }),
      lastmod: dateNow,
      changefreq: 'weekly',
      priority: '0.6'
    }
  ].filter(field => Boolean(field?.loc))

  const postFields =
    allPages
      ?.filter(p => p.status === 'Published')
      .filter(p => !p.password)
      .filter(p => {
        const slug = String(p.slug || '').trim()
        return slug && !slug.startsWith('http') && !slug.replace(/^\/+/, '').startsWith('#')
      })
      .map(post => {
        const loc = buildSitemapLoc({
          baseUrl: normalizedLink,
          locale: normalizedLocale,
          slug: post?.slug
        })
        if (!loc) return null

        return {
          loc,
          lastmod: toSitemapDateString(
            post?.lastEditedDay || post?.lastEditedDate || post?.publishDay,
            dateNow
          ),
          changefreq: 'weekly',
          priority: '0.8'
        }
      })
      .filter(Boolean) ?? []

  return defaultFields.concat(postFields)
}

function getUniqueFields(fields) {
  const uniqueFieldsMap = new Map()

  fields.forEach(field => {
    const existingField = uniqueFieldsMap.get(field.loc)

    if (
      !existingField ||
      new Date(field.lastmod) > new Date(existingField.lastmod)
    ) {
      uniqueFieldsMap.set(field.loc, field)
    }
  })

  return Array.from(uniqueFieldsMap.values())
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
