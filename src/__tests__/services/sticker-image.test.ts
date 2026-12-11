// @vitest-environment node
import { expect, it } from 'vitest'
import sharp from 'sharp'
import {
  ensureTransparency,
  resizeForMarketplace,
} from '@/src/lib/services/image-processing.service'

it.each([3, 4] as const)(
  'removes the outside white background and preserves enclosed white pixels in a %i-channel image',
  async (channels) => {
    const width = 21
    const pixels = Buffer.alloc(width * width * channels, 255)
    for (let y = 6; y <= 14; y++)
      for (let x = 6; x <= 14; x++) {
        if (x === 6 || x === 14 || y === 6 || y === 14)
          pixels.fill(
            0,
            (y * width + x) * channels,
            (y * width + x) * channels + 3
          )
      }
    const input = await sharp(pixels, {
      raw: { width, height: width, channels },
    })
      .png()
      .toBuffer()
    const sticker = await ensureTransparency(input)
    const rgba = await sharp(sticker).raw().toBuffer()
    expect(rgba[3]).toBe(0)
    expect([
      ...rgba.subarray((10 * width + 10) * 4, (10 * width + 10) * 4 + 4),
    ]).toEqual([255, 255, 255, 255])
    const line = await resizeForMarketplace(sticker)
    expect(await sharp(line).metadata()).toMatchObject({
      width: 370,
      height: 320,
      hasAlpha: true,
    })
  }
)
