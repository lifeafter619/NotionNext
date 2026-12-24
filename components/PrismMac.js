import { useEffect } from 'react'
import Prism from 'prismjs'
// 所有语言的prismjs 使用autoloader引入
// import 'prismjs/plugins/autoloader/prism-autoloader'
import 'prismjs/plugins/toolbar/prism-toolbar'
import 'prismjs/plugins/toolbar/prism-toolbar.min.css'
import 'prismjs/plugins/show-language/prism-show-language'
import 'prismjs/plugins/copy-to-clipboard/prism-copy-to-clipboard'
import 'prismjs/plugins/line-numbers/prism-line-numbers'
import 'prismjs/plugins/line-numbers/prism-line-numbers.css'

// mermaid图
import { loadExternalResource } from '@/lib/utils'
import { usePathname } from 'next/navigation'
import { useGlobal } from '@/lib/global'
import { siteConfig } from '@/lib/config'

const PRISM_MAC_STYLE_PATH = '/css/prism-mac-style.css'

/**
 * 代码美化相关
 * @author https://github.com/txs/
 * @returns
 */
const PrismMac = () => {
  const pathname = usePathname()
  const { isDarkMode } = useGlobal()
  const codeMacBar = siteConfig('CODE_MAC_BAR')
  const prismjsAutoLoader = siteConfig('PRISM_JS_AUTO_LOADER')
  const prismjsPath = siteConfig('PRISM_JS_PATH')

  const prismThemeSwitch = siteConfig('PRISM_THEME_SWITCH')
  const prismThemeDarkPath = siteConfig('PRISM_THEME_DARK_PATH')
  const prismThemeLightPath = siteConfig('PRISM_THEME_LIGHT_PATH')
  const prismThemePrefixPath = siteConfig('PRISM_THEME_PREFIX_PATH')

  const mermaidCDN =
    siteConfig('MERMAID_CDN') ||
    'https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js'
  const codeLineNumbers = siteConfig('CODE_LINE_NUMBERS')

  const codeCollapse = siteConfig('CODE_COLLAPSE')
  const codeCollapseExpandDefault = siteConfig('CODE_COLLAPSE_EXPAND_DEFAULT')

  useEffect(() => {
    let isDisposed = false
    let stopLineNumbers = () => {}
    let stopMermaidObserver = () => {}
    let observer = null
    let initTimer = null
    let hasInitialized = false
    // 行号需在主题样式生效后重新校准行高，保留主题加载 Promise
    let prismThemeLoaded = null
    const highlightedCodeElements = new WeakSet()

    const renderCodeEnhancements = () => {
      if (isDisposed) return

      try {
        if (typeof window !== 'undefined' && !window.Prism) {
          window.Prism = Prism
        }
        if (window?.Prism?.plugins?.autoloader) {
          window.Prism.plugins.autoloader.languages_path = prismjsPath
        }

        try {
          stopLineNumbers()
        } catch (e) {
          /* ignore */
        }
        try {
          stopMermaidObserver()
        } catch (e) {
          /* ignore */
        }

        const dispose = renderPrismMac(
          codeLineNumbers,
          codeMacBar,
          prismThemeLoaded,
          null,
          highlightedCodeElements
        )
        stopLineNumbers = typeof dispose === 'function' ? dispose : () => {}
        const stopMermaid = renderMermaid(mermaidCDN, isDarkMode)
        stopMermaidObserver =
          typeof stopMermaid === 'function' ? stopMermaid : () => {}
        renderCollapseCode(codeCollapse, codeCollapseExpandDefault)
      } catch (err) {
        console.warn('[PrismMac] render failed:', err)
      }
    }

    const loadCodeStyleSheets = () => {
      // 加载 Prism 主题后再次移动 Mac 样式到最后，避免刷新时被异步主题 CSS 覆盖。
      prismThemeLoaded = loadPrismThemeCSS(
        isDarkMode,
        prismThemeSwitch,
        prismThemeDarkPath,
        prismThemeLightPath,
        prismThemePrefixPath
      )
      if (codeMacBar || codeCollapse) {
        loadPrismMacStyleCSS()
        Promise.resolve(prismThemeLoaded)
          .catch(err => {
            console.warn('[PrismMac] prism theme load failed:', err)
          })
          .finally(() => {
            loadPrismMacStyleCSS()
          })
      }
    }

    const initCodeEnhancements = () => {
      if (isDisposed || hasInitialized) return true

      // 性能优化：页面没有代码块或 Mermaid 图时不加载任何资源
      const article = getNotionArticle()
      const hasCodeBlocks = Boolean(article?.querySelector('pre.notion-code'))
      const hasMermaidBlocks = Boolean(
        article?.querySelector('.language-mermaid')
      )
      if (!hasCodeBlocks && !hasMermaidBlocks) return false

      hasInitialized = true
      observer?.disconnect()
      observer = null
      if (initTimer) {
        clearTimeout(initTimer)
        initTimer = null
      }

      loadCodeStyleSheets()

      // 先用本地 Prism 渲染，避免外部 autoloader 阻塞基础代码增强。
      renderCodeEnhancements()

      const loadedLanguagesBefore = new Set(Object.keys(Prism?.languages || {}))
      const articleEl = getNotionArticle()
      const needsAutoloader = Array.from(
        articleEl?.querySelectorAll('pre.notion-code code') || []
      ).some(codeEl => {
        const language = (codeEl.className || '').match(/language-([\w-]+)/)?.[1]
        return Boolean(
          language &&
            language !== 'mermaid' &&
            !loadedLanguagesBefore.has(language)
        )
      })
      if (!needsAutoloader || !prismjsAutoLoader) return true

      loadExternalResource(prismjsAutoLoader, 'js')
        .then(() => {
          if (isDisposed) return
          if (window?.Prism?.plugins?.autoloader) {
            window.Prism.plugins.autoloader.languages_path = prismjsPath
          }
          // 仅对之前尚未加载语法的未高亮代码块补做高亮，避免长文重复全量高亮卡死主线程
          const articleEl = getNotionArticle()
          const codeEls = articleEl
            ? Array.from(articleEl.querySelectorAll('pre.notion-code code'))
            : []
          const missingLanguageCodeEls = codeEls.filter(codeEl => {
            const match = (codeEl.className || '').match(/language-([\w-]+)/)
            const lang = match?.[1]
            // Mermaid is rendered by its own runtime and has no Prism grammar.
            return Boolean(
              lang && lang !== 'mermaid' && !loadedLanguagesBefore.has(lang)
            )
          })
          const autoloader = window?.Prism?.plugins?.autoloader
          if (missingLanguageCodeEls.length === 0 || !autoloader?.loadLanguages) {
            return
          }

          const missingLanguages = Array.from(
            new Set(
              missingLanguageCodeEls.map(codeEl =>
                (codeEl.className || '').match(/language-([\w-]+)/)?.[1]
              )
            )
          )
          const highlightMissingCode = () => {
            if (isDisposed) return
            const previousCleanup = stopLineNumbers
            const extraCleanup = renderPrismMac(
              codeLineNumbers,
              codeMacBar,
              prismThemeLoaded,
              missingLanguageCodeEls,
              highlightedCodeElements
            )
            stopLineNumbers = () => {
              previousCleanup()
              extraCleanup()
            }
          }
          autoloader.loadLanguages(
            missingLanguages,
            highlightMissingCode,
            err => {
              console.warn(`[PrismMac] prism language load failed: ${err}`)
              highlightMissingCode()
            }
          )
        })
        .catch(err => {
          console.warn('[PrismMac] prism autoloader load failed:', err)
        })

      return true
    }

    if (!initCodeEnhancements() && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(initCodeEnhancements)
      observer.observe(document.body, { childList: true, subtree: true })
      initTimer = setTimeout(initCodeEnhancements, 1000)
    }

    return () => {
      isDisposed = true
      observer?.disconnect()
      if (initTimer) clearTimeout(initTimer)
      closeCodeSidePanel()
      try {
        stopLineNumbers()
        stopMermaidObserver()
      } catch (e) {
        /* ignore */
      }
    }
  }, [
    pathname,
    isDarkMode,
    codeMacBar,
    codeCollapse,
    codeCollapseExpandDefault,
    codeLineNumbers,
    mermaidCDN,
    prismThemeDarkPath,
    prismThemeLightPath,
    prismThemePrefixPath,
    prismThemeSwitch,
    prismjsAutoLoader,
    prismjsPath
  ])

  return <></>
}

