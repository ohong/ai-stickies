import { NextResponse } from 'next/server'
import {
  getOrCreateSession,
  getSessionHistoryForActor,
} from '@/src/lib/services/session.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { storageConfig } from '@/src/lib/config'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { getUser } from '@/src/lib/services/auth.service'

export async function GET() {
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

    const historyWithCounts = history.map(gen => ({
      generationId: gen.id, createdAt: gen.created_at, status: gen.status,
      stage: gen.pack_generation_started_at || gen.sticker_packs?.length ? 'packs' : 'previews',
      styleCount: gen.sticker_packs?.filter(pack => pack.ready).length ?? 0,
    }))

    return NextResponse.json({
      success: true,
      data: {
        sessionId: session.id,
        signedIn: Boolean(user),
        resetsAt: session.quota_resets_at ?? null,
        generationCount: session.generation_count,
        remainingGenerations: Math.max(0, session.max_generations - session.generation_count),
        maxGenerations: session.max_generations,
        history: historyWithCounts,
        latestUpload: latestUpload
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
