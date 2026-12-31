import { LINE_SPECS } from '@/src/constants/line-specs'
import { decode, encode, fit, surface, trim } from './canvas'
import { png, stickerPng } from './line-export'

const { maxWidth: width, maxHeight: height } = LINE_SPECS.sticker
const cols = 4
const rows = 2
const maxBytes = 3.75 * 1024 * 1024
const validCode = /^set-[\w-]{27}$/

function cell(i: number) {
  return { x: (i % cols) * width, y: Math.floor(i / cols) * height }
}

export async function makeLineSheet(files: Blob[]) {
  if (files.length !== cols * rows) throw new Error('Expected eight images')
  const sheet = surface(cols * width, rows * height)
  try {
    for (const [i, file] of files.entries()) {
      const image = await decode(file, width)
      try {
        const art = trim(image)
        const { x, y } = cell(i)
        if (image.width === width && image.height === height) sheet.drawImage(image, x, y)
        else fit(sheet, art, x + width / 2, y + height / 2, width - 20, height - 20)
        art.width = 0
      } finally {
        image.width = 0
      }
    }
    // Even the full RGBA raster fits under the transfer limit before PNG compression.
    const file = await encode(sheet.canvas)
    if (file.size > maxBytes) throw new Error('Sheet too large')
    return file
  } finally {
    sheet.canvas.width = 0
  }
}

export async function splitLineSheet(file: Blob) {
  if (!file.size || file.size > maxBytes) throw new Error('Invalid file size')
  const header = new DataView(await file.slice(0, 26).arrayBuffer())
  if (header.getUint32(0) !== 0x89504e47 || header.getUint32(16) !== cols * width ||
      header.getUint32(20) !== rows * height || header.getUint8(25) !== 6) throw new Error('Invalid sheet')
  const sheet = await decode(file, cols * width)
  const tile = surface(width, height)
  try {
    const files: Blob[] = []
    for (let i = 0; i < cols * rows; i++) {
      const { x, y } = cell(i)
      tile.clearRect(0, 0, width, height)
      tile.drawImage(sheet, -x, -y)
      // Reject the entire handoff before offering to save an incomplete album.
      const art = trim(tile.canvas)
      art.width = 0
      const image = await png(tile.canvas)
      files.push(image.size <= 300 * 1024 ? image : await stickerPng(tile.canvas))
    }
    return files
  } finally {
    sheet.width = tile.canvas.width = 0
  }
}

export class LineSheetLimit extends Error {}

export type Transfer = { code: string; expiresAt: number }

export async function prepareLineSheet(files: Blob[]): Promise<Transfer> {
  const body = await makeLineSheet(files)
  const res = await fetch('/api/line/liff?sheet', {
    method: 'POST', body: await body.arrayBuffer(),
    headers: { 'Content-Type': 'image/png' }, signal: AbortSignal.timeout(30_000),
  })
  if (res.status === 429) throw new LineSheetLimit()
  if (!res.ok) throw new Error('Upload failed')
  const link: Transfer = await res.json()
  if (!validCode.test(link.code) || !Number.isFinite(link.expiresAt) || link.expiresAt <= Date.now()) {
    throw new Error('Invalid transfer')
  }
  return link
}
