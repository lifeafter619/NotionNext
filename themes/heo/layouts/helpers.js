import { siteConfig } from '@/lib/config'
import { withHeoSubPath } from '../utils/path'

export function getSearchText(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(' ')
  return value ? String(value) : ''
}

export function getFiniteNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

const shanghaiDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

export function formatDate(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''

  const dateParts = shanghaiDateFormatter
    .formatToParts(date)
    .reduce((parts, part) => {
      if (part.type !== 'literal') parts[part.type] = part.value
      return parts
    }, {})
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`
}

export function getPostHref(post) {
  if (post?.href) return withHeoSubPath(post.href)
  if (!post?.slug) return '#'
  const slug = String(post.slug)
  if (/^https?:\/\//i.test(slug)) return slug

  const subPath = siteConfig('SUB_PATH', '') || ''
  const normalizedSlug = slug.startsWith('/') ? slug : `/${slug}`
  return withHeoSubPath(`${subPath}${normalizedSlug}` || '/')
}

export function postHasTag(post, tagName) {
  return Array.isArray(post?.tags) && post.tags.includes(tagName)
}