const getNotionArticle = () => {
  const inArticleWrapper = document.querySelector(
    '#article-wrapper #notion-article'
  )
  if (inArticleWrapper) return inArticleWrapper

  const candidates = Array.from(document.querySelectorAll('#notion-article'))
  if (candidates.length <= 1) return candidates[0] || null

  // 多主题并存时可能有多个 notion-article，优先选择正文内容更完整的节点
  const score = el => {
    const codeCount = el.querySelectorAll(
      'pre.notion-code, .code-toolbar'
    ).length
    const blockCount = el.querySelectorAll(
      '.notion, .notion-page, .notion-text'
    ).length
    return codeCount * 10 + blockCount
  }

  return candidates.sort((a, b) => score(b) - score(a))[0] || null
}

const getNotionArticles = () => {
  const inArticleWrapper = Array.from(
    document.querySelectorAll('#article-wrapper #notion-article')
  )
  if (inArticleWrapper.length > 0) return inArticleWrapper

  return Array.from(document.querySelectorAll('#notion-article'))
}

const loadPrismMacStyleCSS = () => {
  const existing = document.querySelector(`link[href="${PRISM_MAC_STYLE_PATH}"]`)
  if (existing && existing.parentNode) {
    document.head.appendChild(existing)
    return Promise.resolve(PRISM_MAC_STYLE_PATH)
  }

  return loadExternalResource(PRISM_MAC_STYLE_PATH, 'css')
}

const CODE_SIDE_PANEL_ID = 'notion-code-side-panel'
const CODE_SIDE_PANEL_DESKTOP_QUERY = '(min-width: 1024px)'
const CODE_SIDE_PANEL_KEYDOWN = '__notionNextCodeSidePanelKeydown'

export const isCodeSidePanelSupported = () => {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia !== 'function') return true

  return window.matchMedia(CODE_SIDE_PANEL_DESKTOP_QUERY).matches
}

export const closeCodeSidePanel = () => {
  if (typeof document === 'undefined') return false

  const existing = document.getElementById(CODE_SIDE_PANEL_ID)
  if (existing) existing.remove()

  if (typeof window !== 'undefined') {
    const keydownHandler = window[CODE_SIDE_PANEL_KEYDOWN]
    if (keydownHandler) {
      document.removeEventListener('keydown', keydownHandler)
      delete window[CODE_SIDE_PANEL_KEYDOWN]
    }
  }

  return Boolean(existing)
}

const requestFrame = callback => {
  if (typeof window === 'undefined') return callback()

  const nativeRaf =
    typeof window.requestAnimationFrame === 'function'
      ? cb => window.requestAnimationFrame(cb)
      : cb => window.setTimeout(() => cb(), 0)
  return nativeRaf(callback)
}

