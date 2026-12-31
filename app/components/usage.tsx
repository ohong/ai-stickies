'use client'

import { Analytics } from '@vercel/analytics/next'
import { usePathname } from 'next/navigation'

function publicRoute(path: string) {
  return !/^\/(?:line|gift|auth|login|signup|publish|create\/results|create\/styles|history|characters|collection)(?:\/|$)/.test(path)
}

export function Usage() {
  const path = usePathname()
  if (!publicRoute(path)) return null
  return <Analytics beforeSend={event => {
    const url = new URL(event.url, location.origin)
    if (!publicRoute(url.pathname)) return null
    return { ...event, url: url.origin + url.pathname }
  }} />
}
