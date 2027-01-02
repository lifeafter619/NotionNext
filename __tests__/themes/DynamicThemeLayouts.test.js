import { THEMES } from '@/conf/theme.config'
import {
  DYNAMIC_THEME_LAYOUTS,
  getDynamicThemeLayout
} from '@/themes/dynamicThemeLayouts'
import { THEME_PAGE_LOADERS } from '@/themes/themeRegistry'

describe('dynamic theme layout registry', () => {
  it('reuses the heo page loader as the only runtime theme entry', () => {
    expect(THEMES).toEqual(['heo'])
    expect(DYNAMIC_THEME_LAYOUTS).toBe(THEME_PAGE_LOADERS)
    expect(Object.keys(DYNAMIC_THEME_LAYOUTS)).toEqual(['heo'])
  })

  it('returns the registered component without creating it during render', () => {
    for (const theme of THEMES) {
      expect(getDynamicThemeLayout(theme)).toBe(DYNAMIC_THEME_LAYOUTS[theme])
    }
    expect(getDynamicThemeLayout('missing-theme')).toBeNull()
  })
})
