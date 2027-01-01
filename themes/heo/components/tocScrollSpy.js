const ACTIVE_HEADING_VIEWPORT_OFFSET = 150

function isInsideClosedToggle(heading) {
  let parent = heading.parentElement

  while (parent && parent !== document.body) {
    if (parent.matches('details.notion-toggle:not([open])')) {
      const summary = Array.from(parent.children).find(
        child => child.tagName === 'SUMMARY'
      )
      if (!summary?.contains(heading)) return true
    }
    parent = parent.parentElement
  }

  return false
}

function collectTocHeadings(tocIds) {
  const tocIdSet = new Set(tocIds)
  return Array.from(document.querySelectorAll('.notion-h[data-id]')).filter(
    heading => {
      const id = heading.getAttribute('data-id')
      return tocIdSet.has(id) && !isInsideClosedToggle(heading)
    }
  )
}

function findActiveHeadingId(headings) {
  if (headings.length === 0) return null

  let low = 0
  let high = headings.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (
      headings[middle].getBoundingClientRect().top <=
      ACTIVE_HEADING_VIEWPORT_OFFSET
    ) {
      low = middle + 1
    } else {
      high = middle
    }
  }

  return headings[Math.max(0, low - 1)].getAttribute('data-id')
}

export function createTocHeadingTracker(tocIds) {
  let headings = collectTocHeadings(tocIds)
  const observer =
    typeof MutationObserver === 'function'
      ? new MutationObserver(() => {
          headings = collectTocHeadings(tocIds)
        })
      : null

  observer?.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open']
  })

  return {
    getActiveHeadingId: () => findActiveHeadingId(headings),
    disconnect: () => observer?.disconnect()
  }
}
