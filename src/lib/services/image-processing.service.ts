/**
 * Image processing service for LINE sticker specs
 * Uses sharp for image manipulation
 */

import sharp from 'sharp'
import { LINE_SPECS } from '@/src/constants/line-specs'
import { STICKER_DIMENSIONS, MAIN_IMAGE_DIMENSIONS, TAB_IMAGE_DIMENSIONS } from '../../types/sticker'
import { fetchImageAsBuffer, getBufferSizeKB } from '@/src/lib/utils/image'
import { artBounds, clearBackdrop } from '@/src/lib/studio/matte'

export interface ProcessingOptions {
  width?: number
  height?: number
  maxSizeKB?: number
  maintainAspectRatio?: boolean
}

const DEFAULT_OPTIONS: ProcessingOptions = {
  width: STICKER_DIMENSIONS.maxWidth,
  height: STICKER_DIMENSIONS.maxHeight,
  maxSizeKB: Math.min(300, LINE_SPECS.sticker.maxSizeKB - 50),
  maintainAspectRatio: true,
}

/**
 * Process image for LINE sticker specifications
 * - Resize to fit 370x320 max
 * - Ensure PNG with transparency
 * - Compress to under size limit
 *
 * @param input - Buffer or URL of the source image
 * @param options - Processing options
 * @returns Processed PNG buffer meeting LINE specs
 */
export async function processForLine(
  input: Buffer | string,
  options?: ProcessingOptions
): Promise<Buffer> {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  const source = typeof input === 'string' ? await fetchImageAsBuffer(input) : input
  const { data, info, rect, inset } = await stickerPixels(source)
  const margin = LINE_SPECS.sticker.marginPx
  const width = Math.min(opts.width ?? 370, LINE_SPECS.sticker.maxWidth) & ~1
  const height = Math.min(opts.height ?? 320, LINE_SPECS.sticker.maxHeight) & ~1
  if (width <= margin * 2 || height <= margin * 2) throw new Error('Invalid sticker dimensions')
  if (info.width === width && info.height === height && inset >= margin) {
    const original = sharp(data, { raw: info }).withMetadata({ density: 72 })
    return encodeLinePng(original, opts.maxSizeKB ?? 300)
  }
  const background = { r: 0, g: 0, b: 0, alpha: 0 }
  const image = sharp(data, { raw: info })
    .extract(rect)
    .resize(width - margin * 2, height - margin * 2, {
      fit: opts.maintainAspectRatio ? 'contain' : 'fill', background,
    })
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background })
    .withMetadata({ density: 72 })
  return encodeLinePng(image, opts.maxSizeKB ?? 300)
}

async function encodeLinePng(image: sharp.Sharp, maxSizeKB: number) {
  const limit = Math.min(300,maxSizeKB) * 1024
  const png = await image.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer()
  if (png.length <= limit) return png

  // LINE requires RGB. Reduce colour precision only, leaving every alpha value unchanged.
  const {data, info} = await sharp(png).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject: true})
  const rgb = Buffer.from(data)
  for (const levels of [127, 63, 31, 15, 7]) {
    const palette = Uint8Array.from({length:256}, (_, v) => Math.round(255 * Math.round(v * levels / 255) / levels))
    for (let i = 0; i < data.length; i+=4) {
      rgb[i] = palette[data[i]]
      rgb[i+1] = palette[data[i+1]]
      rgb[i+2] = palette[data[i+2]]
    }
    const smaller = await sharp(rgb,{raw:info}).withMetadata({density:72}).png({compressionLevel:9}).toBuffer()
    if (smaller.length <= limit) return smaller
  }
  throw new Error('Sticker exceeds the LINE image size limit')
}

/**
 * Create main image (240x240) for pack
 * Uses first sticker scaled to fit
 */