export const openCodeSidePanel = ({
  language = '',
  lineCount = 0,
  codeClassName = '',
  codeHtml = '',
  text = ''
} = {}) => {
  if (typeof document === 'undefined' || !isCodeSidePanelSupported()) {
    return false
  }

  closeCodeSidePanel()

  const root = document.createElement('div')
  root.id = CODE_SIDE_PANEL_ID
  root.className = 'code-side-panel-root'

  const backdrop = document.createElement('button')
  backdrop.type = 'button'
  backdrop.className = 'code-side-panel-backdrop'
  backdrop.setAttribute('aria-label', '关闭代码预览侧栏')
  backdrop.addEventListener('click', closeCodeSidePanel)

  const drawer = document.createElement('aside')
  drawer.className = 'code-side-panel-drawer'
  drawer.setAttribute('role', 'dialog')
  drawer.setAttribute('aria-label', '代码预览侧栏')
  drawer.setAttribute('aria-modal', 'false')

  const header = document.createElement('div')
  header.className = 'code-side-panel-header'

  const heading = document.createElement('div')
  heading.className = 'code-side-panel-heading'

  const title = document.createElement('div')
  title.className = 'code-side-panel-title'
  title.textContent = language ? language.toUpperCase() : 'CODE'

  const meta = document.createElement('div')
  meta.className = 'code-side-panel-meta'
  meta.textContent = lineCount ? `${lineCount} lines` : ''

  heading.appendChild(title)
  heading.appendChild(meta)

  const actions = document.createElement('div')
  actions.className = 'code-side-panel-actions'

  const copyButton = document.createElement('button')
  copyButton.type = 'button'
  copyButton.className = 'code-side-panel-copy'
  copyButton.textContent = '复制'
  const copyCode = async () => {
    const originalText = copyButton.textContent

    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(text)
      copyButton.textContent = '已复制'
    } catch {
      copyButton.textContent = '复制失败'
    }

    window.setTimeout(() => {
      if (copyButton.isConnected) copyButton.textContent = originalText
    }, 1200)
  }
  copyButton.addEventListener('click', () => {
    void copyCode()
  })

  const closeButton = document.createElement('button')
  closeButton.type = 'button'
  closeButton.className = 'code-side-panel-close'
  closeButton.setAttribute('aria-label', '关闭代码预览侧栏')
  closeButton.textContent = '关闭'
  closeButton.addEventListener('click', closeCodeSidePanel)

  actions.appendChild(copyButton)
  actions.appendChild(closeButton)
  header.appendChild(heading)
  header.appendChild(actions)

  const pre = document.createElement('pre')
  pre.className = 'code-side-panel-code'
  const code = document.createElement('code')
  code.className = codeClassName
  code.innerHTML = codeHtml
  pre.appendChild(code)

  drawer.appendChild(header)
  drawer.appendChild(pre)
  root.appendChild(backdrop)
  root.appendChild(drawer)

  const keydownHandler = event => {
    if (event.key === 'Escape') closeCodeSidePanel()
  }
  window[CODE_SIDE_PANEL_KEYDOWN] = keydownHandler
  document.addEventListener('keydown', keydownHandler)

  document.body.appendChild(root)
  requestFrame(() => root.classList.add('is-open'))

  return true
}

const createCodeSidePanelButton = ({ language, label, lineCount, code }) => {
  if (!isCodeSidePanelSupported()) return null

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'collapse-side-panel-button'
  button.textContent = '在侧栏查看'
  button.setAttribute('aria-label', `在侧栏查看 ${label}`)
  button.addEventListener('click', event => {
    event.stopPropagation()
    openCodeSidePanel({
      language,
      lineCount,
      codeClassName: code.getAttribute('class') || '',
      codeHtml: code.innerHTML,
      text: code.textContent || ''
    })
  })

  return button
}

/**
 * 加载Prism主题样式
 * 未配置远程主题时返回已完成的 Promise（使用内置本地主题 styles/prism-code.css）
 * @returns {Promise} 主题CSS加载完成的Promise
 */
const loadPrismThemeCSS = (
  isDarkMode,
  prismThemeSwitch,
  prismThemeDarkPath,
  prismThemeLightPath,
  prismThemePrefixPath
) => {
  let PRISM_THEME
  let PRISM_PREVIOUS
  if (prismThemeSwitch) {
    if (isDarkMode) {
      PRISM_THEME = prismThemeDarkPath
      PRISM_PREVIOUS = prismThemeLightPath
    } else {
      PRISM_THEME = prismThemeLightPath
      PRISM_PREVIOUS = prismThemeDarkPath
    }
    if (PRISM_PREVIOUS) {
      const previousTheme = document.querySelector(
        `link[href="${PRISM_PREVIOUS}"]`
      )
      if (
        previousTheme &&
        previousTheme.parentNode &&
        previousTheme.parentNode.contains(previousTheme)
      ) {
        previousTheme.parentNode.removeChild(previousTheme)
      }
    }
  } else {
    PRISM_THEME = prismThemePrefixPath
  }

  if (!PRISM_THEME) {
    return Promise.resolve()
  }
  return loadExternalResource(PRISM_THEME, 'css')
}

/*
 * 将代码块转为可折叠对象
 */
