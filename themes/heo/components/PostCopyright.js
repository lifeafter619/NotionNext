import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import CONFIG from '../config'
import NotByAI from '@/components/NotByAI'
import QrCode from '@/components/QrCode'
import { resolveArticleCopyrightText } from '@/lib/utils/articleCopyright'
import {
  stripTransientQueryParamsFromAsPath,
  stripTransientQueryParamsFromUrl
} from '@/lib/utils/stripTransientUrlParams'

/**
 * 版权声明
 * @returns
 */
export default function PostCopyright({ post }) {
  const router = useRouter()
  const [path, setPath] = useState(
    siteConfig('LINK') + stripTransientQueryParamsFromAsPath(router.asPath)
  )
  useEffect(() => {
    setPath(stripTransientQueryParamsFromUrl(window.location.href))
  }, [router.asPath])

  const { locale } = useGlobal()
  const copyrightText = resolveArticleCopyrightText({
    post,
    locale,
    mode: siteConfig('HEO_ARTICLE_COPYRIGHT', null, CONFIG)
  })

  if (!copyrightText) {
    return <></>
  }

  return (
    <section className='dark:text-zinc-300 mt-6 mx-1'>
      <div className='flex justify-between items-center overflow-x-auto whitespace-nowrap text-sm rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[var(--heo-color-card-muted)]/75 dark:bg-white/[0.03] p-5 leading-7 border-l-[3px] border-l-[var(--heo-color-primary)] dark:border-l-[var(--heo-color-accent)] relative'>
        <ul className='flex-1 space-y-0.5'>
          <li>
            <strong className='mr-2 font-semibold text-zinc-900 dark:text-zinc-100'>
              {locale.COMMON.AUTHOR}:
            </strong>
            <SmartLink href={'/about'} className='hover:underline'>
              {siteConfig('AUTHOR')}
            </SmartLink>
          </li>
          <li>
            <strong className='mr-2 font-semibold text-zinc-900 dark:text-zinc-100'>
              {locale.COMMON.URL}:
            </strong>
            <a
              className='whitespace-normal break-words hover:underline text-zinc-600 dark:text-zinc-400'
              href={path}>
              {path}
            </a>
          </li>
          <li>
            <strong className='mr-2 font-semibold text-zinc-900 dark:text-zinc-100'>
              {locale.COMMON.COPYRIGHT}:
            </strong>
            <span className='text-zinc-600 dark:text-zinc-400'>
              {copyrightText}
            </span>
          </li>
          {siteConfig('HEO_ARTICLE_NOT_BY_AI', false, CONFIG) && (
            <li className='pt-1'>
              <NotByAI />
            </li>
          )}
        </ul>
        <div className='ml-4 hidden md:block'>
          <div className='w-24 h-24 bg-white p-1.5 rounded-xl border border-black/[0.06] shadow-[var(--geist-shadow-sm)] overflow-hidden'>
            <QrCode value={path} />
          </div>
        </div>
      </div>
    </section>
  )
}
