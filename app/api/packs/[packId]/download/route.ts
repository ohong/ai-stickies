import { requirePackAccess } from '@/src/lib/services/authorization.service'
import {
  exportFields,
  exportError,
  packArchive,
  zipResponse,
  type ExportPack,
} from '@/src/lib/services/export/archive.service'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ packId: string }> }
) {
  try {
    const { packId } = await params
    const { pack } = await requirePackAccess<ExportPack>(packId, exportFields)
    return zipResponse(await packArchive(pack, false), pack.style_name + '.zip')
  } catch (error) {
    return exportError(error)
  }
}
