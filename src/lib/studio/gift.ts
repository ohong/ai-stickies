import { decode, encode, fit, surface, trim } from './canvas'
import { crc32, png, stickerPng } from './line-export'

export type Note = { to: string; from: string; message: string }
type Gift = Note & { count: number }
const tileWidth = 370
const tileHeight = 320
const footer = 90
const signature = 0x73744746 // stGF, private ancillary PNG chunk, unsafe to copy after edits

// The visible sheet is the only copy of the artwork. No original photos,
// album names, IDs or design settings travel with the card.
function layout(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 40) throw new Error('Invalid sticker count')
  const cols = count <= 4 ? 2 : count <= 6 ? 3 : 4
  const rows = Math.ceil(count / cols)
  return {
    width: tileWidth * cols, gridHeight: tileHeight * rows,
    position(i: number) {
      const row = Math.floor(i / cols)
      const remaining = Math.min(cols, count - row * cols)
      return { x: tileWidth * (i % cols + (cols - remaining) / 2), y: tileHeight * row }
    },
  }
}

function metadata(gift: Gift) {
  const data = new TextEncoder().encode(JSON.stringify(gift))
  const chunk = new Uint8Array(data.length + 12)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  view.setUint32(4, signature)
  chunk.set(data, 8)
  view.setUint32(data.length + 8, crc32(chunk.subarray(4, -4)))
  return chunk
}

export async function makeGift(files: Blob[], note: Note, title: string, instructions: string) {
  const { width, gridHeight, position } = layout(files.length)
  const ctx = surface(width, 1)
  try {
    const family = getComputedStyle(document.body).fontFamily
    const size = Math.round(width / 28)
    const font = '600 ' + size + 'px ' + family
    ctx.font = font
    const lines: string[] = []
    let line = ''
    const text = note.message.replace(/\s+/g, ' ')
    const segments = typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text), part => part.segment)
      : Array.from(text)
    for (const word of segments) {
      const parts = ctx.measureText(word).width > width - 120 ? Array.from(word) : [word]
      for (const part of parts) {
        if (ctx.measureText(line + part).width > width - 120) {
          lines.push(line)
          line = ''
        }
        if (line || part !== ' ') line += part
      }
    }
    if (line) lines.push(line)
    const header = Math.ceil(size * (4.6 + 1.4 * lines.length))
    if (header > 1200) throw new Error('Message is too long')
    ctx.canvas.height = header + gridHeight + footer
    ctx.fillStyle = '#ffe7ab'
    ctx.fillRect(0, 0, width, header)
    ctx.fillRect(0, header + gridHeight, width, footer)
    for (let x = 0; x < width; x += 24) {
      ctx.fillStyle = x % 48 ? '#ed7061' : '#fffaf0'
      ctx.fillRect(x, 0, 24, 14)
      ctx.fillRect(x, ctx.canvas.height - 14, 24, 14)
    }
    ctx.textAlign = 'center'
    ctx.fillStyle = '#482338'
    ctx.font = '800 ' + size * 1.35 + 'px ' + family
    ctx.fillText(title, width / 2, size * 2.1, width - 100)
    ctx.font = font
    lines.forEach((text, i) => ctx.fillText(text, width / 2, size * (3.6 + i * 1.4), width - 100))
    if (note.from) ctx.fillText('— ' + note.from, width / 2, header - size * 0.55, width - 100)
    ctx.font = '700 30px ' + family
    ctx.fillText(instructions, width / 2, header + gridHeight + 49, width - 64)
    for (const [i, file] of files.entries()) {
      const tile = await decode(file, tileWidth)
      const { x, y } = position(i)
      try {
        const art = trim(tile)
        if (tile.width === tileWidth && tile.height === tileHeight) ctx.drawImage(tile, x, header + y)
        else fit(ctx, art, x + tileWidth / 2, header + y + tileHeight / 2, tileWidth - 20, tileHeight - 20)
        art.width = 0
      } finally {
        tile.width = 0
      }
    }
    const image = await encode(ctx.canvas)
    return new File([image.slice(0, 33), metadata({ ...note, count: files.length }), image.slice(33)],
      'AI-Stickies-gift.png', { type: 'image/png' })
  } finally {
    ctx.canvas.width = 0
  }
}

export async function openGift(file: Blob) {
  if (file.size > 24_000_000) throw new Error('Card too large')
  const bytes = new Uint8Array(await file.slice(0, 2048).arrayBuffer())
  const view = new DataView(bytes.buffer)
  const end = 41 + view.getUint32(33)
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(37) !== signature || end > bytes.length - 4 ||
      view.getUint32(end) !== crc32(bytes.subarray(37, end))) throw new Error('Invalid gift')
  const gift: Gift = JSON.parse(new TextDecoder().decode(bytes.subarray(41, end)))
  const { to, from, message, count } = gift
  if (typeof to !== 'string' || to.length > 32 || typeof from !== 'string' || from.length > 32 ||
      typeof message !== 'string' || message.length > 120) throw new Error('Invalid note')
  const { width, gridHeight, position } = layout(count)
  const height = view.getUint32(20)
  const header = height - gridHeight - footer
  if (view.getUint32(16) !== width || header <= 0 || header > 1200) throw new Error('Invalid card size')
  const card = await decode(file, Math.max(height, width))
  const tile = surface(tileWidth, tileHeight)
  const files: Blob[] = []
  try {
    if (card.width !== width || card.height !== height) throw new Error('Invalid sheet')
    for (let i = 0; i < count; i++) {
      const { x, y } = position(i)
      tile.clearRect(0, 0, tileWidth, tileHeight)
      tile.drawImage(card, -x, -(header + y))
      const art = trim(tile.canvas)
      art.width = 0
      const image = await png(tile.canvas)
      files.push(image.size <= 300 * 1024 ? image : await stickerPng(tile.canvas))
    }
    return { to, from, message, files }
  } finally {
    card.width = tile.canvas.width = 0
  }
}
