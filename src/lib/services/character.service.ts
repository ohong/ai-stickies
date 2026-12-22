import { storageConfig } from '@/src/lib/config'
import { createAdminClient } from '@/src/lib/supabase/admin'

const pageSize = 24

export interface Character {
  id: string
  style: string
  previewUrl: string
  createdAt: string
}

export async function getCharacters(userId: string, selected: string | null, page: number) {
  const db = createAdminClient()
  const start = (page - 1) * pageSize
  let query = db.from('style_previews')
    .select('id, style_name, created_at, preview_storage_path, generations!inner(user_id, source_preview_id, sessions!inner(user_id, cleanup_claimed_at))')
    .eq('generations.user_id', userId)
    .eq('generations.sessions.user_id', userId)
    .is('generations.sessions.cleanup_claimed_at', null)
    .order('created_at', { ascending: false })
    .order('id')

  // A reused preview shares its original image. Keep deep links to copies usable.
  query = selected ? query.eq('id', selected) : query.is('generations.source_preview_id', null).range(start, start + pageSize)
  const { data, error } = await query
  if (error) throw error
  if (!data.length) return { characters: [], hasMore: false }

  const portraits = data.slice(0, pageSize)
  const { data: urls, error: signingError } = await db.storage.from(storageConfig.stickerBucket)
    .createSignedUrls(portraits.map(item => item.preview_storage_path), 3600)
  if (signingError) throw signingError
  const characters = portraits.map<Character>((item, index) => {
    const image = urls[index]
    if (!image?.signedUrl || image.path !== item.preview_storage_path) throw new Error('Missing portrait')
    return { id: item.id, style: item.style_name, createdAt: item.created_at, previewUrl: image.signedUrl }
  })
  return { characters, hasMore: data.length > pageSize }
}
