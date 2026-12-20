import { encode, fit, surface, trim } from './canvas'
import { charm, frame, type Inks } from './ornaments'
import { drawLettered, lettering } from './lettering'
import { palettes, themeById, type Palette, type Theme } from './themes'

export type Layout = 'auto' | 'top' | 'bottom' | 'label'
export interface Design {
  theme: string
  caption: string
  note?: string
  palette?: Palette
  layout?: Layout
  flip?: boolean
  variation?: number
  suggested?: boolean
}

export interface Subject {
  original: HTMLCanvasElement
  rim: HTMLCanvasElement
}

export function makeSubject(source: HTMLCanvasElement): Subject {
  const original = trim(source)
  const radius = Math.max(2, Math.round(Math.max(original.width, original.height) * 0.023))
  const ctx = surface(original.width + radius * 2, original.height + radius * 2)
  for (let i = 0; i < 28; i++) {
    const a = (Math.PI * i) / 14
    ctx.drawImage(original, radius + Math.round(radius * Math.cos(a)), radius + Math.round(radius * Math.sin(a)))
  }
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.globalCompositeOperation = 'source-over'
  ctx.drawImage(original, radius, radius)
  return { original, rim: ctx.canvas }
}

export async function subjectFile({ original }: Subject) {
  const margin = Math.ceil(Math.max(original.width, original.height) * 0.03)
  const ctx = surface(original.width + margin * 2, original.height + margin * 2)
  ctx.drawImage(original, margin, margin)
  try {
    return await encode(ctx.canvas)
  } finally {
    ctx.canvas.width = 0
  }
}

type Context = CanvasRenderingContext2D

function embellish(ctx: Context, theme: Theme, inks: Inks, variant: number) {
  const { shape, charm: icon } = theme
  const air = shape === 'air'
  const side = theme.tilt < 0 !== (variant % 2 === 1) ? 1 : -1
  const dx = (air ? 121 : 133) * side
  const color = inks[1]
  const mini = ['heart', 'paw', 'daisy', 'star', 'drop'].includes(icon) ? icon : 'shine'
  charm(ctx, icon, dx, variant === 2 ? 46 : -85, air ? 70 : 60, 0.29 * side, color)
  charm(ctx, mini, -dx, variant === 2 ? -62 : 47, air ? 48 : 41, -0.23 * side, color)
  charm(ctx, 'shine', -dx - 17 * side, variant === 2 ? 56 : 14, 28, 0.14, color)
  if (air) {
    charm(ctx, icon, -dx + 14 * side, -90, 34, -0.3 * side, color)
    charm(ctx, 'shine', dx + 16 * side, 12, 38, 0.14, color)
    charm(ctx, mini, dx + 1 * side, 64, 28, -0.14, color)
  }
}

function placement(theme?: Theme) {
  if (!theme) return 'bottom'
  if (['arch', 'tag', 'ticket', 'bubble'].includes(theme.shape)) return 'label'
  return ['pop', 'retro', 'party'].includes(theme.family) && theme.shape !== 'film' ? 'top' : 'bottom'
}

function darkInk([, tint]: Inks) {
  const rgb = parseInt(tint.slice(1), 16)
  return (rgb >> 16) * 0.3 + ((rgb >> 8) & 255) * 0.59 + (rgb & 255) * 0.11 < 133 ? tint : '#382337'
}

export function paint(subject: Subject, design: Design, scale = 2) {
  const ctx = surface(Math.round(424 * scale), Math.round(376 * scale))
  ctx.scale(scale, scale)
  ctx.translate(212, 188)
  const theme = themeById(design.theme)
  const variant = (design.variation ?? 0) % 3
  const tilt = (theme?.tilt ?? 0) * (variant === 1 ? -1 : variant === 2 ? 0.2 : 1)
  const inks = palettes[design.palette ?? theme?.palette ?? 'cocoa']
  const caption = design.caption.trim()
  const note = design.note?.trim()
  const ink = design.palette || theme ? darkInk(inks) : '#43251c'
  if (theme?.lettering && caption && (!design.layout || design.layout === 'auto')) {
    drawLettered(ctx, subject, design, theme, inks, tilt, ink)
    return ctx.canvas
  }
  const layout = !design.layout || design.layout === 'auto' ? placement(theme) : design.layout
  const top = !!caption && layout === 'top'
  const hasFrame = theme && theme.shape !== 'air'
  const label = layout === 'label'
  if (hasFrame) {
    ctx.save()
    ctx.rotate((tilt * Math.PI) / 180)
    frame(ctx, theme.shape, theme.pattern, inks)
    ctx.restore()
  }

  ctx.save()
  const offsetY = (caption ? (top ? 23 : -22) : 0) + (note ? (top ? -16 : 16) : 0)
  ctx.translate(0, offsetY)
  ctx.rotate((-tilt * Math.PI) / 260)
  if (design.flip) ctx.scale(-1, 1)
  const height = (hasFrame ? 235 : 290) - (caption ? (hasFrame ? 20 : 47) : 0) - (note ? 26 : 0)
  fit(ctx, theme ? subject.rim : subject.original, 0, 0, hasFrame ? 256 : 330, height)
  ctx.restore()

  if (theme) embellish(ctx, theme, inks, variant)
  if (caption) {
    ctx.save()
    ctx.translate(0, top ? -109 : 111)
    ctx.rotate((tilt * Math.PI) / 360)
    lettering(ctx, caption, label ? 44 : 55, 300, label ? '#fff9e7' : ink, label ? ink : undefined)
    ctx.restore()
  }
  if (note) {
    ctx.translate(0, top ? 107 : -108)
    ctx.rotate((-tilt * Math.PI) / 300)
    lettering(ctx, note, 23, 246, '#372536', '#fff3bc', true)
  }
  return ctx.canvas
}
