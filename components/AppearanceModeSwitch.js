import { Moon, Sun } from '@/components/HeroIcons'
import { useGlobal } from '@/lib/global'
import { APPEARANCE_MODE } from '@/themes/theme'
import { useImperativeHandle } from 'react'

const SystemDesktopIcon = ({ className, ...props }) => (
  <svg
    xmlns='http://www.w3.org/2000/svg'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth={1.6}
    strokeLinecap='round'
    strokeLinejoin='round'
    className={className}
    {...props}>
    <rect x='3' y='4' width='18' height='12' rx='2' />
    <path d='M8 20h8' />
    <path d='M12 16v4' />
  </svg>
)

const SystemMobileIcon = ({ className, ...props }) => (
  <svg
    xmlns='http://www.w3.org/2000/svg'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth={1.6}
    strokeLinecap='round'
    strokeLinejoin='round'
    className={className}
    {...props}>
    <rect x='6' y='2.5' width='12' height='19' rx='2.5' />
    <path d='M11 18h2' />
  </svg>
)

const AppearanceModeSwitch = ({
  cRef,
  className = '',
  buttonClassName = '',
  fullWidth = false
}) => {
  const { appearanceMode, setAppearanceMode, locale } = useGlobal()
  const labels = {
    [APPEARANCE_MODE.LIGHT]: locale?.MENU?.LIGHT_MODE || 'Light mode',
    [APPEARANCE_MODE.SYSTEM]:
      locale?.MENU?.SYSTEM_MODE || 'Follow system',
    [APPEARANCE_MODE.DARK]: locale?.MENU?.DARK_MODE || 'Dark mode'
  }

  useImperativeHandle(cRef, () => ({
    handleChangeDarkMode: () => {
      setAppearanceMode(
        appearanceMode === APPEARANCE_MODE.DARK
          ? APPEARANCE_MODE.LIGHT
          : APPEARANCE_MODE.DARK
      )
    },
    setAppearanceMode
  }))

  const options = [
    {
      mode: APPEARANCE_MODE.LIGHT,
      icon: <Sun className='h-4 w-4' />
    },
    {
      mode: APPEARANCE_MODE.SYSTEM,
      icon: (
        <>
          <SystemMobileIcon
            aria-hidden='true'
            className='h-4 w-4 md:hidden'
            data-testid='system-mobile-icon'
          />
          <SystemDesktopIcon
            aria-hidden='true'
            className='hidden h-4 w-4 md:block'
            data-testid='system-desktop-icon'
          />
        </>
      )
    },
    {
      mode: APPEARANCE_MODE.DARK,
      icon: <Moon className='h-4 w-4' />
    }
  ]

  return (
    <div
      role='group'
      aria-label={locale?.MENU?.APPEARANCE || 'Appearance'}
      className={`${fullWidth ? 'flex w-full' : 'inline-flex'} items-center gap-0.5 rounded-full border border-black/10 bg-white/90 p-0.5 text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/15 dark:bg-zinc-900/90 dark:text-zinc-400 ${className}`}>
      {options.map(({ mode, icon }) => {
        const active = appearanceMode === mode
        return (
          <button
            key={mode}
            type='button'
            aria-label={labels[mode]}
            aria-pressed={active}
            title={labels[mode]}
            onClick={() => setAppearanceMode(mode)}
            className={`${fullWidth ? 'min-h-11 flex-1' : 'h-7 w-7'} flex shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070f3] focus-visible:ring-offset-2 dark:focus-visible:ring-[#52a8ff] dark:focus-visible:ring-offset-zinc-950 ${
              active
                ? 'bg-zinc-900 text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] dark:bg-zinc-700 dark:text-white dark:ring-1 dark:ring-white/15'
                : 'hover:bg-black/[0.06] hover:text-zinc-950 dark:hover:bg-white/10 dark:hover:text-white'
            } ${buttonClassName}`}>
            <span aria-hidden='true' className='flex items-center justify-center'>
              {icon}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default AppearanceModeSwitch
