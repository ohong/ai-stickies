import { fit } from './canvas'
import { charm, frame, type Inks } from './ornaments'
import type { Design, Subject } from './paint'
import type { Theme } from './themes'

type Context = CanvasRenderingContext2D

export function lettering(
  ctx: Context,
  words: string,
  size: number,
  max: number,
  ink: string,
  label?: string,
  small = false
) {
  const family = getComputedStyle(document.body)
  const font = small ? family.fontFamily : family.getPropertyValue('--heading') || family.fontFamily
  const weight = small ? 900 : 700
  ctx.font = weight + ' ' + size + 'px ' + font
  const width = ctx.measureText(words).width
  const s = Math.min(size, (size * max) / Math.max(1, width))
  ctx.font = weight + ' ' + s + 'px ' + font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const bounds = ctx.measureText(words)
  const y = (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2
  if (label) {
    const w = Math.min(max, bounds.width) + 26
    const height = Math.max(s + 12, small ? 32 : 43)
    ctx.beginPath()
    ctx.roundRect(-w / 2, -height / 2, w, height, small ? 6 : height / 2)
    ctx.strokeStyle = 'white'
    ctx.lineWidth = small ? 5 : 8
    ctx.stroke()
    ctx.fillStyle = label
    ctx.fill()
  } else {
    ctx.strokeStyle = 'white'
    ctx.lineWidth = Math.max(6, s * 0.22)
    ctx.strokeText(words, 0, y, max)
  }
  ctx.fillStyle = ink
  ctx.fillText(words, 0, y, max)
}

const fonts = () => getComputedStyle(document.body).getPropertyValue('--heading') || 'sans-serif'

function arch(ctx: Context, words: string, ink: string) {
  const letters =
    typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter().segment(words), part => part.segment)
      : Array.from(words)
  if (
    letters.length > 12 ||
    /[^\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{P} 0-9]/u.test(words)
  ) {
    ctx.translate(0, -116)
    return lettering(ctx, words, 49, 310, ink)
  }
  ctx.font = '700 60px ' + fonts()
  const width = letters.reduce((sum, c) => sum + ctx.measureText(c).width + 2, 0)
  const size = Math.min(65, (60 * 294) / width)
  ctx.font = '700 ' + size + 'px ' + fonts()
  const angles = letters.map(c => (ctx.measureText(c).width + 1.5) / 182)
  const start = -angles.reduce((a, b) => a + b, 0) / 2
  ctx.translate(0, 60)
  ctx.rotate(start)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 11
  ctx.strokeStyle = 'white'
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const stroke of [true, false]) {
    ctx.save()
    for (let i = 0; i < letters.length; i++) {
      ctx.rotate(angles[i] / 2)
      if (stroke) ctx.strokeText(letters[i], 0, -182)
      else ctx.fillText(letters[i], 0, -182)
      ctx.rotate(angles[i] / 2)
    }
    ctx.restore()
  }
}

function blockTitle(ctx: Context, text: string, size: number, width: number, ink: string, color: string) {
  ctx.font = '700 ' + size + 'px ' + fonts()
  ctx.font = '700 ' + Math.min(size, (size * width) / Math.max(1, ctx.measureText(text).width)) + 'px ' + fonts()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const box = ctx.measureText(text)
  const y = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2
  for (const [stroke, offset, thickness] of [
    ['white', 6, 21],
    ['white', 0, 21],
    [ink, 6, 11],
    [ink, 0, 11],
  ] as const) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = thickness
    ctx.strokeText(text, 0, y + offset, width)
  }
  ctx.fillStyle = color
  ctx.fillText(text, 0, y, width)
}

function banner(ctx: Context, words: string, color: string) {
  const ribbon = new Path2D(
    'M-153 -22L-180 -22L-164 5L-180 33L-130 33L-130 22H130V33H180L164 5L180 -22H153V-32H-153Z'
  )
  ctx.lineJoin = 'round'
  ctx.lineWidth = 11
  ctx.strokeStyle = '#fff'
  ctx.stroke(ribbon)
  ctx.fillStyle = color
  ctx.fill(ribbon)
  ctx.strokeStyle = '#fff8'
  ctx.lineWidth = 3
  ctx.stroke(new Path2D('M-151 -25V19L-129 33M151 -25V19L129 33'))
  ctx.translate(0, -5)
  lettering(ctx, words, 48, 268, '#fff9dd', color)
}

