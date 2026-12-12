import { createClient } from '@/src/lib/supabase/server'
import { attachGuestSession } from '@/src/lib/services/session.service'

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return Response.json({ error: 'Invalid request' }, { status: 403 })
  }
  const { email, token } = await request.json().catch(() => null) ?? {}
  if (typeof email !== 'string' || !email.trim() || email.length > 320 ||
      typeof token !== 'string' || !/^\d{6,10}$/.test(token)) {
    return Response.json({ error: 'Invalid code' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.verifyOtp({ type: 'email', email: email.trim(), token })
  if (error || !data.user) {
    return Response.json({ error: 'Unable to confirm code' }, { status: error?.status === 429 ? 429 : 400 })
  }

  try {
    await attachGuestSession(data.user.id)
  } catch {
    return Response.json({ code: 'RESTORE_SESSION' }, { status: 503 })
  }
  return Response.json({ signedIn: true })
}
