import { type NextRequest } from 'next/server'
import { isLocale, localeCookie } from '@/src/lib/locale'
import { updateSession } from '@/src/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  const language = pathname === '/create/styles' || pathname === '/create/results'
    ? searchParams.get('locale') ?? undefined
    : pathname.slice(1)
  if (!isLocale(language)) return updateSession(request)

  // LocaleProvider saves the language in the browser. A Set-Cookie here would also run for
  // prefetches, whose headers Next hides from the proxy, and undo a newer choice.
  request.cookies.set(localeCookie, language)
  return updateSession(request)
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
