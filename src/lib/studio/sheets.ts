import { decode, fit, surface } from './canvas'
import { getCutout, type SavedSticker } from './collection'
import { png } from './line-export'
import { makeSubject, paint, type Subject } from './paint'

export const paperSizes = {
  a4: [2480, 3508],
  postcard: [1200, 1800],
} as const
export type Paper = keyof typeof paperSizes
export const backgrounds = ['#fff1cf', '#ffcfde', '#bae8e4', '#cfc2ff', '#23365d'] as const

export const homeSizes = {
  wallpaper: [1290, 2796],
  square: [1080, 1080],
  wide: [1500, 720],
} as const
export type HomeSize = keyof typeof homeSizes

// An eight-reply set shares a single cutout. Keep only the current cutout and one rendered tile in memory.
async function* artwork(items: SavedSticker[], signal: AbortSignal) {
  let previous: { id: string; subject: Subject } | undefined
  function release() {
    if (!previous) return
    previous.subject.original.width = previous.subject.rim.width = 0
    previous = undefined
  }
  try {
    await document.fonts.ready
    for (const [index, item] of items.entries()) {
      signal.throwIfAborted()
      let art: HTMLCanvasElement
      if (item.cutoutId && item.design) {
        if (previous?.id !== item.cutoutId) {
          release()
          const source = await decode(await getCutout(item.cutoutId))
          previous = { id: item.cutoutId, subject: makeSubject(source) }
          source.width = 0
        }
        art = paint(previous.subject, item.design, 2.4)
      } else {
        art = await decode(item.file)
      }
      try {
        yield { art, index }
      } finally {
        art.width = 0
      }
    }
  } finally {
    release()
  }
}

export async function printSheet(items: SavedSticker[], size: Paper, guides: boolean, signal: AbortSignal) {
  const [w, h] = paperSizes[size]
  const ctx = surface(w, h)
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, w, h)
  const n = items.length
  const columns = Math.max(1, Math.round(Math.sqrt((n * w) / h)))
  const rows = Math.ceil(n / columns)
  const margin = size === 'a4' ? 111 : 72
  const cell = Math.min((w - margin * 2) / columns, (h - margin * 2) / rows)
  const x = (w - columns * cell) / 2,
    y = (h - rows * cell) / 2
  try {
    for await (const { art, index: i } of artwork(items, signal)) {
      const cx = x + ((i % columns) + 0.5) * cell
      const cy = y + (Math.floor(i / columns) + 0.5) * cell
      if (guides) {
        ctx.strokeStyle = '#b7b7b7'
        ctx.lineWidth = 2
        ctx.setLineDash([9, 9])
        ctx.beginPath()
        ctx.roundRect(cx - cell * 0.47, cy - cell * 0.47, cell * 0.94, cell * 0.94, cell * 0.08)
        ctx.stroke()
      }
      fit(ctx, art, cx, cy, cell * 0.95, cell * 0.95)
    }
    signal.throwIfAborted()
    return await png(ctx.canvas, 300)
  } finally {
    ctx.canvas.width = 0
  }
}

export async function homeImage(
  items: SavedSticker[],
  size: HomeSize,
  color: string,
  repeat: boolean,
  signal: AbortSignal
) {
  const [w, h] = homeSizes[size]
  const ctx = surface(w, h)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 0.4
  ctx.fillStyle = '#ffffff'
  for (let x = 25; x < w; x += 56)
    for (let y = 22; y < h; y += 56) {
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  ctx.globalAlpha = 1
  ctx.shadowColor = '#30171e25'
  ctx.shadowOffsetY = 11
  ctx.shadowBlur = 18
  const cols = repeat
    ? Math.max(3, Math.ceil(Math.sqrt((items.length * w) / h)))
    : Math.min(items.length, Math.ceil(Math.sqrt(items.length * Math.max(1, w / h))))
  const rows = repeat ? Math.ceil((h * cols) / w) + 1 : Math.ceil(items.length / cols)
  const cell = repeat ? w / cols : Math.min(w / cols, h / rows)
  try {
    const slots = repeat ? cols * rows : items.length
    for await (const { art, index } of artwork(items, signal)) {
      for (let i = index; i < slots; i += items.length) {
        const row = Math.floor(i / cols),
          column = i % cols
        const length = repeat ? cols : Math.min(cols, items.length - row * cols)
        const x = w / 2 + (column + 0.5 - length / 2) * cell
        const y = repeat ? row * cell : h * (size === 'wallpaper' ? 0.55 : 0.5) + (row + 0.5 - rows / 2) * cell
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate((row + column) % 2 === 0 ? -0.14 : 0.14)
        fit(ctx, art, 0, 0, cell * 0.99, cell * 0.99)
        ctx.restore()
      }
    }
    signal.throwIfAborted()
    return await png(ctx.canvas)
  } finally {
    ctx.canvas.width = 0
  }
}
