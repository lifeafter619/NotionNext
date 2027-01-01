/* eslint-disable @next/next/no-img-element */
import { act, fireEvent, render, screen } from '@testing-library/react'
import PostHeader from '@/themes/heo/components/PostHeader'

const mockRouterPush = jest.fn()
const mockSetOnLoading = jest.fn()

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/[prefix]/[slug]',
    query: {
      prefix: 'zh-CN',
      slug: 'article/demo',
      existing: '1'
    },
    push: mockRouterPush
  })
}))

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({
    setOnLoading: mockSetOnLoading,
    isDarkMode: false,
    locale: {
      COMMON: {
        WORD_COUNT: 'Words',
        READ_TIME: 'Read',
        MINUTE: 'min'
      }
    }
  })
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn(() => false)
}))

jest.mock('@/components/LazyImage', () => ({
  __esModule: true,
  default: ({ priority, fetchPriority, ...props }) =>
    props.src ? (
      <img
        alt={props.alt || 'cover'}
        data-priority={priority}
        data-fetch-priority={fetchPriority}
        {...props}
      />
    ) : null,
  adjustImgSize: src => src
}))

jest.mock('@/components/NotionIcon', () => () => null)
jest.mock('@/components/WordCount', () => () => null)
jest.mock('@/components/SmartLink', () => {
  return function SmartLink({
    href,
    children,
    passHref: _passHref,
    legacyBehavior: _legacyBehavior,
    ...props
  }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  }
})
jest.mock('@/themes/heo/components/WavesArea', () => () => null)
jest.mock('styled-jsx/style', () => () => null)

