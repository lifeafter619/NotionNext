import { Home } from '@/components/HeroIcons'
import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import SmartLink from './HeoLink'

const Logo = props => {
  const { siteInfo } = props
  return (
    <SmartLink
      href='/'
      className='flex flex-nowrap items-center cursor-pointer font-extrabold gap-2.5 tracking-tight'>
      <LazyImage
        src={siteConfig('BLOG_FAVICON') || siteInfo?.icon}
        width={26}
        height={26}
        sizes='26px'
        loading='eager'
        alt={siteConfig('AUTHOR')}
        className='hidden md:block rounded-full ring-1 ring-black/10 dark:ring-white/15 shadow-sm'
      />
      <div id='logo-text' className='group rounded-full flex-none relative px-2 py-0.5'>
        <div className='logo font-medium group-hover:opacity-0 opacity-100 visible group-hover:invisible text-base sm:text-lg my-auto rounded transition-opacity duration-200'>
          {siteConfig('TITLE')}
        </div>
        <div className='flex justify-center items-center rounded-full group-hover:bg-[var(--heo-color-primary)] w-full h-full group-hover:opacity-100 opacity-0 invisible group-hover:visible absolute inset-0 transition-[opacity,background-color] duration-200 shadow-sm'>
          <Home className={'w-5 h-5 stroke-white stroke-2'} />
        </div>
      </div>
    </SmartLink>
  )
}
export default Logo
