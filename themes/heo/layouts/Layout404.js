import LazyImage from '@/components/LazyImage'
import { useGlobal } from '@/lib/global'
import SmartLink from '../components/HeoLink'
import LatestPostsGroup from '../components/LatestPostsGroup'
import CONFIG from '../config'

const Layout404 = props => {
  const { onLoading, fullWidth } = useGlobal()
  return (
    <div
      className={`flex-grow ${fullWidth ? '' : 'max-w-4xl'} w-full mx-auto px-5`}>
      <div
        id='error-wrapper'
        className={`w-full mx-auto justify-center transition-all duration-500 ${
          onLoading ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
        }`}>
        <div className='error-content flex flex-col md:flex-row w-full mt-12 h-[30rem] md:h-96 justify-center items-center bg-white dark:bg-[#1B1C20] border dark:border-gray-800 rounded-3xl'>
          <LazyImage
            className='error-img h-60 md:h-full p-4'
            width={360}
            height={260}
            sizes='(min-width: 720px) 360px, 80vw'
            alt='404'
            src={'https://bu.dusays.com/2023/03/03/6401a7906aa4a.gif'}
          />

          <div className='error-info flex-1 flex flex-col justify-center items-center space-y-4'>
            <h1 className='error-title font-extrabold md:text-9xl text-7xl dark:text-white'>
              404
            </h1>
            <div className='dark:text-white'>请尝试站内搜索寻找文章</div>
            <SmartLink
              href='/'
              className='bg-blue-500 py-2 px-4 text-white shadow rounded-lg hover:bg-blue-600 hover:shadow-md duration-200 transition-all'>
              回到主页
            </SmartLink>
          </div>
        </div>

        <div className='mt-12'>
          <LatestPostsGroup {...props} />
        </div>
      </div>
    </div>
  )
}

export default Layout404
export { Layout404, CONFIG as THEME_CONFIG }
