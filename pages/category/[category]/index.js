import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { cleanPostListForClient } from '@/lib/utils/clientPost'
import { isExport } from '@/lib/utils/buildMode'
import { prunePagePropsForRoute } from '@/lib/db/pagePropsPruner'
import { DynamicLayout } from '@/themes/theme'

/**
 * 分类页
 * @param {*} props
 * @returns
 */
export default function Category(props) {
  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return <DynamicLayout theme={theme} layoutName='LayoutPostList' {...props} />
}

export async function getStaticProps({ params: { category }, locale }) {
  const from = 'category-props'
  let props = await fetchGlobalAllData({ from, locale })

  // 过滤状态；allPages 缺失时兜底为空列表，避免 fallback 请求期间构建崩溃
  props.posts = (props.allPages || []).filter(
    page => page?.type === 'Post' && page.status === 'Published'
  )
  // 处理过滤
  props.posts = props.posts.filter(post => post?.category === category)

  // 处理文章页数
  props.postCount = props.posts.length
  // 处理分页
  const POST_LIST_STYLE = siteConfig(
    'POST_LIST_STYLE',
    'page',
    props?.NOTION_CONFIG
  )
  if (POST_LIST_STYLE === 'scroll') {
    // 滚动列表 给前端返回所有数据
  } else if (POST_LIST_STYLE === 'page') {
    props.posts = props.posts?.slice(
      0,
      siteConfig('POSTS_PER_PAGE', 12, props?.NOTION_CONFIG)
    )
  }

  props.posts = cleanPostListForClient(props.posts)
  delete props.allPages

  props = { ...props, category }
  prunePagePropsForRoute(props, { route: 'category' })
  if (props.notice?.blockMap) {
    const { compileStaticNoticeProps } = await import(
      '@/lib/server/renderNotionArticleHtml'
    )
    compileStaticNoticeProps(props)
  }

  return {
    props,
    revalidate: isExport()
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}

export async function getStaticPaths() {
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  if (siteMode === 'seo' || siteMode === 'starter') {
    return { paths: [], fallback: false }
  }
  const from = 'category-paths'
  const { categoryOptions } = await fetchGlobalAllData({ from })
  const categories = Array.isArray(categoryOptions)
    ? categoryOptions.filter(
        category =>
          typeof category?.name === 'string' && category.name.length > 0
      )
    : []
  return {
    paths: categories.map(category => ({
      params: { category: category?.name }
    })),
    fallback: isExport() ? false : 'blocking'
  }
}
