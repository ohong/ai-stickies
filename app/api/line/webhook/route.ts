import { NextResponse } from 'next/server'
import { LineError, receiveLineEvents } from '@/src/lib/services/line.service'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    await receiveLineEvents(request)
    return NextResponse.json({})
  } catch (error) {
    const status = error instanceof LineError ? error.status : 503
    return NextResponse.json({ error: 'Could not handle LINE event' }, { status })
  }
}
