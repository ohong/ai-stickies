import { decode, fit, pixels, surface, trim } from './canvas'
import { getPackFilenames, LINE_SPECS } from '@/src/constants/line-specs'
import { themedReaction, type ReplyPack } from './themes'
import { crc32, lineZip, png } from './line-export'

export type Effect = 'sparkles' | 'hearts' | 'confetti' | 'check' | 'dash' | 'drops' | 'laugh' | 'shock' | 'moon' | 'music' | 'petals' | 'steam' | 'bubbles'
const frames = 16

function chunk(tag: string, data: Uint8Array) {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(new TextEncoder().encode(tag), 4)
  bytes.set(data, 8)
  view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)))
  return bytes
}

function words(...values: number[]) {
  const bytes = new Uint8Array(values.length * 4)
  const view = new DataView(bytes.buffer)
  values.forEach((value, i) => view.setUint32(i * 4, value))
  return bytes
}

async function compress(canvas: HTMLCanvasElement) {
  const { data, width, height } = pixels(canvas)
  // PNG scanlines start with the filter byte. Zero selects the unfiltered RGBA row.
  const stride = width * 4
  const scanlines = new Uint8Array(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    scanlines.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const stream = new Blob([scanlines]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// Match the order of the gestures used by each reply set.
type Sequence = [Effect, Effect, Effect, Effect, Effect, Effect, Effect, Effect]
const themedEffects: Record<ReplyPack, Sequence> = {
  daily: ['sparkles', 'petals', 'check', 'dash', 'confetti', 'hearts', 'drops', 'moon'],
  family: ['sparkles', 'steam', 'bubbles', 'hearts', 'confetti', 'music', 'hearts', 'moon'],
  friends: ['laugh', 'shock', 'steam', 'bubbles', 'check', 'dash', 'confetti', 'music'],
  work: ['sparkles', 'check', 'bubbles', 'drops', 'dash', 'petals', 'confetti', 'music'],
  love: ['petals', 'bubbles', 'hearts', 'hearts', 'sparkles', 'music', 'petals', 'moon'],
  home: ['dash', 'check', 'steam', 'bubbles', 'drops', 'sparkles', 'moon', 'hearts'],
  lunar: ['confetti', 'petals', 'sparkles', 'confetti', 'steam', 'bubbles', 'hearts', 'sparkles'],
  oshogatsu: ['confetti', 'petals', 'sparkles', 'music', 'confetti', 'steam', 'moon', 'sparkles'],
  mothers: ['petals', 'sparkles', 'hearts', 'petals', 'steam', 'confetti', 'hearts', 'moon'],
  birthdays: ['confetti', 'sparkles', 'music', 'confetti', 'hearts', 'sparkles', 'petals', 'hearts'],
}

const reactions: Record<string, Effect> = {
  ok: 'check', thanks: 'sparkles', 'on-my-way': 'dash', sorry: 'drops',
  happy: 'confetti', laughing: 'laugh', love: 'hearts', surprised: 'shock',
  excited: 'confetti', sad: 'drops', support: 'hearts', angry: 'shock',
  tired: 'moon', thinking: 'bubbles', morning: 'sparkles', goodnight: 'moon',
  'welcome-home': 'confetti', dinner: 'steam', 'take-care': 'petals', proud: 'confetti',
  'miss-you': 'hearts', birthday: 'confetti', gift: 'sparkles', cheers: 'music',
}

export function reaction(emotion?: string | null): Effect {
  const slot = themedReaction(emotion)
  if (slot) return themedEffects[slot.pack][slot.index]
  const key = emotion?.toLowerCase() ?? ''
  return Object.hasOwn(reactions, key) ? reactions[key] : 'sparkles'
}

function accents(ctx: CanvasRenderingContext2D, effect: Effect, time: number) {
  const ink = '#482338'
  const colors = ['#ff6382', '#71c9fa', '#ffd144', '#52ce9d']
  const heart = new Path2D('M0 13 C-31 -8 -8 -19 0 -8 C8 -19 31 -8 0 13Z')
  const sparkle = new Path2D('M0 -17 Q2 -2 13 0 Q2 2 0 17 Q-2 2 -13 0 Q-2 -2 0 -17Z')
  const tear = new Path2D('M0 -15 Q-18 9 0 12 Q18 9 0 -15Z')
  const bolt = new Path2D('M-2 -23 L13 -20 L3 -4 L13 -3 L-7 23 L-3 5 L-13 3Z')
  ctx.lineJoin = ctx.lineCap = 'round'
  function stamp(path: Path2D, fill: string) {
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 7
    ctx.stroke(path)
    ctx.strokeStyle = ink
    ctx.lineWidth = 4
    ctx.stroke(path)
    ctx.fillStyle = fill
    ctx.fill(path)
  }
  function stroke(path: Path2D, color: string, width: number) {
    ctx.strokeStyle = ink
    ctx.lineWidth = width + 4
    ctx.stroke(path)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke(path)
  }

  const envelope = Math.min(1, time * 6, (1 - time) * 6)
  const count = effect === 'confetti' ? 14 : effect === 'shock' || effect === 'check' ? 2 : 6
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1
    const row = Math.floor(i / 2)
    const phase = (time + row / Math.max(3, count / 2) + (i % 2) * 0.16) % 1
    const pulse = Math.sin(Math.PI * phase)
    const swing = Math.sin(Math.PI * 2 * phase)
    ctx.save()
    ctx.translate(160 + side * 135, 0)
    ctx.globalAlpha = envelope
    switch (effect) {
      case 'moon': {
        ctx.translate(4 * swing, 190 - phase * 157)
        ctx.rotate(side * swing * 0.25)
        ctx.scale(pulse, pulse)
        if (row === 0) stamp(new Path2D('M6 -16 C-21 -13 -16 21 10 13 Q-4 4 6 -16Z'), colors[2])
        else stamp(sparkle, '#ffeaa1')
        break
      }
      case 'music': {
        ctx.translate(6 * swing, 196 - phase * 151)
        ctx.rotate(0.25 * swing)
        ctx.scale(pulse, pulse)
        stamp(new Path2D('M0 -15 Q13 -11 11 0 L4 -4 L4 10 C-2 22 -20 11 -9 5 Q-5 3 0 5Z'), colors[(i + 1) % 4])
        break
      }
      case 'petals': {
        ctx.translate(7 * swing, 30 + 200 * phase)
        ctx.rotate(phase * 5 + i)
        ctx.scale(pulse, pulse)
        stamp(new Path2D('M0 13 C-19 1 -7 -19 0 -9 C8 -20 17 2 0 13Z'), i % 3 ? '#ffb0c1' : '#ff779e')
        break
      }
      case 'steam': {
        ctx.translate(5 * swing, 168 - 113 * phase)
        ctx.scale(side * pulse, pulse)
        stroke(new Path2D('M-2 17 C14 6 -13 -3 3 -15'), 'white', 5)
        break
      }
      case 'bubbles': {
        ctx.translate(6 * swing, 185 - 141 * phase)
        ctx.scale(pulse, pulse)
        const bubble = new Path2D()
        bubble.arc(0, 0, row === 1 ? 13 : 9, 0, Math.PI * 2)
        stamp(bubble, '#bdeaff')
        ctx.fillStyle = 'white'
        ctx.beginPath()
        ctx.arc(-3, -4, 3, 0, Math.PI * 2)
        ctx.fill()
        break
      }
      case 'check': {
        // Trace the short downstroke before snapping up into a tick.
        const progress = Math.min(1, (time * 2 - i * 0.15 + 1) % 1 * 2.5)
        ctx.translate(0, 94 - 5 * pulse)
        ctx.setLineDash([45 * progress, 60])
        stroke(new Path2D('M-13 0 L-4 10 L13 -14'), colors[3], 7)
        break
      }
      case 'shock': {
        const pop = 0.76 + 0.29 * Math.abs(swing)
        ctx.translate(0, 93 - 17 * Math.abs(swing))
        ctx.rotate(side * 0.17 * swing)
        ctx.scale(pop, pop)
        stamp(bolt, colors[2])
        break
      }
      case 'laugh': {
        // A ripple of laughter radiating from either cheek.
        ctx.translate(side * (phase * 32 - 16), 115 + 6 * swing)
        ctx.scale(side * pulse, pulse)
        stroke(new Path2D('M-4 -22 Q12 -1 -5 22'), colors[2], 5)
        break
      }
      case 'dash': {
        const run = (time * 2 + row * 0.19 + (i % 2) * 0.42) % 1
        ctx.translate(9 - run * 18, 95 + row * 21 - side * 8)
        ctx.scale(Math.sin(Math.PI * run), 1)
        stroke(new Path2D('M-13 3 L13 -3'), row === 1 ? colors[1] : 'white', 5)
        break
      }
      case 'confetti': {
        ctx.translate(8 * swing, 18 + 231 * phase)
        ctx.rotate(phase * Math.PI * 4 + row)
        ctx.scale(0.25 + 0.75 * Math.abs(swing), pulse)
        stamp(new Path2D('M-3 -8 Q2 -5 4 -8 L4 8 Q0 11 -3 8Z'), colors[i % 4])
        break
      }
      case 'sparkles': {
        const size = (0.23 + pulse ** 3) * (row === 1 ? 1 : 0.77)
        ctx.translate(0, 54 + row * 70 + 4 * swing)
        ctx.rotate(0.32 * swing)
        ctx.scale(size, size)
        stamp(sparkle, colors[2])
        break
      }
      case 'hearts':
      case 'drops': {
        const love = effect === 'hearts'
        ctx.translate(5 * swing, love ? 221 - phase * 199 : 70 + 161 * phase ** 2)
        ctx.rotate(love ? swing * 0.36 : -side * 0.18)
        ctx.scale(pulse, pulse * (love ? 1 : 0.8 + phase * 0.7))
        stamp(love ? heart : tear, love ? colors[0] : colors[1])
        ctx.fillStyle = 'white'
        ctx.beginPath()
        ctx.ellipse(-5, love ? -7 : 4, 2, 3, 0.5, 0, Math.PI * 2)
        ctx.fill()
        break
      }
    }
    ctx.restore()
  }
}

export async function animateSticker(file: Blob, effect: Effect, signal: AbortSignal, cover = false) {
  signal.throwIfAborted()
  const { width, height } = cover ? LINE_SPECS.main : { width: 320, height: 270 }
  const image = await decode(file, 370)
  const ctx = surface(width, height)
  try {
    const subject = trim(image)
    fit(ctx, subject, width / 2, height / 2, width * 0.7, height - 12)
    subject.width = 0
    const parts = [
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
      chunk('IHDR', Uint8Array.of(...words(width, height), 8, 6, 0, 0, 0)),
      chunk('acTL', words(frames, 2)),
    ]
    let sequence = 0
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      // Keep the complete sticker as frame one. Composite each accent layer over
      // that frame and restore it before the next, so the art is encoded once.
      const control = Uint8Array.of(
        ...words(sequence++, width, height, 0, 0),
        0, 1, 0, 8, i ? 2 : 0, i ? 1 : 0
      )
      parts.push(chunk('fcTL', control))
      if (i) {
        ctx.clearRect(0, 0, width, height)
        ctx.save()
        const scale = width / 320
        ctx.translate(0, (height - 270 * scale) / 2)
        ctx.scale(scale, scale)
        accents(ctx, effect, i / frames)
        ctx.restore()
      }
      const compressed = await compress(ctx.canvas)
      if (i === 0) parts.push(chunk('IDAT', compressed))
      else {
        const data = new Uint8Array(compressed.length + 4)
        data.set(words(sequence++))
        data.set(compressed, 4)
        parts.push(chunk('fdAT', data))
      }
    }
    parts.push(chunk('IEND', new Uint8Array()))
    const result = new Blob(parts, { type: 'image/png' })
    if (result.size > 1_000_000) throw new Error('Animation too large')
    return result
  } finally {
    image.width = ctx.canvas.width = 0
  }
}

// https://creator.line.me/en/guideline/animationsticker/
export async function animatedSet(first: Blob, effect: Effect, stickers: Blob[], signal: AbortSignal) {
  if (![8, 16, 24].includes(stickers.length) || stickers.some(file => !file.size || file.size > 1_000_000 || file.type !== 'image/png')) {
    throw new Error('Invalid animated pack')
  }
  const main = await animateSticker(first, effect, signal, true)
  signal.throwIfAborted()
  const { width, height } = LINE_SPECS.tab
  const ctx = surface(width, height)
  const image = await decode(first, 370)
  try {
    const source = trim(image)
    fit(ctx, source, width / 2, height / 2, width - 8, height - 8)
    source.width = 0
    const tab = await png(ctx.canvas)
    return lineZip([main, tab, ...stickers], getPackFilenames(stickers.length))
  } finally {
    image.width = ctx.canvas.width = 0
  }
}
