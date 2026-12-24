import { act, render } from '@testing-library/react'
import PrismMac from '@/components/PrismMac'

const mockLoadExternalResource = jest.fn(() => Promise.resolve())
const mockMermaidInitialize = jest.fn()
const mockMermaidRun = jest.fn(({ nodes }) => {
  Array.from(nodes).forEach(node => {
    node.setAttribute('data-processed', 'true')
    node.innerHTML = '<svg><path class="flowchart-link" /></svg>'
  })
  return Promise.resolve()
})

let mockDeferMermaidLoad = false
let mockResolveMermaidLoad = null
let mockObservers = []
let mockCodeLineNumbers = false

jest.mock('next/navigation', () => ({
  usePathname: () => '/article/long'
}))

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({ isDarkMode: false })
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, fallback) => {
    const config = {
      CODE_LINE_NUMBERS: mockCodeLineNumbers,
      CODE_MAC_BAR: false,
      CODE_COLLAPSE: false,
      CODE_COLLAPSE_EXPAND_DEFAULT: false,
      PRISM_JS_AUTO_LOADER: '/prism-autoloader.js',
      PRISM_JS_PATH: '/prism-languages/',
      PRISM_THEME_SWITCH: false,
      PRISM_THEME_DARK_PATH: '',
      PRISM_THEME_LIGHT_PATH: '',
      PRISM_THEME_PREFIX_PATH: '',
      MERMAID_CDN: '/mermaid.js'
    }
    return Object.prototype.hasOwnProperty.call(config, key)
      ? config[key]
      : fallback
  })
}))

jest.mock('@/lib/utils', () => ({
  loadExternalResource: (...args) => mockLoadExternalResource(...args)
}))

jest.mock('prismjs', () => ({
  __esModule: true,
  default: {
    languages: { javascript: {}, mermaid: {} },
    plugins: { autoloader: { loadLanguages: jest.fn() } },
    hooks: { add: jest.fn() },
    highlightAllUnder: jest.fn(),
    highlightElement: jest.fn()
  }
}))

jest.mock('prismjs/plugins/toolbar/prism-toolbar', () => ({}))
jest.mock('prismjs/plugins/show-language/prism-show-language', () => ({}))
jest.mock(
  'prismjs/plugins/copy-to-clipboard/prism-copy-to-clipboard',
  () => ({})
)
jest.mock('prismjs/plugins/line-numbers/prism-line-numbers', () => ({}))

const mockPrism = require('prismjs').default
const mockPrismLanguages = mockPrism.languages
const mockHighlightAllUnder = mockPrism.highlightAllUnder
const mockHighlightElement = mockPrism.highlightElement
const mockLoadLanguages = mockPrism.plugins.autoloader.loadLanguages

const originalIntersectionObserver = global.IntersectionObserver
const originalMutationObserver = global.MutationObserver
const originalRequestIdleCallback = window.requestIdleCallback

class MockIntersectionObserver {
  constructor(callback) {
    this.callback = callback
    this.targets = new Set()
    mockObservers.push(this)
  }

  observe(target) {
    this.targets.add(target)
  }

  unobserve(target) {
    this.targets.delete(target)
  }

  disconnect() {
    this.targets.clear()
  }

  trigger(target) {
    this.callback([{ target, isIntersecting: true }], this)
  }
}

class MockMutationObserver {
  observe() {}

