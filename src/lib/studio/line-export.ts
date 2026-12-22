import { getPackFilenames, isLineCount, LINE_SPECS } from '@/src/constants/line-specs'
import { decode, encode, fit, surface, trim } from './canvas'
import { paint, type Design, type Subject } from './paint'

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
  return i
})

export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// Browsers can omit pHYs. LINE requires RGB PNGs with at least 72 dpi.
export async function png(canvas: HTMLCanvasElement, dpi = 96) {
  const blob = await encode(canvas)
  const buffer = await blob.arrayBuffer()
  const view = new DataView(buffer)
  const density = new DataView(new ArrayBuffer(21))
  density.setUint32(0, 9)
  density.setUint32(4, 0x70485973)
  density.setUint32(8, Math.ceil(dpi / 0.0254))
  density.setUint32(12, Math.ceil(dpi / 0.0254))
  density.setUint8(16, 1)
  density.setUint32(17, crc32(new Uint8Array(density.buffer, 4, 13)))
  let start = 33 // PNG signature and IHDR
  let end = start
  while (start < buffer.byteLength - 12) {
    const tag = view.getUint32(start + 4)
    if (tag === 0x49444154) break
    end = start + 12 + view.getUint32(start)
    if (tag === 0x70485973) break
    start = end
  }
  return new Blob([blob.slice(0, start), density.buffer, blob.slice(end)], { type: 'image/png' })
}

export async function stickerPng(canvas: HTMLCanvasElement) {
  const { maxWidth, maxHeight, marginPx } = LINE_SPECS.sticker
  const ctx = surface(maxWidth, maxHeight)
  const source = trim(canvas)
  try {
    for (const scale of [1, 0.93, 0.84, 0.75]) {
      ctx.clearRect(0, 0, maxWidth, maxHeight)
      fit(
        ctx,
        source,
        maxWidth / 2,
        maxHeight / 2,
        (maxWidth - 2 * marginPx) * scale,
        (maxHeight - 2 * marginPx) * scale
      )
      const file = await png(ctx.canvas)
      if (file.size <= 300 * 1024) return file
    }
    throw new Error('Image too large')
  } finally {
    source.width = ctx.canvas.width = 0
  }
}

export async function renderSticker(subject: Subject, design: Design) {
  const canvas = paint(subject, design)
  try {
    return await stickerPng(canvas)
  } finally {
    canvas.width = 0
  }
}

// Store already-compressed PNGs directly in ZIP32. No photo has to leave the browser.
export async function lineZip(files: Blob[], names: string[]) {
  const local: BlobPart[] = [],
    central: BlobPart[] = []
  let offset = 0,
    directorySize = 0
  for (const [i, file] of files.entries()) {
    const name = new TextEncoder().encode(names[i])
    const record = new DataView(new ArrayBuffer(30))
    record.setUint32(0, 0x04034b50, true)
    record.setUint16(4, 20, true)
    record.setUint16(12, 33, true)
    record.setUint32(14, crc32(new Uint8Array(await file.arrayBuffer())), true)
    record.setUint32(18, file.size, true)
    record.setUint32(22, file.size, true)
    record.setUint16(26, name.length, true)
    const index = new DataView(new ArrayBuffer(46))
    index.setUint32(0, 0x02014b50, true)
    index.setUint16(4, 20, true)
    new Uint8Array(index.buffer).set(new Uint8Array(record.buffer, 4), 6)
    index.setUint32(42, offset, true)
    local.push(record.buffer, name, file)
    central.push(index.buffer, name)
    offset += record.byteLength + name.length + file.size
    directorySize += index.byteLength + name.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)
  return new Blob([...local, ...central, end.buffer], { type: 'application/zip' })
}

export async function creatorSet(stickers: Blob[]) {
  if (!isLineCount(stickers.length)) throw new Error('Invalid LINE sticker count')
  // The album and the reply editor both store final LINE PNGs. Resampling them softens text.
  if (stickers.some(file => file.type !== 'image/png' || !file.size || file.size > 300 * 1024)) {
    throw new Error('Invalid sticker file')
  }
  const files: Blob[] = []
  const first = await decode(stickers[0])
  const cover = trim(first)
  first.width = 0
  for (const { width, height } of [LINE_SPECS.main, LINE_SPECS.tab]) {
    const ctx = surface(width, height)
    fit(ctx, cover, width / 2, height / 2, width - 8, height - 8)
    files.push(await png(ctx.canvas))
    ctx.canvas.width = 0
  }
  cover.width = 0
  return lineZip([...files, ...stickers], getPackFilenames(stickers.length))
}
