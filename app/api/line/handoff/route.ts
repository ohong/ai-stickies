import { NextResponse } from 'next/server'
import { LineError, prepareLineImage } from '@/src/lib/services/line.service'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    return NextResponse.json(await prepareLineImage(request), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    const status = error instanceof LineError ? error.status : 503
    return NextResponse.json({ error: 'Could not prepare LINE transfer' }, { status })
  }
}