  disconnect() {}
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('PrismMac long-article work scheduling', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    Object.keys(mockPrismLanguages).forEach(
      key => delete mockPrismLanguages[key]
    )
    Object.assign(mockPrismLanguages, { javascript: {}, mermaid: {} })
    mockHighlightAllUnder.mockClear()
    mockHighlightElement.mockClear()
    mockLoadLanguages.mockClear()
    mockLoadLanguages.mockImplementation((languages, onLoad) => {
      const names = Array.isArray(languages) ? languages : [languages]
      names.forEach(language => {
        mockPrismLanguages[language] = {}
      })
      onLoad?.(names)
    })
    mockLoadExternalResource.mockClear()
    mockMermaidInitialize.mockClear()
    mockMermaidRun.mockClear()
    mockDeferMermaidLoad = false
    mockResolveMermaidLoad = null
    mockObservers = []
    mockCodeLineNumbers = false
  })

  afterEach(() => {
    delete window.Prism
    delete window.mermaid
    global.IntersectionObserver = originalIntersectionObserver
    global.MutationObserver = originalMutationObserver
    if (originalRequestIdleCallback === undefined) {
      delete window.requestIdleCallback
    } else {
      window.requestIdleCallback = originalRequestIdleCallback
    }
    jest.restoreAllMocks()
    jest.useRealTimers()
    document.body.innerHTML = ''
  })

  it('loads and highlights only blocks using an initially missing language', async () => {
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 5 },
          (_, i) => `
          <pre class="notion-code"><code class="language-javascript">const n${i} = ${i}</code></pre>
        `
        ).join('')}
        <pre class="notion-code"><code class="language-rust">fn main() {}</code></pre>
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    expect(mockLoadLanguages).toHaveBeenCalledWith(
      ['rust'],
      expect.any(Function),
      expect.any(Function)
    )
    expect(mockHighlightAllUnder).toHaveBeenCalledTimes(1)
    expect(mockHighlightElement).toHaveBeenCalledTimes(1)
    expect(mockHighlightElement).toHaveBeenCalledWith(
      document.querySelector('code.language-rust')
    )

    unmount()
  })

  it('skips the autoloader when every article language is already available', async () => {
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        <pre class="notion-code"><code class="language-javascript">const answer = 42</code></pre>
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    expect(mockLoadExternalResource).not.toHaveBeenCalledWith(
      '/prism-autoloader.js',
      'js'
    )

    unmount()
  })

  it('defers long-article code highlighting until blocks approach the viewport', async () => {
    global.IntersectionObserver = MockIntersectionObserver
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 12 },
          (_, i) => `
          <pre class="notion-code"><code class="language-javascript">const n${i} = ${i}</code></pre>
        `
        ).join('')}
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    const codeElements = Array.from(
      document.querySelectorAll('pre.notion-code code')
    )
    const observer = mockObservers[0]
    expect(observer.targets.size).toBe(codeElements.length)
    expect(mockHighlightElement).not.toHaveBeenCalled()

    act(() => observer.trigger(codeElements[0]))

    expect(mockHighlightElement).toHaveBeenCalledTimes(1)
    expect(mockHighlightElement).toHaveBeenCalledWith(codeElements[0])
    expect(observer.targets.has(codeElements[0])).toBe(false)

    unmount()
  })

  it('defers line-number setup until a long-article code block approaches the viewport', async () => {
    global.IntersectionObserver = MockIntersectionObserver
    mockCodeLineNumbers = true
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 12 },
          (_, i) => `
          <pre class="notion-code"><code class="language-javascript">const n${i} = ${i}</code></pre>
        `
        ).join('')}
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    const codeElements = Array.from(
      document.querySelectorAll('pre.notion-code code')
    )
    const observer = mockObservers[0]
    expect(
      document.querySelectorAll('pre.notion-code.line-numbers')
    ).toHaveLength(0)

    act(() => observer.trigger(codeElements[0]))

    expect(codeElements[0].closest('pre')).toHaveClass('line-numbers')
    expect(
      document.querySelectorAll('pre.notion-code.line-numbers')
    ).toHaveLength(1)

    unmount()
  })

  it('keeps the existing long-article highlight batches scheduled during autoload', async () => {
    global.IntersectionObserver = undefined
    jest.useFakeTimers()
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: undefined
    })
    let now = 0
    jest.spyOn(performance, 'now').mockImplementation(() => {
      now += 5
      return now
    })
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 7 },
          (_, i) => `
          <pre class="notion-code"><code class="language-javascript">const n${i} = ${i}</code></pre>
        `
        ).join('')}
        <pre class="notion-code"><code class="language-rust">fn main() {}</code></pre>
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    expect(mockHighlightElement).toHaveBeenCalledTimes(7)
    act(() => jest.advanceTimersByTime(16))
    expect(mockHighlightElement).toHaveBeenCalledTimes(8)
    expect(mockHighlightElement).toHaveBeenCalledWith(
      document.querySelectorAll('code.language-javascript')[6]
    )

    unmount()
  })

  it('keeps line numbers on long-article blocks highlighted after language autoload', async () => {
    global.IntersectionObserver = MockIntersectionObserver
    mockCodeLineNumbers = true
    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 12 },
          (_, i) => `
          <pre class="notion-code"><code class="language-javascript">const n${i} = ${i}</code></pre>
        `
        ).join('')}
        <pre class="notion-code"><code class="language-rust">fn main() {}</code></pre>
      </article></div>
    `

    const { unmount } = render(<PrismMac />)
    await flushPromises()

    expect(
      document.querySelector('code.language-rust').closest('pre')
    ).toHaveClass('line-numbers')

    unmount()
  })

  it('queues Mermaid blocks that enter the viewport during another render', async () => {
    global.IntersectionObserver = MockIntersectionObserver
    global.MutationObserver = MockMutationObserver
    mockDeferMermaidLoad = true
    mockLoadExternalResource.mockImplementation(url => {
      if (url === '/mermaid.js') {
        return new Promise(resolve => {
          mockResolveMermaidLoad = resolve
        })
      }
      return Promise.resolve()
    })

    document.body.innerHTML = `
      <div id="article-wrapper"><article id="notion-article">
        ${Array.from(
          { length: 4 },
          (_, i) => `
          <pre class="notion-code language-mermaid"><code class="language-mermaid">flowchart TD\nA${i} --&gt; B${i}</code></pre>
        `
        ).join('')}
      </article></div>
    `
    window.mermaid = {
      initialize: mockMermaidInitialize,
      run: mockMermaidRun
    }

    const { unmount } = render(<PrismMac />)
    const blocks = Array.from(document.querySelectorAll('pre.language-mermaid'))
    const observer = mockObservers[0]

    act(() => observer.trigger(blocks[0]))
    await flushPromises()
    act(() => observer.trigger(blocks[1]))
    await flushPromises()
    expect(mockResolveMermaidLoad).toEqual(expect.any(Function))
    mockResolveMermaidLoad()
    await flushPromises()

    expect(
      mockLoadExternalResource.mock.calls.filter(
        ([url]) => url === '/mermaid.js'
      )
    ).toHaveLength(1)
    expect(mockMermaidRun).toHaveBeenCalledTimes(2)
    expect(blocks[0].dataset.mermaidRendered).toBe('true')
    expect(blocks[1].dataset.mermaidRendered).toBe('true')

    unmount()
  })
})
