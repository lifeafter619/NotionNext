import SmartLink from './HeoLink'
import { useId, useRef, useState } from 'react'

export const MenuItemDrop = ({ link }) => {
  const [show, changeShow] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const menuId = useId()
  const subMenus = Array.isArray(link?.subMenus)
    ? link.subMenus.filter(item => item?.show !== false && item?.href)
    : []
  const hasSubMenu = subMenus.length > 0

  if (!link || !link.show) {
    return null
  }

  const itemBaseClass =
    'rounded-full flex justify-center items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium no-underline tracking-wide transition-colors duration-150 hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'

  return (
    <div
      ref={containerRef}
      className='relative'
      onMouseEnter={() => changeShow(true)}
      onMouseLeave={() => changeShow(false)}
      onFocus={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          changeShow(true)
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          changeShow(false)
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && show) {
          event.preventDefault()
          event.stopPropagation()
          changeShow(false)
          triggerRef.current?.focus()
        }
      }}>
      {/* 不含子菜单 */}
      {!hasSubMenu && (
        <SmartLink
          target={link?.target}
          href={link?.href || '#'}
          className={itemBaseClass}>
          {link?.icon && <i aria-hidden='true' className={`${link.icon} text-xs opacity-75`} />}
          <span>{link?.name}</span>
        </SmartLink>
      )}
      {/* 含子菜单的按钮 */}
      {hasSubMenu && (
        <button
          ref={triggerRef}
          type='button'
          aria-expanded={show}
          aria-controls={menuId}
          aria-haspopup='menu'
          onClick={() => changeShow(current => !current)}
          className={`cursor-pointer ${itemBaseClass} relative`}>
          {link?.icon && <i aria-hidden='true' className={`${link.icon} text-xs opacity-75`} />}
          <span>{link?.name}</span>
          {show && (
            <span
              aria-hidden='true'
              className='absolute w-full h-4 -bottom-4 left-0 bg-transparent z-30'
            />
          )}
        </button>
      )}
      {/* 子菜单 */}
      {hasSubMenu && (
        <ul
          id={menuId}
          role='menu'
          aria-hidden={!show}
          className={`${
            show
              ? 'visible opacity-100 translate-y-0 pointer-events-auto'
              : 'invisible opacity-0 translate-y-1.5 pointer-events-none'
          } min-w-[10.5rem] p-1.5 rounded-xl bg-white/95 dark:bg-[#1f1f26]/95 backdrop-blur-md border border-black/10 dark:border-white/15 shadow-[var(--geist-shadow-float)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] z-50 absolute left-1/2 -translate-x-1/2 top-full mt-2`}>
          {subMenus.map((sLink, index) => {
            return (
              <li key={sLink.id || sLink.href || index}>
                <SmartLink
                  href={sLink.href}
                  role='menuitem'
                  target={sLink?.target || link?.target}
                  className='flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-normal text-zinc-700 dark:text-zinc-200 hover:bg-[var(--heo-color-primary)] dark:hover:bg-[var(--heo-color-accent)] hover:text-white dark:hover:text-zinc-950 transition-colors duration-150 whitespace-nowrap'>
                  {sLink?.icon && (
                    <i aria-hidden='true' className={`${sLink.icon} text-xs opacity-80`} />
                  )}
                  <span>{sLink.title || sLink.name}</span>
                </SmartLink>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
