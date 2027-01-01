import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { prunePagePropsForRoute } from '@/lib/db/pagePropsPruner'
import { DynamicLayout } from '@/themes/theme'
import { selectCategoryPreviewPostsForClient } from '@/lib/utils/clientPost'

/**
 * 分类首页
 * @param {*} props
 * @returns
 */
export default function Category(props) {
  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return (
    <DynamicLayout theme={theme} layoutName='LayoutCategoryIndex' {...props} />
  )
}

export async function getStaticProps({ locale }) {
  const props = await fetchGlobalAllData({
    from: 'category-index-props',
    locale
  })
  props.categoryPreviewPosts = selectCategoryPreviewPostsForClient(
    props.allPages,
    props.categoryOptions
  )
  delete props.allPages
  prunePagePropsForRoute(props, { route: 'category-index' })
  if (props.notice?.blockMap) {
    const { compileStaticNoticeProps } = await import(
      '@/lib/server/renderNotionArticleHtml'
    )
    compileStaticNoticeProps(props)
  }
  return {
    props,
    revalidate: process.env.EXPORT
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}
