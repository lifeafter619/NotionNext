import { render } from '@testing-library/react'
import { Equation } from '@/components/Equation'

jest.mock('@/components/KatexReact', () => ({ math }) => <span>{math}</span>)
jest.mock('notion-utils', () => ({ getBlockTitle: block => block?.math || '' }))

describe('Equation accessibility', () => {
  it('exposes the formula as an accessible name', () => {
    const { getByRole } = render(<Equation math='x^2 + y^2' />)
    expect(getByRole('button')).toHaveAttribute('aria-label', 'x^2 + y^2')
  })
})
