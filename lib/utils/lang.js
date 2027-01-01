import BLOG from '@/blog.config'
import { getQueryVariable, isBrowser, mergeDeep } from '@/lib/utils'
import enUS from '../lang/en-US'
import zhCN from '../lang/zh-CN'
import { extractLangPrefix } from './pageId'

/**
 * 轻量博客默认仅静态打包 zh-CN 与 en-US 回退字典，
 * 避免 5 个未使用的语种字典进入全站 _app 首屏包。
 */
const LANGS = {
  'en-US': enUS,
  'zh-CN': zhCN
}

const LAZY_LANG_LOADERS = {
  'zh-HK': () => import('../lang/zh-HK'),
  'zh-TW': () => import('../lang/zh-TW'),
  'fr-FR': () => import('../lang/fr-FR'),
  'tr-TR': () => import('../lang/tr-TR'),
  'ja-JP': () => import('../lang/ja-JP')
}

export default LANGS

const localeDictCache = new Map()

/**
 * 获取当前语言字典
 * 如果匹配到完整的“国家-地区”语言，则显示国家的语言
 * @returns 不同语言对应字典
 */
export function generateLocaleDict(langString) {
  const key = String(langString || 'zh-CN')
  if (localeDictCache.has(key)) {
    return localeDictCache.get(key)
  }

  const supportedLocales = Object.keys(LANGS)
  let userLocale

  const [language, region] = key.split(/[-_]/)
  const specificLocale = `${language}-${region}`
  if (supportedLocales.includes(specificLocale)) {
    userLocale = LANGS[specificLocale]
  }

  if (!userLocale) {
    const languageOnlyLocales = supportedLocales.filter(locale =>
      locale.startsWith(language)
    )
    if (languageOnlyLocales.length > 0) {
      userLocale = LANGS[languageOnlyLocales[0]]
    }
  }

  if (!userLocale) {
    const fallbackLocale = supportedLocales.find(locale =>
      locale.startsWith('en')
    )
    userLocale = LANGS[fallbackLocale]
  }

  const dict = mergeDeep({}, LANGS['en-US'], userLocale)
  localeDictCache.set(key, dict)
  return dict
}

/**
 * 站点翻译
 * 借助router中的locale机制，根据locale自动切换对应的语言
 */
export function initLocale(locale, changeLang, updateLocale) {
  if (isBrowser) {
    const queryLang =
      getQueryVariable('locale') || getQueryVariable('lang') || locale
    if (queryLang) {
      const match = queryLang.match(/[a-zA-Z]{2}(?:-[a-zA-Z]{2})?/)
      if (match) {
        const targetLang = match[0]
        if (!LANGS[targetLang] && LAZY_LANG_LOADERS[targetLang]) {
          LAZY_LANG_LOADERS[targetLang]()
            .then(mod => {
              LANGS[targetLang] = mod.default || mod
              localeDictCache.delete(targetLang)
              changeLang(targetLang)
              updateLocale(generateLocaleDict(targetLang))
            })
            .catch(() => {})
          return
        }
        changeLang(targetLang)
        updateLocale(generateLocaleDict(targetLang))
      }
    }
  }
}

/**
 * 检测用户的语言偏好，跳转至对应的多语言网站
 */
export const redirectUserLang = (lang, pageId) => {
  if (!isBrowser) {
    return
  }
  if (window.location.pathname !== '/') {
    return
  }
  if (BLOG.NOTION_PAGE_ID.indexOf(',') < 0) {
    return
  }

  const userLang =
    getQueryVariable('locale') ||
    getQueryVariable('lang') ||
    window?.navigator?.language
  const siteIds = pageId?.split(',') || []

  for (let index = 0; index < siteIds.length; index++) {
    const siteId = siteIds[index]
    const prefix = extractLangPrefix(siteId)
    if (prefix === userLang) {
      if (window.location.pathname.indexOf(prefix) < 0) {
        window.location.href = '/' + prefix
      }
    }
  }
}
