import { execFileSync } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { crc32, inflateSync } from 'node:zlib'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'

const emotions = Array.from({ length: 8 }, (_, i) => 'family-' + (i + 1))
const stickers = emotions.map((emotion, i) => ({
  id: 'sticker-' + i, sequenceNumber: i + 1, imageUrl: '/art/sunny/0' + (i + 1) + '.webp',
  emotion, hasText: false, textContent: null,
}))

// Sharp reads the poster only. Check the animation data independently, including
// the transparent overlay that gets restored after each frame.
function checkFrames(file: Buffer, width: number, height: number) {
  let sequence = 0, controls = 0, frames = 0, seconds = 0
  const unique = new Set<number>()
  expect(file.toString('ascii', 37, 41)).toBe('acTL')
  const declared = file.readUInt32BE(41)
  const loops = file.readUInt32BE(45)
  expect(declared).toBeGreaterThanOrEqual(5)
  expect(declared).toBeLessThanOrEqual(20)
  expect(loops).toBeGreaterThanOrEqual(1)
  expect(loops).toBeLessThanOrEqual(4)
  for (let pos = 8; pos < file.length;) {
    const end = pos + 8 + file.readUInt32BE(pos)
    const type = file.toString('ascii', pos + 4, pos + 8)
    const data = file.subarray(pos + 8, end)
    expect(crc32(file.subarray(pos + 4, end))).toBe(file.readUInt32BE(end))
    if (type === 'fcTL' || type === 'fdAT') expect(data.readUInt32BE(0)).toBe(sequence++)
    if (type === 'fcTL') {
      seconds += data.readUInt16BE(20) / (data.readUInt16BE(22) || 100)
      expect([data.readUInt32BE(4), data.readUInt32BE(8)]).toEqual([width, height])
      expect([data[24], data[25]]).toEqual(controls++ ? [2, 1] : [0, 0])
    }
    if (type === 'IDAT' || type === 'fdAT') {
      const rows = inflateSync(type === 'fdAT' ? data.subarray(4) : data)
      expect(rows.length).toBe(height * (1 + width * 4))
      expect(rows[4]).toBe(0)
      unique.add(crc32(rows))
      frames++
    }
    pos = end + 4
  }
  expect(frames).toBe(declared)
  expect(controls).toBe(declared)
  expect(unique.size).toBeGreaterThanOrEqual(5)
  expect(seconds * loops).toBe(4)
}

async function checkArchive(path: string) {
  execFileSync('unzip', ['-t', path])
  const names = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' }).trim().split('\n')
  expect(names).toEqual(['main.png', 'tab.png', ...stickers.map(s => '0' + s.sequenceNumber + '.png')])
  expect((await stat(path)).size).toBeLessThanOrEqual(60_000_000)
  for (const name of names) {
    const file = execFileSync('unzip', ['-p', path, name])
    const [width, height] = name === 'main.png' ? [240, 240] : name === 'tab.png' ? [96, 74] : [320, 270]
    expect(file.length).toBeLessThanOrEqual(1_000_000)
    const image = sharp(file)
    expect(await image.metadata()).toMatchObject({ width, height, space: 'srgb', hasAlpha: true })
    const alpha = await image.extractChannel('alpha').raw().toBuffer()
    expect(alpha.includes(0) && alpha.includes(255)).toBe(true)
    if (name === 'tab.png') expect(file.includes(Buffer.from('acTL'))).toBe(false)
    else checkFrames(file, width, height)
  }
}

test('animated results recover, replay and export the edited APNGs without another generation', async ({ page }) => {
  const writes: string[] = []
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().includes('/api/')) writes.push(req.url())
  })
  await page.route('**/api/session*', route => route.fulfill({
    json: { success: true, data: { sessionId: 'demo', remainingGenerations: 5, history: [], latestUpload: null } },
  }))
  await page.route('**/api/generations/animated-demo/results', route => route.fulfill({
    json: { status: 'completed', totalStickersPerPack: 8, errors: [], packs: [{
      id: 'demo', product: 'animated', styleName: 'Chibi', ready: true, stickerCount: stickers.length, stickersCompleted: stickers.length, stickers,
      shareSlug: null, zipUrl: null,
    }] },
  }))
  let fail = true
  await page.route('**/art/sunny/08.webp', route => {
    if (fail && route.request().resourceType() === 'fetch') {
      fail = false
      return route.fulfill({ status: 503 })
    }
    return route.continue()
  })
  await page.goto('/create/results?generationId=animated-demo')
  const editor = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Animated stickers' }) }).last()
  const button = (name: string) => editor.getByRole('button', { name, exact: true })
  const zip = editor.getByRole('link', { name: 'Animated LINE ZIP' })
  await expect(button('Retry')).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Gift still stickers' })).toBeVisible()
  await expect(zip).toHaveCount(0)
  await button('Retry').click()
  await expect(zip).toBeVisible()
  const original = await zip.getAttribute('href')
  await button('Sticker 3').click()
  await expect(button('Bubbles')).toHaveAttribute('aria-pressed', 'true')
  await expect(editor.getByRole('img', { name: 'Drink water!' })).toBeVisible()
  await button('Hearts').click()
  await expect(zip).toHaveAttribute('href', /^blob:/)
  await expect(zip).not.toHaveAttribute('href', original!)
  const save = editor.getByRole('link', { name: 'Save animation' })
  const before = await save.getAttribute('href')
  await button('Replay').click()
  await expect(save).toHaveAttribute('href', /^blob:/)
  await expect(save).not.toHaveAttribute('href', before!)
  const single = page.waitForEvent('download')
  await save.click()
  const bytes = await readFile(await (await single).path())
  const pack = page.waitForEvent('download')
  await zip.click()
  const path = await (await pack).path()
  await checkArchive(path)
  expect(execFileSync('unzip', ['-p', path, '03.png']).equals(bytes)).toBe(true)
  expect(writes).toEqual([])
})
