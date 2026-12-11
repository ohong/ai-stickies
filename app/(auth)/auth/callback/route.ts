import { NextResponse } from 'next/server'
import { validate as isUuid } from 'uuid'
import { createClient } from '@/src/lib/supabase/server'

import { migrateAnonymousSession } from '@/src/lib/services/auth.service'
import { readSessionCookie, setSessionCookie } from '@/src/lib/services/session.service'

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

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.user) {
      const source = await readSessionCookie()
      if (source && isUuid(source)) {
        const merged = await migrateAnonymousSession(source, data.user.id)
        if (merged) await setSessionCookie(merged)
      }
      return NextResponse.redirect(redirect)
    }
  }

  // Auth code error — redirect to login with error indication
  return NextResponse.redirect(`${origin}/login?error=auth`)
}
