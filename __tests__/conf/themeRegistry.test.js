const { THEMES } = require('@/conf/theme.config')
const { THEME_CONFIG_LOADERS } = require('@/themes/themeRegistry')
const { getThemeSwitchMeta } = require('@/conf/themeSwitch.manifest')

describe('built-in theme registry', () => {
  it('keeps heo as the only runtime theme', () => {
    expect(THEMES).toEqual(['heo'])
    expect(THEMES).toHaveLength(new Set(THEMES).size)
  })

  it('exposes every primitive theme setting in its switch-panel config', async () => {
    for (const theme of THEMES) {
      const module = await THEME_CONFIG_LOADERS[theme]()
      const config = module.default || module
      const settingKeys = new Set(
        getThemeSwitchMeta(theme).settings.map(setting => setting.key)
      )

      for (const [key, value] of Object.entries(config)) {
        if (/_COLOR(?:_|$)|_THEME_COLOR(?:_|$)/.test(key)) continue
        if (!['boolean', 'string', 'number'].includes(typeof value)) continue
        expect(settingKeys).toContain(key)
      }
    }
  })
})
