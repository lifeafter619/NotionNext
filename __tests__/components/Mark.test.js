import replaceSearchResult from '@/components/Mark'

describe('replaceSearchResult', () => {
  beforeEach(() => {
    document.body.innerHTML = '<article id="article">hello world</article>'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('inserts search highlights for matching article text', async () => {
    const article = document.getElementById('article')

    await replaceSearchResult({
      doms: article,
      search: 'hello',
      target: {
        element: 'span',
        className: 'search-highlight'
      }
    })

    expect(document.querySelectorAll('.search-highlight')).toHaveLength(1)
  })

  it('uses the native highlighter for article text', async () => {
    const article = document.getElementById('article')

    await replaceSearchResult({
      doms: article,
      search: 'hello',
      target: {
        element: 'span',
        className: 'search-highlight'
      }
    })

    expect(document.querySelectorAll('.search-highlight')).toHaveLength(1)
    expect(document.querySelector('.search-highlight')).toHaveTextContent(
      'hello'
    )
  })

  it('only allocates highlight fragments for text nodes that match', async () => {
    const container = document.createElement('div')
    container.innerHTML =
      '<p>first unrelated paragraph</p><p>needle</p><p>last unrelated paragraph</p>'
    const done = jest.fn()
    const fragmentSpy = jest.spyOn(document, 'createDocumentFragment')

    try {
      const result = await replaceSearchResult({
        doms: container,
        search: 'needle',
        target: { element: 'mark', className: 'search-highlight', done }
      })

      expect(result).toBe(1)
      expect(container.querySelector('mark')).toHaveTextContent('needle')
      expect(fragmentSpy).toHaveBeenCalledTimes(1)
      expect(done).toHaveBeenCalledWith(1)
    } finally {
      fragmentSpy.mockRestore()
    }
  })

  it('keeps existing callers synchronous unless yielding is requested', async () => {
    const article = document.getElementById('article')
    const result = replaceSearchResult({
      doms: article,
      search: 'hello',
      target: { element: 'span', className: 'search-highlight' }
    })

    expect(document.querySelectorAll('.search-highlight')).toHaveLength(1)
    await result
  })

  it('yields between batches for large articles when requested', async () => {
    const article = document.getElementById('article')
    article.innerHTML = Array.from(
      { length: 5 },
      (_, index) => `<p>${index === 4 ? 'needle' : `text ${index}`}</p>`
    ).join('')
    const setTimeoutSpy = jest.spyOn(window, 'setTimeout')

    try {
      await replaceSearchResult({
        doms: article,
        search: 'needle',
        target: { element: 'span', className: 'search-highlight' },
        yieldEvery: 2
      })

      expect(setTimeoutSpy).toHaveBeenCalledTimes(2)
      expect(document.querySelectorAll('.search-highlight')).toHaveLength(1)
    } finally {
      setTimeoutSpy.mockRestore()
    }
  })

  it('stops between batches when the current search is cancelled', async () => {
    const article = document.getElementById('article')
    article.innerHTML = Array.from(
      { length: 5 },
      (_, index) => `<p>${index === 4 ? 'needle' : `text ${index}`}</p>`
    ).join('')
    let checkpoints = 0

    const result = await replaceSearchResult({
      doms: article,
      search: 'needle',
      target: { element: 'span', className: 'search-highlight' },
      yieldEvery: 2,
      shouldContinue: () => ++checkpoints < 2
    })

    expect(result).toBe(0)
    expect(checkpoints).toBe(2)
    expect(document.querySelectorAll('.search-highlight')).toHaveLength(0)
  })
})
