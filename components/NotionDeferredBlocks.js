import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

const Code = dynamic(
  () => import('./NotionCode').then(module => module.NotionCode),
  { ssr: false }
)

const Equation = dynamic(
  () =>
    import('@/components/Equation').then(async m => {
      await import('@/lib/plugins/mhchem')
      return m.Equation
    }),
  { ssr: false }
)

const deferredEquationQueue = []
let deferredEquationFrame = null

function scheduleDeferredEquationFlush() {
  if (typeof window.requestIdleCallback === 'function') {
    return window.requestIdleCallback(flushDeferredEquationQueue, {
      timeout: 1000
    })
  }
  return window.setTimeout(flushDeferredEquationQueue, 0)
}

function flushDeferredEquationQueue() {
  deferredEquationFrame = null
  let rendered = 0
  while (deferredEquationQueue.length > 0 && rendered < 1) {
    const entry = deferredEquationQueue.shift()
    if (entry.cancelled) continue
    entry.callback()
    rendered += 1
  }
  if (deferredEquationQueue.length > 0) {
    deferredEquationFrame = scheduleDeferredEquationFlush()
  }
}

export function scheduleDeferredEquationRender(callback) {
  const entry = { callback, cancelled: false }
  deferredEquationQueue.push(entry)
  if (deferredEquationFrame === null) {
    deferredEquationFrame = scheduleDeferredEquationFlush()
  }
  return () => {
    entry.cancelled = true
  }
}

let deferredNotionObserver = null
let deferredNotionObserverConstructor = null
const deferredNotionTargets = new Map()

function observeDeferredNotionBlock(target, callback) {
  if (typeof IntersectionObserver !== 'function') {
    callback()
    return () => {}
  }

  if (
    !deferredNotionObserver ||
    deferredNotionObserverConstructor !== IntersectionObserver
  ) {
    deferredNotionObserverConstructor = IntersectionObserver
    deferredNotionObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return
          const render = deferredNotionTargets.get(entry.target)
          if (!render) return
          deferredNotionTargets.delete(entry.target)
          deferredNotionObserver.unobserve?.(entry.target)
          render()
        })
      },
      { rootMargin: '320px 0px' }
    )
  }

  deferredNotionTargets.set(target, callback)
  deferredNotionObserver.observe(target)
  return () => {
    deferredNotionTargets.delete(target)
    deferredNotionObserver?.unobserve?.(target)
  }
}

export const DeferredEquation = props => {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)
  const cancelRenderRef = useRef(null)

  useEffect(() => {
    const target = ref.current
    if (!target) return undefined
    const stopObserving = observeDeferredNotionBlock(target, () => {
      cancelRenderRef.current = scheduleDeferredEquationRender(() =>
        setReady(true)
      )
    })
    return () => {
      stopObserving()
      cancelRenderRef.current?.()
    }
  }, [])

  if (ready) return <Equation {...props} />

  const label = props.math || props.block?.properties?.title?.[0]?.[0] || ''
  return (
    <span
      ref={ref}
      role='button'
      tabIndex={0}
      aria-label={label}
      className={`notion-equation-placeholder ${
        props.inline ? 'notion-equation-inline' : 'notion-equation-block'
      }`}
    />
  )
}

export const DeferredCode = props => {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)
  const cancelRenderRef = useRef(null)

  useEffect(() => {
    const target = ref.current
    if (!target) return undefined
    const stopObserving = observeDeferredNotionBlock(target, () => {
      cancelRenderRef.current = scheduleDeferredEquationRender(() =>
        setReady(true)
      )
    })
    return () => {
      stopObserving()
      cancelRenderRef.current?.()
    }
  }, [])

  if (ready) return <Code {...props} />

  const title = props.block?.properties?.title
  const text = Array.isArray(title)
    ? title
        .map(segment => (Array.isArray(segment) ? segment[0] : segment))
        .join('')
    : ''
  const lineCount = Math.max(1, String(text).split('\n').length)
  const minHeight = Math.min(720, Math.max(96, lineCount * 22 + 32))

  return (
    <pre
      ref={ref}
      className='notion-code notion-code-placeholder'
      aria-label='Code block'
      aria-busy='true'
      style={{ minHeight }}
    />
  )
}
