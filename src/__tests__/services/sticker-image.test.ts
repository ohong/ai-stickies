// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { pollNanoBananaTask, submitNanoBananaTask } from '@/src/lib/ai/nano-banana'
import { addTextOverlay } from '@/src/lib/services/text-overlay.service'
import { ensureTransparency, resizeForMarketplace } from '@/src/lib/services/image-processing.service'

it.each([3, 4] as const)(
  'removes the outside white background and preserves enclosed white pixels in a %i-channel image',
  async channels => {
    const width = 21
    const pixels = Buffer.alloc(width * width * channels, 255)
    for (let y = 6; y <= 14; y++)
      for (let x = 6; x <= 14; x++) {
        if (x === 6 || x === 14 || y === 6 || y === 14)
          pixels.fill(0, (y * width + x) * channels, (y * width + x) * channels + 3)
      }
    const input = await sharp(pixels, {
      raw: { width, height: width, channels },
    })
      .png()
      .toBuffer()
    const sticker = await ensureTransparency(input)
    const rgba = await sharp(sticker).raw().toBuffer()
    expect(rgba[3]).toBe(0)
    expect([...rgba.subarray((10 * width + 10) * 4, (10 * width + 10) * 4 + 4)]).toEqual([255, 255, 255, 255])
    const line = await resizeForMarketplace(sticker)
    expect(await sharp(line).metadata()).toMatchObject({
      width: 370,
      height: 320,
      hasAlpha: true,
    })
  }
)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it.each([true, false])('queues exactly one transparent PNG through fal with reference=%s', async reference => {
  vi.stubEnv('FAL_API_KEY', 'fixture')
  const source = await sharp({ create: { width: 121, height: 100, channels: 4, background: '#ff5555' } })
    .png()
    .toBuffer()
  const base = 'https://queue.fal.run/google/nano-banana-3'
  const image = source.toString('base64')
  const data = 'data:image/png;base64,' + image
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string, request: RequestInit) => {
    requests.push(url)
    expect(new Headers(request.headers).get('authorization')).toBe('Key fixture')
    if (request.method === 'POST') {
      const body = JSON.parse(request.body as string)
      expect(body).toMatchObject({
        num_images: 1, background: 'transparent', output_format: 'png', sync_mode: true, resolution: '1K',
      })
      if (reference) expect(body.image_urls).toEqual([expect.stringMatching(/^data:image\/png;base64,/)])
      else expect(body.image_urls).toBeUndefined()
      return Response.json({ request_id: 'job' })
    }
    if (url.endsWith('/status')) return Response.json({ status: 'COMPLETED' })
    return Response.json({ images: [{ url: data }], usage: { cost: 0.047 } })
  })
  const id = await submitNanoBananaTask({ prompt: 'A wave', referenceImage: reference ? image : undefined })
  expect(await pollNanoBananaTask(id)).toMatchObject({ provider: 'fal', imageBase64: image, usage: { cost: 0.047 } })
  expect(requests).toEqual([base + (reference ? '/edit' : ''), base + '/requests/job/status', base + '/requests/job'])
})

it('preserves a soft white native cutline, including faint pixels, without removing the white rim', async () => {
  const width = 370,
    height = 320
  const data = Buffer.alloc(width * height * 4)
  for (let y = 10; y < height - 10; y++)
    for (let x = 10; x < width - 10; x++) {
      const i = (y * width + x) * 4
      data.fill(255, i, i + 3)
      data[i + 3] = x === 10 ? 6 : y === 10 ? 128 : 255
    }
  const original = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer()
  const result = await ensureTransparency(original)
  expect((await sharp(result).raw().toBuffer()).equals(data)).toBe(true)
  const line = await resizeForMarketplace(result)
  const repeat = await resizeForMarketplace(line)
  expect((await sharp(repeat).raw().toBuffer()).equals(data)).toBe(true)
  const alpha = await sharp(line).extractChannel('alpha').raw().toBuffer()
  expect(alpha[20 * width + 10]).toBe(6)
  expect(alpha[10 * width + 20]).toBe(128)
  expect(alpha[10 * width + 9]).toBe(0)
  expect((await sharp(line).metadata()).density).toBeGreaterThanOrEqual(72)
})

