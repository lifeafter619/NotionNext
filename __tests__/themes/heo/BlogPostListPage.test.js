import { render, screen } from '@testing-library/react'
import BlogPostListPage from '@/themes/heo/components/BlogPostListPage'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultValue) => {
    if (key === 'POSTS_PER_PAGE') return 10
    if (key === 'HEO_HOME_POST_TWO_COLS') return false
    return defaultValue ?? null
  })
}))

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({
    NOTION_CONFIG: {}
  })
}))

jest.mock('@/themes/heo/components/BlogPostCard', () => {
  return {
    __esModule: true,
    hasVisiblePostCardCover: post => Boolean(post?.pageCoverThumbnail),
    default: function BlogPostCard({ index, post, prioritizeCover }) {
      return (
        <article
          data-testid='post-card'
          data-index={index}
          data-prioritize={String(prioritizeCover)}>{`${index}:${post.title}`}</article>
      )
    }
  }
})

jest.mock('@/themes/heo/components/BlogPostListEmpty', () => {
  return function BlogPostListEmpty() {
    return <div>Empty</div>
  }
})

jest.mock('@/themes/heo/components/PaginationNumber', () => {
  return function PaginationNumber() {
    return <nav>Pagination</nav>
  }
})

describe('heo BlogPostListPage', () => {
  it('passes stable map indexes without scanning posts with indexOf', () => {
    const posts = [
      { id: 'post-1', title: 'Post 1' },
      { id: 'post-2', title: 'Post 2' }
    ]
    posts.indexOf = jest.fn(() => {
      throw new Error('indexOf should not be used while rendering post cards')
    })

    render(<BlogPostListPage posts={posts} postCount={posts.length} />)

    expect(
      screen.getAllByTestId('post-card').map(node => node.textContent)
    ).toEqual(['0:Post 1', '1:Post 2'])
    expect(posts.indexOf).not.toHaveBeenCalled()
  })

  it('prioritizes the first visible cover by default', () => {
    render(
      <BlogPostListPage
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
        postCount={3}
      />
    )

    expect(
      screen.getAllByTestId('post-card').map(node => node.dataset.prioritize)
    ).toEqual(['false', 'true', 'false'])
  })

  it('keeps cover priority disabled when requested', () => {
    render(
      <BlogPostListPage
        posts={[
          {
            id: 'post-1',
            title: 'Post 1',
            pageCoverThumbnail: 'https://example.com/cover.jpg'
          }
        ]}
        postCount={1}
        prioritizeFirstCover={false}
      />
    )

    expect(screen.getByTestId('post-card')).toHaveAttribute(
      'data-prioritize',
      'false'
    )
  })
})
