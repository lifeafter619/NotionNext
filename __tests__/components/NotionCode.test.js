import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NotionCode, getNotionCodeLanguage } from '@/components/NotionCode'

jest.mock('react-notion-x', () => ({
  Text: ({ value }) => <span>{value?.[0]?.[0] || ''}</span>,
  useNotionContext: () => ({ recordMap: {} })
}))

describe('NotionCode', () => {
  it('normalizes common Notion language names', () => {
    expect(getNotionCodeLanguage({ properties: { language: [['C++']] } })).toBe('cpp')
    expect(getNotionCodeLanguage({ properties: { language: [['F#']] } })).toBe('fsharp')
  })

  it('renders code without synchronously invoking a highlighter', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: jest.fn(() => Promise.resolve()) }
    })
    render(
      <NotionCode
        block={{
          properties: {
            language: [['javascript']],
            title: [['const answer = 42']],
            caption: [['Demo']]
          }
        }}
      />
    )

    expect(screen.getByText('const answer = 42')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    await waitFor(() => expect(screen.getByText('Copied')).toBeInTheDocument())
  })
})