it('ignores faraway sub-one-percent flecks when fitting native artwork to LINE', async () => {
  const data = Buffer.alloc(512 * 512 * 4)
  data[3] = 2
  data[data.length - 1] = 1
  for (let y = 120; y < 380; y++) {
    data.fill(255, (y * 512 + 150) * 4, (y * 512 + 350) * 4)
    data[(y * 512 + 149) * 4 + 3] = 2
  }
  const raw = await sharp(data, { raw: { width: 512, height: 512, channels: 4 } })
    .png()
    .toBuffer()
  const native = await ensureTransparency(raw)
  expect((await sharp(native).raw().toBuffer()).equals(data)).toBe(true)
  const line = await resizeForMarketplace(native)
  const alpha = await sharp(line).extractChannel('alpha').raw().toBuffer()
  const solid = alpha.findIndex(a => a >= 96)
  expect(Math.floor(solid / 370)).toBeGreaterThanOrEqual(10)
  expect(Math.floor(solid / 370)).toBeLessThanOrEqual(14)
  expect(alpha[185 + 16 * 370]).toBeGreaterThan(240)
  expect(alpha[185 + 9 * 370]).toBe(0)
})

it.each([1, 2])('recognizes a native alpha %i background and narrowly cropped contours', async alpha => {
  for (const tight of [true, false]) {
    const data = Buffer.alloc(200 * 200 * 4, 255)
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 200; x++) {
        if (tight ? x + y < 18 : x < 23 || y < 23 || x >= 177 || y >= 177) {
          data[4 * (y * 200 + x) + 3] = alpha
        }
      }
    const original = await sharp(data, { raw: { width: 200, height: 200, channels: 4 } })
      .png()
      .toBuffer()
    const transparent = await ensureTransparency(original)
    expect((await sharp(transparent).raw().toBuffer()).equals(data)).toBe(true)
    const line = await resizeForMarketplace(transparent)
    const pixels = await sharp(line).extractChannel('alpha').raw().toBuffer()
    expect(pixels[160 * 370 + 185]).toBe(255)
    expect(pixels[0]).toBe(0)
  }
})

it('removes a colored matte and keeps even, transparent margins around CJK text', async () => {
  const source = await sharp({ create: { width: 331, height: 351, channels: 3, background: '#12b0fa' } })
    .composite([{ input: { create: { width: 290, height: 260, channels: 3, background: '#f7361e' } } }])
    .png()
    .toBuffer()
  const image = await resizeForMarketplace(source)
  for (const caption of ['早安，記得吃早餐喔！', 'お疲れさまでした！', 'Enjoy your coffee!']) {
    const output = await addTextOverlay(image, caption)
    expect(await sharp(output).metadata()).toMatchObject({ width: 370, height: 320, hasAlpha: true, space: 'srgb' })
    const alpha = await sharp(output).extractChannel('alpha').raw().toBuffer()
    let first = Infinity
    for (const [i, a] of alpha.entries())
      if (a) {
        const x = i % 370,
          y = Math.floor(i / 370)
        first = Math.min(first, x, y, 369 - x, 319 - y)
      }
    expect(first).toBeGreaterThanOrEqual(10)
    expect(first).toBeLessThan(18)
  }
})

it('fits high-detail artwork in an RGBA file without quantizing its alpha plane', async () => {
  const data = Buffer.alloc(370 * 320 * 4)
  let state = 7
  for (let y = 10; y < 310; y++)
    for (let x = 10; x < 360; x++) {
      for (let channel = 0; channel < 4; channel++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        data[(y * 370 + x) * 4 + channel] = state >>> 24
      }
    }
  const raw = await sharp(data, { raw: { width: 370, height: 320, channels: 4 } })
    .png()
    .toBuffer()
  expect(raw.length).toBeGreaterThan(300 * 1024)
  const png = await resizeForMarketplace(raw)
  expect(png.length).toBeLessThanOrEqual(300 * 1024)
  expect(png[25]).toBe(6)
  const alpha = (file: Buffer) => sharp(file).extractChannel('alpha').raw().toBuffer()
  expect((await alpha(png)).equals(await alpha(raw))).toBe(true)
})

it('rejects empty stickers and a fake transparent pixel in a busy square', async () => {
  const blank = await sharp({ create: { width: 100, height: 100, channels: 4, background: '#00000000' } })
    .png()
    .toBuffer()
  await expect(resizeForMarketplace(blank)).rejects.toThrow('visible artwork')
  const noise = Buffer.alloc(100 * 100 * 4, 255)
  for (let i = 0; i < 100 * 100; i++) noise[i * 4] = (i * 163) % 255
  noise[3] = 0
  const fake = await sharp(noise, { raw: { width: 100, height: 100, channels: 4 } })
    .png()
    .toBuffer()
  await expect(resizeForMarketplace(fake)).rejects.toThrow('transparent background')
})
