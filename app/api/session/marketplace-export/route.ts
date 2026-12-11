import {
  requireGenerationAccess,
  AuthorizationError,
} from '@/src/lib/services/authorization.service'
import {
  combinedArchive,
  zipResponse,
  exportError,
  type ExportPack,
} from '@/src/lib/services/export/archive.service'
import type { Generation } from '@/src/types/database'

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get('generationId')
    if (!id) throw new AuthorizationError('Generation required', 400, 'INVALID')
    const { generation } = await requireGenerationAccess<
      Generation & { sticker_packs: ExportPack[] }
    >(id, '*, sticker_packs(*, stickers(*))')
    if (generation.status === 'processing')
      throw new AuthorizationError(
        'Generation is still running',
        409,
        'INCOMPLETE'
      )
    const packs = generation.sticker_packs.filter((p) => p.ready)
    if (!packs.length)
      throw new AuthorizationError('No completed packs', 404, 'NO_PACKS')
    return zipResponse(
      await combinedArchive(packs, true),
      'marketplace-export.zip'
    )
  } catch (error) {
    return exportError(error)
  }
}
