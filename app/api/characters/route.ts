import { validate as isUuid } from 'uuid'
import { NextResponse } from 'next/server'
import { getRequestActor } from '@/src/lib/services/authorization.service'
import { getCharacters } from '@/src/lib/services/character.service'

export async function GET(request: Request) {
  const { userId } = await getRequestActor()
  if (!userId) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const params = new URL(request.url).searchParams
  const selected = params.get('selected')
  const page = Number(params.get('page') ?? 1)
  if ((selected !== null && !isUuid(selected)) || !Number.isSafeInteger(page) || page < 1 || page > 1000000) {
    return NextResponse.json({ error: 'Invalid character or page.' }, { status: 400 })
  }
  try {
    const library = await getCharacters(userId, selected, page)
    if (selected && !library.characters.length) {
      return NextResponse.json({ error: 'Character unavailable.' }, { status: 404 })
    }
    return NextResponse.json(library, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not load characters.' }, { status: 500 })
  }
}
