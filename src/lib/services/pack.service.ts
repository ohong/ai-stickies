import { v5 as stableId } from 'uuid'
import { createAdminClient } from '../supabase/admin'
import { generationConfig, storageConfig } from '../config'
import {
  generateSimplePackPrompts,
  buildPackStickerImagePrompt,
  type GeneratedStickerPrompt,
} from './prompt.service'
import { processForLine, compressImage } from './image-processing.service'
import { isValidLanguage } from '../../constants/languages'
import { addTextOverlay } from './text-overlay.service'
import { ImagePollPending } from '../ai/image-poll-pending'
import { ImageRequiresSupport } from '../ai/image-requires-support'
import { generateJobImage } from './image-job.service'
import { resultToBase64, type ImageProvider } from '../ai/provider'
import type { Generation, StylePreview } from '../../types/database'

export class PackContinuation extends Error {}

export interface StickerJob {
  id: string
  image_provider: ImageProvider | null
  generation_id: string
  preview_id: string | null
  repair_pack_id: string | null
  repair_sticker_id: string | null
  repair_instruction: string | null
  created_at: string
  retry_started_at: string | null
  lease_token: string
  sticker_count?: number
  prompts: GeneratedStickerPrompt[] | null
}

export async function generateStickerPack(
  job: StickerJob,
  generation: Generation,
  style: StylePreview,
  provider: ImageProvider
) {
  const db = createAdminClient()
  const bucket = db.storage.from(storageConfig.stickerBucket)
  const { data: reference, error } = await bucket.download(
    style.preview_storage_path
  )
  if (error || !reference) throw new Error('Selected preview is unavailable')
  const referenceImage = Buffer.from(await reference.arrayBuffer()).toString(
    'base64'
  )
  const count = job.sticker_count ?? 10
  if (![8, 10, 24].includes(count)) throw new Error('Unknown pack size')
  const prompts =
    job.prompts ??
    generateSimplePackPrompts({
      style: style.fidelity_level,
      characterDescription:
        generation.style_description || 'character in the reference image',
      personalContext: generation.personal_context ?? undefined,
      language: generation.language,
      count,
    })
  if (prompts.length !== count)
    throw new Error('Could not prepare all reactions')
  if (!job.prompts) {
    await db
      .from('generation_jobs')
      .update({ prompts })
      .eq('id', job.id)
      .eq('lease_token', job.lease_token)
      .select('id')
      .single()
      .throwOnError()
  }
  await db
    .from('sticker_packs')
    .upsert(
      {
        id: job.id,
        generation_id: generation.id,
        style_preview_id: style.id,
        style_name: style.style_name,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
    .throwOnError()
  const { data: saved } = await db
    .from('stickers')
    .select('sequence_number')
    .eq('pack_id', job.id)
    .throwOnError()
  const completed = new Set(saved.map((s) => s.sequence_number))

  async function render(prompt: GeneratedStickerPrompt, index: number) {
    const number = index + 1
    if (completed.has(number)) return
    const description = buildPackStickerImagePrompt(
      style.style_name,
      prompt.scene,
      generation.personal_context ?? ''
    )
    const result = await generateJobImage(job.id, job.lease_token, String(number), provider, {
      prompt: description,
      referenceImage,
    })
    const { data } = await resultToBase64(result)
    const art = await processForLine(Buffer.from(data, 'base64'))
    const prefix = `${generation.id}/${job.id}/${number}`
    const caption =
      generation.captions?.[index] ??
      (prompt.hasText ? prompt.textContent : null)
    const image = caption
      ? await compressImage(
          await addTextOverlay(art, caption, { language: generation.language }),
          300
        )
      : art
    for (const [path, bytes] of [
      [prefix + '-art.png', art],
      [prefix + '.png', image],
    ] as const) {
      const upload = await bucket.upload(path, bytes, {
        contentType: 'image/png',
        upsert: true,
      })
      if (upload.error) throw upload.error
    }
    await db
      .from('stickers')
      .upsert(
        {
          id: stableId(String(number), job.id),
          pack_id: job.id,
          sequence_number: number,
          storage_path: prefix + '.png',
          artwork_path: prefix + '-art.png',
          emotion: prompt.emotion,
          has_text: Boolean(caption),
          text_content: caption,
          prompt_used: description,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      )
      .throwOnError()
  }
  const batchSize = Math.min(3, generationConfig.batchSize)
  const deadline = Date.now() + 120_000
  for (let i = 0; i < prompts.length; i += batchSize) {
    if (Date.now() >= deadline) throw new PackContinuation('Continue the pack on the next claim')
    const batch = await Promise.allSettled(
      prompts
        .slice(i, i + batchSize)
        .map((prompt, offset) => render(prompt, i + offset))
    )
    for (const result of batch)
      if (result.status === 'rejected' && result.reason instanceof ImageRequiresSupport)
        throw result.reason
    for (const result of batch)
      if (result.status === 'rejected' && !(result.reason instanceof ImagePollPending))
        throw result.reason
    for (const result of batch)
      if (result.status === 'rejected') throw result.reason
  }
}

export async function repairSticker(
  job: StickerJob,
  generation: Generation,
  style: StylePreview,
  provider: ImageProvider
) {
  const db = createAdminClient()
  const bucket = db.storage.from(storageConfig.stickerBucket)
  const { data: sticker } = await db
    .from('stickers')
    .select('*')
    .eq('id', job.repair_sticker_id)
    .single()
    .throwOnError()
  const prefix = `${generation.id}/${job.repair_pack_id}/repair-${job.id}`
  if (sticker.artwork_path === prefix + '-art.png') return
  const { data: reference, error } = await bucket.download(
    style.preview_storage_path
  )
  if (error) throw error
  // Edits can use a different script from the original pack. Read it before spending on the redraw.
  let language = generation.language
  if (sticker.text_content) {
    const previous = await bucket.info(sticker.storage_path)
    if (previous.error) throw previous.error
    const editedLanguage = previous.data.metadata?.language
    if (typeof editedLanguage === 'string' && isValidLanguage(editedLanguage)) language = editedLanguage
  }
  const { data: original } = await db.from('generation_jobs')
    .select('prompts')
    .eq('id', job.repair_pack_id)
    .maybeSingle()
    .throwOnError()
  const scene = original?.prompts?.[sticker.sequence_number - 1]?.scene ?? sticker.emotion
  const prompt = buildPackStickerImagePrompt(
    style.style_name,
    `${scene}. ${job.repair_instruction}`,
    generation.personal_context ?? ''
  )
  const result = await generateJobImage(job.id, job.lease_token, 'repair', provider, {
    prompt,
    referenceImage: Buffer.from(await reference.arrayBuffer()).toString(
      'base64'
    ),
  })
  const { data } = await resultToBase64(result)
  const art = await processForLine(Buffer.from(data, 'base64'))
  const image = sticker.text_content
    ? await compressImage(
        await addTextOverlay(art, sticker.text_content, { language }),
        300
      )
    : art
  for (const [path, bytes] of [
    [prefix + '-art.png', art],
    [prefix + '.png', image],
  ] as const) {
    const { error } = await bucket.upload(path, bytes, {
      metadata: { language },
      contentType: 'image/png',
      upsert: true,
    })
    if (error) throw error
  }
  const updated = await db
    .from('stickers')
    .update({
      storage_path: prefix + '.png',
      artwork_path: prefix + '-art.png',
      prompt_used: prompt,
    })
    .eq('id', sticker.id)
    .eq('storage_path', sticker.storage_path)
    .select('id')
    .maybeSingle()
    .throwOnError()
  if (!updated.data) {
    await bucket.remove([prefix + '.png', prefix + '-art.png'])
    throw new Error('Sticker changed during redraw')
  }
  await bucket.remove(
    [sticker.storage_path, sticker.artwork_path].filter(Boolean)
  )
}
