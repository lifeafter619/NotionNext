import dynamic from 'next/dynamic'

const EmptyBaseLayout = ({ children }) => <>{children}</>
const EmptyPageLayout = () => null

const ThemeLayoutLoading = () => (
  <div
    data-theme-layout-loading
    aria-hidden='true'
    className='min-h-screen w-full bg-[#f6f6f1] dark:bg-black'
  />
)

function getThemeExport(mod, exportName) {
  if (mod?.[exportName]) return mod[exportName]
  if (mod?.default?.[exportName]) return mod.default[exportName]
  if (exportName === 'LayoutBase' && typeof mod?.default === 'function') {
    return mod.default
  }
  return null
}

function resolveThemeModule(mod) {
  const ThemeLayout = props => {
    const layoutName = props.layoutName || 'LayoutBase'
    const Layout =
      getThemeExport(mod, layoutName) ||
      (layoutName === 'LayoutBase'
        ? EmptyBaseLayout
        : getThemeExport(mod, 'LayoutSlug') || EmptyPageLayout)
    return <Layout {...props} />
  }
  ThemeLayout.displayName = 'HeoThemeLayout'
  return ThemeLayout
}

// The slim blog branch keeps one runtime theme entry.
export const DYNAMIC_THEME_LAYOUTS = {
  heo: dynamic(
    () => import('@/themes/heo').then(resolveThemeModule),
    { ssr: true, loading: ThemeLayoutLoading }
  )
}

export function getDynamicThemeLayout(themeName) {
  return DYNAMIC_THEME_LAYOUTS[themeName] || null
}
