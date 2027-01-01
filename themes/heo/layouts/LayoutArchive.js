import { useGlobal } from '@/lib/global'
import ArchiveTimeline from '../components/ArchiveTimeline'
import CategoryBar from '../components/CategoryBar'
import PageHeaderCard from '../components/PageHeaderCard'
import CONFIG from '../config'

const LayoutArchive = props => {
  const { archivePosts, categoryOptions, tagOptions } = props
  const { locale } = useGlobal()
  const safeArchivePosts =
    archivePosts && typeof archivePosts === 'object' ? archivePosts : {}

  const postTotal = Object.values(safeArchivePosts).reduce(
    (sum, list) =>
      sum + (Array.isArray(list) ? list.filter(Boolean).length : 0),
    0
  )
  const categoryTotal = Array.isArray(categoryOptions)
    ? categoryOptions.filter(category => category?.name).length
    : 0
  const tagTotal = Array.isArray(tagOptions)
    ? tagOptions.filter(tag => tag?.name).length
    : 0

  return (
    <div className='max-w-6xl w-full'>
      <PageHeaderCard
        icon='fas fa-archive'
        title={locale.NAV.ARCHIVE}
        subtitle={`共 ${postTotal} 篇文章 · ${categoryTotal} 个分类 · ${tagTotal} 个标签`}
      />

      <div className='p-5 rounded-xl border dark:border-gray-600 bg-[var(--heo-color-card)] dark:bg-[var(--heo-color-card-dark)]'>
        <CategoryBar {...props} border={false} />

        <div className='px-3'>
          <ArchiveTimeline archivePosts={safeArchivePosts} />
        </div>
      </div>
    </div>
  )
}

export default LayoutArchive
export { LayoutArchive, CONFIG as THEME_CONFIG }
