import { createAdminClient } from '@/src/lib/supabase/admin'
import { AuthorizationError } from '@/src/lib/services/authorization.service'
import {
  packArchive,
  zipResponse,
  exportError,
  exportFields,
  type ExportPack,
} from '@/src/lib/services/export/archive.service'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    const { data } = await createAdminClient()
      .from('sticker_packs')
      .select(exportFields)
      .eq('share_slug', slug)
      .eq('is_public', true)
      .eq('ready', true)
      .maybeSingle()
      .throwOnError()
    if (!data)
      throw new AuthorizationError(
        'This pack is unavailable.',
        404,
        'NOT_FOUND'
      )
    const pack = data as unknown as ExportPack
    return zipResponse(await packArchive(pack, false), pack.style_name + '.zip')
  } catch (error) {
    return exportError(error)
  }
}