describe('heo PostHeader article search', () => {
  beforeEach(() => {
    mockRouterPush.mockClear()
    mockSetOnLoading.mockClear()
    jest.useRealTimers()
  })

  const post = {
    title: 'Demo Post',
    category: 'Tech',
    publishDate: '2026-05-30',
    publishDay: '2026-05-30',
    lastEditedDay: '2026-05-30',
    type: 'Post',
    wordCount: 100,
    readTime: 1,
    tagItems: []
  }

  it('lets the mobile cover grow with the title and keeps touch controls tall', () => {
    const { container } = render(<PostHeader post={post} siteInfo={{}} />)
    expect(container.querySelector('#post-info')).toHaveClass('relative')
    expect(screen.getByRole('heading')).toHaveClass('[overflow-wrap:anywhere]')
    expect(screen.getByRole('slider')).toHaveClass('h-11', 'touch-none')
    expect(screen.getByRole('textbox')).toHaveClass('h-11', 'text-base')
    expect(screen.getByRole('button', { name: '在文中搜索' })).toHaveClass(
      'h-11',
      'w-11'
    )
  })

  it('updates article font size via touch drag and stepper buttons on mobile', () => {
    const rafSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(cb => {
        cb(0)
        return 1
      })

    const article = document.createElement('div')
    article.id = 'notion-article'
    const notion = document.createElement('div')
    notion.className = 'notion'
    article.appendChild(notion)
    document.body.appendChild(article)

    try {
      render(<PostHeader post={post} siteInfo={{}} />)
      const slider = screen.getByRole('slider')
      slider.getBoundingClientRect = () => ({
        left: 0,
        width: 100,
        top: 0,
        height: 44,
        right: 100,
        bottom: 44
      })

      fireEvent.touchStart(slider, { touches: [{ clientX: 100 }] })
      expect(article.style.fontSize).toBe('26px')
      expect(notion.style.fontSize).toBe('26px')
      expect(article.style.getPropertyValue('--heo-article-font-size')).toBe(
        '26px'
      )

      fireEvent.click(screen.getByRole('button', { name: '减小正文字体' }))
      expect(article.style.fontSize).toBe('25px')
      expect(notion.style.fontSize).toBe('25px')
    } finally {
      article.remove()
      rafSpy.mockRestore()
    }
  })

  it('does not submit an article search while Enter is committing IME input', () => {
    const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent')
    try {
      render(<PostHeader post={post} siteInfo={{}} />)

      const input = screen.getByPlaceholderText('在文中搜索...')
      fireEvent.change(input, { target: { value: '中文搜索' } })
      fireEvent.compositionStart(input)
      fireEvent.keyDown(input, {
        key: 'Enter',
        keyCode: 13,
        isComposing: true
      })
      fireEvent.compositionEnd(input)
      fireEvent.keyUp(input, { key: 'Enter', keyCode: 13 })

      expect(mockRouterPush).not.toHaveBeenCalled()
      expect(dispatchEventSpy).not.toHaveBeenCalled()
    } finally {
      dispatchEventSpy.mockRestore()
    }
  })

  it('persists the final font size once after a touch drag', () => {
    const rafSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(cb => {
        cb(0)
        return 1
      })
    const storageSpy = jest.spyOn(Storage.prototype, 'setItem')

    try {
      render(<PostHeader post={post} siteInfo={{}} />)
      const slider = screen.getByRole('slider')
      slider.getBoundingClientRect = () => ({
        left: 0,
        width: 100,
        top: 0,
        height: 44,
        right: 100,
        bottom: 44
      })

      fireEvent.touchStart(slider, { touches: [{ clientX: 20 }] })
      fireEvent.touchMove(slider, { touches: [{ clientX: 60 }] })
      fireEvent.touchMove(slider, { touches: [{ clientX: 90 }] })
      fireEvent.touchEnd(slider)

      expect(storageSpy).toHaveBeenCalledTimes(1)
      expect(storageSpy).toHaveBeenCalledWith('heo-article-font-size', '25')
    } finally {
      storageSpy.mockRestore()
      rafSpy.mockRestore()
    }
  })

  it('updates keyword query with shallow client-side routing when pressing Enter', () => {
    const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent')
    render(<PostHeader post={post} siteInfo={{ pageCover: '/cover.jpg' }} />)

    const input = screen.getByPlaceholderText('在文中搜索...')
    fireEvent.change(input, { target: { value: 'hello 世界' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(mockRouterPush).toHaveBeenCalledWith(
      {
        pathname: '/[prefix]/[slug]',
        query: {
          prefix: 'zh-CN',
          slug: 'article/demo',
          existing: '1',
          keyword: 'hello 世界'
        }
      },
      undefined,
      { shallow: true }
    )
    expect(dispatchEventSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'notionnext:article-search',
        detail: { keyword: 'hello 世界' }
      })
    )
    dispatchEventSpy.mockRestore()
  })

  it('clears loading immediately when no article cover is available', () => {
    render(<PostHeader post={post} siteInfo={{}} />)

    expect(mockSetOnLoading).toHaveBeenCalledWith(false)
  })

  it('clears loading after a cover load safety timeout', () => {
    jest.useFakeTimers()

    render(<PostHeader post={post} siteInfo={{ pageCover: '/cover.jpg' }} />)

    expect(mockSetOnLoading).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1600)

    expect(mockSetOnLoading).toHaveBeenCalledWith(false)
  })

  it('loads the blurred article cover eagerly at low priority so body LCP goes first', () => {
    render(<PostHeader post={post} siteInfo={{ pageCover: '/cover.jpg' }} />)

    const cover = screen.getByAltText('cover')
    expect(cover).toHaveAttribute('loading', 'eager')
    expect(cover).toHaveAttribute('data-fetch-priority', 'low')
  })

  it('uses the page background for the cover backdrop in dark mode', () => {
    const { container } = render(
      <PostHeader
        post={post}
        siteInfo={{ pageCover: '/cover.jpg' }}
        isDarkMode={true}
      />
    )

    expect(container.querySelector('#post-bg')).toHaveStyle(
      '--heo-post-bg-accent: var(--heo-color-bg-dark)'
    )
  })

  it('coalesces article font size updates into one animation frame', () => {
    let animationFrameCallback
    const requestAnimationFrameSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        animationFrameCallback = callback
        return 1
      })
    const cancelAnimationFrameSpy = jest
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => {})

    document.body.insertAdjacentHTML(
      'beforeend',
      '<article id="notion-article"><div class="notion">A</div><div class="notion">B</div></article>'
    )

    render(<PostHeader post={post} siteInfo={{ pageCover: '/cover.jpg' }} />)

    const article = document.getElementById('notion-article')
    const documentQuerySpy = jest.spyOn(document, 'querySelectorAll')
    const articleQuerySpy = jest.spyOn(article, 'querySelectorAll')
    const slider = screen.getByRole('slider')

    fireEvent.change(slider, { target: { value: '19' } })
    fireEvent.change(slider, { target: { value: '20' } })
    fireEvent.change(slider, { target: { value: '21' } })

    expect(documentQuerySpy).not.toHaveBeenCalled()
    expect(articleQuerySpy).not.toHaveBeenCalled()

    act(() => {
      animationFrameCallback()
    })

    expect(documentQuerySpy).not.toHaveBeenCalled()
    expect(articleQuerySpy).toHaveBeenCalledTimes(1)
    expect(article.style.fontSize).toBe('21px')
    expect(article.querySelector('.notion').style.fontSize).toBe('21px')

    requestAnimationFrameSpy.mockRestore()
    cancelAnimationFrameSpy.mockRestore()
  })
})
