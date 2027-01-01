import LazyImage from './LazyImage'

/**
 * notion的图标icon
 * 可能是emoji 可能是 svg 也可能是 图片
 * @returns
 */
const NotionIcon = ({ icon }) => {
  if (!icon) {
    return <></>
  }

  if (icon.startsWith('http') || icon.startsWith('data:')) {
    return (
      <LazyImage
        src={icon}
        width={32}
        height={32}
        className='w-8 h-8 inline-block shrink-0 align-middle mr-2'
      />
    )
  }

  return (
    <span className='inline-flex items-center justify-center leading-none shrink-0 mr-2'>
      {icon}
    </span>
  )
}

export default NotionIcon
