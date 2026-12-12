import { validate as isUuid } from 'uuid'
import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getRequestActor } from '@/src/lib/services/authorization.service'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import { LANGUAGES } from '@/src/constants/languages'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function POST(request: NextRequest) {
  const actor = await getRequestActor()
  if (!actor.sessionId)
    return NextResponse.json(
      { error: 'Please upload your photo first.' },
      { status: 401 }
    )
  const body = await request.json().catch(() => null)
  const captions = body?.captions ?? []
  if (
    !body ||
    !isUuid(body.uploadId) ||
    (body.generationId != null && !isUuid(body.generationId)) ||
    !Object.hasOwn(LANGUAGES, body.language) ||
    !Array.isArray(captions) ||
    captions.length > 3 ||
    !captions.every((c) => typeof c === 'string' && c.length <= 40) ||
    ![body.styleDescription, body.personalContext].every(
      (s) => s == null || (typeof s === 'string' && s.length <= 500)
    )
  ) {
    return NextResponse.json(
      { error: 'Invalid photo, language, or caption.' },
      { status: 400 }
    )
  }
  const generationId = body.generationId ?? crypto.randomUUID()
  const { error } = await createAdminClient().rpc('start_sticker_jobs', {
    p_generation: generationId,
    p_session: actor.sessionId,
    p_user: actor.userId,
    p_styles: [],
    p_upload: body.uploadId,
    p_language: body.language,
    p_style: body.styleDescription || null,
    p_context: body.personalContext || null,
    p_captions: captions,
  })
  if (error) {
    if (error.message === 'RATE_LIMIT_EXCEEDED')
      return NextResponse.json(
        { error: 'Your 24-hour allowance is exhausted.', code: 'PREVIEW_LIMIT' },
        { status: 403 }
      )
    if (error.message === 'ACCESS_DENIED')
      return NextResponse.json({ error: 'Photo unavailable.' }, { status: 404 })
    console.error('Preview reservation failed', error)
    return NextResponse.json(
      { error: 'Could not start previews.' },
      { status: 500 }
    )
  }
  after(() => runStickerJobs(generationId))
  return NextResponse.json({ generationId }, { status: 202 })
}
