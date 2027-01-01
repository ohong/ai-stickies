import { NextResponse, type NextRequest } from 'next/server'
import { hasLibrary, hasPortraits } from '@/src/lib/config'
import { isLocale, localeCookie } from '@/src/lib/locale'
import { updateSession } from '@/src/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  if (pathname === '/create' && !hasPortraits()) {
    return NextResponse.redirect(new URL('/create/instant', request.url))
  }
  if (!hasLibrary()) {
    if (pathname === '/gallery') return NextResponse.redirect(new URL('/create/samples', request.url))
    if (['/history', '/characters', '/login'].includes(pathname)) {
      return NextResponse.redirect(new URL('/collection', request.url))
    }
  }

  const language = pathname === '/create/styles' || pathname === '/create/results'
    ? searchParams.get('locale') ?? undefined
    : pathname.slice(1)
  if (!isLocale(language)) return updateSession(request)

  request.cookies.set(localeCookie, language)
  const response = await updateSession(request)
  if (!request.headers.has('next-router-prefetch') && request.headers.get('purpose') !== 'prefetch') {
    response.cookies.set(localeCookie, language, { path: '/', sameSite: 'lax', maxAge: 31_536_000 })
  }
  return response
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
