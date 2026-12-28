describe('analytics defaults', () => {
  const keys = [
    'NEXT_PUBLIC_ANALYTICS_VERCEL',
    'NEXT_PUBLIC_ANALYTICS_VERCEL_SPEED_INSIGHTS',
    'NEXT_PUBLIC_ANALYTICS_BUSUANZI_ENABLE'
  ]

  afterEach(() => {
    keys.forEach(key => delete process.env[key])
    jest.resetModules()
  })

  it('keeps third-party analytics opt-in for the lite blog', () => {
    const config = require('@/conf/analytics.config')

    expect(config.ANALYTICS_VERCEL).toBe(false)
    expect(config.ANALYTICS_VERCEL_SPEED_INSIGHTS).toBe(false)
    expect(config.ANALYTICS_BUSUANZI_ENABLE).toBe(false)
  })

  it('accepts explicit true values', () => {
    process.env.NEXT_PUBLIC_ANALYTICS_VERCEL = 'true'
    process.env.NEXT_PUBLIC_ANALYTICS_VERCEL_SPEED_INSIGHTS = '1'
    process.env.NEXT_PUBLIC_ANALYTICS_BUSUANZI_ENABLE = 'yes'

    const config = require('@/conf/analytics.config')

    expect(config.ANALYTICS_VERCEL).toBe(true)
    expect(config.ANALYTICS_VERCEL_SPEED_INSIGHTS).toBe(true)
    expect(config.ANALYTICS_BUSUANZI_ENABLE).toBe(true)
  })
})
