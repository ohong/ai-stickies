type Pixels = Uint8Array | Uint8ClampedArray

export function artBounds(data: Pixels, width: number, height: number) {
  let left = width,
    top = height,
    right = -1,
    bottom = -1
  let clear = 0,
    visible = 0,
    clearEdges = 0
  let softLeft = width,
    softTop = height,
    softRight = -1,
    softBottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3]
      if (a <= 2) {
        clear++
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) clearEdges++
        if (a === 0) continue
      }
      // Native PNGs can contain isolated alpha 1–2 specks across the canvas. Don't size a sticker to those.
      if (a < 3) {
        softLeft = Math.min(softLeft, x)
        softRight = Math.max(softRight, x)
        softTop = Math.min(softTop, y)
        softBottom = Math.max(softBottom, y)
        continue
      }
      if (a >= 96) visible++
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (visible < Math.max(4, width * height * 0.001)) throw new Error('Sticker has no visible artwork')
  const inset = Math.min(
    left,
    softLeft,
    top,
    softTop,
    width - 1 - Math.max(right, softRight),
    height - 1 - Math.max(bottom, softBottom)
  )
  if (softLeft < left) left = Math.max(softLeft, left - 2)
  if (softRight > right) right = Math.min(softRight, right + 2)
  if (softTop < top) top = Math.max(softTop, top - 2)
  if (softBottom > bottom) bottom = Math.min(softBottom, bottom + 2)
  return {
    inset,
    rect: { left, top, width: right - left + 1, height: bottom - top + 1 },
    transparent:
      clear >= Math.max(4, width * height * 0.002) && clearEdges >= Math.max(2, Math.min(width, height) * 0.04),
  }
}

// Only remove color connected to the border. Enclosed whites like eyes and lettering stay intact.
export function clearBackdrop(data: Pixels, width: number, height: number, tolerance = 24) {
  const count = width * height
  const samples: number[] = []
  for (let i = 0; i < 32; i++) {
    const x = Math.round(((width - 1) * i) / 31)
    const y = Math.round(((height - 1) * i) / 31)
    samples.push(x, count - 1 - x, y * width, y * width + width - 1)
  }
  const distance = (a: number, b: number) =>
    Math.max(
      Math.abs(data[4 * a] - data[4 * b]),
      Math.abs(data[4 * a + 1] - data[4 * b + 1]),
      Math.abs(data[4 * a + 2] - data[4 * b + 2])
    )
  const solid = samples.filter(i => data[4 * i + 3] > 245)
  let background = -1,
    best = 0
  for (const index of solid) {
    const matches = solid.filter(other => distance(index, other) <= tolerance).length
    if (matches > best) {
      background = index
      best = matches
    }
  }
  if (best < samples.length * 0.62) return false

  const visited = new Uint8Array(count)
  const queue = new Int32Array(count)
  let end = 0
  function visit(i: number) {
    if (visited[i]) return
    visited[i] = 1
    if (data[i * 4 + 3] <= 4 || distance(i, background) <= tolerance) {
      data[i * 4 + 3] = 0
      queue[end++] = i
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit(count - 1 - x)
  }
  for (let y = 0; y < height; y++) {
    visit(y * width)
    visit((y + 1) * width - 1)
  }
  for (let j = 0; j < end; j++) {
    const i = queue[j]
    if (i >= width) visit(i - width)
    if (i < count - width) visit(i + width)
    if (i % width) visit(i - 1)
    if (i % width !== width - 1) visit(i + 1)
  }
  return end >= count * 0.025
}
