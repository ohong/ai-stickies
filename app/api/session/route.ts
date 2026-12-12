import { NextResponse } from 'next/server'
import {
  getOrCreateSession,
  getSessionHistoryForActor,
} from '@/src/lib/services/session.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { isStripeCheckoutConfigured, storageConfig } from '@/src/lib/config'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { getUser } from '@/src/lib/services/auth.service'

export async function GET(request?: Request) {
  try {
    const session = await getOrCreateSession()
    const user = await getUser()
    const history = await getSessionHistoryForActor(session.id, user?.id)
    const supabase = createAdminClient()

    const { data: latestUpload } = await supabase
      .from('uploads')
      .select('*')
      .eq('session_id', session.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const withImages = request && new URL(request.url).searchParams.get('images') === '1'
    const covers = new Map<string, string>()
    if (withImages) {
      const paths = history.flatMap(gen => {
        const cover = gen.style_previews.find(item => item.fidelity_level === 'chibi') ?? gen.style_previews[0]
        return cover ? [[gen.id, cover.preview_storage_path] as const] : []
      })
      if (paths.length) {
        const { data } = await supabase.storage.from(storageConfig.stickerBucket)
          .createSignedUrls(paths.map(([, path]) => path), 3600)
        data?.forEach((entry, index) => {
          if (entry.signedUrl && entry.path === paths[index][1]) covers.set(paths[index][0], entry.signedUrl)
        })
      }
    }
    const historyWithCounts = history.map(gen => ({
      cover: covers.get(gen.id),
      generationId: gen.id, createdAt: gen.created_at, status: gen.status,
      stage: gen.sticker_pack_orders?.some(order => order.stripe_session_id && !order.paid_at)
        ? 'checkout'
        : gen.pack_generation_started_at || gen.sticker_packs?.length ? 'packs' : 'previews',
      styleCount: gen.sticker_packs?.filter(pack => pack.ready).length ?? 0,
    }))

    return NextResponse.json({
      success: true,
      data: {
        sessionId: session.id,
        signedIn: Boolean(user),
        checkoutAvailable: isStripeCheckoutConfigured(),
        resetsAt: session.quota_resets_at ?? null,
        generationCount: session.generation_count,
        remainingGenerations: Math.max(0, session.max_generations - session.generation_count),
        maxGenerations: session.max_generations,
        history: historyWithCounts,
        latestUpload: latestUpload && !withImages
          ? {
              uploadId: latestUpload.id,
              previewUrl: await getSignedUrl(
                supabase,
                storageConfig.uploadBucket,
                latestUpload.storage_path,
                60 * 60
              ),
              filename: latestUpload.original_filename ?? 'Uploaded photo',
              sizeBytes: latestUpload.size_bytes,
            }
          : null,
      },
    })
  } catch (error) {
    console.error('Session API error:', error)

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get session',
      },
      { status: 500 }
    )
  }
}
