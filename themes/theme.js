import BLOG, { LAYOUT_MAPPINGS } from '@/blog.config'
import { THEMES } from '@/conf/theme.config'
import { useRouter } from 'next/router'
import { getQueryParam, getQueryVariable } from '../lib/utils'
import { getDynamicThemeLayout } from './dynamicThemeLayouts'

export { THEMES } from '@/conf/theme.config'

const TANGLY_AMBIENT_GLOW_STYLE = {
  background: [
    'radial-gradient(circle at 22% 28%, rgba(255, 90, 31, 0.34), transparent 46%)',
    'radial-gradient(circle at 76% 24%, rgba(255, 179, 71, 0.22), transparent 42%)',
    'radial-gradient(circle at 64% 76%, rgba(29, 58, 138, 0.4), transparent 50%)',
    'radial-gradient(circle at 20% 78%, rgba(15, 181, 166, 0.22), transparent 44%)',
    '#07070a'
  ].join(', ')
}

const TanglyIndexLoading = () => (
  <section
    data-loading-theme='tangly'
    data-loading-layout='LayoutIndex'
    aria-hidden='true'
    className='relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden border-b border-white/[0.08] bg-[#07070a] pt-[6.5rem] pb-[clamp(2.5rem,6vh,4.5rem)]'>
    <div
      className='pointer-events-none absolute -inset-[10%] z-0'
      style={TANGLY_AMBIENT_GLOW_STYLE}
    />
  </section>
)

const TanglyPageLoading = () => (
  <div
    data-loading-theme='tangly'
    data-loading-layout='page'
    aria-hidden='true'
    className='min-h-screen w-full bg-[#07070a] px-6 py-16'
  />
)

const EditorialIndexLoading = () => (
  <div
    data-loading-theme='editorial'
    data-loading-layout='LayoutIndex'
    aria-hidden='true'
    className='min-h-[85vh] w-full bg-[#f7f6f3] dark:bg-[#07070a]'
  />
)

const EditorialPageLoading = () => (
  <div
    data-loading-theme='editorial'
    data-loading-layout='page'
    aria-hidden='true'
    className='min-h-screen w-full bg-[#f7f6f3] px-5 py-12 sm:px-8 dark:bg-[#07070a]'
  />
)

const MagzinePageLoading = () => (
  <div
    data-loading-theme='magzine'
    data-loading-layout='page'
    className='min-h-screen w-full bg-[#f6f6f1] dark:bg-black'
  />
)

const MagzineIndexLoading = () => (
  <div
    data-loading-theme='magzine'
    data-loading-layout='LayoutIndex'
    className='pt-10 md:pt-18 w-full bg-[#f6f6f1] dark:bg-black'
  />
)

const DefaultLayoutLoading = () => (
  <div
    data-loading-theme='default'
    data-loading-layout='page'
    aria-hidden='true'
    className='min-h-[75vh] w-full bg-transparent px-6 py-16'
  />
)

