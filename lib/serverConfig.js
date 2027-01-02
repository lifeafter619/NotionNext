import BLOG from '@/blog.config'

/**
 * 纯服务端配置读取器（不依赖 React / GlobalContext，可安全用于 App Router Route Handlers、
 * getStaticProps、API Routes 及构建脚本）。
 */
export function getServerConfig(key, defaultValue = null, notionConfig = {}) {
  const rawValue = notionConfig?.[key] ?? BLOG[key] ?? defaultValue

  if (key === 'LINK' && process.env.NEXT_PUBLIC_SITE_MODE) {
    return process.env.NEXT_PUBLIC_LINK?.trim() || rawValue
  }

  if (typeof rawValue !== 'string' || !rawValue) return rawValue

  if (/^\d+$/.test(rawValue)) return Number(rawValue)
  if (rawValue === 'true' || rawValue === 'false') return rawValue === 'true'
  if (rawValue.trim().startsWith('{') || rawValue.trim().startsWith('[')) {
    try {
      return JSON.parse(rawValue)
    } catch {}
  }
  return rawValue
}

/**
 * 宽容布尔值解析（兼容 Notion 表格里常见的是/否/yes/no/1/0/true/false）。
 */
export function parseConfigBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value !== 'string') return Boolean(value)
  switch (value.trim().toLowerCase()) {
    case 'true':
    case '1':
    case 'yes':
    case 'on':
    case 'y':
    case '是':
      return true
    case 'false':
    case '0':
    case 'no':
    case 'off':
    case 'n':
    case '否':
    case '':
      return false
    default:
      return Boolean(fallback)
  }
}