export const renderCollapseCode = (codeCollapse, codeCollapseExpandDefault) => {
  if (!codeCollapse) {
    return
  }

  const COLLAPSE_MIN_LINES = Number(siteConfig('CODE_COLLAPSE_MIN_LINES', 20))
  const codeBlocks = document.querySelectorAll('.code-toolbar')
  for (const codeBlock of codeBlocks) {
    try {
      // 判断当前元素是否被包裹
      if (codeBlock.closest('.collapse-wrapper')) {
        continue // 如果被包裹了，跳过当前循环
      }

      const code = codeBlock.querySelector('code')
      if (!code) {
        continue
      }

      const className = code.getAttribute('class') || ''
      const languageMatch = className.match(/language-([\w-]+)/)
      const language = languageMatch ? languageMatch[1] : ''

      const text = code.textContent || ''
      const lineCount = text ? text.split('\n').length : 0

      // 方案 C：仅当代码行数超过阈值时才启用折叠
      if (lineCount && lineCount < COLLAPSE_MIN_LINES) {
        continue
      }

      const parent = codeBlock.parentNode
      if (!parent || !parent.contains(codeBlock)) {
        continue
      }

      const collapseWrapper = document.createElement('div')
      collapseWrapper.className = 'collapse-wrapper w-full py-2'

      const panelWrapper = document.createElement('div')
      panelWrapper.className = 'collapse-panel-wrapper'

      const headerRow = document.createElement('div')
      headerRow.className = 'collapse-header-row'

      const header = document.createElement('button')
      header.type = 'button'
      header.className = 'collapse-header'

      const label = language
        ? `${language.toUpperCase()} · ${lineCount} lines`
        : `${lineCount} lines`

      header.innerHTML = `<span class="collapse-label">${label}</span><svg class="collapse-chevron" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M6.293 6.293a1 1 0 0 1 1.414 0L10 8.586l2.293-2.293a1 1 0 0 1 1.414 1.414l-3 3a1 1 0 0 1-1.414 0l-3-3a1 1 0 0 1 0-1.414z" clip-rule="evenodd"/></svg>`

      const panel = document.createElement('div')
      panel.className = 'collapse-panel'

      headerRow.appendChild(header)
      const sidePanelButton = createCodeSidePanelButton({
        language,
        label,
        lineCount,
        code
      })
      if (sidePanelButton) {
        headerRow.appendChild(sidePanelButton)
      }

      panelWrapper.appendChild(headerRow)
      panelWrapper.appendChild(panel)
      collapseWrapper.appendChild(panelWrapper)

      parent.insertBefore(collapseWrapper, codeBlock)
      panel.appendChild(codeBlock)

      function setExpanded(expanded, animate = true) {
        panelWrapper.classList.toggle('is-expanded', expanded)
        panel.classList.toggle('is-expanded', expanded)
        header.setAttribute('aria-expanded', expanded ? 'true' : 'false')
        if (expanded) {
          if (!animate) {
            // 初始状态直接放开高度限制，内容高度后续变化（行号校准等）不会被裁剪
            panel.style.maxHeight = 'none'
            return
          }
          panel.style.maxHeight = `${panel.scrollHeight}px`
          // 过渡结束后在 transitionend 中释放为 none
        } else {
          if (panel.style.maxHeight === 'none') {
            // 从"无限制"状态收起时，先固定当前高度再过渡到 0，保证动画生效
            panel.style.maxHeight = `${panel.scrollHeight}px`
            void panel.offsetHeight
          }
          panel.style.maxHeight = '0px'
        }
      }

      // 展开动画结束后释放高度限制，避免代码块后续增高（如行号重算）被裁剪
      panel.addEventListener('transitionend', e => {
        if (
          e.propertyName === 'max-height' &&
          panelWrapper.classList.contains('is-expanded')
        ) {
          panel.style.maxHeight = 'none'
        }
      })

      header.addEventListener('click', () => {
        const expanded = panelWrapper.classList.contains('is-expanded')
        setExpanded(!expanded)
      })

      setExpanded(Boolean(codeCollapseExpandDefault), false)
    } catch (err) {
      console.warn('[PrismMac] collapse code failed:', err)
    }
  }
}

/**
 * 将mermaid语言 渲染成图片
 */
