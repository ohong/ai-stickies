import { after } from 'next/server'
import { isLocale } from '@/src/lib/locale'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import {
  requirePackAccess,
  AuthorizationError,
} from '@/src/lib/services/authorization.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { storageConfig } from '@/src/lib/config'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { addTextOverlay } from '@/src/lib/services/text-overlay.service'
import { compressImage } from '@/src/lib/services/image-processing.service'
import type { ExportPack } from '@/src/lib/services/export/archive.service'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ packId: string; stickerId: string }> }
) {
  try {
    const { packId, stickerId } = await params
    const { pack } = await requirePackAccess<ExportPack>(
      packId,
      '*, stickers(*), generations!inner(user_id,session_id,language)'
    )
    const sticker = pack.stickers.find((s) => s.id === stickerId)
    if (!pack.ready || !sticker?.artwork_path)
      return Response.json(
        { error: 'Caption editing is unavailable for this sticker.' },
        { status: 409 }
      )
    const body = await request.json().catch(() => null)
    if (typeof body?.caption !== 'string' || body.caption.length > 40)
      return Response.json(
        { error: 'Captions can contain up to 40 characters.' },
        { status: 400 }
      )
    const caption = body.caption.trim()
    const language = isLocale(body.language) && body.language !== 'en' ? body.language : pack.generations.language
    const db = createAdminClient()
    const bucket = db.storage.from(storageConfig.stickerBucket)
    const art = await bucket.download(sticker.artwork_path)
    if (art.error) throw art.error
    const raw = Buffer.from(await art.data.arrayBuffer())
    const image = caption
      ? await compressImage(
          await addTextOverlay(raw, caption, { language }),
          300
        )
      : raw
    const path = `${pack.generation_id}/${pack.id}/${stickerId}-${crypto.randomUUID()}.png`
    const upload = await bucket.upload(path, image, {
      metadata: { language },
      contentType: 'image/png',
    })
    if (upload.error) throw upload.error
    const update = await db
      .from('stickers')
      .update({
        storage_path: path,
        text_content: caption || null,
        has_text: Boolean(caption),
      })
      .eq('id', stickerId)
      .eq('storage_path', sticker.storage_path)
      .select('id')
      .maybeSingle()
    if (update.error) throw update.error
    if (!update.data) {
      await bucket.remove([path])
      return Response.json(
        { error: 'The sticker changed. Refresh and try again.' },
        { status: 409 }
      )
    }
    if (sticker.storage_path !== sticker.artwork_path)
      await bucket.remove([sticker.storage_path])
    return Response.json({
      imageUrl: await getSignedUrl(db, storageConfig.stickerBucket, path, 3600),
      textContent: caption || null,
      hasText: Boolean(caption),
    })
  } catch (cause) {
    if (cause instanceof AuthorizationError)
      return Response.json({ error: cause.message }, { status: cause.status })
    console.error('Caption edit failed', cause)
    return Response.json(
      {
        error: 'Could not save the caption. Refresh to see the latest version.',
      },
      { status: 503 }
    )
  }
}

export const maxDuration = 300

export async function POST(
  request: Request,
  { params }: { params: Promise<{ packId: string; stickerId: string }> }
) {
  try {
    const { packId, stickerId } = await params
    const { actor, pack } = await requirePackAccess<ExportPack>(
      packId,
      '*,generations!inner(session_id,user_id)'
    )
    const body = await request.json().catch(() => null)
    if (
      typeof body?.instruction !== 'string' ||
      !body.instruction.trim() ||
      body.instruction.length > 200
    )
      return Response.json(
        { error: 'Describe the change in up to 200 characters.' },
        { status: 400 }
      )
    const { error } = await createAdminClient().rpc('start_sticker_repair', {
      p_pack: packId,
      p_sticker: stickerId,
      p_user: actor.userId,
      p_instruction: body.instruction.trim(),
    })
    if (error) {
      if (error.message === 'REPAIR_USED')
        return Response.json(
          { error: 'This pack has already used its redraw.' },
          { status: 409 }
        )
      if (error.message === 'RATE_LIMIT_EXCEEDED')
        return Response.json(
          { error: 'Your daily allowance is exhausted.' },
          { status: 429 }
        )
      if (error.message === 'UNAVAILABLE')
        return Response.json({ error: 'Redraw unavailable.' }, { status: 403 })
      throw error
    }
    after(() => runStickerJobs(pack.generation_id))
    return Response.json({ generationId: pack.generation_id }, { status: 202 })
  } catch (cause) {
    if (cause instanceof AuthorizationError)
      return Response.json({ error: cause.message }, { status: cause.status })
    console.error('Could not start redraw', cause)
    return Response.json({ error: 'Could not start redraw.' }, { status: 503 })
  }
}
