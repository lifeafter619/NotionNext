const { THEMES } = require('@/conf/theme.config')

describe('built-in theme registry', () => {
  it('keeps only the active blog theme', () => {
    expect(THEMES).toEqual(['heo'])
    expect(THEMES).toHaveLength(new Set(THEMES).size)
  })
})
