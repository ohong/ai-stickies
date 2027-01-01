/**
 * GET /api/generations/{generationId}/results
 * Fetch generated sticker packs for a generation
 */

import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { storageConfig } from '@/src/lib/config'
import { getSession } from '@/src/lib/services/session.service'
import {
  AuthorizationError,
  requireGenerationAccess,
} from '@/src/lib/services/authorization.service'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import { getPackOrders } from '@/src/lib/services/pack-orders.service'
import type { Generation } from '@/src/types/database'
import type { OrderProduct } from '@/src/constants/pack-price'
import type { PackOrderStatus } from '@/src/types/pack-order'

export const maxDuration = 300

interface StickerResponse {
  id: string
  sequenceNumber: number
  imageUrl: string
  emotion: string | null
  hasText: boolean
  textContent: string | null
}

interface PackResponse {
  product: OrderProduct
  stickerCount: number
  redrawsRemaining: number
  previewId: string | null
  ready: boolean
  repairStatus: string | null
  shareSlug: string | null
  id: string
  styleName: string
  stickersCompleted: number
  stickers: StickerResponse[]
  zipUrl: string | null
}

interface ResultsResponse {
  status: string
  orders: PackOrderStatus[]
  expectedPacks?: number
  repairPending?: boolean
  packs: PackResponse[]
  remainingGenerations: number
  errors: string[]
  totalStickersPerPack: number
  expectedStickers: number
  budgetResumeAt: string | null
}

