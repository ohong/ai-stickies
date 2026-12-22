import { NextResponse } from 'next/server'
import { emailSignInMode } from '@/src/lib/config'
import { createClient } from '@/src/lib/supabase/server'
import { attachGuestSession } from '@/src/lib/services/session.service'
import { returnPath } from '../../return-path'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = returnPath(searchParams.get('next'), '/')
  const login = new URL('/login', origin)
  if (next !== '/') login.searchParams.set('next', next)
  if (emailSignInMode() === 'off') return NextResponse.redirect(login)

  if (code) {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error && data.user) {
        try {
          await attachGuestSession(data.user.id)
        } catch {
          login.searchParams.set('error', 'restore')
          return NextResponse.redirect(login)
        }
        return NextResponse.redirect(new URL(next, origin))
      }
    } catch {
      login.searchParams.set('error', 'connection')
      return NextResponse.redirect(login)
    }
  }

  login.searchParams.set('error', 'auth')
  return NextResponse.redirect(login)
}
