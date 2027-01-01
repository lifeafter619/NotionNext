import { render, screen } from '@testing-library/react'
import BlogPostListScroll from '@/themes/heo/components/BlogPostListScroll'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultValue) => {
    if (key === 'POSTS_PER_PAGE') return 10
    if (key === 'HEO_HOME_POST_TWO_COLS') return false
    if (key === 'HEO_POST_LIST_COVER') return true
    if (key === 'HEO_POST_LIST_PREVIEW') return false
    return defaultValue ?? null
  })
}))

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({
    NOTION_CONFIG: {},
    locale: {
      COMMON: {
        MORE: 'More',
        NO_MORE: 'No more'
      }
    }
  })
}))

jest.mock('@/themes/heo/components/BlogPostCard', () => {
  const actual = jest.requireActual('@/themes/heo/components/BlogPostCard')
  return {
    __esModule: true,
    getPostCardCoverPreset: actual.getPostCardCoverPreset,
    hasVisiblePostCardCover: actual.hasVisiblePostCardCover,
    default: function BlogPostCard({ index, post, prioritizeCover }) {
      return (
        <article
          data-index={index}
          data-prioritize={String(prioritizeCover)}>
          {post.title}
        </article>
      )
    }
  }
})

jest.mock('@/themes/heo/components/BlogPostListEmpty', () => {
  return function BlogPostListEmpty() {
    return <div>Empty</div>
  }
})

describe('heo BlogPostListScroll', () => {
  it('does not attach a scroll listener when there are no more posts', () => {
    const addEventListenerSpy = jest.spyOn(window, 'addEventListener')

    render(
      <BlogPostListScroll
        posts={[
          {
            id: 'post-1',
            title: 'Post 1'
          }
        ]}
      />
    )

    expect(addEventListenerSpy).not.toHaveBeenCalledWith(
      'scroll',
      expect.any(Function),
      expect.anything()
    )
    expect(screen.getByRole('button', { name: 'No more' })).toBeDisabled()
  })

  it('uses IntersectionObserver when available and falls back to passive scroll otherwise', () => {
    const observe = jest.fn()
    const disconnect = jest.fn()
    const OriginalIntersectionObserver = global.IntersectionObserver
    global.IntersectionObserver = jest.fn(() => ({ observe, disconnect }))
    const posts = Array.from({ length: 11 }, (_, index) => ({
      id: `post-${index}`,
      title: `Post ${index}`
    }))

    try {
      const { unmount } = render(<BlogPostListScroll posts={posts} />)
      expect(observe).toHaveBeenCalledTimes(1)
      unmount()
      expect(disconnect).toHaveBeenCalledTimes(1)

      global.IntersectionObserver = undefined
      const addEventListenerSpy = jest.spyOn(window, 'addEventListener')
      render(<BlogPostListScroll posts={posts} />)
      expect(addEventListenerSpy).toHaveBeenCalledWith(
        'scroll',
        expect.any(Function),
        { passive: true }
      )
      addEventListenerSpy.mockRestore()
    } finally {
      global.IntersectionObserver = OriginalIntersectionObserver
    }
  })

  it('does not prefetch covers from not-yet-rendered pages', () => {
    const {
      __imagePrefetchQueueTestHooks
    } = require('@/lib/utils/imagePrefetchQueue')
    __imagePrefetchQueueTestHooks.reset()

    // 未渲染分页不应在首屏 load 后继续抢占图片带宽。
    const posts = Array.from({ length: 13 }, (_, index) => ({
      id: `post-${index}`,
      title: `Post ${index}`,
      pageCoverThumbnail: `https://example.com/cover-${index}.jpg?width=1080`
    }))

    render(<BlogPostListScroll posts={posts} />)

    expect(__imagePrefetchQueueTestHooks.state().pending).toBe(0)
    __imagePrefetchQueueTestHooks.reset()
  })

  it('prioritizes the first visible cover in the rendered page by default', () => {
    const { container } = render(
      <BlogPostListScroll
        posts={[
          { id: 'post-1', title: 'Post 1' },
          {
            id: 'post-2',
            title: 'Post 2',
            pageCoverThumbnail: 'https://example.com/cover.jpg'
          },
          {
            id: 'post-3',
            title: 'Post 3',
            pageCoverThumbnail: 'https://example.com/cover-3.jpg'
          }
        ]}
      />
    )

    expect(
      [...container.querySelectorAll('article')].map(
        node => node.dataset.prioritize
      )
    ).toEqual(['false', 'true', 'false'])
  })

  it('keeps cover priority disabled when requested', () => {
    render(
      <BlogPostListScroll
        posts={[
          {
            id: 'post-1',
            title: 'Post 1',
            pageCoverThumbnail: 'https://example.com/cover.jpg'
          }
        ]}
        prioritizeFirstCover={false}
      />
    )

    expect(screen.getByText('Post 1')).toHaveAttribute(
      'data-prioritize',
      'false'
    )
  })
})
