import { after, NextRequest, NextResponse } from 'next/server'
import { getSessionIdFromCookie } from '@/src/lib/services/session.service'
import { getGenerationWithPreviews } from '@/src/lib/services/generation.service'
import { getUser } from '@/src/lib/services/auth.service'
import { emailSignInMode, isStripeCheckoutConfigured } from '@/src/lib/config'

import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import { getPackOrders } from '@/src/lib/services/pack-orders.service'
import { portraitContext } from '@/src/lib/services/prompt.service'
import type { ReplyOptions } from '@/src/lib/studio/themes'
import type { PackOrderStatus } from '@/src/types/pack-order'

export const maxDuration = 300
interface GenerationSuccessResponse {
  generation: ReplyOptions & {
    id: string
    status: string
    packStarted: boolean
    createdAt: string
  }
  completedStyleIds?: string[]
  orders?: PackOrderStatus[]
  checkoutAvailable: boolean
  canReuse: boolean
  previews: Array<{
    id: string
    styleName: string
    fidelityLevel: string
    description: string
    previewUrl: string
  }>
}

interface GenerationErrorResponse {
  error: string
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ generationId: string }> }
): Promise<NextResponse<GenerationSuccessResponse | GenerationErrorResponse>> {
  try {
    const { generationId } = await params

    // Verify access: check auth first, fall back to cookie session
    const user = await getUser()
    const sessionId = await getSessionIdFromCookie()

    if (!user && !sessionId) {
      return NextResponse.json(
        { error: 'No session found' },
        { status: 401 }
      )
    }

    // Get generation with previews
    const result = await getGenerationWithPreviews(generationId)

    if (!result) {
      return NextResponse.json(
        { error: 'Generation not found' },
        { status: 404 }
      )
    }

    // Verify ownership: auth user or cookie session
    const ownsViaAuth = user && result.generation.user_id === user.id
    const ownsViaCookie = !result.generation.user_id && sessionId && result.generation.session_id === sessionId
    if (!ownsViaAuth && !ownsViaCookie) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    const orders = user && ownsViaAuth ? await getPackOrders(generationId, user.id) : []
    if (result.generation.status === 'processing' || orders.some(order => order.jobStatus === 'queued')) {
      after(() => runStickerJobs(generationId))
    }
    return NextResponse.json({
      generation: {
        id: result.generation.id,
        status: result.generation.status,
        packStarted: !!result.generation.pack_generation_started_at,
        language: result.generation.language,
        replyPack: portraitContext(result.generation.personal_context ?? undefined).theme,
        captions: result.generation.captions?.slice(0, 8),
        createdAt: result.generation.created_at,
      },
      completedStyleIds: result.generation.sticker_packs?.filter((p: {ready:boolean}) => p.ready).map((p: {style_preview_id:string}) => p.style_preview_id),
      orders,
      checkoutAvailable: isStripeCheckoutConfigured(),
      canReuse: Boolean(ownsViaAuth) || emailSignInMode() !== 'off',
      previews: result.previews,
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Get generation error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch generation' },
      { status: 500 }
    )
  }
}
