import { pixels, removeFlatBackground, surface } from './canvas'
import { makeSubject } from './paint'
import { foreground } from './segmentation'

export type Cut = 'original' | 'portrait' | 'object' | 'oval' | 'square'

export function cutout(photo: HTMLCanvasElement, mode: Cut) {
  const { width, height } = photo
  const ctx = surface(width, height)
  ctx.drawImage(photo, 0, 0)
  if (mode === 'original') return removeFlatBackground(ctx.canvas) ? ctx.canvas : undefined
  ctx.globalCompositeOperation = 'destination-in'
  if (mode === 'oval' || mode === 'square') {
    ctx.beginPath()
    if (mode === 'oval') ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, 2 * Math.PI)
    else ctx.roundRect(0, 0, width, height, Math.min(width, height) * 0.16)
    ctx.fill()
  } else {
    const factor = Math.min(1, 200 / Math.max(width, height))
    const w = Math.max(1, Math.round(width * factor)),
      h = Math.max(1, Math.round(height * factor))
    const small = surface(w, h)
    small.drawImage(photo, 0, 0, w, h)
    const image = pixels(small.canvas)
    const mask = foreground(image.data, w, h, mode === 'portrait')
    if (!mask) return undefined
    for (let i = 0; i < mask.length; i++) image.data[i * 4 + 3] = mask[i]
    small.putImageData(image, 0, 0)
    ctx.drawImage(small.canvas, 0, 0, width, height)
  }
  return ctx.canvas
}

export function asSubject(cut: HTMLCanvasElement) {
  const margin = Math.ceil(Math.max(cut.width, cut.height) * 0.04)
  const ctx = surface(cut.width + margin * 2, cut.height + margin * 2)
  ctx.drawImage(cut, margin, margin)
  try {
    return makeSubject(ctx.canvas)
  } finally {
    ctx.canvas.width = 0
  }
}

export function initialCut(photo: HTMLCanvasElement, portrait: boolean) {
  const original = cutout(photo, 'original')
  const mode = original ? 'original' : portrait ? 'portrait' : 'object'
  const mask = original ?? cutout(photo, mode)
  const cut = mask ?? cutout(photo, 'oval')!
  return { photo, cut, mode: mask ? mode : 'oval', hasOriginal: !!original, subject: asSubject(cut) } as const
}
