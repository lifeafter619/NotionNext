import { useState, useEffect } from 'react'
import Card from './Card'
import { safeLocalStorageGet, safeLocalStorageSet } from '@/lib/utils'
import { siteConfig } from '@/lib/config'
import CONFIG from '../config'

const MINUTE_MS = 60000
const LOCATION_REQUEST_TIMEOUT_MS = 5000
const LOCATION_STORAGE_KEY = 'heo_visitor_location'

function getGreeting(hours) {
  if (hours >= 5 && hours < 12) {
    return '早上好~'
  }
  if (hours >= 12 && hours < 14) {
    return '中午好~'
  }
  if (hours >= 14 && hours < 18) {
    return '下午好~'
  }
  if (hours >= 18 && hours < 22) {
    return '晚上好~'
  }
  return '夜深了~'
}

function getMillisecondsUntilNextMinute() {
  const now = new Date()
  const remainingSeconds = 60 - now.getSeconds()
  return remainingSeconds * 1000 - now.getMilliseconds()
}

function getLocalDateKey() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * 访客信息卡片
 * 显示用户本地时间、IP属地、阅读时间和累计浏览量
 * @returns
 */
export default function VisitorInfoCard() {
  const [clockState, setClockState] = useState({
    currentTime: '',
    greeting: ''
  })
  const [location, setLocation] = useState(null)
  const [readingTime, setReadingTime] = useState(0)
  const [pageViews, setPageViews] = useState('-')
  const locationEnabled =
    siteConfig('HEO_VISITOR_LOCATION_ENABLE', false, CONFIG) === true
  const parseStoredMinutes = value => {
    const minutes = parseInt(value || '0', 10)
    return Number.isFinite(minutes) && minutes >= 0 ? minutes : 0
  }

  // 更新当前时间和问候语
  useEffect(() => {
    const updateTimeAndGreeting = () => {
      const now = new Date()
      const hours = now.getHours()
      const minutes = now.getMinutes()

      // 格式化时间
      const formattedHours = hours.toString().padStart(2, '0')
      const formattedMinutes = minutes.toString().padStart(2, '0')
      const nextClockState = {
        currentTime: `${formattedHours}时${formattedMinutes}分`,
        greeting: getGreeting(hours)
      }

      setClockState(prev =>
        prev.currentTime === nextClockState.currentTime &&
        prev.greeting === nextClockState.greeting
          ? prev
          : nextClockState
      )
    }

    updateTimeAndGreeting()
    let intervalTimer = null
    const minuteTimer = setTimeout(() => {
      updateTimeAndGreeting()
      intervalTimer = setInterval(updateTimeAndGreeting, MINUTE_MS)
    }, getMillisecondsUntilNextMinute())

    return () => {
      clearTimeout(minuteTimer)
      clearInterval(intervalTimer)
    }
  }, [])

  // 更新阅读时间 - 记录当天总时间
  useEffect(() => {
    const updateReadingTime = () => {
      // 获取今天的日期字符串 YYYY-MM-DD (使用本地时间，而非UTC)
      const today = getLocalDateKey()
      const key = `reading_time_${today}`

      // 从 localStorage 获取今天的累积时间 (单位: 分钟)
      const storedTime = parseStoredMinutes(safeLocalStorageGet(key))

      // 计算本次会话的增加时间
      // 为了避免重复计算，我们每分钟增加 1 分钟到 localStorage
      // 初始化时，只显示存储的时间，随后每分钟 +1
      setReadingTime(storedTime)
    }

    // 初始加载
    updateReadingTime()

    // 每分钟增加并保存
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return

      const today = getLocalDateKey()
      const key = `reading_time_${today}`

      const stored = safeLocalStorageGet(key)
      let newTime = 1
      if (stored) {
        newTime = parseStoredMinutes(stored) + 1
      }
      safeLocalStorageSet(key, newTime.toString())
      setReadingTime(newTime)
    }, 60000) // 每分钟更新

    return () => clearInterval(timer)
  }, [])

  // 获取用户IP属地
  useEffect(() => {
    if (!locationEnabled) {
      setLocation(null)
      return
    }

    try {
      const cachedLocation = sessionStorage.getItem(LOCATION_STORAGE_KEY)
      if (cachedLocation) {
        setLocation(cachedLocation)
        return
      }
    } catch {
      // Storage can be unavailable in privacy modes; the lookup still works.
    }

    let isActive = true
    let idleId = null
    let fallbackTimer = null
    const controller = new AbortController()
    const timeoutId = setTimeout(
      () => controller.abort(),
      LOCATION_REQUEST_TIMEOUT_MS
    )
    setLocation('加载中...')

    const fetchLocation = async () => {
      try {
        const response = await fetch('/api/visitor-location', {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        })
        if (!response.ok) throw new Error('Location request failed')
        const data = await response.json()
        if (!isActive) return
        const city = data?.city || '未知地区'
        setLocation(city)
        try {
          sessionStorage.setItem(LOCATION_STORAGE_KEY, city)
        } catch {
          // Ignore storage failures.
        }
      } catch {
        if (isActive) setLocation('未知地区')
      } finally {
        clearTimeout(timeoutId)
      }
    }
    const scheduleFetchLocation = () => {
      void fetchLocation()
    }

    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(scheduleFetchLocation, {
        timeout: 1500
      })
    } else {
      fallbackTimer = setTimeout(scheduleFetchLocation, 0)
    }

    return () => {
      isActive = false
      controller.abort()
      clearTimeout(timeoutId)
      clearTimeout(fallbackTimer)
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
    }
  }, [locationEnabled])

  // 获取全站累计浏览量 (从 busuanzi)
  useEffect(() => {
    const checkBusuanzi = () => {
      const siteViewElement = document.querySelector('.busuanzi_value_site_pv')
      if (siteViewElement?.textContent?.trim()) {
        setPageViews(siteViewElement.textContent.trim())
        return true
      }
      return false
    }

    if (checkBusuanzi()) return

    const observer = new MutationObserver(() => {
      if (checkBusuanzi()) {
        observer.disconnect()
      }
    })
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    })

    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <Card className='dark:text-zinc-100'>
      <div className='flex flex-col space-y-2.5'>
        {/* 标题 */}
        <div className='flex items-center justify-between pb-2 border-b border-black/[0.06] dark:border-white/[0.08]'>
          <div className='flex items-center gap-2 text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'>
            <svg
              aria-hidden='true'
              className='w-4 h-4'
              fill='none'
              stroke='currentColor'
              viewBox='0 0 24 24'>
              <path
                strokeLinecap='round'
                strokeLinejoin='round'
                strokeWidth={2}
                d='M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z'
              />
            </svg>
            <span className='font-semibold text-sm tracking-tight'>访客信息</span>
          </div>
          <span className='text-[11px] font-medium text-zinc-400 tabular-nums'>
            {clockState.currentTime}
          </span>
        </div>

        {/* 时间问候语 */}
        <div className='flex items-center gap-2 text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm'>
          <span aria-hidden='true' className='text-base'>🕐</span>
          <span>
            现在是{' '}
            <span className='font-semibold tabular-nums text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'>
              {clockState.currentTime}
            </span>
            ，{clockState.greeting}
          </span>
        </div>

        {/* IP属地 */}
        <div className='flex items-center gap-2 text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm'>
          <span aria-hidden='true' className='text-base'>📍</span>
          {locationEnabled ? (
            <span>
              欢迎来自{' '}
              <span className='font-semibold text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'>
                {location || '加载中...'}
              </span>{' '}
              的朋友来访~
            </span>
          ) : (
            <span>欢迎您的来访~</span>
          )}
        </div>

        {/* 阅读时间 */}
        <div className='flex items-center gap-2 text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm'>
          <span aria-hidden='true' className='text-base'>📖</span>
          <span>
            您已经阅读了{' '}
            <span className='font-semibold tabular-nums text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'>
              {readingTime}
            </span>{' '}
            分钟，谢谢~
          </span>
        </div>

        {/* 累计浏览量 */}
        <div className='flex items-center gap-2 text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm'>
          <span aria-hidden='true' className='text-base'>👥</span>
          <span>
            本站内容已被浏览{' '}
            <span className='font-semibold tabular-nums text-[var(--heo-color-primary)] dark:text-[var(--heo-color-accent)]'>
              {pageViews}
            </span>{' '}
            次
          </span>
        </div>
      </div>
    </Card>
  )
}
