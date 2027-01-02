import BLOG from '@/blog.config'
import useNotification from '@/components/Notification'
import { siteConfig } from '@/lib/config'
import dynamic from 'next/dynamic'
import { resolvePostProps } from '@/lib/db/SiteDataApi'
import { useGlobal } from '@/lib/global'
import useProtectedPost from '@/hooks/useProtectedPost'
import ArticleLock from '@/components/ArticleLock'
import { checkSlugHasNoSlash } from '@/lib/utils/post'
import { DynamicLayout } from '@/themes/theme'
import { useRouter } from 'next/router'
import PropTypes from 'prop-types'
import {
  decodeStaticRouteSegment,
  encodeStaticRouteSegment,
  getStaticPathsBase
} from '@/lib/build/staticPaths'
import { isExport } from '@/lib/utils/buildMode'

const isStaticExport = process.env.EXPORT === 'true'
const TechGrow = dynamic(() => import('@/components/TechGrow'), { ssr: false })

/**
 * 根据notion的slug访问页面
 * 只解析一级目录例如 /about
 * @param {*} props
 * @returns
 */
const Slug = props => {
  const router = useRouter()
  const { locale } = useGlobal()
  const access = useProtectedPost(props.post, router, locale, props.postUnlockUnavailable)
  const { showNotification, Notification } = useNotification()
  const validPassword = async password => {
    const valid = await access.validPassword(password)
    if (valid) showNotification(locale.COMMON.ARTICLE_UNLOCK_TIPS)
    return valid
  }
  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return (
    <>
      {access.unlockError && <p role='alert' className='p-4 text-center text-red-600'>{access.unlockError}</p>}
      {props.postUnlockUnavailable
        ? <ArticleLock unavailable post={props.post} />
        : <DynamicLayout theme={theme} layoutName='LayoutSlug' {...props} {...access} validPassword={validPassword} />}
      {props.post?.password && !access.lock && <Notification />}
      {siteConfig('TECHGROW_ENABLE', false, props.NOTION_CONFIG) && (
        <TechGrow lock={access.lock} />
      )}
    </>
  )
}

Slug.propTypes = {
  post: PropTypes.shape({
    id: PropTypes.string,
    slug: PropTypes.string,
    password: PropTypes.string,
    content: PropTypes.array,
    toc: PropTypes.array,
    blockMap: PropTypes.shape({
      block: PropTypes.oneOfType([PropTypes.object, PropTypes.array])
    })
  }),
  NOTION_CONFIG: PropTypes.object
}

export async function getStaticPaths() {
  return getStaticPathsBase({
    from: 'slug-paths',
    filterFn: row => checkSlugHasNoSlash(row),
    mapPageToParams: row => ({
      params: { prefix: encodeStaticRouteSegment(row.slug) }
    })
  })
}

export async function getStaticProps({ params: { prefix }, locale, revalidateReason }) {
  const { compileStaticArticleProps } = await import(
    '@/lib/server/renderNotionArticleHtml'
  )
  const props = compileStaticArticleProps(
    await resolvePostProps({
      prefix: isStaticExport ? decodeStaticRouteSegment(prefix) : prefix,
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

export default Slug
