/**
 * Share service
 * Handles publishing/unpublishing packs and fetching public packs by slug
 */

import { createAdminClient } from '../supabase/admin'
import { validate as isUuid } from 'uuid'
import { storageConfig } from '../config'

export interface PackWithStickers {
  id: string
  style_name: string
  view_count: number
  stickers: Array<{ id: string; emotion: string | null; imageUrl: string }>
}

const SLUG_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'
const SLUG_LENGTH = 8

/**
 * Generate a short, URL-safe slug
 */
export function generateShareSlug(): string {
  const randomValues = new Uint8Array(SLUG_LENGTH)
  crypto.getRandomValues(randomValues)

  let slug = ''
  for (let i = 0; i < SLUG_LENGTH; i++) {
    slug += SLUG_CHARS[randomValues[i] % SLUG_CHARS.length]
  }
  return slug
}

/**
 * Publish a pack: set is_public=true and generate a share slug.
 * Verifies ownership via generation -> session -> user.
 */
export async function publishPack(
  packId: string,
  sessionId: string | null,
  authenticatedUserId?: string | null
): Promise<{ slug: string }> {
  const supabase = createAdminClient()

  for (let attempt = 0; attempt < 5; attempt++) {
    const {data,error} = await supabase.rpc('publish_ready_pack',{
      p_pack:packId,p_session:sessionId,p_user:authenticatedUserId ?? null,p_slug:generateShareSlug(),
    })
    if (!error) return {slug:data}
    if (error.code === '23505') continue
    if (error.code === 'P0002') throw new Error('Pack not found')
    if (error.message === 'ACCESS_DENIED') throw new Error('Access denied')
    if (error.message === 'PACK_INCOMPLETE') throw new Error('Pack is still being generated')
    throw error
  }
  throw new Error('Could not allocate a share link')
}

/**
 * Unpublish a pack: set is_public=false
 */
export async function unpublishPack(
  packId: string,
  sessionId: string | null,
  authenticatedUserId?: string | null
): Promise<void> {
  const supabase = createAdminClient()

  // Fetch pack with generation for ownership check
  const { data: pack, error: fetchError } = await supabase
    .from('sticker_packs')
    .select('*, generations!inner(session_id, user_id)')
    .eq('id', packId)
    .single()

  if (fetchError || !pack) {
    throw new Error('Pack not found')
  }

  const generation = (pack as Record<string, unknown>).generations as {
    session_id: string
    user_id: string | null
  }
  const ownsViaSession = !generation.user_id && sessionId !== null && generation.session_id === sessionId
  const ownsViaUser = authenticatedUserId != null && generation.user_id === authenticatedUserId
  if (!ownsViaSession && !ownsViaUser) {
    throw new Error('Access denied')
  }

  const { error: updateError } = await supabase
    .from('sticker_packs')
    .update({ is_public: false })
    .eq('id', packId)

  if (updateError) {
    throw new Error(`Failed to unpublish pack: ${updateError.message}`)
  }
}

/**
 * Fetch a public pack by its share slug, including stickers with image URLs
 */
export async function getPackBySlug(
  slug: string
): Promise<PackWithStickers | null> {
  const supabase = createAdminClient()

  const { data: pack, error } = await supabase
    .from('sticker_packs')
    .select('id,style_name,view_count,sticker_count,stickers(id,emotion,sequence_number)')
    .eq('ready', true)
    .eq('share_slug', slug)
    .eq('is_public', true)
    .maybeSingle()

  if (error) throw error
  if (!pack) return null
  const rows = pack.stickers.sort((a, b) => a.sequence_number - b.sequence_number)
  if (rows.length !== pack.sticker_count || rows.some((row, i) => row.sequence_number !== i + 1))
    return null
  const stickers = rows
    .map(sticker => ({
      id: sticker.id,
      emotion: sticker.emotion,
      imageUrl: publicStickerPath(slug, sticker.id),
    }))

  return { id: pack.id, style_name: pack.style_name, view_count: pack.view_count, stickers }
}

export function publicStickerPath(slug: string, stickerId: string) {
  return `/api/public/packs/${encodeURIComponent(slug)}/stickers/${stickerId}`
}

// Public viewers must lose access on unpublish, even if they still have an old image URL.
export async function readPublicSticker(slug: string, stickerId: string): Promise<Blob | null> {
  if (!isUuid(stickerId)) return null
  const db = createAdminClient()
  const { data } = await db.from('stickers')
    .select('storage_path,sticker_packs!inner(id)')
    .eq('id', stickerId)
    .eq('sticker_packs.share_slug', slug)
    .eq('sticker_packs.is_public', true)
    .eq('sticker_packs.ready', true)
    .maybeSingle()
    .throwOnError()
  if (!data) return null
  const { data: image, error } = await db.storage.from(storageConfig.stickerBucket).download(data.storage_path)
  if (error) throw error
  return image
}

/**
 * Increment view count for a pack (fire-and-forget)
 */
export async function incrementViewCount(packId: string): Promise<void> {
  const supabase = createAdminClient()
  const { error } = await supabase.rpc('increment_view_count', {
    p_pack_id: packId,
  })

  if (error) {
    throw new Error(`Failed to increment view count: ${error.message}`)
  }
}
