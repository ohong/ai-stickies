type Channel = Uint8ClampedArray | Uint8Array

// A small image graph keeps segmentation local and bounded even for a large camera photo.
// Each pixel has a cost for keeping it or removing it. Cutting across similar colors costs more.
function partition(
  width: number,
  height: number,
  costs: Float32Array,
  difference: (i: number, j: number) => number
) {
  const count = width * height,
    source = count,
    sink = source + 1
  const head = new Int32Array(count + 2).fill(-1)
  const target = new Int32Array(count * 6)
  const next = new Int32Array(count * 6)
  const capacity = new Float32Array(count * 6)
  let edges = 0
  function connect(a: number, b: number, weight: number, reverse = 0) {
    target[edges] = b
    capacity[edges] = weight
    next[edges] = head[a]
    head[a] = edges++
    target[edges] = a
    capacity[edges] = reverse
    next[edges] = head[b]
    head[b] = edges++
  }
  function pair(i: number, j: number) {
    const weight = 0.36 + 10 * Math.exp(-difference(i, j) / 1800)
    connect(i, j, weight, weight)
  }
  for (let i = 0; i < count; i++) {
    if (costs[i] > 0) connect(source, i, costs[i])
    else connect(i, sink, -costs[i])
    if (i % width) pair(i, i - 1)
    if (i >= width) pair(i, i - width)
  }

  const level = new Int32Array(count + 2)
  const queue = new Int32Array(count + 2)
  const current = new Int32Array(count + 2)
  function reachable() {
    level.fill(-1)
    level[source] = 0
    queue[0] = source
    let end = 1
    for (let at = 0; at < end; at++) {
      const u = queue[at]
      if (u === sink) break
      for (let e = head[u]; e !== -1; e = next[e]) {
        const v = target[e]
        if (capacity[e] > 0.0001 && level[v] === -1) {
          level[v] = level[u] + 1
          queue[end++] = v
        }
      }
    }
    return level[sink] !== -1
  }
  function augment(u: number, available: number): number {
    if (u === sink) return available
    for (let e = current[u]; e !== -1; e = next[e]) {
      const v = target[e]
      if (capacity[e] > 0.0001 && level[v] === level[u] + 1) {
        const sent = augment(v, Math.min(capacity[e], available))
        if (sent > 0.0001) {
          capacity[e] -= sent
          capacity[e ^ 1] += sent
          return sent
        }
      }
      current[u] = next[e]
    }
    return 0
  }
  while (reachable()) {
    current.set(head)
    while (augment(source, 100) > 0.0001) {
      /* exhaust this level graph */
    }
  }
  return Uint8Array.from(level.subarray(0, count), value => (value < 0 ? 0 : 255))
}

function smooth(mask: Uint8Array, width: number, height: number, threshold: number) {
  const result = mask.slice()
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      let votes = 0
      for (let dy = -width; dy <= width; dy += width) {
        votes += mask[i + dy - 1] + mask[i + dy] + mask[i + dy + 1]
      }
      result[i] = votes >= 255 * threshold ? 255 : 0
    }
  return result
}

function mainIsland(mask: Uint8Array, width: number, prior: Float32Array) {
  const count = mask.length
  const labels = new Uint32Array(count)
  const queue = new Int32Array(count)
  let id = 0,
    best = 0,
    max = 0
  for (let i = 0; i < count; i++) {
    if (!mask[i] || labels[i]) continue
    labels[i] = ++id
    queue[0] = i
    let end = 1,
      score = 0
    const visit = (j: number) => {
      if (mask[j] && !labels[j]) {
        labels[j] = id
        queue[end++] = j
      }
    }
    for (let n = 0; n < end; n++) {
      const j = queue[n]
      score += prior[j] + 0.1
      if (j % width) visit(j - 1)
      if ((j + 1) % width) visit(j + 1)
      visit(j + width)
      visit(j - width)
    }
    if (score > max) {
      max = score
      best = id
    }
  }
  let kept = 0
  for (let i = 0; i < count; i++) {
    if (labels[i] !== best) mask[i] = 0
    if (mask[i]) kept++
  }
  return kept / count
}

// Learn two color histograms from the center and edges, refine them using the first cut.
// Keep RGB bins overlapping so similar shades never split just because they cross a bin boundary.
export function foreground(data: Channel, width: number, height: number, portrait = false) {
  const count = width * height
  if (count > 50_000 || count !== data.length / 4) throw new Error('Invalid working image')
  const prior = new Float32Array(count)
  const colors = new Int32Array(count)
  const votes = new Float32Array(count)
  const bg = new Float32Array(18 ** 3),
    fg = new Float32Array(18 ** 3)
  const offsets: number[] = []
  for (let r = -1; r <= 1; r++)
    for (let g = -1; g <= 1; g++)
      for (let b = -1; b <= 1; b++) {
        offsets.push((r * 18 + g) * 18 + b)
      }
  for (let i = 0; i < count; i++) {
    const x = (((i % width) + 0.5) / width) * 2 - 1,
      y = ((Math.floor(i / width) + 0.5) / height) * 2 - 1
    const down = Math.max(0, y)
    prior[i] = portrait
      ? Math.exp(-2.6 * (x * x * (1 - down * 0.8) + Math.min(0, y) ** 2 * 0.45))
      : Math.exp(-2.55 * (x * x + y * y))
    colors[i] = ((1 + (data[i * 4] >> 4)) * 18 + 1 + (data[i * 4 + 1] >> 4)) * 18 + 1 + (data[i * 4 + 2] >> 4)
  }
  function difference(i: number, j: number) {
    return (
      (data[i * 4] - data[j * 4]) ** 2 +
      (data[i * 4 + 1] - data[j * 4 + 1]) ** 2 +
      (data[i * 4 + 2] - data[j * 4 + 2]) ** 2
    )
  }
  // A portrait can show background between the chin and hands. Only anchor the central face.
  const center = portrait ? 0.93 : 0.75
  let mask: Uint8Array | undefined
  for (let pass = 0; pass < 2; pass++) {
    bg.fill(0)
    fg.fill(0)
    let inWeight = 0,
      outWeight = 0
    for (let i = 0; i < count; i++) {
      const p = prior[i]
      const inside = mask ? (mask[i] ? 1 : 0) : p * p
      const outside = mask ? (mask[i] ? 0 : 1) : (1 - p) ** 4
      inWeight += inside
      outWeight += outside
      for (const offset of offsets) {
        const w = offset ? 1 : 6
        fg[colors[i] + offset] += inside * w
        bg[colors[i] + offset] += outside * w
      }
    }
    for (let i = 0; i < count; i++) {
      const ratio = ((fg[colors[i]] + 1) * outWeight) / ((bg[colors[i]] + 1) * inWeight)
      const likelihood = Math.max(-5, Math.min(5, Math.log(ratio)))
      votes[i] = prior[i] > center ? 20 : likelihood + (prior[i] - 0.32) * (mask ? 1.45 : 2.5)
    }
    const binary = partition(width, height, votes, difference)
    const cut = smooth(smooth(binary, width, height, 8), width, height, 8)
    const visible = mainIsland(cut, width, prior)
    if (visible < 0.055 || visible > 0.94) break
    mask = smooth(smooth(cut, width, height, 2), width, height, 2)
  }
  if (mask) {
    for (let i = 0; i < 3; i++) mask = smooth(mask, width, height, 5)
  }
  return mask
}
