import archiver from 'archiver'
import { Readable } from 'node:stream'
import { NextResponse } from 'next/server'
import { createAdminClient } from '../../supabase/admin'
import { isLineCount } from '@/src/constants/line-specs'
import { storageConfig } from '../../config'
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
    rows.length !== pack.sticker_count ||
    ![8, 10, 24].includes(rows.length) ||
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

export function marketplaceSize(pack: ExportPack, selection?: unknown) {
  if (Array.isArray(selection)) return selection.length
  return pack.stickers.length === 10 ? 8 : pack.stickers.length
}

export async function packArchive(
  pack: ExportPack,
  marketplace: boolean,
  selection?: unknown
) {
  if (marketplace && selection !== undefined) {
    if (
      !Array.isArray(selection) ||
      !isLineCount(selection.length) ||
      new Set(selection).size !== selection.length
    ) {
      throw new AuthorizationError(
        'Choose 8, 16 or 24 distinct stickers from this pack.',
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
  const selected = Array.isArray(selection) && marketplace
    ? selection.map((id) => files.find((file) => file.id === id)!)
    : files.slice(0, marketplaceSize(pack))
  const stickers = !marketplace ? files : await Promise.all(selected.map(async (sticker, index) => {
    try {
      const buffer = await resizeForMarketplace(sticker.buffer)
      return { ...sticker, buffer, sequenceNumber: index + 1 }
    } catch {
      throw new AuthorizationError(
        'A sticker failed LINE image validation. Choose a different sticker.',
        422,
        'INVALID_IMAGE'
      )
    }
  }))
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