const renderMermaid = (mermaidCDN, isDarkMode) => {
  const articles = getNotionArticles()
  if (!articles || articles.length === 0) return () => {}
  const interactionCleanups = new Set()
  let disposed = false
  let mermaidQueue = Promise.resolve()
  let mermaidLoadPromise = null

  const getMermaidBlocks = () =>
    articles.flatMap(article => {
      const blocks = Array.from(
        article.querySelectorAll('pre.language-mermaid')
      )
      for (const code of article.querySelectorAll('code.language-mermaid')) {
        const pre = code.closest('pre')
        if (pre && !blocks.includes(pre)) blocks.push(pre)
      }
      return blocks
    })

  if (getMermaidBlocks().length === 0) return () => {}

  const resetGeneratedMermaid = () => {
    for (const article of articles) {
      article
        .querySelectorAll('.mermaid-container[data-mermaid-generated="true"]')
        .forEach(container => container.remove())
      article.querySelectorAll('.mermaid').forEach(node => node.remove())
      for (const block of getMermaidBlocks()) {
        delete block.dataset.mermaidRendered
        delete block.dataset.mermaidRendering
        delete block.dataset.mermaidQueued
      }
    }
  }

  // Mermaid marks rendered nodes with data-processed and skips them on later
  // run() calls. Rebuild from the hidden source whenever this effect restarts.
  resetGeneratedMermaid()

  const getLoadPromise = () => {
    if (!mermaidLoadPromise) {
      mermaidLoadPromise = loadExternalResource(mermaidCDN, 'js')
    }
    return mermaidLoadPromise
  }

  const processMermaid = targetBlocks => {
    if (disposed) return mermaidQueue

    const candidateBlocks = Array.isArray(targetBlocks)
      ? targetBlocks
      : getMermaidBlocks()
    const queued = []
    for (const block of candidateBlocks) {
      if (
        block.dataset.mermaidRendered ||
        block.dataset.mermaidRendering ||
        block.dataset.mermaidQueued
      ) {
        continue
      }
      const code = block.querySelector('code.language-mermaid, code')
      const chart = code?.textContent
      if (!chart?.trim()) continue

      block.dataset.mermaidQueued = 'true'
      queued.push({ block, chart })
    }

    if (queued.length === 0) return mermaidQueue

    const renderQueued = async () => {
      if (disposed) {
        queued.forEach(({ block }) => delete block.dataset.mermaidQueued)
        return
      }

      const pending = []
      for (const { block, chart } of queued) {
        delete block.dataset.mermaidQueued
        if (!block.isConnected) continue

        block.querySelector('.mermaid')?.remove()
        const node = document.createElement('div')
        node.className = 'mermaid'
        node.textContent = chart
        block.dataset.mermaidRendering = 'true'
        block.appendChild(node)
        pending.push({ block, node })
      }

      if (pending.length === 0) return

      try {
        await getLoadPromise()
        if (disposed) return
        const mermaid = window.mermaid
        if (!mermaid) throw new Error('Mermaid runtime is unavailable')

        mermaid.initialize({
          startOnLoad: false,
          theme: isDarkMode ? 'dark' : 'default',
          securityLevel: 'loose',
          flowchart: { useMaxWidth: true, htmlLabels: true },
          sequence: { useMaxWidth: true },
          gantt: { useMaxWidth: true }
        })

        await mermaid.run({ nodes: pending.map(item => item.node) })
        if (disposed) return

        for (const { block, node } of pending) {
          const svg = node.querySelector('svg')
          if (svg && !svg.closest('.mermaid-container')) {
            const cleanup = wrapMermaid(svg)
            if (typeof cleanup === 'function') interactionCleanups.add(cleanup)
          }
          delete block.dataset.mermaidRendering
          block.dataset.mermaidRendered = 'true'
        }
      } catch (err) {
        console.error('Mermaid render error:', err)
        for (const { block, node } of pending) {
          delete block.dataset.mermaidRendering
          node.remove()
        }
      }
    }

    mermaidQueue = mermaidQueue.then(renderQueued, renderQueued)
    return mermaidQueue
  }

  let mermaidIntersectionObserver = null
  const initialMermaidBlocks = getMermaidBlocks()
  if (
    initialMermaidBlocks.length > 3 &&
    typeof IntersectionObserver !== 'undefined'
  ) {
    // 长文包含大量 Mermaid 图时按视口按需渲染，避免首屏同时生成大量 SVG 卡死主线程
    mermaidIntersectionObserver = new IntersectionObserver(
      entries => {
        const visibleBlocks = []
        for (const entry of entries) {
          if (entry.isIntersecting) {
            mermaidIntersectionObserver?.unobserve(entry.target)
            visibleBlocks.push(entry.target)
          }
        }
        if (visibleBlocks.length > 0) {
          void processMermaid(visibleBlocks)
        }
      },
      { rootMargin: '600px 0px' }
    )
    initialMermaidBlocks.forEach(block =>
      mermaidIntersectionObserver.observe(block)
    )
  } else {
    void processMermaid()
  }

  // 观察后续变化（例如动态加载），但进行去抖动或限制范围
  const observer = new MutationObserver(mutationsList => {
    let shouldProcess = false
    for (const m of mutationsList) {
      if (m.type === 'childList' && m.addedNodes.length > 0) {
        if (
          m.target.classList?.contains('language-mermaid') ||
          (m.target.querySelector &&
            m.target.querySelector('.language-mermaid'))
        ) {
          shouldProcess = true
          break
        }
      }
    }
    if (shouldProcess) {
      void processMermaid()
    }
  })

  for (const article of articles) {
    observer.observe(article, {
      childList: true, // 仅观察子节点变化，不深度观察 subtree 除非必要
      subtree: true // 仍然需要 subtree 因为 mermaid 块可能嵌套深
    })
  }

  return () => {
    disposed = true
    observer.disconnect()
    mermaidIntersectionObserver?.disconnect()
    interactionCleanups.forEach(cleanup => cleanup())
    interactionCleanups.clear()
    resetGeneratedMermaid()
  }
}

/**
 * 包装 Mermaid SVG 以支持拖拽、缩放和链接点击（类似 GitHub）
 */
