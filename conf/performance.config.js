/**
 * 性能优化配置
 */
const parseBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'boolean') return value
  return String(value).toLowerCase() === 'true'
}

module.exports = {
  // 预加载配置
  PRELOAD_CRITICAL_RESOURCES:
    parseBoolean(process.env.NEXT_PUBLIC_PRELOAD_CRITICAL_RESOURCES, true),

  // 懒加载配置
  LAZY_LOAD_IMAGES: parseBoolean(process.env.NEXT_PUBLIC_LAZY_LOAD_IMAGES, true),
  // 懒加载图片提前加载的视口边距：距离进入视口还有 600px 时就开始加载，
  // 减少用户滚动时看到占位图的概率
  LAZY_LOAD_THRESHOLD: process.env.NEXT_PUBLIC_LAZY_LOAD_THRESHOLD || '600px',

  // 整页图片预取默认关闭，避免首屏结束前后批量下载视口外图片。
  // 需要用带宽换滚动体验时可通过环境变量显式开启。
  IMAGE_PREFETCH_ENABLE: parseBoolean(
    process.env.NEXT_PUBLIC_IMAGE_PREFETCH_ENABLE,
    false
  ),
  // 预取并发上限，避免占满连接池、对低端设备造成解码压力
  IMAGE_PREFETCH_CONCURRENCY:
    process.env.NEXT_PUBLIC_IMAGE_PREFETCH_CONCURRENCY || 4,

  // 代码分割配置
  ENABLE_CODE_SPLITTING: parseBoolean(process.env.NEXT_PUBLIC_ENABLE_CODE_SPLITTING, true),
  CHUNK_SIZE_LIMIT: process.env.NEXT_PUBLIC_CHUNK_SIZE_LIMIT || 244000, // 244KB
  THEME_LOCKED: parseBoolean(
    process.env.NEXT_PUBLIC_THEME_LOCKED,
    process.env.NODE_ENV === 'production'
  ), // 生产默认固定主题，测试和开发可按原契约切换

  // 缓存配置
  BROWSER_CACHE_TTL: process.env.NEXT_PUBLIC_BROWSER_CACHE_TTL || 86400, // 24小时
  CDN_CACHE_TTL: process.env.NEXT_PUBLIC_CDN_CACHE_TTL || 604800, // 7天

  // 压缩配置
  ENABLE_GZIP: parseBoolean(process.env.NEXT_PUBLIC_ENABLE_GZIP, true),
  ENABLE_BROTLI: parseBoolean(process.env.NEXT_PUBLIC_ENABLE_BROTLI, true),

  // 字体优化
  FONT_DISPLAY: process.env.NEXT_PUBLIC_FONT_DISPLAY || 'swap',
  PRELOAD_FONTS: parseBoolean(process.env.NEXT_PUBLIC_PRELOAD_FONTS, true),

  // 第三方脚本优化
  DEFER_THIRD_PARTY_SCRIPTS:
    parseBoolean(process.env.NEXT_PUBLIC_DEFER_THIRD_PARTY_SCRIPTS, true),

  // 图片优化
  WEBP_SUPPORT: parseBoolean(process.env.NEXT_PUBLIC_WEBP_SUPPORT, true),
  AVIF_SUPPORT: parseBoolean(process.env.NEXT_PUBLIC_AVIF_SUPPORT, true),

  // 预取配置
  // 大列表默认关闭视口自动预取；Next.js Pages Router 仍会在悬停时按意图预取。
  PREFETCH_LINKS: parseBoolean(process.env.NEXT_PUBLIC_PREFETCH_LINKS, false),
  PREFETCH_IMAGES: parseBoolean(process.env.NEXT_PUBLIC_PREFETCH_IMAGES, false),

  // 性能监控
  ENABLE_WEB_VITALS: parseBoolean(process.env.NEXT_PUBLIC_ENABLE_WEB_VITALS, true),
  PERFORMANCE_BUDGET: {
    FCP: 1800, // First Contentful Paint (ms)
    LCP: 2500, // Largest Contentful Paint (ms)
    FID: 100, // First Input Delay (ms)
    CLS: 0.1 // Cumulative Layout Shift
  }
}
