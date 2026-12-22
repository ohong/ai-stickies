import { decode, fit, pixels, surface, trim } from './canvas'
import { crc32 } from './line-export'

export type Effect = 'sparkles' | 'hearts' | 'confetti'

const width = 320
const height = 270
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
  const { data } = pixels(canvas)
  // PNG scanlines start with the filter byte. Zero selects the unfiltered RGBA row.
  const stride = width * 4
  const scanlines = new Uint8Array(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    scanlines.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const stream = new Blob([scanlines]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function accents(ctx: CanvasRenderingContext2D, effect: Effect, time: number) {
  const colors = ['#ff6382', '#71c9fa', '#ffd144', '#52ce9d']
  const count = effect === 'confetti' ? 14 : 6
  const heart = new Path2D('M0 12 C-31 -8 -8 -19 0 -8 C8 -19 31 -8 0 12Z')
  const sparkle = new Path2D('M0 -16 Q2 -2 12 0 Q2 2 0 16 Q-2 2 -12 0 Q-2 -2 0 -16Z')
  for (let i = 0; i < count; i++) {
    const phase = (time + i * 0.37) % 1
    const angle = 2 * Math.PI * phase
    const side = i % 2 ? 1 : -1
    const x = 160 + side * (129 + 9 * Math.sin(angle))
    const y = effect === 'sparkles' ? 35 + i * 39 : 26 + 218 * (effect === 'hearts' ? 1 - phase : phase)
    const size = 0.25 + Math.sin(Math.PI * phase) * (i % 3 ? 0.65 : 0.94)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(effect === 'confetti' ? 2 * angle : 0.34 * Math.sin(angle))
    ctx.scale(size, size)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.3
    ctx.strokeStyle = '#542333'
    if (effect === 'confetti') {
      ctx.fillStyle = colors[i % colors.length]
      ctx.fillRect(-4, -8, 8, 16)
      ctx.strokeRect(-4, -8, 8, 16)
    } else {
      ctx.fillStyle = effect === 'hearts' ? colors[0] : colors[2]
      const shape = effect === 'hearts' ? heart : sparkle
      ctx.fill(shape)
      ctx.stroke(shape)
    }
    ctx.restore()
  }
}

export async function animateSticker(file: Blob, effect: Effect, signal: AbortSignal) {
  const image = await decode(file, 370)
  const ctx = surface(width, height)
  try {
    const subject = trim(image)
    fit(ctx, subject, width / 2, height / 2, 230, 258)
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
        accents(ctx, effect, i / frames)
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
