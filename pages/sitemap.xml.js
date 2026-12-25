// pages/sitemap.xml.js
import BLOG from '@/blog.config'
import playbookData from '@/data/seo-playbook-12.json'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import {
  buildSitemapLoc,
  normalizeSitemapBaseUrl,
  normalizeSitemapLocale,
  toSitemapDateString
} from '@/lib/sitemap-utils'
import { extractLangId, extractLangPrefix } from '@/lib/utils/pageId'
import { getServerSideSitemap } from 'next-sitemap'

export const getServerSideProps = async ctx => {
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
      // 第一个id站点默认语言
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

    // The default site mode also builds these static lesson routes.
    if (!siteMode) {
      fields = fields.concat(buildPlaybookSitemapFields(firstLink, dateNow))
    }
  }

  fields = getUniqueFields(fields)

  // 缓存
  ctx.res.setHeader(
    'Cache-Control',
    'public, s-maxage=3600, stale-while-revalidate=59'
  )
  return getServerSideSitemap(ctx, fields)
}

function resolveSitemapLink(siteData, siteMode) {
  return normalizeSitemapBaseUrl(
    (siteMode ? process.env.NEXT_PUBLIC_LINK : null) ||
      siteConfig('LINK', siteData?.siteInfo?.link || BLOG.LINK, siteData?.NOTION_CONFIG)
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
      // 过滤掉外部链接(http开头)和锚点链接(#开头或/#开头)
      ?.filter(p => {
        const slug = String(p.slug || '').trim()
        return slug && !slug.startsWith('http') && !slug.replace(/^\/+/, '').startsWith('#')
      })
      ?.map(post => {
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
      ?.filter(Boolean) ?? []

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

export default () => {}
