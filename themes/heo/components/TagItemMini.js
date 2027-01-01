import { HashTag } from '@/components/HeroIcons'
import SmartLink from './HeoLink'

const TagItemMini = ({ tag, selected = false }) => {
  return (
    <SmartLink
      key={tag}
      href={selected ? '/' : `/tag/${encodeURIComponent(tag.name)}`}
      passHref
      className={`cursor-pointer inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap border transition-[background-color,border-color,color] duration-150 ${
        selected
          ? 'bg-[var(--heo-color-primary)] dark:bg-[var(--heo-color-accent)] text-white dark:text-zinc-950 border-transparent'
          : 'bg-[var(--heo-color-card-muted)] dark:bg-white/[0.06] border-transparent text-zinc-600 dark:text-zinc-300 hover:bg-[var(--heo-color-primary)] dark:hover:bg-[var(--heo-color-accent)] hover:text-white dark:hover:text-zinc-950'
      }`}>
      <span className='flex items-center'>
        <HashTag className='stroke-2 mr-0.5 w-3 h-3 opacity-70' />
        {tag.name + (tag.count ? `(${tag.count})` : '')}
      </span>
    </SmartLink>
  )
}

export default TagItemMini