const wrapMermaid = svg => {
  const container = document.createElement('div')
  container.dataset.mermaidGenerated = 'true'
  container.className =
    'mermaid-container relative overflow-hidden bg-white dark:bg-[#1e1e1e] rounded-lg border border-gray-200 dark:border-gray-700 my-4 shadow-sm'
  container.style.height = '400px' // 默认高度
  container.style.cursor = 'grab'
  container.style.minHeight = '200px'

  const content = document.createElement('div')
  content.className =
    'mermaid-content w-full h-full flex items-center justify-center'
  content.style.transformOrigin = 'center'
  content.style.transition = 'transform 0.1s ease-out'

  // 将容器插入到 svg 的父元素中 (即 .mermaid div)
  // svg 已经在 .mermaid 中，所以 insertBefore 是在 .mermaid 中操作
  svg.parentNode.insertBefore(container, svg)
  content.appendChild(svg)
  container.appendChild(content)

  // 移动容器到代码块下方
  const codeEl = container.closest('.language-mermaid')
  if (codeEl && codeEl.parentNode) {
    // 确保代码块显示
    const pre = codeEl.closest('pre')
    if (pre) pre.style.display = 'block'
    // 将图表容器移动到代码块后面
    codeEl.parentNode.insertBefore(container, codeEl.nextSibling)
  }

  // 初始化状态
  let scale = 1
  let contentX = 0
  let contentY = 0
  let isDragging = false
  let startX = 0
  let startY = 0

  const updateTransform = () => {
    content.style.transform = `translate(${contentX}px, ${contentY}px) scale(${scale})`
  }

  // 缩放比例显示
  const zoomIndicator = document.createElement('div')
  zoomIndicator.className =
    'mermaid-zoom-indicator absolute top-3 left-3 px-2 py-1 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded text-xs text-gray-600 dark:text-gray-400 font-mono shadow border border-gray-200 dark:border-gray-700'
  zoomIndicator.textContent = '100%'
  container.appendChild(zoomIndicator)

  const updateZoomIndicator = () => {
    zoomIndicator.textContent = `${Math.round(scale * 100)}%`
  }

  // 启用 mermaid 图中的链接点击功能（类似 GitHub）
  enableMermaidLinks(svg, container)

  // 添加控制按钮面板（不含全屏按钮）
  const controls = document.createElement('div')
  controls.className =
    'mermaid-controls absolute bottom-3 right-3 flex gap-1.5 z-10 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-lg p-1.5 shadow-lg border border-gray-200 dark:border-gray-700'
  controls.innerHTML = `
    <button class="mermaid-btn p-2 bg-gray-100 dark:bg-gray-700 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors" title="放大 (Zoom In)"><i class="fas fa-search-plus"></i></button>
    <button class="mermaid-btn p-2 bg-gray-100 dark:bg-gray-700 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors" title="缩小 (Zoom Out)"><i class="fas fa-search-minus"></i></button>
    <button class="mermaid-btn p-2 bg-gray-100 dark:bg-gray-700 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors" title="重置 (Reset)"><i class="fas fa-compress-arrows-alt"></i></button>
  `

  const btns = controls.querySelectorAll('.mermaid-btn')
  const [btnIn, btnOut, btnReset] = [btns[0], btns[1], btns[2]]

  btnIn.onclick = e => {
    e.stopPropagation()
    scale = Math.min(scale + 0.25, 5)
    updateTransform()
    updateZoomIndicator()
  }

  btnOut.onclick = e => {
    e.stopPropagation()
    scale = Math.max(scale - 0.25, 0.3)
    updateTransform()
    updateZoomIndicator()
  }

  btnReset.onclick = e => {
    e.stopPropagation()
    scale = 1
    contentX = 0
    contentY = 0
    updateTransform()
    updateZoomIndicator()
  }

  container.appendChild(controls)

  // 鼠标拖拽逻辑
  container.onmousedown = e => {
    if (
      e.target.closest('button') ||
      e.target.closest('.mermaid-controls') ||
      e.target.closest('a')
    )
      return
    isDragging = true
    container.style.cursor = 'grabbing'
    startX = e.clientX - contentX
    startY = e.clientY - contentY
  }

  const mouseMoveHandler = e => {
    if (!isDragging) return
    e.preventDefault()
    contentX = e.clientX - startX
    contentY = e.clientY - startY
    updateTransform()
  }

  const mouseUpHandler = () => {
    isDragging = false
    container.style.cursor = 'grab'
  }

  window.addEventListener('mousemove', mouseMoveHandler)
  window.addEventListener('mouseup', mouseUpHandler)

  // 触摸拖拽逻辑
  let lastTouchDistance = 0 // 用于双指缩放

  container.ontouchstart = e => {
    if (
      e.target.closest('button') ||
      e.target.closest('.mermaid-controls') ||
      e.target.closest('a')
    )
      return
    if (e.touches.length === 1) {
      isDragging = true
      startX = e.touches[0].clientX - contentX
      startY = e.touches[0].clientY - contentY
    } else if (e.touches.length === 2) {
      // 双指缩放开始
      lastTouchDistance = getTouchDistance(e.touches)
    }
  }

  container.ontouchmove = e => {
    if (
      e.target.closest('button') ||
      e.target.closest('.mermaid-controls') ||
      e.target.closest('a')
    )
      return
    e.preventDefault() // 防止滚动

    if (e.touches.length === 1 && isDragging) {
      contentX = e.touches[0].clientX - startX
      contentY = e.touches[0].clientY - startY
      updateTransform()
    } else if (e.touches.length === 2) {
      // 双指缩放
      const newDistance = getTouchDistance(e.touches)
      if (lastTouchDistance > 0) {
        const delta = (newDistance - lastTouchDistance) / 200
        scale = Math.min(Math.max(scale + delta, 0.3), 5)
        updateTransform()
        updateZoomIndicator()
      }
      lastTouchDistance = newDistance
    }
  }

  container.ontouchend = e => {
    isDragging = false
    if (e.touches.length < 2) {
      lastTouchDistance = 0
    }
  }

  // 滚轮缩放（不需要 Ctrl 键也可以缩放）
  container.onwheel = e => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.1 : 0.1
    scale = Math.min(Math.max(scale + delta, 0.3), 5)
    updateTransform()
    updateZoomIndicator()
  }

  // 双击重置
  container.ondblclick = e => {
    if (
      e.target.closest('button') ||
      e.target.closest('.mermaid-controls') ||
      e.target.closest('a')
    )
      return
    scale = 1
    contentX = 0
    contentY = 0
    updateTransform()
    updateZoomIndicator()
  }

  return () => {
    window.removeEventListener('mousemove', mouseMoveHandler)
    window.removeEventListener('mouseup', mouseUpHandler)
    container.onmousedown = null
    container.ontouchstart = null
    container.ontouchmove = null
    container.ontouchend = null
    container.onwheel = null
    container.ondblclick = null
  }
}

/**
 * 获取两个触摸点之间的距离（用于双指缩放）
 */
const getTouchDistance = touches => {
  const dx = touches[0].clientX - touches[1].clientX
  const dy = touches[0].clientY - touches[1].clientY
  return Math.sqrt(dx * dx + dy * dy)
}

/**
 * 启用 Mermaid 图中的链接点击功能（类似 GitHub）
 * 处理 mermaid 图表中的 click 事件和超链接
 */
