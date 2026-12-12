import { createAdminClient } from '../supabase/admin'
import { publicStickerPath } from './share.service'

export interface PublicPack {
  id: string
  styleName: string
  shareSlug: string
  viewCount: number
  createdAt: string
  thumbnails: string[]
}

const fields = 'id, style_name, share_slug, view_count, created_at, stickers(id, sequence_number)'

function publicPack(pack: {
  id: string; style_name: string; share_slug: string | null; view_count: number; created_at: string
  stickers: { id: string; sequence_number: number }[]
}): PublicPack {
  const slug = pack.share_slug
  if (!slug) throw new Error('Published pack is missing its share link')
  return {
    id: pack.id,
    styleName: pack.style_name,
    shareSlug: slug,
    viewCount: pack.view_count,
    createdAt: pack.created_at,
    thumbnails: pack.stickers
      .sort((a, b) => a.sequence_number - b.sequence_number)
      .slice(0, 4)
      .map(sticker => publicStickerPath(slug, sticker.id)),
  }
}

/**
 * Fetch public packs with pagination, ordered by newest first
 */
export async function getPublicPacks(options: {
  page: number
  limit: number
}): Promise<{ packs: PublicPack[]; total: number }> {
  const supabase = createAdminClient()
  const { page, limit } = options
  const offset = (page - 1) * limit

  // Get total count
  const { count, error: countError } = await supabase
    .from('sticker_packs')
    .select('*', { count: 'exact', head: true })
    .eq('is_public', true)
    .eq('ready', true)

  if (countError || count === null) throw new Error('Failed to count public packs')
  if (offset >= count) return { packs: [], total: count }

  // Get packs with their stickers
  const { data: packs, error } = await supabase
    .from('sticker_packs')
    .select(fields)
    .eq('is_public', true)
    .eq('ready', true)
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1)

  if (error || !packs) {
    throw new Error('Failed to load public packs')
  }

  return { packs: packs.map(publicPack), total: count }
}

export async function getFeaturedPacks(limit: number): Promise<PublicPack[]> {
  const { data, error } = await createAdminClient()
    .from('sticker_packs')
    .select(fields)
    .eq('is_public', true)
    .eq('ready', true)
    .eq('is_featured', true)
    .order('created_at', { ascending: false })
    .limit(limit)

  return error ? [] : data.map(publicPack)
}
