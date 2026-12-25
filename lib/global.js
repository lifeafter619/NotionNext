import {
  APPEARANCE,
  LANG,
  NOTION_PAGE_ID,
  THEME,
  THEME_LOCKED
} from '@/blog.config'
import {
  APPEARANCE_MODE,
  THEMES,
  applyAppearanceMode,
  getThemeConfig,
  getThemeConfigSync,
  initDarkMode,
  normalizeAppearanceMode,
  resolveActiveTheme,
  saveDarkModeToLocalStorage,
  subscribeToSystemAppearance
} from '@/themes/theme'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { syncDocumentThemeChrome } from './pwa'
import { generateLocaleDict, initLocale, redirectUserLang } from './utils/lang'

// Clerk 登录态桥：动态加载，避免 @clerk/react 静态进入所有页面的 _app bundle
const ClerkUserBridge = dynamic(() => import('@/components/ClerkUserBridge'), {
  ssr: false
})

/**
 * 全局上下文
 */
const GlobalContext = createContext()
let globalSnapshot = {}

// Notion 配置表里的布尔值可能是 true/'true'/'yes'/'on' 等多种写法，
// 这里做宽松判断（不能用 JSON.parse——非 JSON 字符串会抛错导致整站白屏）
const isTruthyConfigVal = val => {
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase()
    return s !== '' && s !== 'false' && s !== '0' && s !== 'no' && s !== 'off'
  }
  return Boolean(val)
}

export const getGlobalSnapshot = () => globalSnapshot

function isSearchRouteChange(url) {
  if (!url) return false

  try {
    const { pathname } = new URL(String(url), 'https://notionnext.local')
    const parts = pathname.split('/').filter(Boolean)
    return parts[0] === 'search' || parts[1] === 'search'
  } catch {
    const path = String(url).split('?')[0].split('#')[0]
    const parts = path.split('/').filter(Boolean)
    return parts[0] === 'search' || parts[1] === 'search'
  }
}