const enableMermaidLinks = (svg, container) => {
  // 处理 mermaid 中定义的 click 回调链接
  // Mermaid 使用 <a> 标签或 onclick 属性来处理链接
  const links = svg.querySelectorAll('a, [onclick], .clickable')

  links.forEach(link => {
    // 确保链接可点击，不被拖拽干扰
    link.style.cursor = 'pointer'
    link.style.pointerEvents = 'auto'

    // 如果是 <a> 标签，确保在新窗口打开外部链接
    if (link.tagName.toLowerCase() === 'a') {
      const href = link.getAttribute('xlink:href') || link.getAttribute('href')
      if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
        link.setAttribute('target', '_blank')
        link.setAttribute('rel', 'noopener noreferrer')
      }
      // 添加视觉提示
      link.addEventListener('mouseenter', () => {
        container.style.cursor = 'pointer'
      })
      link.addEventListener('mouseleave', () => {
        container.style.cursor = 'grab'
      })
    }
  })

  // 为所有可交互节点添加悬停效果
  const nodes = svg.querySelectorAll('.node, .cluster, .edgeLabel')
  nodes.forEach(node => {
    node.addEventListener('mouseenter', () => {
      node.style.opacity = '0.8'
    })
    node.addEventListener('mouseleave', () => {
      node.style.opacity = '1'
    })
  })
}

const SYNC_HIGHLIGHT_BLOCK_THRESHOLD = 6
const HIGHLIGHT_FRAME_BUDGET_MS = 10
const LINE_NUMBER_RESIZE_BATCH_SIZE = 8

function decorateMacCodeBars(container, codeMacBar, codeElements) {
  if (!codeMacBar || !container) return
  const codeToolBars = Array.isArray(codeElements)
    ? Array.from(
        new Set(
          codeElements
            .map(codeEl => codeEl.closest('.code-toolbar'))
            .filter(Boolean)
        )
      )
    : Array.from(container.getElementsByClassName('code-toolbar'))
  codeToolBars.forEach(item => {
    try {
      const existPreMac = item.getElementsByClassName('pre-mac')
      if (existPreMac.length < 1) {
        const preMac = document.createElement('div')
        preMac.classList.add('pre-mac')
        preMac.innerHTML = '<span></span><span></span><span></span>'
        item.appendChild(preMac)
      }
    } catch (err) {
      console.warn('[PrismMac] pre-mac failed:', err)
    }
  })
}

function renderPrismMac(
  codeLineNumbers,
  codeMacBar,
  prismThemeLoaded,
  onlyCodeElements,
  previouslyHighlightedCodeElements = new WeakSet()
) {
  const container = getNotionArticle()
  let cancelled = false
  let idleTaskId = null
  let idleTaskTimer = null
  let highlightObserver = null

  // 仅对文章容器内的代码块做高亮；超长文章分片高亮，避免主线程长时间卡死
  const highlightTargets =
    container && typeof Prism.highlightElement === 'function'
      ? Array.isArray(onlyCodeElements)
        ? onlyCodeElements.filter(codeEl => container.contains(codeEl))
        : Array.from(
            container.querySelectorAll(
              'pre.notion-code code[class*="language-"], pre.notion-code code'
            )
          )
      : []

  const highlightCodeElement = codeEl => {
    const language = (codeEl.className || '').match(/language-([\w-]+)/)?.[1]
    if (
      !language ||
      !Prism.languages?.[language] ||
      previouslyHighlightedCodeElements.has(codeEl)
    ) {
      return
    }
    try {
      if (codeLineNumbers) {
        codeEl.closest('pre.notion-code')?.classList.add('line-numbers')
      }
      Prism.highlightElement(codeEl)
      previouslyHighlightedCodeElements.add(codeEl)
    } catch (err) {
      console.warn('[PrismMac] prism highlight failed:', err)
    }
  }

  if (
    highlightTargets.length > SYNC_HIGHLIGHT_BLOCK_THRESHOLD &&
    typeof IntersectionObserver !== 'undefined'
  ) {
    // Keep off-screen code as plain text until the reader approaches it.
    highlightObserver = new IntersectionObserver(
      entries => {
        const visibleCodeElements = entries
          .filter(entry => entry.isIntersecting)
          .map(entry => entry.target)

        visibleCodeElements.forEach(codeEl => {
          highlightObserver?.unobserve(codeEl)
          if (codeEl.isConnected) highlightCodeElement(codeEl)
        })
        decorateMacCodeBars(container, codeMacBar, visibleCodeElements)
      },
      { rootMargin: '300px 0px' }
    )
    highlightTargets.forEach(codeEl => highlightObserver.observe(codeEl))
  } else if (highlightTargets.length > SYNC_HIGHLIGHT_BLOCK_THRESHOLD) {
    // 优先同步高亮前 6 个代码块（首屏及附近），其余分帧增量高亮
    const initialBatch = highlightTargets.slice(
      0,
      SYNC_HIGHLIGHT_BLOCK_THRESHOLD
    )
    const remaining = highlightTargets.slice(SYNC_HIGHLIGHT_BLOCK_THRESHOLD)

    for (const codeEl of initialBatch) highlightCodeElement(codeEl)
    decorateMacCodeBars(container, codeMacBar, initialBatch)

    let cursor = 0
    const processChunk = deadline => {
      idleTaskId = null
      idleTaskTimer = null
      if (cancelled || !container?.isConnected) return

      const startTime =
        typeof performance !== 'undefined' ? performance.now() : Date.now()
      const processedCodeElements = []
      while (cursor < remaining.length) {
        const codeEl = remaining[cursor++]
        if (codeEl?.isConnected) {
          highlightCodeElement(codeEl)
          processedCodeElements.push(codeEl)
        }
        const elapsed =
          (typeof performance !== 'undefined'
            ? performance.now()
            : Date.now()) - startTime
        if (
          elapsed >= HIGHLIGHT_FRAME_BUDGET_MS ||
          (deadline &&
            typeof deadline.timeRemaining === 'function' &&
            deadline.timeRemaining() < 2)
        ) {
          break
        }
      }

      decorateMacCodeBars(container, codeMacBar, processedCodeElements)

      if (cursor < remaining.length && !cancelled) {
        scheduleNextChunk()
      }
    }

    const scheduleNextChunk = () => {
      if (typeof window !== 'undefined' && window.requestIdleCallback) {
        idleTaskId = window.requestIdleCallback(processChunk, { timeout: 250 })
      } else {
        idleTaskTimer = setTimeout(() => processChunk(), 16)
      }
    }

    scheduleNextChunk()
  } else if (Array.isArray(onlyCodeElements)) {
    for (const codeEl of highlightTargets) highlightCodeElement(codeEl)
    decorateMacCodeBars(container, codeMacBar, highlightTargets)
  } else {
    try {
      if (codeLineNumbers) {
        highlightTargets.forEach(codeEl =>
          codeEl.closest('pre.notion-code')?.classList.add('line-numbers')
        )
      }
      if (container && typeof Prism.highlightAllUnder === 'function') {
        Prism.highlightAllUnder(container)
      } else {
        Prism.highlightAll()
      }
    } catch (err) {
      console.warn('[PrismMac] prism highlight failed:', err)
    }
    decorateMacCodeBars(container, codeMacBar)
  }

  const stopLineNumbers = codeLineNumbers && !Array.isArray(onlyCodeElements)
    ? setupLineNumberAlignment(prismThemeLoaded)
    : () => {}

  return () => {
    cancelled = true
    highlightObserver?.disconnect()
    if (idleTaskId !== null && typeof window !== 'undefined') {
      window.cancelIdleCallback?.(idleTaskId)
    }
    if (idleTaskTimer !== null) {
      clearTimeout(idleTaskTimer)
    }
    stopLineNumbers()
  }
}

