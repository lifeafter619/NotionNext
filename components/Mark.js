function escapeSearchKeyword(search) {
  return String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function shouldSkipTextNode(node) {
  const parent = node.parentElement
  if (!parent) return true
  if (parent.closest('.search-highlight')) return true

  const ignoredTags = new Set([
    'SCRIPT',
    'STYLE',
    'TEXTAREA',
    'INPUT',
    'NOSCRIPT'
  ])
  return ignoredTags.has(parent.tagName)
}

function markTextNode(node, regex, target) {
  if (shouldSkipTextNode(node)) return 0

  const text = node.nodeValue || ''
  regex.lastIndex = 0

  let match
  let lastIndex = 0
  let count = 0
  const fragment = document.createDocumentFragment()

  while ((match = regex.exec(text))) {
    const matchText = match[0]
    if (!matchText) break

    if (match.index > lastIndex) {
      fragment.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index))
      )
    }

    const element = document.createElement(target.element || 'span')
    element.className = target.className || ''
    element.textContent = matchText
    fragment.appendChild(element)

    count += 1
    lastIndex = match.index + matchText.length
  }

  if (count < 1) return 0

  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)))
  }

  node.parentNode.replaceChild(fragment, node)
  return count
}

function markContainerNative(container, regex, target) {
  if (!container) return 0
  if (typeof container.normalize === 'function') {
    container.normalize()
  }

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const textNodes = []

  while (walker.nextNode()) {
    textNodes.push(walker.currentNode)
  }

  const totalMatches = textNodes.reduce(
    (count, node) => count + markTextNode(node, regex, target),
    0
  )

  target?.done?.(totalMatches)
  return totalMatches
}

/**
 * Highlights search keywords in DOM synchronously via native TreeWalker.
 * Avoids external CDN script loading timeouts and idle delays so first-click
 * in-article searches highlight immediately.
 */
export default async function replaceSearchResult({ doms, search, target }) {
  if (!doms || !search || !target || typeof window === 'undefined') {
    return 0
  }

  const keyword = String(search).trim()
  if (!keyword) {
    return 0
  }

  try {
    const regex = new RegExp(escapeSearchKeyword(keyword), 'gim')

    if (
      typeof HTMLCollection !== 'undefined' &&
      doms instanceof HTMLCollection
    ) {
      return Array.from(doms).map(container =>
        markContainerNative(container, regex, target)
      )
    }

    if (Array.isArray(doms)) {
      return doms.map(container =>
        markContainerNative(container, regex, target)
      )
    }

    return markContainerNative(doms, regex, target)
  } catch (error) {
    console.error('Search highlight failed:', error)
    return 0
  }
}