export function drawLettered(
  ctx: Context,
  subject: Subject,
  design: Design,
  theme: Theme,
  inks: Inks,
  tilt: number,
  ink: string
) {
  const style = theme.lettering
  const words = design.caption.trim()
  const note = design.note?.trim()
  const side = tilt < 0 ? 1 : -1
  function face(x: number, y: number, w: number, h: number, angle = 0) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    if (design.flip) ctx.scale(-1, 1)
    fit(ctx, subject.rim, 0, 0, w, h)
    ctx.restore()
  }
  ctx.save()
  if (note) {
    ctx.translate(0, -16)
    ctx.scale(0.88, 0.88)
  }
  ctx.rotate((Math.PI * tilt) / 220)
  if (theme.shape !== 'air') frame(ctx, theme.shape, theme.pattern, inks)

  switch (style) {
    case 'arch':
      face(0, 27, 255, 229, -0.06 * side)
      charm(ctx, theme.charm, -136, 35, 66, -0.3, inks[1])
      charm(ctx, theme.charm, 124, 68, 49, 0.3, inks[1])
      charm(ctx, 'shine', 143, 17, 30, 0.23, inks[1])
      arch(ctx, words, ink)
      break
    case 'banner':
      face(0, -23, 240, 214, 0.1 * side)
      charm(ctx, theme.charm, 131, -72, 78, 0.28, inks[1])
      charm(ctx, 'star', -125, -49, 47, -0.24, inks[1])
      ctx.translate(0, 103)
      ctx.rotate((tilt * Math.PI) / -135)
      banner(ctx, words, ink)
      break
    case 'headline':
      ctx.fillStyle = inks[0]
      ctx.fillRect(-144, -101, 288, 72)
      face(-15, 53, 242, 197, 0.05 * side)
      charm(ctx, theme.charm, 129, 44, 74, 0.29, inks[1])
      charm(ctx, 'shine', -136, 18, 44, -0.27, inks[1])
      ctx.translate(0, -95)
      blockTitle(ctx, words, 83, 302, '#292142', inks[2])
      break
    case 'pass':
      ctx.fillStyle = '#fff8d9'
      ctx.fillRect(-105, -97, 216, 194)
      ctx.fillStyle = '#312446'
      for (let i = 0; i < 13; i++) {
        ctx.fillRect(-135, -89 + i * 5, 21, i % 3 === 0 ? 3 : 1)
        ctx.fillRect(117, 30 + i * 5, 20, i % 3 === 0 ? 2 : 4)
      }
      face(5, -39, 206, 185, 0.15 * side)
      charm(ctx, theme.charm, 130, -77, 64, 0.32, inks[1])
      charm(ctx, 'shine', -119, 26, 43, -0.21, inks[1])
      ctx.translate(-11, 79)
      ctx.rotate(-0.08)
      lettering(ctx, words, 54, 261, 'white', ink)
      break
    case 'photo':
      face(0, -24, 197, 207, -0.1 * side)
      ctx.save()
      ctx.rotate(-0.17)
      ctx.fillStyle = '#ffe078d9'
      ctx.fillRect(-51, -150, 102, 33)
      ctx.fillStyle = '#fff9e281'
      for (let x = -42; x < 51; x += 16) ctx.fillRect(x, -150, 8, 33)
      ctx.restore()
      charm(ctx, theme.charm, 108, -72, 59, 0.24, inks[1])
      ctx.translate(0, 106)
      lettering(ctx, words, 40, 236, ink)
      break
    case 'shout':
      for (const sign of [-1, 1]) {
        ctx.save()
        ctx.scale(sign, 1)
        ctx.lineJoin = 'round'
        const rays = new Path2D('M102 -6L160 -41L169 -19ZM108 15L182 16L172 43ZM103 39L157 69L145 89Z')
        ctx.lineWidth = 10
        ctx.strokeStyle = 'white'
        ctx.stroke(rays)
        ctx.fillStyle = inks[1]
        ctx.fill(rays)
        ctx.restore()
      }
      face(0, 31, 230, 218, 0.1 * side)
      charm(ctx, theme.charm, 125 * side, -16, 59, 0.25 * side, inks[1])
      ctx.translate(0, -99)
      ctx.rotate(-0.045 * side)
      blockTitle(ctx, words, 87, 315, '#292142', inks[2])
      break
    case 'trail':
      for (let i = 2; i >= 0; i--) {
        ctx.globalAlpha = i === 0 ? 1 : 0.38
        face((32 - i * 36) * side, -22, 228, 213, -0.12 * side)
        ctx.globalAlpha = 1
        const x = (-161 + 7 * i) * side
        ctx.fillStyle = i === 1 ? inks[2] : inks[1]
        ctx.strokeStyle = 'white'
        ctx.lineWidth = 8
        ctx.beginPath()
        ctx.roundRect(x, -54 + 27 * i, 66 * side, 11, 5)
        ctx.stroke()
        ctx.fill()
      }
      charm(ctx, theme.charm, 122 * side, -85, 73, 0.17 * side, inks[1])
      ctx.translate(0, 103)
      blockTitle(ctx, words, 65, 318, ink, '#fff9dd')
      break
    case 'bubble':
      face(-45, 38, 233, 228, -0.16)
      ctx.translate(50, -84)
      ctx.rotate(0.14)
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 12
      ctx.fillStyle = inks[0]
      const cloud = new Path2D('M-118 2Q-120 -56 0 -55Q119 -55 119 1Q122 52 0 51L-57 78L-44 48Q-120 41 -118 2Z')
      ctx.stroke(cloud)
      ctx.fill(cloud)
      lettering(ctx, words, 58, 213, ink)
      charm(ctx, theme.charm, 65, 129, 69, 0.34, inks[1])
      break
  }
  ctx.restore()
  if (note) {
    ctx.translate(0, 139)
    lettering(ctx, note, 23, 246, '#372536', '#fff3bc', true)
  }
}
