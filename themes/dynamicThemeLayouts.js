import { THEME_PAGE_LOADERS } from './themeRegistry'

export const DYNAMIC_THEME_LAYOUTS = THEME_PAGE_LOADERS

export function getDynamicThemeLayout(themeName) {
  return DYNAMIC_THEME_LAYOUTS[themeName] || null
}
