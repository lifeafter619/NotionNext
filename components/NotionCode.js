import { useCallback, useEffect, useRef, useState } from 'react'
import { Text, useNotionContext } from 'react-notion-x'

export function getNotionCodeLanguage(block, defaultLanguage = 'typescript') {
  const language = block?.properties?.language?.[0]?.[0] || defaultLanguage
  switch (String(language).toLowerCase()) {
    case 'c++':
      return 'cpp'
    case 'f#':
      return 'fsharp'
    default:
      return String(language).toLowerCase()
  }
}

function getNotionCodeText(block) {
  const title = block?.properties?.title
  if (!Array.isArray(title)) return ''
  return title
    .map(segment => (Array.isArray(segment) ? segment[0] : segment))
    .filter(value => value !== undefined && value !== null)
    .join('')
}

export function NotionCode({ block, defaultLanguage = 'typescript', className }) {
  const { recordMap } = useNotionContext()
  const content = getNotionCodeText(block)
  const language = getNotionCodeLanguage(block, defaultLanguage)
  const caption = block?.properties?.caption
  const [isCopied, setIsCopied] = useState(false)
  const copyTimeout = useRef(null)

  useEffect(
    () => () => {
      if (copyTimeout.current) clearTimeout(copyTimeout.current)
    },
    []
  )

  const copyCode = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = content
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        textarea.remove()
      }
      setIsCopied(true)
      if (copyTimeout.current) clearTimeout(copyTimeout.current)
      copyTimeout.current = setTimeout(() => setIsCopied(false), 1200)
    } catch {
      setIsCopied(false)
    }
  }, [content])

  return (
    <>
      <pre className={`notion-code language-${language} ${className || ''}`} tabIndex={0}>
        <div className='notion-code-copy'>
          <button
            type='button'
            className='notion-code-copy-button'
            aria-label='Copy code'
            onClick={() => {
              void copyCode()
            }}>
            ⧉
          </button>
          {isCopied && (
            <div className='notion-code-copy-tooltip'>
              <div>Copied</div>
            </div>
          )}
        </div>
        <code className={`language-${language}`}>{content}</code>
      </pre>
      {caption && (
        <figcaption className='notion-asset-caption'>
          <Text value={caption} block={block} />
        </figcaption>
      )}
    </>
  )
}

