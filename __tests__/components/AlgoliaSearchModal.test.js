import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import AlgoliaSearchModal from '@/components/AlgoliaSearchModal'

// jsdom 未实现 Element.scrollIntoView
Element.prototype.scrollIntoView =
  Element.prototype.scrollIntoView || jest.fn()

const searchMock = jest.fn()
const mockRouterPush = jest.fn()

jest.mock('algoliasearch', () => {
  return jest.fn(() => ({
    initIndex: jest.fn(() => ({
      search: searchMock
    }))
  }))
})

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultVal) => {
    const config = {
      ALGOLIA_APP_ID: 'app-id',
      ALGOLIA_SEARCH_ONLY_APP_KEY: global.__ALGOLIA_SEARCH_KEY__ ?? null,
      ALGOLIA_INDEX: global.__ALGOLIA_INDEX__ ?? null,
      COPILOT_ENABLE: global.__COPILOT_ENABLE__ ?? false,
      SUB_PATH: ''
    }
    return config[key] ?? defaultVal ?? null
  })
}))

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({
    tagOptions: []
  })
}))

jest.mock('next/router', () => ({
  useRouter: () => ({
    route: '/',
    pathname: '/',
    query: {},
    asPath: '/',
    push: mockRouterPush,
    pop: jest.fn(),
    reload: jest.fn(),
    back: jest.fn(),
    prefetch: jest.fn().mockResolvedValue(undefined),
    beforePopState: jest.fn(),
    events: {
      on: jest.fn(),
      off: jest.fn(),
      emit: jest.fn()
    },
    isFallback: false
  })
}))


describe('AlgoliaSearchModal', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    global.__ALGOLIA_SEARCH_KEY__ = null
    global.__ALGOLIA_INDEX__ = null
    searchMock.mockResolvedValue({
      hits: [],
      nbHits: 0,
      nbPages: 0,
      processingTimeMS: 1
    })
    mockRouterPush.mockClear()
  })

  afterEach(() => {
    jest.useRealTimers()
    delete global.__ALGOLIA_SEARCH_KEY__
    delete global.__ALGOLIA_INDEX__
    delete global.__COPILOT_ENABLE__
  })

  it('does not initialize Algolia when public search configuration is incomplete', () => {
    const algoliasearchMock = require('algoliasearch')
    const { container } = render(
      <AlgoliaSearchModal cRef={React.createRef()} />
    )

    expect(container).toBeEmptyDOMElement()
    expect(algoliasearchMock).not.toHaveBeenCalled()
  })

  it('uses the selected search scope for searches typed after filters change', async () => {
    global.__ALGOLIA_SEARCH_KEY__ = 'search-key'
    global.__ALGOLIA_INDEX__ = 'posts'

    render(<AlgoliaSearchModal cRef={React.createRef()} />)

    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true })
    fireEvent.click(screen.getByText('筛选'))
    fireEvent.click(screen.getByText('标题'))
    fireEvent.change(
      screen.getByPlaceholderText('搜索文章标题、内容、标签、分类...'),
      {
        target: { value: 'notion' }
      }
    )

    await act(async () => {
      jest.advanceTimersByTime(1800)
      await Promise.resolve()
    })

    await waitFor(() => expect(searchMock).toHaveBeenCalled())
    expect(searchMock).toHaveBeenLastCalledWith('notion', {
      page: 0,
      hitsPerPage: 10,
      restrictSearchableAttributes: ['title']
    })
  })

  it('opens the result the user clicks even when it is not active yet', async () => {
    global.__ALGOLIA_SEARCH_KEY__ = 'search-key'
    global.__ALGOLIA_INDEX__ = 'posts'
    searchMock.mockResolvedValue({
      hits: [
        { objectID: 'first-id', slug: 'first-post', title: 'First result' },
        { objectID: 'second-id', slug: 'second-post', title: 'Second result' }
      ],
      nbHits: 2,
      nbPages: 1,
      processingTimeMS: 1
    })

    render(<AlgoliaSearchModal cRef={React.createRef()} />)

    // 先用 Ctrl+K 打开弹窗；关闭状态下输入框不在 DOM 中（条件渲染）
    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true })
    fireEvent.change(
      screen.getByPlaceholderText('搜索文章标题、内容、标签、分类...'),
      {
        target: { value: 'notion' }
      }
    )

    await act(async () => {
      jest.advanceTimersByTime(1800)
      await Promise.resolve()
    })

    await screen.findByText('Second result')
    fireEvent.click(screen.getByText('Second result'))

    expect(mockRouterPush).toHaveBeenCalledWith('/second-post?keyword=notion')
  })
  it('positions wrapper above theme headers with safe-area padding and keeps backdrop clickable', () => {
    global.__ALGOLIA_SEARCH_KEY__ = 'search-key'
    global.__ALGOLIA_INDEX__ = 'posts'
    const ref = React.createRef()
    render(<AlgoliaSearchModal cRef={ref} />)
    act(() => ref.current.openSearch())

    const wrapper = document.getElementById('search-wrapper')
    const dialog = screen.getByRole('dialog', { name: '搜索' })
    const backdrop = wrapper.querySelector('.glassmorphism')

    expect(wrapper).toHaveClass(
      'fixed',
      'inset-0',
      'z-[80]',
      'pt-[max(1rem,env(safe-area-inset-top))]',
      'pb-[max(1rem,env(safe-area-inset-bottom))]'
    )
    expect(wrapper).not.toHaveClass('z-30', 'sm:mt-[10vh]')

    expect(dialog).toHaveClass('relative', 'z-10', 'h-auto', 'overflow-hidden')
    expect(dialog.className.split(/\s+/)).not.toContain('dark:bg-')

    const closeButton = screen.getByRole('button', { name: '关闭搜索' })
    expect(closeButton).toHaveClass('p-2')

    expect(backdrop).toBeInTheDocument()
    expect(backdrop).toHaveClass('fixed', 'inset-0', 'z-0')

    fireEvent.click(backdrop)
    expect(wrapper).toHaveClass('invisible')
  })

  it('yields Ctrl+K to Tangly Copilot when COPILOT_ENABLE is enabled while keeping openSearch working', () => {
    global.__ALGOLIA_SEARCH_KEY__ = 'search-key'
    global.__ALGOLIA_INDEX__ = 'posts'
    global.__COPILOT_ENABLE__ = 'true'
    const ref = React.createRef()
    render(<AlgoliaSearchModal cRef={ref} />)

    const wrapper = document.getElementById('search-wrapper')
    expect(wrapper).toHaveClass('invisible')

    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true })
    fireEvent.keyUp(document, { key: 'k', code: 'KeyK', ctrlKey: true })
    expect(wrapper).toHaveClass('invisible')
    expect(mockRouterPush).not.toHaveBeenCalled()

    act(() => ref.current.openSearch())
    expect(wrapper).not.toHaveClass('invisible')
  })
})
