import {
  AI_PLATFORMS,
  buildAiPrompt,
  extractArticleMarkdownFromDom,
  htmlToMarkdownLite
} from '@/lib/utils/articleToMarkdown'

describe('articleToMarkdown utilities', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('extracts clean Markdown from #notion-article DOM while stripping UI chrome', () => {
    document.body.innerHTML = `
      <div id="notion-article">
        <article class="notion-page">
          <h2>核心架构<a class="notion-hash-link" href="#arch">#</a></h2>
          <p>这是一段包含 <strong>加粗</strong>、<em>斜体</em> 和 <code>inline</code> 的正文，附带 <a href="/about">关于页</a>。</p>
          <pre class="notion-code language-js"><div class="notion-code-copy-button">Copy</div><code class="language-js">const x = 1\nconsole.log(x)</code></pre>
          <blockquote><p>一段引用内容</p></blockquote>
          <ul>
            <li>条目一</li>
            <li>条目二</li>
          </ul>
          <table>
            <tr><th>指标</th><th>结果</th></tr>
            <tr><td>LCP</td><td>1.1s</td></tr>
          </table>
        </article>
      </div>
    `

    const md = extractArticleMarkdownFromDom({
      post: {
        title: '性能优化实战',
        category: '工程实践',
        tags: ['Next.js', 'Perf'],
        publishDay: '2026-12-01',
        summary: '如何让博客翻页如丝般顺滑'
      },
      pageUrl: 'https://blog.example.com/article/perf'
    })

    expect(md).toContain('# 性能优化实战')
    expect(md).toContain('- URL: https://blog.example.com/article/perf')
    expect(md).toContain('- Category: 工程实践')
    expect(md).toContain('- Tags: Next.js, Perf')
    expect(md).toContain('> 如何让博客翻页如丝般顺滑')
    expect(md).toContain('## 核心架构')
    expect(md).not.toContain('#arch')
    expect(md).toContain('**加粗**')
    expect(md).toContain('*斜体*')
    expect(md).toContain('`inline`')
    expect(md).toContain('[关于页](https://blog.example.com/about)')
    expect(md).toContain('```js\nconst x = 1\nconsole.log(x)\n```')
    expect(md).not.toContain('Copy')
    expect(md).toContain('> 一段引用内容')
    expect(md).toContain('- 条目一\n- 条目二')
    expect(md).toContain('| 指标 | 结果 |\n| --- | --- |\n| LCP | 1.1s |')
  })

  it('converts static HTML via htmlToMarkdownLite without DOM dependencies', () => {
    const html =
      '<h2>标题</h2><p>你好 <strong>世界</strong>，访问 <a href="https://example.com">示例</a>，去掉 <del>旧内容</del>。</p><pre class="notion-code"><code class="language-ts">const a: number = 1</code></pre><ol><li>第一步</li><li>第二步</li></ol><ul><li><input type="checkbox" checked> 已完成</li><li><input type="checkbox"> 待办</li></ul><details><summary>展开详情</summary><p>隐藏说明</p></details><table><tr><th>指标</th><th>值</th></tr><tr><td>LCP</td><td>1.0s</td></tr></table>'
    const md = htmlToMarkdownLite(html)

    expect(md).toContain('## 标题')
    expect(md).toContain('你好 **世界**，访问 [示例](https://example.com)，去掉 ~~旧内容~~。')
    expect(md).toContain('```ts\nconst a: number = 1\n```')
    expect(md).toContain('1. 第一步\n2. 第二步')
    expect(md).toContain('- [x] 已完成\n- [ ] 待办')
    expect(md).toContain('**展开详情**\n\n隐藏说明')
    expect(md).toContain('| 指标 | 值 |\n| --- | --- |\n| LCP | 1.0s |')
  })

  it('builds URL prompts and full-content prompts for AI platforms', () => {
    const shortPrompt = buildAiPrompt({
      title: '测试文章',
      url: 'https://blog.example.com/article/demo',
      includeContent: false
    })
    expect(shortPrompt).toContain('《测试文章》')
    expect(shortPrompt).toContain('https://blog.example.com/article/demo')

    const fullPrompt = buildAiPrompt({
      title: '测试文章',
      url: 'https://blog.example.com/article/demo',
      markdown: '# 测试文章\n\n正文内容',
      includeContent: true
    })
    expect(fullPrompt).toContain('正文内容')

    const ids = AI_PLATFORMS.map(p => p.id)
    expect(ids).toEqual(
      expect.arrayContaining(['doubao', 'deepseek', 'kimi', 'chatgpt', 'claude', 'perplexity'])
    )
  })
})
