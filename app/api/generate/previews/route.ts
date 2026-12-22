import { validate as isUuid } from 'uuid'
import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getRequestActor } from '@/src/lib/services/authorization.service'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import { getImageProvider } from '@/src/lib/ai/provider'
import { LANGUAGES } from '@/src/constants/languages'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function POST(request: NextRequest) {
  const actor = await getRequestActor()
  const body = await request.json().catch(() => null)
  const reuse = body?.sourcePreviewId != null
  if (reuse && !actor.userId)
    return NextResponse.json({ code: 'AUTH_REQUIRED', error: 'Sign in to reuse a portrait.' }, { status: 401 })
  if (!reuse && !actor.sessionId)
    return NextResponse.json(
      { error: 'Please upload your photo first.' },
      { status: 401 }
    )
  const captions = body?.captions ?? []
  if (
    !body ||
    (reuse ? !isUuid(body.sourcePreviewId) || body.uploadId != null : !isUuid(body.uploadId)) ||
    (body.generationId != null && !isUuid(body.generationId)) ||
    !Object.hasOwn(LANGUAGES, body.language) ||
    !Array.isArray(captions) ||
    captions.length > 24 ||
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
  const db = createAdminClient()
  const args = {
    p_generation: generationId,
    p_user: actor.userId,
    p_language: body.language,
    p_context: body.personalContext || null,
    p_captions: captions,
  }
  const { error } = reuse
    ? await db.rpc('reuse_sticker_preview', { ...args, p_source: body.sourcePreviewId })
    : await db.rpc('start_sticker_jobs', {
        ...args,
        p_session: actor.sessionId,
        p_styles: [],
        p_upload: body.uploadId,
        p_style: body.styleDescription || null,
        p_provider: getImageProvider(),
      })
  if (error) {
    if (error.message === 'DAILY_BUDGET')
      return NextResponse.json(
        { error: 'Free previews reopen at midnight UTC.', code: 'DAILY_BUDGET' },
        { status: 429 }
      )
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
  if (!reuse) after(() => runStickerJobs(generationId))
  return NextResponse.json({ generationId }, { status: 202 })
}
