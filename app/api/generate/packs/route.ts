import { validate as isUuid } from 'uuid'
import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { requireAuth, AuthError } from '@/src/lib/services/auth.service'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function POST(request: NextRequest) {
  try {
    const { generationId, previewId } = await request.json().catch(() => null) ?? {}
    if (!isUuid(generationId) || !isUuid(previewId)) {
      return NextResponse.json(
        { error: 'Choose one style to retry.' },
        { status: 400 }
      )
    }

    const user = await requireAuth()
    const { error } = await createAdminClient().rpc('retry_sticker_pack_order', {
      p_generation: generationId,
      p_preview: previewId,
      p_user: user.id,
    })
    if (error?.message === 'PAYMENT_REQUIRED') {
      return NextResponse.json(
        { code: 'PAYMENT_REQUIRED', error: 'This style has no paid order.' },
        { status: 402 }
      )
    }
    if (error?.message === 'RETRY_EXHAUSTED') {
      return NextResponse.json(
        { code: 'RETRY_EXHAUSTED', error: 'Contact support with your order ID for help with this pack.' },
        { status: 409 }
      )
    }
    if (error?.message === 'ACCESS_DENIED') {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    }
    if (error) throw error

    after(() => runStickerJobs(generationId))
    return NextResponse.json({ generationId }, { status: 202 })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { code: 'AUTH_REQUIRED', error: error.message },
        { status: error.status }
      )
    }
    console.error('Cannot retry paid sticker pack', error)
    return NextResponse.json({ error: 'Could not retry this pack.' }, { status: 500 })
  }
}
