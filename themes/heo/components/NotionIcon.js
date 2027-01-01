import LazyImage from '@/components/LazyImage'

/**
 * notion的图标icon
 * 可能是emoji 可能是 svg 也可能是 图片
 * @returns
 */
const NotionIcon = ({
  icon,
  className = 'w-8 h-8 my-auto inline mr-1',
  size = 32
}) => {
  const iconValue = typeof icon === 'string' ? icon.trim() : ''

  if (!iconValue) {
    return <></>
  }

  if (iconValue.startsWith('http') || iconValue.startsWith('data:')) {
    return (
      <LazyImage
        src={iconValue}
        className={className}
        width={size}
        height={size}
        sizes={`${size}px`}
      />
    )
  }

  // Emoji 图标按自然行高与基线光学居中，避免固定宽高压低 emoji 造成标题偏上
  return (
    <span className='inline-block leading-none align-[-0.06em] mr-1.5 select-none'>
      {iconValue}
    </span>
  )
}

export default NotionIcon
