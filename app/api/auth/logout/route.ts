import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createClient } from '@/src/lib/supabase/server'
import { SESSION_COOKIE_NAME } from '@/src/lib/constants/session'

export async function POST() {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  const jar = await cookies()
  jar.delete(SESSION_COOKIE_NAME)
  return NextResponse.json({ success: !error }, { status: error ? 503 : 200 })
}
