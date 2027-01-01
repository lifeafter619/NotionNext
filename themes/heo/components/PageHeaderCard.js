/**
 * Heo 索引页共用页头卡片（归档/分类/标签）
 */
const PageHeaderCard = ({ icon, title, subtitle }) => {
  return (
    <div className='heo-surface w-full rounded-2xl p-5 sm:p-6 mb-5'>
      <div className='flex items-center gap-4'>
        {icon && (
          <div className='flex-shrink-0 w-12 h-12 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[var(--heo-color-card-muted)] dark:bg-white/[0.06] flex items-center justify-center shadow-[var(--geist-shadow-sm)]'>
            <i
              aria-hidden='true'
              className={`${icon} text-lg text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]`}
            />
          </div>
        )}
        <div className='min-w-0'>
          <h1 className='text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100 leading-tight'>
            {title}
          </h1>
          {subtitle && (
            <p className='text-sm text-zinc-500 dark:text-zinc-400 mt-1 truncate'>
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export default PageHeaderCard
