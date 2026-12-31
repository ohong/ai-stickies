import { NextResponse } from 'next/server'
import { LineError, preparePicker } from '@/src/lib/services/line.service'

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    return NextResponse.json(await preparePicker(request), { headers })
  } catch (error) {
    const status = error instanceof LineError ? error.status : 503
    return NextResponse.json({ error: 'Could not prepare LINE image' }, { status, headers })
  }
}
