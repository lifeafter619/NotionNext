import BLOG, { LAYOUT_MAPPINGS } from '@/blog.config'
import { THEMES } from '@/conf/theme.config'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { getQueryParam, getQueryVariable } from '../lib/utils'
import { getLayoutLoading } from './themeLoading'
import {
  EmptyBaseLayout,
  EmptyPageLayout,
  REGISTERED_THEMES,
  THEME_BASE_LOADERS,
  THEME_CONFIG_LOADERS,
  THEME_INDEX_LOADERS,
  THEME_LAYOUT_LOADERS,
  THEME_PAGE_LOADERS,
  getResolvedThemeConfigSync,
  setResolvedThemeConfig
} from './themeRegistry'

export { getLayoutLoading, REGISTERED_THEMES }

export { THEMES }

const resolveValidThemeName = themeValue => {
  if (!themeValue || typeof themeValue !== 'string') return null
  const firstTheme = themeValue.split(',')[0].trim().toLowerCase()
  if (!firstTheme) return null
  if (THEMES.includes(firstTheme) && THEME_BASE_LOADERS[firstTheme]) {
    return firstTheme
  }
  return null
}

const normalizeThemeName = themeValue => {
  const defaultTheme = String(BLOG.THEME || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  const safeDefault = THEME_BASE_LOADERS[defaultTheme]
    ? defaultTheme
    : THEME_BASE_LOADERS.example
      ? 'example'
      : REGISTERED_THEMES[0]

  return resolveValidThemeName(themeValue) || safeDefault
}

/**
 * 统一判定当前环境是否允许通过 URL ?theme= 覆盖站点主题。
 * 商业矩阵模式（NEXT_PUBLIC_SITE_MODE 非空）或 THEME_SWITCH 未开启时一律拒绝。
 */
export const isThemeQueryAllowed = notionConfig => {
  if (BLOG.THEME_LOCKED) return false
  const envVal = process.env.NEXT_PUBLIC_THEME_SWITCH
  const themeSwitchCfg =
    envVal !== undefined && envVal !== null && envVal !== ''
      ? envVal
      : (notionConfig?.THEME_SWITCH ?? BLOG.THEME_SWITCH ?? false)
  return (
    (themeSwitchCfg === true || themeSwitchCfg === 'true') &&
    !process.env.NEXT_PUBLIC_SITE_MODE
  )
}

/**
 * 统一解析最终生效主题：
 * 允许时合法 URL ?theme= > NOTION_CONFIG.THEME > fallbackTheme > BLOG.THEME
 */
export const resolveActiveTheme = ({
  asPath,
  notionConfig,
  fallbackTheme
} = {}) => {
  if (isThemeQueryAllowed(notionConfig)) {
    const queryTheme = resolveValidThemeName(getQueryParam(asPath, 'theme'))
    if (queryTheme) {
      return queryTheme
    }
  }
  return normalizeThemeName(notionConfig?.THEME || fallbackTheme || BLOG.THEME)
}

/**
 * Static pages do not know their full URL during prerendering. Keep the
 * server and first client render on the configured theme, then read asPath.
 */
export const useHydratedRouterPath = router => {
  const [asPath, setAsPath] = useState()

  useEffect(() => {
    if (!router?.isReady) return undefined

    const syncThemePath = () => {
      const nextPath = router.asPath
      setAsPath(getQueryParam(nextPath, 'theme') ? nextPath : undefined)
    }

    syncThemePath()
    router.events?.on('routeChangeComplete', syncThemePath)
    return () => router.events?.off('routeChangeComplete', syncThemePath)
  }, [router?.asPath, router?.events, router?.isReady])

  return asPath
}

/**
 * 同步读取已被当前主题 chunk 预加载缓存的 THEME_CONFIG
 */
export const getThemeConfigSync = themeQuery => {
  const themeName = normalizeThemeName(themeQuery)
  return getResolvedThemeConfigSync(themeName)
}

/**
 * 获取主题配置（优先读同步缓存，未命中则通过静态注册表按需异步加载）
 * @param {string} themeQuery - 主题查询参数（支持多个主题用逗号分隔）
 * @returns {Promise<object>} 主题配置对象
 */
export const getThemeConfig = async themeQuery => {
  const themeName = normalizeThemeName(themeQuery)
  const cached = getResolvedThemeConfigSync(themeName)
  if (cached) {
    return cached
  }

  const loadConfig = async name => {
    const loader = THEME_CONFIG_LOADERS[name]
    if (!loader) return null
    try {
      const mod = await loader()
      const cfg = mod?.default || mod || null
      if (cfg && typeof cfg === 'object') {
        setResolvedThemeConfig(name, cfg)
        return cfg
      }
      return null
    } catch (err) {
      console.error(`Failed to load theme config "${name}":`, err)
      return null
    }
  }

  let cfg = await loadConfig(themeName)
  if (cfg) {
    return cfg
  }

  const fallback = normalizeThemeName(BLOG.THEME)
  if (fallback !== themeName) {
    cfg = getResolvedThemeConfigSync(fallback) || (await loadConfig(fallback))
    if (cfg) {
      console.warn(
        `[theme] "${themeName}" config unavailable, using fallback "${fallback}".`
      )
      return cfg
    }
  }

  console.warn('[theme] No theme configuration could be loaded, using empty config.')
  return {}
}

/**
 * 获取全局基础布局（从模块顶层静态注册表直接返回，确保 SSR preloadAll() 生效）
 * @param {string} theme
 */
export const getBaseLayoutByTheme = theme => {
  const normalizedTheme = normalizeThemeName(theme)
  return THEME_BASE_LOADERS[normalizedTheme] || EmptyBaseLayout
}

/**
 * 动态获取布局（保持 SSR 真直出与客户端按需分包）
 * @param {*} props
 */
export const DynamicLayout = props => {
  const { theme, layoutName, NOTION_CONFIG } = props
  const SelectedLayout = useLayoutByTheme({
    layoutName,
    theme,
    notionConfig: NOTION_CONFIG
  })
  return <SelectedLayout {...props} __layoutName={layoutName} />
}

/**
 * 按当前激活主题从静态注册表返回对应的 Loadable 页面组件
 */
export const useLayoutByTheme = ({ layoutName, theme, notionConfig }) => {
  const router = useRouter()
  const asPath = useHydratedRouterPath(router)
  const resolvedTheme = resolveActiveTheme({
    asPath,
    notionConfig,
    fallbackTheme: theme
  })

  if (THEME_LAYOUT_LOADERS[resolvedTheme]?.[layoutName]) {
    return THEME_LAYOUT_LOADERS[resolvedTheme][layoutName]
  }
  if (layoutName === 'LayoutIndex' && THEME_INDEX_LOADERS[resolvedTheme]) {
    return THEME_INDEX_LOADERS[resolvedTheme]
  }
  return THEME_PAGE_LOADERS[resolvedTheme] || EmptyPageLayout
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
    const oppositeMode = resolved ? 'light' : 'dark'
    if (
      !htmlElement.classList.contains(mode) ||
      htmlElement.classList.contains(oppositeMode)
    ) {
      htmlElement.classList.remove(oppositeMode)
      if (!htmlElement.classList.contains(mode)) {
        htmlElement.classList.add(mode)
      }
    }
    if (htmlElement.style.colorScheme !== mode) {
      htmlElement.style.colorScheme = mode
    }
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
