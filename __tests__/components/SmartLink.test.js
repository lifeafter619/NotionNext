import { act, fireEvent, render, screen } from '@testing-library/react'
import SmartLink from '@/components/SmartLink'
import { __routePrefetchTestHooks } from '@/lib/utils/routePrefetch'

const mockSiteConfig = jest.fn()
const mockPrefetch = jest.fn(() => Promise.resolve())

jest.mock('@/lib/config', () => ({
  siteConfig: (...args) => mockSiteConfig(...args)
}))

jest.mock('next/router', () => ({
  useRouter: () => ({
    asPath: '/',
    query: {},
    prefetch: mockPrefetch
  })
}))

jest.mock('next/link', () => {
  return function MockLink({ href, prefetch, children, ...props }) {
    return (
      <a
        href={typeof href === 'string' ? href : href?.pathname}
        data-prefetch={String(prefetch)}
        {...props}>
        {children}
      </a>
    )
  }
})

describe('SmartLink prefetch policy', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockPrefetch.mockClear()
    __routePrefetchTestHooks.reset()
    mockSiteConfig.mockImplementation((key, fallback) => {
      if (key === 'LINK') return 'https://example.com'
      return fallback
    })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('disables viewport prefetch by default', () => {
    render(<SmartLink href='/article/test'>Article</SmartLink>)

    expect(screen.getByRole('link')).toHaveAttribute('data-prefetch', 'false')
    expect(mockPrefetch).not.toHaveBeenCalled()
  })

  it('prefetches internal routes on hover intent and touchstart', () => {
    render(<SmartLink href='/article/test'>Article</SmartLink>)
    const link = screen.getByRole('link')

    fireEvent.mouseEnter(link)
    act(() => {
      jest.advanceTimersByTime(70)
    })
    expect(mockPrefetch).toHaveBeenCalledWith('/article/test')

    // Deduplicated on subsequent hover/focus
    fireEvent.focus(link)
    expect(mockPrefetch).toHaveBeenCalledTimes(1)
  })

  it('cancels hover prefetch if pointer leaves quickly', () => {
    render(<SmartLink href='/article/fast-leave'>Article</SmartLink>)
    const link = screen.getByRole('link')

    fireEvent.mouseEnter(link)
    fireEvent.mouseLeave(link)
    act(() => {
      jest.advanceTimersByTime(100)
    })
    expect(mockPrefetch).not.toHaveBeenCalled()
  })

  it('prefetches immediately on mouseDown for fast clicks before hover delay finishes', () => {
    render(<SmartLink href='/article/fast-click'>Article</SmartLink>)
    const link = screen.getByRole('link')

    fireEvent.mouseEnter(link)
    fireEvent.mouseDown(link)
    expect(mockPrefetch).toHaveBeenCalledWith('/article/fast-click')
    expect(mockPrefetch).toHaveBeenCalledTimes(1)
  })

  it('allows callers to opt a high-value link into prefetching', () => {
    render(
      <SmartLink href='/article/test' prefetch>
        Article
      </SmartLink>
    )

    expect(screen.getByRole('link')).toHaveAttribute('data-prefetch', 'true')
  })

  it('honors the global prefetch switch', () => {
    mockSiteConfig.mockImplementation((key, fallback) => {
      if (key === 'LINK') return 'https://example.com'
      if (key === 'PREFETCH_LINKS') return true
      return fallback
    })

    render(<SmartLink href='/article/test'>Article</SmartLink>)

    expect(screen.getByRole('link')).toHaveAttribute('data-prefetch', 'true')
  })

  it('encodes internal route segments for static export', () => {
    const previousExportFlag = process.env.NEXT_PUBLIC_STATIC_EXPORT
    process.env.NEXT_PUBLIC_STATIC_EXPORT = 'true'

    try {
      render(<SmartLink href='/article/f**k'>Article</SmartLink>)

      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/article/f%252A%252Ak'
      )
    } finally {
      if (previousExportFlag === undefined) {
        delete process.env.NEXT_PUBLIC_STATIC_EXPORT
      } else {
        process.env.NEXT_PUBLIC_STATIC_EXPORT = previousExportFlag
      }
    }
  })
})
