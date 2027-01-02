/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, waitFor } from '@testing-library/react'
import { useRouter } from 'next/router'
import { useHydratedRouterPath } from '@/themes/theme'

jest.mock('next/router', () => ({ useRouter: jest.fn() }))

let renderedPaths

const RouterPath = () => {
  const path = useHydratedRouterPath(useRouter())
  renderedPaths.push(path)
  return <p>{path || 'pending'}</p>
}

describe('useHydratedRouterPath', () => {
  it('does not read a static route until the router is ready', async () => {
    renderedPaths = []
    useRouter.mockReturnValue({ isReady: false, asPath: '/?theme=claude' })

    const { container, rerender } = render(<RouterPath />)

    expect(renderedPaths[0]).toBeUndefined()
    expect(container.textContent).toBe('pending')

    useRouter.mockReturnValue({ isReady: true, asPath: '/?theme=claude' })
    rerender(<RouterPath />)
    await waitFor(() => {
      expect(container.textContent).toBe('/?theme=claude')
    })
  })

  it('leaves non-theme routes on the configured theme without an extra render', async () => {
    renderedPaths = []
    useRouter.mockReturnValue({ isReady: true, asPath: '/' })

    const { container } = render(<RouterPath />)

    expect(container.textContent).toBe('pending')
    expect(renderedPaths).toHaveLength(1)
  })
})
