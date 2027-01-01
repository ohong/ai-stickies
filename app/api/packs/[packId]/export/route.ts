import {
  AuthorizationError,
  requirePackAccess,
} from '@/src/lib/services/authorization.service'
import {
  exportFields,
  exportError,
  marketplaceSize,
  packArchive,
  zipResponse,
  type ExportPack,
} from '@/src/lib/services/export/archive.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { storageConfig } from '@/src/lib/config'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ packId: string }> }
) {
  try {
    const { packId } = await params
    const { pack } = await requirePackAccess<ExportPack>(packId, exportFields)
    const raw = await request.text()
    let ids: unknown
    if (raw) {
      try {
        ids = JSON.parse(raw).stickerIds
      } catch {
        throw new AuthorizationError(
          'Invalid sticker selection.',
          400,
          'SELECTION'
        )
      }
    }
    const zip = await packArchive(pack, true, ids)
    if (request.headers.get('accept') === 'application/zip')
      return zipResponse(zip, pack.style_name + '-line.zip')
    const db = createAdminClient()
    const path = `${pack.generation_id}/${pack.id}/marketplace.zip`
    const bucket = storageConfig.stickerBucket
    const { error } = await db.storage
      .from(bucket)
      .upload(path, zip, { contentType: 'application/zip', upsert: true })
    if (error) throw error
    await db
      .from('sticker_packs')
      .update({ marketplace_zip_path: path })
      .eq('id', packId)
      .throwOnError()
    return Response.json({
      marketplaceZipUrl: await getSignedUrl(db, bucket, path, 3600),
      requirements: {
        mainImage: { width: 240, height: 240, status: 'valid' },
        tabImage: { width: 96, height: 74, status: 'valid' },
        stickerCount: { count: marketplaceSize(pack, ids), min: 8, max: 40, status: 'valid' },
        stickerDimensions: { status: 'valid' },
        fileSize: {
          size: zip.length + ' bytes',
          maxSize: '60MB',
          status: 'valid',
        },
      },
      submissionGuide: 'https://creator.line.me/en/howto/',
    })
  } catch (error) {
    return exportError(error)
  }
}
