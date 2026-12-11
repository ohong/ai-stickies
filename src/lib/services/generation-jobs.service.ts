import { ImagePollPending } from '../ai/image-poll-pending'
import { ImageRequiresSupport } from '../ai/image-requires-support'
import { getImageProvider } from '../ai/provider'
import { createAdminClient } from '../supabase/admin'
import { generateStylePreviews } from './generation.service'
import {
  generateStickerPack,
  repairSticker,
  type StickerJob,
} from './pack.service'

async function runJob(job: StickerJob) {
  const db = createAdminClient()
  let success = false
  let requiresSupport = false
  try {
    const provider = job.image_provider ?? getImageProvider()
    if (!job.image_provider) {
      await db.from('generation_jobs')
        .update({ image_provider: provider })
        .eq('id', job.id)
        .eq('lease_token', job.lease_token)
        .select('id')
        .single()
        .throwOnError()
    }

    const { data: generation } = await db
      .from('generations')
      .select('*, uploads(storage_path)')
      .eq('id', job.generation_id)
      .single()
      .throwOnError()
    if (job.preview_id) {
      const { data: style } = await db
        .from('style_previews')
        .select('*')
        .eq('id', job.preview_id)
        .single()
        .throwOnError()
      if (job.repair_pack_id) await repairSticker(job, generation, style, provider)
      else await generateStickerPack(job, generation, style, provider)
    } else {
      await db.from('generations')
        .update({ provider: provider === 'nano-banana-3' ? 'gemini' : 'runway' })
        .eq('id', generation.id)
        .throwOnError()
      await generateStylePreviews({
        jobId: job.id,
        provider,
        generationId: generation.id,
        uploadId: generation.upload_id,
        sessionId: generation.session_id,
        storagePath: generation.uploads.storage_path,
        language: generation.language,
        personalContext: generation.personal_context,
        styleDescription: generation.style_description,
      })
    }
    success = true
  } catch (error) {
    if (
      error instanceof ImagePollPending &&
      Date.now() - Date.parse(job.retry_started_at ?? job.created_at) < 30 * 60_000
    ) {
      await db
        .from('generation_jobs')
        .update({ lease_until: new Date(Date.now() + 10000).toISOString() })
        .eq('id', job.id)
        .eq('lease_token', job.lease_token)
        .throwOnError()
      return
    }
    requiresSupport = error instanceof ImageRequiresSupport
    console.error('Sticker job failed', job.id, error)
  }
  await db
    .rpc(job.repair_pack_id ? 'finish_sticker_repair' : 'finish_sticker_job', {
      p_job: job.id,
      p_token: job.lease_token,
      p_success: success,
      ...(!job.repair_pack_id && { p_requires_support: requiresSupport }),
    })
    .throwOnError()
}

export async function runStickerJobs(generationId?: string) {
  const db = createAdminClient()
  const { data } = await db
    .rpc('claim_sticker_jobs', { p_generation: generationId ?? null })
    .throwOnError()
  await Promise.all((data as StickerJob[]).map(runJob))
}
