import { fireEvent, render, screen } from '@testing-library/react'
import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server.node'
import LazyImage, {
  adjustImgSize,
  buildResponsiveSrcSet
} from '@/components/LazyImage'

describe('LazyImage Component', () => {
  const defaultProps = {
    src: '/test-image.jpg',
    alt: 'Test image'
  }

  it('does not warn when rendering priority image fetch priority hints', () => {
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    try {
      render(<LazyImage {...defaultProps} priority />)

      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('renders with required props', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toBeInTheDocument()
    expect(image).toHaveAttribute('alt', 'Test image')
    expect(image).toHaveAttribute('data-notion-next-fallback-managed', 'true')
  })

  it('applies custom className', () => {
    const customClass = 'custom-image-class'
    render(<LazyImage {...defaultProps} className={customClass} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveClass(customClass)
  })

  it('sets width and height attributes', () => {
    render(<LazyImage {...defaultProps} width={300} height={200} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('width', '300')
    expect(image).toHaveAttribute('height', '200')
  })

  it('uses fixed pixel sizes for fixed-width images', () => {
    render(
      <LazyImage
        {...defaultProps}
        src='https://example.com/avatar.jpg?width=1200'
        width={120}
        height={120}
      />
    )

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('sizes', '120px')
  })

  it('requests small Notion proxy images at their rendered width', () => {
    const source =
      'https://img.cdn.619.pp.ua/image/attachment%3Apage-icon?table=block&id=page-id'
    const optimized = adjustImgSize(source, 24)

    expect(optimized).toContain('width=24')
    expect(buildResponsiveSrcSet(optimized, 24)).toBeUndefined()
  })

  it('does not expose oversized responsive candidates for fixed icons', () => {
    const source =
      'https://img.cdn.619.pp.ua/image/attachment%3Apage-icon?table=block&id=page-id'

    render(<LazyImage src={source} alt='Fixed icon' width={24} height={24} />)

    const image = screen.getByAltText('Fixed icon')
    expect(image.getAttribute('src')).toContain('width=24')
    expect(image).not.toHaveAttribute('srcset')
  })

  it('does not append optimization parameters to unrelated image hosts', () => {
    const source = 'https://example.com/avatar.jpg'

    expect(adjustImgSize(source, 24)).toBe(source)
  })

  it('offers an efficient candidate for narrow high-density cards', () => {
    const source = 'https://example.com/card.jpg?width=1010'

    expect(buildResponsiveSrcSet(source, 1010)).toContain('width=680 680w')
  })

  it('uses a capped low-DPR mobile source without reducing desktop candidates', () => {
    const { container } = render(
      <LazyImage
        src='https://example.com/card.jpg?width=1010'
        alt='Card cover'
        width={1010}
        height={440}
        mobileMaxWidth={480}
      />
    )

    const source = container.querySelector('picture > source')
    const image = screen.getByAltText('Card cover')

    expect(source).toHaveAttribute(
      'media',
      '(max-width: 720px) and (max-resolution: 1.99dppx)'
    )
    expect(source).toHaveAttribute('srcset', expect.stringContaining('width=480 480w'))
    expect(source.getAttribute('srcset')).not.toContain('width=640')
    expect(image.getAttribute('srcset')).toContain('width=680 680w')
  })

  it('does not request a second mobile candidate for priority images', () => {
    const { container } = render(
      <LazyImage
        src='https://example.com/card.jpg?width=1010'
        alt='Priority cover'
        width={1010}
        height={440}
        mobileMaxWidth={480}
        priority
      />
    )

    expect(container.querySelector('picture')).not.toBeInTheDocument()
    expect(screen.getByAltText('Priority cover').getAttribute('srcset')).toContain(
      'width=680 680w'
    )
  })

  it('uses integer width descriptors when image metadata contains decimals', () => {
    const source = 'https://example.com/content.jpg?width=1080'
    const srcSet = buildResponsiveSrcSet(source, 692.9896240234375)

    expect(srcSet).toContain('width=693 693w')
    expect(srcSet).not.toMatch(/\d+\.\d+w/)
  })

  it('omits invalid auto width and height attributes when dimensions are not provided', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).not.toHaveAttribute('width')
    expect(image).not.toHaveAttribute('height')
  })

  it('handles priority loading', () => {
    render(<LazyImage {...defaultProps} priority />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('loading', 'eager')
  })

  it('marks priority images as high fetch priority', () => {
    render(<LazyImage {...defaultProps} priority />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('fetchpriority', 'high')
  })

  it('uses the optimized image URL immediately for priority images', () => {
    render(
      <LazyImage
        {...defaultProps}
        src='https://images.unsplash.com/photo.jpg?width=1080&q=80'
        priority
      />
    )

    const image = screen.getByAltText('Test image')
    expect(image.getAttribute('src')).toContain('width=')
    expect(image.getAttribute('src')).not.toContain('data:image/gif')
  })

  it('does not allocate a JavaScript preloader for priority images', () => {
    const OriginalImage = global.Image
    const imageConstructor = jest.fn().mockImplementation(() => ({}))
    global.Image = imageConstructor

    try {
      render(<LazyImage {...defaultProps} priority />)

      expect(imageConstructor).not.toHaveBeenCalled()
    } finally {
      global.Image = OriginalImage
    }
  })

  it('uses lazy loading by default', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('loading', 'lazy')
  })

  it('renders eager images with their real source without making them high priority', () => {
    render(
      <LazyImage
        {...defaultProps}
        src='https://example.com/image.jpg?width=1080'
        loading='eager'
      />
    )

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('loading', 'eager')
    expect(image.getAttribute('src')).toContain('width=')
    expect(image).not.toHaveAttribute('fetchpriority')
    expect(document.querySelector('link[rel="preload"][as="image"]')).toBeNull()
  })

  it('handles click events', () => {
    const handleClick = jest.fn()
    render(<LazyImage {...defaultProps} onClick={handleClick} />)

    const image = screen.getByAltText('Test image')
    image.click()

    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('handles load event', async () => {
    const handleLoad = jest.fn()

    render(<LazyImage {...defaultProps} priority onLoad={handleLoad} />)
    fireEvent.load(screen.getByAltText('Test image'))

    expect(handleLoad).toHaveBeenCalled()
  })

  it('handles error gracefully', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')

    // Simulate image error
    fireEvent.error(image)

    // Component should still be in the document
    expect(image).toBeInTheDocument()
  })

  it('falls back past a failed relative fallback image', () => {
    render(
      <LazyImage
        {...defaultProps}
        fallbackSrc='/broken-fallback.jpg'
        placeholderSrc='/placeholder.jpg'
      />
    )

    const image = screen.getByAltText('Test image')
    fireEvent.error(image)
    expect(image).toHaveAttribute('src', '/broken-fallback.jpg')

    fireEvent.error(image)
    expect(image).toHaveAttribute('src', '/placeholder.jpg')
  })

  it('applies correct decoding attribute', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('decoding', 'async')
  })

  it('does not send the blog referrer to any image domain', () => {
    render(
      <LazyImage
        {...defaultProps}
        src='https://image.66619.eu.org/file/example.png'
        priority
      />
    )

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(image).toHaveAttribute('loading', 'eager')
    expect(image).toHaveAttribute('fetchpriority', 'high')
  })

  it('keeps no-referrer behavior independent of Vercel image domains', () => {
    render(
      <LazyImage
        {...defaultProps}
        src='https://example-project.vercel.app/image.png'
        priority
      />
    )

    expect(screen.getByAltText('Test image')).toHaveAttribute(
      'referrerpolicy',
      'no-referrer'
    )
  })

  it('handles missing src gracefully', () => {
    const { container } = render(<LazyImage alt='Test image' />)

    expect(container.firstChild).toBeNull()
  })

  it('applies custom styles', () => {
    const customStyle = { border: '1px solid red' }
    render(<LazyImage {...defaultProps} style={customStyle} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveStyle('border: 1px solid red')
  })

  it('exposes the real src and srcset immediately for lazy images', () => {
    // 懒加载图片服务端直出真实资源，浏览器无需等待 JS 水合即可开始加载
    const notionSrc = 'https://example.com/image.jpg?width=1200'
    render(<LazyImage {...defaultProps} src={notionSrc} />)

    const image = screen.getByAltText('Test image')
    expect(image.getAttribute('src')).toContain('width=')
    expect(image.getAttribute('src')).not.toContain('data:image/gif')
    expect(image).toHaveAttribute('srcset')
    expect(image.getAttribute('srcset')).toContain('320w')
    expect(image).toHaveAttribute('loading', 'lazy')
  })

  it('passes a custom fetchPriority hint through to the img element', () => {
    render(<LazyImage {...defaultProps} loading='eager' fetchPriority='low' />)

    expect(screen.getByAltText('Test image')).toHaveAttribute(
      'fetchpriority',
      'low'
    )
  })

  it('keeps the mobile image candidate when an eager image has high fetch priority', () => {
    const { container } = render(
      <LazyImage
        src='https://example.com/card.jpg?width=1010'
        alt='High priority mobile cover'
        width={1010}
        height={440}
        mobileMaxWidth={480}
        loading='eager'
        fetchPriority='high'
      />
    )

    expect(container.querySelector('picture source')).toHaveAttribute(
      'srcset',
      expect.stringContaining('480w')
    )
    expect(screen.getByAltText('High priority mobile cover')).toHaveAttribute(
      'fetchpriority',
      'high'
    )
  })

  it('generates srcset for priority Notion-like image URLs', () => {
    const notionSrc = 'https://example.com/image.jpg?width=1200'
    render(<LazyImage {...defaultProps} src={notionSrc} priority />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('srcset')
    expect(image.getAttribute('srcset')).toContain('320w')
    expect(image.getAttribute('srcset')).toContain('640w')
  })

  it('falls a failed priority Notion image back to the server proxy without retaining the failed srcset', () => {
    const notionSrc =
      'https://img.cdn.619.pp.ua/image/attachment%3Aimage-id%3Acover.jpg?table=block&id=block-id&width=1200'
    render(<LazyImage {...defaultProps} src={notionSrc} priority />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('srcset')

    fireEvent.error(image)

    expect(image.getAttribute('src')).toMatch(/^\/api\/proxy-image\?url=/)
    expect(image).not.toHaveAttribute('srcset')
  })

  it('does not observe the viewport for lazy loading', () => {
    // 加载时机完全交给浏览器原生 loading=lazy，不再自建 IntersectionObserver
    const OriginalIntersectionObserver = global.IntersectionObserver
    const observe = jest.fn()
    global.IntersectionObserver = class MockIntersectionObserver {
      observe = observe

      unobserve() {}
    }

    try {
      const notionSrc = 'https://example.com/image.jpg?width=1200'
      render(<LazyImage {...defaultProps} src={notionSrc} />)

      const image = screen.getByAltText('Test image')
      expect(observe).not.toHaveBeenCalled()
      expect(image.getAttribute('srcset')).toContain('320w')
    } finally {
      global.IntersectionObserver = OriginalIntersectionObserver
    }
  })

  it('lets the real img element carry lazy requests without a JS preloader', () => {
    const OriginalImage = global.Image
    const imageConstructor = jest.fn().mockImplementation(() => ({}))

    global.Image = imageConstructor

    try {
      render(
        <LazyImage
          {...defaultProps}
          src='https://images.unsplash.com/photo.jpg?width=1080&q=80'
        />
      )

      expect(screen.getByAltText('Test image').getAttribute('src')).toContain(
        'width='
      )
      expect(imageConstructor).not.toHaveBeenCalled()
    } finally {
      global.Image = OriginalImage
    }
  })

  it('keeps optimized sources stable from server render through narrow viewport hydration', async () => {
    const originalWindowDescriptor = Object.getOwnPropertyDescriptor(
      global,
      'window'
    )
    const originalDocumentDescriptor = Object.getOwnPropertyDescriptor(
      global,
      'document'
    )
    const originalInnerWidthDescriptor = Object.getOwnPropertyDescriptor(
      window,
      'innerWidth'
    )
    const originalScreenWidthDescriptor = Object.getOwnPropertyDescriptor(
      window.screen,
      'width'
    )
    const props = {
      ...defaultProps,
      src: 'https://images.unsplash.com/photo.jpg?width=1080&q=80',
      width: 1080,
      priority: true
    }
    let serverMarkup
    let container
    let root
    let consoleErrorSpy
    let consoleWarnSpy

    try {
      Reflect.deleteProperty(global, 'window')
      Reflect.deleteProperty(global, 'document')
      serverMarkup = renderToString(<LazyImage {...props} />)
    } finally {
      Object.defineProperty(global, 'window', originalWindowDescriptor)
      Object.defineProperty(global, 'document', originalDocumentDescriptor)
    }

    try {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: 480
      })
      Object.defineProperty(window.screen, 'width', {
        configurable: true,
        value: 1920
      })

      container = document.createElement('div')
      container.innerHTML = serverMarkup
      document.body.appendChild(container)

      const serverImage = container.querySelector('img')
      expect(serverImage.getAttribute('src')).toContain('width=1080')

      consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})

      await act(async () => {
        root = hydrateRoot(container, <LazyImage {...props} />)
      })

      const hydratedImage = container.querySelector('img')
      expect(hydratedImage.getAttribute('src')).toContain('width=1080')
      expect(hydratedImage.getAttribute('srcset')).toContain('320w')
      expect(hydratedImage.getAttribute('srcset')).toContain('480w')

      const hydrationWarnings = [
        ...consoleErrorSpy.mock.calls,
        ...consoleWarnSpy.mock.calls
      ].filter(call =>
        /hydration|did not match|server html|prop [`']?src/i.test(
          call.map(String).join(' ')
        )
      )
      expect(hydrationWarnings).toEqual([])
    } finally {
      if (root) {
        await act(async () => {
          root.unmount()
        })
      }
      container?.remove()
      consoleErrorSpy?.mockRestore()
      consoleWarnSpy?.mockRestore()
      if (originalInnerWidthDescriptor) {
        Object.defineProperty(
          window,
          'innerWidth',
          originalInnerWidthDescriptor
        )
      } else {
        Reflect.deleteProperty(window, 'innerWidth')
      }
      if (originalScreenWidthDescriptor) {
        Object.defineProperty(
          window.screen,
          'width',
          originalScreenWidthDescriptor
        )
      } else {
        Reflect.deleteProperty(window.screen, 'width')
      }
    }
  })
})
