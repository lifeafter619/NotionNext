import { render, screen } from '@testing-library/react'
import ArticleExpirationNotice from '@/components/ArticleExpirationNotice'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, fallback) =>
    key === 'ARTICLE_EXPIRATION_ENABLED' ? true : fallback
  )
}))

describe('ArticleExpirationNotice', () => {
  it('does not mark a future-edited article as expired', () => {
    const futureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)

    render(
      <ArticleExpirationNotice
        post={{ lastEditedDay: futureDate.toISOString() }}
        daysThreshold={90}
      />
    )

    expect(screen.queryByText('温馨提醒')).not.toBeInTheDocument()
  })

  it('uses warning colors that are not remapped to the theme primary color', () => {
    render(
      <ArticleExpirationNotice
        post={{ lastEditedDay: '2020-01-01' }}
        daysThreshold={90}
      />
    )

    expect(screen.getByText('温馨提醒')).not.toHaveClass('text-blue-600')
    expect(document.querySelector('.text-red-500')).toBeNull()
    expect(document.querySelector('.text-amber-700')).not.toBeNull()
  })
})