export function GlobalContextProvider(props) {
  const {
    post,
    children,
    siteInfo,
    categoryOptions,
    tagOptions,
    NOTION_CONFIG,
    clerkEnabled,
    activeTheme,
    enableSyncThemeConfig
  } = props

  const router = useRouter()
  const initialTheme = resolveActiveTheme({
    asPath: router?.asPath,
    notionConfig: NOTION_CONFIG,
    fallbackTheme: activeTheme || THEME
  })

  const [lang, updateLang] = useState(NOTION_CONFIG?.LANG || LANG) // 默认语言
  const [locale, updateLocale] = useState(
    generateLocaleDict(NOTION_CONFIG?.LANG || LANG)
  ) // 默认语言
  const [theme, setTheme] = useState(NOTION_CONFIG?.THEME || THEME) // 默认博客主题
  const [THEME_CONFIG, SET_THEME_CONFIG] = useState(() =>
    enableSyncThemeConfig === false ? null : getThemeConfigSync(initialTheme)
  ) // 主题配置（SSR/水合首帧同步命中已预载主题缓存）
  const [runtimeConfigOverrides, setRuntimeConfigOverrides] = useState({})
  const [isLiteMode, setLiteMode] = useState(false)

  const defaultDarkMode = NOTION_CONFIG?.APPEARANCE || APPEARANCE
  const [appearanceMode, updateAppearanceMode] = useState(() =>
    normalizeAppearanceMode(defaultDarkMode)
  )
  const [isDarkMode, updateDarkMode] = useState(defaultDarkMode === 'dark') // 默认深色模式
  const isDarkModeRef = useRef(isDarkMode)
  isDarkModeRef.current = isDarkMode
  const initResolvedDarkRef = useRef(null)
  const [onLoading, setOnLoading] = useState(false) // 抓取文章数据
  const themeConfigRequestRef = useRef(0)

  // 登录验证相关：登录态由 ClerkUserBridge（动态加载）回填，
  // 与外层 ClerkProvider 开关保持一致，未启用 Clerk 时视为"已加载、未登录"
  const enableClerk =
    clerkEnabled ?? Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
  const [clerkAuth, setClerkAuth] = useState({
    isLoaded: !enableClerk,
    isSignedIn: false,
    user: false
  })
  const { isLoaded, isSignedIn, user } = clerkAuth

  // 是否全屏
  const fullWidth = post?.fullWidth ?? false

  // 切换主题
  const switchTheme = useCallback(() => {
    if (THEME_LOCKED) {
      return theme
    }

    const queryTheme = Array.isArray(router.query.theme)
      ? router.query.theme[0]
      : router.query.theme
    const currentTheme = queryTheme || theme
    const currentIndex = THEMES.indexOf(currentTheme)
    const newIndex = currentIndex < THEMES.length - 1 ? currentIndex + 1 : 0
    const newTheme = THEMES[newIndex]
    const query = { ...router.query, theme: newTheme }
    void router.push({ pathname: router.pathname, query })
    return newTheme
  }, [router, theme])

  // 抓取主题配置
  const updateThemeConfig = useCallback(async theme => {
    const requestId = themeConfigRequestRef.current + 1
    themeConfigRequestRef.current = requestId
    const config = await getThemeConfig(theme)
    if (themeConfigRequestRef.current === requestId) {
      SET_THEME_CONFIG(config)
    }
  }, [])

  const currentTheme = useMemo(() => {
    return resolveActiveTheme({
      asPath: router?.asPath,
      notionConfig: NOTION_CONFIG,
      fallbackTheme: activeTheme || theme
    })
  }, [router?.asPath, NOTION_CONFIG, activeTheme, theme])

  const syncThemeChrome = useCallback(
    darkStatus => {
      syncDocumentThemeChrome({
        isDarkMode: darkStatus,
        themeId: currentTheme,
        notionConfig: NOTION_CONFIG,
        themeConfig: THEME_CONFIG,
        fallbackLight: '#ffffff',
        fallbackDark: NOTION_CONFIG?.BACKGROUND_DARK
      })
    },
    [currentTheme, NOTION_CONFIG, THEME_CONFIG]
  )
  const syncThemeChromeRef = useRef(syncThemeChrome)
  syncThemeChromeRef.current = syncThemeChrome

  const setAppearanceMode = useCallback(newMode => {
    const normalizedMode = normalizeAppearanceMode(newMode)
    saveDarkModeToLocalStorage(normalizedMode)
    updateAppearanceMode(normalizedMode)
    applyAppearanceMode(normalizedMode, updateDarkMode)
  }, [])

  // Legacy one-click controls still toggle between explicit light and dark.
  const toggleDarkMode = useCallback(() => {
    setAppearanceMode(
      isDarkMode ? APPEARANCE_MODE.LIGHT : APPEARANCE_MODE.DARK
    )
  }, [isDarkMode, setAppearanceMode])

  const changeLang = useCallback(lang => {
    if (lang) {
      updateLang(lang)
      updateLocale(generateLocaleDict(lang))
    }
  }, [])

  const updateRuntimeConfigOverride = useCallback((key, value) => {
    if (!key) return
    setRuntimeConfigOverrides(prev => ({ ...prev, [key]: value }))
  }, [])

  // 添加路由变化时的语言处理
  useEffect(() => {
    initLocale(router.locale, changeLang, updateLocale)
    // 处理极简模式
    setLiteMode(router.query.lite === 'true')
  }, [changeLang, router.locale, router.query.lite])

  // 首次加载成功
  useEffect(() => {
    const resolvedDarkMode = initDarkMode(
      updateDarkMode,
      defaultDarkMode,
      updateAppearanceMode
    )
    if (typeof resolvedDarkMode === 'boolean') {
      initResolvedDarkRef.current = resolvedDarkMode
      isDarkModeRef.current = resolvedDarkMode
      syncThemeChromeRef.current(resolvedDarkMode)
    }
    // 处理多语言自动重定向；REDIRECT_LANG 来自 Notion 配置表，
    // 可能被填成 yes/on 等非 JSON 字符串，直接 JSON.parse 会导致整站白屏
    if (isTruthyConfigVal(NOTION_CONFIG?.REDIRECT_LANG)) {
      redirectUserLang(undefined, NOTION_PAGE_ID)
    }
    setOnLoading(false)
  }, [NOTION_CONFIG?.REDIRECT_LANG, defaultDarkMode])

  useEffect(() => {
    if (appearanceMode !== APPEARANCE_MODE.SYSTEM) return
    return subscribeToSystemAppearance(updateDarkMode)
  }, [appearanceMode])
  useEffect(() => {
    if (enableSyncThemeConfig === false) return
    const cached = getThemeConfigSync(currentTheme)
    if (cached) {
      SET_THEME_CONFIG(prev => (prev === cached ? prev : cached))
      return
    }
    void updateThemeConfig(currentTheme)
    return () => {
      themeConfigRequestRef.current += 1
    }
  }, [currentTheme, enableSyncThemeConfig, updateThemeConfig])

  useEffect(() => {
    if (
      initResolvedDarkRef.current !== null &&
      isDarkMode !== initResolvedDarkRef.current
    ) {
      return undefined
    }
    initResolvedDarkRef.current = null
    syncThemeChrome(isDarkMode)
    if (
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      return undefined
    }
    const rafId = window.requestAnimationFrame(() => {
      syncThemeChrome(isDarkMode)
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [isDarkMode, syncThemeChrome, runtimeConfigOverrides, router.asPath])

  useEffect(() => {
    if (
      typeof document === 'undefined' ||
      typeof MutationObserver === 'undefined'
    ) {
      return undefined
    }
    const root = document.documentElement
    const observer = new MutationObserver(() => {
      const dataTheme = root.getAttribute('data-theme')
      const domDark =
        dataTheme === 'dark' ||
        (dataTheme !== 'light' && root.classList.contains('dark'))
      if (domDark !== isDarkModeRef.current) {
        updateDarkMode(domDark)
        syncThemeChrome(domDark)
      }
    })
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-theme']
    })
    return () => observer.disconnect()
  }, [syncThemeChrome])

  useEffect(() => {
    const handleStart = url => {
      setOnLoading(!isSearchRouteChange(url))
    }
    const handleStop = () => {
      setOnLoading(false)
    }

    router.events.on('routeChangeStart', handleStart)
    router.events.on('routeChangeError', handleStop)
    router.events.on('routeChangeComplete', handleStop)
    return () => {
      router.events.off('routeChangeStart', handleStart)
      router.events.off('routeChangeComplete', handleStop)
      router.events.off('routeChangeError', handleStop)
    }
  }, [router.events])

  const contextValue = useMemo(
    () => ({
      isLiteMode,
      isLoaded,
      isSignedIn,
      user,
      fullWidth,
      NOTION_CONFIG,
      THEME_CONFIG,
      runtimeConfigOverrides,
      updateRuntimeConfigOverride,
      appearanceMode,
      setAppearanceMode,
      toggleDarkMode,
      onLoading,
      setOnLoading,
      lang,
      changeLang,
      locale,
      updateLocale,
      isDarkMode,
      updateDarkMode,
      theme,
      setTheme,
      switchTheme,
      siteInfo,
      categoryOptions,
      tagOptions
    }),
    [
      isLiteMode,
      isLoaded,
      isSignedIn,
      user,
      fullWidth,
      NOTION_CONFIG,
      THEME_CONFIG,
      runtimeConfigOverrides,
      updateRuntimeConfigOverride,
      appearanceMode,
      setAppearanceMode,
      toggleDarkMode,
      onLoading,
      setOnLoading,
      lang,
      changeLang,
      locale,
      updateLocale,
      isDarkMode,
      updateDarkMode,
      theme,
      setTheme,
      switchTheme,
      siteInfo,
      categoryOptions,
      tagOptions
    ]
  )
  globalSnapshot = contextValue

  return (
    <GlobalContext.Provider value={contextValue}>
      {enableClerk ? <ClerkUserBridge onChange={setClerkAuth} /> : null}
      {children}
    </GlobalContext.Provider>
  )
}

export const useGlobal = () => useContext(GlobalContext)
