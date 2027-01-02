import dynamic from 'next/dynamic'
import { DefaultLayoutLoading } from './themeLoading'

export const REGISTERED_THEMES = ['heo']

export const EmptyBaseLayout = ({ children }) => <>{children}</>
export const EmptyPageLayout = () => null

const resolvedThemeConfigCache = new Map()

export const getThemeExport = (mod, exportName) => {
  if (mod?.[exportName]) return mod[exportName]
  if (mod?.default?.[exportName]) return mod.default[exportName]
  if (exportName === 'LayoutBase' && typeof mod?.default === 'function') {
    return mod.default
  }
  return null
}

export const setResolvedThemeConfig = (themeName, config) => {
  if (themeName && config && typeof config === 'object') {
    resolvedThemeConfigCache.set(themeName, config)
  }
}

export const getResolvedThemeConfigSync = themeName => {
  if (!themeName) return null
  return resolvedThemeConfigCache.get(themeName) || null
}

/**
 * 将动态导入的主题模块封装为稳定的 React 组件：
 * 1. resolve 时顺带将 THEME_CONFIG 写入同步缓存，供 SSR/水合首帧同步读取
 * 2. 剥离内部调度字段 __layoutName，避免透传到 DOM 或子组件
 */
export const createThemeLayoutWrapper =
  (themeName, fixedLayoutName, emptyLayout) => mod => {
    const themeConfig = getThemeExport(mod, 'THEME_CONFIG')
    if (themeConfig) {
      setResolvedThemeConfig(themeName, themeConfig)
    }

    const ThemeLayoutSlot = props => {
      const { __layoutName, ...rest } = props || {}
      const targetLayoutName = fixedLayoutName || __layoutName || 'LayoutBase'
      const Comp =
        getThemeExport(mod, targetLayoutName) ||
        getThemeExport(mod, 'LayoutSlug') ||
        emptyLayout
      return Comp ? <Comp {...rest} /> : null
    }

    ThemeLayoutSlot.displayName = `ThemeLayoutSlot(${themeName}:${fixedLayoutName || 'dynamic'})`
    return ThemeLayoutSlot
  }

// Per-route split HEO loaders: each route downloads only the layout it renders.
export const THEME_BASE_LOADERS = {
  heo: dynamic(
    () =>
      import('@/themes/heo/layouts/LayoutBase').then(
        createThemeLayoutWrapper('heo', 'LayoutBase', EmptyBaseLayout)
      ),
    { ssr: true }
  )
}

const heoPostListLoader = dynamic(
  () =>
    import('@/themes/heo/layouts/LayoutPostList').then(
      createThemeLayoutWrapper('heo', null, EmptyPageLayout)
    ),
  { ssr: true, loading: DefaultLayoutLoading }
)

const heoSlugLoader = dynamic(
  () =>
    import('@/themes/heo/layouts/LayoutSlug').then(
      createThemeLayoutWrapper('heo', 'LayoutSlug', EmptyPageLayout)
    ),
  { ssr: true, loading: DefaultLayoutLoading }
)

export const THEME_LAYOUT_LOADERS = {
  heo: {
    LayoutIndex: heoPostListLoader,
    LayoutPostList: heoPostListLoader,
    LayoutSlug: heoSlugLoader,
    LayoutArchive: dynamic(
      () =>
        import('@/themes/heo/layouts/LayoutArchive').then(
          createThemeLayoutWrapper('heo', 'LayoutArchive', EmptyPageLayout)
        ),
      { ssr: true, loading: DefaultLayoutLoading }
    ),
    LayoutCategoryIndex: dynamic(
      () =>
        import('@/themes/heo/layouts/LayoutCategoryIndex').then(
          createThemeLayoutWrapper(
            'heo',
            'LayoutCategoryIndex',
            EmptyPageLayout
          )
        ),
      { ssr: true, loading: DefaultLayoutLoading }
    ),
    LayoutTagIndex: dynamic(
      () =>
        import('@/themes/heo/layouts/LayoutTagIndex').then(
          createThemeLayoutWrapper('heo', 'LayoutTagIndex', EmptyPageLayout)
        ),
      { ssr: true, loading: DefaultLayoutLoading }
    ),
    LayoutSearch: dynamic(
      () =>
        import('@/themes/heo/layouts/LayoutSearch').then(
          createThemeLayoutWrapper('heo', 'LayoutSearch', EmptyPageLayout)
        ),
      { ssr: true, loading: DefaultLayoutLoading }
    ),
    Layout404: dynamic(
      () =>
        import('@/themes/heo/layouts/Layout404').then(
          createThemeLayoutWrapper('heo', 'Layout404', EmptyPageLayout)
        ),
      { ssr: true, loading: DefaultLayoutLoading }
    )
  }
}

export const THEME_PAGE_LOADERS = {
  heo: heoSlugLoader
}

export const THEME_INDEX_LOADERS = {
  heo: heoPostListLoader
}

export const THEME_CONFIG_LOADERS = {
  heo: () => import('@/themes/heo/config')
}
