import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import PageAiActions from '@/components/PageAiActions'

describe('PageAiActions (Mintlify-style AI menu)', () => {
  const writeTextMock = jest.fn(() => Promise.resolve())
  const openMock = jest.fn()
  let originalStaticExport
  let originalInnerHeight

  beforeEach(() => {
    originalStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT
    originalInnerHeight = window.innerHeight
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT
    writeTextMock.mockClear()
    openMock.mockClear()

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock }
    })
    window.open = openMock

    document.body.innerHTML =
      '<div id="notion-article"><h2>章节一</h2><p>这是文章正文内容。</p></div>'
  })

  afterEach(() => {
    if (originalStaticExport === undefined) {
      delete process.env.NEXT_PUBLIC_STATIC_EXPORT
    } else {
      process.env.NEXT_PUBLIC_STATIC_EXPORT = originalStaticExport
    }
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: originalInnerHeight
    })
    document.body.innerHTML = ''
  })

  const samplePost = {
    id: 'post-1',
    slug: 'article/ai-friendly',
    title: '让博客对 AI 更友好',
    category: '技术',
    tags: ['AI', 'Markdown'],
    publishDay: '2026-12-20'
  }

  it('copies page Markdown on primary button click', async () => {
    render(<PageAiActions post={samplePost} />)

    fireEvent.click(screen.getByRole('button', { name: '复制页面为 Markdown' }))

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1)
    })
    const copied = writeTextMock.mock.calls[0][0]
    expect(copied).toContain('# 让博客对 AI 更友好')
    expect(copied).toContain('## 章节一')
    expect(copied).toContain('这是文章正文内容。')
    expect(await screen.findByText('已复制 Markdown')).toBeInTheDocument()
  })

  it('keeps the download URL alive until the browser starts the download', () => {
    const previousCreateObjectURL = URL.createObjectURL
    const previousRevokeObjectURL = URL.revokeObjectURL
    const anchorClick = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    URL.createObjectURL = jest.fn(() => 'blob:markdown-download')
    URL.revokeObjectURL = jest.fn()
    jest.useFakeTimers()

    try {
      render(<PageAiActions post={samplePost} />)
      fireEvent.click(
        screen.getByRole('button', { name: '在 AI 工具中打开或导出 Markdown' })
      )
      fireEvent.click(screen.getByRole('menuitem', { name: /下载 .md 文件/ }))

      expect(URL.revokeObjectURL).not.toHaveBeenCalled()
      jest.advanceTimersByTime(1000)
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:markdown-download')
    } finally {
      jest.useRealTimers()
      anchorClick.mockRestore()
      if (previousCreateObjectURL) URL.createObjectURL = previousCreateObjectURL
      else delete URL.createObjectURL
      if (previousRevokeObjectURL) URL.revokeObjectURL = previousRevokeObjectURL
      else delete URL.revokeObjectURL
    }
  })

  it('opens dropdown menu with Doubao, DeepSeek, Kimi, ChatGPT, Claude, and Perplexity', async () => {
    render(<PageAiActions post={samplePost} locale='en' />)

    fireEvent.click(
      screen.getByRole('button', { name: '在 AI 工具中打开或导出 Markdown' })
    )

    expect(screen.getByRole('menu', { name: 'AI 友好操作菜单' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 豆包 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 DeepSeek 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 Kimi 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 ChatGPT 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 Claude 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /在 Perplexity 中打开/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^查看 Markdown 源码/ })).toHaveAttribute(
      'href',
      '/api/post/markdown?slug=article%2Fai-friendly&locale=en'
    )

    // 点击豆包：先复制带正文的完整提示词，再打开豆包
    fireEvent.click(screen.getByRole('menuitem', { name: /在 豆包 中打开/ }))
    await waitFor(() => {
      expect(openMock).toHaveBeenCalledTimes(1)
    })
    expect(writeTextMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock.mock.calls[0][0]).toContain('这是文章正文内容。')
    expect(openMock.mock.calls[0][0]).toMatch(/^https:\/\/www\.doubao\.com\/chat\/\?q=/)

    // 重新打开并点击 Claude：直接带提示词打开 Claude
    fireEvent.click(
      screen.getByRole('button', { name: '在 AI 工具中打开或导出 Markdown' })
    )
    fireEvent.click(screen.getByRole('menuitem', { name: /在 Claude 中打开/ }))
    await waitFor(() => {
      expect(openMock).toHaveBeenCalledTimes(2)
    })
    expect(openMock.mock.calls[1][0]).toMatch(/^https:\/\/claude\.ai\/new\?q=/)
  })

  it('opens the AI platform before waiting for clipboard access', async () => {
    let finishClipboardWrite
    writeTextMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishClipboardWrite = resolve
        })
    )
    render(<PageAiActions post={samplePost} />)
    fireEvent.click(
      screen.getByRole('button', { name: '在 AI 工具中打开或导出 Markdown' })
    )
    fireEvent.click(screen.getByRole('menuitem', { name: /在 豆包 中打开/ }))

    expect(openMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock).toHaveBeenCalledTimes(1)
    finishClipboardWrite()
    await waitFor(() => {
      expect(screen.getByText('已复制正文并打开 豆包')).toBeInTheDocument()
    })
  })

  it('uses the article URL when the static export has no Markdown API', () => {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = 'true'
    render(<PageAiActions post={samplePost} />)
    fireEvent.click(
      screen.getByRole('button', { name: '在 AI 工具中打开或导出 Markdown' })
    )

    expect(screen.queryByText('查看 Markdown 源码')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /在 ChatGPT 中打开/ }))

    expect(openMock).toHaveBeenCalledTimes(1)
    expect(new URL(openMock.mock.calls[0][0]).searchParams.get('q')).toContain(
      window.location.href.split('#')[0]
    )
  })

  it('keeps the dropdown inside a short mobile viewport', () => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 320
    })
    render(<PageAiActions post={samplePost} />)
    const toggle = screen.getByRole('button', {
      name: '在 AI 工具中打开或导出 Markdown'
    })
    const anchor = toggle.parentElement.parentElement
    anchor.getBoundingClientRect = () => ({
      top: 250,
      right: 360,
      bottom: 282,
      left: 300,
      width: 60,
      height: 32
    })
    fireEvent.click(toggle)

    const menu = screen.getByRole('menu', { name: 'AI 友好操作菜单' })
    expect(menu).toHaveStyle({
      top: '12px',
      maxHeight: '230px',
      overflowY: 'auto'
    })
    fireEvent.click(toggle)
  })

  it('closes dropdown on Escape key and returns focus to toggle button', () => {
    render(<PageAiActions post={samplePost} />)
    const toggle = screen.getByRole('button', {
      name: '在 AI 工具中打开或导出 Markdown'
    })
    fireEvent.click(toggle)
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'ArrowDown' })
    const items = screen.getAllByRole('menuitem')
    expect(document.activeElement).toBe(items[0])

    fireEvent.keyDown(document, { key: 'End' })
    expect(document.activeElement).toBe(items[items.length - 1])

    fireEvent.keyDown(document, { key: 'Home' })
    expect(document.activeElement).toBe(items[0])

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(toggle)
  })
})
