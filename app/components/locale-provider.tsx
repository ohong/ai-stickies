'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { isLocale, localeCookie, translator, type Locale, type Translate } from '@/src/lib/locale'

const LocaleContext = createContext<{
  locale: Locale
  t: Translate
  switchLanguage: (language: Locale) => void
}>({ locale: 'en', t: translator('en'), switchLanguage: () => {} })

function saveLanguage(language: Locale) {
  document.cookie = `${localeCookie}=${language}; Max-Age=31536000; Path=/; SameSite=Lax`
}

export function LocaleProvider({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [saved, setSaved] = useState(initial)
  const path = usePathname()
  const segment = path.slice(1)
  const locale = isLocale(segment) ? segment : saved
  const router = useRouter()

  // Back/Forward may restore a localized page without issuing a new server request.
  if (locale !== saved) setSaved(locale)
  useEffect(() => {
    document.documentElement.lang = locale
    saveLanguage(locale)
  }, [locale])

  function switchLanguage(language: Locale) {
    saveLanguage(language)
    if (isLocale(segment) || path === '/') {
      const url = new URL(window.location.href)
      url.pathname = '/' + language
      router.replace(url.pathname + url.search + url.hash, { scroll: false })
    } else {
      setSaved(language)
      const url = new URL(window.location.href)
      if ((path === '/create/styles' || path === '/create/results') && url.searchParams.has('locale')) {
        url.searchParams.set('locale', language)
        window.history.replaceState(window.history.state, '', url)
      }
      router.refresh()
    }
  }

  return (
    <LocaleContext.Provider value={{ locale, t: translator(locale), switchLanguage }}>
      {children}
    </LocaleContext.Provider>
  )
}

export function useLocale() {
  return useContext(LocaleContext)
}