interface ErrorResponse {
  error: string
  code?: string
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ generationId: string }> }
): Promise<NextResponse<ResultsResponse | ErrorResponse>> {
  try {
    const { generationId } = await params
    const supabase = createAdminClient()

    const access = await requireGenerationAccess<Generation>(generationId)
    const generation = access.generation
    const orders = generation.user_id ? await getPackOrders(generationId, generation.user_id) : []
    const session = await getSession(generation.session_id)
    if (!session) {
      return NextResponse.json(
        { error: 'Session not found', code: 'NO_SESSION' },
        { status: 401 }
      )
    }

    // Payment reconciliation may have revoked a pack after the initial generation read.
    const refunded = new Set(orders.filter(order => order.purchaseStatus === 'refunded').map(order => order.previewId))
    const { data: jobRows } = await supabase.from('generation_jobs')
      .select('id,preview_id,repair_pack_id,status,product,sticker_count,redraws,redraw_restored,budget_resume_at')
      .eq('generation_id', generationId)
      .order('created_at', { ascending: false })
      .throwOnError()
    const revoked = new Set(jobRows.filter(job => refunded.has(job.preview_id)).map(job => job.id))
    const jobs = jobRows.filter(job => !revoked.has(job.id) && !revoked.has(job.repair_pack_id))
    const repairs = jobs.filter(job => job.repair_pack_id)
    const active = jobs.filter(job => job.status === 'queued' || job.status === 'running')
    const activePacks = active.filter(job => job.preview_id && !job.repair_pack_id)
    const activePackIds = new Set(activePacks.map(job => job.id))
    const status = activePacks.length ? 'processing' : refunded.size && !active.some(job => !job.repair_pack_id) ? 'completed' : generation.status
    const repairPending = active.some(job => job.repair_pack_id)
    // Keep polling normally while any other job can still advance.
    const resume = Math.min(...active.map(job => Date.parse(job.budget_resume_at ?? '')))
    const budgetResumeAt = active.length && resume > Date.now() ? new Date(resume).toISOString() : null
    if (!budgetResumeAt && (status === 'processing' || active.length)) after(() => runStickerJobs(generationId))
    // Get all sticker packs for this generation
    const { data: packRows, error: packsError } = await supabase
      .from('sticker_packs')
      .select('*')
      .eq('generation_id', generationId)
      .in('ready', activePacks.length ? [true, false] : [true])
      .order('created_at', { ascending: true })

    if (packsError) {
      console.error('Error fetching packs:', packsError)
      return NextResponse.json(
        { error: 'Failed to fetch packs', code: 'FETCH_ERROR' },
        { status: 500 }
      )
    }

    const packs = (packRows ?? []).filter(pack =>
      !revoked.has(pack.id) && !refunded.has(pack.style_preview_id) && (pack.ready || activePackIds.has(pack.id)))
    const packJobs = new Map(jobs.filter(job => !job.repair_pack_id).map(job => [job.id, job]))
    // A queued pack can have no row yet. Count its entitlement exactly once.
    const counts = new Map(activePacks.map(job => [job.id, job.sticker_count]))
    for (const pack of packs) counts.set(pack.id, packJobs.get(pack.id)?.sticker_count ?? pack.sticker_count ?? 10)
    const totalStickersPerPack = counts.values().next().value ?? orders.find(order => order.purchaseStatus !== 'refunded')?.stickerCount ?? (refunded.size ? 0 : 10)
    const expectedPacks = counts.size
    const expectedStickers = [...counts.values()].reduce((sum, count) => sum + count, 0) || totalStickersPerPack
    if (packs.length === 0) {
      if (orders.length || status === 'processing' || generation.status === 'pending' || generation.status === 'failed') {
        return NextResponse.json({
          status,
          orders,
          packs: [], expectedPacks,
          remainingGenerations: session.max_generations - session.generation_count,
          errors: generation.status === 'failed' && !orders.length ? ['Pack generation failed'] : [],
          totalStickersPerPack, expectedStickers, budgetResumeAt,
        })
      }

      return NextResponse.json(
        { error: 'No packs found for this generation', code: 'NO_PACKS' },
        { status: 404 }
      )
    }

    // Get stickers for all packs
    const packIds = packs.map(p => p.id)
    const { data: stickers, error: stickersError } = await supabase
      .from('stickers')
      .select('*')
      .in('pack_id', packIds)
      .order('sequence_number', { ascending: true })

    if (stickersError) {
      console.error('Error fetching stickers:', stickersError)
      return NextResponse.json(
        { error: 'Failed to fetch stickers', code: 'FETCH_ERROR' },
        { status: 500 }
      )
    }

    // Group stickers by pack
    const stickersByPack = new Map<string, typeof stickers>()
    for (const sticker of stickers || []) {
      const existing = stickersByPack.get(sticker.pack_id) || []
      existing.push(sticker)
      stickersByPack.set(sticker.pack_id, existing)
    }

    // Build response
    const packResponses: PackResponse[] = await Promise.all(packs.map(async (pack) => {
      const original = packJobs.get(pack.id)
      const attempts = repairs.filter(job => job.repair_pack_id === pack.id)
      const previewId = original?.preview_id ?? pack.style_preview_id ?? null
      const packStickers = stickersByPack.get(pack.id) || []
      return {
        id: pack.id,
        styleName: pack.style_name,
        product: original?.product ?? 'legacy',
        stickerCount: counts.get(pack.id),
        previewId,
        redrawsRemaining: generation.user_id && previewId ? Math.max(0, (original?.redraws ?? 1) - attempts.filter(job => !job.redraw_restored).length) : 0,
        ready: pack.ready,
        repairStatus: attempts[0]?.status ?? null,
        shareSlug: pack.is_public ? pack.share_slug : null,
        stickersCompleted: packStickers.length,
        stickers: await Promise.all(packStickers.map(async (sticker) => ({
          id: sticker.id,
          sequenceNumber: sticker.sequence_number,
          imageUrl: await getSignedUrl(
            supabase,
            storageConfig.stickerBucket,
            sticker.storage_path,
            60 * 60
          ),
          editable: pack.ready && Boolean(sticker.artwork_path),
          emotion: sticker.emotion,
          hasText: sticker.has_text,
          textContent: sticker.text_content,
        }))),
        zipUrl: pack.zip_storage_path
          ? await getSignedUrl(supabase, storageConfig.stickerBucket, pack.zip_storage_path, 60 * 60)
          : null,
      }
    }))

    const remainingGenerations = session.max_generations - session.generation_count

    return NextResponse.json({
      status,
      orders,
      packs: packResponses, expectedPacks,
      repairPending,
      remainingGenerations,
      errors: !orders.length && generation.pack_credits_refunded ? ['Some sticker packs could not be completed.'] : [],
      totalStickersPerPack, expectedStickers, budgetResumeAt,
    })
  } catch (error) {
    console.error('Results fetch error:', error)
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