export const getLayoutLoading = (themeName, layoutName) => {
  const resolvedTheme = String(themeName || BLOG.THEME || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  const isIndex = layoutName === 'LayoutIndex'

  if (resolvedTheme === 'tangly') {
    return isIndex ? TanglyIndexLoading : TanglyPageLoading
  }
  if (resolvedTheme === 'editorial') {
    return isIndex ? EditorialIndexLoading : EditorialPageLoading
  }
  if (resolvedTheme === 'magzine') {
    return isIndex ? MagzineIndexLoading : MagzinePageLoading
  }
  return DefaultLayoutLoading
}

const normalizeThemeName = themeValue => {
  if (!themeValue || typeof themeValue !== 'string') return BLOG.THEME
  const firstTheme = themeValue.split(',')[0].trim()
  if (!firstTheme) return BLOG.THEME
  return THEMES.includes(firstTheme) ? firstTheme : BLOG.THEME
}

const getThemeExport = (mod, exportName) => {
  if (mod?.[exportName]) return mod[exportName]
  if (mod?.default?.[exportName]) return mod.default[exportName]
  if (exportName === 'LayoutBase' && typeof mod?.default === 'function') {
    return mod.default
  }
  return null
}

async function importThemeConfig(themeFolderName) {
  try {
    const mod = await import(`@/themes/${themeFolderName}`)
    return getThemeExport(mod, 'THEME_CONFIG')
  } catch (err) {
    console.error(`Failed to load theme config "${themeFolderName}":`, err)
    return null
  }
}

/**
 * 获取主题配置（始终动态加载，与运行时 BLOG.THEME / URL ?theme 一致；不依赖编译期别名）。
 * @param {string} themeQuery - 主题查询参数（支持多个主题用逗号分隔）
 * @returns {Promise<object|null>} 主题配置对象
 */
export const getThemeConfig = async themeQuery => {
  const themeName = normalizeThemeName(themeQuery)
  let cfg = await importThemeConfig(themeName)
  if (cfg) {
    return cfg
  }
  const fallback = normalizeThemeName(BLOG.THEME)
  if (fallback !== themeName) {
    cfg = await importThemeConfig(fallback)
    if (cfg) {
      console.warn(
        `[theme] "${themeName}" config unavailable, using fallback "${fallback}".`
      )
      return cfg
    }
  }
  console.warn(
    '[theme] No theme configuration could be loaded, using empty config.'
  )
  return {}
}

/**
 * 获取当前主题（query 主题优先，且做合法性校验）
 */
const getCurrentTheme = (router, fallbackTheme) => {
  if (!BLOG.THEME_LOCKED) {
    const queryTheme = getQueryParam(router?.asPath, 'theme')
    if (queryTheme) {
      return normalizeThemeName(queryTheme)
    }
  }
  return normalizeThemeName(fallbackTheme || BLOG.THEME)
}

/**
 * 加载全局布局
 * @param {*} theme
 * @returns
 */
export const getBaseLayoutByTheme = theme => {
  const normalizedTheme = normalizeThemeName(theme)
  return (
    getDynamicThemeLayout(normalizedTheme) ||
    getDynamicThemeLayout(normalizeThemeName(BLOG.THEME))
  )
}

/**
 * 动态获取布局
 * @param {*} props
 */
export const DynamicLayout = props => {
  const { theme, layoutName } = props
  const SelectedLayout = useLayoutByTheme({ layoutName, theme })
  return <SelectedLayout {...props} />
}

/**
 * 加载主题文件
 * @param {*} layoutName
 * @param {*} theme
 * @returns
 */
export const useLayoutByTheme = ({ layoutName, theme }) => {
  const router = useRouter()
  const themeQuery = getCurrentTheme(router, theme)

  return (
    getDynamicThemeLayout(themeQuery) ||
    getDynamicThemeLayout(normalizeThemeName(BLOG.THEME))
  )
}

/**
 * 根据路径 获取对应的layout名称
 * @param {*} path
 * @returns
 */
const getLayoutNameByPath = path => {
  const layoutName = LAYOUT_MAPPINGS[path] || 'LayoutSlug'
  //   console.log('path-layout',path,layoutName)
  return layoutName
}

export const APPEARANCE_MODE = Object.freeze({
  LIGHT: 'light',
  SYSTEM: 'system',
  DARK: 'dark'
})

/**
 * Normalize legacy boolean/auto values into the three supported UI modes.
 */
export const normalizeAppearanceMode = (
  value,
  fallback = APPEARANCE_MODE.SYSTEM
) => {
  if (value === true) return APPEARANCE_MODE.DARK
  if (value === false) return APPEARANCE_MODE.LIGHT

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'true' || normalized === APPEARANCE_MODE.DARK) {
      return APPEARANCE_MODE.DARK
    }
    if (normalized === 'false' || normalized === APPEARANCE_MODE.LIGHT) {
      return APPEARANCE_MODE.LIGHT
    }
    if (normalized === 'auto' || normalized === APPEARANCE_MODE.SYSTEM) {
      return APPEARANCE_MODE.SYSTEM
    }
  }

  return fallback
}

const applyResolvedDarkMode = (isDarkMode, updateDarkMode) => {
  const resolved = Boolean(isDarkMode)
  updateDarkMode(resolved)
  const htmlElement = document.documentElement
  if (htmlElement) {
    const mode = resolved ? 'dark' : 'light'
    htmlElement.classList.remove('dark', 'light')
    htmlElement.classList.add(mode)
    htmlElement.style.colorScheme = mode
  }
  return resolved
}

export const applyAppearanceMode = (appearanceMode, updateDarkMode) => {
  const normalizedMode = normalizeAppearanceMode(appearanceMode)
  const isDarkMode =
    normalizedMode === APPEARANCE_MODE.DARK ||
    (normalizedMode === APPEARANCE_MODE.SYSTEM && isPreferDark())
  applyResolvedDarkMode(isDarkMode, updateDarkMode)
  return normalizedMode
}

/**
 * Initialize appearance with query > saved preference > configured default.
 */
export const initDarkMode = (
  updateDarkMode,
  defaultDarkMode,
  updateAppearanceMode
) => {
  let appearanceMode = normalizeAppearanceMode(defaultDarkMode)
  const savedMode = loadDarkModeFromLocalStorage()
  if (savedMode !== null) {
    appearanceMode = normalizeAppearanceMode(savedMode, appearanceMode)
  }

  const queryMode = getQueryVariable('mode')
  if (queryMode) {
    appearanceMode = normalizeAppearanceMode(queryMode, appearanceMode)
  }

  const isDarkMode =
    appearanceMode === APPEARANCE_MODE.DARK ||
    (appearanceMode === APPEARANCE_MODE.SYSTEM && isPreferDark())
  applyResolvedDarkMode(isDarkMode, updateDarkMode)
  updateAppearanceMode?.(appearanceMode)
  return isDarkMode
}

/**
 * Follow operating-system changes while system mode is selected.
 */
export const subscribeToSystemAppearance = updateDarkMode => {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return () => {}
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  const handleChange = event => {
    applyResolvedDarkMode(Boolean(event.matches), updateDarkMode)
  }

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener?.('change', handleChange)
  }

  mediaQuery.addListener?.(handleChange)
  return () => mediaQuery.removeListener?.(handleChange)
}

/**
 * Whether the operating system currently prefers a dark color scheme.
 */
export function isPreferDark() {
  return Boolean(
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

/**
 * 读取深色模式
 * @returns {*}
 */
export const loadDarkModeFromLocalStorage = () => {
  try {
    return localStorage.getItem('darkMode')
  } catch {
    return null
  }
}

/**
 * 保存深色模式
 * @param newTheme
 */
export const saveDarkModeToLocalStorage = newTheme => {
  try {
    localStorage.setItem('darkMode', normalizeAppearanceMode(newTheme))
  } catch {}
}
