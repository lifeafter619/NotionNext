import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { isAlgoliaSearchEnabled } from '@/lib/plugins/algoliaConfig'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'
import { withHeoSubPath } from '../utils/path'

const AlgoliaSearchModal = dynamic(
  () => import('@/components/AlgoliaSearchModal'),
  { ssr: false }
)

/**
 * 搜索按钮
 * 仅在 Algolia 已启用且用户触发搜索后才挂载模态框，避免未启用时全站首屏下载 algoliasearch。
 */
export default function SearchButton(props) {
  const { locale } = useGlobal()
  const router = useRouter()
  const searchModal = useRef(null)
  const algoliaEnabled = isAlgoliaSearchEnabled(siteConfig)
  const [mountAlgoliaModal, setMountAlgoliaModal] = useState(false)

  useEffect(() => {
    if (!algoliaEnabled || !mountAlgoliaModal) return
    searchModal.current?.openSearch?.()
  }, [algoliaEnabled, mountAlgoliaModal])

  function handleSearch() {
    if (algoliaEnabled) {
      if (searchModal.current?.openSearch) {
        searchModal.current.openSearch()
      } else {
        setMountAlgoliaModal(true)
      }
    } else {
      router.push(withHeoSubPath('/search'))
    }
  }

  return (
    <>
      <button
        type='button'
        onClick={handleSearch}
        title={locale.NAV.SEARCH}
        aria-label={locale.NAV.SEARCH}
        className='cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.1] rounded-full w-9 h-9 flex justify-center items-center duration-150 transition-colors'>
        <i title={locale.NAV.SEARCH} className='fa-solid fa-magnifying-glass' />
      </button>
      {algoliaEnabled && mountAlgoliaModal && (
        <AlgoliaSearchModal cRef={searchModal} {...props} />
      )}
    </>
  )
}
