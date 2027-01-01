import { createTocHeadingTracker } from '@/themes/heo/components/tocScrollSpy'

describe('heo toc scroll spy', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('finds the active heading with logarithmic layout reads', () => {
    const headings = Array.from({ length: 1024 }, (_, index) => {
      const heading = document.createElement('h2')
      heading.className = 'notion-h'
      heading.dataset.id = `heading-${index}`
      heading.getBoundingClientRect = jest.fn(() => ({
        top: index * 100 - 102300
      }))
      document.body.appendChild(heading)
      return heading
    })

    const querySelectorAll = jest.spyOn(document, 'querySelectorAll')
    const tracker = createTocHeadingTracker(
      headings.map(heading => heading.dataset.id)
    )

    expect(tracker.getActiveHeadingId()).toBe('heading-1023')
    const layoutReads = headings.reduce(
      (count, heading) =>
        count + heading.getBoundingClientRect.mock.calls.length,
      0
    )
    expect(layoutReads).toBeLessThanOrEqual(11)

    expect(tracker.getActiveHeadingId()).toBe('heading-1023')
    expect(querySelectorAll).toHaveBeenCalledTimes(1)
    expect(
      headings.reduce(
        (count, heading) =>
          count + heading.getBoundingClientRect.mock.calls.length,
        0
      )
    ).toBeLessThanOrEqual(22)
    tracker.disconnect()
  })

  it('refreshes the index when a Notion toggle opens or closes', async () => {
    document.body.innerHTML = `
      <h2 class="notion-h" data-id="visible">Visible</h2>
      <details class="notion-toggle">
        <summary>Collapsed</summary>
        <div><h2 class="notion-h" data-id="hidden">Hidden</h2></div>
      </details>
      <h2 class="notion-h" data-id="next">Next</h2>
    `
    const visible = document.querySelector('[data-id="visible"]')
    const hidden = document.querySelector('[data-id="hidden"]')
    const next = document.querySelector('[data-id="next"]')
    const details = document.querySelector('details')
    visible.getBoundingClientRect = () => ({ top: 100 })
    hidden.getBoundingClientRect = () => ({ top: 140 })
    next.getBoundingClientRect = () => ({ top: 300 })
    const tracker = createTocHeadingTracker(['visible', 'hidden', 'next'])

    expect(tracker.getActiveHeadingId()).toBe('visible')
    details.open = true
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(tracker.getActiveHeadingId()).toBe('hidden')
    details.open = false
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(tracker.getActiveHeadingId()).toBe('visible')
    tracker.disconnect()
  })

  it('keeps a heading in the visible summary of a closed toggle', () => {
    document.body.innerHTML = `
      <details class="notion-toggle">
        <summary><h2 class="notion-h" data-id="summary">Summary</h2></summary>
        <div><h2 class="notion-h" data-id="hidden">Hidden</h2></div>
      </details>
      <h2 class="notion-h" data-id="next">Next</h2>
    `
    const summary = document.querySelector('[data-id="summary"]')
    const next = document.querySelector('[data-id="next"]')
    summary.getBoundingClientRect = () => ({ top: 100 })
    next.getBoundingClientRect = () => ({ top: 300 })

    const tracker = createTocHeadingTracker(['summary', 'hidden', 'next'])

    expect(tracker.getActiveHeadingId()).toBe('summary')
    tracker.disconnect()
  })
})
