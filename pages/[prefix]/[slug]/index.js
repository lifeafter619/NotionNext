import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { resolvePostProps } from '@/lib/db/SiteDataApi'
import Slug from '..'
import {
  decodeStaticRouteSegment,
  encodeStaticRouteSegment,
  getStaticPathsBase
} from '@/lib/build/staticPaths'
import { isExport } from '@/lib/utils/buildMode'
import { checkSlugHasOneSlash } from '@/lib/utils/post'

const isStaticExport = process.env.EXPORT === 'true'

/**
 * 根据notion的slug访问页面
 * 解析二级目录 /article/about
 * @param {*} props
 * @returns
 */
const PrefixSlug = props => {
  return <Slug {...props} />
}

export async function getStaticPaths() {
  return getStaticPathsBase({
    from: 'slug-paths',
    filterFn: row => checkSlugHasOneSlash(row),
    mapPageToParams: row => ({
      params: {
        prefix: encodeStaticRouteSegment(row.slug.split('/')[0]),
        slug: encodeStaticRouteSegment(row.slug.split('/')[1])
      }
    })
  })
}

export async function getStaticProps({ params: { prefix, slug }, locale, revalidateReason }) {
  const { compileStaticArticleProps } = await import(
    '@/lib/server/renderNotionArticleHtml'
  )
  const props = compileStaticArticleProps(
    await resolvePostProps({
      prefix: isStaticExport ? decodeStaticRouteSegment(prefix) : prefix,
      slug: isStaticExport ? decodeStaticRouteSegment(slug) : slug,
      locale,
      revalidateReason
    })
  )

  // 未找到文章时用短 revalidate：Notion 瞬时异常也会走到这里，
  // 若按 NEXT_REVALIDATE_SECOND（默认一天）缓存 404，真实文章会被长时间误判
  return {
    props,
    revalidate: isStaticExport
      ? undefined
      : props.post
        ? siteConfig(
            'NEXT_REVALIDATE_SECOND',
            BLOG.NEXT_REVALIDATE_SECOND,
            props.NOTION_CONFIG
          )
        : 60,
    notFound: !props.post
  }
}

export default PrefixSlug
