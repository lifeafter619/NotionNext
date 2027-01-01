function escapeSearchKeyword(search) {
  return String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const IGNORED_TEXT_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'TEXTAREA',
  'INPUT',
  'NOSCRIPT'
])

function shouldSkipTextNode(node) {
  const parent = node.parentElement
  if (!parent) return true
  if (parent.closest('.search-highlight')) return true
  return IGNORED_TEXT_TAGS.has(parent.tagName)
}

function markTextNode(node, regex, target) {
  if (shouldSkipTextNode(node)) return 0

  const text = node.nodeValue || ''
  regex.lastIndex = 0

  let match = regex.exec(text)
  if (!match) return 0

  let lastIndex = 0
  let count = 0
  const fragment = document.createDocumentFragment()

  while (match) {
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
    match = regex.exec(text)
  }

  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)))
  }

  node.parentNode.replaceChild(fragment, node)
  return count
}

async function markContainerNative(
  container,
  regex,
  target,
  { yieldEvery = 0, shouldContinue } = {}
) {
  if (!container) return 0
  if (typeof container.normalize === 'function') {
    container.normalize()
  }

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const textNodes = []

  while (walker.nextNode()) {
    textNodes.push(walker.currentNode)
  }

  let totalMatches = 0
  for (let index = 0; index < textNodes.length; index += 1) {
    if (
      yieldEvery > 0 &&
      index % yieldEvery === 0 &&
      shouldContinue &&
      !shouldContinue()
    ) {
      return 0
    }

    totalMatches += markTextNode(textNodes[index], regex, target)

    if (
      yieldEvery > 0 &&
      (index + 1) % yieldEvery === 0 &&
      index + 1 < textNodes.length
    ) {
      await new Promise(resolve => window.setTimeout(resolve, 0))
    }
  }

  target?.done?.(totalMatches)
  return totalMatches
}

/** Highlights article text with a native TreeWalker, yielding only when requested. */
export default async function replaceSearchResult({
  doms,
  search,
  target,
  yieldEvery = 0,
  shouldContinue
}) {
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
      return await Promise.all(
        Array.from(doms, container =>
          markContainerNative(container, regex, target, {
            yieldEvery,
            shouldContinue
          })
        )
      )
    }

    if (Array.isArray(doms)) {
      return await Promise.all(
        doms.map(container =>
          markContainerNative(container, regex, target, {
            yieldEvery,
            shouldContinue
          })
        )
      )
    }

    return await markContainerNative(doms, regex, target, {
      yieldEvery,
      shouldContinue
    })
  } catch (error) {
    console.error('Search highlight failed:', error)
    return 0
  }
}
