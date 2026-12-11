import archiver from 'archiver'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { NextResponse } from 'next/server'
import { createAdminClient } from '../../supabase/admin'
import { storageConfig, generationConfig } from '../../config'
import { AuthorizationError } from '../authorization.service'
import {
  createMainImageComposite,
  createTabImage,
  resizeForMarketplace,
} from '../image-processing.service'
import { createPackZip, createMarketplaceZip } from '../../utils/zip'
import type { Sticker, StickerPack, Generation } from '@/src/types/database'

export type ExportPack = StickerPack & {
  stickers: Sticker[]
  generations: Generation
}
export const exportFields =
  '*, stickers(*), generations!inner(session_id,user_id,status)'

export async function loadPackFiles(pack: ExportPack) {
  const rows = [...pack.stickers].sort(
    (a, b) => a.sequence_number - b.sequence_number
  )
  if (
    !pack.ready ||
    rows.length !== generationConfig.defaultPackSize ||
    rows.some((s, i) => s.sequence_number !== i + 1)
  ) {
    throw new AuthorizationError(
      'The complete pack is unavailable. Please try again later.',
      409,
      'INCOMPLETE'
    )
  }
  const bucket = createAdminClient().storage.from(storageConfig.stickerBucket)
  return Promise.all(
    rows.map(async (sticker) => {
      const { data, error } = await bucket.download(sticker.storage_path)
      if (error || !data) throw new Error('Sticker storage unavailable')
      return {
        id: sticker.id,
        sequenceNumber: sticker.sequence_number,
        buffer: Buffer.from(await data.arrayBuffer()),
        emotion: sticker.emotion ?? undefined,
        hasText: sticker.has_text,
        textContent: sticker.text_content,
      }
    })
  )
}

export async function packArchive(
  pack: ExportPack,
  marketplace: boolean,
  selection?: unknown
) {
  if (marketplace && selection !== undefined) {
    if (
      !Array.isArray(selection) ||
      selection.length !== 8 ||
      new Set(selection).size !== 8
    ) {
      throw new AuthorizationError(
        'Choose eight distinct stickers.',
        400,
        'SELECTION'
      )
    }
    const packIds = new Set(pack.stickers.map((sticker) => sticker.id))
    if (selection.some((id) => typeof id !== 'string' || !packIds.has(id))) {
      throw new AuthorizationError('Unknown sticker selection.', 400, 'SELECTION')
    }
  }
  const files = await loadPackFiles(pack)
  let stickers = files
  if (marketplace) {
    const ids = Array.isArray(selection) ? selection : files.slice(0, 8).map((s) => s.id)
    stickers = await Promise.all(
      ids.map(async (id, index) => {
        const sticker = files.find((s) => s.id === id)
        if (!sticker)
          throw new AuthorizationError(
            'Unknown sticker selection.',
            400,
            'SELECTION'
          )
        const buffer = await resizeForMarketplace(sticker.buffer)
        const stats = await sharp(buffer).stats()
        if (
          stats.isOpaque ||
          stats.channels[3]?.max === 0 ||
          buffer.length > 1_000_000
        )
          throw new AuthorizationError(
            'A sticker failed LINE image validation.',
            422,
            'INVALID_IMAGE'
          )
        return {
          ...sticker,
          buffer: Buffer.from(buffer),
          sequenceNumber: index + 1,
        }
      })
    )
  }
  const [mainImage, tabImage] = await Promise.all([
    createMainImageComposite(stickers.slice(0, 4).map((s) => s.buffer)),
    createTabImage(stickers[0].buffer),
  ])
  const input = { stickers, mainImage, tabImage, packName: pack.style_name }
  return marketplace ? createMarketplaceZip(input) : createPackZip(input)
}

export function zipResponse(
  bytes: Buffer | ReadableStream<Uint8Array>,
  filename: string
) {
  const stream = Buffer.isBuffer(bytes)
    ? (Readable.toWeb(Readable.from([bytes])) as ReadableStream<Uint8Array>)
    : bytes
  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}

export async function combinedArchive(
  packs: ExportPack[],
  marketplace: boolean
) {
  const contents: Buffer[] = []
  for (const pack of packs) contents.push(await packArchive(pack, marketplace))
  const archive = archiver('zip', { store: true })
  const stream = Readable.toWeb(archive) as ReadableStream<Uint8Array>
  contents.forEach((bytes, i) =>
    archive.append(bytes, {
      name: `${i + 1}-${packs[i].style_name.replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`,
    })
  )
  void archive.finalize().catch((error) => archive.destroy(error))
  return stream
}

export function exportError(error: unknown) {
  if (error instanceof AuthorizationError)
    return NextResponse.json({ error: error.message }, { status: error.status })
  console.error('Sticker export failed', error)
  return NextResponse.json(
    { error: 'Could not prepare the complete download. Please try again.' },
    { status: 503 }
  )
}