/**
 * 行号与代码行高的对齐校准
 * pre-wrap 下长行会折行，行号插件需要逐行测量实际渲染高度；
 * 测量结果受 字体加载/主题CSS/容器宽度/异步语言高亮 影响，
 * 这里统一在这些时机触发 resize（rAF 去抖），保证行号与内容严格对齐。
 */
const setupLineNumberAlignment = prismThemeLoaded => {
  const article = getNotionArticle()
  const lineNumbersPlugin = Prism?.plugins?.lineNumbers
  if (!article || typeof lineNumbersPlugin?.resize !== 'function') {
    return () => {}
  }

  let disposed = false
  let rafId = null
  let batchRafId = null

  const resizeAll = () => {
    rafId = null
    if (batchRafId) {
      cancelAnimationFrame(batchRafId)
      batchRafId = null
    }
    if (disposed || !article.isConnected) return
    const preCodes = Array.from(article.querySelectorAll('pre.line-numbers'))
    if (preCodes.length <= LINE_NUMBER_RESIZE_BATCH_SIZE) {
      for (const preCode of preCodes) {
        try {
          lineNumbersPlugin.resize(preCode)
        } catch (e) {
          /* ignore */
        }
      }
      return
    }

    // 长文章分帧校准行号，避免一次性全量强制回流卡死主线程
    let cursor = 0
    const runBatch = () => {
      batchRafId = null
      if (disposed || !article.isConnected) return
      const end = Math.min(cursor + LINE_NUMBER_RESIZE_BATCH_SIZE, preCodes.length)
      for (; cursor < end; cursor++) {
        const preCode = preCodes[cursor]
        if (!preCode?.isConnected) continue
        try {
          lineNumbersPlugin.resize(preCode)
        } catch (e) {
          /* ignore */
        }
      }
      if (cursor < preCodes.length && !disposed) {
        batchRafId = requestAnimationFrame(runBatch)
      }
    }
    runBatch()
  }

  const schedule = () => {
    if (disposed) return
    if (rafId) {
      cancelAnimationFrame(rafId)
    }
    rafId = requestAnimationFrame(resizeAll)
  }

  // 1. 高亮完成后的首次校准
  schedule()

  // 2. 代码主题CSS加载完成后（行高、字体可能变化）
  if (prismThemeLoaded && typeof prismThemeLoaded.then === 'function') {
    prismThemeLoaded.then(schedule).catch(() => {})
  }

  // 3. 网页字体加载完成后（字形度量变化引起折行变化）
  if (document.fonts?.ready?.then) {
    document.fonts.ready.then(schedule).catch(() => {})
  }

  // 4. 页面完全加载后兜底一次
  if (document.readyState !== 'complete') {
    window.addEventListener('load', schedule, { once: true })
  }

  // 6. 文章容器宽度变化（侧栏挂载、窗口缩放等引起折行变化）
  let resizeObserver = null
  if (typeof ResizeObserver !== 'undefined') {
    let lastWidth = article.getBoundingClientRect().width
    resizeObserver = new ResizeObserver(entries => {
      const width = entries?.[0]?.contentRect?.width
      if (width && Math.abs(width - lastWidth) > 0.5) {
        lastWidth = width
        schedule()
      }
    })
    resizeObserver.observe(article)
  }

  // 7. Notion 折叠块 <details> 展开后重新校准（隐藏状态下无法测量）
  const detailsObserver = new MutationObserver(mutationsList => {
    for (const m of mutationsList) {
      if (m.target.nodeName === 'DETAILS') {
        schedule()
        break
      }
    }
  })
  detailsObserver.observe(article, {
    attributes: true,
    attributeFilter: ['open'],
    subtree: true
  })

  // 8. 可访问性字号控件会切换 html class，代码折行高度随之变化，需要重新测量行号。
  let rootStyleObserver = null
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    rootStyleObserver = new MutationObserver(schedule)
    rootStyleObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style']
    })
  }

  return () => {
    disposed = true
    if (rafId) {
      cancelAnimationFrame(rafId)
    }
    if (batchRafId) {
      cancelAnimationFrame(batchRafId)
    }
    if (resizeObserver) {
      resizeObserver.disconnect()
    }
    detailsObserver.disconnect()
    if (rootStyleObserver) {
      rootStyleObserver.disconnect()
    }
  }
}

export default PrismMac
