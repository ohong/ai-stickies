import { artBounds, clearBackdrop } from './matte'

export function surface(width: number, height: number) {
  const node = document.createElement('canvas')
  node.width = width
  node.height = height
  const context = node.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas unavailable')
  context.imageSmoothingQuality = 'high'
  return context
}

export function encode(canvas: HTMLCanvasElement, type = 'image/png') {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Cannot encode image'))), type, 0.96)
  )
}

export class PhotoSizeError extends Error {}

// HEIC and AVIF keep spatial extents for tiles, thumbnails and the complete image in meta/iprp/ipco.
function largestExtent(view: DataView) {
  let largest: [number, number] | undefined
  const containers = ['meta', 'iprp', 'ipco']
  function readBoxes(start: number, end: number, level: number) {
    for (let offset = start; offset + 8 <= end;) {
      const size = view.getUint32(offset)
      const tag = String.fromCharCode(...new Uint8Array(view.buffer, offset + 4, 4))
      const header = size === 1 ? 16 : 8
      if (offset + header > end) return
      const length = size === 1 ? Number(view.getBigUint64(offset + 8)) : size || end - offset
      if (length < header || length > end - offset) return
      const body = offset + header
      if (tag === containers[level]) {
        readBoxes(body + (level === 0 ? 4 : 0), offset + length, level + 1)
      } else if (level === 3 && tag === 'ispe' && length >= header + 12) {
        const w = view.getUint32(body + 4),
          h = view.getUint32(body + 8)
        if (w && h && (!largest || w * h > largest[0] * largest[1])) largest = [w, h]
      }
      offset += length
    }
  }
  readBoxes(0, view.byteLength, 0)
  return largest
}

// Reject oversized phone photos before allocating a full-resolution bitmap. The browser handles EXIF rotation.
async function headerSize(file: Blob) {
  const prefix = 256 * 1024
  let view = new DataView(await file.slice(0, prefix).arrayBuffer())
  if (view.byteLength < 32) return
  if (view.getUint32(0) === 0x89504e47) return [view.getUint32(16), view.getUint32(20)]
  if (view.getUint32(8) === 0x57454250) {
    if (view.getUint32(12) === 0x56503858) {
      return [(view.getUint32(24, true) & 0xffffff) + 1, (view.getUint32(27, true) & 0xffffff) + 1]
    }
    if (view.getUint32(12) === 0x5650384c) {
      const bits = view.getUint32(21, true)
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]
    }
    return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff]
  }
  const iso = view.getUint32(4) === 0x66747970
  if (!iso && view.getUint16(0) !== 0xffd8) return
  // A JPEG's frame marker can follow large EXIF segments. The picker caps the compressed file at 20 MiB.
  if (file.size > prefix) view = new DataView(await file.arrayBuffer())
  if (iso) return largestExtent(view)
  let i = 2
  while (i + 9 <= view.byteLength && view.getUint8(i) === 0xff) {
    const marker = view.getUint8(i + 1)
    if (marker === 0xff) {
      i++
      continue
    }
    if (marker === 0xda || marker === 0xd9) break
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [view.getUint16(i + 7), view.getUint16(i + 5)]
    }
    i += 2 + view.getUint16(i + 2)
  }
}

function drawSource(image: CanvasImageSource, width: number, height: number, max: number) {
  if (!width || !height || width * height > 80_000_000) throw new PhotoSizeError()
  const scale = Math.min(1, max / Math.max(width, height))
  const ctx = surface(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
  return ctx.canvas
}

export async function decode(file: Blob, max = 1200) {
  const dimensions = await headerSize(file)
  if (!dimensions?.[0] || !dimensions[1]) throw new Error('Unknown image dimensions')
  const [width, height] = dimensions
  if (width * height > 80_000_000) throw new PhotoSizeError()
  if (Math.max(width, height) > max && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, {
      ...(width >= height ? { resizeWidth: max } : { resizeHeight: max }),
      resizeQuality: 'high',
    }).catch(() => null)
    if (bitmap) {
      try {
        return drawSource(bitmap, bitmap.width, bitmap.height, max)
      } finally {
        bitmap.close()
      }
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return drawSource(img, img.naturalWidth, img.naturalHeight, max)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function pixels(canvas: HTMLCanvasElement) {
  return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
}

export function removeFlatBackground(canvas: HTMLCanvasElement) {
  const image = pixels(canvas)
  const { data, width, height } = image
  if (artBounds(data, width, height).transparent) return true
  if (!clearBackdrop(data, width, height)) return false
  try {
    if (!artBounds(data, width, height).transparent) return false
    canvas.getContext('2d')!.putImageData(image, 0, 0)
    return true
  } catch {
    return false
  }
}

export function trim(canvas: HTMLCanvasElement) {
  const { width, height, data } = pixels(canvas)
  const bounds = artBounds(data, width, height)
  if (!bounds.transparent) throw new Error('Not a cutout')
  const box = bounds.rect
  const ctx = surface(box.width, box.height)
  ctx.drawImage(canvas, -box.left, -box.top)
  return ctx.canvas
}

export function fit(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const scale = Math.min(width / source.width, height / source.height)
  const w = source.width * scale,
    h = source.height * scale
  ctx.drawImage(source, x - w / 2, y - h / 2, w, h)
}

export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
