/**
 * 网站字体相关配置
 *
 */
// 单个 URL 保持字符串原样返回（与 NEXT_PUBLIC_FONT_URL 直通语义一致）；
// 逗号分隔或 JSON 数组才解析为数组。两种形态 _document.js / SEO.js 均可处理。
const resolveFontUrls = value => {
  if (!value) return []
  if (Array.isArray(value)) return value.filter(Boolean)

  const text = String(value).trim()
  if (!text) return []

  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      return Array.isArray(parsed) ? parsed.filter(Boolean) : text
    } catch (_) {}
  }

  if (text.includes(',')) {
    return text
      .split(',')
      .map(url => url.trim())
      .filter(Boolean)
  }

  return text
}

const parseBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'boolean') return value
  return String(value).toLowerCase() === 'true'
}

// Keep third-party font requests opt-in because CJK fonts can load many subsets.
const defaultFontUrls = []
const customFontUrls =
  process.env.NEXT_PUBLIC_FONT_URLS ?? process.env.NEXT_PUBLIC_FONT_URL

module.exports = {
  // START ************网站字体*****************
  // ['font-serif','font-sans'] 两种可选，分别是衬线和无衬线: 参考 https://www.jianshu.com/p/55e410bd2115
  // 后面空格隔开的font-light的字体粗细，留空是默认粗细；参考 https://www.tailwindcss.cn/docs/font-weight
  FONT_STYLE: process.env.NEXT_PUBLIC_FONT_STYLE || 'font-sans font-light',
  // Set NEXT_PUBLIC_FONT_URLS or NEXT_PUBLIC_FONT_URL to opt into a web font.
  // A single URL is passed through, while comma-separated URLs and JSON arrays are parsed.
  FONT_URL:
    customFontUrls !== undefined
      ? resolveFontUrls(customFontUrls)
      : defaultFontUrls,

  // 字体优化配置
  FONT_DISPLAY: process.env.NEXT_PUBLIC_FONT_DISPLAY || 'swap',
  FONT_PRELOAD: parseBoolean(process.env.NEXT_PUBLIC_FONT_PRELOAD, true),
  FONT_SUBSET: process.env.NEXT_PUBLIC_FONT_SUBSET || 'chinese-simplified',
  // 无衬线字体 例如'"LXGW WenKai"'
  FONT_SANS: [
    '"LXGW WenKai"',
    '"PingFang SC"',
    '-apple-system',
    'BlinkMacSystemFont',
    '"Hiragino Sans GB"',
    '"Microsoft YaHei"',
    '"Segoe UI Emoji"',
    '"Segoe UI Symbol"',
    '"Segoe UI"',
    '"Noto Sans SC"',
    'HarmonyOS_Regular',
    '"Helvetica Neue"',
    'Helvetica',
    '"Source Han Sans SC"',
    'Arial',
    'sans-serif',
    '"Apple Color Emoji"'
  ],
  // 衬线字体 例如'"LXGW WenKai"'
  FONT_SERIF: [
    '"LXGW WenKai"',
    'Bitter',
    '"Noto Serif SC"',
    'SimSun',
    '"Times New Roman"',
    'Times',
    'serif',
    '"Segoe UI Emoji"',
    '"Segoe UI Symbol"',
    '"Apple Color Emoji"'
  ],
  FONT_AWESOME:
    process.env.NEXT_PUBLIC_FONT_AWESOME_PATH ||
    '/vendor/fontawesome-subset/css/all.min.css' // font-awesome 字体图标地址。默认用 scripts/subset-fontawesome.js 生成的站点子集（36KB vs 全量 386KB）；新增图标后重跑该脚本。可回退 /vendor/fontawesome/css/all.min.css 全量版

  // END ************网站字体*****************
}
