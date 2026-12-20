import path from 'node:path'
import sharp from 'sharp'
import type { Language } from '@/src/types'
import { LINE_SPECS } from '@/src/constants/line-specs'

function fontFor(language: Language, text: string) {
  if (/[\u0e00-\u0e7f]/.test(text)) return { name: 'Noto Sans Thai', file: path.join(process.cwd(), 'src/assets/fonts/NotoSansThai.ttf') }
  if (/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/.test(text)) return { name: 'Noto Sans KR', file: path.join(process.cwd(), 'src/assets/fonts/NotoSansKR-Bold.otf') }
  if (language === 'ja' || /[\u3040-\u30ff]/.test(text)) return { name: 'Noto Sans JP', file: path.join(process.cwd(), 'src/assets/fonts/NotoSansJP-Bold.otf') }
  if (language === 'zh-CN') return { name: 'Noto Sans SC', file: path.join(process.cwd(), 'src/assets/fonts/NotoSansSC-Bold.otf') }
  return { name: 'Noto Sans TC', file: path.join(process.cwd(), 'src/assets/fonts/NotoSansTC-Bold.otf') }
}

function escapeMarkup(value: string) {
  return value.replace(/[\u0000-\u001f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export async function addTextOverlay(
  buffer: Buffer,
  caption: string,
  { language = 'en' }: { language?: Language } = {}
): Promise<Buffer> {
  if (!caption.trim()) return buffer
  const { maxWidth: width, maxHeight: height, marginPx } = LINE_SPECS.sticker
  const font = fontFor(language, caption)
  const text = escapeMarkup(caption.trim())
  const outline = 4
  const availableWidth = width - 2 * (marginPx + outline)

  // Render the actual glyphs before laying out the art. Serverless hosts may have no CJK fonts.
  const render = (size: number) => sharp({
    text: {
      text: `<span foreground="#40251d">${text}</span>`, font: `${font.name} Bold ${size}`,
      fontfile: font.file, width: availableWidth, align: 'centre', wrap: 'word-char', rgba: true,
    },
  }).png().toBuffer({ resolveWithObject: true })

  let label = await render(38)
  if (label.info.height > 49) {
    for (const size of [30, 26, 22, 18, 15]) {
      const smaller = await render(size)
      if (smaller.info.height <= size * 1.35) {
        label = smaller
        break
      }
      if (label.info.height > 74) label = smaller
      if (size <= 26 && label.info.height <= 74) break
    }
  }
  const background = '#00000000'
  const padded = await sharp(label.data)
    .extend({ top: outline, bottom: outline, left: outline, right: outline, background })
    .png().toBuffer()
  const alpha = await sharp(padded).extractChannel('alpha').png().toBuffer()
  // libvips treats black as foreground. Eroding it grows the white glyph mask.
  const mask = await sharp(alpha).erode(outline - 1).blur(.7).greyscale().raw().toBuffer()
  const w = label.info.width + 2 * outline
  const h = label.info.height + 2 * outline
  const rim = await sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } })
    .joinChannel(mask, { raw: { width: w, height: h, channels: 1 } })
    .png().toBuffer()
  const stickerText = await sharp(rim).composite([{ input: padded }]).png().toBuffer()
  const artHeight = height - h - marginPx * 2
  const art = await sharp(buffer).resize(width, artHeight, { fit: 'contain', background }).png().toBuffer()
  return sharp({ create: { width, height, channels: 4, background } })
    .composite([
      { input: art, top: marginPx, left: 0 },
      { input: stickerText, top: artHeight + marginPx, left: Math.floor((width - w) / 2) },
    ]).withMetadata({ density: 72 }).png().toBuffer()
}
