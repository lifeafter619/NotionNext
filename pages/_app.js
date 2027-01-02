import '@/styles/globals.css'

import { GlobalContextProvider } from '@/lib/global'
import { ImageViewerProvider } from '@/lib/ImageViewerContext'
import {
  getBaseLayoutByTheme,
  resolveActiveTheme,
  useHydratedRouterPath
} from '@/themes/theme'
import BLOG from '@/blog.config'
import SEO from '@/components/SEO'
import ErrorHandler from '@/lib/utils/errorHandler'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useEffect, useMemo } from 'react'

const PWAInstaller = dynamic(() => import('@/components/PWAInstaller'), {
  ssr: false,
  loading: () => null
})

const AppErrorBoundary = ErrorHandler.createErrorBoundary(
  <div
    style={{
      padding: '2rem',
      textAlign: 'center',
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
    <h1 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>
      Something went wrong
    </h1>
    <p style={{ color: '#666', marginBottom: '1.5rem' }}>
      An unexpected error occurred. Please refresh the page.
    </p>
    <button
      onClick={() => window.location.reload()}
      style={{
        padding: '0.5rem 1.5rem',
        cursor: 'pointer',
        border: '1px solid #ccc',
        borderRadius: '4px',
        background: 'transparent'
      }}>
      Refresh
    </button>
  </div>
)

const isPwaEnabled = notionConfig => {
  const value = notionConfig?.PWA_ENABLE ?? BLOG.PWA_ENABLE
  return value === true || value === 'true'
}

const MyApp = ({ Component, pageProps }) => {
  const router = useRouter()
  const asPath = useHydratedRouterPath(router)
  const notionTheme = pageProps?.NOTION_CONFIG?.THEME
  const theme = useMemo(
    () =>
      resolveActiveTheme({
        asPath,
        notionConfig: pageProps?.NOTION_CONFIG,
        fallbackTheme: BLOG.THEME
      }),
    [asPath, pageProps?.NOTION_CONFIG]
  )
  const BaseLayout = useMemo(() => getBaseLayoutByTheme(theme), [theme])
  const showPwaInstaller = isPwaEnabled(pageProps?.NOTION_CONFIG)

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return
    console.debug('[blog-theme]', { configured: BLOG.THEME, notionTheme, theme })
  }, [notionTheme, theme])

  return (
    <AppErrorBoundary>
      <GlobalContextProvider
        {...pageProps}
        activeTheme={theme}
        enableSyncThemeConfig>
        <ImageViewerProvider>
          <BaseLayout {...pageProps}>
            <SEO {...pageProps} />
            <Component {...pageProps} />
          </BaseLayout>
          {showPwaInstaller && (
            <PWAInstaller NOTION_CONFIG={pageProps?.NOTION_CONFIG} />
          )}
        </ImageViewerProvider>
      </GlobalContextProvider>
    </AppErrorBoundary>
  )
}

export default MyApp
