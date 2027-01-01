import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SearchHighlightNav from '@/components/SearchHighlightNav'

const mockReplaceSearchResult = jest.fn()
const mockRouterReplace = jest.fn()
let mockRouterQuery = {}
let mockRouterAsPath = '/post'
let mockScrollIntoView = jest.fn()

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/[prefix]/[slug]',
    query: mockRouterQuery,
    asPath: mockRouterAsPath,
    replace: mockRouterReplace
  })
}))

jest.mock('@/components/Mark', () => ({
  __esModule: true,
  default: (...args) => mockReplaceSearchResult(...args)
}))

describe('SearchHighlightNav', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockRouterQuery = { keyword: 'missing' }
    mockRouterAsPath = '/post?keyword=missing'
    mockRouterReplace.mockClear()
    mockReplaceSearchResult.mockReset()
    mockReplaceSearchResult.mockResolvedValue()
    document.body.innerHTML =
      '<article id="notion-article">This article has no matching text.</article>'
    mockScrollIntoView = jest.fn()
    Element.prototype.scrollIntoView = mockScrollIntoView
  })

  afterEach(() => {
    jest.runOnlyPendingTimers()
    jest.useRealTimers()
    document.body.innerHTML = ''
  })

  it('shows a visible search panel for a keyword even when no text matches', async () => {
    render(<SearchHighlightNav />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(screen.getByText('内容定位')).toBeInTheDocument()
    expect(screen.getByText('未找到匹配')).toBeInTheDocument()
  })

  it('preserves a literal percent-encoded sequence already parsed by the router', async () => {
    mockRouterQuery = { keyword: 'foo%20bar' }
    mockRouterAsPath = '/post?keyword=foo%2520bar'

    render(<SearchHighlightNav />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(mockReplaceSearchResult).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'foo%20bar' })
    )
  })

  it('shows the number of matches after article text is highlighted', async () => {
    mockRouterQuery = { keyword: 'needle' }
    document.body.innerHTML =
      '<article id="notion-article">A needle appears here.</article>'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        'A <span class="search-highlight">needle</span> appears here.'
    })

    render(<SearchHighlightNav initialKeyword='needle' />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(screen.getByText('内容定位')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(mockScrollIntoView).toHaveBeenCalled()
  })

  it('scrolls to the first result for a keyword from the initial URL', async () => {
    mockRouterQuery = { keyword: 'needle' }
    mockRouterAsPath = '/post?keyword=needle'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        'A <span class="search-highlight">needle</span> appears here.'
    })

    render(<SearchHighlightNav />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(screen.getByText('1/1')).toBeInTheDocument()
    expect(document.querySelector('.search-highlight')).toHaveClass('ring-2')
    expect(mockScrollIntoView).toHaveBeenCalled()
  })

  it('scrolls through the containing article chunk before the first result', async () => {
    mockRouterQuery = { keyword: 'needle' }
    mockRouterAsPath = '/post?keyword=needle'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        '<div class="notion-section-chunk"><span class="search-highlight">needle</span></div>'
    })
    const rafSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback(0)
        return 1
      })

    try {
      render(<SearchHighlightNav initialKeyword='needle' />)

      await act(async () => {
        jest.advanceTimersByTime(1000)
        await Promise.resolve()
      })

      expect(mockScrollIntoView.mock.calls).toEqual([
        [{ behavior: 'auto', block: 'start' }],
        [{ behavior: 'smooth', block: 'center' }]
      ])
    } finally {
      rafSpy.mockRestore()
    }
  })

  it('keeps long-article URL matches highlighted without a cold-load scroll', async () => {
    mockRouterQuery = { keyword: 'needle' }
    mockRouterAsPath = '/post?keyword=needle'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        '<div class="notion-section-chunk"><span class="search-highlight">needle</span></div>'
    })

    render(<SearchHighlightNav />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(screen.getByText('1/1')).toBeInTheDocument()
    expect(document.querySelector('.search-highlight')).toHaveClass('ring-2')
    expect(mockScrollIntoView).not.toHaveBeenCalled()
  })

  it('starts article search from the browser search event', async () => {
    mockRouterQuery = {}
    document.body.innerHTML =
      '<article id="notion-article">A dispatched keyword appears here.</article>'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        'A <span class="search-highlight">dispatched</span> keyword appears here.'
    })

    render(<SearchHighlightNav />)

    act(() => {
      window.dispatchEvent(
        new CustomEvent('notionnext:article-search', {
          detail: { keyword: 'dispatched' }
        })
      )
    })

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    expect(screen.getByText('内容定位')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(mockScrollIntoView).toHaveBeenCalled()
  })

  it('clears a browser event keyword when navigating to another route', async () => {
    mockRouterQuery = {}
    mockRouterAsPath = '/post-a'
    const { rerender } = render(<SearchHighlightNav />)

    act(() => {
      window.dispatchEvent(
        new CustomEvent('notionnext:article-search', {
          detail: { keyword: 'transient' }
        })
      )
    })

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })
    expect(screen.getByText('内容定位')).toBeInTheDocument()

    mockRouterAsPath = '/post-b'
    rerender(<SearchHighlightNav />)

    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.queryByText('内容定位')).not.toBeInTheDocument()
    expect(document.querySelectorAll('.search-highlight')).toHaveLength(0)
  })

  it('cleans up drag listeners when unmounted during a drag', async () => {
    const addEventListenerSpy = jest.spyOn(document, 'addEventListener')
    const removeEventListenerSpy = jest.spyOn(document, 'removeEventListener')

    const { unmount } = render(<SearchHighlightNav />)

    await act(async () => {
      jest.advanceTimersByTime(1000)
      await Promise.resolve()
    })

    fireEvent.mouseDown(screen.getByText('内容定位'), {
      clientX: 120,
      clientY: 160
    })

    const mouseMoveHandler = addEventListenerSpy.mock.calls.find(
      ([eventName]) => eventName === 'mousemove'
    )?.[1]
    const mouseUpHandler = addEventListenerSpy.mock.calls.find(
      ([eventName]) => eventName === 'mouseup'
    )?.[1]

    unmount()

    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      'mousemove',
      mouseMoveHandler
    )
    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      'mouseup',
      mouseUpHandler
    )
  })

  it('highlights immediately on first mount with initialKeyword and renders mobile bottom locator controls', async () => {
    mockRouterQuery = {}
    mockRouterAsPath = '/post'
    const article = document.getElementById('notion-article')
    article.textContent = 'First match alpha and second alpha'
    mockReplaceSearchResult.mockImplementation(async ({ doms }) => {
      doms.innerHTML =
        'First match <span class="search-highlight">alpha</span> and second <span class="search-highlight">alpha</span>'
    })

    const rafSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(cb => {
        cb(0)
        return 1
      })

    try {
      render(<SearchHighlightNav initialKeyword='alpha' />)

      await waitFor(() => {
        expect(screen.getByText('1/2')).toBeInTheDocument()
      })
      expect(
        screen.getByRole('region', { name: '文中搜索与定位' })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: '上一个匹配' })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: '下一个匹配' })
      ).toBeInTheDocument()
    } finally {
      rafSpy.mockRestore()
    }
  })
})
