import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { localeCookie, preferredLocale, translator } from './locale'

export const getLocale = cache(async () => {
  const [jar, request] = await Promise.all([cookies(), headers()])
  const locale = preferredLocale(jar.get(localeCookie)?.value, request.get('accept-language') ?? '')
  return { locale, t: translator(locale) }
})