export async function createMainImage(stickerBuffer: Buffer): Promise<Buffer> {
  return sharp(stickerBuffer)
    .resize({
      width: MAIN_IMAGE_DIMENSIONS.width,
      height: MAIN_IMAGE_DIMENSIONS.height,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .withMetadata({ density: 72 })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

/**
 * Create tab image (96x74) for LINE
 * Uses first sticker scaled to fit
 */
export async function createTabImage(
  stickerBuffer: Buffer,
  options?: { width?: number; height?: number }
): Promise<Buffer> {
  const width = options?.width ?? TAB_IMAGE_DIMENSIONS.width
  const height = options?.height ?? TAB_IMAGE_DIMENSIONS.height
  const background = { r: 0, g: 0, b: 0, alpha: 0 }
  // Downsampling can bleed faint pixels into the last transparent row.
  const inset = Math.min(width, height) >= 5 ? 2 : 0
  return sharp(stickerBuffer)
    .resize(width - 2 * inset, height - 2 * inset, { fit: 'contain', background })
    .extend({ top: inset, bottom: inset, left: inset, right: inset, background })
    .withMetadata({ density: 72 })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

/**
 * Create a composite main image from multiple stickers
 * Arranges them in a grid for pack preview
 */
export async function createMainImageComposite(
  stickerBuffers: Buffer[],
  options?: { width?: number; height?: number }
): Promise<Buffer> {
  if (stickerBuffers.length === 0) {
    throw new Error('No stickers provided for main image')
  }

  const width = options?.width ?? MAIN_IMAGE_DIMENSIONS.width
  const height = options?.height ?? MAIN_IMAGE_DIMENSIONS.height

  if (stickerBuffers.length === 1) {
    return sharp(stickerBuffers[0])
      .resize({
        width,
        height,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .withMetadata({ density: 72 })
      .png({ compressionLevel: 9 })
      .toBuffer()
  }
  const cellSize = Math.floor(width / 2)

  // Take up to 4 stickers for 2x2 grid
  const stickersToUse = stickerBuffers.slice(0, 4)

  // Resize each sticker to cell size
  const resizedStickers = await Promise.all(
    stickersToUse.map(buf =>
      sharp(buf)
        .resize({
          width: cellSize,
          height: cellSize,
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .toBuffer()
    )
  )

  // Create composite positions
  const positions = [
    { left: 0, top: 0 },
    { left: cellSize, top: 0 },
    { left: 0, top: cellSize },
    { left: cellSize, top: cellSize },
  ]

  const composites = resizedStickers.map((input, i) => ({
    input,
    left: positions[i].left,
    top: positions[i].top,
  }))

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .withMetadata({ density: 72 })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

/**
 * Convert image from URL to processed buffer
 */
export async function fetchAndProcess(
  imageUrl: string,
  options?: ProcessingOptions
): Promise<Buffer> {
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${response.status}`)
  }

  const arrayBuffer = await response.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  return processForLine(buffer, options)
}

/**
 * Convert base64 to processed buffer
 */
export async function base64ToProcessed(
  base64Data: string,
  options?: ProcessingOptions
): Promise<Buffer> {
  // Remove data URL prefix if present
  const cleanBase64 = base64Data.replace(/^data:image\/\w+;base64,/, '')
  const buffer = Buffer.from(cleanBase64, 'base64')

  return processForLine(buffer, options)
}

/**
 * Get image metadata
 */
export async function getImageMetadata(buffer: Buffer) {
  const metadata = await sharp(buffer).metadata()
  return {
    width: metadata.width ?? 0,
    height: metadata.height ?? 0,
    format: metadata.format ?? 'unknown',
    size: buffer.length,
  }
}

async function stickerPixels(buffer: Buffer, tolerance?: number) {
  const { data, info } = await sharp(buffer, { limitInputPixels: 16_777_216 })
    .rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  let bounds = artBounds(data, width, height)
  if (!bounds.transparent) {
    clearBackdrop(data, width, height, tolerance)
    bounds = artBounds(data, width, height)
    if (!bounds.transparent) throw new Error('Sticker requires a transparent background')
  }
  return { data, info, rect: bounds.rect, inset: bounds.inset }
}

export async function ensureTransparency(buffer: Buffer, tolerance?: number): Promise<Buffer> {
  const { data, info } = await stickerPixels(buffer, tolerance)
  return sharp(data, { raw: info }).png().toBuffer()
}

/**
 * Compress image to meet size limit (public API)
 *
 * @param buffer - Source image buffer
 * @param maxSizeKB - Maximum size in KB
 * @returns Compressed PNG buffer
 */
export async function compressImage(
  buffer: Buffer,
  maxSizeKB: number
): Promise<Buffer> {
  if (buffer.length <= Math.min(300,maxSizeKB)*1024) return buffer
  return encodeLinePng(sharp(buffer).withMetadata({ density: 72 }),maxSizeKB)
}

/**
 * Process multiple stickers and create a complete LINE pack
 *
 * @param stickerInputs - Array of sticker buffers or URLs
 * @returns Object containing main, tab, and sticker buffers
 */
export async function processLinePack(
  stickerInputs: (Buffer | string)[]
): Promise<{
  main: Buffer
  tab: Buffer
  stickers: Buffer[]
}> {
  console.log(`[image-processing] Processing pack with ${stickerInputs.length} stickers`)

  if (stickerInputs.length === 0) {
    throw new Error('At least one sticker is required')
  }

  // Process all stickers in parallel
  const stickers = await Promise.all(
    stickerInputs.map((input) => processForLine(input))
  )

  // Create main and tab images from processed stickers
  const main = await createMainImageComposite(stickers)
  const tab = await createTabImage(stickers[0])

  console.log(`[image-processing] Pack processing complete`)

  return { main, tab, stickers }
}

/**
 * Convert image to WebP format with size constraint
 * Used by WhatsApp and Telegram export services
 *
 * @param buffer - Source image buffer
 * @param maxSizeKB - Maximum file size in KB
 * @param width - Target width
 * @param height - Target height
 * @returns WebP buffer under the size limit
 */
export async function convertToWebP(
  buffer: Buffer,
  maxSizeKB: number,
  width: number = 512,
  height: number = 512
): Promise<Buffer> {
  console.log(`[image-processing] Converting to WebP (${width}x${height}, max ${maxSizeKB}KB)`)

  let quality = 100
  let result = await sharp(buffer)
    .resize({ width, height, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality })
    .toBuffer()

  // Progressively reduce quality until under size limit
  while (result.length > maxSizeKB * 1024 && quality > 10) {
    quality -= 5
    result = await sharp(buffer)
      .resize({ width, height, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality })
      .toBuffer()
  }

  for (let colors = 128; result.length > maxSizeKB * 1024 && colors >= 8; colors /= 2) {
    const palette = await sharp(buffer)
      .resize(width, height, { fit: 'contain', background: '#00000000' })
      .png({ palette: true, colours: colors, dither: 0 }).toBuffer()
    result = await sharp(palette).webp({ lossless: true }).toBuffer()
  }
  if (result.length > maxSizeKB * 1024) throw new Error('Sticker exceeds the platform file size limit')

  console.log(`[image-processing] WebP result: ${getBufferSizeKB(result).toFixed(1)}KB, quality=${quality}`)
  return result
}

/**
 * Resize image for LINE marketplace specifications
 * LINE marketplace requires stickers at 370x320px max
 *
 * @param buffer - Source image buffer
 * @returns Resized PNG buffer at 370x320
 */
export async function resizeForMarketplace(buffer: Buffer): Promise<Buffer> {
  return processForLine(buffer)
}
