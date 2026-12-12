import { NextResponse } from 'next/server'
import { createClient } from '@/src/lib/supabase/server'
import { attachGuestSession } from '@/src/lib/services/session.service'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'
  const redirect = new URL('/', origin)
  if (next.startsWith('/')) {
    try {
      const target = new URL(next, origin)
      if (target.origin === origin) redirect.href = target.href
    } catch {
      // Keep the fallback for malformed URLs.
    }
  }

  const login = new URL('/login', origin)
  if (redirect.pathname !== '/') login.searchParams.set('next', redirect.pathname + redirect.search)
  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.user) {
      try {
        await attachGuestSession(data.user.id)
      } catch {
        login.searchParams.set('error', 'restore')
        return NextResponse.redirect(login)
      }
      return NextResponse.redirect(redirect)
    }
  }

  login.searchParams.set('error', 'auth')
  return NextResponse.redirect(login)
}
