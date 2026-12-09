import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import traditional from './zh-Hant-HK.json'
import cantonese from './yue-Hant-HK.json'

export const languages = { en: 'English', 'zh-Hant-HK': '繁體中文', 'yue-Hant-HK': '粵語' } as const
export type Locale = keyof typeof languages
type Messages = Record<string, string>
const dictionaries: Partial<Record<Locale, Messages>> = { 'zh-Hant-HK': traditional, 'yue-Hant-HK': cantonese }
const key = 'tree-hole.language'

function isLocale(value: string | null): value is Locale {
  return value !== null && Object.hasOwn(languages, value)
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(key)
    if (isLocale(saved)) return saved
  } catch {
    // Language can still be changed in this tab.
  }
  return 'en'
}

export type Translate = (message: string, values?: Record<string, string | number>) => string
const LocaleContext = createContext<{ locale: Locale; t: Translate; setLocale: (locale: Locale) => void }>({
  locale: 'en', t: (message) => message, setLocale: () => {},
})

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, selectLocale] = useState(initialLocale)
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  function setLocale(next: Locale) {
    selectLocale(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Language remains available when browser storage is disabled.
    }
  }
  const t: Translate = (message, values) => {
    const translated = dictionaries[locale]?.[message] ?? message
    return values ? translated.replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token)) : translated
  }
  return <LocaleContext.Provider value={{ locale, t, setLocale }}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  return useContext(LocaleContext)
}

export function LanguageSelector() {
  const { locale, t, setLocale } = useLocale()
  return (
    <select className="language-selector" aria-label={t('Language')} value={locale} onChange={(event) => {
      if (isLocale(event.target.value)) setLocale(event.target.value)
    }}>
      {Object.entries(languages).map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
    </select>
  )
}
