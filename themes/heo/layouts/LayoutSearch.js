import LazyImage from '@/components/LazyImage'
import replaceSearchResult from '@/components/Mark'
import { siteConfig } from '@/lib/config'
import { isAlgoliaSearchEnabled } from '@/lib/plugins/algoliaConfig'
import { isBrowser } from '@/lib/utils'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useRef, useState } from 'react'
import SmartLink from '../components/HeoLink'
import SearchNav from '../components/SearchNav'
import CONFIG from '../config'
import { formatDate, getPostHref, getSearchText } from './helpers'

const MAX_SEARCH_SNIPPETS = 3

function escapeHtml(value) {
  return getSearchText(value).replace(/[&<>"']/g, char => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }
    return entities[char]
  })
}

function sanitizeAlgoliaHighlight(value) {
  return escapeHtml(value)
    .replace(
      /&lt;span class=(&quot;|&#39;)text-red-500 font-bold\1&gt;/g,
      '<span class="text-red-500 font-bold">'
    )
    .replace(/&lt;\/span&gt;/g, '</span>')
}

function getResultSnippet(results, keyword) {
  if (!Array.isArray(results) || !keyword) return ''
  const snippets = results
    .filter(Boolean)
    .map(result => String(result))
    .filter(result => result.toLowerCase().includes(keyword))
    .slice(0, MAX_SEARCH_SNIPPETS)

  return snippets.join('...')
}

function getBodySnippet(content, keyword) {
  const text = getSearchText(content)
  if (!text || !keyword) return ''

  const lowerText = text.toLowerCase()
  const indexInText = lowerText.indexOf(keyword)
  if (indexInText < 0) return ''

  const start = Math.max(0, indexInText - 50)
  const end = Math.min(text.length, indexInText + 150)
  return `${start > 0 ? '...' : ''}${text.substring(start, end)}${
    end < text.length ? '...' : ''
  }`
}

function algoliaFieldHasMatch(field) {
  if (!field) return false
  if (field.matchLevel && field.matchLevel !== 'none') return true
  if (Array.isArray(field.matchedWords) && field.matchedWords.length > 0) {
    return true
  }
  return /<span\b[^>]*>/.test(String(field.value || ''))
}

function appendKeywordToHref(href, keyword) {
  if (!keyword || !href || href === '#') return href

  try {
    const isAbsolute = /^https?:\/\//i.test(href)
    const base = siteConfig('LINK') || 'https://notionnext.local'
    const url = new URL(href, base)
    url.searchParams.set('keyword', keyword)
    url.search = url.search.replace(/\+/g, '%20')

    if (isAbsolute) return url.toString()
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    const [pathAndQuery, hash = ''] = href.split('#')
    const separator = pathAndQuery.includes('?') ? '&' : '?'
    return `${pathAndQuery}${separator}keyword=${encodeURIComponent(keyword)}${
      hash ? `#${hash}` : ''
    }`
  }
}

function getSearchResultDisplay(post, currentSearch, isAlgolia) {
  let displayContent = getSearchText(post?.summary)
  let displayTitle = getSearchText(post?.title) || '未命名'
  let showJumpButton = false
  let matchLocation = ''

  if (isAlgolia) {
    const contentMatch = algoliaFieldHasMatch(post?._snippetResult?.content)
    const summaryMatch = algoliaFieldHasMatch(post?._snippetResult?.summary)
    const titleMatch = algoliaFieldHasMatch(post?._highlightResult?.title)
    const highlightedSummary = sanitizeAlgoliaHighlight(post.summary)
    const highlightedTitle = sanitizeAlgoliaHighlight(post.title)

    return {
      displayContent: highlightedSummary ? (
        <span dangerouslySetInnerHTML={{ __html: highlightedSummary }} />
      ) : (
        ''
      ),
      displayTitle: (
        <span
          dangerouslySetInnerHTML={{
            __html: highlightedTitle || '未命名'
          }}
        />
      ),
      showJumpButton: contentMatch,
      matchLocation: contentMatch
        ? '文章内容'
        : summaryMatch
          ? '摘要'
          : titleMatch
            ? '标题'
            : ''
    }
  }

  const keyword = getSearchText(currentSearch).trim().toLowerCase()
  if (!keyword) {
    return { displayContent, displayTitle, showJumpButton, matchLocation }
  }

  const resultSnippet = getResultSnippet(post.results, keyword)
  if (resultSnippet) {
    return {
      displayContent: resultSnippet,
      displayTitle,
      showJumpButton: true,
      matchLocation: '文章内容'
    }
  }

  const titleMatch = getSearchText(post.title).toLowerCase().includes(keyword)
  const summaryMatch = getSearchText(post.summary)
    .toLowerCase()
    .includes(keyword)
  const bodySnippet = getBodySnippet(post.content, keyword)

  if (bodySnippet) {
    displayContent = bodySnippet
    showJumpButton = true
    matchLocation = '文章内容'
  } else if (summaryMatch) {
    matchLocation = '摘要'
  } else if (titleMatch) {
    matchLocation = '标题'
  }

  return { displayContent, displayTitle, showJumpButton, matchLocation }
}

const SearchInlineStatus = ({ currentSearch }) => (
  <div
    role='status'
    aria-live='polite'
    className='mb-4 flex items-center gap-3 rounded-lg border border-yellow-300/70 bg-yellow-50 px-4 py-3 text-sm text-gray-700 dark:border-yellow-500/30 dark:bg-yellow-500/10 dark:text-gray-200'>
    <span className='h-2 w-2 rounded-full bg-yellow-500 animate-pulse' />
    <span className='font-medium'>正在搜索</span>
    {currentSearch && (
      <span className='min-w-0 truncate text-gray-500 dark:text-gray-400'>
        {currentSearch}
      </span>
    )}
  </div>
)

const SearchSkeletonRows = () => (
  <div aria-hidden='true' className='space-y-4'>
    {[0, 1, 2].map(index => (
      <div
        key={index}
        className='rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-[#1e1e1e]'>
        <div className='h-4 w-2/3 rounded bg-gray-200 dark:bg-gray-700' />
        <div className='mt-3 h-3 w-full rounded bg-gray-100 dark:bg-gray-800' />
        <div className='mt-2 h-3 w-5/6 rounded bg-gray-100 dark:bg-gray-800' />
      </div>
    ))}
  </div>
)

const SearchErrorState = ({ onRetry }) => (
  <div
    role='alert'
    className='mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-center dark:border-red-500/30 dark:bg-red-500/10'>
    <p className='font-medium text-red-700 dark:text-red-300'>
      搜索服务暂时不可用，请稍后重试
    </p>
    <button
      type='button'
      onClick={onRetry}
      className='mt-3 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400'>
      重试
    </button>
  </div>
)

const SearchMatchIndicator = ({ canJump, matchLocation, onJump }) => {
  if (!matchLocation) return null

  if (!canJump) {
    return (
      <div className='mt-2 inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400'>
        <i className='fas fa-location-dot' aria-hidden='true' />
        <span>匹配位置 </span>
        <span>{`(${matchLocation})`}</span>
      </div>
    )
  }

  return (
    <button
      type='button'
      className='mt-2 inline-flex items-center gap-1 rounded-md bg-yellow-50 px-3 py-1.5 text-xs font-bold text-yellow-700 hover:bg-yellow-100 dark:bg-yellow-500/10 dark:text-yellow-400 dark:hover:bg-yellow-500/20 transition-colors'
      onClick={onJump}
      aria-label={`跳转到搜索位置（${matchLocation}）`}>
      <i className='fas fa-search-location' aria-hidden='true' />
      <span>跳转到搜索位置</span>
      <span className='text-gray-500 dark:text-gray-400'>
        {` (${matchLocation})`}
      </span>
    </button>
  )
}

const SearchResultCard = ({
  post,
  index,
  currentSearch,
  siteInfo,
  isAlgolia = false
}) => {
  const router = useRouter()
  const showCover = post?.pageCoverThumbnail || siteInfo?.pageCover
  const { displayContent, displayTitle, showJumpButton, matchLocation } =
    getSearchResultDisplay(post, currentSearch, isAlgolia)
  const postHref = getPostHref(post)
  const hrefWithKeyword = appendKeywordToHref(postHref, currentSearch)
  const canJumpToMatch = showJumpButton && postHref !== '#'
  const postTags = Array.isArray(post?.tags)
    ? post.tags.map(tag => getSearchText(tag)).filter(Boolean)
    : []
  const createdDate = formatDate(post?.createdTime)
  const titleText = getSearchText(post?.title) || '未命名'
  const category = getSearchText(post?.category)

  return (
    <article className='replace bg-white dark:bg-[#1e1e1e] rounded-lg border border-gray-200 dark:border-gray-700 p-4 flex gap-4 hover:border-yellow-500 dark:hover:border-yellow-500 transition-colors duration-200 group'>
      {showCover && (
        <SmartLink
          href={postHref}
          className='heo-post-cover w-40 md:w-48 flex-shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800'>
          <LazyImage
            priority={index === 0}
            width={480}
            height={210}
            sizes='(min-width: 720px) 12rem, 10rem'
            src={post?.pageCoverThumbnail || siteInfo?.pageCover}
            alt={titleText}
            className='w-full h-full object-cover object-center'
          />
        </SmartLink>
      )}
      <div className='flex-1 flex flex-col justify-between min-w-0'>
        <div>
          <SmartLink href={postHref} className='block'>
            <h3 className='text-lg font-bold text-gray-800 dark:text-gray-100 group-hover:text-yellow-600 dark:group-hover:text-yellow-500 transition-colors line-clamp-2'>
              {displayTitle}
            </h3>
            {displayContent && (
              <div className='text-gray-600 dark:text-gray-400 text-sm mt-1 line-clamp-3 bg-gray-50 dark:bg-gray-800 p-2 rounded-md'>
                {displayContent}
              </div>
            )}
          </SmartLink>
          <SearchMatchIndicator
            canJump={canJumpToMatch}
            matchLocation={matchLocation}
            onJump={() => void router.push(hrefWithKeyword)}
          />
        </div>
        <div className='flex items-center flex-wrap gap-3 mt-2 text-xs text-gray-500'>
          {category && (
            <span className='px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-md'>
              <i className='fas fa-folder mr-1'></i>
              {category}
            </span>
          )}
          {postTags.slice(0, 2).map(tag => (
            <span
              key={tag}
              className='px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded-md'>
              #{tag}
            </span>
          ))}
          {createdDate && (
            <span>
              <i className='fas fa-calendar mr-1'></i>
              {createdDate}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

const SearchResultGridCard = ({
  post,
  index,
  currentSearch,
  siteInfo,
  isAlgolia = false
}) => {
  const router = useRouter()
  const showCover = post?.pageCoverThumbnail || siteInfo?.pageCover
  const { displayContent, displayTitle, showJumpButton, matchLocation } =
    getSearchResultDisplay(post, currentSearch, isAlgolia)
  const postHref = getPostHref(post)
  const canJumpToMatch = showJumpButton && postHref !== '#'
  const hrefWithFragment = showJumpButton
    ? appendKeywordToHref(postHref, currentSearch)
    : postHref
  const createdDate = formatDate(post?.createdTime)
  const titleText = getSearchText(post?.title) || '未命名'
  const category = getSearchText(post?.category)

  return (
    <article className='replace bg-white dark:bg-[#1e1e1e] rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden hover:border-yellow-500 dark:hover:border-yellow-500 transition-colors duration-200 group h-full flex flex-col'>
      {showCover && (
        <SmartLink
          href={postHref}
          className='heo-post-cover w-full overflow-hidden bg-gray-100 dark:bg-gray-800'>
          <LazyImage
            priority={index === 0}
            width={480}
            height={210}
            sizes='(min-width: 720px) 33vw, 100vw'
            src={post?.pageCoverThumbnail || siteInfo?.pageCover}
            alt={titleText}
            className='w-full h-full object-cover object-center'
          />
        </SmartLink>
      )}
      <div className='p-4 flex-1 flex flex-col justify-between'>
        <div>
          <SmartLink href={postHref} className='block'>
            <h3 className='font-bold text-gray-800 dark:text-gray-100 group-hover:text-yellow-600 dark:group-hover:text-yellow-500 transition-colors'>
              {displayTitle}
            </h3>
            {displayContent && (
              <div className='text-gray-600 dark:text-gray-400 text-sm mt-2 line-clamp-3 bg-gray-50 dark:bg-gray-800 p-2 rounded-md'>
                {displayContent}
              </div>
            )}
          </SmartLink>
          <SearchMatchIndicator
            canJump={canJumpToMatch}
            matchLocation={matchLocation}
            onJump={() => void router.push(hrefWithFragment)}
          />
        </div>
        <div className='flex items-center gap-2 mt-3 text-xs text-gray-500'>
          {category && (
            <span className='px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-md'>
              {category}
            </span>
          )}
          {createdDate && <span>{createdDate}</span>}
        </div>
      </div>
    </article>
  )
}

const LayoutSearch = props => {
  const { keyword, posts } = props
  const router = useRouter()
  const currentSearch = getSearchText(keyword || router?.query?.s)
  const [sortOrder, setSortOrder] = useState('relevance')
  const [viewMode, setViewMode] = useState('list')
  const [algoliaState, setAlgoliaState] = useState({
    status: 'idle',
    hits: []
  })
  const [retryToken, setRetryToken] = useState(0)
  const searchGenerationRef = useRef(0)

  const enableAlgolia = isAlgoliaSearchEnabled(siteConfig)

  useEffect(() => {
    if (!enableAlgolia || !currentSearch) {
      searchGenerationRef.current += 1
      setAlgoliaState({ status: 'idle', hits: [] })
      return
    }

    const generation = ++searchGenerationRef.current
    const isCurrentGeneration = () => searchGenerationRef.current === generation
    setAlgoliaState({ status: 'loading', hits: [] })
    const runAlgoliaSearch = async () => {
      try {
        const algoliaModule = await import('algoliasearch')
        if (!isCurrentGeneration()) return

        const createAlgoliaClient = algoliaModule.default || algoliaModule
        const client = createAlgoliaClient(
          siteConfig('ALGOLIA_APP_ID'),
          siteConfig('ALGOLIA_SEARCH_ONLY_APP_KEY')
        )
        const index = client.initIndex(siteConfig('ALGOLIA_INDEX'))
        const { hits } = await index.search(currentSearch, {
          attributesToSnippet: ['content:150', 'summary:100'],
          highlightPreTag: '<span class="text-red-500 font-bold">',
          highlightPostTag: '</span>'
        })

        if (!isCurrentGeneration()) return
        const uniqueHitsMap = new Map()
        const searchHits = Array.isArray(hits) ? hits : []
        searchHits.forEach(hit => {
          const key = hit?.slug || hit?.objectID
          if (key && !uniqueHitsMap.has(key)) {
            uniqueHitsMap.set(key, hit)
          }
        })
        const uniqueHits = Array.from(uniqueHitsMap.values())

        const mappedHits = uniqueHits.map(hit => ({
          ...hit,
          id: hit.objectID,
          title: hit._highlightResult?.title?.value || hit.title,
          summary:
            hit._snippetResult?.summary?.value ||
            hit._snippetResult?.content?.value ||
            hit.summary,
          slug: hit.slug,
          href: getPostHref(hit),
          createdTime: hit.createdTime || hit.createdTimestamp
        }))
        setAlgoliaState({
          status: mappedHits.length > 0 ? 'success' : 'empty',
          hits: mappedHits
        })
      } catch {
        if (!isCurrentGeneration()) return
        setAlgoliaState({ status: 'error', hits: [] })
      }
    }
    runAlgoliaSearch()

    return () => {
      if (isCurrentGeneration()) searchGenerationRef.current += 1
    }
  }, [currentSearch, enableAlgolia, retryToken])

  const displayPosts = useMemo(() => {
    const hasSettledAlgoliaResults =
      algoliaState.status === 'success' || algoliaState.status === 'empty'
    const sourcePosts =
      enableAlgolia && hasSettledAlgoliaResults
        ? algoliaState.hits
        : Array.isArray(posts)
          ? posts
          : []
    return sourcePosts.filter(
      post => post?.slug || post?.objectID || post?.href
    )
  }, [algoliaState, enableAlgolia, posts])
  const usingAlgoliaResults = enableAlgolia && algoliaState.status === 'success'

  const sortedPosts = useMemo(() => {
    if (!displayPosts) return []
    return [...displayPosts].sort((a, b) => {
      if (sortOrder === 'newest') {
        return new Date(b.createdTime || 0) - new Date(a.createdTime || 0)
      } else if (sortOrder === 'oldest') {
        return new Date(a.createdTime || 0) - new Date(b.createdTime || 0)
      }
      return 0
    })
  }, [displayPosts, sortOrder])

  useEffect(() => {
    if (!currentSearch || usingAlgoliaResults || !isBrowser) {
      return
    }

    let isAborted = false
    const markResults = () => {
      if (!isAborted) {
        replaceSearchResult({
          doms: document.getElementsByClassName('replace'),
          search: currentSearch,
          target: {
            element: 'span',
            className: 'text-red-500 border-b border-dashed'
          }
        })
      }
    }

    if (window.requestIdleCallback) {
      const taskId = window.requestIdleCallback(markResults, { timeout: 600 })
      return () => {
        isAborted = true
        window.cancelIdleCallback(taskId)
      }
    }

    const timeoutId = window.setTimeout(markResults, 80)
    return () => {
      isAborted = true
      window.clearTimeout(timeoutId)
    }
  }, [currentSearch, sortedPosts, usingAlgoliaResults, viewMode])

  const hasSearch = Boolean(currentSearch)
  const hasResults = sortedPosts.length > 0
  const loading = enableAlgolia && algoliaState.status === 'loading'
  const hasSearchError = enableAlgolia && algoliaState.status === 'error'

  return (
    <div id='search-page-wrapper' className='px-5 md:px-0'>
      <SearchNav {...props} />
      <div className='mt-6'>
        {hasSearch && (
          <div className='mb-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-[#1e1e1e]'>
            <div className='flex flex-col md:flex-row md:items-center justify-between gap-4'>
              <div>
                <h1 className='text-2xl font-bold dark:text-white flex items-center gap-2'>
                  <i className='fas fa-search text-yellow-500'></i>
                  搜索结果
                </h1>
                <p className='text-gray-600 dark:text-gray-400 mt-1'>
                  找到{' '}
                  <span className='font-bold text-gray-900 dark:text-yellow-500'>
                    {sortedPosts.length}
                  </span>{' '}
                  篇关于
                  <span className='font-bold mx-1'>
                    {'"'}
                    {currentSearch}
                    {'"'}
                  </span>{' '}
                  的文章
                </p>
              </div>

              <div className='flex items-center gap-3'>
                <div className='flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-lg p-1'>
                  <button
                    onClick={() => setSortOrder('relevance')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      sortOrder === 'relevance'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-yellow-500 shadow'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}>
                    <i className='fas fa-star mr-1'></i>相关
                  </button>
                  <button
                    onClick={() => setSortOrder('newest')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      sortOrder === 'newest'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-yellow-500 shadow'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}>
                    <i className='fas fa-clock mr-1'></i>最新
                  </button>
                  <button
                    onClick={() => setSortOrder('oldest')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      sortOrder === 'oldest'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-yellow-500 shadow'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}>
                    <i className='fas fa-history mr-1'></i>最早
                  </button>
                </div>

                <div className='flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1'>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-2 rounded-md transition-all ${
                      viewMode === 'list'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-yellow-500 shadow'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}>
                    <i className='fas fa-list'></i>
                  </button>
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-2 rounded-md transition-all ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-yellow-500 shadow'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}>
                    <i className='fas fa-th-large'></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {loading && <SearchInlineStatus currentSearch={currentSearch} />}

        {hasSearchError && (
          <SearchErrorState onRetry={() => setRetryToken(token => token + 1)} />
        )}

        {(loading ||
          hasResults ||
          (hasSearch && !hasResults && !hasSearchError)) && (
          <div id='posts-wrapper'>
            {hasResults ? (
              viewMode === 'list' ? (
                <div className='space-y-4'>
                  {sortedPosts.map((post, index) => (
                    <SearchResultCard
                      key={post.id || post.slug || post.objectID || index}
                      post={post}
                      index={index}
                      currentSearch={currentSearch}
                      siteInfo={props.siteInfo}
                      isAlgolia={usingAlgoliaResults}
                    />
                  ))}
                </div>
              ) : (
                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
                  {sortedPosts.map((post, index) => (
                    <SearchResultGridCard
                      key={post.id || post.slug || post.objectID || index}
                      post={post}
                      index={index}
                      currentSearch={currentSearch}
                      siteInfo={props.siteInfo}
                      isAlgolia={usingAlgoliaResults}
                    />
                  ))}
                </div>
              )
            ) : loading ? (
              <SearchSkeletonRows />
            ) : (
              <div className='text-center py-16 bg-white dark:bg-[#1e1e1e] rounded-lg'>
                <i className='fas fa-search text-6xl text-gray-300 dark:text-gray-600 mb-4'></i>
                <p className='text-xl text-gray-600 dark:text-gray-400'>
                  未找到相关文章
                </p>
                <p className='text-gray-500 dark:text-gray-500 mt-2'>
                  尝试使用不同的关键词搜索
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default LayoutSearch
export { LayoutSearch, CONFIG as THEME_CONFIG }
