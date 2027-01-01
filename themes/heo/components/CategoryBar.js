import { ChevronDoubleLeft, ChevronDoubleRight } from '@/components/HeroIcons'
import { useGlobal } from '@/lib/global'
import SmartLink from './HeoLink'
import { useRouter } from 'next/router'
import { useRef, useState } from 'react'

/**
 * 博客列表上方分类导航条
 */
export default function CategoryBar(props) {
  const { categoryOptions, border = true } = props
  const { locale } = useGlobal()
  const [scrollRight, setScrollRight] = useState(false)
  const safeCategoryOptions = Array.isArray(categoryOptions)
    ? categoryOptions.filter(category => category?.name)
    : []
  const categoryBarItemsRef = useRef(null)

  const handleToggleScroll = () => {
    if (categoryBarItemsRef.current) {
      const { scrollWidth, clientWidth } = categoryBarItemsRef.current
      if (scrollRight) {
        categoryBarItemsRef.current.scrollLeft = 0
      } else {
        categoryBarItemsRef.current.scrollLeft = scrollWidth - clientWidth
      }
      setScrollRight(!scrollRight)
    }
  }

  return (
    <div
      id='category-bar'
      className={`flex flex-nowrap justify-between items-center h-12 mb-4 gap-2 w-full rounded-xl transition-[border-color,box-shadow] duration-200 ${
        border
          ? 'lg:bg-[var(--heo-color-card)] dark:lg:bg-[var(--heo-color-card-dark)] lg:border lg:border-[var(--geist-border)] lg:shadow-[var(--geist-shadow-sm)] lg:px-2.5 lg:py-1.5'
          : 'py-1'
      }`}>
      <div
        id='category-bar-items'
        ref={categoryBarItemsRef}
        className='scroll-smooth min-w-0 flex-1 rounded-lg scroll-hidden flex justify-start flex-nowrap items-center gap-1 overflow-x-auto'>
        <MenuItem href='/' name={locale.NAV.INDEX} isHome />
        {safeCategoryOptions.map((c, index) => (
          <MenuItem
            key={index}
            href={`/category/${encodeURIComponent(c.name)}`}
            name={c.name}
          />
        ))}
      </div>

      <div
        id='category-bar-next'
        className='flex shrink-0 items-center justify-center gap-1'>
        <button
          id='right'
          type='button'
          aria-label={scrollRight ? '滚动到分类开头' : '滚动到分类末尾'}
          className='cursor-pointer w-9 h-9 flex items-center justify-center rounded-full text-zinc-500 dark:text-zinc-400 hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors'
          onClick={handleToggleScroll}>
          {scrollRight ? (
            <ChevronDoubleLeft className='w-4 h-4' />
          ) : (
            <ChevronDoubleRight className='w-4 h-4' />
          )}
        </button>
        <SmartLink
          href='/category'
          className='hidden min-[375px]:inline-flex items-center px-2.5 py-1 rounded-lg whitespace-nowrap text-sm font-semibold text-zinc-700 dark:text-zinc-200 transition-colors duration-150 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-[var(--heo-color-primary)] dark:hover:text-[var(--heo-color-accent)]'>
          {locale.MENU.CATEGORY}
        </SmartLink>
      </div>
    </div>
  )
}

const MenuItem = ({ href, name, isHome = false }) => {
  const router = useRouter()
  const { category } = router.query
  const selected = isHome ? router.pathname === '/' && !category : category === name
  return (
    <SmartLink
      href={href}
      className={`whitespace-nowrap min-h-9 flex items-center duration-150 transition-[background-color,color,box-shadow] text-sm font-medium px-3 py-1 rounded-lg ${
        selected
          ? 'text-white bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] dark:text-zinc-950 shadow-[0_1px_2px_rgba(15,23,42,0.12)]'
          : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
      }`}>
      {name}
    </SmartLink>
  )
}
