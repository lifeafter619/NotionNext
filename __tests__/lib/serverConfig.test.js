import { getServerConfig, parseConfigBoolean } from '@/lib/serverConfig'

describe('serverConfig utilities', () => {
  it('parses numbers, booleans, and JSON from notionConfig without React context', () => {
    expect(getServerConfig('CUSTOM_NUM', 0, { CUSTOM_NUM: '42' })).toBe(42)
    expect(getServerConfig('CUSTOM_BOOL', false, { CUSTOM_BOOL: 'true' })).toBe(true)
    expect(getServerConfig('CUSTOM_FALSE', true, { CUSTOM_FALSE: 'false' })).toBe(false)
    expect(
      getServerConfig('CUSTOM_JSON', {}, { CUSTOM_JSON: '{"a":1}' })
    ).toEqual({ a: 1 })
    expect(getServerConfig('MISSING_KEY', 'fallback', {})).toBe('fallback')
  })

  it('parses loose boolean config values', () => {
    expect(parseConfigBoolean('是')).toBe(true)
    expect(parseConfigBoolean('yes')).toBe(true)
    expect(parseConfigBoolean('否')).toBe(false)
    expect(parseConfigBoolean('0')).toBe(false)
    expect(parseConfigBoolean('unknown', true)).toBe(true)
  })
})
